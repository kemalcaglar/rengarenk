import {
  type CategoryDefinition,
  type CategoryField,
  type CategoryRules,
  demandSchema,
  effectiveFields,
} from './category-schema.js';
import { SUTUN_ALANI, TAM_KATALOGLAR } from './katalog.js';

/**
 * Talep sihirbazının 3. adımı (Kriterler) ve tanıtımı (sahip isteği, 17 Kasım 2026). Web ve uygulama aynı kuralları
 * kullanır:
 * - Yıl, yakıt, kasa, motor, versiyon ve araç katalog seçicisinden gelir (sahip kararı, 14 Aralık 2026; `katalog.ts`);
 *   birden çok seçenek için alternatif eklenir.
 * - Hasar kaydı (tramer tutarı yeterli), motor hacmi, motor gücü ve çekiş (araçtan ve teknik özelliklerden gelir)
 *   sorulmaz.
 * - Bütçe tek rakamdır (üst sınır; eşleşmede %5 pay).
 * - Alanlar yukarıdan aşağı adım adım açılır: bir alan yanıtlanınca (değer ya da "Fark etmez") sıradaki görünür.
 */

/** Sihirbazda sorulmayan alanlar ve nedeni (şemada durur; eski taleplerdeki değerler görünür) */
export const SIHIRBAZDA_SORULMAZ: Readonly<Record<string, string>> = {
  hasar: 'Hasar durumu boya ve hasar adımındaki tramer tutarıyla belirlenir',
  motorHacmi: 'Teknik özelliklerden gelir',
  motorGucu: 'Teknik özelliklerden gelir',
  cekis: 'Seçilen araçtan gelir (sahip isteği, 14 Aralık 2026)',
};

/**
 * Kategorinin katalog anahtarında sorulmayan alanlar: yalnızca dosyası teknik bilgi taşıyan kataloglarda (otomobil,
 * arazi, minivan) ya da katalogsuz eski çağrılarda; motosiklet, klasik, engelli… katalogunda motor hacmi, gücü ve
 * çekiş sorulur (sahibin akış görselleri, 25 Aralık 2026).
 */
export const sihirbazdaSorulmaz = (kategori?: string): Readonly<Record<string, string>> =>
  kategori === undefined || TAM_KATALOGLAR.includes(kategori) ? SIHIRBAZDA_SORULMAZ : {};

const ONDE = ['kasa', 'paket', 'yil'];

/** 3. adımdaki sorular, açılış sırasıyla: kasa ve makyaj, donanım paketi, model yılı, diğerleri; bütçe en sonda */
export function kriterSirasi(fields: readonly CategoryField[], kategori?: string): CategoryField[] {
  const sorulmaz = sihirbazdaSorulmaz(kategori);
  const kalan = fields.filter((f) => !(f.key in sorulmaz));
  return [
    ...ONDE.flatMap((k) => kalan.filter((f) => f.key === k)),
    ...kalan.filter((f) => !ONDE.includes(f.key) && f.key !== 'butce'),
    ...kalan.filter((f) => f.key === 'butce'),
  ];
}

/**
 * Taslakta saklanan sihirbaz durumu (sahip bildirimi, 7 Aralık 2026: taslağa dönünce "Fark etmez" denen sorular boş
 * görünüyordu). Alternatif sırasıyla: "Fark etmez" denen sorular ve "Yılı kendim gireceğim" seçimi. Talep verisinde
 * `data.sihirbaz` olarak durur; yayında ve düzenlemede atılır (talebin değeri değildir).
 */
export interface SihirbazDurumu {
  gecilen?: string[][];
  elle?: boolean[];
}

/** Alternatifte bir soruyu "Fark etmez" olarak işaretler */
export function gecilenEkle(d: SihirbazDurumu | undefined, alt: number, key: string): SihirbazDurumu {
  const gecilen = Array.from(
    { length: Math.max(alt + 1, d?.gecilen?.length ?? 0) },
    (_, i) => d?.gecilen?.[i] ?? [],
  );
  gecilen[alt] = [...new Set([...(gecilen[alt] ?? []), key])];
  return { ...d, gecilen };
}

/** Seçicinin "Fark etmez" dediği alanları alternatife yazar (seçicinin olmayan alanlara dokunmaz) */
export function katalogGecilenYaz(
  d: SihirbazDurumu | undefined,
  alt: number,
  keys: readonly string[],
): SihirbazDurumu {
  const secici = new Set(Object.values(SUTUN_ALANI));
  const gecilen = Array.from(
    { length: Math.max(alt + 1, d?.gecilen?.length ?? 0) },
    (_, i) => d?.gecilen?.[i] ?? [],
  );
  gecilen[alt] = [...new Set([...(gecilen[alt] ?? []).filter((k) => !secici.has(k)), ...keys])];
  return { ...d, gecilen };
}

/** Alternatifte "Yılı kendim gireceğim" seçimini yazar */
export function elleYaz(d: SihirbazDurumu | undefined, alt: number, v: boolean): SihirbazDurumu {
  const elle = Array.from(
    { length: Math.max(alt + 1, d?.elle?.length ?? 0) },
    (_, i) => d?.elle?.[i] ?? false,
  );
  elle[alt] = v;
  return { ...d, elle };
}

/** Alternatif kaldırılınca durumu da kayar */
export function sihirbazAltSil(d: SihirbazDurumu | undefined, alt: number): SihirbazDurumu | undefined {
  if (!d) return d;
  return {
    ...(d.gecilen ? { gecilen: d.gecilen.filter((_, i) => i !== alt) } : {}),
    ...(d.elle ? { elle: d.elle.filter((_, i) => i !== alt) } : {}),
  };
}

/**
 * Adım adım açılış: son yanıtlanan sorunun bir sonrasına kadar açıktır. `gecilen`: bu oturumda "Fark etmez" denen
 * sorular (değer yazılmaz). Sayfa yeniden açıldığında yanıtlanmış en son sorunun öncesi zaten açık kalır.
 */
export function acikSoruSayisi(
  sirali: readonly CategoryField[],
  yanitli: (f: CategoryField) => boolean,
  gecilen: ReadonlySet<string>,
): number {
  let n = 0;
  sirali.forEach((f, i) => {
    if (yanitli(f) || gecilen.has(f.key)) n = i + 1;
  });
  return Math.min(sirali.length, n + 1);
}

const KASA_TIPI: [RegExp, string][] = [
  [/sedan|saloon|limuzin/i, 'sedan'],
  [/station|kombi|estate|touring|variant|avant|sports ?tourer/i, 'station_wagon'],
  [/hatchback|liftback|sportback/i, 'hatchback'],
  [/coup[eé]/i, 'coupe'],
  [/cabrio|roadster|convertible|spider|spyder/i, 'cabrio'],
  [/\bmpv\b|minivan/i, 'mpv'],
  [/crossover/i, 'crossover'],
  [/\bsuv\b/i, 'suv'],
  [/pick ?up/i, 'pickup'],
  [/arazi|off.?road/i, 'arazi'],
];

/** Katalogdaki kasa adının talepteki kasa tipi karşılığı ("Hatchback 5 kapı" → hatchback); bilinmiyorsa null */
export function kasaTipiOf(body: string | null | undefined): string | null {
  if (!body) return null;
  return KASA_TIPI.find(([re]) => re.test(body))?.[1] ?? null;
}

/** Sihirbaz adımlarının tanıtımı: her üyeye her adım için bir kez gösterilir (`POST /me/tanitim`) */
export const SIHIRBAZ_TANITIM = {
  kategori: {
    baslik: 'Ne aradığınızı seçin',
    metin:
      "Rengarenksite'de ilanı alıcı verir: aradığınız aracı yazarsınız, uygun aracı olan galeriler ve satıcılar size ulaşır. Önce kategoriyi seçmeniz gerekiyor; sonraki adımlar kategoriye göre değişir.",
  },
  ana_arac: {
    baslik: 'Aradığınız aracı belirleyin',
    metin:
      'Seçimleri soldan sağa, sütun sütun yapabilirsiniz: marka, model ve yıl zorunludur; yakıt, kasa, motor, versiyon ve araçta "Fark etmez" diyebilirsiniz. Marka ve model talep boyunca sabit kalır.',
  },
  kriterler: {
    baslik: 'Kriterlerinizi adım adım girin',
    metin:
      'Sorular sırayla açılır. Araç seçtiyseniz vites, kasa seçtiyseniz kasa tipi sorulmaz. Başka bir yıl, kasa ya da motor da istiyorsanız "Alternatif ekle" ile ikinci bir seçenek oluşturabilirsiniz.',
  },
  boya_hasar: {
    baslik: 'Boya, değişen ve hasar',
    metin:
      'Şemada her parça için kabul ettiğiniz en fazla işlemi seçebilir, en çok tramer tutarını yazabilirsiniz. Kabul etmediğiniz işlemlerden biri olan araçların sahipleri size yazamaz.',
  },
  konum_iletisim: {
    baslik: 'Konum, açıklama ve iletişim',
    metin:
      'Bu adımda konumunuzu seçip talebinize bir başlık ve açıklama yazabilirsiniz. Açıklamada kalın, renkli ve büyük yazı kullanabilirsiniz. Satıcıların size nasıl ulaşacağını (mesaj, telefon, WhatsApp) siz belirlersiniz.',
  },
  onizleme: {
    baslik: 'Kontrol edin ve yayınlayın',
    metin:
      'Talebiniz satıcılara böyle görünecek. Bilgileri kontrol ettikten sonra isterseniz öne çıkarma seçip talebinizi yayınlayabilirsiniz. Yayından sonra da düzenleyebilirsiniz.',
  },
} as const;
export type SihirbazAdimi = keyof typeof SIHIRBAZ_TANITIM;
/** Tanıtım anahtarı: `sihirbaz.kriterler` */
export const tanitimAnahtari = (adim: SihirbazAdimi) => `sihirbaz.${adim}`;
export const TANITIM_ANAHTARLARI = (Object.keys(SIHIRBAZ_TANITIM) as SihirbazAdimi[]).map(tanitimAnahtari);

/** Sihirbazda gösterilen alan hatası (sunucunun `issues` biçimi: "alanlar.konum", "alternatifler.0.yil") */
export interface AdimHatasi {
  path: string;
  message: string;
}

/**
 * Bir adımdaki eksik ya da hatalı bilgiler (sahip kuralı, 15 Aralık 2026: "zorunlu bir veri varken bir sonraki adıma
 * geçememeliyim"). Yayındaki doğrulamanın (`demandSchema`) aynısı çalışır; yalnızca o adımın alanlarına ait hatalar
 * döner, sonraki adımların eksikleri ilerlemeyi engellemez. Katalog seçicinin sorduğu alanlar Araç adımına sayılır. Web ve uygulama sihirbazı "Devam et"te bunu kullanır.
 */
export function adimHatalari(
  sema: { fields: CategoryField[]; rules: CategoryRules } & Partial<Pick<CategoryDefinition, 'baseWeights'>>,
  veri: { alanlar: Record<string, unknown>; alternatifler: Record<string, unknown>[] },
  adim: string,
  /** Katalog seçicisi var mı (dosyası olmayan kategoride marka ve model elle yazılır, yıl Tercihler'de sorulur) */
  secicili = true,
): AdimHatasi[] {
  const def = { baseWeights: { konum: 0, butce: 0 }, ...sema } as CategoryDefinition;
  const r = demandSchema(def).safeParse(veri);
  if (r.success) return [];
  const alanlar = effectiveFields(def);
  const adimi = new Map<string, string>(alanlar.map((f) => [f.key, f.step]));
  // Katalogu olan kategoride yıl, yakıt, kasa, motor, paket ve araç Araç adımındaki seçiciden sorulur
  if (secicili && alanlar.some((f) => f.type === 'catalog'))
    for (const k of ['yil', ...Object.values(SUTUN_ALANI)]) if (adimi.has(k)) adimi.set(k, 'ana_arac');
  const gorulen = new Set<string>();
  return r.error.issues
    .map((i) => ({ path: i.path.join('.'), message: i.message }))
    .filter((h) => {
      // Aynı hata doğrulayıcının iki katmanından gelebilir; bir kez yazılır
      const anahtar = `${h.path}|${h.message}`;
      if (gorulen.has(anahtar)) return false;
      gorulen.add(anahtar);
      const p = h.path.split('.');
      const key = p[0] === 'alanlar' ? p[1] : p[0] === 'alternatifler' ? p[2] : undefined;
      return key !== undefined && adimi.get(key) === adim;
    });
}
