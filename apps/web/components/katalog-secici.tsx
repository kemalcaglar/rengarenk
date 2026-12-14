'use client';

import {
  KATALOG_SUTUN_ADLARI,
  KATALOG_SUTUNLARI,
  KATALOG_ZORUNLU,
  type KatalogSecenek,
  type KatalogSecimi,
  type KatalogSutunu,
  katalogKesin,
  katalogSorgusu,
  secimiDegistir,
  yilTikla,
} from '@rengarenk/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cx } from '../lib/cx';
import { API } from '../lib/istemci';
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
 * Çok sütunlu katalog seçici (sahip kararı, 14 Aralık 2026: "Cascading Multi-Column Selector"). Sütunlar soldan sağa
 * Marka › Model › Yıl › Yakıt › Kasa › Motor › Versiyon › Araç; bir sütunda seçim yapılınca sağında sıradaki açılır.
 * Marka, model ve yıl zorunlu; diğerleri "Fark etmez" denebilir. Yılda iki yıla tıklanınca aralık olur (`tekYil`
 * verilirse tek yıl). Her sütun ayrı istekle gelir; katalog toplu indirilemez.
 */
export function KatalogSecici({
  kategori,
  secim,
  onChange,
  sutunlar = KATALOG_SUTUNLARI,
  tekYil = false,
  kilitli,
}: {
  kategori: string;
  secim: KatalogSecimi;
  onChange: (s: KatalogSecimi, ek: SecimEki) => void;
  /** Gösterilen sütunlar (sırayla); önceki sütunların seçimi `secim` içinde gelir */
  sutunlar?: readonly KatalogSutunu[];
  tekYil?: boolean;
  /** Gösterilmeyen önceki sütunların adları (üstteki satırda yazılır: "Renault Clio") */
  kilitli?: string;
}) {
  const [durumlar, setDurumlar] = useState<Partial<Record<KatalogSutunu, Durum>>>({});
  const [aramalar, setAramalar] = useState<Partial<Record<KatalogSutunu, string>>>({});
  const kaydirici = useRef<HTMLDivElement>(null);

  // Görünen sütunlar: seçilenler ve sıradaki (seçilmemiş, "Fark etmez" denmemiş ilk sütun)
  const gorunen = useMemo(() => {
    const out: KatalogSutunu[] = [];
    for (const k of sutunlar) {
      out.push(k);
      const secildi = k === 'yil' ? secim.yil : secim[k];
      if (!secildi && !secim.farketmez?.includes(k)) break;
    }
    return out;
  }, [sutunlar, secim]);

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
              ? 'Çok fazla istek; biraz sonra tekrar dene.'
              : 'Liste yüklenemedi, tekrar dene.';
          setDurumlar((d) => ({ ...d, [sutun]: { sorgu, yukleniyor: false, hata, secenekler: [] } }));
        });
    }
    return () => {
      canli = false;
    };
  }, [anahtar]);

  // Yeni sütun açılınca sağa kaydır
  const sayi = gorunen.length;
  useEffect(() => {
    const el = kaydirici.current;
    if (el && sayi > 1) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  }, [sayi]);

  const ekiBul = (s: KatalogSecimi): SecimEki => {
    const kasa = durumlar.kasa?.secenekler.find((x) => x.deger === s.kasa);
    const arac = durumlar.arac?.secenekler.find((x) => x.deger === s.arac);
    return { ...(kasa?.tip ? { tip: kasa.tip } : {}), ...(arac?.vites ? { vites: arac.vites } : {}) };
  };
  const sec = (sutun: KatalogSutunu, deger: string | null, secenek?: KatalogSecenek) => {
    const s = secimiDegistir(secim, sutun, deger);
    const ek = ekiBul(s);
    if (sutun === 'kasa' && secenek?.tip) ek.tip = secenek.tip;
    if (sutun === 'arac' && secenek?.vites) ek.vites = secenek.vites;
    onChange(s, ek);
  };
  const yilSec = (yil: number) => {
    const y = tekYil
      ? secim.yil?.min === yil && secim.yil.max === yil
        ? undefined
        : { min: yil, max: yil }
      : yilTikla(secim.yil, yil);
    const s = secimiDegistir(secim, 'yil', '');
    if (y) s.yil = y;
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
  const yol = [kilitli, ...gorunen.map(adi)].filter((x): x is string => Boolean(x));

  return (
    <div className={stil.kap}>
      <p className={stil.yol} aria-live="polite">
        {yol.length ? yol.join(' › ') : 'Marka seçerek başla'}
      </p>
      <div ref={kaydirici} className={stil.sutunlar}>
        {gorunen.map((sutun) => {
          const d = durumlar[sutun];
          const zorunlu = KATALOG_ZORUNLU.includes(sutun);
          const arama = (aramalar[sutun] ?? '').toLocaleLowerCase('tr');
          const liste = (d?.secenekler ?? []).filter(
            (x) => !arama || x.ad.toLocaleLowerCase('tr').includes(arama),
          );
          const fe = secim.farketmez?.includes(sutun) ?? false;
          return (
            <section key={sutun} className={stil.sutun} aria-label={KATALOG_SUTUN_ADLARI[sutun]}>
              <header className={stil.baslik}>
                <span>{KATALOG_SUTUN_ADLARI[sutun]}</span>
                <span className={stil.not}>{zorunlu ? 'Zorunlu' : 'İsteğe bağlı'}</span>
              </header>
              {(d?.secenekler.length ?? 0) > ARAMA_ESIGI ? (
                <input
                  type="search"
                  value={aramalar[sutun] ?? ''}
                  onChange={(e) => setAramalar((a) => ({ ...a, [sutun]: e.target.value }))}
                  placeholder={`${KATALOG_SUTUN_ADLARI[sutun]} ara`}
                  aria-label={`${KATALOG_SUTUN_ADLARI[sutun]} ara`}
                  className={stil.arama}
                />
              ) : null}
              <div role="listbox" aria-label={KATALOG_SUTUN_ADLARI[sutun]} className={stil.liste}>
                {zorunlu ? null : (
                  <button
                    type="button"
                    role="option"
                    aria-selected={fe}
                    onClick={() => sec(sutun, null)}
                    className={cx(stil.oge, stil.farketmez, fe && stil.secili)}
                  >
                    Fark etmez
                  </button>
                )}
                {d?.yukleniyor && !d.secenekler.length ? <p className={stil.bilgi}>Yükleniyor…</p> : null}
                {d?.hata ? (
                  <p role="alert" className={stil.hata}>
                    {d.hata}
                  </p>
                ) : null}
                {d && !d.yukleniyor && !d.hata && d.secenekler.length === 0 ? (
                  <p className={stil.bilgi}>Bu seçimde kayıt yok.</p>
                ) : null}
                {liste.map((x) => {
                  const y = Number(x.deger);
                  const on =
                    sutun === 'yil'
                      ? Boolean(secim.yil && y >= secim.yil.min && y <= secim.yil.max)
                      : secim[sutun] === x.deger;
                  return (
                    <button
                      key={x.deger}
                      type="button"
                      role="option"
                      aria-selected={on}
                      onClick={() => (sutun === 'yil' ? yilSec(y) : sec(sutun, x.deger, x))}
                      className={cx(stil.oge, on && stil.secili)}
                    >
                      <span className={stil.ad}>{x.ad}</span>
                      {x.alt ? <span className={stil.alt}>{x.alt}</span> : null}
                    </button>
                  );
                })}
              </div>
              {sutun === 'yil' && !tekYil ? (
                <p className={stil.ipucu}>Aralık için ikinci bir yıla tıkla.</p>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
