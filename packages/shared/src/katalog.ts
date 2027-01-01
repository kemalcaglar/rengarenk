import { z } from 'zod';
import { KATALOG_ETIKETLERI } from './categories.js';

/**
 * Çok sütunlu katalog seçicisi (Cascading Multi-Column Selector; sahip kararı, 14 Aralık 2026; docs/KATALOG-YENI.md).
 * Sütunlar soldan sağa: Marka › Model › Yıl › Yakıt › Kasa › Motor › Versiyon › Araç. Marka, model ve yıl zorunlu;
 * sonrakiler "Fark etmez" bırakılabilir. Yılda aralık seçilir (ilk ve son tıklanan yıl). Her sütunun seçenekleri ayrı
 * istekle gelir (`GET /catalog/secim/:sutun`); katalog toplu verilmez.
 */
export const KATALOG_SUTUNLARI = [
  'marka',
  'model',
  'yil',
  'yakit',
  'kasa',
  'motor',
  'versiyon',
  'arac',
] as const;
export type KatalogSutunu = (typeof KATALOG_SUTUNLARI)[number];

export const KATALOG_SUTUN_ADLARI: Record<KatalogSutunu, string> = {
  marka: 'Marka',
  model: 'Model',
  yil: 'Yıl',
  yakit: 'Yakıt',
  kasa: 'Kasa',
  motor: 'Motor',
  versiyon: 'Versiyon',
  arac: 'Araç',
};

/** Zorunlu sütunlar: bunlar seçilmeden talep ilerlemez */
export const KATALOG_ZORUNLU: readonly KatalogSutunu[] = ['marka', 'model', 'yil'];

/**
 * Seçicinin soru soru akışında her sütunun sorusu ve kısa ipucu (sahip onayı, 14 Aralık 2026: "Talep oluşturma akışı
 * – yeni tasarım"). Web ve mobil aynı metni kullanır.
 */
export const KATALOG_SORULARI: Record<KatalogSutunu, { soru: string; ipucu: string }> = {
  marka: { soru: 'Hangi marka?', ipucu: 'Yazmaya başlayabilir ya da listeden seçebilirsiniz.' },
  model: { soru: 'Hangi model?', ipucu: 'Bu markanın Türkiye’de satılmış modelleri.' },
  yil: {
    soru: 'Hangi model yılı?',
    ipucu:
      'Bir yıl seçebilirsiniz. Birkaç yıla açıksanız aşağıdaki “Yıl aralığı seç” düğmesini kullanabilirsiniz.',
  },
  yakit: { soru: 'Yakıt türü?', ipucu: 'Yalnızca bu model ve yılda satılanlar.' },
  kasa: { soru: 'Hangi kasa?', ipucu: 'Kasayı seçince kasa tipini ayrıca sormuyoruz.' },
  motor: {
    soru: 'Hangi motor?',
    ipucu: 'Emin değilseniz “Fark etmez” diyebilirsiniz; satıcılar size seçenek sunar.',
  },
  versiyon: {
    soru: 'Donanım paketi?',
    ipucu: 'Paket adı ilanlarda yazar; emin değilseniz bu soruyu geçebilirsiniz.',
  },
  arac: { soru: 'Tam olarak hangisi?', ipucu: 'Vites bu seçimden gelir, sonra sorulmaz.' },
};

/**
 * Yılı sorulmayan kataloglar (yedek parça ve ekipman): seçicide yıl sütunu yok, sonraki sütunlar yılsız istenir.
 */
export const YILSIZ_KATALOGLAR: readonly string[] = [
  'otomotiv-ekipmanlari',
  'motosiklet-ekipmanlari',
  'yedek-parca',
];

/**
 * Dosyası yakıt, kasa ve teknik bilgi taşıyan kataloglar (sahibin düz biçimli dosyaları: otomobil, arazi, minivan).
 * Diğerlerinde (seviyeli dosya) seçici yalnızca marka, model, yıl, motor ve versiyonu sorar; yakıt, kasa tipi, motor
 * hacmi, gücü ve çekiş Tercihler adımında sorulur (sahibin akış görselleri, 25 Aralık 2026).
 */
export const TAM_KATALOGLAR: readonly string[] = ['otomobil', 'arazi-suv-pickup', 'minivan-panelvan'];

/** Kategorinin seçicide sorulan sütunları (verilen sırayla); yılsız katalogda yıl, seviyeli katalogda yakıt ve kasa yok */
export const katalogSutunlari = (kategori: string, sutunlar: readonly KatalogSutunu[] = KATALOG_SUTUNLARI) =>
  sutunlar.filter(
    (k) =>
      !(k === 'yil' && YILSIZ_KATALOGLAR.includes(kategori)) &&
      !((k === 'yakit' || k === 'kasa') && !TAM_KATALOGLAR.includes(kategori)),
  );

/** Sütunun kategorideki adı (Tarım Makineleri'nde "Marka" yerine "Makine türü" …) */
export const katalogSutunAdi = (kategori: string, k: KatalogSutunu) =>
  (KATALOG_ETIKETLERI[kategori] as Partial<Record<KatalogSutunu, string>> | undefined)?.[k] ??
  KATALOG_SUTUN_ADLARI[k];

/** Sütunun kategorideki sorusu; adı değişen sütunda "Makine türü?" gibi kısa soru ve genel ipucu */
export function katalogSorusu(kategori: string, k: KatalogSutunu): { soru: string; ipucu: string } {
  const ad = (KATALOG_ETIKETLERI[kategori] as Partial<Record<KatalogSutunu, string>> | undefined)?.[k];
  return ad
    ? { soru: `${ad}?`, ipucu: 'Listeden seçebilir, emin değilseniz “Fark etmez” diyebilirsiniz.' }
    : KATALOG_SORULARI[k];
}

/** "Kalanları geç": verilen sütunlardan seçilmemiş ve zorunlu olmayanlar "Fark etmez" sayılır */
export function kalanlariGec(s: KatalogSecimi, sutunlar: readonly KatalogSutunu[]): KatalogSecimi {
  const fe = new Set(s.farketmez ?? []);
  for (const k of sutunlar) {
    if (KATALOG_ZORUNLU.includes(k)) continue;
    if (k === 'yil' ? s.yil : s[k]) continue;
    fe.add(k);
  }
  return { ...s, farketmez: KATALOG_SUTUNLARI.filter((k) => fe.has(k)) };
}

export interface KatalogSecenek {
  deger: string;
  ad: string;
  /** Araç sütununda dosyadaki ayrıntı: "2016 - 2020 • Otomatik • Sedan • 90hp, 999cc" */
  alt?: string;
  /** Araç sütununda vites (tek değerse) */
  vites?: string;
  /** Kasa sütununda kasa tipi anahtarı (sedan, hatchback…; şemanın `kasaTipi` seçeneği) */
  tip?: string;
}

/**
 * Bir alternatifin seçimi. Sütun boşsa ya seçilmedi ya "Fark etmez" denildi (`farketmez`). Yıl aralıktır.
 * Talep verisinde: marka ve model talebin `model` alanında; yıl `yil`, yakıt `yakit`, kasa `kasa`, motor `motor`,
 * versiyon `paket`, araç `arac` ve vitesi `vites` alanında (alternatif başına).
 */
export interface KatalogSecimi {
  marka?: string;
  model?: string;
  yil?: { min: number; max: number };
  yakit?: string;
  kasa?: string;
  motor?: string;
  versiyon?: string;
  arac?: string;
  farketmez?: KatalogSutunu[];
}

const yilAraligi = z
  .string()
  .regex(/^\d{4}(-\d{4})?$/)
  .transform((s, ctx) => {
    const [a, b] = s.split('-').map(Number) as [number, number?];
    const r: [number, number] = [a, b ?? a];
    if (r[0] > r[1]) {
      ctx.addIssue({ code: 'custom', message: 'Yıl aralığı ters' });
      return z.NEVER;
    }
    return r;
  });
const kisa = z.string().trim().min(1).max(200);

/** `GET /catalog/secim/:sutun` sorgusu */
export const katalogSecimSorgusu = z
  .object({
    kategori: z.string().trim().min(1).max(60),
    marka: kisa.optional(),
    model: kisa.optional(),
    yil: yilAraligi.optional(),
    yakit: kisa.optional(),
    kasa: kisa.optional(),
    motor: kisa.optional(),
    versiyon: kisa.optional(),
  })
  .strip();

/** Sorgu metni: istemcinin seçimi ve istenen sütun; sütundan sonraki seçimler gönderilmez */
export function katalogSorgusu(kategori: string, s: KatalogSecimi, sutun: KatalogSutunu): string {
  const sira = KATALOG_SUTUNLARI.indexOf(sutun);
  const q = new URLSearchParams({ kategori });
  const ekle = (k: KatalogSutunu, v: string | undefined) => {
    if (v && KATALOG_SUTUNLARI.indexOf(k) < sira) q.set(k, v);
  };
  ekle('marka', s.marka);
  ekle('model', s.model);
  ekle('yil', s.yil ? (s.yil.min === s.yil.max ? `${s.yil.min}` : `${s.yil.min}-${s.yil.max}`) : undefined);
  ekle('yakit', s.yakit);
  ekle('kasa', s.kasa);
  ekle('motor', s.motor);
  ekle('versiyon', s.versiyon);
  return q.toString();
}

/**
 * Seçimden kesin çıkan vites ve kasa tipi (sahip bildirimi, 14 Aralık 2026: "ilk adımda aldığın veriyi sonraki
 * adımlarda isteme"). Araç seçildiyse onun vitesi, seçilmediyse seçime uyan bütün araçların vitesi tekse o; kasa
 * seçildiyse onun kasa tipi, seçilmediyse uyan bütün kasaların tipi tekse o. Kesin değilse alan yok (soru sorulur).
 */
export function katalogKesin(
  s: KatalogSecimi,
  araclar: readonly KatalogSecenek[] | null,
  kasalar: readonly KatalogSecenek[] | null,
): { vites?: string; tip?: string } {
  const tek = (xs: (string | undefined)[]) =>
    xs.length && xs.every(Boolean) && new Set(xs).size === 1 ? xs[0] : undefined;
  const aracUyan = araclar ? (s.arac ? araclar.filter((a) => a.deger === s.arac) : araclar) : [];
  const kasaUyan = kasalar ? (s.kasa ? kasalar.filter((k) => k.deger === s.kasa) : kasalar) : [];
  const vites = tek(aracUyan.map((a) => a.vites));
  const tip = tek(kasaUyan.map((k) => k.tip));
  return { ...(vites ? { vites } : {}), ...(tip ? { tip } : {}) };
}

/** Bir sütun değişince sonraki sütunların seçimleri silinir */
export function secimiDegistir(s: KatalogSecimi, sutun: KatalogSutunu, deger: string | null): KatalogSecimi {
  const sira = KATALOG_SUTUNLARI.indexOf(sutun);
  const out: KatalogSecimi = {};
  for (const k of KATALOG_SUTUNLARI.slice(0, sira)) {
    if (k === 'yil') {
      if (s.yil) out.yil = s.yil;
    } else if (s[k]) out[k] = s[k];
  }
  const fe = (s.farketmez ?? []).filter((k) => KATALOG_SUTUNLARI.indexOf(k) < sira);
  if (deger === null) fe.push(sutun);
  else if (sutun !== 'yil') out[sutun] = deger;
  if (fe.length) out.farketmez = fe;
  return out;
}

/**
 * Yıl sütununda tıklama: seçim yoksa ya da zaten aralık seçiliyse tıklanan yıl tek başına seçilir; tek yıl seçiliyken
 * başka bir yıl tıklanınca aralık olur.
 */
export function yilTikla(y: { min: number; max: number } | undefined, yil: number) {
  if (!y || y.min !== y.max) return { min: yil, max: yil };
  if (y.min === yil) return undefined;
  return { min: Math.min(y.min, yil), max: Math.max(y.max, yil) };
}

/** Seçimin sıradaki sütunu (seçilmemiş ve "Fark etmez" denmemiş ilk sütun); hepsi tamamsa null */
export function siradakiSutun(s: KatalogSecimi): KatalogSutunu | null {
  for (const k of KATALOG_SUTUNLARI) {
    if (k === 'yil' ? s.yil : s[k]) continue;
    if (s.farketmez?.includes(k)) continue;
    return k;
  }
  return null;
}

/** Zorunlu sütunlar seçildi mi */
export const secimTamam = (s: KatalogSecimi) => Boolean(s.marka && s.model && s.yil);

/** Türkçe sıralama (veritabanı Ş'yi S'nin önüne koyar) */
export const trCompare = (a: string, b: string) => a.localeCompare(b, 'tr', { numeric: true });

/**
 * Seçicinin sütunu ile talep alternatifindeki alan (yıl, marka ve model ayrı yazılır). `seri`: modeli olmayan markada
 * (kickscooter "BMW", modelsiz traktör markası) seçicinin kendiliğinden geçtiği model sütunu; yalnızca "Fark etmez"
 * listesinde durur, yoksa seçici model sorusunda kalıyordu (sahip bildirimi, 25 Aralık 2026).
 */
export const SUTUN_ALANI: Partial<Record<KatalogSutunu, string>> = {
  model: 'seri',
  yakit: 'yakit',
  kasa: 'kasa',
  motor: 'motor',
  versiyon: 'paket',
  arac: 'arac',
};

/** Talebin katalog değeri (`model` alanı): marka ve model anahtarları; dosyası olmayan kategoride elle yazılan adlar */
export interface KatalogAlanDegeri {
  make: string;
  series?: string;
  model?: string;
  elle?: true;
}

/**
 * Eski katalogun (14 Aralık 2026 öncesi) kasa anahtarları ("renault/megane/nesil/vmm/megane-sedan-2016-2016"): eski
 * taleplerde kalabilir; hiçbir yerde gösterilmez, seçime ve eşleşmeye alınmaz (talep "Fark etmez" sayılır).
 */
export const eskiKasaAnahtari = (v: string) => /\/(nesil|kusak|kuşak)\//.test(v);

/** Eski katalogun versiyon (paket) anahtarı ("renault/megane/paket/touch"); yenisi "marka/model/motor/versiyon" */
export const eskiPaketAnahtari = (v: string) => /^[^/]+\/[^/]+\/paket\//.test(v);

/** Alternatifin geçerli versiyon (paket) seçimleri; eski katalog anahtarları atılır (talep "Fark etmez" sayılır) */
export function paketDegerleri(a: Record<string, unknown> | undefined): string[] {
  const v = a?.paket;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !eskiPaketAnahtari(x)) : [];
}

/** Araç kaydındaki kasa ya da versiyon anahtarı; eski katalogdan kalmışsa yok sayılır (sayfada ve formda görünmez) */
export const gecerliKasa = (v: string | null | undefined) => (v && !eskiKasaAnahtari(v) ? v : undefined);
export const gecerliPaket = (v: string | null | undefined) => (v && !eskiPaketAnahtari(v) ? v : undefined);

/** Alternatifin geçerli kasa seçimleri (dosyadaki adlar); eski katalog anahtarları atılır */
export function kasaDegerleri(a: Record<string, unknown> | undefined): string[] {
  const v = a?.kasa;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !eskiKasaAnahtari(x)) : [];
}

/** Alternatifin verisinden seçici durumu; "Fark etmez" denen alanlar `gecilen` içinde (sihirbaz durumu) */
export function alternatiftenSecim(
  v: KatalogAlanDegeri | undefined,
  a: Record<string, unknown>,
  gecilen: readonly string[] = [],
): KatalogSecimi {
  const ilk = (x: unknown) =>
    Array.isArray(x) ? (x[0] as string | undefined) : typeof x === 'string' ? x : undefined;
  const y = a.yil as { min?: number; max?: number } | undefined;
  const s: KatalogSecimi = {};
  if (v && !v.elle) {
    s.marka = v.make;
    if (v.series) s.model = v.series;
  }
  if (y && (y.min !== undefined || y.max !== undefined)) {
    const min = (y.min ?? y.max) as number;
    s.yil = { min, max: Math.max(min, (y.max ?? y.min) as number) };
  }
  const yakit = ilk(a.yakit);
  const kasa = kasaDegerleri(a)[0];
  const motor = ilk(a.motor);
  const versiyon = paketDegerleri(a)[0];
  const arac = ilk(a.arac);
  if (yakit) s.yakit = yakit;
  if (kasa) s.kasa = kasa;
  if (motor) s.motor = motor;
  if (versiyon) s.versiyon = versiyon;
  if (arac) s.arac = arac;
  const fe = (Object.entries(SUTUN_ALANI) as [KatalogSutunu, string][])
    .filter(([sutun, alan]) => gecilen.includes(alan) && !s[sutun as keyof KatalogSecimi])
    .map(([sutun]) => sutun);
  if (fe.length) s.farketmez = fe;
  return s;
}

/**
 * Seçimi alternatife yazar: yıl, yakıt, kasa, motor, versiyon (`paket`), araç; araç seçildiyse vitesi, kasa seçildiyse
 * kasa tipi. Seçilmeyen sütunun alanı silinir. Dönen `gecilen`: "Fark etmez" denen alanlar.
 */
export function secimiAlternatifeYaz(
  a: Record<string, unknown>,
  s: KatalogSecimi,
  ek: { vites?: string; tip?: string } = {},
): { alternatif: Record<string, unknown>; gecilen: string[] } {
  const out: Record<string, unknown> = { ...a };
  for (const k of ['yil', 'yakit', 'kasa', 'motor', 'paket', 'arac']) delete out[k];
  if (s.yil) out.yil = { min: s.yil.min, max: s.yil.max };
  if (s.yakit) out.yakit = [s.yakit];
  if (s.kasa) out.kasa = [s.kasa];
  if (s.motor) out.motor = s.motor;
  if (s.versiyon) out.paket = [s.versiyon];
  if (s.arac) out.arac = s.arac;
  if (s.arac && ek.vites) out.vites = [ek.vites];
  if (s.kasa && ek.tip) out.kasaTipi = [ek.tip];
  const gecilen = (s.farketmez ?? []).map((k) => SUTUN_ALANI[k]).filter((x): x is string => Boolean(x));
  return { alternatif: out, gecilen };
}
