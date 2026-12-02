import { z } from 'zod';

/**
 * İadeler (Karar 39, 40; Teknik tasarım §7). İadeyi Finans ya da Destek önerir, sistem tutarı önerir, yalnızca Sahip
 * onaylar (onaylarken tutarı düşürebilir, ödenenden fazla olamaz). Onaylanan iadeyi yalnızca ayrı "iade yürütücü"
 * süreci yapar; o siparişten kalan kullanılmamış hak düşer, süren öne çıkarma biter. Mağaza satışlarının iadesi
 * App Store ve Google Play üzerinden yapılır.
 */

/** Cayma süresi: kullanılmayan hak bu süre içinde tam, kısmen kullanılan kalan kısım oranlı iade edilir */
export const REFUND_WINDOW_DAYS = 14;

export const refundRequestSchema = z
  .object({
    siparis: z.uuid(),
    tutarKurus: z.number().int().positive('İade tutarı sıfırdan büyük olmalı'),
    neden: z.string().trim().min(10, 'Gerekçe en az 10 karakter').max(500),
  })
  .strict();
export type RefundRequest = z.infer<typeof refundRequestSchema>;

export const REFUND_STATUS_NAMES = {
  PENDING_EXECUTION: 'Yürütülüyor',
  EXECUTED: 'İade edildi',
  FAILED: 'İade başarısız',
} as const;

// ── İade belgesi (sahip onayı 2 Aralık 2026) ──────────────────────

/** e-Arşiv fatura bu süre içinde iptal edilebilir (gün, faturanın kesildiği andan) */
export const INVOICE_CANCEL_DAYS = 7;

export const REFUND_DOCUMENT_NAMES = {
  iptal: 'e-Arşiv iptali',
  gider_pusulasi: 'Gider pusulası',
  alici_faturasi: 'Alıcının iade faturası',
} as const;
export type RefundDocumentKind = keyof typeof REFUND_DOCUMENT_NAMES;

/**
 * Para iadesinden sonraki belge: kurumsal alıcı iade faturasını kendisi keser. Bireyselde hizmet hiç kullanılmadıysa,
 * iade tamsa ve süre dolmadıysa e-Arşiv iptal edilir; değilse %0 stopajlı gider pusulası düzenlenir.
 */
export function refundDocumentKind(i: {
  kurumsal: boolean;
  tamIade: boolean;
  kullanilmadi: boolean;
  faturaTarihi: Date;
  simdi?: Date;
}): RefundDocumentKind {
  if (i.kurumsal) return 'alici_faturasi';
  const gecen = (i.simdi ?? new Date()).getTime() - i.faturaTarihi.getTime();
  return i.tamIade && i.kullanilmadi && gecen < INVOICE_CANCEL_DAYS * 86_400_000 ? 'iptal' : 'gider_pusulasi';
}

/** Belge no: e-Fatura ve e-Gider Pusulasında 16 hane, kâğıt gider pusulasında daha kısa olabilir */
export const refundDocumentNoSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{1,20}$/, 'Belge no harf ve rakam, en çok 20 karakter');
