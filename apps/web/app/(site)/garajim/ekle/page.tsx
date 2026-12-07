'use client';

import {
  COLORS,
  type Damage,
  FUELS,
  GARAGE_CATEGORIES,
  GEARBOXES,
  garageVehicleSchema,
  ILLER,
  ilBul,
} from '@rengarenk/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Anahtar, tl, YerPenceresi } from '../../../../components/garaj';
import { FotoBuyutucu, FotoCerceve, KucukFoto } from '../../../../components/garaj-foto';
import { BoyaSemasi } from '../../../../components/sihirbaz/boya';
import { katalogKategorisi, useKatalog } from '../../../../components/sihirbaz/katalog';
import { cx } from '../../../../lib/cx';
import { ApiHatasi, binlik, dosyaYukle, istek, sayiOku, useGiris } from '../../../../lib/istemci';
import type { GarajArac, GarajOzet, GarajVeri, Talipler } from '../tipler';
import stil from './page.module.css';

/** Garaja araç ekle ve düzenle (AracEkle.dc.html; Karar 60): beş adım */

const ADIMLAR = ['Araç', 'Durum', 'Fotoğraf ve ekspertiz', 'Fiyat ve bildirim', 'e-Devlet doğrulaması'];
const BASLIK: [string, string][] = [
  ['Aracını seç', 'Katalogdan seç; teknik bilgiler kendiliğinden gelir.'],
  ['Aracının durumu', 'Talep sahipleri iletilen kartta bunları görür.'],
  ['Fotoğraf ve ekspertiz', 'İlettiğin kişi aracını bu fotoğraflarla görür.'],
  ['Fiyat ve bildirim', 'Beklediğin fiyatı ve ne zaman haber vereceğimizi seç.'],
  ['e-Devlet ile doğrula', 'Aracın gerçekten senin olduğunu Ticaret Bakanlığı üzerinden doğrularız.'],
];
const KATEGORI: Record<(typeof GARAGE_CATEGORIES)[number], [string, string]> = {
  otomobil: ['Otomobil', '#5B8CFF'],
  'arazi-suv-pickup': ['Arazi, SUV & Pickup', '#3DD68C'],
  elektrikli: ['Elektrikli', '#3DD68C'],
  motosiklet: ['Motosiklet', '#FF6FB5'],
  'minivan-panelvan': ['Minivan & Panelvan', '#FFC84A'],
  ticari: ['Ticari', '#FFC84A'],
  karavan: ['Karavan', '#5B8CFF'],
  klasik: ['Klasik', '#FF6FB5'],
};
const BOS_HASAR: Damage = {
  parcalar: {},
  tramer: 0,
  sasiIslem: false,
  podyeIslem: false,
  airbagAcildi: false,
  agirHasar: false,
};
const ISLEMLER = [
  ['agirHasar', 'Ağır hasar kaydı var'],
  ['sasiIslem', 'Şasi işlemi var'],
  ['podyeIslem', 'Podye işlemi var'],
  ['airbagAcildi', 'Airbag açılmış'],
] as const;
const YIL = new Date().getFullYear();

type Veri = GarajVeri;

function Alan({
  id,
  ad,
  alt,
  children,
}: {
  id: string;
  ad: string;
  alt?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={stil.etiket}>
        {ad}
        {alt ? <span className={stil.etiketAlt}> {alt}</span> : null}
      </label>
      {children}
    </div>
  );
}

function Secenekler<T extends string>({
  ad,
  secenekler,
  deger,
  sec,
}: {
  ad: string;
  secenekler: { key: T; ad: string; alt?: string }[];
  deger: T | undefined;
  sec: (k: T | undefined) => void;
}) {
  return (
    <div>
      <span className={stil.etiket}>{ad}</span>
      <div className={stil.cipler}>
        {secenekler.map((s) => {
          const on = deger === s.key;
          return (
            <button
              key={s.key}
              type="button"
              aria-pressed={on}
              onClick={() => sec(on ? undefined : s.key)}
              className={cx(stil.cip, on ? stil.cipOn : undefined)}
            >
              {s.ad}
              {s.alt ? <span className={stil.cipAlt}>{s.alt}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function AracEkle() {
  const giris = useGiris();
  const router = useRouter();
  const [adim, setAdim] = useState(1);
  const [id, setId] = useState<string | null>(null);
  const [o, setO] = useState<GarajOzet | null>(null);
  const [d, setD] = useState<GarajArac | null>(null);
  const [v, setV] = useState<Veri>({
    kategori: 'otomobil',
    yil: YIL - 3,
    km: 0,
    il: '',
    hasar: BOS_HASAR,
    haberVer: true,
  });
  const [hata, setHata] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState<string | null>(null);
  const [yer, setYer] = useState(false);
  const [talip, setTalip] = useState<Talipler | null>(null);
  const [plaka, setPlaka] = useState('');
  const [tckn, setTckn] = useState('');
  const [sonra, setSonra] = useState(false);
  const [raporTarihi, setRaporTarihi] = useState('');
  /** Büyütülen fotoğrafın sırası (aynı sayfada tam ekran, yeni sekme yok) */
  const [buyuk, setBuyuk] = useState<number | null>(null);
  const fotoRef = useRef<HTMLInputElement>(null);
  const raporRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (giris === false) router.replace('/giris?sonra=/garajim/ekle');
    if (!giris) return;
    const q = new URLSearchParams(window.location.search);
    const qid = q.get('id');
    (async () => {
      const x = await istek<GarajOzet>('/garaj');
      setO(x);
      if (qid) {
        const a = await istek<GarajArac>(`/garaj/${qid}`);
        setId(a.id);
        setD(a);
        setV({ ...a.veri, hasar: { ...BOS_HASAR, ...a.veri.hasar } });
        const n = Number(q.get('adim'));
        if (n >= 1 && n <= 5) setAdim(n);
        setTalip(await istek<Talipler>(`/garaj/${a.id}/talipler`).catch(() => null));
      } else {
        setV((e) => ({ ...e, il: x.profil.il ?? '', ilce: x.profil.ilce ?? null }));
        if (x.kapasite.etkin >= x.kapasite.toplam) setYer(true);
      }
    })().catch((e: Error) => setHata(e.message));
  }, [giris, router]);

  const set = <K extends keyof Veri>(k: K, x: Veri[K]) => setV((e) => ({ ...e, [k]: x }));
  const kok = v.kategori as (typeof GARAGE_CATEGORIES)[number];
  const k = useKatalog(
    katalogKategorisi(kok, null),
    v.marka ? { make: v.marka, series: v.seri, model: v.model } : undefined,
  );
  const katalogsuz = k.hazir && (k.makes ?? []).length === 0;
  const il = ilBul(v.il);

  async function kaydet(): Promise<GarajArac | null> {
    const r = garageVehicleSchema.safeParse(v);
    if (!r.success) {
      setHata(r.error.issues[0]?.message ?? 'Bilgileri kontrol et');
      return null;
    }
    try {
      const x = id
        ? await istek<GarajArac>(`/garaj/${id}`, { method: 'PUT', body: v })
        : await istek<GarajArac>('/garaj', { method: 'POST', body: v });
      setId(x.id);
      setD(x);
      if (!id) window.history.replaceState(null, '', `/garajim/ekle?id=${x.id}`);
      return x;
    } catch (e) {
      if (e instanceof ApiHatasi && e.body.code === 'garaj_dolu') setYer(true);
      else throw e;
      return null;
    }
  }

  async function calis(ad: string, fn: () => Promise<unknown>) {
    setMesgul(ad);
    setHata(null);
    try {
      await fn();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(null);
    }
  }

  function gecerli(n: number): string | null {
    if (n === 1) {
      if (!v.marka && !v.markaAd?.trim()) return 'Marka seç';
      if (!v.yil || v.yil < 1900 || v.yil > YIL + 1) return 'Model yılı geçerli değil';
    }
    if (n === 2 && !v.il) return 'Aracın bulunduğu ili seç';
    return null;
  }

  const ileri = () =>
    calis('ileri', async () => {
      const h = gecerli(adim);
      if (h) {
        setHata(h);
        return;
      }
      // Araç ikinci adımın sonunda (konum ve kilometre girilince) garaja yazılır, sonra her adımda güncellenir
      if (adim >= 2 || id) {
        const x = await kaydet();
        if (!x) return;
        if (adim === 3) setTalip(await istek<Talipler>(`/garaj/${x.id}/talipler`).catch(() => null));
      }
      setAdim((a) => Math.min(5, a + 1));
      window.scrollTo({ top: 0 });
    });

  const fotoYukle = (files: FileList) =>
    calis('foto', async () => {
      if (!id) return;
      let son: GarajArac | null = null;
      for (const f of Array.from(files)) son = await dosyaYukle<GarajArac>(`/garaj/${id}/fotolar`, f);
      if (son) setD(son);
    });

  const dogrula = () =>
    calis('dogrula', async () => {
      if (!id) return;
      setD(await istek<GarajArac>(`/garaj/${id}/dogrula`, { method: 'POST', body: { plaka, tckn } }));
      setTckn('');
    });
  const kontrol = () =>
    calis('kontrol', async () => {
      if (!id) return;
      setD(await istek<GarajArac>(`/garaj/${id}/dogrula/kontrol`, { method: 'POST' }));
    });

  const e = d?.dogrulama;
  const sonuc = adim === 5 && (sonra || e === 'BEKLIYOR' || e === 'DOGRULANDI');
  const fotoSinir = o?.fotoSinir ?? { min: 4, max: 20 };
  const fotolar = d?.fotolar ?? [];
  const parcaSay = Object.values(v.hasar.parcalar).filter((x) => x && x !== 'orijinal').length;
  const ad = [k.adlar.make ?? v.markaAd, k.adlar.series ?? k.adlar.model ?? v.modelAd, v.yil]
    .filter(Boolean)
    .join(' ');
  const kusaklar = k.kusaklar.filter((x) => !v.yil || (Number(v.yil) >= x.min && Number(v.yil) <= x.max));
  const ucretsizYer = o
    ? o.kapasite.etkin < o.kapasite.ucretsiz || (id !== null && o.kapasite.ekler.length === 0)
    : true;

  const ozet: [string, string, string?][] = [
    ['Kategori', KATEGORI[kok]?.[0] ?? v.kategori],
    ['Kilometre', adim > 1 || id ? `${binlik(Number(v.km))} km` : '—'],
    ['Tramer', adim > 1 || id ? (v.hasar.tramer ? `${binlik(v.hasar.tramer)} TL` : 'Yok') : '—'],
    ['Boya', adim > 1 || id ? (parcaSay ? `${parcaSay} parça` : 'Orijinal') : '—'],
    ['Fotoğraf', fotolar.length ? `${fotolar.length}${d?.ekspertiz ? ' · ekspertiz var' : ''}` : '—'],
    ['Beklediğin fiyat', v.beklenenFiyat ? tl(Number(v.beklenenFiyat)) : '—'],
    [
      'e-Devlet',
      e === 'DOGRULANDI'
        ? 'Doğrulandı'
        : e === 'BEKLIYOR'
          ? 'Onay bekleniyor'
          : e === 'REDDEDILDI'
            ? 'Doğrulanamadı'
            : id
              ? 'Taslak'
              : 'Henüz değil',
      e === 'DOGRULANDI' ? '#11683F' : e ? '#7A5300' : '#5A6073',
    ],
  ];

  return (
    <div className={`rr-sayfa ${stil.sayfa}`}>
      <ol aria-label="Adımlar" className={stil.adimlar}>
        {ADIMLAR.map((l, i) => {
          const n = i + 1;
          const on = n === adim;
          const bitti = n < adim;
          return (
            <li key={l} className={stil.adimOge}>
              <button
                type="button"
                aria-current={on ? 'step' : undefined}
                disabled={!id && n > adim}
                onClick={() => setAdim(n)}
                className={stil.adimDugme}
              >
                <span className={cx(stil.adimCubuk, on || bitti ? stil.adimCubukOn : undefined)} />
                <span className={stil.adimSatir}>
                  <span
                    className={cx(stil.adimNo, on ? stil.adimNoOn : bitti ? stil.adimNoBitti : undefined)}
                  >
                    {bitti ? '✓' : n}
                  </span>
                  <span className={cx(stil.adimAd, on || bitti ? stil.adimAdOn : undefined)}>{l}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <main className={stil.govde}>
        <div className={stil.ana}>
          <p className={stil.adimYazi}>Adım {adim} / 5</p>
          <h1 className={stil.baslik1}>{BASLIK[adim - 1]?.[0]}</h1>
          <p className={stil.altBaslik}>{BASLIK[adim - 1]?.[1]}</p>

          {hata ? (
            <p role="alert" className={stil.hata}>
              {hata}
            </p>
          ) : null}

          {adim === 1 ? (
            <>
              <span className={stil.etiket}>Kategori</span>
              <div className={stil.cipler}>
                {GARAGE_CATEGORIES.map((c) => {
                  const on = v.kategori === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setV((x) => ({
                          ...x,
                          kategori: c,
                          marka: undefined,
                          seri: undefined,
                          model: undefined,
                          kasa: undefined,
                          paket: undefined,
                        }))
                      }
                      className={cx(stil.cip, on ? stil.cipOn : undefined)}
                    >
                      <span className={stil.nokta} style={{ background: KATEGORI[c][1] }} />
                      {KATEGORI[c][0]}
                    </button>
                  );
                })}
              </div>
              <p className={stil.not}>
                Garaja plakalı kara taşıtları eklenir. Deniz ve hava araçlarının e-Devlet doğrulaması olmadığı
                için eklenemez.
              </p>
              <div className={stil.izgara}>
                {katalogsuz ? (
                  <>
                    <Alan id="g-marka" ad="Marka">
                      <input
                        id="g-marka"
                        value={v.markaAd ?? ''}
                        onChange={(x) => set('markaAd', x.target.value)}
                        className={stil.girdi}
                      />
                    </Alan>
                    <Alan id="g-model" ad="Model">
                      <input
                        id="g-model"
                        value={v.modelAd ?? ''}
                        onChange={(x) => set('modelAd', x.target.value)}
                        className={stil.girdi}
                      />
                    </Alan>
                  </>
                ) : (
                  <>
                    <Alan id="g-marka" ad="Marka">
                      <select
                        id="g-marka"
                        value={v.marka ?? ''}
                        onChange={(x) =>
                          setV((y) => ({
                            ...y,
                            marka: x.target.value || undefined,
                            seri: undefined,
                            model: undefined,
                            kasa: undefined,
                            paket: undefined,
                          }))
                        }
                        className={stil.girdi}
                      >
                        <option value="">{k.hazir ? 'Marka seç' : 'Yükleniyor…'}</option>
                        {(k.makes ?? []).map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </Alan>
                    <Alan id="g-seri" ad="Seri">
                      <select
                        id="g-seri"
                        value={v.seri ?? ''}
                        disabled={!k.series?.length}
                        onChange={(x) =>
                          setV((y) => ({
                            ...y,
                            seri: x.target.value || undefined,
                            model: undefined,
                            kasa: undefined,
                            paket: undefined,
                          }))
                        }
                        className={stil.girdi}
                      >
                        <option value="">Seri seç</option>
                        {(k.series ?? []).map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </Alan>
                  </>
                )}
                <Alan id="g-yil" ad="Model yılı">
                  <select
                    id="g-yil"
                    value={String(v.yil ?? '')}
                    onChange={(x) => set('yil', Number(x.target.value))}
                    className={stil.girdi}
                  >
                    {Array.from({ length: YIL + 2 - 1950 }, (_, i) => YIL + 1 - i).map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </Alan>
                {katalogsuz ? null : (
                  <Alan id="g-motor" ad="Motor">
                    <select
                      id="g-motor"
                      value={v.model ?? ''}
                      disabled={!k.models?.length}
                      onChange={(x) =>
                        setV((y) => ({ ...y, model: x.target.value || undefined, paket: undefined }))
                      }
                      className={stil.girdi}
                    >
                      <option value="">Motor seç</option>
                      {(k.models ?? []).map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </Alan>
                )}
              </div>
              {kusaklar.length ? (
                <Secenekler
                  ad="Kasa ve makyaj"
                  secenekler={kusaklar.map((x) => ({ key: x.value, ad: x.label, alt: x.alt }))}
                  deger={v.kasa}
                  sec={(x) => set('kasa', x)}
                />
              ) : null}
              <div className={stil.ucSutun}>
                {k.paketler.length ? (
                  <Secenekler
                    ad="Paket"
                    secenekler={k.paketler.map((p) => ({ key: p.key, ad: p.name }))}
                    deger={v.paket}
                    sec={(x) => set('paket', x)}
                  />
                ) : null}
                <Secenekler
                  ad="Yakıt"
                  secenekler={FUELS.map((f) => ({ key: f.key, ad: f.ad }))}
                  deger={v.yakit}
                  sec={(x) => set('yakit', x)}
                />
                <Secenekler
                  ad="Vites"
                  secenekler={GEARBOXES.map((f) => ({ key: f.key, ad: f.ad }))}
                  deger={v.vites}
                  sec={(x) => set('vites', x)}
                />
              </div>
              {v.marka && v.model ? (
                <div className={stil.eslesti}>
                  <strong>Katalogda eşleşti:</strong>{' '}
                  {[k.adlar.make, k.adlar.series, k.adlar.model].join(' ')} · {v.yil}. Teknik özellikler
                  kartında kendiliğinden görünür, ayrıca yazman gerekmez.
                </div>
              ) : null}
            </>
          ) : null}

          {adim === 2 ? (
            <>
              <div className={stil.izgara}>
                <Alan id="g-km" ad="Kilometre">
                  <input
                    id="g-km"
                    inputMode="numeric"
                    value={v.km ? binlik(Number(v.km)) : ''}
                    onChange={(x) => set('km', sayiOku(x.target.value) ?? 0)}
                    className={stil.girdi}
                  />
                </Alan>
                <Alan id="g-renk" ad="Renk">
                  <select
                    id="g-renk"
                    value={v.renk ?? ''}
                    onChange={(x) => set('renk', (x.target.value || undefined) as Veri['renk'])}
                    className={stil.girdi}
                  >
                    <option value="">Seç</option>
                    {COLORS.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.ad}
                      </option>
                    ))}
                  </select>
                </Alan>
                <Alan id="g-tramer" ad="Tramer kaydı (TL)">
                  <input
                    id="g-tramer"
                    inputMode="numeric"
                    value={v.hasar.tramer ? binlik(v.hasar.tramer) : ''}
                    placeholder="0"
                    onChange={(x) => set('hasar', { ...v.hasar, tramer: sayiOku(x.target.value) ?? 0 })}
                    className={stil.girdi}
                  />
                  <span className={stil.ipucu}>Yoksa 0 yaz.</span>
                </Alan>
                <Alan id="g-il" ad="Aracın bulunduğu il">
                  <select
                    id="g-il"
                    value={v.il ?? ''}
                    onChange={(x) => setV((y) => ({ ...y, il: x.target.value, ilce: null }))}
                    className={stil.girdi}
                  >
                    <option value="">İl seç</option>
                    {ILLER.map((i) => (
                      <option key={i.plaka} value={i.ad}>
                        {i.ad}
                      </option>
                    ))}
                  </select>
                </Alan>
                <Alan id="g-ilce" ad="İlçe">
                  <select
                    id="g-ilce"
                    value={v.ilce ?? ''}
                    disabled={!il}
                    onChange={(x) => set('ilce', x.target.value || null)}
                    className={stil.girdi}
                  >
                    <option value="">İlçe seç</option>
                    {(il?.ilceler ?? []).map((i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </Alan>
              </div>
              <span className={stil.etiket}>Boya ve değişen</span>
              <p className={stil.not}>Parçaya dokundukça durumu değişir.</p>
              <BoyaSemasi
                beyan
                value={{ limit: 0, parts: v.hasar.parcalar }}
                onChange={(b) => set('hasar', { ...v.hasar, parcalar: b.parts as Damage['parcalar'] })}
              />
              <div className={stil.islemler}>
                {ISLEMLER.map(([key, metin]) => (
                  <label key={key} className={stil.isaretSatir}>
                    <input
                      type="checkbox"
                      className="rr-isaret"
                      checked={Boolean(v.hasar[key])}
                      onChange={(x) => set('hasar', { ...v.hasar, [key]: x.target.checked })}
                    />
                    <span>{metin}</span>
                  </label>
                ))}
              </div>
              <Alan id="g-not" ad="Araç hakkında not" alt="(isteğe bağlı, iletilen kartta görünür)">
                <textarea
                  id="g-not"
                  rows={3}
                  maxLength={1000}
                  value={v.aciklama ?? ''}
                  onChange={(x) => set('aciklama', x.target.value)}
                  className={stil.girdi}
                />
                <span className={stil.ipucu}>Telefon, IBAN ve bağlantı yazılırsa kartta gizlenir.</span>
              </Alan>
            </>
          ) : null}

          {adim === 3 ? (
            <>
              <input
                ref={fotoRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                hidden
                onChange={(x) => {
                  if (x.target.files?.length) fotoYukle(x.target.files);
                  x.target.value = '';
                }}
              />
              <input
                ref={raporRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                hidden
                onChange={(x) => {
                  const f = x.target.files?.[0];
                  x.target.value = '';
                  if (!f || !id) return;
                  calis('rapor', async () =>
                    setD(await dosyaYukle<GarajArac>(`/garaj/${id}/ekspertiz?tarih=${raporTarihi}`, f)),
                  );
                }}
              />
              <div className={stil.fotolar}>
                {fotolar.map((f, i) => (
                  <div key={f.id} className={stil.foto}>
                    <button
                      type="button"
                      aria-label={`Fotoğraf ${i + 1} · büyüt`}
                      onClick={() => setBuyuk(i)}
                      className={stil.fotoBuyut}
                    >
                      <KucukFoto src={f.url} alt={`Fotoğraf ${i + 1}`} />
                    </button>
                    {i === 0 ? <span className={stil.kapak}>Kapak</span> : null}
                    <span className={stil.fotoDugmeler}>
                      {i > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            calis('sira', async () =>
                              setD(
                                await istek<GarajArac>(`/garaj/${id}/fotolar/${f.id}/kapak`, {
                                  method: 'POST',
                                }),
                              ),
                            )
                          }
                          className={stil.fotoDugme}
                        >
                          Kapak yap
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() =>
                          calis('sil', async () =>
                            setD(
                              await istek<GarajArac>(`/garaj/${id}/fotolar/${f.id}`, { method: 'DELETE' }),
                            ),
                          )
                        }
                        className={stil.fotoDugme}
                      >
                        Sil
                      </button>
                    </span>
                  </div>
                ))}
                {fotolar.length < fotoSinir.max ? (
                  <button
                    type="button"
                    disabled={mesgul === 'foto'}
                    onClick={() => fotoRef.current?.click()}
                    className={stil.fotoEkle}
                  >
                    {mesgul === 'foto' ? 'Yükleniyor…' : '+ Fotoğraf ekle'}
                  </button>
                ) : null}
              </div>
              <div className={stil.bilgi}>
                <span>
                  <strong>Fotoğraflarda plakan görünmesin.</strong> En az {fotoSinir.min}, en fazla{' '}
                  {fotoSinir.max} fotoğraf; başka ilandan alınmış fotoğraf kabul edilmez. Şu an{' '}
                  {fotolar.length}.
                </span>
              </div>
              <span className={stil.etiket}>
                Ekspertiz raporu <span className={stil.etiketAlt}>(isteğe bağlı, PDF ya da fotoğraf)</span>
              </span>
              <div className={stil.rapor}>
                <span className={stil.raporTur}>{d?.ekspertiz ? 'PDF' : '—'}</span>
                <div className={stil.minSifir}>
                  <strong className={stil.raporAd}>{d?.ekspertiz?.ad ?? 'Rapor yüklenmedi'}</strong>
                  {d?.ekspertiz?.tarih ? (
                    <span className={stil.ipucu}>Rapor tarihi {d.ekspertiz.tarih}</span>
                  ) : null}
                </div>
                <input
                  aria-label="Rapor tarihi"
                  type="date"
                  value={raporTarihi}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(x) => setRaporTarihi(x.target.value)}
                  className={stil.tarihGirdi}
                />
                <button
                  type="button"
                  disabled={!raporTarihi || mesgul === 'rapor'}
                  onClick={() => raporRef.current?.click()}
                  className={stil.ikincil}
                >
                  {d?.ekspertiz ? 'Değiştir' : 'Dosya seç'}
                </button>
                {d?.ekspertiz ? (
                  <button
                    type="button"
                    onClick={() =>
                      calis('raporSil', async () =>
                        setD(await istek<GarajArac>(`/garaj/${id}/ekspertiz`, { method: 'DELETE' })),
                      )
                    }
                    className={stil.metinDugme}
                  >
                    Kaldır
                  </button>
                ) : null}
              </div>
              <p className={stil.not}>
                Rapor iletilen kartta açılır. Raporda plaka ya da kimlik bilgin görünüyorsa yüklemeden önce
                kapat.
              </p>
            </>
          ) : null}

          {adim === 4 ? (
            <>
              <div className={stil.ikiSutun}>
                <div>
                  <label htmlFor="g-fiyat" className={stil.etiket}>
                    Beklediğin fiyat <span className={stil.etiketAlt}>(isteğe bağlı)</span>
                  </label>
                  <div className={stil.tlKutu}>
                    <input
                      id="g-fiyat"
                      inputMode="numeric"
                      value={v.beklenenFiyat ? binlik(Number(v.beklenenFiyat)) : ''}
                      onChange={(x) => set('beklenenFiyat', sayiOku(x.target.value) ?? null)}
                      className={stil.tlGirdi}
                    />
                    <span className={stil.tlEk}>TL</span>
                  </div>
                  <p className={stil.not}>
                    Yalnızca sana görünür. Aracı ilettiğinde kartta göstermeyi seçebilirsin.
                  </p>
                </div>
                <div className={stil.talipKutu}>
                  <span className={stil.ipucu}>Bugün bu araca uyan talepler</span>
                  <strong className={stil.talipSayi}>{talip ? `${talip.sayi} talep` : '…'}</strong>
                  {talip?.butceMax ? (
                    <span className={stil.ipucu}>
                      Bütçeler{' '}
                      {talip.butceMin && talip.butceMin !== talip.butceMax
                        ? `${binlik(talip.butceMin)} – ${tl(talip.butceMax)}`
                        : tl(talip.butceMax)}{' '}
                      arasında
                    </span>
                  ) : null}
                  <span className={stil.ipucu}>Kasko değeri gösterilmez.</span>
                </div>
              </div>
              <div className={stil.haberKutu}>
                <Anahtar
                  acik={v.haberVer !== false}
                  degis={() => set('haberVer', v.haberVer === false)}
                  baslik="Alıcı çıkarsa haber ver"
                  alt="Aracına uyan yeni talep açılınca haber veririz. Haftada en fazla 3 bildirim."
                />
                <p className={stil.not}>
                  Bildirimin hangi kanaldan geleceği{' '}
                  <Link href="/ayarlar" className={stil.bag}>
                    Ayarlar › Bildirimler
                  </Link>
                  'deki tercihlerine göre.
                </p>
              </div>
              <span className={stil.etiket}>
                Hatırlatmalar <span className={stil.etiketAlt}>(isteğe bağlı)</span>
              </span>
              <p className={stil.not}>Bitiş tarihinden 30 ve 7 gün önce haber veririz.</p>
              <div className={stil.izgara}>
                {(
                  [
                    ['muayene', 'Muayene bitişi'],
                    ['trafik', 'Trafik sigortası bitişi'],
                    ['kasko', 'Kasko bitişi'],
                  ] as const
                ).map(([key, etiket]) => (
                  <Alan key={key} id={`g-${key}`} ad={etiket}>
                    <input
                      id={`g-${key}`}
                      type="date"
                      value={v[key] ?? ''}
                      onChange={(x) => set(key, x.target.value || null)}
                      className={stil.girdi}
                    />
                  </Alan>
                ))}
              </div>
            </>
          ) : null}

          {adim === 5 && !sonuc ? (
            <>
              {e === 'REDDEDILDI' ? (
                <p className={stil.hata}>
                  Doğrulanamadı{d?.eidsNot ? `: ${d.eidsNot}` : ''}. Bilgileri kontrol edip yeniden dene.
                </p>
              ) : null}
              <div className={stil.izgara}>
                <Alan id="g-plaka" ad="Plaka">
                  <input
                    id="g-plaka"
                    placeholder="34 ABC 123"
                    value={plaka}
                    autoComplete="off"
                    onChange={(x) => setPlaka(x.target.value.toLocaleUpperCase('tr-TR'))}
                    className={stil.girdi}
                  />
                </Alan>
                <Alan id="g-tckn" ad="T.C. kimlik numaran">
                  <input
                    id="g-tckn"
                    inputMode="numeric"
                    maxLength={11}
                    autoComplete="off"
                    value={tckn}
                    onChange={(x) => setTckn(x.target.value.replace(/\D/g, ''))}
                    className={stil.girdi}
                  />
                  <span className={stil.ipucu}>Ruhsatta sahip olarak sen yazılı olmalısın.</span>
                </Alan>
              </div>
              <ol className={stil.yol}>
                {[
                  [
                    'İsteği biz açarız',
                    "Plaka ve kimlik numaranla Ticaret Bakanlığı'nın ilan doğrulama sistemine (EİDS).",
                  ],
                  [
                    "e-Devlet'te onaylarsın",
                    '"İlan Doğrulama" ekranında Rengarenksite\'nin isteğine onay ver.',
                  ],
                  ['Garajına döner', 'Aracın "doğrulandı" olur; iletebilir ve takasa koyabilirsin.'],
                ].map(([b, a], i) => (
                  <li key={b} className={stil.yolAdim}>
                    <span className={stil.yolNo}>{i + 1}</span>
                    <strong className={stil.yolBaslik}>{b}</strong>
                    <span className={stil.ipucu}>{a}</span>
                  </li>
                ))}
              </ol>
              <div className={stil.bilgi}>
                <span>
                  Plakan ve kimlik numaran şifreli saklanır, hiçbir ekranda ve kartta gösterilmez; yalnızca
                  doğrulama için kullanılır. Karar gelince kimlik numaran silinir.{' '}
                  <Link href="/kvkk" className={stil.bag}>
                    Aydınlatma metni
                  </Link>
                </span>
              </div>
              <div className={stil.dugmeler}>
                <button
                  type="button"
                  disabled={mesgul === 'dogrula' || !plaka || tckn.length !== 11}
                  onClick={dogrula}
                  className={stil.birincil}
                >
                  {mesgul === 'dogrula' ? 'Gönderiliyor…' : "e-Devlet'e gönder ve onayla"}
                </button>
                <button type="button" onClick={() => setSonra(true)} className={stil.ikincil}>
                  Sonra doğrula
                </button>
              </div>
              <p className={stil.not}>
                Sonra doğrularsan araç garajına taslak olarak girer: talip olanları görürsün ve hatırlatmalar
                çalışır, ama iletemez ve takasa koyamazsın.
              </p>
            </>
          ) : null}

          {sonuc ? (
            <div className={stil.sonuc}>
              <span
                className={stil.sonucIkon}
                style={{ background: e === 'DOGRULANDI' ? '#E7FAF0' : '#FFF6DF' }}
                aria-hidden="true"
              >
                {e === 'DOGRULANDI' ? '✓' : e === 'BEKLIYOR' ? '…' : '•'}
              </span>
              {e === 'DOGRULANDI' ? (
                <>
                  <h2 className={stil.sonucBaslik}>Aracın garajında, e-Devlet ile doğrulandı</h2>
                  <p className={stil.sonucMetin}>
                    {talip?.sayi
                      ? `Aracına uyan ${talip.sayi} talep var. Uygun olanlara aracını garajından iletebilirsin.`
                      : 'Aracına uyan bir talep açıldığında haber veririz.'}
                  </p>
                </>
              ) : e === 'BEKLIYOR' ? (
                <>
                  <h2 className={stil.sonucBaslik}>e-Devlet onayın bekleniyor</h2>
                  <p className={stil.sonucMetin}>
                    {d?.eidsNot ??
                      'e-Devlet\'te onay verdiysen birkaç dakika içinde garajında "doğrulandı" görünür. Bu sayfayı kapatabilirsin; sonuç gelince haber veririz.'}
                  </p>
                </>
              ) : (
                <>
                  <h2 className={stil.sonucBaslik}>Aracın garajında, taslak olarak</h2>
                  <p className={stil.sonucMetin}>
                    Talip olanları görebilirsin. İletmek ve takasa koymak için garajındaki "e-Devlet ile
                    doğrula" düğmesini kullan.
                  </p>
                </>
              )}
              <div className={stil.dugmeler}>
                {e === 'BEKLIYOR' ? (
                  <button
                    type="button"
                    disabled={mesgul === 'kontrol'}
                    onClick={kontrol}
                    className={stil.birincil}
                  >
                    Onay verdim, kontrol et
                  </button>
                ) : null}
                {e === 'BEKLIYOR' ? (
                  <a
                    href="https://www.turkiye.gov.tr"
                    target="_blank"
                    rel="noreferrer"
                    className={stil.ikincil}
                  >
                    e-Devlet'i aç
                  </a>
                ) : null}
                <Link href="/garajim" className={e === 'BEKLIYOR' ? stil.metinDugme : stil.birincil}>
                  {e === 'DOGRULANDI' ? 'Talip olanları gör' : 'Garajıma dön'}
                </Link>
              </div>
            </div>
          ) : null}

          {!sonuc ? (
            <div className={stil.altDugmeler}>
              <button
                type="button"
                disabled={adim === 1}
                onClick={() => setAdim((a) => Math.max(1, a - 1))}
                className={stil.ikincil}
              >
                Geri
              </button>
              {adim < 5 ? (
                <button type="button" disabled={Boolean(mesgul)} onClick={ileri} className={stil.birincil}>
                  {mesgul === 'ileri' ? 'Kaydediliyor…' : 'Devam'}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {buyuk !== null && fotolar.length ? (
          <FotoBuyutucu
            fotolar={fotolar.map((f) => f.url)}
            baslangic={Math.min(buyuk, fotolar.length - 1)}
            ad={ad || 'Araç'}
            kapat={() => setBuyuk(null)}
          />
        ) : null}
        <aside className={stil.yan}>
          <div className={stil.yanKart}>
            <span className={stil.yanEtiket}>{id ? 'Garajındaki araç' : 'Garajına eklenecek'}</span>
            <div className={stil.yanGorsel}>
              {fotolar[0] ? (
                <FotoCerceve
                  src={fotolar[0].url}
                  alt={ad || 'Araç'}
                  oran="16 / 10"
                  onClick={() => setBuyuk(0)}
                />
              ) : null}
            </div>
            <strong className={stil.yanAd}>{ad || 'Araç seçilmedi'}</strong>
            <dl className={stil.yanListe}>
              {ozet.map(([kk, vv, renk]) => (
                <div key={kk} className={stil.yanSatir}>
                  <dt className={stil.yanDt}>{kk}</dt>
                  <dd className={stil.yanDd} style={renk ? { color: renk } : undefined}>
                    {vv}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          {o ? (
            <div className={stil.yerKart}>
              <strong>Garaj yerin</strong>{' '}
              {ucretsizYer ? (
                <>
                  Bu araç garajındaki <strong>ücretsiz yeri</strong> kullanır. Bir araç daha eklemek için ek
                  garaj yeri gerekir (12 ay).
                </>
              ) : (
                <>
                  {o.kapasite.etkin} / {o.kapasite.toplam} dolu. Ek garaj yeri {tl(o.urun.tl)} / 12 ay.
                </>
              )}
            </div>
          ) : null}
        </aside>
      </main>

      {yer && o ? (
        <YerPenceresi
          fiyat={o.urun.tl}
          dolu
          kapat={() => {
            setYer(false);
            if (!id) router.push('/garajim');
          }}
        />
      ) : null}
    </div>
  );
}
