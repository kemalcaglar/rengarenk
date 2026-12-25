import { createHash } from 'node:crypto';
import {
  adAnahtari,
  altKategoriAdresi,
  altKategoriUstu,
  HASARLI_KATALOGLARI,
  kategoriAdresi,
  SUB_CATEGORIES,
} from '@rengarenk/shared';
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
export const SAHIP_PARSER = '2026-12-25-1';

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
  /** Katalog anahtarı: kategori ya da alt kategori adresi (ör. otomobil, kamyon-kamyonet) */
  kategori: string;
  /** Aracın girdiği katalog anahtarları: alt kategoride kendisi ve üstü (ör. kamyon-kamyonet, ticari) */
  kategoriler: string[];
  marka: string;
  /** Seviyeli dosyada yalnızca markası (ya da ilk seviyesi) olan satırda boş */
  model: string | null;
  /** Kasa (dosyada kasa tipiyle aynı yazım); boş olabilir */
  kasa: string | null;
  motor: string | null;
  versiyon: string | null;
  arac: string | null;
  /** Dosyadaki yazımlar, olduğu gibi (seviyeli dosyada yakıt yoksa boş metin) */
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
  /** Model yılları; seviyeli dosyada (yıl sütunu yok) boş: araç her yılda seçilebilir */
  yillar: number[];
}

export interface SahipOkuma {
  /** Dosyadaki katalog anahtarları (dosyadan düşen araçlar bunlarda işaretlenir) */
  kategoriler: string[];
  tipler: SahipTipi[];
  /** Okunan satır, birebir aynı satır ve okunamayan satır sayıları */
  satir: number;
  ayniSatir: number;
  hatalar: { satir: number; neden: string }[];
  /** Katalog olarak yüklenmeyen kategorilerin satırları (`KATALOGSUZ`) */
  atlanan: Record<string, number>;
  markalar: number;
  modeller: number;
}

export class SahipDosyaHatasi extends Error {}

/** Seviyeli dosyanın sütunları (`Seviye 2` … `Seviye 8`, sonra aracın ayrıntıları) */
export const SEVIYE_SUTUNLARI = [
  'Kategori',
  'Seviye 2',
  'Seviye 3',
  'Seviye 4',
  'Seviye 5',
  'Seviye 6',
  'Seviye 7',
  'Seviye 8',
  'Araç',
  'Üretim Yılları',
  'Vites',
  'Kasa Tipi',
  'Motor Gücü',
  'Motor Hacmi',
  'Detay',
] as const;

/** Katalog olarak yüklenmeyen kategoriler: Karavan'da dosyada yalnızca tür var (talepte ilk soru) */
export const KATALOGSUZ: readonly string[] = ['karavan'];

type Satir = Record<(typeof SAHIP_SUTUNLAR)[number], string>;

/**
 * Sahibin CSV dosyasını okur (`;` ayraçlı, UTF-8). İki biçim: düz (`SAHIP_SUTUNLAR`: Kategori; Yıl; Yakıt; Marka …)
 * ve seviyeli (`SEVIYE_SUTUNLARI`: Kategori; Seviye 2 … Seviye 8; Araç …). Seviyeli dosyada alt kategorisi olan
 * kategoride (Ticari, Elektrikli, Klasik, Tarım & İş, Yedek Parça) ikinci seviye alt kategoridir, Hasarlı Araçlar'da
 * araç türü (`HASARLI_KATALOGLARI`); kalan seviyeler sırayla marka, model, motor ve versiyon olur. Minivan & Panelvan satırları düz biçimin sütunlarını seviyelerde taşır.
 * Bir dosyada birden çok kategori olabilir. Zorunlu alan boşsa satır okunmaz ve hatalarda gösterilir.
 */
export function sahipDosyasiOku(text: string): SahipOkuma {
  const [baslik, ...govde] = parseCsvRows(text, ';');
  if (!baslik) throw new SahipDosyaHatasi('Dosya boş');
  const b = baslik.map((h) => h.replace(/^\uFEFF/, '').trim());
  const seviyeli = b.includes('Seviye 2');
  const beklenen: readonly string[] = seviyeli ? SEVIYE_SUTUNLARI : SAHIP_SUTUNLAR;
  const eksik = beklenen.filter((s) => !b.includes(s));
  if (eksik.length) throw new SahipDosyaHatasi(`Eksik sütun: ${eksik.join(', ')}`);
  const sutun = (r: string[], ad: string) => (r[b.indexOf(ad)] ?? '').trim();

  const tipler = new Map<string, SahipTipi>();
  const goruldu = new Set<string>();
  const hatalar: SahipOkuma['hatalar'] = [];
  const atlanan: Record<string, number> = {};
  const kategoriler = new Set<string>();
  let ayniSatir = 0;
  for (const [n, r] of govde.entries()) {
    const satirNo = n + 2;
    const hucreler = r.map((x) => x.trim());
    if (hucreler.every((x) => !x)) continue;
    const tam = hucreler.join('\u0001');
    if (goruldu.has(tam)) {
      ayniSatir++;
      continue;
    }
    goruldu.add(tam);
    const hata = (neden: string) => hatalar.push({ satir: satirNo, neden });
    const katAd = sutun(r, 'Kategori');
    const kat = kategoriAdresi(katAd);
    if (!kat) {
      hata(`Bilinmeyen kategori: ${katAd}`);
      continue;
    }
    if (KATALOGSUZ.includes(kat)) {
      atlanan[kat] = (atlanan[kat] ?? 0) + 1;
      continue;
    }
    const ayrinti = {
      Araç: sutun(r, 'Araç'),
      'Üretim Yılları': sutun(r, 'Üretim Yılları'),
      Vites: sutun(r, 'Vites'),
      'Kasa Tipi': sutun(r, 'Kasa Tipi'),
      'Motor Gücü': sutun(r, 'Motor Gücü'),
      'Motor Hacmi': sutun(r, 'Motor Hacmi'),
      Detay: sutun(r, 'Detay'),
    };
    let d: Satir;
    let anahtar: string = kat;
    let yilli = true;
    if (!seviyeli) {
      d = Object.fromEntries(SAHIP_SUTUNLAR.map((s) => [s, sutun(r, s)])) as Satir;
    } else {
      const sv = [2, 3, 4, 5, 6, 7, 8].map((i) => sutun(r, `Seviye ${i}`));
      if (kat === 'minivan-panelvan') {
        const [yil, yakit, marka, model, kasa, motor, versiyon] = sv as [string, ...string[]];
        d = {
          Kategori: katAd,
          Yıl: yil,
          Yakıt: yakit ?? '',
          Marka: marka ?? '',
          Model: model ?? '',
          Kasa: kasa ?? '',
          Motor: motor ?? '',
          Versiyon: versiyon ?? '',
          ...ayrinti,
        };
      } else {
        let seviyeler = sv;
        if (kat === 'hasarli') {
          // Hasarlı Araçlar › araç türü › (Ticari Araç'ta ticari türü) › marka › model …
          const h = HASARLI_KATALOGLARI.find(
            (x) => x.dosya && adAnahtari(x.dosya) === adAnahtari(sv[0] ?? ''),
          );
          if (!h) {
            hata(`Bilinmeyen araç türü: ${katAd} › ${sv[0] ?? ''}`);
            continue;
          }
          anahtar = h.katalog;
          seviyeler = sv.slice(h.tur === 'ticari' ? 2 : 1);
        } else if (SUB_CATEGORIES.some((c) => c.parent === kat)) {
          const alt = altKategoriAdresi(kat, sv[0] ?? '');
          if (!alt) {
            hata(`Bilinmeyen alt kategori: ${katAd} › ${sv[0] ?? ''}`);
            continue;
          }
          anahtar = alt;
          seviyeler = sv.slice(1);
        }
        while (seviyeler.length && !seviyeler[seviyeler.length - 1]) seviyeler = seviyeler.slice(0, -1);
        if (seviyeler.length > 4) {
          hata('Dörtten fazla seviye var');
          continue;
        }
        if (seviyeler.slice(0, -1).some((x) => !x)) {
          hata('Seviyelerden biri boş');
          continue;
        }
        const [marka = '', model = '', motor = '', versiyon = ''] = seviyeler;
        d = {
          Kategori: katAd,
          Yıl: '',
          Yakıt: '',
          Marka: marka,
          Model: model,
          Kasa: '',
          Motor: motor,
          Versiyon: versiyon,
          ...ayrinti,
        };
        yilli = false;
      }
    }

    const yil = /^\d{4}$/.test(d.Yıl) ? Number(d.Yıl) : null;
    if (yilli && !yil) {
      hata(`Yıl okunamadı: ${d.Yıl}`);
      continue;
    }
    const bosAlan = (yilli ? (['Yakıt', 'Marka', 'Model'] as const) : (['Marka'] as const)).find(
      (s) => !d[s],
    );
    if (bosAlan) {
      hata(`${bosAlan} boş`);
      continue;
    }
    kategoriler.add(anahtar);

    const bos = (s: string) => s || null;
    const uretim = uretimYillari(d['Üretim Yılları']);
    const ust = kat === 'hasarli' ? 'hasarli' : altKategoriUstu(anahtar);
    const tip: Omit<SahipTipi, 'kimlik' | 'yillar'> = {
      kategori: anahtar,
      kategoriler: ust ? [anahtar, ust] : [anahtar],
      marka: d.Marka,
      model: bos(d.Model),
      kasa: bos(d.Kasa),
      motor: bos(d.Motor),
      versiyon: bos(d.Versiyon),
      arac: bos(d.Araç),
      yakitAd: d.Yakıt,
      vitesAd: bos(d.Vites),
      kasaTipiAd: bos(d['Kasa Tipi']),
      uretimAd: bos(d['Üretim Yılları']),
      detay: bos(d.Detay),
      yakit: d.Yakıt ? sahipYakit(d.Yakıt) : null,
      vites: sahipVites(d.Vites),
      kasaTipi: sahipKasaTipi(d['Kasa Tipi']),
      gucHp: sayi(d['Motor Gücü'], /^(\d+)\s*hp$/i),
      hacimCc: sayi(d['Motor Hacmi'], /^(\d+)\s*cc$/i),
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
          d['Motor Gücü'],
          d['Motor Hacmi'],
          tip.detay,
        ]
          .map((x) => x ?? '')
          .join('\u0001'),
      )
      .digest('hex')
      .slice(0, 32);
    const var_ = tipler.get(kimlik);
    if (var_) {
      if (yil && !var_.yillar.includes(yil)) var_.yillar.push(yil);
    } else tipler.set(kimlik, { ...tip, kimlik, yillar: yil ? [yil] : [] });
  }
  const liste = [...tipler.values()];
  if (!liste.length) throw new SahipDosyaHatasi('Dosyada okunabilen satır yok');
  for (const t of liste) t.yillar.sort((x, y) => x - y);
  return {
    kategoriler: [...kategoriler],
    tipler: liste,
    satir: govde.length,
    ayniSatir,
    hatalar,
    atlanan,
    markalar: new Set(liste.map((t) => `${t.kategori}\u0001${t.marka}`)).size,
    modeller: new Set(
      liste.filter((t) => t.model).map((t) => `${t.kategori}\u0001${t.marka}\u0001${t.model}`),
    ).size,
  };
}
