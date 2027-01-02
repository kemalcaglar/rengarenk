import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  /** Talep araması (Teknik tasarım §12) */
  OPENSEARCH_URL: z.string().default('http://localhost:9200'),
  /** İndeks adlarının öneki; testler kendi önekini kullanır */
  OPENSEARCH_PREFIX: z
    .string()
    .regex(/^[a-z0-9_]+$/)
    .default('rr'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET en az 32 karakter olmalı'),
  /**
   * Galeri başvurusu kontrolleri (Karar 03, 17): yetki belgesi (Ticaret Bakanlığı), vergi (GİB), MERSİS. none: bağlantı
   * yok, kontroller "yapılamadı" sayılır ve başvuru insana düşer. fake: geliştirme ve test; canlıda yalnızca KAPALI_TEST=1.
   */
  GALLERY_VERIFY_PROVIDER: z.enum(['none', 'fake']).default('none'),
  /**
   * EİDS (Karar 17, 60; m.22): e-Devlet kimlik doğrulaması ve aracın ilan yetkisi (`apps/api/src/eids/`). none:
   * bağlantı yok, doğrulama açılmaz ve EİDS gereken ilan yayına giremez. bakanlik: Ticaret Bakanlığı (firma kodu,
   * Basic Auth kullanıcı adı ve şifre; sunucunun IP'si Bakanlıkta kayıtlı). fake: geliştirme ve test (e-Devlet yerine
   * web'de benzetim sayfası); canlıda yalnızca KAPALI_TEST=1.
   */
  EIDS_PROVIDER: z.enum(['none', 'bakanlik', 'fake']).default('none'),
  /** Bakanlığın verdiği firma kodu (GUID) */
  EIDS_FIRMA_KODU: z.string().optional(),
  EIDS_KULLANICI: z.string().optional(),
  EIDS_SIFRE: z.string().optional(),
  EIDS_API: z.string().url().default('https://ws.gtb.gov.tr:8443'),
  EIDS_OTURUM: z.string().url().default('https://eids.ticaret.gov.tr/oturum'),
  /**
   * Web ödemesi (Karar 12.7): none ödeme kapalı (iyzico sözleşmesi gelene kadar canlı), iyzico gerçek ödeme formu
   * (8 Aralık 2026 sahip kararı: PayTR başvuruyu kabul etmedi), paytr eski bağdaştırıcı, fake geliştirme ve test için kendi
   * sahte ödeme sayfası (canlıda yalnızca KAPALI_TEST=1).
   */
  PAYMENT_PROVIDER: z.enum(['none', 'fake', 'paytr', 'iyzico']).default('none'),
  /** iyzico üye işyeri API anahtarı ve gizli anahtarı (merchant panelinde Ayarlar › Firma ayarları) */
  IYZICO_API_KEY: z.string().optional(),
  IYZICO_SECRET_KEY: z.string().optional(),
  /** iyzico ortamı: sandbox (sandbox-api.iyzipay.com, sahte kartlar) ya da canli (api.iyzipay.com) */
  IYZICO_ORTAM: z.enum(['sandbox', 'canli']).default('sandbox'),
  PAYTR_MERCHANT_ID: z.string().optional(),
  PAYTR_MERCHANT_KEY: z.string().optional(),
  PAYTR_MERCHANT_SALT: z.string().optional(),
  /** PayTR canlı mağazada test işlemi (1) */
  PAYTR_TEST_MODE: z.enum(['0', '1']).default('0'),
  /**
   * Reklam ölçümü (Karar 35): Meta Conversions API ve Google çevrimdışı dönüşüm. none gönderim yok (hesaplar açılana
   * kadar; olaylar kuyrukta bekler, süresi dolanlar düşer), fake geliştirme ve test (canlıda kullanılamaz), capi gerçek
   * Meta Conversions API (+ META_AD_ACCOUNT verilirse harcama çekme). Google'ın gerçek bağdaştırıcısı Google Ads hesabı
   * açılınca Data Manager API'nin güncel belgesine göre yazılacak.
   */
  META_PROVIDER: z.enum(['none', 'fake', 'capi']).default('none'),
  META_PIXEL_ID: z
    .string()
    .regex(/^\d{5,20}$/)
    .optional(),
  META_CAPI_TOKEN: z.string().optional(),
  /** Reklam hesabı (act_ olmadan); harcama çekmek için */
  META_AD_ACCOUNT: z
    .string()
    .regex(/^\d{5,20}$/)
    .optional(),
  /** Events Manager'daki "Test events" kodu (yalnızca deneme) */
  META_TEST_EVENT_CODE: z.string().optional(),
  GOOGLE_ADS_PROVIDER: z.enum(['none', 'fake']).default('none'),
  /**
   * Fatura entegratörü (Karar 12.7): none (fatura kuyrukta bekler), nilvera (e-Arşiv ve e-Fatura), fake (geliştirme ve
   * test; canlıda kullanılamaz)
   */
  EARSIV_PROVIDER: z.enum(['none', 'fake', 'nilvera']).default('none'),
  /** Nilvera: test ortamında kesilen fatura geçersizdir; canli gerçek fatura keser (aşağıdaki denetimlerle) */
  NILVERA_ORTAM: z.enum(['test', 'canli']).default('test'),
  NILVERA_API_KEY: z.string().min(20).optional(),
  /** Nilvera portalında açılmış 3 haneli seriler */
  NILVERA_EARSIV_SERI: z
    .string()
    .regex(/^[A-Z0-9]{3}$/)
    .optional(),
  NILVERA_EFATURA_SERI: z
    .string()
    .regex(/^[A-Z0-9]{3}$/)
    .optional(),
  /**
   * Mağaza ödemeleri (Karar 38): none kapalı (Apple ve Google hesapları açılana kadar canlı), revenuecat gerçek
   * (RevenueCat bildirimi), fake geliştirme ve test için sahte mağaza (canlıda kullanılamaz).
   */
  STORE_PROVIDER: z.enum(['none', 'fake', 'revenuecat']).default('none'),
  /**
   * İade yürütücü (Teknik tasarım §7, kilit 2): yalnızca ayrı `refund-executor` sürecinde okunur. none iade kapalı,
   * paytr gerçek (PayTR iade API), fake geliştirme ve test (canlıda kullanılamaz). PayTR mağaza bilgileri bu süreç için
   * ayrı adla (`IADE_PAYTR_*`) ve ayrı ortam dosyasıyla verilir; API ve işçi bu değişkenleri okumaz.
   */
  REFUND_PROVIDER: z.enum(['none', 'fake', 'paytr', 'iyzico']).default('none'),
  IADE_YURUTUCU: z.enum(['0', '1']).default('0'),
  IADE_PAYTR_MERCHANT_ID: z.string().optional(),
  IADE_PAYTR_MERCHANT_KEY: z.string().optional(),
  IADE_PAYTR_MERCHANT_SALT: z.string().optional(),
  /** iyzico iadesi (yalnızca iade yürütücü süreci okur); ortam IYZICO_ORTAM ile aynı kurala uyar */
  IADE_IYZICO_API_KEY: z.string().optional(),
  IADE_IYZICO_SECRET_KEY: z.string().optional(),
  /** RevenueCat panelinde bildirim (webhook) için tanımlanan Authorization değeri */
  REVENUECAT_WEBHOOK_AUTH: z.string().min(24).optional(),
  /**
   * Bildirim kanalları (Karar 48, 50). E-posta: smtp (canlıda Amazon SES; yerelde Mailpit :1025), memory (test), none.
   * İşlemsel ve ticari e-posta ayrı gönderen alt alan adından ve ayrı SES yapılandırma kümesinden çıkar.
   */
  EMAIL_PROVIDER: z.enum(['none', 'smtp', 'memory']).default('none'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_SECURE: z.enum(['0', '1']).default('0'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EPOSTA_GONDEREN: z.string().default('Rengarenksite <bildirim@bildirim.rengarenksite.com>'),
  EPOSTA_GONDEREN_TICARI: z.string().default('Rengarenksite <bulten@bulten.rengarenksite.com>'),
  /** SES yapılandırma kümeleri (Karar 50): boşsa başlık eklenmez (yerelde Mailpit) */
  SES_YAPILANDIRMA_ISLEMSEL: z.string().optional(),
  SES_YAPILANDIRMA_TICARI: z.string().optional(),
  /** Ticari e-posta IP ısınmasının başladığı gün (YYYY-AA-GG); boşsa ticari e-posta gönderilmez (Karar 50) */
  EPOSTA_ISINMA_BASLANGIC: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  /** E-posta sunucusunun geri bildirim imzası (Postal webhook) */
  EPOSTA_WEBHOOK_SECRET: z.string().min(24).optional(),
  /** İYS (İleti Yönetim Sistemi): none (hesap açılana kadar), fake (geliştirme ve test) */
  IYS_PROVIDER: z.enum(['none', 'fake']).default('none'),
  /** Push: none, fake (geliştirme ve test), fcm (Android FCM HTTP v1, hizmet hesabı JSON'u base64; iPhone APNS_*) */
  PUSH_PROVIDER: z.enum(['none', 'fake', 'fcm']).default('none'),
  FCM_SERVICE_ACCOUNT: z.string().optional(),
  /** iPhone push'u doğrudan Apple'dan: .p8 anahtarı (base64), anahtar ve takım kimliği, uygulamanın Bundle ID'si */
  APNS_KEY: z.string().optional(),
  APNS_KEY_ID: z
    .string()
    .regex(/^[A-Z0-9]{10}$/)
    .optional(),
  APNS_TEAM_ID: z
    .string()
    .regex(/^[A-Z0-9]{10}$/)
    .optional(),
  APNS_TOPIC: z.string().default('com.rengarenksite.app'),
  /**
   * Yapay zekâ sağlayıcısı (T11, Karar 41, 57): none (çağrı yapılmaz, ajan kural metinlerini kullanır), fake (yerel
   * deneme; maliyet tahminle sayılır), bedrock (AWS Bedrock, Amazon Nova 2 Lite; canlı), vertex (Google Vertex AI Gemini).
   * İstekler her zaman maskelenir.
   */
  AI_PROVIDER: z.enum(['none', 'fake', 'bedrock', 'vertex']).default('none'),
  /** Bedrock: yalnızca bedrock:InvokeModel yetkili IAM kullanıcısının anahtarı; bölge Frankfurt (Karar 37) */
  BEDROCK_REGION: z.string().default('eu-central-1'),
  BEDROCK_ACCESS_KEY_ID: z.string().optional(),
  BEDROCK_SECRET_ACCESS_KEY: z.string().optional(),
  /** Vertex hizmet hesabı JSON'u (base64) */
  VERTEX_SERVICE_ACCOUNT: z.string().optional(),
  VERTEX_LOCATION: z.string().default('europe-west4'),
  /** API'nin dışarıdan görünen adresi (sahte ödeme sayfası, bildirim adresi) */
  API_PUBLIC_URL: z.string().default('http://localhost:4000'),
  /**
   * SMS sağlayıcısı. none: SMS kapalı (şirket kurulup gönderici başlığı onaylanana kadar canlıda; doğrulama kodu
   * yalnızca WhatsApp'tan gider, SMS bildirimleri "atlandı" yazılır).
   */
  SMS_PROVIDER: z.enum(['console', 'test', 'iletimerkezi', 'none']).default('console'),
  /** Ana sağlayıcı arızalanınca kullanılacak yedek (Teknik tasarım §9). */
  SMS_FALLBACK_PROVIDER: z.enum(['console', 'test', 'iletimerkezi']).optional(),
  /** BTK onaylı gönderici adı (başlık) */
  SMS_SENDER_ID: z.string().default('RENGARENK'),
  /**
   * Telefon doğrulama kodunun kanalları, sırayla denenir (Karar 18): whatsapp (Meta WhatsApp Cloud API, kimlik doğrulama
   * şablonu) ve sms. Virgülle ayrılır; yerelde ve testte sms (konsol ya da bellek). ekran: kod gönderilmez, yanıtta
   * döner ve kutuya yazılır (yalnızca KAPALI_TEST=1; WhatsApp hazır olana kadar test sunucusunda, sahip isteği).
   */
  VERIFY_CHANNELS: z
    .string()
    .default('sms')
    .transform((v) =>
      v
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.enum(['whatsapp', 'sms', 'ekran'])).min(1, 'VERIFY_CHANNELS boş olamaz')),
  /**
   * Kapalı test ortamı (Karar 37: KVKK bildirimi öncesi, site yalnızca sahibin IP adreslerine açık). `ekran` doğrulama
   * kanalı yalnızca bununla açılır; site herkese açılmadan önce ikisi de kaldırılır.
   */
  KAPALI_TEST: z.enum(['0', '1']).default('0'),
  /**
   * WhatsApp bildirimleri (kritik iletiler, SMS'in yerine; sahip kararı 22 Kasım 2026). meta: Cloud API (jeton ve numara
   * kimliği gerekir); none: kapalı, teslim kaydına "atlandı" (Meta hesabı açılana kadar canlıda); console: yerel;
   * test: bellek.
   */
  WHATSAPP_PROVIDER: z.enum(['meta', 'console', 'test', 'none']).default('console'),
  /** WhatsApp Cloud API: kalıcı erişim jetonu ve gönderen numaranın kimliği (Meta İşletme hesabı) */
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  /** Onaylı kimlik doğrulama şablonunun adı ve dili (kod gövdede ve "Kodu kopyala" düğmesinde) */
  WHATSAPP_TEMPLATE: z.string().default('rengarenk_kod'),
  WHATSAPP_TEMPLATE_LANG: z.string().default('tr'),
  WHATSAPP_API_VERSION: z.string().default('v23.0'),
  ILETIMERKEZI_KEY: z.string().optional(),
  ILETIMERKEZI_HASH: z.string().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Prometheus'un /metrics için kullanacağı jeton; boşsa yalnızca geliştirmede açık */
  METRICS_TOKEN: z.string().optional(),
  /** GlitchTip (Sentry uyumlu) adresi; boşsa hata izleme kapalı */
  SENTRY_DSN: z.string().optional(),
  API_PORT: z.coerce.number().int().default(4000),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  ADMIN_ORIGIN: z.string().default('http://localhost:3001'),
  /**
   * Yönetim girişi (T10). google: Google Workspace (OpenID Connect). fake: geliştirme ve test için
   * Google'ı taklit eden sahte sağlayıcı; canlıda kullanılamaz.
   */
  STAFF_AUTH_PROVIDER: z.enum(['google', 'fake']).default('fake'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /**
   * Üye girişi (Karar 18). google: Google ile giriş (OpenID Connect; yönetim girişinden ayrı istemci). fake: geliştirme
   * ve test için sahte Google (sitede `/gelistirme/google`). none: kapalı. Canlıda fake kullanılamaz.
   */
  USER_AUTH_PROVIDER: z.enum(['google', 'fake', 'none']).default('fake'),
  USER_GOOGLE_CLIENT_ID: z.string().optional(),
  USER_GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** iPhone'da Apple ile giriş: apple (kimlik jetonu Apple'ın anahtarlarıyla doğrulanır), fake (test), none */
  APPLE_AUTH_PROVIDER: z.enum(['apple', 'fake', 'none']).default('fake'),
  /** Kimlik jetonunun hedef kitlesi: uygulamanın paket kimliği (virgülle birden çok) */
  APPLE_CLIENT_IDS: z
    .string()
    .default('com.rengarenksite.app')
    .transform((v) =>
      v
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
    ),
  /** "Sign in with Apple" anahtarı (.p8, base64): hesap kapanınca Apple'daki bağlantı kesilir. Takım APNS_TEAM_ID */
  APPLE_GIRIS_KEY: z.string().optional(),
  APPLE_GIRIS_KEY_ID: z
    .string()
    .regex(/^[A-Z0-9]{10}$/)
    .optional(),
  /** Yönetime girebilecek şirket e-posta alanları, virgülle ayrılır. */
  STAFF_EMAIL_DOMAINS: z
    .string()
    .default('rengarenksite.com')
    .transform((v) =>
      v
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean),
    ),
  /** Doğrulama uygulaması sırlarını şifreleyen anahtar (en az 32 karakter). Canlıda zorunlu. */
  STAFF_SECRET_KEY: z.string().min(32, 'STAFF_SECRET_KEY en az 32 karakter olmalı').optional(),
  /** Mesaj gövdelerinin şifreleme anahtarı (Teknik tasarım §8); geliştirmede JWT_SECRET'ten türetilir */
  MESSAGE_SECRET_KEY: z.string().min(32, 'MESSAGE_SECRET_KEY en az 32 karakter olmalı').optional(),
  /**
   * Google Workspace hesabı şartı (Google'ın `hd` bilgisi). Yalnızca geliştirmede, kişisel Google
   * hesabıyla gerçek giriş denemek için `false` yapılabilir; canlıda kapatılamaz.
   */
  /** Dosya deposu: SeaweedFS (S3 uyumlu). Yerelde kimlik doğrulama kapalı; canlıda anahtarlar zorunlu. */
  S3_ENDPOINT: z.string().default('http://localhost:8333'),
  S3_ACCESS_KEY: z.string().default('rengarenk'),
  S3_SECRET_KEY: z.string().default('rengarenk-dev-secret'),
  S3_BUCKET: z.string().default('rengarenk'),
  S3_REGION: z.string().default('us-east-1'),
  /**
   * Katalog fotoğrafında plakayı otomatik bulma (Karar 34; sahip kararı, 14 Aralık 2026): `rekognition` (AWS
   * Rekognition DetectText, Frankfurt; yalnızca rekognition:DetectText yetkili ayrı IAM kullanıcısı) ya da `none`
   * (plaka konsolda elle işaretlenir).
   */
  PLAKA_PROVIDER: z.enum(['none', 'rekognition']).default('none'),
  PLAKA_REGION: z.string().default('eu-central-1'),
  PLAKA_ACCESS_KEY_ID: z.string().optional(),
  PLAKA_SECRET_ACCESS_KEY: z.string().optional(),
  /**
   * Katalog fotoğrafında arka planı kaldırma (Karar 34; sahip isteği, 2 Ocak 2027): `yerel` (BiRefNet lite, MIT
   * lisanslı açık model; sunucunun kendisinde, işçide çalışır, fotoğraf dışarı gitmez) ya da `none` (fotoğraf arka
   * planıyla, plaka kapatılıp logo basılarak gösterilir). AB bölgelerinde Bedrock görsel modeli olmadığı için yerel.
   */
  ARKA_PLAN_PROVIDER: z.enum(['none', 'yerel']).default('none'),
  /** Model dosyası (imajda /app/modeller/birefnet-lite.onnx; yerelde indirilen dosyanın yolu) */
  ARKA_PLAN_MODEL: z.string().default('/app/modeller/birefnet-lite.onnx'),
  STAFF_REQUIRE_WORKSPACE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // `.env` içindeki boş satırlar (ör. `STAFF_SECRET_KEY=`) verilmemiş sayılır.
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ''));
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Ortam değişkenleri geçersiz:\n${lines}`);
  }
  const e = parsed.data;
  if (e.EIDS_PROVIDER === 'bakanlik' && (!e.EIDS_FIRMA_KODU || !e.EIDS_KULLANICI || !e.EIDS_SIFRE))
    throw new Error('Bakanlık EİDS için EIDS_FIRMA_KODU, EIDS_KULLANICI ve EIDS_SIFRE gerekli');
  if (e.EARSIV_PROVIDER === 'nilvera') {
    if (!e.NILVERA_API_KEY || !e.NILVERA_EARSIV_SERI || !e.NILVERA_EFATURA_SERI)
      throw new Error('Nilvera için NILVERA_API_KEY, NILVERA_EARSIV_SERI ve NILVERA_EFATURA_SERI gerekli');
    // Gerçek fatura yalnızca gerçek tahsilata kesilir
    if (
      e.NILVERA_ORTAM === 'canli' &&
      (e.NODE_ENV !== 'production' ||
        !(
          (e.PAYMENT_PROVIDER === 'paytr' && e.PAYTR_TEST_MODE === '0') ||
          (e.PAYMENT_PROVIDER === 'iyzico' && e.IYZICO_ORTAM === 'canli')
        ))
    )
      throw new Error(
        'Nilvera canlı ortamı yalnızca canlıda ve gerçek ödemeyle (iyzico canlı) kullanılabilir',
      );
    // Ortak test ortamına gerçek müşteri bilgisi gitmez
    if (e.NILVERA_ORTAM === 'test' && e.NODE_ENV === 'production' && e.KAPALI_TEST !== '1')
      throw new Error('Nilvera test ortamı canlıda yalnızca kapalı testte kullanılabilir');
  }
  if (e.NODE_ENV === 'production') {
    if (e.SMS_PROVIDER === 'console' || e.SMS_PROVIDER === 'test')
      throw new Error('Canlıda gerçek bir SMS sağlayıcısı gerekli');
    if (e.WHATSAPP_PROVIDER === 'console' || e.WHATSAPP_PROVIDER === 'test')
      throw new Error("Canlıda WHATSAPP_PROVIDER 'meta' ya da 'none' olmalı");
    if (!e.METRICS_TOKEN) throw new Error('Canlıda METRICS_TOKEN gerekli');
    // Kapalı test sunucusunda (KAPALI_TEST=1, site yalnızca sahibin IP adreslerine açık) galeri akışı baştan sona
    // denenebilsin diye bu üç sahte sağlayıcıya izin var (sahip kararı 23 Kasım 2026). Para hareketi yoktur; iade,
    // e-Arşiv ve mağaza sahteleri yine yasak. Herkese açılırken KAPALI_TEST kalkınca bu izin de kendiliğinden kapanır.
    const kapaliTest = e.KAPALI_TEST === '1';
    if (e.GALLERY_VERIFY_PROVIDER === 'fake' && !kapaliTest)
      throw new Error('Canlıda sahte galeri doğrulaması kullanılamaz');
    if (e.EIDS_PROVIDER === 'fake' && !kapaliTest) throw new Error('Canlıda sahte EİDS kullanılamaz');
    if (e.PAYMENT_PROVIDER === 'fake' && !kapaliTest) throw new Error('Canlıda sahte ödeme kullanılamaz');
    if (e.EARSIV_PROVIDER === 'fake') throw new Error('Canlıda sahte e-Arşiv kullanılamaz');
    if (e.META_PROVIDER === 'fake') throw new Error('Canlıda sahte Meta ölçümü kullanılamaz');
    if (e.GOOGLE_ADS_PROVIDER === 'fake') throw new Error('Canlıda sahte Google ölçümü kullanılamaz');
    if (e.STORE_PROVIDER === 'fake') throw new Error('Canlıda sahte mağaza kullanılamaz');
    if (e.REFUND_PROVIDER === 'fake') throw new Error('Canlıda sahte iade kullanılamaz');
    if (e.PUSH_PROVIDER === 'fake') throw new Error('Canlıda sahte push kullanılamaz');
    if (e.AI_PROVIDER === 'fake') throw new Error('Canlıda sahte yapay zekâ kullanılamaz');
    if (e.EMAIL_PROVIDER === 'memory') throw new Error('Canlıda bellek içi e-posta kullanılamaz');
    if (e.STAFF_AUTH_PROVIDER !== 'google') throw new Error('Canlıda yönetim girişi Google Workspace olmalı');
    if (e.USER_AUTH_PROVIDER === 'fake') throw new Error('Canlıda sahte Google girişi kullanılamaz');
    if (e.APPLE_AUTH_PROVIDER === 'fake') throw new Error('Canlıda sahte Apple girişi kullanılamaz');
    if (!e.STAFF_SECRET_KEY) throw new Error('Canlıda STAFF_SECRET_KEY gerekli');
    if (!e.MESSAGE_SECRET_KEY) throw new Error('Canlıda MESSAGE_SECRET_KEY gerekli');
    if (!e.STAFF_REQUIRE_WORKSPACE) throw new Error('Canlıda Google Workspace şartı kapatılamaz');
    if (e.S3_SECRET_KEY === 'rengarenk-dev-secret' || e.S3_SECRET_KEY === 'CHANGE_ME') {
      throw new Error('Canlıda S3_SECRET_KEY geliştirme değeri olamaz');
    }
  }
  if (e.STAFF_AUTH_PROVIDER === 'google' && !(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET)) {
    throw new Error('Google Workspace girişi için GOOGLE_CLIENT_ID ve GOOGLE_CLIENT_SECRET gerekli');
  }
  if (
    e.PAYMENT_PROVIDER === 'paytr' &&
    !(e.PAYTR_MERCHANT_ID && e.PAYTR_MERCHANT_KEY && e.PAYTR_MERCHANT_SALT)
  ) {
    throw new Error('PayTR için PAYTR_MERCHANT_ID, PAYTR_MERCHANT_KEY ve PAYTR_MERCHANT_SALT gerekli');
  }
  if (e.PAYMENT_PROVIDER === 'iyzico' && !(e.IYZICO_API_KEY && e.IYZICO_SECRET_KEY))
    throw new Error('iyzico için IYZICO_API_KEY ve IYZICO_SECRET_KEY gerekli');
  // iyzico sandbox'ı yalnızca geliştirmede ve kapalı testte (gerçek para çekilmez, sahte kartlar)
  if (
    e.NODE_ENV === 'production' &&
    e.KAPALI_TEST !== '1' &&
    (e.PAYMENT_PROVIDER === 'iyzico' || e.REFUND_PROVIDER === 'iyzico') &&
    e.IYZICO_ORTAM !== 'canli'
  )
    throw new Error('Canlıda iyzico sandbox ortamı kullanılamaz (IYZICO_ORTAM=canli)');
  if (e.META_PROVIDER === 'capi' && !(e.META_PIXEL_ID && e.META_CAPI_TOKEN))
    throw new Error('Meta Conversions API için META_PIXEL_ID ve META_CAPI_TOKEN gerekli');
  if (e.AI_PROVIDER === 'bedrock' && !(e.BEDROCK_ACCESS_KEY_ID && e.BEDROCK_SECRET_ACCESS_KEY))
    throw new Error('Bedrock için BEDROCK_ACCESS_KEY_ID ve BEDROCK_SECRET_ACCESS_KEY gerekli');
  if (e.PLAKA_PROVIDER === 'rekognition' && !(e.PLAKA_ACCESS_KEY_ID && e.PLAKA_SECRET_ACCESS_KEY))
    throw new Error('Plaka bulma için PLAKA_ACCESS_KEY_ID ve PLAKA_SECRET_ACCESS_KEY gerekli');
  if (e.AI_PROVIDER === 'vertex' && !e.VERTEX_SERVICE_ACCOUNT)
    throw new Error('Vertex AI için VERTEX_SERVICE_ACCOUNT gerekli');
  if (e.PUSH_PROVIDER === 'fcm' && !e.FCM_SERVICE_ACCOUNT)
    throw new Error('FCM için FCM_SERVICE_ACCOUNT gerekli');
  if (e.APPLE_GIRIS_KEY && !(e.APPLE_GIRIS_KEY_ID && e.APNS_TEAM_ID))
    throw new Error('Apple giriş anahtarı için APPLE_GIRIS_KEY_ID ve APNS_TEAM_ID gerekli');
  if (e.APNS_KEY && !(e.APNS_KEY_ID && e.APNS_TEAM_ID))
    throw new Error('APNs için APNS_KEY_ID ve APNS_TEAM_ID gerekli');
  if (e.STORE_PROVIDER === 'revenuecat' && !e.REVENUECAT_WEBHOOK_AUTH) {
    throw new Error('RevenueCat için REVENUECAT_WEBHOOK_AUTH gerekli');
  }
  if (e.USER_AUTH_PROVIDER === 'google' && !(e.USER_GOOGLE_CLIENT_ID && e.USER_GOOGLE_CLIENT_SECRET)) {
    throw new Error('Google ile üye girişi için USER_GOOGLE_CLIENT_ID ve USER_GOOGLE_CLIENT_SECRET gerekli');
  }
  if (e.VERIFY_CHANNELS.includes('ekran') && e.KAPALI_TEST !== '1') {
    throw new Error(
      "Doğrulama kodu ekranda yalnızca kapalı testte gösterilir (VERIFY_CHANNELS'tan 'ekran'ı kaldır)",
    );
  }
  if (e.SMS_PROVIDER === 'none' && e.VERIFY_CHANNELS.includes('sms')) {
    throw new Error("SMS kapalıyken (SMS_PROVIDER=none) VERIFY_CHANNELS'ta sms olamaz");
  }
  if (e.WHATSAPP_PROVIDER === 'meta' && !(e.WHATSAPP_TOKEN && e.WHATSAPP_PHONE_NUMBER_ID)) {
    throw new Error('WhatsApp bildirimi için WHATSAPP_TOKEN ve WHATSAPP_PHONE_NUMBER_ID gerekli');
  }
  if (e.VERIFY_CHANNELS.includes('whatsapp') && !(e.WHATSAPP_TOKEN && e.WHATSAPP_PHONE_NUMBER_ID)) {
    throw new Error('WhatsApp kodu için WHATSAPP_TOKEN ve WHATSAPP_PHONE_NUMBER_ID gerekli');
  }
  if (e.STAFF_EMAIL_DOMAINS.length === 0) throw new Error('STAFF_EMAIL_DOMAINS boş olamaz');
  for (const p of [e.SMS_PROVIDER, e.SMS_FALLBACK_PROVIDER]) {
    if (p === 'iletimerkezi' && !(e.ILETIMERKEZI_KEY && e.ILETIMERKEZI_HASH)) {
      throw new Error('İleti Merkezi için ILETIMERKEZI_KEY ve ILETIMERKEZI_HASH gerekli');
    }
  }
  return parsed.data;
}

export const ENV = Symbol('ENV');
