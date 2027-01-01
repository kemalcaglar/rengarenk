import { z } from 'zod';

/**
 * "Aradığım araç burada yok" bildirimi (sahip isteği, 15 Aralık 2026): talep oluştururken katalog seçicide aracını
 * bulamayan üye marka, model, isteğe bağlı yıl ve kısa bir not yazar; bildirim konsolda Katalog › Eksik araç
 * bildirimleri kuyruğuna düşer.
 */
export const eksikAracSchema = z
  .object({
    /** Kategori kısa adı ("otomobil") */
    kategori: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[a-z0-9-]+$/, 'Bilinmeyen kategori'),
    marka: z.string().trim().min(1, 'Markayı yazın').max(80, 'Marka en çok 80 harf olabilir'),
    model: z.string().trim().min(1, 'Modeli yazın').max(80, 'Model en çok 80 harf olabilir'),
    yil: z
      .number()
      .int()
      .min(1900, 'Yıl 1900 ile 2100 arasında olmalı')
      .max(2100, 'Yıl 1900 ile 2100 arasında olmalı')
      .optional(),
    not: z.string().trim().max(500, 'Not en çok 500 harf olabilir').optional(),
  })
  .strict();
export type EksikAracBildirimi = z.output<typeof eksikAracSchema>;

/** Bildirimin durumu: konsolda "Eklendi" ya da "Reddet" ile kapanır */
export const EKSIK_ARAC_DURUMLARI = ['yeni', 'eklendi', 'reddedildi'] as const;
export type EksikAracDurumu = (typeof EKSIK_ARAC_DURUMLARI)[number];
export const EKSIK_ARAC_DURUM_AD: Record<EksikAracDurumu, string> = {
  yeni: 'Yeni',
  eklendi: 'Eklendi',
  reddedildi: 'Reddedildi',
};

/** Konsolun kararı: durum ve isteğe bağlı not (kullanıcıya gösterilmez) */
export const eksikAracKararSchema = z
  .object({
    durum: z.enum(['eklendi', 'reddedildi']),
    not: z.string().trim().max(500, 'Not en çok 500 harf olabilir').optional(),
  })
  .strict();

/** Kullanıcı başına 24 saatte en çok bildirim (kötüye kullanım sınırı) */
export const EKSIK_ARAC_GUNLUK = 10;
