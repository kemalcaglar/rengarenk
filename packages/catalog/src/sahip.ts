import { createHash } from 'node:crypto';
import { VEHICLE_CATEGORIES, type VehicleCategorySlug } from '@rengarenk/shared';
import { parseCsvRows } from './csv.js';

/**
 * Sahibin katalog dosyası (sahip kararı, 14 Aralık 2026; docs/KATALOG-YENI.md): araç kataloğunun tek kaynağı.
 * Veri olduğu gibi kullanılır: değerler düzeltilmez, eksikler tahminle tamamlanmaz. Yalnızca aynı aracın farklı
 * yıllardaki satırları tek tipte birleşir (yıl hariç bütün sütunlar aynıysa aynı araçtır).
 */
export const SAHIP_SUTUNLAR = [
  'Kategori',
  'Yıl',
  'Yakıt',
  'Marka',
  'Model',
  'Kasa',
  'Motor',
  'Versiyon',
  'Araç',
  'Üretim Yılları',
  'Vites',
  'Kasa Tipi',
  'Motor Gücü',
  'Motor Hacmi',
  'Detay',
] as const;

/** Dosya biçimi değişince artır: aynı dosya yeniden işlenir */
export const SAHIP_PARSER = '2026-12-14-1';

/** Dosyadaki yakıt yazımının talep şemasındaki değeri; listede olmayan yazım olduğu gibi anahtara çevrilir */
const YAKIT: Record<string, string> = {
  benzin: 'benzin',
  'lpg ve benzin': 'lpg_benzin',
  dizel: 'dizel',
  elektrik: 'elektrik',
  hibrit: 'hibrit',
};
const VITES: Record<string, string> = {
  düz: 'manuel',
  manuel: 'manuel',
  otomatik: 'otomatik',
  'yarı otomatik': 'yari_otomatik',
};
/** Kasa tipinin talep şemasındaki karşılığı (otomobil şeması); karşılığı yoksa talepte kasa tipi alanı yazılmaz */
const KASA_TIPI: Record<string, string> = {
  sedan: 'sedan',
  'hatchback/5': 'hatchback',
  'hatchback/3': 'hatchback',
  hatchback: 'hatchback',
  'station wagon': 'station_wagon',
  coupe: 'coupe',
  cabrio: 'cabrio',
  mpv: 'mpv',
};

const kucuk = (s: string) => s.trim().toLocaleLowerCase('tr-TR');

/** Türkçe karakterleri sadeleştirip anahtar parçası üretir: "Yarı Otomatik" → "yari-otomatik" */
export function anahtarParcasi(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(
      /[çğıöşüâîû]/g,
      (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[c] ?? c,
    )
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, '-ve-')
    .replace(/\+/g, '-arti')
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const sahipYakit = (ad: string) => YAKIT[kucuk(ad)] ?? (anahtarParcasi(ad).replace(/-/g, '_') || null);
export const sahipVites = (ad: string) =>
  VITES[kucuk(ad)] ?? (ad.trim() ? anahtarParcasi(ad).replace(/-/g, '_') : null);
export const sahipKasaTipi = (ad: string) => KASA_TIPI[kucuk(ad)] ?? null;

/** "54hp" → 54; "1598cc" → 1598; sayı yoksa null */
const sayi = (s: string, ek: RegExp) => {
  const m = ek.exec(s.trim());
  return m ? Number(m[1]) : null;
};
/** "1979 - 1985" → [1979, 1985]; "2011 - " ya da tek yıl → bitişsiz; okunamazsa null */
export function uretimYillari(s: string): { bas: number; son: number | null } | null {
  const m = /^(\d{4})\s*(?:-\s*(\d{4})?)?\s*$/.exec(s.trim());
  if (!m) return null;
  return { bas: Number(m[1]), son: m[2] ? Number(m[2]) : m[0].includes('-') ? null : Number(m[1]) };
}

/** Dosyadaki bir aracın tipi: yıl hariç bütün sütunlar aynı olan satırlar */
export interface SahipTipi {
  /** Yıl hariç sütunların özeti: dosya yeniden yüklenince aynı araç aynı kimliği alır */
  kimlik: string;
  kategori: VehicleCategorySlug;
  marka: string;
  model: string;
  /** Kasa (dosyada kasa tipiyle aynı yazım); boş olabilir */
  kasa: string | null;
  motor: string | null;
  versiyon: string | null;
  arac: string | null;
  /** Dosyadaki yazımlar, olduğu gibi */
  yakitAd: string;
  vitesAd: string | null;
  kasaTipiAd: string | null;
  uretimAd: string | null;
  detay: string | null;
  /** Talep şemasındaki karşılıklar */
  yakit: string | null;
  vites: string | null;
  kasaTipi: string | null;
  gucHp: number | null;
  hacimCc: number | null;
  uretimBas: number | null;
  uretimSon: number | null;
  yillar: number[];
}

export interface SahipOkuma {
  kategori: VehicleCategorySlug;
  tipler: SahipTipi[];
  /** Okunan satır, birebir aynı satır ve okunamayan satır sayıları */
  satir: number;
  ayniSatir: number;
  hatalar: { satir: number; neden: string }[];
  markalar: number;
  modeller: number;
}

export class SahipDosyaHatasi extends Error {}

/**
 * Sahibin CSV dosyasını okur (`;` ayraçlı, UTF-8). Başlık `SAHIP_SUTUNLAR` olmalı; dosyada tek kategori olmalı.
 * Yıl, kategori, yakıt, marka ya da model boşsa satır okunmaz ve hatalarda gösterilir.
 */
export function sahipDosyasiOku(text: string): SahipOkuma {
  const [baslik, ...govde] = parseCsvRows(text, ';');
  if (!baslik) throw new SahipDosyaHatasi('Dosya boş');
  const b = baslik.map((h) => h.trim());
  const eksik = SAHIP_SUTUNLAR.filter((s) => !b.includes(s));
  if (eksik.length) throw new SahipDosyaHatasi(`Eksik sütun: ${eksik.join(', ')}`);
  const i = Object.fromEntries(SAHIP_SUTUNLAR.map((s) => [s, b.indexOf(s)])) as Record<
    (typeof SAHIP_SUTUNLAR)[number],
    number
  >;

  const tipler = new Map<string, SahipTipi>();
  const goruldu = new Set<string>();
  const hatalar: SahipOkuma['hatalar'] = [];
  let kategori: VehicleCategorySlug | null = null;
  let ayniSatir = 0;
  govde.forEach((r, n) => {
    const d = (s: (typeof SAHIP_SUTUNLAR)[number]) => (r[i[s]] ?? '').trim();
    const satirNo = n + 2;
    const tam = r.map((x) => x.trim()).join('\u0001');
    if (goruldu.has(tam)) {
      ayniSatir++;
      return;
    }
    goruldu.add(tam);
    const kat = VEHICLE_CATEGORIES.find(
      (c) => kucuk(c.name) === kucuk(d('Kategori')) || c.slug === kucuk(d('Kategori')),
    );
    if (!kat) {
      hatalar.push({ satir: satirNo, neden: `Bilinmeyen kategori: ${d('Kategori')}` });
      return;
    }
    if (kategori && kategori !== kat.slug) {
      hatalar.push({ satir: satirNo, neden: 'Dosyada birden çok kategori var' });
      return;
    }
    kategori = kat.slug;
    const yil = /^\d{4}$/.test(d('Yıl')) ? Number(d('Yıl')) : null;
    if (!yil) {
      hatalar.push({ satir: satirNo, neden: `Yıl okunamadı: ${d('Yıl')}` });
      return;
    }
    const bosAlan = (['Yakıt', 'Marka', 'Model'] as const).find((s) => !d(s));
    if (bosAlan) {
      hatalar.push({ satir: satirNo, neden: `${bosAlan} boş` });
      return;
    }

    const bos = (s: string) => s || null;
    const uretim = uretimYillari(d('Üretim Yılları'));
    const tip: Omit<SahipTipi, 'kimlik' | 'yillar'> = {
      kategori: kat.slug,
      marka: d('Marka'),
      model: d('Model'),
      kasa: bos(d('Kasa')),
      motor: bos(d('Motor')),
      versiyon: bos(d('Versiyon')),
      arac: bos(d('Araç')),
      yakitAd: d('Yakıt'),
      vitesAd: bos(d('Vites')),
      kasaTipiAd: bos(d('Kasa Tipi')),
      uretimAd: bos(d('Üretim Yılları')),
      detay: bos(d('Detay')),
      yakit: sahipYakit(d('Yakıt')),
      vites: sahipVites(d('Vites')),
      kasaTipi: sahipKasaTipi(d('Kasa Tipi')),
      gucHp: sayi(d('Motor Gücü'), /^(\d+)\s*hp$/i),
      hacimCc: sayi(d('Motor Hacmi'), /^(\d+)\s*cc$/i),
      uretimBas: uretim?.bas ?? null,
      uretimSon: uretim?.son ?? null,
    };
    const kimlik = createHash('sha256')
      .update(
        [
          tip.kategori,
          tip.marka,
          tip.model,
          tip.kasa,
          tip.motor,
          tip.versiyon,
          tip.arac,
          tip.yakitAd,
          tip.vitesAd,
          tip.kasaTipiAd,
          tip.uretimAd,
          d('Motor Gücü'),
          d('Motor Hacmi'),
          tip.detay,
        ]
          .map((x) => x ?? '')
          .join('\u0001'),
      )
      .digest('hex')
      .slice(0, 32);
    const var_ = tipler.get(kimlik);
    if (var_) {
      if (!var_.yillar.includes(yil)) var_.yillar.push(yil);
    } else tipler.set(kimlik, { ...tip, kimlik, yillar: [yil] });
  });
  if (!kategori) throw new SahipDosyaHatasi('Dosyada okunabilen satır yok');
  const liste = [...tipler.values()];
  for (const t of liste) t.yillar.sort((a, b) => a - b);
  return {
    kategori,
    tipler: liste,
    satir: govde.length,
    ayniSatir,
    hatalar,
    markalar: new Set(liste.map((t) => t.marka)).size,
    modeller: new Set(liste.map((t) => `${t.marka}\u0001${t.model}`)).size,
  };
}
