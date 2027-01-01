/**
 * EİDS'ten gelen marka ve ticari adın katalogla eşleştirilmesi (Karar 17, 60; sahip isteği 31 Aralık 2026: "plaka
 * girince bilgiler e-Devlet'ten gelsin"). Bakanlık yalnızca marka, ticari ad ("Y SANDERO AMBİANCE 1.2 16V") ve model
 * yılını verir. Katalogda bir sütun ancak tek seçeneğe uyuyorsa seçilir; uymuyorsa seçici kişiye sorar (tahmin yok).
 */

import { z } from 'zod';

/** Ön sorgu: plaka ve kişinin seçtiği kategori (garajda kök kategori, portföyde araç kategorisi) */
export const eidsOnSorguSchema = z.object({
  plaka: z.string().trim().min(4, 'Plakayı yazın').max(20),
  kategori: z.string().trim().min(2).max(60),
});

/** Ön sorgunun yanıtı (`POST /garaj/eids-sorgu`, `POST /portfolio/eids-sorgu`) */
export interface EidsOnSorgu {
  durum: 'yetkili' | 'yetkisiz';
  /** Yetki yoksa kişiye gösterilen yol */
  mesaj?: string;
  /** Bakanlıktan gelen, değiştirilemeyen bilgiler */
  bakanlik?: { marka: string; ticariAd: string; modelYili: string; ilanSuresi: string | null };
  /** Model yılı (sayı); geçerli değilse null */
  yil?: number | null;
  /** Katalogda eşleşen kategori (garajda kişinin seçtiğinden farklı olabilir: SUV, ticari) */
  kategori?: string;
  /** Katalog anahtarları: marka, model (seri), yakıt, kasa, motor, versiyon (paket) */
  secim?: EidsKatalogSecimi;
  /**
   * Ticari ada uyan araçların yıldan sonraki sütunları: kişi belirsiz kalan sütunu (çoğu kez yakıt: benzin ya da LPG)
   * seçince sonrakiler bunlardan tekse kendiliğinden dolar (`eidsDoldur`)
   */
  adaylar?: EidsAday[];
  /** Kategorinin katalogu yoksa marka ve model elle yazılır: Bakanlıktaki adlarla doldurulur */
  elle?: { marka: string; model: string };
}

export interface EidsKatalogSecimi {
  marka?: string;
  model?: string;
  yakit?: string;
  kasa?: string;
  motor?: string;
  versiyon?: string;
}

const HARF: Record<string, string> = {
  İ: 'I',
  Ş: 'S',
  Ğ: 'G',
  Ü: 'U',
  Ö: 'O',
  Ç: 'C',
  Â: 'A',
  Î: 'I',
  Û: 'U',
  Ë: 'E',
  É: 'E',
  È: 'E',
};

/** Metnin karşılaştırma parçaları: büyük harf, Türkçe harfler sadeleşir ("AMBİANCE" = "Ambiance"); nokta ve artı kalır */
export function eidsParcalari(s: string): string[] {
  return s
    .toLocaleUpperCase('tr')
    .replace(/[İŞĞÜÖÇÂÎÛËÉÈ]/g, (h) => HARF[h] ?? h)
    .split(/[^A-Z0-9.+]+/)
    .map((p) => p.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean);
}

/** İki ad boşluk ve işaretler dışında aynı mı ("MERCEDES-BENZ" = "Mercedes Benz") */
export function eidsAdAyni(a: string, b: string): boolean {
  const x = eidsParcalari(a).join('');
  return x !== '' && x === eidsParcalari(b).join('');
}

/** Adın parçaları metinde art arda geçiyorsa parça sayısı, geçmiyorsa 0 (seri adı: "SANDERO", "SANDERO STEPWAY") */
export function eidsArdisik(ad: string, metin: readonly string[]): number {
  const p = eidsParcalari(ad);
  if (!p.length) return 0;
  for (let i = 0; i + p.length <= metin.length; i++) {
    if (p.every((x, j) => metin[i + j] === x)) return p.length;
  }
  return 0;
}

/** Adın bütün parçaları metinde geçiyorsa (sırası önemsiz) parça sayısı, geçmiyorsa 0 (motor "1.2 16V", paket) */
export function eidsIcinde(ad: string, metin: readonly string[]): number {
  const p = eidsParcalari(ad);
  return p.length && p.every((x) => metin.includes(x)) ? p.length : 0;
}

/** En yüksek puanlı tek aday; puan 0 ya da birden çok aday en yüksek puandaysa null */
export function tekEnIyi<T>(adaylar: readonly T[], puan: (t: T) => number): T | null {
  let en = 0;
  let secilen: T[] = [];
  for (const a of adaylar) {
    const p = puan(a);
    if (p > en) {
      en = p;
      secilen = [a];
    } else if (p === en && p > 0) secilen.push(a);
  }
  return secilen.length === 1 ? (secilen[0] as T) : null;
}

/** Marka, model ve yıla uyan bir katalog aracı (satır) */
export interface EidsAracSatiri {
  yakit: string | null;
  kasa: string | null;
  motor: string | null;
  motorAd: string | null;
  versiyon: string | null;
  versiyonAd: string | null;
}

/** Yıldan sonraki sütunlar (seçicinin sırasıyla) */
const SONRAKI = ['yakit', 'kasa', 'motor', 'versiyon'] as const;
export type EidsAday = Record<(typeof SONRAKI)[number], string | null>;

/**
 * Ticari ada uyan araçlar: adı ticari adda geçen motor ve paket araçları daraltır (en çok parçası tutan; hiçbiri
 * tutmazsa daraltılmaz). Aynı sütun değerleri bir kez.
 */
export function eidsAdaylari(satirlar: readonly EidsAracSatiri[], ticariAd: string): EidsAday[] {
  const metin = eidsParcalari(ticariAd);
  const daralt = (liste: readonly EidsAracSatiri[], ad: (s: EidsAracSatiri) => string | null) => {
    const puan = (s: EidsAracSatiri) => {
      const a = ad(s);
      return a ? eidsIcinde(a, metin) : 0;
    };
    const en = Math.max(0, ...liste.map(puan));
    return en > 0 ? liste.filter((s) => puan(s) === en) : liste;
  };
  const dar = daralt(
    daralt(satirlar, (s) => s.motorAd),
    (s) => s.versiyonAd,
  );
  const gorulen = new Map<string, EidsAday>();
  for (const s of dar) {
    const a: EidsAday = { yakit: s.yakit, kasa: s.kasa, motor: s.motor, versiyon: s.versiyon };
    gorulen.set(JSON.stringify(a), a);
  }
  return [...gorulen.values()];
}

/**
 * Seçicinin yıldan sonraki sütunları (yakıt › kasa › motor › versiyon). Seçilmiş sütunlara uyan adaylarda sütunlar
 * sırayla: seçilmişse geçilir, tek değer varsa seçilir; ilk belirsiz ya da "Fark etmez" denen sütunda durulur
 * (sonrakini seçmek seçicinin sırasını bozar). Seçim adaylardan hiçbirine uymuyorsa hiçbir şey eklenmez.
 */
export function eidsDoldur(
  adaylar: readonly EidsAday[],
  secim: Partial<Record<(typeof SONRAKI)[number], string | undefined>> & { farketmez?: readonly string[] },
): Pick<EidsKatalogSecimi, 'yakit' | 'kasa' | 'motor' | 'versiyon'> {
  const uyan = adaylar.filter((a) => SONRAKI.every((k) => !secim[k] || a[k] === secim[k]));
  const out: Pick<EidsKatalogSecimi, 'yakit' | 'kasa' | 'motor' | 'versiyon'> = {};
  if (!uyan.length) return out;
  for (const k of SONRAKI) {
    if (secim.farketmez?.includes(k)) break;
    if (secim[k]) continue;
    const degerler = new Set(uyan.map((a) => a[k]));
    const [tek] = degerler;
    if (degerler.size !== 1 || !tek) break;
    out[k] = tek;
  }
  return out;
}

/** Ön sorgunun ilk önerisi: adaylardan, hiçbir sütun seçilmemişken */
export function eidsSutunlari(
  satirlar: readonly EidsAracSatiri[],
  ticariAd: string,
): Pick<EidsKatalogSecimi, 'yakit' | 'kasa' | 'motor' | 'versiyon'> {
  return eidsDoldur(eidsAdaylari(satirlar, ticariAd), {});
}
