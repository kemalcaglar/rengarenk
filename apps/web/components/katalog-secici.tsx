'use client';

import {
  KATALOG_SUTUNLARI,
  KATALOG_ZORUNLU,
  type KatalogSecenek,
  type KatalogSecimi,
  type KatalogSutunu,
  kalanlariGec,
  katalogKesin,
  katalogSorgusu,
  katalogSorusu,
  katalogSutunAdi,
  katalogSutunlari,
  secimiDegistir,
  yilTikla,
} from '@rengarenk/shared';
import { useEffect, useMemo, useState } from 'react';
import { cx } from '../lib/cx';
import { API } from '../lib/istemci';
import { EksikAracDugmesi } from './eksik-arac';
import stil from './katalog-secici.module.css';

/** Aynı sorgu bir kez istenir (sayfa açık kaldıkça); katalog yalnızca sütun sütun okunur */
const onbellek = new Map<string, Promise<KatalogSecenek[]>>();

class CokIstek extends Error {}

function secenekleriAl(sutun: KatalogSutunu, sorgu: string): Promise<KatalogSecenek[]> {
  const k = `${sutun}?${sorgu}`;
  let p = onbellek.get(k);
  if (!p) {
    p = fetch(`${API}/catalog/secim/${sutun}?${sorgu}`).then(async (r) => {
      if (r.status === 429) throw new CokIstek();
      if (!r.ok) throw new Error('Katalog okunamadı');
      return ((await r.json()) as { secenekler: KatalogSecenek[] }).secenekler;
    });
    p.catch(() => onbellek.delete(k));
    onbellek.set(k, p);
  }
  return p;
}

/**
 * Seçimden kesin çıkan vites ve kasa tipi (`katalogKesin`): marka, model ve yıl seçiliyse araç ve kasa sütunlarını
 * (önbellekten) okur. Kesin olan bilgi sihirbazda yeniden sorulmaz. Yüklenirken null.
 */
export function useKatalogKesin(
  kategori: string | undefined,
  secim: KatalogSecimi,
): { vites?: string; tip?: string } | null {
  const hazir = Boolean(kategori && secim.marka && secim.model && secim.yil);
  const aracQ = hazir ? katalogSorgusu(kategori as string, secim, 'arac') : '';
  const kasaQ = hazir ? katalogSorgusu(kategori as string, secim, 'kasa') : '';
  const [sonuc, setSonuc] = useState<{ anahtar: string; ek: { vites?: string; tip?: string } } | null>(null);
  const anahtar = `${aracQ}|${kasaQ}|${secim.arac ?? ''}|${secim.kasa ?? ''}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: anahtar seçimi özetler
  useEffect(() => {
    if (!hazir) return;
    let canli = true;
    Promise.all([secenekleriAl('arac', aracQ), secenekleriAl('kasa', kasaQ)])
      .then(([araclar, kasalar]) => {
        if (canli) setSonuc({ anahtar, ek: katalogKesin(secim, araclar, kasalar) });
      })
      .catch(() => canli && setSonuc({ anahtar, ek: {} }));
    return () => {
      canli = false;
    };
  }, [anahtar, hazir]);
  if (!hazir) return {};
  return sonuc?.anahtar === anahtar ? sonuc.ek : null;
}

/** Seçilen kasanın kasa tipi ve aracın vitesi (seçici yazarken talebin ilgili sorularını doldurur) */
export interface SecimEki {
  tip?: string;
  vites?: string;
}

interface Durum {
  sorgu: string;
  yukleniyor: boolean;
  hata: string | null;
  secenekler: KatalogSecenek[];
}

const ARAMA_ESIGI = 12;

/**
 * Katalog seçici, soru soru (sahip onayı, 14 Aralık 2026: "Talep oluşturma akışı – yeni tasarım"; önceki çok sütunlu
 * seçicinin yerine). Sütunlar sırayla Marka › Model › Yıl › Yakıt › Kasa › Motor › Versiyon › Araç; her seferinde tek
 * soru büyük seçeneklerle sorulur. Üstteki kutular seçimi gösterir, birine dokununca o soruya dönülür. Marka, model ve
 * yıl zorunlu; diğerlerinde "Fark etmez" ya da hepsi için "Kalanları geç". Yılda iki yıla dokunulursa aralık olur
 * (`tekYil` verilirse tek yıl). Her sütun ayrı istekle gelir; katalog toplu indirilemez.
 */
export function KatalogSecici({
  kategori,
  secim,
  onChange,
  sutunlar: sutunlarVerilen = KATALOG_SUTUNLARI,
  tekYil = false,
  kilitli,
}: {
  kategori: string;
  secim: KatalogSecimi;
  onChange: (s: KatalogSecimi, ek: SecimEki) => void;
  /** Sorulan sütunlar (sırayla); önceki sütunların seçimi `secim` içinde gelir */
  sutunlar?: readonly KatalogSutunu[];
  tekYil?: boolean;
  /** Sorulmayan önceki sütunların adları (kutuların başında yazılır: "Renault Clio") */
  kilitli?: string;
}) {
  // Yedek parçada yıl sorulmaz (`katalogSutunlari`)
  const sutunlar = katalogSutunlari(kategori, sutunlarVerilen);
  const [durumlar, setDurumlar] = useState<Partial<Record<KatalogSutunu, Durum>>>({});
  const [arama, setArama] = useState('');
  /** Kullanıcının döndüğü soru; yoksa sıradaki soru sorulur */
  const [odak, setOdak] = useState<KatalogSutunu | null>(null);
  /** Yıl aralığı seçiliyor: ilk dokunuş başlangıç, ikincisi bitiş (sonra kendiliğinden sıradaki soruya geçilir) */
  const [aralik, setAralik] = useState<{ bas: number | null } | null>(null);

  const secildi = (k: KatalogSutunu) => Boolean(k === 'yil' ? secim.yil : secim[k]);
  const gecildi = (k: KatalogSutunu) => secim.farketmez?.includes(k) ?? false;

  // Ulaşılan sütunlar: seçilenler ve sıradaki (seçilmemiş, "Fark etmez" denmemiş ilk sütun)
  const gorunen = useMemo(() => {
    const out: KatalogSutunu[] = [];
    for (const k of sutunlar) {
      out.push(k);
      if (!(k === 'yil' ? secim.yil : secim[k]) && !secim.farketmez?.includes(k)) break;
    }
    return out;
  }, [sutunlar, secim]);
  const sonraki = gorunen.find((k) => !secildi(k) && !gecildi(k)) ?? null;
  const aktif = odak && gorunen.includes(odak) ? odak : sonraki;

  const sorgular = gorunen.map((k) => [k, katalogSorgusu(kategori, secim, k)] as const);
  const anahtar = sorgular.map(([k, q]) => `${k}?${q}`).join('|');

  // `durumlar` ve `sorgular` bilerek dışarıda: yalnızca sorgu anahtarı değişince istenir
  // biome-ignore lint/correctness/useExhaustiveDependencies: sorgu anahtarı yeterli
  useEffect(() => {
    let canli = true;
    for (const [sutun, sorgu] of sorgular) {
      if (durumlar[sutun]?.sorgu === sorgu && !durumlar[sutun]?.hata) continue;
      setDurumlar((d) => ({
        ...d,
        [sutun]: {
          sorgu,
          yukleniyor: true,
          hata: null,
          secenekler: d[sutun]?.sorgu === sorgu ? d[sutun].secenekler : [],
        },
      }));
      secenekleriAl(sutun, sorgu)
        .then((secenekler) => {
          if (canli)
            setDurumlar((d) => ({ ...d, [sutun]: { sorgu, yukleniyor: false, hata: null, secenekler } }));
        })
        .catch((e) => {
          if (!canli) return;
          const hata =
            e instanceof CokIstek
              ? 'Çok fazla istek geldi; lütfen biraz sonra tekrar deneyin.'
              : 'Liste yüklenemedi, lütfen tekrar deneyin.';
          setDurumlar((d) => ({ ...d, [sutun]: { sorgu, yukleniyor: false, hata, secenekler: [] } }));
        });
    }
    return () => {
      canli = false;
    };
  }, [anahtar]);

  // Soru değişince arama kutusu temizlenir, yarım kalan yıl aralığı bırakılır
  useEffect(() => {
    setArama('');
    if (aktif !== 'yil') setAralik(null);
  }, [aktif]);

  const ekiBul = (s: KatalogSecimi): SecimEki => {
    const kasa = durumlar.kasa?.secenekler.find((x) => x.deger === s.kasa);
    const arac = durumlar.arac?.secenekler.find((x) => x.deger === s.arac);
    return { ...(kasa?.tip ? { tip: kasa.tip } : {}), ...(arac?.vites ? { vites: arac.vites } : {}) };
  };
  const sec = (sutun: KatalogSutunu, deger: string | null, secenek?: KatalogSecenek) => {
    setOdak(null);
    // Aynı seçeneğe yeniden dokunmak sonrakileri silmez, yalnızca sıradaki soruya geçer
    if (deger !== null && secim[sutun as Exclude<KatalogSutunu, 'yil'>] === deger) return;
    if (deger === null && gecildi(sutun)) return;
    const s = secimiDegistir(secim, sutun, deger);
    const ek = ekiBul(s);
    if (sutun === 'kasa' && secenek?.tip) ek.tip = secenek.tip;
    if (sutun === 'arac' && secenek?.vites) ek.vites = secenek.vites;
    onChange(s, ek);
  };
  /**
   * Yıl seçilince sıradaki soruya kendiliğinden geçilir (sahip isteği, 15 Aralık 2026: "otomatik ilerlemeli"). Aralık
   * isteyen "Yıl aralığı seç" der: ilk dokunuş başlangıç, ikincisi bitiş yılı, sonra yine kendiliğinden geçilir.
   */
  const yilSec = (yil: number) => {
    const s = secimiDegistir(secim, 'yil', '');
    if (aralik && !tekYil) {
      if (aralik.bas === null) {
        setAralik({ bas: yil });
        s.yil = { min: yil, max: yil };
        setOdak('yil');
        onChange(s, ekiBul(s));
        return;
      }
      s.yil = yilTikla({ min: aralik.bas, max: aralik.bas }, yil) ?? { min: yil, max: yil };
    } else s.yil = { min: yil, max: yil };
    setAralik(null);
    setOdak(null);
    onChange(s, ekiBul(s));
  };
  const hepsiniGec = () => {
    const s = kalanlariGec(secim, sutunlar);
    setOdak(null);
    onChange(s, ekiBul(s));
  };

  const adi = (sutun: KatalogSutunu) => {
    if (sutun === 'yil')
      return secim.yil
        ? secim.yil.min === secim.yil.max
          ? `${secim.yil.min}`
          : `${secim.yil.min}–${secim.yil.max}`
        : null;
    const d = secim[sutun];
    if (!d) return null;
    return durumlar[sutun]?.secenekler.find((x) => x.deger === d)?.ad ?? d;
  };
  const hazir = KATALOG_ZORUNLU.every((k) => !sutunlar.includes(k) || secildi(k) || gecildi(k));
  const kalanVar = sutunlar.some((k) => !KATALOG_ZORUNLU.includes(k) && !secildi(k) && !gecildi(k));
  const yol = [kilitli, ...sutunlar.map(adi)].filter((x): x is string => Boolean(x));
  const sira = aktif ? sutunlar.indexOf(aktif) : -1;

  const d = aktif ? durumlar[aktif] : undefined;
  // Seçeneği olmayan sütun (dosyada o seviye yok: motosiklette motor ya da versiyon, yalnızca markası olan kickscooter'da
  // model) kendiliğinden geçilir; marka hariç
  const aktifSorgu = aktif ? sorgular.find(([k]) => k === aktif)?.[1] : undefined;
  const bosSutun =
    aktif !== null &&
    aktif !== 'marka' &&
    d !== undefined &&
    d.sorgu === aktifSorgu &&
    !d.yukleniyor &&
    !d.hata &&
    d.secenekler.length === 0 &&
    !secildi(aktif) &&
    !gecildi(aktif);
  // biome-ignore lint/correctness/useExhaustiveDependencies: yalnızca boş sütun belirince
  useEffect(() => {
    if (bosSutun && aktif) sec(aktif, null);
  }, [bosSutun, aktif]);
  const ara = arama.toLocaleLowerCase('tr');
  const liste = (d?.secenekler ?? []).filter((x) => !ara || x.ad.toLocaleLowerCase('tr').includes(ara));
  const zorunlu = aktif ? KATALOG_ZORUNLU.includes(aktif) : false;

  return (
    <div className={stil.kap}>
      <fieldset className={stil.kutular} aria-label="Seçiminiz">
        {kilitli ? (
          <span className={cx(stil.kutu, stil.kutuSecili)}>
            <span className={stil.kutuAd}>Araç</span>
            <span className={stil.kutuDeger}>{kilitli}</span>
          </span>
        ) : null}
        {sutunlar.map((k) => {
          const simdi = k === aktif;
          const ulasildi = gorunen.includes(k);
          const deger = adi(k);
          return (
            <button
              key={k}
              type="button"
              disabled={!ulasildi}
              aria-current={simdi ? 'step' : undefined}
              onClick={() => setOdak(k)}
              className={cx(
                stil.kutu,
                simdi ? stil.kutuSimdi : deger ? stil.kutuSecili : gecildi(k) ? stil.kutuGecildi : undefined,
              )}
            >
              <span className={stil.kutuAd}>{katalogSutunAdi(kategori, k)}</span>
              <span className={stil.kutuDeger}>
                {simdi
                  ? 'Şimdi soruluyor'
                  : (deger ??
                    (gecildi(k) ? 'Fark etmez' : KATALOG_ZORUNLU.includes(k) ? 'Zorunlu' : 'İsteğe bağlı'))}
              </span>
            </button>
          );
        })}
      </fieldset>

      {aktif ? (
        <section className={stil.soru} aria-label={katalogSorusu(kategori, aktif).soru}>
          <div className={stil.soruUst}>
            <div>
              <div className={stil.soruSatir}>
                <span className={stil.soruNo}>
                  Soru {sira + 1} / {sutunlar.length}
                </span>
                <span className={cx(stil.rozet, zorunlu ? stil.rozetZorunlu : stil.rozetSerbest)}>
                  {zorunlu ? 'Zorunlu' : 'İsteğe bağlı'}
                </span>
              </div>
              <h3 className={stil.soruBaslik}>{katalogSorusu(kategori, aktif).soru}</h3>
              <p className={stil.ipucu}>
                {aktif === 'yil' && tekYil
                  ? 'Aracın model yılını seçin.'
                  : aktif === 'yil' && aralik
                    ? aralik.bas === null
                      ? 'Önce başlangıç yılını seçin.'
                      : `Başlangıç ${aralik.bas}. Şimdi bitiş yılını seçin.`
                    : katalogSorusu(kategori, aktif).ipucu}
              </p>
            </div>
            {sira > 0 ? (
              <button
                type="button"
                onClick={() => setOdak(sutunlar[sira - 1] ?? null)}
                className={stil.ikincil}
              >
                ← Önceki soru
              </button>
            ) : null}
          </div>

          {(d?.secenekler.length ?? 0) > ARAMA_ESIGI ? (
            <input
              type="search"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder={`${katalogSutunAdi(kategori, aktif)} ara`}
              aria-label={`${katalogSutunAdi(kategori, aktif)} ara`}
              className={stil.arama}
            />
          ) : null}

          {d?.yukleniyor && !d.secenekler.length ? <p className={stil.bilgi}>Yükleniyor…</p> : null}
          {d?.hata ? (
            <p role="alert" className={stil.hata}>
              {d.hata}
            </p>
          ) : null}
          {d && !d.yukleniyor && !d.hata && d.secenekler.length === 0 ? (
            <p className={stil.bilgi}>Bu seçimde kayıt yok. “Fark etmez” diyerek geçebilirsiniz.</p>
          ) : null}
          {ara && d && liste.length === 0 && d.secenekler.length > 0 ? (
            <p className={stil.bilgi}>“{arama}” ile eşleşen bir seçenek yok.</p>
          ) : null}

          {aktif === 'arac' ? (
            <div className={stil.liste}>
              {liste.map((x) => {
                const on = secim.arac === x.deger;
                return (
                  <button
                    key={x.deger}
                    type="button"
                    aria-pressed={on}
                    onClick={() => sec('arac', x.deger, x)}
                    className={cx(stil.satir, on && stil.secili)}
                  >
                    <span className={stil.satirAd}>{x.ad}</span>
                    {x.alt ? <span className={stil.satirAlt}>{x.alt}</span> : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              className={cx(
                stil.izgara,
                aktif === 'yil'
                  ? stil.izgaraDar
                  : aktif === 'marka' || aktif === 'model'
                    ? undefined
                    : stil.izgaraGenis,
              )}
            >
              {liste.map((x) => {
                const y = Number(x.deger);
                const on =
                  aktif === 'yil'
                    ? aralik
                      ? aralik.bas === y
                      : Boolean(secim.yil && y >= secim.yil.min && y <= secim.yil.max)
                    : secim[aktif] === x.deger;
                return (
                  <button
                    key={x.deger}
                    type="button"
                    aria-pressed={on}
                    onClick={() => (aktif === 'yil' ? yilSec(y) : sec(aktif, x.deger, x))}
                    className={cx(stil.secenek, on && stil.secili)}
                  >
                    {x.ad}
                  </button>
                );
              })}
            </div>
          )}

          {aktif === 'yil' && !tekYil ? (
            <div className={stil.alt}>
              <button
                type="button"
                aria-pressed={Boolean(aralik)}
                onClick={() => setAralik(aralik ? null : { bas: null })}
                className={cx(stil.farketmez, aralik && stil.secili)}
              >
                {aralik ? 'Tek yıl seçeceğim' : 'Yıl aralığı seç'}
              </button>
              <span className={stil.ipucu}>
                {aralik
                  ? 'İki yıl seçtiğinizde aradaki bütün yıllar seçilir.'
                  : 'Birden çok yıl olabilirse aralık seçebilirsiniz.'}
              </span>
            </div>
          ) : null}
          {zorunlu ? null : (
            <div className={stil.alt}>
              <button
                type="button"
                aria-pressed={gecildi(aktif)}
                onClick={() => sec(aktif, null)}
                className={cx(stil.farketmez, gecildi(aktif) && stil.secili)}
              >
                Fark etmez
              </button>
              <span className={stil.ipucu}>Satıcılar bu konuda size seçenek sunar.</span>
            </div>
          )}
        </section>
      ) : (
        <div className={stil.tamam} aria-live="polite">
          <span className={stil.tamamIsaret} aria-hidden="true">
            ✓
          </span>
          <div>
            <p className={stil.tamamBaslik}>Araç seçimi tamam</p>
            <p className={stil.tamamMetin}>{yol.join(' · ')}</p>
            <p className={stil.ipucu}>Değiştirmek isterseniz yukarıdaki kutulara dokunabilirsiniz.</p>
          </div>
        </div>
      )}

      {aktif && hazir && kalanVar && !zorunlu ? (
        <div className={stil.kisaYol}>
          <p>
            <strong>Bu kadarı yeterli.</strong> Kalan soruları cevaplarsanız size daha uygun araçlar gelir.
          </p>
          <button type="button" onClick={hepsiniGec} className={stil.ikincil}>
            Kalanları geç
          </button>
        </div>
      ) : null}

      {/* Katalogda olmayan araç bildirilir, konsoldaki kuyruğa düşer (sahip isteği, 15 Aralık 2026) */}
      <div className={stil.eksik}>
        <EksikAracDugmesi
          kategori={kategori}
          marka={adi('marka') ?? undefined}
          model={adi('model') ?? undefined}
          yil={secim.yil?.min}
        />
      </div>
    </div>
  );
}
