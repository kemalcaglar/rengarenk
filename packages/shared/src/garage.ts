import { z } from 'zod';
import { tcknGecerli } from './gallery.js';
import { COLOR_KEYS, damageSchema, FUEL_KEYS, GEAR_KEYS, normalizePlate } from './portfolio.js';

/**
 * Garajım (Karar 60–64, sahip kararı 7 Aralık 2026). Kullanıcı kendi aracını garajına ekler; garaj yalnızca sahibine
 * görünür. Araç e-Devlet (EİDS) ile doğrulanınca uyan taleplere iletilebilir (Karar 61) ve takasa konabilir (Karar 62).
 * Aynı anda 1 araç ücretsizdir; her ek araç için 12 aylık "Ek garaj yeri" alınır (12.8).
 */

/** Ücretsiz garaj yeri */
export const GARAGE_FREE_SLOTS = 1;
/** Ek garaj yerinin süresi (ay) */
export const GARAGE_SLOT_MONTHS = 12;
/** Ek garaj yeri ürünü (hak defteri türü ve ürün anahtarı) */
export const GARAGE_SLOT_PRODUCT = 'garaj_yeri';
/** "Alıcı çıkarsa haber ver": kişi başına haftada en çok bildirim (Karar 63) */
export const GARAGE_BUYER_WEEKLY = 3;
/** Hatırlatma günleri: bitişten 30 ve 7 gün önce (Karar 64; ek garaj yerinin bitişi de) */
export const GARAGE_REMINDER_DAYS = [30, 7] as const;
/**
 * Pazarlık payı (sahip isteği, 7 Aralık 2026): beklenen fiyat talebin bütçesinden bu kadar yukarıda ya da aşağıda olan
 * talepler de "bütçesine yakın" olarak gösterilir, iletilebilir ve alıcı bildirimi gider.
 */
export const GARAGE_PRICE_TOLERANCE = 200_000;

/**
 * Garajdan takaslı talebin herkese görünen bütçesi (Takas.dc.html: "Takas aracı + 350.000 TL"; sahip kuralı, 7 Aralık
 * 2026: garajdan araç verilince ayrıca bütçe sorulmaz). İç bütçe (eşleşme, sıralama) aracın beklenen fiyatı + nakittir
 * ve gösterilmez: beklenen fiyat yalnızca sahibine görünür.
 */
export function takasButcesi(nakit: number | null | undefined, arac = 'Takas aracı'): string {
  return nakit ? `${arac} + ${new Intl.NumberFormat('tr-TR').format(nakit)} TL` : arac;
}

/** Kartlarda bütçe metni: garajdan takaslı talepte "Takas aracı + nakit", diğerlerinde verilen biçim */
export function butceMetni(
  k: {
    butceMin: number | null;
    butceMax: number | null;
    takasArac?: string | null;
    takasNakit?: number | null;
  },
  bicim: (min: number | null, max: number | null) => string,
): string {
  return k.takasArac ? takasButcesi(k.takasNakit) : bicim(k.butceMin, k.butceMax);
}
export const GARAGE_PHOTO_MIN = 4;
export const GARAGE_PHOTO_MAX = 20;

/**
 * Garaja girebilen kök kategoriler: plakalı kara taşıtları. Deniz ve hava araçlarının e-Devlet doğrulaması olmadığı,
 * kiralık ve hasarlı da araç türü olmadığı için garaja girmez.
 */
export const GARAGE_CATEGORIES = [
  'otomobil',
  'arazi-suv-pickup',
  'elektrikli',
  'motosiklet',
  'minivan-panelvan',
  'ticari',
  'karavan',
  'klasik',
] as const;

export type GarageVerifyKey = 'TASLAK' | 'BEKLIYOR' | 'DOGRULANDI' | 'REDDEDILDI';
export type GarageStatusKey = 'AKTIF' | 'BEKLEMEDE' | 'CIKARILDI';

export const GARAGE_VERIFY_NAMES: Record<GarageVerifyKey, string> = {
  TASLAK: 'Doğrulanmadı',
  BEKLIYOR: 'e-Devlet onayı bekleniyor',
  DOGRULANDI: 'e-Devlet ile doğrulandı',
  REDDEDILDI: 'Doğrulanamadı',
};

export const GARAGE_STATUS_NAMES: Record<GarageStatusKey, string> = {
  AKTIF: 'Etkin',
  BEKLEMEDE: 'Beklemede',
  CIKARILDI: 'Garajdan çıkarıldı',
};

export const GARAGE_REMOVE_REASONS = [
  { key: 'sattim', ad: 'Sattım (Rengarenksite’de tanıştığım biriyle)' },
  { key: 'baska', ad: 'Başka yerden sattım' },
  { key: 'vazgectim', ad: 'Satmaktan vazgeçtim, garajımda tutmak istemiyorum' },
] as const;
export type GarageRemoveReason = (typeof GARAGE_REMOVE_REASONS)[number]['key'];

const tarih = z.iso.date().nullable().optional();

/** Garaj aracı (AracEkle.dc.html: araç, durum, fiyat ve bildirim adımları) */
export const garageVehicleSchema = z
  .object({
    kategori: z.string().trim().min(2).max(60),
    marka: z.string().trim().max(200).optional(),
    seri: z.string().trim().max(200).optional(),
    model: z.string().trim().max(200).optional(),
    kasa: z.string().trim().max(200).optional(),
    paket: z.string().trim().max(200).optional(),
    markaAd: z.string().trim().max(80).optional(),
    modelAd: z.string().trim().max(120).optional(),
    yil: z.coerce
      .number()
      .int()
      .min(1900, 'Model yılı geçerli değil')
      .refine((y) => y <= new Date().getFullYear() + 1, 'Model yılı geçerli değil'),
    km: z.coerce.number().int('Kilometre tam sayı olmalı').min(0).max(5_000_000),
    yakit: z.enum(FUEL_KEYS).optional(),
    vites: z.enum(GEAR_KEYS).optional(),
    renk: z.enum(COLOR_KEYS).optional(),
    hasar: damageSchema.default({
      parcalar: {},
      tramer: 0,
      sasiIslem: false,
      podyeIslem: false,
      airbagAcildi: false,
      agirHasar: false,
    }),
    aciklama: z.string().trim().max(1000).optional(),
    /** Beklenen fiyat; yalnızca sahibine görünür */
    beklenenFiyat: z.coerce
      .number()
      .int()
      .min(1000, 'Fiyat en az 1.000 TL olmalı')
      .max(10_000_000_000)
      .nullable()
      .optional(),
    il: z.string().trim().min(2, 'Aracın bulunduğu ili seç').max(40),
    ilce: z.string().trim().max(60).nullable().optional(),
    haberVer: z.boolean().default(true),
    muayene: tarih,
    trafik: tarih,
    kasko: tarih,
  })
  .superRefine((v, ctx) => {
    if (!v.marka && !v.markaAd) ctx.addIssue({ code: 'custom', path: ['marka'], message: 'Marka seç' });
  });
export type GarageVehicleInput = z.input<typeof garageVehicleSchema>;
export type GarageVehicleData = z.output<typeof garageVehicleSchema>;

/** Garaj kartındaki hızlı ayarlar (anahtar ve tarihler) */
export const garageSettingsSchema = z
  .object({
    haberVer: z.boolean().optional(),
    muayene: tarih,
    trafik: tarih,
    kasko: tarih,
  })
  .strict();

/** e-Devlet doğrulaması: plaka ve ruhsat sahibinin T.C. kimlik numarası */
export const garageVerifySchema = z.object({
  plaka: z
    .string()
    .trim()
    .max(12)
    .refine((p) => normalizePlate(p) !== null, 'Plaka geçerli değil (ör. 34 ABC 123)'),
  tckn: z
    .string()
    .trim()
    .refine((t) => tcknGecerli(t), 'T.C. kimlik numarası geçerli değil'),
});

/** Garajdan talebe iletme (Karar 61) */
export const garageForwardSchema = z.object({
  talepNo: z.coerce.number().int().positive(),
  metin: z.string().trim().min(2, 'Kısa bir mesaj yaz').max(1000),
  fiyatGoster: z.boolean().default(false),
});

export const garageRemoveSchema = z.object({
  neden: z.enum(['sattim', 'baska', 'vazgectim']),
});

/** Takaslı talep (Karar 62): garajdan doğrulanmış araç ve üstüne nakit; `aracId` boşsa takas kalkar */
export const demandTradeSchema = z.object({
  aracId: z.uuid().nullable(),
  nakit: z.coerce.number().int().min(0).max(10_000_000_000).nullable().optional(),
  /** Aracın beklenen fiyatı garajda yoksa burada yazılır (iç bütçe = beklenen fiyat + nakit; yalnızca sahibine görünür) */
  fiyat: z.coerce
    .number()
    .int()
    .min(1000, 'Fiyat en az 1.000 TL olmalı')
    .max(10_000_000_000)
    .nullable()
    .optional(),
});

/** Hatırlatma türleri (Karar 64) */
export const GARAGE_REMINDER_KINDS = {
  muayene: 'Muayene',
  trafik: 'Trafik sigortası',
  kasko: 'Kasko',
  yer: 'Ek garaj yeri',
} as const;
export type GarageReminderKind = keyof typeof GARAGE_REMINDER_KINDS;

/** Türkiye takvimiyle iki tarih arasındaki gün (bitiş günü dahil sayılmaz): bugün 1 Ocak, bitiş 31 Ocak → 30 */
export function gunFarki(bitis: Date, simdi = new Date()): number {
  const tr = (d: Date) => {
    const x = new Date(d.getTime() + 3 * 3600_000);
    return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
  };
  const b = Date.UTC(bitis.getUTCFullYear(), bitis.getUTCMonth(), bitis.getUTCDate());
  return Math.round((b - tr(simdi)) / 86_400_000);
}

/**
 * Bugün hangi hatırlatma eşiği gönderilmeli: 30 gün kala (8–30 gün aralığında ilk fırsat) ve 7 gün kala (0–7). Önceden
 * gönderildiyse çağıran tekrar göndermez (eşik başına bir kez).
 */
export function hatirlatmaEsigi(kalan: number): (typeof GARAGE_REMINDER_DAYS)[number] | null {
  if (kalan < 0) return null;
  if (kalan <= 7) return 7;
  if (kalan <= 30) return 30;
  return null;
}

/** Kartta tarih: "14 Mart 2027 · 97 gün" */
export function tarihKalan(d: Date, simdi = new Date()): string {
  const yazi = new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
  const k = gunFarki(d, simdi);
  return k < 0 ? `${yazi} · geçti` : k === 0 ? `${yazi} · bugün` : `${yazi} · ${k} gün`;
}
