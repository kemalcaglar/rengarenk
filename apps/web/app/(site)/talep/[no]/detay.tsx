'use client';

import {
  boyaKabulMetni,
  type CategoryField,
  type CategoryRules,
  motorGucuYaz,
  PAINT_PARTS,
  PAINT_STATES,
  SIHIRBAZDA_SORULMAZ,
  saatYaz,
  type TeknikOzet,
  takasButcesi,
} from '@rengarenk/shared';
import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';
import { AciklamaGoster } from '../../../../components/aciklama';
import { AracKapak } from '../../../../components/arac-kapak';
import { AracSemasiGorunum } from '../../../../components/arac-semasi';
import { Banner } from '../../../../components/banner';
import { GarajIletKutusu, TakasKarti, type TakasKartVeri } from '../../../../components/garaj';
import { GorselBuyut } from '../../../../components/gorsel-buyut';
import { IlkMesaj } from '../../../../components/ilk-mesaj';
import { Sikayet } from '../../../../components/sikayet';
import { TeknikTablo } from '../../../../components/teknik-tablo';
import { useBayrak } from '../../../../lib/bayrak';
import { cx } from '../../../../lib/cx';
import { API, istek, useGiris } from '../../../../lib/istemci';
import { butceAraligi, deger, etiket, uzunTarih } from '../../../../lib/talep-bicim';
import stil from './detay.module.css';

type Values = Record<string, unknown>;

/** Kapaktaki yıl: "2019–2023", "2019 ve sonrası", "2015 ve öncesi" */
const kapakYil = (y?: { min?: number; max?: number }) =>
  y?.min && y.max
    ? y.min === y.max
      ? `${y.min}`
      : `${y.min}–${y.max}`
    : y?.min
      ? `${y.min} ve sonrası`
      : y?.max
        ? `${y.max} ve öncesi`
        : null;
/** Temsilî görsel (Karar 34; konsoldan yüklenir, logo ve plaka bulanıklaştırması otomatik) */
interface Foto {
  id: string;
  url: string;
  width: number;
  height: number;
  caption: string;
}
export interface TalepVeri {
  no: number;
  status: string;
  baslik: string;
  category: { slug: string; name: string };
  il: string | null;
  ilce: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  data: { alanlar: Values; alternatifler: Values[] };
  schema: { version: number; fields: CategoryField[]; rules: CategoryRules };
  gorunum: {
    katalog: { marka: string | null; seri: string | null; model: string | null };
    alternatifler: {
      kasa: { value: string; label: string; yillar: string | null; foto: Foto | null }[];
      /** Alternatifin görseli (kasa, yıl ya da model geneli); yoksa marka ve model kapağı */
      foto?: Foto | null;
      /** Versiyonlar */
      paket: string[];
      motor: string | null;
      /** Katalogdaki araç (dosyadaki tam adı) */
      arac: string | null;
      teknik: { label: string; value: string }[];
      teknikOrnek: string | null;
      /** Ayrıntılı teknik özellikler, motor sürümü başına */
      motorlar?: { ad: string; model?: string; ozet: TeknikOzet }[];
    }[];
  };
  /** Garajdan takasa konan araç (Karar 62) */
  takas?: TakasKartVeri | null;
  owner: {
    name: string;
    memberSince: string;
    isYou: boolean;
    favori: boolean;
    phone: string | null;
    phoneHidden: boolean;
    whatsapp: boolean;
    /** Aranabilir saatler (Karar 29): dışındaysa numara ve WhatsApp gizli */
    aramaSaati?: { bas: number; bit: number; simdiGizli: boolean } | null;
  };
}

/** Talep sayfası › portföyden uyan araç (`GET /talepler/:no/uyanlar`) */
interface Uyan {
  id: string;
  hesap: string;
  ad: string;
  km: number;
  skor: number;
  uyum: string;
}
type Satir = { grup: 'arac' | 'tercih' | 'hasar'; label: string; value: string };
const GRUPLAR = [
  { k: 'arac', ad: 'Araç', renk: 'var(--rr-mavi, #5B8CFF)' },
  { k: 'tercih', ad: 'Tercihler', renk: 'var(--rr-pembe, #FF6FB5)' },
  { k: 'hasar', ad: 'Hasar ve takas', renk: 'var(--rr-sari, #FFC84A)' },
] as const;

const BOYA_AD: Record<string, string> = {
  orijinal: 'Orijinal olmalı',
  lokal: 'Lokal boya kabul',
  boya: 'Boya kabul',
  degisen: 'Değişen kabul',
};

/** "0 (532) 777 10 01" */
const telefon = (e164: string) => {
  const d = e164.replace(/\D/g, '').replace(/^90/, '');
  return `0 (${d.slice(0, 3)}) ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8, 10)}`;
};
/** Sayının okunuşuna göre ayrılma eki: 2025'ten, 2026'dan, 2027'den, 2030'dan */
function denEki(n: number) {
  const birler: Record<number, string> = {
    1: 'den',
    2: 'den',
    3: 'ten',
    4: 'ten',
    5: 'ten',
    6: 'dan',
    7: 'den',
    8: 'den',
    9: 'dan',
  };
  const onlar: Record<number, string> = {
    1: 'dan',
    2: 'den',
    3: 'dan',
    4: 'tan',
    5: 'den',
    6: 'tan',
    7: 'ten',
    8: 'den',
    9: 'dan',
  };
  if (n % 10) return birler[n % 10] as string;
  if (n % 100) return onlar[(n / 10) % 10] as string;
  return 'den'; // yüz, bin
}
/** "Kasım 2025'ten beri üye" */
const uyelik = (iso: string) => {
  const d = new Date(iso);
  const ay = new Intl.DateTimeFormat('tr-TR', { month: 'long', timeZone: 'Europe/Istanbul' }).format(d);
  const yil = Number(
    new Intl.DateTimeFormat('tr-TR', { year: 'numeric', timeZone: 'Europe/Istanbul' }).format(d),
  );
  return `${ay} ${yil}'${denEki(yil)} beri üye`;
};

export function TalepDetay({
  t,
  ustKategori,
  benzer,
}: {
  t: TalepVeri;
  api?: string;
  ustKategori: { slug: string; name: string } | null;
  benzer: { no: number; baslik: string; il: string | null; yilMin: number | null; yilMax: number | null }[];
}) {
  const giris = useGiris();
  const garaj = useBayrak('garaj');
  const [alt, setAlt] = useState(0);
  const [sekme, setSekme] = useState<'aciklama' | 'teknik'>('aciklama');
  const [sahip, setSahip] = useState(t.owner);
  const [goster, setGoster] = useState(false);
  const [paylasildi, setPaylasildi] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  // İlk mesaj (Karar 08, 11): yazıldıysa sohbete gider; kalan günlük hak iletişim kutusunda yazar
  const [mesaj, setMesaj] = useState<{
    kendi: boolean;
    yazildi: string | null;
    gunluk: { toplam: number; kalan: number } | null;
    hesaplar: { galeri: boolean }[];
  } | null>(null);
  const [pencere, setPencere] = useState(false);
  // Galeri üyesine bu talebe uyan kendi portföy araçları (yalnızca ona görünür)
  const [uyanlar, setUyanlar] = useState<Uyan[]>([]);
  const [kartArac, setKartArac] = useState<Uyan | null>(null);
  const [sikayet, setSikayet] = useState(false);

  // Favori (Karar 06.4): misafir önce giriş yapar; kendi talebi favoriye eklenmez
  async function favori() {
    if (!giris) {
      window.location.href = `/giris?sonra=/talep/${t.no}`;
      return;
    }
    const yeni = !sahip.favori;
    setFavBusy(true);
    setSahip((o) => ({ ...o, favori: yeni }));
    try {
      await istek(`/favorites/${t.no}`, { method: yeni ? 'PUT' : 'DELETE' });
    } catch {
      setSahip((o) => ({ ...o, favori: !yeni }));
    } finally {
      setFavBusy(false);
    }
  }

  // Görüntülenme (Taleplerim istatistiği): giriş durumu belli olunca bir kez; sunucu sahibi ve tekrarı saymaz
  useEffect(() => {
    if (giris === null || t.status !== 'PUBLISHED') return;
    istek(`/talepler/${t.no}/goruntu`, { method: 'POST' }).catch(() => undefined);
  }, [giris, t.no, t.status]);

  // Giriş yapmış kullanıcı için izin verilen telefon numarası (Karar 11.4)
  useEffect(() => {
    if (giris)
      istek<TalepVeri>(`/talepler/${t.no}`)
        .then((x) => setSahip(x.owner))
        .catch(() => undefined);
  }, [giris, t.no]);
  useEffect(() => {
    if (giris)
      istek<{ araclar: Uyan[] }>(`/talepler/${t.no}/uyanlar`)
        .then((r) => setUyanlar(r.araclar))
        .catch(() => undefined);
  }, [giris, t.no]);
  useEffect(() => {
    if (giris)
      istek<NonNullable<typeof mesaj>>(`/talepler/${t.no}/mesaj`)
        .then(setMesaj)
        .catch(() => undefined);
  }, [giris, t.no]);

  const f = t.schema.fields;
  const a = t.data.alternatifler[alt] ?? {};
  const g = t.gorunum.alternatifler[alt];
  const cokAlt = t.data.alternatifler.length > 1;
  const altAd = `Alternatif ${alt + 1}`;
  // Galeri: alternatifin bütün görselleri (kasa görselleri, sonra alternatifin görseli); aynı görsel bir kez. Talebe
  // ileride eklenecek görseller de bu listeye girer (sahip isteği, 15 Aralık 2026: tasarım çok görselde bozulmamalı)
  const fotolar = [...(g?.kasa ?? []).map((x) => x.foto), g?.foto].filter(
    (x, i, l): x is Foto => Boolean(x) && l.findIndex((y) => y?.url === x?.url) === i,
  );
  const gunKaldi = Math.max(
    0,
    Math.ceil(((t.expiresAt ? new Date(t.expiresAt).getTime() : 0) - Date.now()) / 86_400_000),
  );
  const yayinda = t.status === 'PUBLISHED';
  const k = t.gorunum.katalog;
  const aracAdi = [k.marka, k.seri].filter(Boolean).join(' ') || t.category.name;
  // Aradığı araç kartının satırları (üç kolonlu tasarım, sahip onayı 15 Aralık 2026): talep bilgisi, ana araç,
  // alternatifin kriterleri (kasa, motor, versiyon ve araç katalogdan; seçilmemişse "Fark etmez"), hasar ve takas
  const katalogda = f.some((x) => x.key === 'kasa');
  // Tramer tek satır (sahip isteği, 15 Aralık 2026): şemada alternatife de talebe de bağlı olabilir; eski talepte
  // değer öbür yerde kalmış olabilir
  const tramer = (a.tramer ?? t.data.alanlar.tramer) as number | undefined;
  const kim = t.data.alanlar.kimden as string[] | undefined;
  // Motor gücü: alıcının ölçütü, yoksa seçilen motorun katalogdaki gücü
  // (motor seçilmemişse serinin bütün motorları gelir; o aralık yanıltıcı olduğu için gösterilmez)
  const guc = motorGucuYaz(a.motorGucu, typeof a.motor === 'string' ? g?.motorlar : null);
  /** Kendi satırı olan ya da kasayla aynı bilgiyi veren ölçütler kriter listesinde tekrar yazılmaz */
  const ayri = new Set(['tramer', 'motorGucu', ...(katalogda ? ['kasaTipi'] : [])]);
  // Her ilanda aynı satırlar (sahip isteği, 15 Aralık 2026: kolonların boyu ve içeriği ilandan ilana değişmez):
  // değeri olmayan satır kalkmaz, "Fark etmez" ya da "Belirtilmedi" yazar
  // Satırlar üç grupta (talep sayfası yeni tasarımı, sahip onayı 25 Aralık 2026): Araç, Tercihler, Hasar ve takas
  const satirlar: Satir[] = [
    { grup: 'arac', label: 'Marka', value: k.marka ?? 'Belirtilmedi' },
    { grup: 'arac', label: 'Model', value: k.seri ?? 'Belirtilmedi' },
    ...f
      .filter((x) => x.step === 'ana_arac' && x.type !== 'catalog' && x.source !== 'katalog')
      .map((x) => ({
        grup: 'arac' as const,
        label: etiket(x),
        value: deger(x, t.data.alanlar[x.key]) ?? 'Belirtilmedi',
      })),
    ...(katalogda
      ? [
          {
            grup: 'arac' as const,
            label: 'Kasa',
            value: g?.kasa.length ? g.kasa.map((x) => x.label).join(' veya ') : 'Fark etmez',
          },
          { grup: 'arac' as const, label: 'Motor', value: g?.motor ?? 'Fark etmez' },
        ]
      : []),
    ...(katalogda || f.some((x) => x.key === 'motorGucu')
      ? [{ grup: 'arac' as const, label: 'Motor gücü', value: guc ?? 'Fark etmez' }]
      : []),
    ...(katalogda
      ? [
          {
            grup: 'arac' as const,
            label: 'Paket',
            value: g?.paket.length ? g.paket.join(' veya ') : 'Fark etmez',
          },
          { grup: 'arac' as const, label: 'Araç', value: g?.arac ?? 'Fark etmez' },
        ]
      : []),
    ...f
      .filter(
        (x) =>
          x.scope === 'alternatif' &&
          x.key !== 'butce' &&
          x.source !== 'katalog' &&
          x.step === 'kriterler' &&
          // Sihirbazda sorulmayan alan (hasar kaydı, çekiş, motor hacmi) her ilanda boş kalacağı için yazılmaz; yalnızca
          // teknik bilgisi katalogdan gelen kategorilerde (motosiklet, klasik… bunları sorar)
          !(katalogda && x.key in SIHIRBAZDA_SORULMAZ) &&
          !ayri.has(x.key),
      )
      .map((x) => ({
        grup: /hasar/i.test(x.key) ? ('hasar' as const) : ('tercih' as const),
        label: etiket(x),
        value: deger(x, a[x.key]) ?? 'Fark etmez',
      })),
    f.some((x) => x.key === 'tramer')
      ? {
          grup: 'hasar',
          label: 'Maksimum tramer',
          value:
            tramer === 0
              ? 'Tramersiz'
              : tramer !== undefined
                ? `${new Intl.NumberFormat('tr-TR').format(tramer)} TL`
                : 'Belirtilmedi',
        }
      : null,
    f.some((x) => x.key === 'kimden')
      ? {
          grup: 'tercih',
          label: 'Kimden',
          value:
            !kim?.length || kim.length > 1
              ? 'Galeri veya sahibinden'
              : kim[0] === 'galeri'
                ? 'Galeriden'
                : 'Sahibinden',
        }
      : null,
    t.takas
      ? { grup: 'hasar', label: 'Takas', value: 'Garajındaki aracını veriyor' }
      : f.some((x) => x.key === 'takas')
        ? { grup: 'hasar', label: 'Takas', value: t.data.alanlar.takas ? 'Düşünüyor' : 'Yok' }
        : null,
    { grup: 'hasar', label: 'Konum', value: [t.il, t.ilce].filter(Boolean).join(', ') || 'Belirtilmedi' },
  ].filter((x): x is Satir => x !== null);
  // Öne çıkanlar: alıcının seçtiği tercihler (fark etmez olanlar yazılmaz), en çok 6
  const oneCikanlar = [
    kapakYil(a.yil as { min?: number; max?: number } | undefined),
    ...satirlar
      .filter((r) => r.grup !== 'arac' && r.label !== 'Konum' && r.label !== 'Takas' && r.label !== 'Kimden')
      .filter((r) => r.value !== 'Fark etmez' && r.value !== 'Belirtilmedi')
      .map((r) =>
        r.label === 'Maksimum tramer' && r.value !== 'Tramersiz' ? `Tramer en çok ${r.value}` : r.value,
      ),
  ]
    .filter((x): x is string => Boolean(x))
    // Yıl hem kapaktan hem "Model yılı" satırından gelebilir: aynı değer bir kez
    .filter((x, i, l) => l.findIndex((y) => y.replace(/\s/g, '') === x.replace(/\s/g, '')) === i)
    .slice(0, 6);
  const takasYazi = t.takas
    ? 'Takaslı'
    : f.some((x) => x.key === 'takas')
      ? t.data.alanlar.takas
        ? 'Takas olabilir'
        : 'Takas yok'
      : null;
  // Bütçe alternatife göre değişebilir: seçili alternatifin bütçesi (sahip isteği, 14 Aralık 2026). Garajdan takasta
  // "Takas aracı + nakit" (Takas.dc.html); iç bütçe gösterilmez
  const butce = a.butce as { min?: number; max?: number } | undefined;
  const butceYazi = t.takas ? takasButcesi(t.takas.nakit) : butceAraligi(butce?.min, butce?.max);
  const boya = t.data.alanlar.boya as { limit?: number; parts: Record<string, string> } | undefined;
  const islem = f.find((x) => x.key === 'islemKabul');
  const kabul = (t.data.alanlar.islemKabul as string[] | undefined) ?? [];
  const bas = sahip.name
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p))
    .slice(0, 2)
    .map((p) => p.charAt(0).toLocaleUpperCase('tr-TR'))
    .join('');
  const mesajKapali = Boolean(giris && (!yayinda || !mesaj) && !mesaj?.yazildi);
  function mesajAt() {
    if (!giris) window.location.href = `/giris?sonra=/talep/${t.no}`;
    else if (mesaj?.yazildi) window.location.href = `/mesajlarim?sohbet=${mesaj.yazildi}`;
    else setPencere(true);
  }
  const mesajIkonu = (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 5h16v11H9l-5 4z" />
    </svg>
  );
  const telefonIkonu = (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" />
    </svg>
  );

  const konumYazi = [
    [t.il, t.ilce].filter(Boolean).join(', '),
    cokAlt ? `${t.data.alternatifler.length} alternatif` : null,
    takasYazi,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className={stil.sayfa}>
      <Banner yer="talep_detay" className={stil.banner} />
      <div className={stil.ustSatir}>
        <nav aria-label="Konum" className={stil.yol}>
          <Link href="/talepler">Vasıta</Link>
          {ustKategori ? (
            <>
              <span aria-hidden="true">›</span>
              <Link href={`/talepler?kategori=${ustKategori.slug}`}>{ustKategori.name}</Link>
            </>
          ) : null}
          <span aria-hidden="true">›</span>
          <Link href={`/talepler?kategori=${t.category.slug}`}>{t.category.name}</Link>
          {k.marka ? (
            <>
              <span aria-hidden="true">›</span>
              <Link
                href={`/talepler?kategori=${t.category.slug}&marka=${encodeURIComponent(String((t.data.alanlar.model as { make?: string })?.make ?? ''))}`}
              >
                {k.marka}
              </Link>
            </>
          ) : null}
          {k.seri ? (
            <>
              <span aria-hidden="true">›</span>
              <span>{k.seri}</span>
            </>
          ) : null}
          {k.model ? (
            <>
              <span aria-hidden="true">›</span>
              <span>{k.model}</span>
            </>
          ) : null}
        </nav>

        <div className={stil.baslikUst}>
          {yayinda ? (
            <span className={stil.durumYayinda}>
              <span aria-hidden="true" className={stil.durumNokta} />
              <span className={stil.durumUzun}>Yayında ·</span>
              {gunKaldi} gün kaldı
            </span>
          ) : (
            <span className={stil.durumDiger}>
              {t.status === 'PASSIVE'
                ? 'Pasif · satıcılar şu an yazamaz'
                : t.status === 'COMPLETED'
                  ? 'Tamamlandı'
                  : 'Kapatıldı'}
            </span>
          )}
          <span className={stil.baslikMeta}>
            Talep no {t.no}
            {t.publishedAt ? ` · ${uzunTarih(t.publishedAt)}` : ''}
          </span>
          <span className={stil.baslikKonum}>{konumYazi}</span>
        </div>
      </div>

      <div className={stil.baslikSatir}>
        <div className={stil.baslikSol}>
          <h1 className={stil.baslik}>{t.baslik}</h1>
        </div>
        <div className={stil.baslikDugmeler}>
          {/* Telefonda konum favori ve paylaş düğmelerinin yanında (üst satıra sığmaz) */}
          <span className={stil.konumTel}>{konumYazi}</span>
          {sahip.isYou ? null : (
            <button
              type="button"
              onClick={favori}
              disabled={favBusy}
              aria-pressed={sahip.favori}
              className={stil.favori}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill={sahip.favori ? 'var(--rr-pembe, #FF6FB5)' : 'none'}
                stroke={sahip.favori ? '#E0479A' : 'currentColor'}
                strokeWidth="2"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
              </svg>
              {sahip.favori ? 'Favorilerde' : 'Favorilere ekle'}
            </button>
          )}
          <button
            type="button"
            aria-label="Paylaş"
            title={paylasildi ? 'Bağlantı kopyalandı' : 'Paylaş'}
            onClick={async () => {
              const url = window.location.href;
              if (navigator.share) await navigator.share({ title: t.baslik, url }).catch(() => undefined);
              else {
                await navigator.clipboard?.writeText(url).catch(() => undefined);
                setPaylasildi(true);
              }
            }}
            className={stil.paylas}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="18" cy="5" r="2.5" />
              <circle cx="6" cy="12" r="2.5" />
              <circle cx="18" cy="19" r="2.5" />
              <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
            </svg>
          </button>
        </div>
      </div>

      {/* Galeri üyesine bu talebe uyan kendi portföy araçları: araç kartıyla ilk mesaja götürür */}
      {uyanlar[0] && yayinda && !sahip.isYou ? (
        <section aria-label="Portföyünüzden uyan araçlar" className={stil.uyan}>
          <span className={stil.uyanIsaret}>
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12l5 5 9-10" />
            </svg>
          </span>
          <div className={stil.uyanMetin}>
            <div className={stil.uyanBaslik}>Portföyünüzdeki {uyanlar.length} araç bu talebe uyuyor</div>
            <div className={stil.uyanAlt} title={`${uyanlar[0].ad} · ${uyanlar[0].uyum}`}>
              {uyanlar[0].ad} · {new Intl.NumberFormat('tr-TR').format(uyanlar[0].km)} km · {uyanlar[0].uyum}
            </div>
          </div>
          <span className={stil.uyanNot}>Yalnızca size görünür</span>
          <button
            type="button"
            disabled={mesajKapali || undefined}
            onClick={() => {
              if (!mesaj?.yazildi) setKartArac(uyanlar[0] ?? null);
              mesajAt();
            }}
            className={cx(stil.uyanDugme, mesajKapali ? stil.kapali : undefined)}
          >
            {mesaj?.yazildi ? 'Sohbete git' : 'Araç kartıyla mesaj at'}
          </button>
        </section>
      ) : null}

      {/*
       * Üst sıra (talep sayfası yeni tasarımı, sahip onayı 25 Aralık 2026): solda görsel ve alternatifler, sağda talep
       * sahibi, bütçe, öne çıkanlar ve iletişim. İki kart aynı boyda (görsel alanı esner); kolonların altında boşluk
       * kalmaz. Dar ekranda tek kolon, sıra görsel ve sonra talep sahibi.
       */}
      <div className={stil.ust2}>
        <section aria-labelledby="gorsel" className={cx(stil.kart, stil.gorselKart)}>
          <h2 id="gorsel" className="sr-only">
            Araç görseli
          </h2>
          <Galeri
            key={alt}
            fotolar={fotolar}
            aciklama={`${aracAdi} temsilî fotoğraf`}
            sag={cokAlt ? altAd : null}
            kapak={
              <AracKapak
                boyut="buyuk"
                marka={k.marka}
                seri={[k.seri, k.model].filter(Boolean).join(' ') || t.category.name}
                bilgi={[
                  kapakYil(a.yil as { min?: number; max?: number } | undefined),
                  // Kasa ve versiyon her zaman yazar (sahip isteği): seçilmemişse "fark etmez"
                  katalogda
                    ? `Kasa: ${g?.kasa.length ? g.kasa.map((x) => x.label).join(' ya da ') : 'fark etmez'}`
                    : null,
                  katalogda ? `Motor: ${g?.motor ?? 'fark etmez'}` : null,
                  katalogda ? `Paket: ${g?.paket.length ? g.paket.join(' ya da ') : 'fark etmez'}` : null,
                ]}
              />
            }
          />
          {cokAlt ? (
            <div className={stil.altAlan}>
              <h2 className={stil.altBaslik}>Bu araçlardan biri olabilir · seçerek inceleyebilirsiniz</h2>
              <div role="tablist" aria-label="Alternatifler" className={stil.altKartlar}>
                {t.data.alternatifler.map((x, i) => {
                  const b = x.butce as { min?: number; max?: number } | undefined;
                  const alt2 = [
                    kapakYil(x.yil as { min?: number; max?: number } | undefined),
                    t.takas ? null : butceAraligi(b?.min, b?.max),
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <button
                      // biome-ignore lint/suspicious/noArrayIndexKey: alternatiflerin kimliği sırasıdır
                      key={i}
                      type="button"
                      role="tab"
                      aria-selected={alt === i}
                      onClick={() => setAlt(i)}
                      className={cx(stil.altKart, alt === i ? stil.altKartOn : undefined)}
                    >
                      <span aria-hidden="true" className={stil.altSira}>
                        {i + 1}
                      </span>
                      <span className={stil.altYazi}>
                        <span className={stil.altAd}>Alternatif {i + 1}</span>
                        <span className={stil.altBilgi}>
                          {alt2 || t.gorunum.alternatifler[i]?.motor || 'Fark etmez'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          <p className={stil.gorselNot}>
            Temsilî {fotolar.length ? 'fotoğraf' : 'görsel'}; satıcının aracı değildir.
          </p>
        </section>

        <aside aria-label="Talep sahibi ve iletişim" className={cx(stil.kart, stil.ozet)}>
          <div className={stil.sahip}>
            <span aria-hidden="true" className={stil.sahipHarf}>
              {bas || '?'}
            </span>
            <div className={stil.sahipYazi}>
              <div className={stil.sahipAd}>{sahip.name}</div>
              <div className={stil.soluk}>
                {uyelik(sahip.memberSince)}
                {sahip.aramaSaati
                  ? ` · Aranabilir ${saatYaz(sahip.aramaSaati.bas)}–${sahip.aramaSaati.bit === 24 ? '24.00' : saatYaz(sahip.aramaSaati.bit)}`
                  : ''}
              </div>
            </div>
            <span className={stil.dogrulandi} title="Telefon numarası doğrulandı">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
              Doğrulandı
            </span>
          </div>

          <div className={stil.butce}>
            <div className={stil.butceSol}>
              <span className={stil.butceEtiket}>Bütçe{cokAlt ? ` · ${altAd}` : ''}</span>
              <strong className={stil.butceTutar} title={butceYazi ?? undefined}>
                {butceYazi ?? 'Belirtilmedi'}
              </strong>
            </div>
            {takasYazi ? <span className={stil.butceTakas}>{takasYazi}</span> : null}
          </div>

          {oneCikanlar.length ? (
            <div>
              <h2 className={stil.ozetBaslik}>Öne çıkanlar</h2>
              <ul className={stil.cipler}>
                {oneCikanlar.map((c) => (
                  <li key={c} className={stil.cip}>
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className={stil.iletisim}>
            {sahip.isYou ? (
              <Link href="/taleplerim" className={stil.kendi}>
                Bu sizin talebiniz · Taleplerim
              </Link>
            ) : (
              // Telefonda mesaj düğmesi alttaki sabit çubukta (detay.module.css)
              <button
                type="button"
                disabled={mesajKapali || undefined}
                onClick={mesajAt}
                className={cx(stil.mesajAt, stil.genisteGoster, mesajKapali ? stil.kapali : undefined)}
              >
                {mesajIkonu}
                {mesaj?.yazildi ? 'Sohbete git' : 'Uygun aracım var, mesaj at'}
              </button>
            )}
            {/*
             * Numara satırı her ilanda var (sahip isteği, 15 Aralık 2026: kart ilandan ilana aynı boyda): numara,
             * arama saati dışında olduğu ya da paylaşılmadığı bu satırda yazar; WhatsApp satırın sonunda
             */}
            <div className={stil.telefon}>
              <span className={stil.telefonNo}>
                {telefonIkonu}
                {!yayinda
                  ? 'Numara gösterilmiyor'
                  : sahip.aramaSaati?.simdiGizli
                    ? `${saatYaz(sahip.aramaSaati.bas)}–${sahip.aramaSaati.bit === 24 ? '24.00' : saatYaz(sahip.aramaSaati.bit)} arasında görünür`
                    : sahip.phone || sahip.phoneHidden
                      ? sahip.phone && goster
                        ? telefon(sahip.phone)
                        : `0 (5XX) XXX XX ${sahip.phone ? sahip.phone.slice(-2) : '••'}`
                      : 'Numara paylaşılmıyor'}
              </span>
              {yayinda && !sahip.aramaSaati?.simdiGizli && sahip.phone ? (
                <button
                  type="button"
                  onClick={() => setGoster(!goster)}
                  aria-label={goster ? 'Numarayı gizle' : 'Numarayı göster'}
                  className={stil.telefonGoster}
                >
                  {goster ? 'Gizle' : 'Göster'}
                </button>
              ) : yayinda && !sahip.aramaSaati?.simdiGizli && sahip.phoneHidden ? (
                <Link
                  href={`/giris?sonra=/talep/${t.no}`}
                  aria-label="Numarayı görmek için giriş yapın"
                  className={stil.telefonGoster}
                >
                  Göster
                </Link>
              ) : null}
              {yayinda && sahip.whatsapp && sahip.phone ? (
                <a
                  href={`https://wa.me/${sahip.phone.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="WhatsApp'tan yaz"
                  className={stil.whatsappKucuk}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M4 20l1.3-4A8 8 0 1 1 8.5 19z" />
                  </svg>
                  <span className="sr-only">WhatsApp'tan yaz</span>
                </a>
              ) : null}
            </div>
            <p className={stil.mesajNot}>
              {yayinda
                ? 'Bu talebe yalnızca bir ilk mesaj atabilirsiniz.'
                : 'Bu talep şu an yayında değil; satıcılar mesaj atamaz.'}
              {yayinda && mesaj?.gunluk && !mesaj.yazildi ? (
                <>
                  {' '}
                  {mesaj.hesaplar.length === 1 && !mesaj.hesaplar[0]?.galeri
                    ? 'Bugün kalan ücretsiz mesaj hakkınız: '
                    : 'Bugün kalan mesaj hakkınız: '}
                  <strong className={stil.koyu}>
                    {mesaj.gunluk.kalan} / {mesaj.gunluk.toplam}
                  </strong>
                </>
              ) : null}
            </p>
          </div>

          {/* Kartın kalan yerini güvenlik kutusu doldurur */}
          <section aria-labelledby="guvenlik" className={stil.guvenlik}>
            <h2 id="guvenlik" className={stil.guvenlikBaslik}>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" />
              </svg>
              Güvenlik ipuçları
            </h2>
            <p className={stil.guvenlikMetin}>
              Aracı görmeden kapora ödemeyin, para göndermeyin; ödemeyi noterde Güvenli Ödeme Sistemi ile
              yapın. Rengarenksite araç satışına aracılık etmez.
            </p>
            {t.schema.rules.legalNotice ? <p className={stil.yasal}>{t.schema.rules.legalNotice}</p> : null}
            {sahip.isYou ? null : (
              <button
                type="button"
                onClick={() => {
                  if (!giris) window.location.href = `/giris?sonra=/talep/${t.no}`;
                  else setSikayet(true);
                }}
                className={stil.sikayet}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 21V4h11l-2 4 2 4H5" />
                </svg>
                Bu talebi şikayet et
              </button>
            )}
          </section>
        </aside>
      </div>

      {/* Aradığı aracın bütün bilgileri üç grupta; her ilanda aynı satırlar ("Fark etmez" ya da "Belirtilmedi") */}
      <section aria-labelledby="aranan" className={stil.kart}>
        <div className={stil.arananUst}>
          <h2 id="aranan" className={stil.bolumBaslik}>
            Aradığı araç: {aracAdi}
            {cokAlt ? <span className={stil.arananAlt}> · {altAd}</span> : null}
          </h2>
          <span className={stil.soluk}>"Fark etmez" yazan konularda alıcı esnek</span>
        </div>
        <div className={stil.gruplar}>
          {GRUPLAR.map((gr) => (
            <div key={gr.k} className={stil.grup}>
              <h3 className={stil.grupBaslik}>
                <span aria-hidden="true" className={stil.grupNokta} style={{ background: gr.renk }} />
                {gr.ad}
              </h3>
              <dl className={stil.satirlar}>
                {satirlar
                  .filter((r) => r.grup === gr.k)
                  .map((r) => (
                    <div key={r.label} className={stil.satir}>
                      <dt className={stil.satirEtiket}>{r.label}</dt>
                      <dd
                        className={cx(
                          stil.satirDeger,
                          r.value === 'Fark etmez' || r.value === 'Belirtilmedi'
                            ? stil.satirEsnek
                            : undefined,
                        )}
                        title={r.value}
                      >
                        {r.value}
                      </dd>
                    </div>
                  ))}
              </dl>
            </div>
          ))}
        </div>
      </section>

      {/* Takas kartı ve garajdan iletme kolonların altında: kolonlar ilandan ilana aynı boyda kalır */}
      {t.takas || (garaj && giris && yayinda && !sahip.isYou) ? (
        <div className={stil.ekKutular}>
          {t.takas ? <TakasKarti k={t.takas} sahibi={sahip.isYou} /> : null}
          {garaj && giris && yayinda && !sahip.isYou ? (
            <GarajIletKutusu talepNo={t.no} talepBaslik={t.baslik} />
          ) : null}
        </div>
      ) : null}

      {boya || islem ? (
        <section aria-labelledby="boya" className={stil.kart}>
          <h2 id="boya" className={stil.bolumBaslik}>
            Boya ve değişen
          </h2>
          <p className={stil.bolumAlt}>
            {boya ? boyaKabulMetni(boya) : 'Alıcının hasar geçmişi tercihleri.'} Belirtilmeyen parçalar
            orijinal olmalı.
          </p>
          {boya ? <BoyaGorunumu boya={boya} /> : null}
          {islem ? (
            <div className={boya ? stil.hasarAyrik : undefined}>
              <h3 className={stil.hasarBaslik}>Hasar geçmişi</h3>
              <div className={stil.hasarIzgara}>
                {(islem.options ?? []).map((o) => {
                  const ok = kabul.includes(o.value);
                  return (
                    <div key={o.value} className={stil.hasar}>
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={ok ? '#11683F' : '#A3271F'}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="12" r="9" />
                        {ok ? <path d="M8 12l3 3 5-6" /> : <path d="M6.5 6.5l11 11" />}
                      </svg>
                      <div className={stil.hasarAd}>{o.label}</div>
                      <span className={cx(stil.hasarDurum, ok ? stil.hasarEvet : stil.hasarHayir)}>
                        {ok ? 'Kabul ediyor' : 'Kabul etmiyor'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section aria-label="Açıklama ve teknik özellikler" className={cx(stil.kart, stil.detay)}>
        {/* Çerçeveli sekmeler: seçili olan sarı dolgulu (sahip isteği, 15 Aralık 2026) */}
        <div role="tablist" aria-label="Talep ayrıntısı" className={stil.sekmeler}>
          {(
            [
              ['aciklama', 'Açıklama'],
              ['teknik', 'Teknik özellikler'],
            ] as const
          ).map(([s, ad]) => (
            <button
              key={s}
              type="button"
              role="tab"
              id={`sekme-${s}`}
              aria-selected={sekme === s}
              aria-controls={`panel-${s}`}
              onClick={() => setSekme(s)}
              className={cx(stil.sekme, sekme === s ? stil.sekmeOn : undefined)}
            >
              {ad}
            </button>
          ))}
        </div>
        <div className={stil.sekmeIcerik}>
          {sekme === 'aciklama' ? (
            <div role="tabpanel" id="panel-aciklama" aria-labelledby="sekme-aciklama">
              {/* Biçimli açıklama; uzayabileceği için yükseklik sabit, fazlası kaydırılır */}
              <AciklamaGoster
                metin={(t.data.alanlar.aciklama as string | undefined) || 'Talep sahibi açıklama yazmadı.'}
                sabit
              />
            </div>
          ) : (
            <div role="tabpanel" id="panel-teknik" aria-labelledby="sekme-teknik">
              <TeknikTablo
                talepNo={t.no}
                motorlar={g?.motorlar ?? []}
                not={[
                  cokAlt ? altAd : null,
                  g?.kasa[0] ? `${g.kasa[0].label} kasa` : null,
                  g?.paket.length ? g.paket.join(', ') : null,
                  g?.arac ?? null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            </div>
          )}
        </div>
      </section>

      {benzer.length ? (
        <section aria-labelledby="benzer">
          <h2 id="benzer" className={stil.bolumBaslik}>
            Benzer talepler
          </h2>
          <div className={stil.benzerIzgara}>
            {benzer.map((b, i) => (
              <Link key={b.no} href={`/talep/${b.no}`} className={stil.benzer}>
                <span
                  aria-hidden="true"
                  className={stil.benzerSerit}
                  style={{
                    background: [
                      'var(--rr-pembe, #FF6FB5)',
                      'var(--rr-sari, #FFC84A)',
                      'var(--rr-yesil, #3DD68C)',
                    ][i % 3],
                  }}
                />
                <span className={stil.benzerAd}>{b.baslik}</span>
                <span className={stil.soluk}>
                  {[b.il, b.yilMin ? `${b.yilMin} ve sonrası` : null].filter(Boolean).join(' · ')}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Telefonda alt çubuk ekranda sabit: Ara (numara açıksa) ve Mesaj at (sahip isteği, 15 Aralık 2026) */}
      {sahip.isYou ? null : (
        <div className={stil.altCubuk}>
          {yayinda && (sahip.phone || sahip.phoneHidden) ? (
            <a
              href={sahip.phone ? `tel:${sahip.phone}` : `/giris?sonra=/talep/${t.no}`}
              className={stil.altAra}
            >
              {telefonIkonu}
              Ara
            </a>
          ) : null}
          <button
            type="button"
            disabled={mesajKapali || undefined}
            onClick={mesajAt}
            className={cx(stil.altMesaj, mesajKapali ? stil.kapali : undefined)}
          >
            {mesajIkonu}
            {mesaj?.yazildi ? 'Sohbete git' : 'Mesaj at'}
          </button>
        </div>
      )}

      {pencere ? (
        <IlkMesaj
          talepNo={t.no}
          talepBaslik={t.baslik}
          sahip={sahip.name}
          hesap={kartArac?.hesap}
          arac={kartArac ? { id: kartArac.id, ad: kartArac.ad } : null}
          yasalUyari={t.schema.rules.legalNotice}
          kapat={() => {
            setPencere(false);
            setKartArac(null);
          }}
          gonderildi={(id) => {
            window.location.href = `/mesajlarim?sohbet=${id}`;
          }}
        />
      ) : null}
      {sikayet ? <Sikayet hedef="talep" id={String(t.no)} kapat={() => setSikayet(false)} /> : null}
    </div>
  );
}

/**
 * Görsel galerisi: kolonun boyunu doldurur, fotoğraf kırpılmadan sığar (kenarlar bulanık kopya), birden çok görselde
 * oklar, sayaç ve küçük resim şeridi; tıklanınca aynı sayfada büyür. Görsel yoksa marka ve model kapağı.
 */
function Galeri({
  fotolar,
  aciklama,
  sag,
  kapak,
}: {
  fotolar: Foto[];
  aciklama: string;
  sag: string | null;
  kapak: ReactNode;
}) {
  const [i, setI] = useState(0);
  const [buyuk, setBuyuk] = useState(false);
  const n = fotolar.length;
  const foto = fotolar[Math.min(i, n - 1)];
  const git = (d: number) => setI((x) => (x + d + n) % n);
  return (
    <div className={stil.galeri}>
      <div className={stil.gorselAlan}>
        <span className={stil.gorselEtiket}>Temsilî görsel</span>
        {sag ? <span className={stil.gorselEtiketSag}>{sag}</span> : null}
        {foto ? (
          <button
            type="button"
            onClick={() => setBuyuk(true)}
            aria-label="Fotoğrafı büyüt"
            className={stil.gorselDugme}
          >
            {/* biome-ignore lint/performance/noImgElement: katalog görseli API'den akar */}
            <img src={`${API}${foto.url}`} alt="" aria-hidden="true" className={stil.gorselBulanik} />
            {/* biome-ignore lint/performance/noImgElement: katalog görseli API'den akar */}
            <img src={`${API}${foto.url}`} alt={aciklama} className={stil.gorselAsil} />
          </button>
        ) : (
          <span className={stil.gorselKapak}>{kapak}</span>
        )}
        {n > 1 ? (
          <>
            <button type="button" aria-label="Önceki görsel" onClick={() => git(-1)} className={stil.okSol}>
              ‹
            </button>
            <button type="button" aria-label="Sonraki görsel" onClick={() => git(1)} className={stil.okSag}>
              ›
            </button>
            <span className={stil.sayac}>
              {i + 1} / {n}
            </span>
          </>
        ) : null}
      </div>
      {n > 1 ? (
        <div className={stil.seritler} role="tablist" aria-label="Görseller">
          {fotolar.map((x, j) => (
            <button
              key={x.url}
              type="button"
              role="tab"
              aria-selected={j === i}
              aria-label={`Görsel ${j + 1}`}
              onClick={() => setI(j)}
              className={cx(stil.serit, j === i ? stil.seritOn : undefined)}
            >
              {/* biome-ignore lint/performance/noImgElement: katalog görseli API'den akar */}
              <img src={`${API}${x.url}`} alt="" className={stil.seritGorsel} />
            </button>
          ))}
        </div>
      ) : null}
      {buyuk && foto ? (
        <GorselBuyut
          src={`${API}${foto.url}`}
          alt={aciklama}
          altyazi="Temsilî fotoğraf; satıcının aracı değildir."
          kapat={() => setBuyuk(false)}
          onceki={n > 1 ? () => git(-1) : undefined}
          sonraki={n > 1 ? () => git(1) : undefined}
          sayac={n > 1 ? `${i + 1} / ${n}` : undefined}
        />
      ) : null}
    </div>
  );
}

/** Boya şeması ve parça grupları (Main.dc.html) */
function BoyaGorunumu({ boya }: { boya: { limit?: number; parts: Record<string, string> } }) {
  return (
    <div className={stil.boyaKutu}>
      <AracSemasiGorunum
        parts={boya.parts}
        etiket="Parça bazında boya ve değişen kriterleri, üstten araç şeması"
        lejant
      />
      <ul className={stil.boyaListe}>
        {PAINT_STATES.map((s) => {
          const parcalar = PAINT_PARTS.filter((p) => (boya.parts[p.key] ?? 'orijinal') === s.key).map(
            (p) => p.ad,
          );
          return (
            <li key={s.key} className={stil.boyaOge}>
              <span aria-hidden="true" className={stil.boyaRenk} style={{ background: s.renk }} />
              <span>
                <span className={stil.boyaAd}>{BOYA_AD[s.key]}</span>
                <span className={stil.boyaParca}>
                  {parcalar.length ? parcalar.join(', ') : 'Hiçbir parça'}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
