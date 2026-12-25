/**
 * Vasıta kategorileri (Karar 19; sahip kararı 25 Aralık 2026: "bütün kategorilerimiz katalog dosyasındakiler olacak"):
 * katalog ataması ve ilk kurulumun sırası. Kategoriler canlıda konsoldan yönetilir (Karar 45); web ve mobil menüyü
 * `GET /categories` ile okur, API'ye ulaşılamazsa bu listeyi gösterir.
 */
export const VEHICLE_CATEGORIES = [
  { slug: 'otomobil', name: 'Otomobil', listingDays: 30 },
  { slug: 'arazi-suv-pickup', name: 'Arazi, SUV & Pick-up', listingDays: 30 },
  { slug: 'motosiklet', name: 'Motosiklet', listingDays: 30 },
  { slug: 'minivan-panelvan', name: 'Minivan & Panelvan', listingDays: 30 },
  { slug: 'ticari', name: 'Ticari Araçlar', listingDays: 30 },
  { slug: 'elektrikli', name: 'Elektrikli Araçlar', listingDays: 30 },
  { slug: 'hasarli', name: 'Hasarlı Araçlar', listingDays: 30 },
  { slug: 'klasik', name: 'Klasik Araçlar', listingDays: 30 },
  { slug: 'engelli', name: 'Engelli Araçları', listingDays: 30 },
  { slug: 'atv-utv', name: 'ATV & UTV', listingDays: 30 },
  { slug: 'karavan', name: 'Karavan', listingDays: 30 },
  { slug: 'traktor', name: 'Traktör', listingDays: 30 },
  { slug: 'tarim-is-makineleri', name: 'Tarım & İş Makineleri', listingDays: 30 },
  { slug: 'yedek-parca', name: 'Yedek Parça, Aksesuar, Donanım & Tuning', listingDays: 30 },
] as const;

export type VehicleCategorySlug = (typeof VEHICLE_CATEGORIES)[number]['slug'];

/**
 * Alt kategoriler (katalog dosyasındaki ikinci seviye). Dosyadaki ad `dosya` (yazımı farklıysa) ile eşleşir.
 */
export const SUB_CATEGORIES = [
  { slug: 'kamyon-kamyonet', name: 'Kamyon & Kamyonet', parent: 'ticari' },
  { slug: 'cekici', name: 'Çekici', parent: 'ticari' },
  { slug: 'otobus', name: 'Otobüs', parent: 'ticari' },
  { slug: 'minibus-midibus', name: 'Minibüs & Midibüs', parent: 'ticari' },
  { slug: 'dorse', name: 'Dorse', parent: 'ticari' },
  { slug: 'romork', name: 'Römork', parent: 'ticari' },
  { slug: 'karoser-ust-yapi', name: 'Karoser & Üst Yapı', parent: 'ticari' },
  { slug: 'oto-kurtarici-tasiyici', name: 'Oto Kurtarıcı & Taşıyıcı', parent: 'ticari' },
  { slug: 'ticari-hat-plaka', name: 'Ticari Hat & Plaka', parent: 'ticari' },
  { slug: 'elektrikli-motosiklet', name: 'Elektrikli Motosiklet', parent: 'elektrikli' },
  { slug: 'elektrikli-scooter', name: 'Elektrikli Scooter', parent: 'elektrikli' },
  { slug: 'elektrikli-kickscooter', name: 'Elektrikli Kickscooter', parent: 'elektrikli' },
  { slug: 'elektrikli-atv-utv', name: 'Elektrikli ATV & UTV', parent: 'elektrikli' },
  { slug: 'elektrikli-hizmet', name: 'Elektrikli Hizmet Araçları', parent: 'elektrikli' },
  { slug: 'klasik-arabalar', name: 'Klasik Arabalar', parent: 'klasik' },
  { slug: 'klasik-arazi', name: 'Klasik Arazi Araçları', parent: 'klasik' },
  { slug: 'klasik-motosiklet', name: 'Klasik Motosikletler', parent: 'klasik' },
  { slug: 'klasik-ticari', name: 'Klasik Ticari Araçlar', parent: 'klasik' },
  { slug: 'klasik-van-minibus', name: 'Klasik Van / Minibüs', parent: 'klasik' },
  { slug: 'tarim-makineleri', name: 'Tarım Makineleri', parent: 'tarim-is-makineleri' },
  { slug: 'is-makineleri', name: 'İş Makineleri', parent: 'tarim-is-makineleri' },
  { slug: 'sanayi', name: 'Sanayi', parent: 'tarim-is-makineleri' },
  { slug: 'otomotiv-ekipmanlari', name: 'Otomotiv Ekipmanları', parent: 'yedek-parca' },
  { slug: 'motosiklet-ekipmanlari', name: 'Motosiklet Ekipmanları', parent: 'yedek-parca' },
] as const;

/**
 * Hasarlı Araçlar'ın katalogları (sahibin dosyasında Hasarlı Araçlar › araç türü): talepteki "Araç türü"
 * (`aracTuru`) seçeneği → katalog anahtarı. `dosya` dosyadaki ikinci seviye. Eski talepteki "elektrikli" türü
 * Elektrikli Araçlar kataloğunu kullanır.
 */
export const HASARLI_KATALOGLARI = [
  { tur: 'otomobil', dosya: 'Otomobil', katalog: 'hasarli-otomobil' },
  { tur: 'arazi', dosya: 'Arazi, SUV, Pick-up', katalog: 'hasarli-arazi' },
  { tur: 'minivan', dosya: 'Minivan & Panelvan', katalog: 'hasarli-minivan' },
  { tur: 'motosiklet', dosya: 'Motosiklet', katalog: 'hasarli-motosiklet' },
  { tur: 'ticari', dosya: 'Ticari Araç', katalog: 'hasarli-ticari' },
  { tur: 'elektrikli', dosya: null, katalog: 'elektrikli' },
] as const;

/** Katalog anahtarları: kategori ve alt kategori adresleri ve hasarlı katalogları (`catalog_variants.categories`) */
export const KATALOG_ANAHTARLARI: readonly string[] = [
  ...VEHICLE_CATEGORIES.map((c) => c.slug),
  ...SUB_CATEGORIES.map((c) => c.slug),
  ...HASARLI_KATALOGLARI.map((h) => h.katalog),
];

/**
 * Talep kategorisinin katalog anahtarı: kategorinin (ya da alt kategorinin) kendisi; hasarlı talepte seçilen araç
 * türünün hasarlı kataloğu (araç türü seçilmeden yok). Kapalı Kiralık Araçlar'ın eski talepleri otomobil kataloğu.
 */
export function katalogAnahtari(slug: string, aracTuru?: unknown): string | undefined {
  if (slug === 'hasarli') return HASARLI_KATALOGLARI.find((h) => h.tur === aracTuru)?.katalog;
  if (slug === 'kiralik') return 'otomobil';
  return slug;
}

/** Katalog anahtarının okunur adı: "Otomobil", "Ticari Araçlar › Çekici", "Hasarlı Araçlar › Motosiklet" */
export function katalogAdi(anahtar: string): string {
  const ust = VEHICLE_CATEGORIES.find((c) => c.slug === anahtar);
  if (ust) return ust.name;
  const alt = SUB_CATEGORIES.find((c) => c.slug === anahtar);
  if (alt)
    return `${VEHICLE_CATEGORIES.find((c) => c.slug === alt.parent)?.name ?? alt.parent} › ${alt.name}`;
  const h = HASARLI_KATALOGLARI.find((x) => x.katalog === anahtar);
  return h?.dosya ? `Hasarlı Araçlar › ${h.dosya}` : anahtar;
}

/**
 * Bir adın karşılaştırma anahtarı: harf ve rakam dışı her şey ve "ve" bağlacı atılır. Dosyadaki "Arazi, SUV, Pick-up"
 * ile kategorinin "Arazi, SUV & Pick-up" adı aynı anahtarı verir.
 */
export const adAnahtari = (ad: string) =>
  ad
    .toLocaleLowerCase('tr-TR')
    .replace(/\sve\s/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '');

/** Katalog dosyasındaki kategori adının ana kategori adresi */
export const kategoriAdresi = (ad: string): VehicleCategorySlug | null =>
  VEHICLE_CATEGORIES.find((c) => adAnahtari(c.name) === adAnahtari(ad) || c.slug === ad.trim())?.slug ?? null;

/** Katalog dosyasındaki alt kategori adının adresi (üst kategori içinde) */
export const altKategoriAdresi = (ust: string, ad: string): string | null =>
  SUB_CATEGORIES.find((c) => c.parent === ust && adAnahtari(c.name) === adAnahtari(ad))?.slug ?? null;

/** Alt kategorinin üstü (ana kategoride null) */
export const altKategoriUstu = (slug: string): string | null =>
  SUB_CATEGORIES.find((c) => c.slug === slug)?.parent ?? null;

/**
 * Seçicide sütunların adı ve sorusu kategoriye göre (sahibin dosyasında seviyelerin anlamı): ör. Tarım
 * Makineleri'nde ilk seviye makinenin türü, ikincisi marka. Yazılmayan sütun ortak adı (`KATALOG_SUTUN_ADLARI`) alır.
 */
export const KATALOG_ETIKETLERI: Record<
  string,
  Partial<Record<'marka' | 'model' | 'motor' | 'versiyon', string>>
> = {
  'tarim-makineleri': { marka: 'Makine türü', model: 'Marka', motor: 'Model' },
  'is-makineleri': { marka: 'Makine türü', model: 'Marka', motor: 'Model' },
  sanayi: { marka: 'Makine türü', model: 'Marka', motor: 'Model' },
  'otomotiv-ekipmanlari': { marka: 'Ürün grubu', model: 'Tür', motor: 'Alt tür', versiyon: 'Ürün' },
  'motosiklet-ekipmanlari': { marka: 'Ürün grubu', model: 'Tür', motor: 'Alt tür', versiyon: 'Ürün' },
};
