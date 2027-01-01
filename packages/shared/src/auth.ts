import { z } from 'zod';
import { normalizeTrMobile } from './phone.js';

export const phoneSchema = z.string().transform((v, ctx) => {
  const n = normalizeTrMobile(v);
  if (!n) {
    ctx.addIssue({ code: 'custom', message: 'Geçerli bir cep telefonu numarası girin' });
    return z.NEVER;
  }
  return n;
});

/**
 * Uygulama kurulum kimliği (cihaz kara listesi, Karar 43): mobil uygulama ilk açılışta üretir, güvenli depoda tutar ve
 * girişte gönderir. Sunucu yalnızca anahtarlı özetini saklar.
 */
export const installIdSchema = z.string().regex(/^[A-Za-z0-9-]{16,64}$/);

/**
 * Üyelik onayları (Karar 59 rıza kayıtları, Karar 49 ticari ileti, Karar 35 reklam ölçümü). Kullanım koşulları ve
 * KVKK aydınlatma metni zorunludur; diğer ikisi isteğe bağlı ve varsayılan kapalıdır.
 */
/**
 * Ticari ileti onayının kanalları: yasal metin taslağı bölüm 4'teki gibi her kanal için ayrı, işaretsiz kutu (İYS onayı
 * kanal başınadır). `bildirim` uygulama içi bildirim ve push'tur (İYS kapsamında değil). İşaretlenen kanalın kampanya
 * tercihi açılır. Kampanya SMS ya da WhatsApp'tan gitmez (sahip kararı 22 Kasım 2026); eski istemcinin `sms` alanı yok
 * sayılır.
 */
export const ticariKanallarSchema = z.object({
  eposta: z.boolean().default(false),
  bildirim: z.boolean().default(false),
});
export type TicariKanallar = z.output<typeof ticariKanallarSchema>;

/** Üyelikteki ticari ileti onayı metni (yasal metin taslağı bölüm 4) */
export const TICARI_ILETI_KUTU = {
  metin:
    "Rengarenksite'nin kampanya, indirim ve yeniliklerinden haberdar olmak için şu yollarla ticari elektronik ileti almayı kabul ediyorum (isteğe bağlı):",
  kanallar: [
    { anahtar: 'eposta', ad: 'E-posta' },
    { anahtar: 'bildirim', ad: 'Bildirim' },
  ] as const,
};

export const signupConsentsSchema = z.object({
  kullanimKosullari: z.literal(true, 'Kullanım koşullarını kabul etmeniz gerekiyor'),
  kvkkAydinlatma: z.literal(true, 'KVKK aydınlatma metnini okuduğunuzu işaretlemeniz gerekiyor'),
  /** Eski istemciler; `ticariKanallar` varsa onay ondan hesaplanır */
  ticariIleti: z.boolean().default(false),
  ticariKanallar: ticariKanallarSchema.optional(),
  reklamOlcum: z.boolean().default(false),
});
export type SignupConsents = z.input<typeof signupConsentsSchema>;

/** Üyelikte ticari ileti onayı verildi mi (en az bir kanal ya da eski tek kutu) */
export function ticariOnayVar(c: Pick<SignupConsents, 'ticariIleti' | 'ticariKanallar'>) {
  const k = c.ticariKanallar;
  return k ? !!(k.eposta || k.bildirim) : !!c.ticariIleti;
}

/** Giriş bağlantısının kodu (32 bayt, base64url) */
export const loginLinkSchema = z.object({ kod: z.string().regex(/^[A-Za-z0-9_-]{40,64}$/) }).strict();

export const refreshSchema = z.object({ refreshToken: z.string().min(32) });

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  /** Erişim jetonunun saniye cinsinden ömrü */
  expiresIn: number;
}

/** Çerez tercihi (çerez paneli; zorunlu çerezler her zaman açık) */
export const cookieConsentSchema = z.object({ analiz: z.boolean(), reklam: z.boolean() }).strict();

/**
 * Kişi adının yazımı (Karar 29; sahip kuralı 31 Aralık 2026: ad ve soyadın baş harfi büyük): her sözcüğün ilk harfi
 * Türkçe büyük harf ("kemal çağlar" → "Kemal Çağlar", "ismail" → "İsmail"); tamamı büyük yazılmış sözcük küçültülür
 * ("AHMET" → "Ahmet"), diğer harflere dokunulmaz ("McLaren" kalır). Kayıtta ve gösterimde kullan.
 */
export function adBuyut(ad: string): string {
  return ad
    .trim()
    .replace(/\s+/g, ' ')
    .split(/([ -])/)
    .map((w) => {
      if (w.length === 0 || w === ' ' || w === '-') return w;
      const govde =
        w.length > 1 && w === w.toLocaleUpperCase('tr-TR')
          ? w.slice(1).toLocaleLowerCase('tr-TR')
          : w.slice(1);
      return w.charAt(0).toLocaleUpperCase('tr-TR') + govde;
    })
    .join('');
}

/** Ad ve soyad (Karar 29: talepte tam ad ya da "Ayşe Y.") */
export const personNameSchema = z.string().trim().min(2, 'En az 2 harf').max(40, 'En çok 40 harf');

// ── Üyelik ve giriş (Karar 18, 12 Kasım 2026) ──────────────────────────────────────────────

export const platformSchema = z.enum(['IOS', 'ANDROID', 'WEB']).default('WEB');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Geçerli bir e-posta adresi girin').max(254, 'E-posta adresi çok uzun'));

/** Şifre: en az 8 karakter, içinde harf ve rakam */
export const passwordSchema = z
  .string()
  .min(8, 'Şifre en az 8 karakter olmalı')
  .max(128, 'Şifre en çok 128 karakter olabilir')
  .refine((s) => /\p{L}/u.test(s) && /\d/.test(s), 'Şifrede en az bir harf ve bir rakam bulunmalı');

/**
 * Üye ol, 1. adım: bilgiler ve telefon. Formla üye olan şifre verir; Google ya da Apple'dan gelen, girişte aldığı
 * `kayitJetonu`nu verir (ikisinden biri). Telefona kod gider; hesap kod doğrulanınca açılır.
 */
export const registerStartSchema = z
  .object({
    ad: personNameSchema,
    soyad: personNameSchema,
    eposta: emailSchema,
    telefon: phoneSchema,
    sifre: passwordSchema.optional(),
    kayitJetonu: z.string().min(20).max(4096).optional(),
    consents: signupConsentsSchema,
    platform: platformSchema,
    kurulum: installIdSchema.optional(),
  })
  .strict()
  .refine((b) => !!b.sifre !== !!b.kayitJetonu, {
    message: 'Bir şifre belirleyin ya da Google veya Apple ile devam edin',
    path: ['sifre'],
  });
export type RegisterStart = z.input<typeof registerStartSchema>;

/** Telefon kodu (6 hane) */
export const phoneCodeSchema = z.string().regex(/^\d{6}$/, '6 haneli kodu girin');

/** Üye ol, 2. adım: telefona gelen kod */
export const registerVerifySchema = z
  .object({ challengeId: z.uuid(), code: phoneCodeSchema, kurulum: installIdSchema.optional() })
  .strict();

/** Kodu yeniden gönder (aynı üyelik isteği) */
export const registerResendSchema = z.object({ challengeId: z.uuid() }).strict();

/** E-posta ve şifreyle giriş */
export const loginSchema = z
  .object({
    eposta: emailSchema,
    sifre: z.string().min(1, 'Şifrenizi girin').max(128),
    platform: platformSchema,
    kurulum: installIdSchema.optional(),
  })
  .strict();

/** Google ile giriş: yönlendirme adresi istenir */
export const googleStartSchema = z.object({ platform: platformSchema }).strict();

/** Google dönüşü (web ya da mobil, aynı yönlendirme sayfasından) */
export const googleCallbackSchema = z
  .object({
    state: z.string().min(20).max(200),
    code: z.string().min(1).max(4096),
    kurulum: installIdSchema.optional(),
  })
  .strict();

/** iPhone'da Apple ile giriş: Apple'ın kimlik jetonu; ad ve soyad Apple yalnızca ilk seferde verir */
export const appleLoginSchema = z
  .object({
    kimlikJetonu: z.string().min(20).max(8192),
    /** Tek kullanımlık yetki kodu: hesap kapanınca Apple bağlantısını kesebilmek için */
    yetkiKodu: z.string().min(10).max(2048).optional(),
    ad: z.string().trim().max(40).optional(),
    soyad: z.string().trim().max(40).optional(),
    platform: platformSchema,
    kurulum: installIdSchema.optional(),
  })
  .strict();

/**
 * Google ya da Apple ile girişin sonucu: hesap varsa oturum; yoksa üyelik formu Google'dan ya da Apple'dan gelen
 * bilgilerle doldurulur ve telefon istenir (`kayitJetonu` 30 dakika geçerli).
 */
export type SocialLoginResult =
  | ({ tip: 'giris' } & TokenPair)
  | {
      tip: 'kayit';
      kayitJetonu: string;
      saglayici: 'google' | 'apple';
      ad: string | null;
      soyad: string | null;
      eposta: string;
    };

/** Üyelik isteğinin yanıtı: kodun gittiği kanal (önce WhatsApp) */
export interface RegisterStarted {
  challengeId: string;
  expiresIn: number;
  /** ekran: kapalı testte kod gönderilmez, `devCode` ile döner */
  kanal: 'whatsapp' | 'sms' | 'ekran';
  /** Yalnızca yerel geliştirmede ve kapalı testte (kod gönderilmediği için) */
  devCode?: string;
}

export const forgotPasswordSchema = z.object({ eposta: emailSchema }).strict();
export const resetPasswordSchema = z
  .object({ kod: z.string().regex(/^[A-Za-z0-9_-]{40,64}$/), sifre: passwordSchema })
  .strict();
/** Ayarlar › Güvenlik: şifre değiştir ya da (Google veya Apple ile üye olan) şifre belirle */
export const changePasswordSchema = z
  .object({ mevcut: z.string().max(128).optional(), yeni: passwordSchema })
  .strict();
