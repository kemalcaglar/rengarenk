import { z } from 'zod';

/**
 * Konsol › Pazar › Talepler ve portföy (YonetimPazar.dc.html › talep; Karar 53). Seçilen kayıtlara toplu işlem.
 *
 * - "Gizle" moderasyon kararıdır: itiraz yolu açık, kullanıcının moderasyon geçmişine yazılır.
 * - "Yayından kaldır" yönetim işlemidir (sahip kararı, 7 Aralık 2026): ceza değildir, itiraz yolu yoktur, geçmişe
 *   yazılmaz; bildirim isteğe bağlıdır. Sahibi kaldırılan ilanı kendisi yeniden yayına alamaz.
 * - "Yeniden yayına al" hem yönetimin kaldırdığı hem moderasyonla gizlenen ilanı geri getirir.
 */

/** Listedeki sekmeler: talepler, galeri (portföy) araçları ve garaj araçları */
export const LISTING_TABS = { talep: 'Talepler', arac: 'Portföy araçları', garaj: 'Garaj araçları' } as const;
export type ListingTab = keyof typeof LISTING_TABS;

export const DEMAND_ACTIONS = {
  kaldir: 'Yayından kaldır',
  yayinla: 'Yeniden yayına al',
  duzeltme: 'Düzeltme iste',
  gizle: 'Gizle (moderasyon)',
  kategori: 'Kategori değiştir',
} as const;
export type DemandAction = keyof typeof DEMAND_ACTIONS;

export const VEHICLE_ACTIONS = {
  kaldir: 'Yayından kaldır',
  yayinla: 'Yeniden yayına al',
  gizle: 'Gizle (moderasyon)',
  belge: 'Belge iste',
  bildir: 'Galeriye bildir',
} as const;
export type VehicleAction = keyof typeof VEHICLE_ACTIONS;

/** Garaj aracı yalnızca sahibine, iletildiği alıcıya ve takas talebinde görünür; kaldırılınca beklemeye düşer */
export const GARAGE_ACTIONS = {
  kaldir: 'Yayından kaldır',
  yayinla: 'Yeniden yayına al',
} as const;
export type GarageAction = keyof typeof GARAGE_ACTIONS;

/** İşlemin konsol yetkisi: moderasyon işlemleri şikâyet yetkisiyle, yönetim işlemleri ilan yönetimi yetkisiyle */
export const LISTING_ACTION_PERMISSION: Record<string, 'sikayet.coz' | 'ilan.yonet'> = {
  kaldir: 'ilan.yonet',
  yayinla: 'ilan.yonet',
  duzeltme: 'sikayet.coz',
  gizle: 'sikayet.coz',
  kategori: 'sikayet.coz',
  belge: 'sikayet.coz',
  bildir: 'sikayet.coz',
};

/** Gerekçe şablonları (kayıt sahibine giden metin; konsolda düzenlenebilir) */
export const ACTION_REASONS: Record<
  `talep.${DemandAction}` | `arac.${VehicleAction}` | `garaj.${GarageAction}`,
  string[]
> = {
  'talep.kaldir': [
    'Talep, Rengarenksite kullanım koşullarına uymadığı için yayından kaldırıldı.',
    'Aynı araç için açılmış başka bir talebiniz yayında; bu talep kaldırıldı.',
    'Talep bilgileri eksik ya da tutarsız olduğu için yayından kaldırıldı.',
  ],
  'talep.yayinla': ['İnceleme tamamlandı; talebiniz yeniden yayında.'],
  'arac.kaldir': [
    'Araç, Rengarenksite kullanım koşullarına uymadığı için yayından kaldırıldı.',
    'Araç bilgileri eksik ya da tutarsız olduğu için yayından kaldırıldı.',
    'Aynı araç portföyde birden çok kez yer alıyor; bu kayıt kaldırıldı.',
  ],
  'arac.yayinla': ['İnceleme tamamlandı; aracınız yeniden yayında.'],
  'garaj.kaldir': [
    'Araç, Rengarenksite kullanım koşullarına uymadığı için beklemeye alındı.',
    'Araç bilgileri eksik ya da tutarsız olduğu için beklemeye alındı.',
  ],
  'garaj.yayinla': ['İnceleme tamamlandı; aracınız yeniden etkin.'],
  'talep.duzeltme': [
    'Başlık aradığınız aracı anlatmıyor; marka ve modeli yazarsanız satıcılar talebinizi daha kolay bulur.',
    'Açıklamada talep dışı bilgi var; açıklamada yalnızca aradığınız aracı anlatmanızı rica ederiz.',
    'Bütçe ve yıl aralığı birbiriyle uyuşmuyor; kontrol eder misiniz?',
  ],
  'talep.gizle': [
    'Talep, satış ilanı gibi yazılmış; Rengarenksite’de yalnızca aranan araç için talep açılır.',
    'Talepte yanıltıcı ya da uygunsuz içerik var.',
    'Aynı talep birden çok kez açılmış.',
  ],
  'talep.kategori': ['Talebiniz bu kategoride daha çok satıcıya ulaşır.'],
  'arac.gizle': [
    'Araç fotoğrafları başka bir ilandan kopyalanmış görünüyor.',
    'Araç bilgileri ile fotoğraflar uyuşmuyor.',
    'Fiyat ya da araç bilgisi yanıltıcı.',
  ],
  'arac.belge': [
    'Araç için güncel ekspertiz raporunu yükler misiniz?',
    'Ruhsat bilgileriyle ilan bilgileri uyuşmuyor; ruhsatın ilgili sayfasını destek ekibimize iletir misiniz?',
  ],
  'arac.bildir': [
    'Araç fotoğraflarında plaka okunuyor; plakayı kapatarak yeniden yükler misiniz?',
    'Araç uzun süredir yayında; hâlâ satışta değilse satıldı olarak işaretler misiniz?',
  ],
};

export const listingActionSchema = z
  .object({
    ids: z.array(z.uuid()).min(1).max(50),
    islem: z.string().min(1).max(20),
    gerekce: z.string().trim().min(10).max(500),
    /** Kategori değiştir: önerilen kategori (slug) */
    kategori: z.string().trim().min(1).max(80).optional(),
    /** Yayından kaldır ve yeniden yayına al: sahibine bildirilsin mi (varsayılan evet) */
    bildir: z.boolean().optional(),
  })
  .strict();
export type ListingActionInput = z.infer<typeof listingActionSchema>;

/** Çalışan başlığı ve açıklamayı düzeltir (sahibine bildirilir); boş bırakılan alan değişmez */
export const listingEditSchema = z
  .object({
    baslik: z.string().trim().max(120).optional(),
    aciklama: z.string().trim().max(4000).optional(),
    gerekce: z.string().trim().min(10).max(500),
  })
  .strict()
  .refine((b) => b.baslik !== undefined || b.aciklama !== undefined, 'Başlık ya da açıklama yaz');
export type ListingEditInput = z.infer<typeof listingEditSchema>;

/** Talebin bitiş tarihi (ücretsiz uzatma ya da kısaltma); süresi dolmuş talep yeniden yayına girer */
export const listingExpirySchema = z
  .object({
    ids: z.array(z.uuid()).min(1).max(50),
    bitis: z.iso.date(),
    gerekce: z.string().trim().min(10).max(500),
  })
  .strict();
export type ListingExpiryInput = z.infer<typeof listingExpirySchema>;

/** Tek fotoğrafı kaldırma (galeri ve garaj aracı) */
export const listingPhotoRemoveSchema = z
  .object({ gerekce: z.string().trim().min(10).max(500), bildir: z.boolean().optional() })
  .strict();

/** Kullanıcı kartından bütün ilanları kaldırma (yalnızca Sahip ve Yönetici) */
export const listingBulkRemoveSchema = z
  .object({ gerekce: z.string().trim().min(10).max(500), bildir: z.boolean().optional() })
  .strict();

/** Konsolda ilan ayrıntısı (taslak dahil, salt okunur; düzenleme ve fotoğraf kaldırma buradan) */
export interface ListingDetail {
  tur: ListingTab;
  id: string;
  no: number | null;
  baslik: string;
  aciklama: string;
  durum: string;
  ton: ListingRow['ton'];
  sahibi: string;
  /** Etiket ve değer (kategori, model, bütçe ya da fiyat, yıl, konum…) */
  bilgiler: [string, string][];
  fotolar: { id: string; url: string }[];
  /** Talep: yayın bitişi (ISO) */
  bitis: string | null;
  /** Yönetimin kaldırma gerekçesi */
  kaldirmaNotu: string | null;
  /** Bu kayıtta yapılabilecek işlemler */
  islemler: string[];
  duzenlenebilir: boolean;
  url: string | null;
}

/** Liste satırı (iki sekme aynı biçim; tasarımdaki sütunlar) */
export interface ListingRow {
  id: string;
  ad: string;
  alt: string;
  /** Talep: kategori · araç: doğrulama */
  b: string;
  /** Talep: ilk mesaj · araç: fiyat */
  c: string;
  durum: string;
  ton: 'yesil' | 'sari' | 'kirmizi' | 'mavi' | 'gri';
  /** Sitedeki sayfa (talep ya da araç); garaj ve taslakta yok */
  url: string | null;
}
