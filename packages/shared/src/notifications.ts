import { z } from 'zod';

/**
 * Bildirim katmanı (Karar 30, 48, 49, 50; Teknik tasarım §9). Sistemin her parçası "bu kişiye bu olayı bildir" der;
 * kanal seçimi, tercih ve rıza, sıklık sınırı, sessiz saat ve teslim kaydı bu katmanda yapılır. Kanal sırası maliyete
 * göre: uygulama içi ve push, sonra e-posta (bildirim okunmadıysa gecikmeyle), en son WhatsApp (yalnızca kritik iletiler;
 * sahip kararı 22 Kasım 2026: SMS'in yerine WhatsApp, kampanya WhatsApp'tan gitmez).
 */

/** Ayarlar ekranındaki kanallar; "Uygulama" uygulama içi bildirim ve push'u birlikte açar */
export const PREF_CHANNELS = ['uygulama', 'eposta', 'whatsapp'] as const;
export type PrefChannel = (typeof PREF_CHANNELS)[number];
export const PREF_CHANNEL_NAMES: Record<PrefChannel, string> = {
  uygulama: 'Uygulama',
  eposta: 'E-posta',
  whatsapp: 'WhatsApp',
};

export type IletiTuru = 'islemsel' | 'ticari';

export interface NotifyTopic {
  ad: string;
  not: string;
  tur: IletiTuru;
  /** Varsayılan: uygulama, e-posta, WhatsApp (Ayarlar.dc.html) */
  varsayilan: Record<PrefChannel, boolean>;
  /** Kapatılamayan kanallar */
  kilitli: PrefChannel[];
  /** Bu konuda sunulmayan kanallar (Ayarlar'da kutu yok, açılamaz) */
  kapali?: PrefChannel[];
  /** Yalnızca galeri üyelerine gösterilir */
  galeri?: true;
}

/** Ayarlar › Bildirimler satırları (Ayarlar.dc.html); galeri satırı yalnızca galeri üyelerinde */
export const NOTIFY_TOPICS = {
  mesaj: {
    ad: 'Yeni mesaj',
    not: 'Biri talebine veya sohbetine yazdığında',
    tur: 'islemsel',
    varsayilan: { uygulama: true, eposta: true, whatsapp: false },
    kilitli: [],
  },
  arama: {
    ad: 'Kayıtlı aramana uyan yeni talep',
    not: 'Her aramada ayrıca anlık veya günlük seçebilirsin',
    tur: 'islemsel',
    varsayilan: { uygulama: true, eposta: true, whatsapp: false },
    kilitli: [],
  },
  sure: {
    ad: 'Talep süresi hatırlatması',
    not: 'Süre dolmadan 7, 3 ve 1 gün önce',
    tur: 'islemsel',
    varsayilan: { uygulama: true, eposta: true, whatsapp: true },
    kilitli: [],
  },
  odeme: {
    ad: 'Ödeme ve fatura',
    not: 'Kapatılamaz',
    tur: 'islemsel',
    varsayilan: { uygulama: true, eposta: true, whatsapp: false },
    kilitli: ['uygulama', 'eposta'],
  },
  kampanya: {
    ad: 'Kampanya ve duyurular',
    not: 'Ticari ileti onayı gerekir',
    tur: 'ticari',
    varsayilan: { uygulama: false, eposta: false, whatsapp: false },
    kilitli: [],
    // Kampanya WhatsApp'tan gitmez (sahip kararı 22 Kasım 2026: e-posta ve bildirim yeter)
    kapali: ['whatsapp'],
  },
  galeri: {
    ad: 'Galeri: portföyüne uyan talepler ve ekip',
    not: 'Eşleşme, deneme süresi, ekip daveti',
    tur: 'islemsel',
    varsayilan: { uygulama: true, eposta: true, whatsapp: false },
    kilitli: [],
    galeri: true,
  },
  garaj: {
    ad: 'Garajım: aracına uyan alıcılar ve hatırlatmalar',
    not: 'Haftada en fazla 3 alıcı bildirimi; muayene ve sigorta 30 ve 7 gün önce',
    tur: 'islemsel',
    varsayilan: { uygulama: true, eposta: true, whatsapp: false },
    kilitli: [],
    // WhatsApp için Meta'da onaylı şablon gerekir; şimdilik uygulama içi, bildirim ve e-posta (Karar 48)
    kapali: ['whatsapp'],
  },
} as const satisfies Record<string, NotifyTopic>;
export type TopicKey = keyof typeof NOTIFY_TOPICS;
export const TOPIC_KEYS = Object.keys(NOTIFY_TOPICS) as TopicKey[];

/**
 * Şablonun konusu: ayardaki konulardan biri, `guvenlik` (hesap güvenliği; uygulama ve e-posta her zaman, kritik
 * durumda WhatsApp) ya da `genel` (yalnızca uygulama içi; ör. talebin yayında).
 */
export type TemplateTopic = TopicKey | 'guvenlik' | 'genel';

/** Bildirim listesindeki süzgeç ve simge grubu (AnasayfaMobil.dc.html › bildirimler) */
export type NotifyGroup = 'mesaj' | 'talep' | 'guvenlik' | 'kampanya' | 'odeme' | 'galeri' | 'garaj';
export const NOTIFY_GROUP_STYLE: Record<NotifyGroup, { ikon: string; tint: string }> = {
  mesaj: { ikon: '💬', tint: '#FFEEF6' },
  talep: { ikon: '⏳', tint: '#FFF6DF' },
  guvenlik: { ikon: '🛡️', tint: '#E7FAF0' },
  kampanya: { ikon: '🏷️', tint: '#EEF3FF' },
  odeme: { ikon: '🧾', tint: '#E7FAF0' },
  galeri: { ikon: '🚗', tint: '#EEF3FF' },
  garaj: { ikon: '🔑', tint: '#E7FAF0' },
};

/**
 * Bildirim şablonu (Karar 48: tek şablondan uygulama içi, push, e-posta ve WhatsApp iletisi). Metinlerde `{{degisken}}`
 * kullanılır; e-posta gövdesi paragraflar halindedir ve kurumsal e-posta düzenine (MJML) yerleştirilir.
 */
/**
 * WhatsApp iletisi (Meta WhatsApp Cloud API, "utility" şablonu). Metin Meta'da onaylı şablondadır ve konsoldan
 * değiştirilemez; burada şablonun adı, gövdedeki {{1}}, {{2}} … yerlerine sırayla girecek değişkenler ve konsolda
 * gösterilecek önizleme durur. Meta'daki şablon metni `onizleme` ile aynı yazılır.
 */
export interface WhatsAppTemplate {
  sablon: string;
  parametreler: string[];
  onizleme: string;
}

export interface NotifyTemplate {
  ad: string;
  konu: TemplateTopic;
  grup: NotifyGroup;
  /** Uygulama içi ve push */
  baslik: string;
  metin: string;
  /** Uygulama içinde açılacak adres (web yolu; mobil aynı yolu karşılar) */
  url?: string;
  eposta?: { konu: string; paragraflar: string[]; dugme?: { yazi: string; url: string } };
  /** WhatsApp (yalnızca kritik iletiler) */
  whatsapp?: WhatsAppTemplate;
  /** E-posta, bildirim bu kadar dakika okunmadıysa gider (0: hemen) */
  epostaGecikmeDk?: number;
  /** WhatsApp yalnızca bu koşulda: `son_gun` (gun ≤ 1) */
  whatsappKosul?: 'son_gun';
  /** Aynı konuda okunmamış bildirimi güncelle (ör. sohbet başına tek bildirim): `{{conversationId}}` gibi */
  tekil?: string;
  /** Uygulama içi bildirim yazılmaz (ör. e-posta doğrulama) */
  yalnizcaEposta?: true;
  /** Galeri ekibine mi gider (hesabın sahip ve yöneticileri) */
  ekip?: true;
}

export const NOTIFY_TEMPLATES = {
  'talep.suresi_doluyor': {
    ad: 'Talep süresi doluyor (7, 3, 1 gün)',
    konu: 'sure',
    grup: 'talep',
    baslik: 'Talebin {{gun}} gün sonra doluyor',
    metin: '{{talep}} · {{yazan}} satıcı yazdı. Tek dokunuşla uzatabilirsin.',
    url: '/taleplerim',
    eposta: {
      konu: 'Talebin {{gun}} gün sonra doluyor',
      paragraflar: [
        'Merhaba {{ad}},',
        '“{{talep}}” talebinin süresi {{gun}} gün sonra doluyor. Şu ana kadar {{yazan}} satıcı yazdı.',
        'Aradığın aracı henüz bulmadıysan talebini uzatabilirsin; süresi dolan talep satıcılara görünmez.',
      ],
      dugme: { yazi: 'Taleplerime git', url: '/taleplerim' },
    },
    whatsapp: {
      sablon: 'rengarenk_talep_doluyor',
      parametreler: ['talepKisa', 'link'],
      onizleme:
        'Rengarenksite: “{{talepKisa}}” talebinin süresi yarın doluyor. Uzatmak için {{link}} adresini aç.',
    },
    whatsappKosul: 'son_gun',
  },
  'talep.suresi_doldu': {
    ad: 'Talep süresi doldu',
    konu: 'sure',
    grup: 'talep',
    baslik: 'Talebinin süresi doldu',
    metin: '{{talep}} pasife alındı. Uzatarak yeniden yayına alabilirsin.',
    url: '/taleplerim',
    eposta: {
      konu: 'Talebinin süresi doldu',
      paragraflar: [
        'Merhaba {{ad}},',
        '“{{talep}}” talebinin süresi doldu ve pasife alındı. Satıcılar artık göremez.',
        'Hâlâ arıyorsan talebini uzatarak yeniden yayına alabilirsin.',
      ],
      dugme: { yazi: 'Talebini uzat', url: '/taleplerim' },
    },
  },
  'talep.duzeltme_istendi': {
    ad: 'Talepte düzeltme gerekiyor (ajan)',
    konu: 'guvenlik',
    grup: 'talep',
    baslik: 'Talebinde düzeltme gerekiyor',
    metin:
      '{{talep}} metninde {{alanlar}} var. Talebin yayında, bu bilgiler gizlendi; düzenleyip kaldırabilirsin.',
    url: '/taleplerim',
    eposta: {
      konu: 'Talebinde düzeltme gerekiyor',
      paragraflar: [
        'Merhaba {{ad}},',
        '“{{talep}}” talebinin başlığında ya da açıklamasında {{alanlar}} var. Güvenliğin için talep metninde iletişim ve ödeme bilgisi paylaşılmaz; satıcılar sana mesajla ulaşır.',
        'Talebin yayında kalıyor; bu bilgiler başkalarına gizli gösteriliyor. Talebini düzenleyip bu kısmı kaldırabilirsin.',
      ],
      dugme: { yazi: 'Talebini düzenle', url: '/taleplerim' },
    },
  },
  // Konsol › Talepler ve portföy (Karar 53): çalışanın gerekçeli istekleri
  'talep.calisan_duzeltme': {
    ad: 'Talepte düzeltme gerekiyor (destek ekibi)',
    konu: 'guvenlik',
    grup: 'talep',
    baslik: 'Talebinde düzeltme istedik',
    metin: '{{talep}}: {{gerekce}} Talebin yayında; düzenleyince bu not kalkar.',
    url: '/taleplerim',
    eposta: {
      konu: 'Talebinde düzeltme istedik',
      paragraflar: [
        'Merhaba {{ad}},',
        '“{{talep}}” talebini inceledik: {{gerekce}}',
        'Talebin yayında kalıyor; düzenlediğinde bu not kendiliğinden kalkar.',
      ],
      dugme: { yazi: 'Talebini düzenle', url: '/taleplerim' },
    },
  },
  'talep.kategori_onerisi': {
    ad: 'Talep için kategori önerisi',
    konu: 'genel',
    grup: 'talep',
    baslik: 'Talebin için daha uygun bir kategori var',
    metin: '{{talep}} talebin “{{kategori}}” kategorisinde daha çok satıcıya ulaşır. {{gerekce}}',
    url: '/talep-olustur?kategori={{kategoriSlug}}',
  },
  'portfoy.belge_istendi': {
    ad: 'Portföy aracı için belge istendi',
    konu: 'galeri',
    grup: 'galeri',
    ekip: true,
    baslik: 'Aracın için belge istedik',
    metin: '{{arac}}: {{not}}',
    url: '/galeri-paneli?bolum=portfoy',
    eposta: {
      konu: 'Portföy aracın için belge istedik',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} portföyündeki {{arac}} için: {{not}}',
        'Rengarenksite destek ekibi',
      ],
      dugme: { yazi: 'Portföyü aç', url: '/galeri-paneli?bolum=portfoy' },
    },
  },
  // İlan yönetimi (sahip kararı, 7 Aralık 2026): talep, galeri aracı ve garaj aracı için ortak; adres olayda
  'ilan.kaldirildi': {
    ad: 'İlan yayından kaldırıldı (destek ekibi)',
    konu: 'guvenlik',
    grup: 'talep',
    baslik: '{{ilan}} yayından kaldırıldı',
    metin: '{{gerekce}} Sorun olduğunu düşünüyorsan destek ekibine yazabilirsin.',
    url: '{{url}}',
    eposta: {
      konu: 'İlanın yayından kaldırıldı',
      paragraflar: [
        'Merhaba {{ad}},',
        '“{{ilan}}” Rengarenksite ekibi tarafından yayından kaldırıldı: {{gerekce}}',
        'Bir yanlışlık olduğunu düşünüyorsan Yardım › Destek’ten bize yazabilirsin.',
      ],
      dugme: { yazi: 'Destek ekibine yaz', url: '/destek' },
    },
  },
  'ilan.yeniden_yayinda': {
    ad: 'İlan yeniden yayında (destek ekibi)',
    konu: 'guvenlik',
    grup: 'talep',
    baslik: '{{ilan}} yeniden yayında',
    metin: '{{gerekce}}',
    url: '{{url}}',
  },
  'ilan.duzenlendi': {
    ad: 'İlan destek ekibince düzeltildi',
    konu: 'guvenlik',
    grup: 'talep',
    baslik: '{{ilan}}: {{ne}}',
    metin: '{{gerekce}}',
    url: '{{url}}',
    eposta: {
      konu: 'İlanında bir düzeltme yaptık',
      paragraflar: ['Merhaba {{ad}},', '“{{ilan}}” ilanında bir düzeltme yaptık ({{ne}}): {{gerekce}}'],
      dugme: { yazi: 'İlanını gör', url: '{{url}}' },
    },
  },
  'talep.sure_degisti': {
    ad: 'Talep bitiş tarihi değişti (destek ekibi)',
    konu: 'sure',
    grup: 'talep',
    baslik: 'Talebin {{bitis}} tarihine kadar yayında',
    metin: '{{ilan}}: {{gerekce}}',
    url: '/taleplerim',
  },
  'portfoy.calisan_notu': {
    ad: 'Portföy aracı hakkında not',
    konu: 'galeri',
    grup: 'galeri',
    ekip: true,
    baslik: 'Aracın hakkında bir not',
    metin: '{{arac}}: {{not}}',
    url: '/galeri-paneli?bolum=portfoy',
    eposta: {
      konu: 'Portföy aracın hakkında bir not',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} portföyündeki {{arac}} için: {{not}}',
        'Rengarenksite destek ekibi',
      ],
      dugme: { yazi: 'Portföyü aç', url: '/galeri-paneli?bolum=portfoy' },
    },
  },
  'talep.yayinlandi': {
    ad: 'Talep yayında',
    konu: 'genel',
    grup: 'talep',
    baslik: 'Talebin yayında',
    metin: '{{talep}} · uygun aracı olan satıcılara bildirildi.',
    url: '/taleplerim',
  },
  'mesaj.ilk': {
    ad: 'Talebe ilk mesaj',
    konu: 'mesaj',
    grup: 'mesaj',
    baslik: '{{satici}} talebine yazdı',
    metin: '{{talep}} · mesajı okumak için dokun.',
    url: '/mesajlarim?sohbet={{conversationId}}',
    tekil: 'sohbet:{{conversationId}}',
    epostaGecikmeDk: 15,
    eposta: {
      konu: '{{satici}} talebine yazdı',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{satici}}, “{{talep}}” talebine bir mesaj gönderdi.',
        'Güvenliğin için mesajlaşmayı Rengarenksite içinde sürdür; aracı görmeden kapora ya da ödeme gönderme.',
      ],
      dugme: { yazi: 'Mesajı oku', url: '/mesajlarim?sohbet={{conversationId}}' },
    },
  },
  'mesaj.geldi': {
    ad: 'Sohbette yeni mesaj',
    konu: 'mesaj',
    grup: 'mesaj',
    baslik: '{{gonderen}} yazdı',
    metin: '{{konu}} · yeni mesajın var.',
    url: '/mesajlarim?sohbet={{conversationId}}',
    tekil: 'sohbet:{{conversationId}}',
    epostaGecikmeDk: 30,
    eposta: {
      konu: '{{gonderen}} sana yazdı',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{gonderen}} “{{konu}}” sohbetinde sana yazdı. Mesajın 30 dakikadır okunmadı.',
      ],
      dugme: { yazi: 'Mesajı oku', url: '/mesajlarim?sohbet={{conversationId}}' },
    },
  },
  'mesaj.uyari': {
    ad: 'Güvenlik uyarısı (mesaj)',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Güvenlik uyarısı',
    metin: 'Bir mesajda {{neden}} geçiyor. Aracı görmeden ödeme yapma, kapora gönderme.',
    url: '/mesajlarim?sohbet={{conversationId}}',
  },
  'garaj.alici_var': {
    ad: 'Garaj: aracına uyan alıcı (Karar 63)',
    konu: 'garaj',
    grup: 'garaj',
    baslik: 'Aracına uyan bir alıcı var',
    metin: '{{arac}} · “{{talep}}” talebinin bütçesi {{butce}}. Aracını garajından iletebilirsin.',
    url: '/garajim',
    eposta: {
      konu: '{{arac}} için bir alıcı çıktı',
      paragraflar: [
        'Merhaba {{ad}},',
        'Garajındaki {{arac}} aracına uyan yeni bir talep açıldı: “{{talep}}”. Talebin bütçesi {{butce}}.',
        'Satmayı düşünürsen aracını garajından tek dokunuşla iletebilirsin. Bu bildirimleri garajında araç başına kapatabilirsin.',
      ],
      dugme: { yazi: 'Garajıma git', url: '/garajim' },
    },
  },
  'garaj.hatirlatma': {
    ad: 'Garaj: muayene ve sigorta hatırlatması (Karar 64)',
    konu: 'garaj',
    grup: 'garaj',
    baslik: '{{arac}}: {{tur}} {{gun}} gün sonra bitiyor',
    metin: 'Bitiş tarihi {{tarih}}. Yeniledikten sonra garajında yeni tarihi yazabilirsin.',
    url: '/garajim',
    eposta: {
      konu: '{{tur}} {{gun}} gün sonra bitiyor',
      paragraflar: [
        'Merhaba {{ad}},',
        'Garajındaki {{arac}} aracının {{tur}} bitişi {{tarih}}; {{gun}} gün kaldı.',
        'Yeniledikten sonra yeni tarihi garajına yazarsan bir sonrakini de hatırlatırız.',
      ],
      dugme: { yazi: 'Garajıma git', url: '/garajim' },
    },
  },
  'garaj.yer_bitiyor': {
    ad: 'Garaj: ek garaj yeri bitiyor',
    konu: 'garaj',
    grup: 'garaj',
    baslik: 'Ek garaj yerin {{gun}} gün sonra bitiyor',
    metin:
      'Süre dolunca fazla araç silinmez, beklemeye düşer. Devam etmek için yeni bir ek garaj yeri alabilirsin.',
    url: '/garajim',
  },
  'garaj.beklemede': {
    ad: 'Garaj: araç beklemeye düştü',
    konu: 'garaj',
    grup: 'garaj',
    baslik: 'Ek garaj yerinin süresi doldu',
    metin: '{{arac}} beklemeye alındı.{{takas}} Hangi aracın etkin kalacağını garajında seçebilirsin.',
    url: '/garajim',
  },
  'garaj.dogrulandi': {
    ad: 'Garaj: araç e-Devlet ile doğrulandı',
    konu: 'garaj',
    grup: 'garaj',
    baslik: 'Aracın e-Devlet ile doğrulandı',
    metin: '{{arac}} artık uyan taleplere iletilebilir ve takasa konabilir.',
    url: '/garajim',
  },
  'garaj.reddedildi': {
    ad: 'Garaj: araç doğrulanamadı',
    konu: 'garaj',
    grup: 'garaj',
    baslik: 'Aracının e-Devlet doğrulaması düştü',
    metin: '{{arac}}: {{not}}',
    url: '/garajim',
  },
  'eslesme.bulundu': {
    ad: 'Portföye uyan talep (galeri)',
    konu: 'galeri',
    grup: 'galeri',
    baslik: 'Portföyündeki araca uyan talep',
    metin: '{{arac}} · {{talep}} talebine %{{skor}} uyuyor.',
    url: '/galeri-paneli?bolum=eslesme',
    ekip: true,
    eposta: {
      konu: 'Portföyündeki {{arac}} bir talebe uyuyor',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} portföyündeki {{arac}}, “{{talep}}” talebine %{{skor}} uyuyor.',
        'Araç kartıyla ilk mesajı göndererek alıcıya ulaşabilirsin.',
      ],
      dugme: { yazi: 'Eşleşmeleri gör', url: '/galeri-paneli?bolum=eslesme' },
    },
  },
  'galeri.aranan_modeller': {
    ad: 'Galeri: bölgende aranan modeller (aylık rapor)',
    konu: 'galeri',
    grup: 'galeri',
    baslik: '{{bolge}} en çok aranan modeller',
    metin: '{{ilkModel}} başta olmak üzere son 30 günün talepleri ve ajan önerisi.',
    url: '/galeri-paneli?bolum=portfoy',
    ekip: true,
    eposta: {
      konu: '{{ay}} raporu: {{bolge}} en çok aranan modeller',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{bolge}} son 30 günde en çok talep edilen modeller: {{#each modeller}}{{this}}{{#unless @last}} · {{/unless}}{{/each}}.',
        'Ajan önerisi: {{oneri}}',
        'Bu rapor her ay gönderilir; Ayarlar › Bildirimler’deki galeri satırından kapatabilirsin.',
      ],
      dugme: { yazi: 'Portföyüne araç ekle', url: '/galeri-paneli?bolum=portfoy' },
    },
  },
  'takip.ozet': {
    ad: 'Takip ettiğin galeriden yeni araç',
    konu: 'arama',
    grup: 'galeri',
    baslik: '{{galeri}} talebine uyan araç ekledi',
    metin: '{{sayi}} yeni araç · görmek için dokun.',
    url: '/galeri/{{slug}}',
  },
  'arama.yeni_talep': {
    ad: 'Kayıtlı aramaya uyan talep',
    konu: 'arama',
    grup: 'talep',
    baslik: '“{{arama}}” aramana uyan yeni talep',
    metin: '{{talep}} · {{yer}}',
    url: '/talep/{{no}}',
    epostaGecikmeDk: 0,
    eposta: {
      konu: '“{{arama}}” aramana uyan yeni talep',
      paragraflar: [
        'Merhaba {{ad}},',
        'Kayıtlı aramana uyan yeni bir talep yayınlandı: “{{talep}}” ({{yer}}).',
      ],
      dugme: { yazi: 'Talebi gör', url: '/talep/{{no}}' },
    },
  },
  'arama.gunluk_ozet': {
    ad: 'Kayıtlı aramalar günlük özet',
    konu: 'arama',
    grup: 'talep',
    baslik: 'Kayıtlı aramalarına uyan {{sayi}} yeni talep',
    metin: '{{aramalar}}',
    url: '/favoriler',
    eposta: {
      konu: 'Kayıtlı aramalarına uyan {{sayi}} yeni talep',
      paragraflar: [
        'Merhaba {{ad}},',
        'Dün kayıtlı aramalarına uyan {{sayi}} yeni talep yayınlandı: {{aramalar}}.',
      ],
      dugme: { yazi: 'Aramalarıma git', url: '/favoriler' },
    },
  },
  'odeme.alindi': {
    ad: 'Ödeme alındı',
    konu: 'odeme',
    grup: 'odeme',
    baslik: 'Ödemen alındı',
    metin: '{{kalem}} · {{tutar}}. Faturan hazırlanınca indirebilirsin.',
    url: '/haklarim',
    eposta: {
      konu: 'Ödemen alındı · {{tutar}}',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{siparis}} numaralı siparişin için {{tutar}} ödemen alındı: {{kalem}}.',
        'E-arşiv faturan kesilince Haklarım ve ödemeler sayfasından indirebilirsin. Ön bilgilendirme formu ve sözleşme de aynı sayfada.',
      ],
      dugme: { yazi: 'Haklarım ve ödemeler', url: '/haklarim' },
    },
  },
  'abonelik.odeme_basarisiz': {
    ad: 'Galeri yenileme ödemesi alınamadı',
    konu: 'odeme',
    grup: 'odeme',
    baslik: 'Yenileme ödemesi alınamadı',
    metin: '{{neden}}. Kartın yeniden denenecek; ödeme alınamazsa paketin askıya alınır.',
    url: '/galeri-paneli?bolum=paket',
    ekip: true,
    eposta: {
      konu: 'Paketinin yenileme ödemesi alınamadı',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} paketinin yenileme ödemesi alınamadı ({{neden}}).',
        'Kayıtlı kartın 3 gün içinde yeniden denenecek. Kartını güncellemek için Paket ve faturalar sayfasını kullanabilirsin.',
      ],
      dugme: { yazi: 'Kartı güncelle ve öde', url: '/galeri-paneli?bolum=paket' },
    },
    whatsapp: {
      sablon: 'rengarenk_odeme_alinamadi',
      parametreler: ['galeriKisa', 'link'],
      onizleme:
        'Rengarenksite: {{galeriKisa}} paketinin yenileme ödemesi alınamadı. Kartını güncellemek için {{link}} adresini aç.',
    },
  },
  'fiyat.degisiyor': {
    ad: 'Paket fiyatı değişiyor (galeri)',
    konu: 'odeme',
    grup: 'odeme',
    baslik: '{{paket}} paket fiyatı {{tarih}} tarihinde değişiyor',
    metin: 'Yeni fiyat {{fiyat}}. Mevcut paketin yenileme tarihine kadar eski fiyattan devam eder.',
    url: '/galeri-paneli?bolum=paket',
    ekip: true,
    eposta: {
      konu: '{{paket}} paket fiyatı {{tarih}} tarihinde değişiyor',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{tarih}} tarihinden itibaren {{paket}} paketin fiyatı {{fiyat}} olacak.',
        '{{galeri}} paketi yenileme tarihine kadar eski fiyattan devam eder; yeni fiyat ilk yenilemede geçerli olur. Paketini dilediğin zaman değiştirebilir ya da iptal edebilirsin.',
      ],
      dugme: { yazi: 'Paket ve faturalar', url: '/galeri-paneli?bolum=paket' },
    },
  },
  'abonelik.yenileme_yaklasti': {
    ad: 'Paket yenileme hatırlatması',
    konu: 'odeme',
    grup: 'odeme',
    baslik: 'Paketin {{tarih}} tarihinde yenilenecek',
    metin: '{{tutar}} kayıtlı kartından çekilecek.',
    url: '/galeri-paneli?bolum=paket',
    ekip: true,
    eposta: {
      konu: 'Paketin {{tarih}} tarihinde yenilenecek',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} paketi {{tarih}} tarihinde kendiliğinden yenilenecek ve kayıtlı kartından {{tutar}} çekilecek.',
        'Yenilenmesini istemiyorsan dönem bitmeden iptal edebilirsin; paket dönem sonuna kadar açık kalır.',
      ],
      dugme: { yazi: 'Paket ve faturalar', url: '/galeri-paneli?bolum=paket' },
    },
  },
  'abonelik.bitti': {
    ad: 'Galeri paketi sona erdi',
    konu: 'odeme',
    grup: 'odeme',
    baslik: 'Paketin sona erdi',
    metin: 'Paket seçene kadar yalnızca portföyünü görüntüleyebilirsin.',
    url: '/galeri-paneli?bolum=paket',
    ekip: true,
    eposta: {
      konu: 'Galeri paketin sona erdi',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} paketi sona erdi. Paket seçene kadar yalnızca portföyünü görüntüleyebilirsin.',
      ],
      dugme: { yazi: 'Paket seç', url: '/galeri-paneli?bolum=paket' },
    },
  },
  'iade.yurutuldu': {
    ad: 'İade yapıldı',
    konu: 'odeme',
    grup: 'odeme',
    baslik: 'İaden yapıldı',
    metin: '{{siparis}} · {{tutar}} kartına iade edildi.',
    url: '/haklarim',
    eposta: {
      konu: 'İaden yapıldı · {{tutar}}',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{siparis}} numaralı siparişin için {{tutar}} kartına iade edildi. Bankana göre hesabına geçmesi birkaç gün sürebilir.',
      ],
      dugme: { yazi: 'Ödeme geçmişi', url: '/haklarim' },
    },
  },
  'galeri.onaylandi': {
    ad: 'Galeri başvurusu onaylandı',
    konu: 'galeri',
    grup: 'galeri',
    baslik: 'Galeri hesabın açıldı',
    metin: '{{galeri}} onaylandı. 30 günlük ücretsiz denemen başladı.',
    url: '/galeri-paneli',
    eposta: {
      konu: 'Galeri hesabın açıldı',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} başvurun onaylandı. 30 günlük ücretsiz denemen başladı; kart bilgisi istenmez.',
        'Portföyüne araç ekleyerek alıcı taleplerine uyan araçlarını görebilirsin.',
      ],
      dugme: { yazi: 'Galeri paneline git', url: '/galeri-paneli' },
    },
  },
  'galeri.reddedildi': {
    ad: 'Galeri başvurusu reddedildi',
    konu: 'galeri',
    grup: 'galeri',
    baslik: 'Galeri başvurun onaylanmadı',
    metin: 'Gerekçeyi başvuru sayfasında görebilirsin.',
    url: '/kurumsal-basvuru',
    eposta: {
      konu: 'Galeri başvurun onaylanmadı',
      paragraflar: [
        'Merhaba {{ad}},',
        'Galeri başvurun onaylanmadı. Gerekçeyi ve yapabileceklerini başvuru sayfasında görebilirsin.',
      ],
      dugme: { yazi: 'Başvuruma git', url: '/kurumsal-basvuru' },
    },
  },
  'galeri.belge_istendi': {
    ad: 'Galeri başvurusu için belge istendi',
    konu: 'galeri',
    grup: 'galeri',
    baslik: 'Başvurun için ek belge gerekiyor',
    metin: 'Başvuru sayfasından belgeyi yükleyebilirsin.',
    url: '/kurumsal-basvuru',
    eposta: {
      konu: 'Galeri başvurun için ek belge gerekiyor',
      paragraflar: [
        'Merhaba {{ad}},',
        'Başvurunu tamamlamak için ek belge gerekiyor. Açıklamayı başvuru sayfasında görebilirsin.',
      ],
      dugme: { yazi: 'Belgeyi yükle', url: '/kurumsal-basvuru' },
    },
  },
  'galeri.davet_edildi': {
    ad: 'Galeri ekibine davet',
    konu: 'galeri',
    grup: 'galeri',
    baslik: '{{galeri}} seni ekibine davet etti',
    metin: '{{rol}} olarak davet edildin. Daveti galeri panelinden kabul edebilirsin.',
    url: '/galeri-paneli',
    eposta: {
      konu: '{{galeri}} seni ekibine davet etti',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} seni Rengarenksite galeri ekibine {{rol}} olarak davet etti. Davet {{gun}} gün geçerli.',
        'Galeri panelini açıp "Kabul et" demen yeterli. Bu daveti beklemiyorsan yok sayabilirsin.',
      ],
      dugme: { yazi: 'Daveti gör', url: '/galeri-paneli' },
    },
  },
  'galeri.deneme_bitiyor': {
    ad: 'Galeri denemesi bitiyor',
    konu: 'galeri',
    grup: 'galeri',
    baslik: 'Denemen {{gun}} gün sonra bitiyor',
    metin: 'Paket seçmezsen yalnızca portföyünü görüntüleyebileceksin.',
    url: '/galeri-paneli?bolum=paket',
    ekip: true,
    eposta: {
      konu: 'Ücretsiz denemen {{gun}} gün sonra bitiyor',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} için ücretsiz denemen {{gun}} gün sonra bitiyor. Deneme kendiliğinden ücretli pakete geçmez.',
        'Paket seçmezsen portföyünü yalnızca görüntüleyebileceksin.',
      ],
      dugme: { yazi: 'Paketleri gör', url: '/galeri-paneli?bolum=paket' },
    },
  },
  'galeri.deneme_bitti': {
    ad: 'Galeri denemesi bitti',
    konu: 'galeri',
    grup: 'galeri',
    baslik: 'Ücretsiz denemen bitti',
    metin: 'Paket seçene kadar yalnızca portföyünü görüntüleyebilirsin.',
    url: '/galeri-paneli?bolum=paket',
    ekip: true,
  },
  'portfoy.eids_reddedildi': {
    ad: 'EİDS ilan yetkisi sona erdi',
    konu: 'galeri',
    grup: 'galeri',
    baslik: 'Aracının EİDS ilan yetkisi sona erdi',
    metin:
      '{{arac}} yayından kalktı. Araç sahibi e-Devlet’te yetkiyi uzatınca portföyünden yeniden yayına al.',
    url: '/galeri-paneli?bolum=portfoy',
    ekip: true,
  },
  'kampanya.duyuru': {
    ad: 'Kampanya ve duyuru (ticari)',
    konu: 'kampanya',
    grup: 'kampanya',
    baslik: '{{baslik}}',
    metin: '{{metin}}',
    url: '{{url}}',
    eposta: {
      konu: '{{baslik}}',
      paragraflar: ['Merhaba {{ad}},', '{{metin}}'],
      dugme: { yazi: '{{dugme}}', url: '{{url}}' },
    },
  },
  'akis.hosgeldin': {
    ad: 'Akış: hoş geldin',
    konu: 'genel',
    grup: 'talep',
    baslik: 'Rengarenksite’ye hoş geldin',
    metin: 'Aradığın aracı yaz, uygun aracı olan satıcılar sana gelsin. İlk talebin ücretsiz.',
    url: '/talep-olustur',
  },
  'akis.ilk_talep': {
    ad: 'Akış: ilk talebini oluştur',
    konu: 'kampanya',
    grup: 'kampanya',
    baslik: 'İlk talebin ücretsiz',
    metin: 'Aradığın aracı 2 dakikada yaz; satıcılar sana gelsin.',
    url: '/talep-olustur',
    eposta: {
      konu: 'İlk talebin ücretsiz',
      paragraflar: [
        'Merhaba {{ad}},',
        'Aradığın aracı birkaç adımda yazarsan uygun aracı olan galeriler ve satıcılar sana yazar. İlk talebin ücretsiz.',
      ],
      dugme: { yazi: 'Talep oluştur', url: '/talep-olustur' },
    },
  },
  'akis.okumadin': {
    ad: 'Akış: ilk mesajı okumadın',
    konu: 'mesaj',
    grup: 'mesaj',
    baslik: '{{satici}} mesajı hâlâ okunmadı',
    metin: '{{talep}} · satıcı yanıtını bekliyor.',
    url: '/mesajlarim?sohbet={{conversationId}}',
    eposta: {
      konu: '{{satici}} mesajı hâlâ okunmadı',
      paragraflar: ['Merhaba {{ad}},', '{{satici}} dün “{{talep}}” talebine yazdı; mesaj henüz okunmadı.'],
      dugme: { yazi: 'Mesajı oku', url: '/mesajlarim?sohbet={{conversationId}}' },
    },
  },
  'akis.adim.hosgeldin': {
    ad: 'Akış adımı: Hoş geldin',
    konu: 'genel',
    grup: 'talep',
    baslik: '{{baslik}}',
    metin: '{{metin}}',
    url: '{{url}}',
  },
  'akis.adim.ilk_talep': {
    ad: 'Akış adımı: İlk talebini oluştur',
    konu: 'kampanya',
    grup: 'kampanya',
    baslik: '{{baslik}}',
    metin: '{{metin}}',
    url: '{{url}}',
    eposta: {
      konu: '{{baslik}}',
      paragraflar: ['Merhaba {{ad}},', '{{metin}}'],
      dugme: { yazi: '{{dugme}}', url: '{{url}}' },
    },
  },
  'akis.adim.doluyor': {
    ad: 'Akış adımı: Talebin 3 gün sonra doluyor',
    konu: 'sure',
    grup: 'talep',
    baslik: '{{baslik}}',
    metin: '{{metin}}',
    url: '{{url}}',
    eposta: {
      konu: '{{baslik}}',
      paragraflar: ['Merhaba {{ad}},', '{{metin}}'],
      dugme: { yazi: '{{dugme}}', url: '{{url}}' },
    },
  },
  'akis.adim.okumadin': {
    ad: 'Akış adımı: İlk mesajı okumadın',
    konu: 'mesaj',
    grup: 'mesaj',
    baslik: '{{baslik}}',
    metin: '{{metin}}',
    url: '{{url}}',
    eposta: {
      konu: '{{baslik}}',
      paragraflar: ['Merhaba {{ad}},', '{{metin}}'],
      dugme: { yazi: '{{dugme}}', url: '{{url}}' },
    },
  },
  'akis.adim.galeri7': {
    ad: 'Akış adımı: Galeri 7 gündür mesaj göndermedi',
    konu: 'galeri',
    grup: 'galeri',
    baslik: '{{baslik}}',
    metin: '{{metin}}',
    url: '{{url}}',
    ekip: true,
    eposta: {
      konu: '{{baslik}}',
      paragraflar: ['Merhaba {{ad}},', '{{metin}}'],
      dugme: { yazi: '{{dugme}}', url: '{{url}}' },
    },
  },
  'akis.adim.deneme': {
    ad: 'Akış adımı: Deneme bitiyor',
    konu: 'galeri',
    grup: 'galeri',
    baslik: '{{baslik}}',
    metin: '{{metin}}',
    url: '{{url}}',
    ekip: true,
    eposta: {
      konu: '{{baslik}}',
      paragraflar: ['Merhaba {{ad}},', '{{metin}}'],
      dugme: { yazi: '{{dugme}}', url: '{{url}}' },
    },
  },
  'akis.adim.odeme': {
    ad: 'Akış adımı: Ödeme başarısız',
    konu: 'odeme',
    grup: 'odeme',
    baslik: '{{baslik}}',
    metin: '{{metin}}',
    url: '{{url}}',
    ekip: true,
    eposta: {
      konu: '{{baslik}}',
      paragraflar: ['Merhaba {{ad}},', '{{metin}}'],
      dugme: { yazi: '{{dugme}}', url: '{{url}}' },
    },
  },
  'akis.galeri_sessiz': {
    ad: 'Akış: galeri 7 gündür mesaj göndermedi',
    konu: 'galeri',
    grup: 'galeri',
    baslik: 'Portföyüne uyan {{sayi}} talep seni bekliyor',
    metin: '7 gündür ilk mesaj göndermedin. Araç kartıyla alıcılara ulaş.',
    url: '/galeri-paneli?bolum=eslesme',
    ekip: true,
    eposta: {
      konu: 'Portföyüne uyan {{sayi}} talep seni bekliyor',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{galeri}} 7 gündür ilk mesaj göndermedi. Bu sürede portföyüne uyan {{sayi}} talep yayınlandı.',
      ],
      dugme: { yazi: 'Eşleşmeleri gör', url: '/galeri-paneli?bolum=eslesme' },
    },
  },
  'eposta.dogrulama': {
    ad: 'E-posta doğrulama',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'E-posta adresini doğrula',
    metin: '',
    yalnizcaEposta: true,
    eposta: {
      konu: 'E-posta adresini doğrula',
      paragraflar: [
        'Merhaba {{ad}},',
        'Bu adresi Rengarenksite hesabına eklemek için aşağıdaki düğmeye bas. Bağlantı 24 saat geçerlidir.',
        'Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin.',
      ],
      dugme: { yazi: 'E-postamı doğrula', url: '/eposta-dogrula?kod={{kod}}' },
    },
  },
  'veri.hazir': {
    ad: 'Veri kopyan hazır',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Verilerinin kopyası hazır',
    metin:
      'Ayarlar › Gizlilik ve güvenlik bölümünden indirebilirsin; bağlantı {{tarih}} tarihine kadar geçerli.',
    url: '/ayarlar?bolum=gizlilik',
    eposta: {
      konu: 'Verilerinin kopyası hazır',
      paragraflar: [
        'Merhaba {{ad}},',
        'İstediğin veri kopyası hazır. Güvenliğin için dosyayı yalnızca hesabına giriş yaparak indirebilirsin; bağlantı {{tarih}} tarihine kadar geçerli.',
        'Bu isteği sen yapmadıysan hemen oturumlarını kapat ve bize yaz.',
      ],
      dugme: { yazi: 'Verilerimi indir', url: '/ayarlar?bolum=gizlilik' },
    },
  },
  // Esaslı değişiklik (Karar 46): hizmet bildirimi, ticari ileti değildir; bir sonraki girişte yeni sürüm onaylatılır
  'yasal.guncellendi': {
    ad: 'Yasal metin güncellendi',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: '{{metin}} güncellendi',
    metin: '{{metin}} metnini güncelledik. Bir sonraki girişinde yeni sürümü onaylaman istenecek.',
    url: '/{{yol}}',
    eposta: {
      konu: '{{metin}} güncellendi',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{metin}} metnini güncelledik (sürüm {{surum}}). Değişiklikleri sitede ve uygulamada okuyabilirsin.',
        'Bir sonraki girişinde yeni sürümü onaylaman istenecek.',
        'Rengarenksite',
      ],
      dugme: { yazi: 'Metni oku', url: '/{{yol}}' },
    },
  },
  'resmi.bilgi': {
    ad: 'Resmi makam talebi bilgisi',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Hesabınla ilgili resmi bir talep yanıtlandı',
    metin:
      '{{makam}} tarafından iletilen resmi talep üzerine hesabına ait bazı bilgiler yasal zorunluluk gereği paylaşıldı.',
    url: '/yardim',
    eposta: {
      konu: 'Hesabınla ilgili resmi talep',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{makam}} tarafından iletilen resmi talep üzerine hesabına ait bazı bilgiler yasal zorunluluk gereği paylaşıldı.',
        'Bu konuda bilgi almak için Yardım › Destek’ten bize yazabilir ya da KVKK başvurusu yapabilirsin.',
        'Rengarenksite · Veri sorumlusu',
      ],
    },
  },
  'kvkk.yanit': {
    ad: 'KVKK başvurusu yanıtı',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'KVKK başvurun yanıtlandı',
    metin: '{{numara}} numaralı başvurunun yanıtı e-postanda ve Ayarlar › Gizlilik ve güvenlik bölümünde.',
    url: '/ayarlar?bolum=gizlilik',
    eposta: {
      konu: 'KVKK başvurunun yanıtı · {{numara}}',
      paragraflar: ['Merhaba {{ad}},', '{{yanit}}', 'Rengarenksite · Veri sorumlusu'],
    },
  },
  'destek.yanit': {
    ad: 'Destek yanıtı',
    konu: 'guvenlik',
    grup: 'mesaj',
    baslik: 'Rengarenksite Destek yanıtladı',
    metin: '{{numara}} · {{konu}}',
    url: '/destek?no={{no}}',
    tekil: 'destek:{{no}}',
    eposta: {
      konu: 'Destek talebin yanıtlandı · {{numara}}',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{yanit}}',
        'Yanıt vermek için bu e-postayı yanıtlayabilir ya da talebini açabilirsin.',
      ],
      dugme: { yazi: 'Talebimi aç', url: '/destek?no={{no}}' },
    },
  },
  'destek.memnuniyet': {
    ad: 'Destek memnuniyet sorusu',
    konu: 'genel',
    grup: 'mesaj',
    baslik: 'Destek talebin nasıl çözüldü?',
    metin: '{{numara}} için 1–5 arası puan verir misin?',
    url: '/destek?no={{no}}',
  },
  'hak.tanimlandi': {
    ad: 'Hesabına hak tanımlandı',
    konu: 'genel',
    grup: 'odeme',
    baslik: 'Hesabına hak tanımlandı',
    metin: 'Destek ekibimiz hesabına {{hak}} tanımladı. Haklarım sayfasından görebilirsin.',
    url: '/haklarim',
  },
  'moderasyon.karar': {
    ad: 'Moderasyon kararı (hakkında)',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Hesabınla ilgili moderasyon kararı',
    metin: '{{karar}}. Gerekçeyi görebilir, 7 gün içinde itiraz edebilirsin.',
    url: '/itiraz/{{rapor}}',
    eposta: {
      konu: 'Hesabınla ilgili moderasyon kararı',
      paragraflar: [
        'Merhaba {{ad}},',
        'Bir şikâyet üzerine içeriğini inceledik ve şu kararı verdik: {{karar}}.',
        'Gerekçe: {{gerekce}}',
        'Karara katılmıyorsan 7 gün içinde itiraz edebilirsin. İtirazını kararı veren dışında bir moderatör inceler.',
      ],
      dugme: { yazi: 'Kararı gör, itiraz et', url: '/itiraz/{{rapor}}' },
    },
  },
  'moderasyon.aski': {
    ad: 'Hesap incelemeye alındı (ajan)',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Hesabın incelemeye alındı',
    metin: '{{neden}}; 24 saat mesaj gönderemezsin. Moderatör inceleyecek.',
    url: '/mesajlarim',
    eposta: {
      konu: 'Hesabın incelemeye alındı',
      paragraflar: [
        'Merhaba {{ad}},',
        '{{nedenUzun}} Hesabın 24 saat mesaj gönderemeyecek.',
        'Bir moderatör durumu inceleyip karar verecek; karar sana bildirilecek ve 7 gün içinde itiraz edebileceksin.',
      ],
    },
  },
  'moderasyon.sikayet_sonuc': {
    ad: 'Şikâyetin sonuçlandı',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Şikâyetin sonuçlandı',
    metin: '{{sonuc}}',
    eposta: {
      konu: 'Şikâyetin sonuçlandı',
      paragraflar: [
        'Merhaba {{ad}},',
        'S-{{no}} numaralı şikâyetin için: {{sonuc}}',
        'Bildirdiğin için teşekkür ederiz.',
      ],
    },
  },
  'moderasyon.itiraz_sonuc': {
    ad: 'İtirazın sonuçlandı',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'İtirazın sonuçlandı',
    metin: '{{sonuc}}',
    url: '/itiraz/{{rapor}}',
    eposta: {
      konu: 'İtirazın sonuçlandı',
      paragraflar: ['Merhaba {{ad}},', '{{sonuc}}'],
      dugme: { yazi: 'Ayrıntıyı gör', url: '/itiraz/{{rapor}}' },
    },
  },
  'yildiz.itiraz_sonuc': {
    ad: '1 yıldıza itirazın sonuçlandı (galeri)',
    konu: 'galeri',
    grup: 'galeri',
    baslik: '1 yıldıza itirazın sonuçlandı',
    metin: '{{sonuc}}',
    url: '/galeri-paneli?bolum=ozet',
    eposta: {
      konu: '1 yıldıza itirazın sonuçlandı',
      paragraflar: ['Merhaba {{ad}},', '{{galeri}} için yaptığın itiraz: {{sonuc}}'],
      dugme: { yazi: 'Galeri panelini aç', url: '/galeri-paneli?bolum=ozet' },
    },
  },
  'hesap.giris_baglantisi': {
    ad: 'Giriş bağlantısı (destek)',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Giriş bağlantın',
    metin: '',
    yalnizcaEposta: true,
    eposta: {
      konu: 'Rengarenksite giriş bağlantın',
      paragraflar: [
        'Merhaba {{ad}},',
        'Destek ekibimiz isteğin üzerine bu giriş bağlantısını gönderdi. Bağlantı 15 dakika geçerlidir ve bir kez kullanılır.',
        'Girdikten sonra telefon numaranı Ayarlar › Profil bölümünden değiştirebilirsin. Bu isteği sen yapmadıysan bağlantıyı kullanma ve destek ekibimize yaz.',
      ],
      dugme: { yazi: 'Giriş yap', url: '/giris/baglanti?k={{kod}}' },
    },
  },
  'hesap.telefon_degisti': {
    ad: 'Telefon numaran değişti',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Telefon numaran değişti',
    metin:
      'Telefon numaran {{tel}} olarak değişti; diğer cihazlardaki oturumların kapandı. Sen yapmadıysan hemen destek ekibimize yaz.',
    url: '/ayarlar?bolum=gizlilik',
    eposta: {
      konu: 'Telefon numaran değişti',
      paragraflar: [
        'Merhaba {{ad}},',
        'Rengarenksite hesabındaki telefon numaran {{tel}} olarak değişti; diğer cihazlardaki oturumların kapandı.',
        'Bu değişikliği sen yapmadıysan hemen destek ekibimize yaz.',
      ],
      dugme: { yazi: 'Oturumlarımı gör', url: '/ayarlar?bolum=gizlilik' },
    },
  },
  'hesap.sifre_sifirlama': {
    ad: 'Şifre sıfırlama bağlantısı',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Şifre sıfırlama',
    metin: '',
    yalnizcaEposta: true,
    eposta: {
      konu: 'Rengarenksite şifreni sıfırla',
      paragraflar: [
        'Merhaba {{ad}},',
        'Şifreni sıfırlamak için aşağıdaki düğmeye bas. Bağlantı 1 saat geçerlidir ve bir kez kullanılır.',
        'Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin; şifren değişmez.',
      ],
      dugme: { yazi: 'Yeni şifre belirle', url: '/sifre-yenile?kod={{kod}}' },
    },
  },
  'hesap.sifre_degisti': {
    ad: 'Şifren değişti',
    konu: 'guvenlik',
    grup: 'guvenlik',
    baslik: 'Şifren değişti',
    metin:
      'Rengarenksite şifren değişti; diğer cihazlardaki oturumların kapandı. Sen yapmadıysan hemen destek ekibimize yaz.',
    url: '/ayarlar?bolum=gizlilik',
    eposta: {
      konu: 'Rengarenksite şifren değişti',
      paragraflar: [
        'Merhaba {{ad}},',
        'Rengarenksite şifren değişti; diğer cihazlardaki oturumların kapandı.',
        'Bu değişikliği sen yapmadıysan Şifremi unuttum ile yeni şifre belirle ve destek ekibimize yaz.',
      ],
      dugme: { yazi: 'Oturumlarımı gör', url: '/ayarlar?bolum=gizlilik' },
    },
  },
} as const satisfies Record<string, NotifyTemplate>;
export type TemplateKey = keyof typeof NOTIFY_TEMPLATES;
export const templateOf = (key: string): NotifyTemplate | undefined =>
  (NOTIFY_TEMPLATES as Record<string, NotifyTemplate>)[key];

/** Ayarlar › Bildirimler kaydı: değişen hücreler; kilitli kanallar ve ticari onaysız kampanya sunucuda reddedilir */
export const notifyPrefsSchema = z
  .object({
    tercihler: z
      .array(
        z
          .object({
            konu: z.enum(TOPIC_KEYS as [TopicKey, ...TopicKey[]]),
            kanal: z.enum(PREF_CHANNELS),
            acik: z.boolean(),
          })
          .strict(),
      )
      .min(1)
      .max(40),
  })
  .strict();

export const pushTokenSchema = z
  .object({ token: z.string().min(20).max(4096), platform: z.enum(['ios', 'android', 'web']) })
  .strict();

export const emailSetSchema = z
  .object({ eposta: z.email('Geçerli bir e-posta adresi yaz').max(120) })
  .strict();

/** Gösterim için maskeli e-posta: "ay***@ornek.com" */
export const maskEposta = (e: string) => {
  const [u = '', d = ''] = e.split('@');
  return `${u.slice(0, 2)}***@${d}`;
};

/**
 * Otomatik akışlar (Karar 51; YonetimKampanya.dc.html › akışlar). Adımlar kodda tanımlıdır; konsoldan açılıp kapanır.
 * Tetikleyici olaysa olayla, zamanlıysa işçinin günlük denetimiyle çalışır.
 */
export interface Automation {
  ad: string;
  tur: 'İşlemsel' | 'Ticari';
  /** Gönderdiği şablonlar (istatistik bunlardan) */
  sablonlar: readonly string[];
  varsayilan: boolean;
  adimlar: readonly { tip: string; baslik: string; detay: string }[];
}

export const AUTOMATIONS = {
  hosgeldin: {
    ad: 'Hoş geldin',
    tur: 'İşlemsel',
    sablonlar: ['akis.hosgeldin', 'akis.adim.hosgeldin'],
    varsayilan: true,
    adimlar: [
      { tip: 'Tetikleyici', baslik: 'Yeni üyelik', detay: 'Telefonla kayıt tamamlanınca' },
      { tip: 'İleti', baslik: 'Uygulama içi: “Rengarenksite’ye hoş geldin”', detay: 'İlk talebin ücretsiz' },
      { tip: 'Hedef', baslik: 'İlk talep yayınlandı', detay: 'Akıştan çıkış' },
    ],
  },
  ilk_talep: {
    ad: 'İlk talebini oluştur',
    tur: 'Ticari',
    sablonlar: ['akis.ilk_talep', 'akis.adim.ilk_talep'],
    varsayilan: true,
    adimlar: [
      { tip: 'Tetikleyici', baslik: 'Üyeliğin 3. günü, talep yok', detay: 'Her gün 09.30’da kontrol edilir' },
      { tip: 'Koşul', baslik: 'Ticari ileti onayı var mı?', detay: 'Yoksa akış durur (Karar 49)' },
      {
        tip: 'İleti',
        baslik: 'Uygulama içi ve e-posta: “İlk talebin ücretsiz”',
        detay: 'Haftada 2 ve sessiz saat kuralıyla',
      },
      { tip: 'Hedef', baslik: 'Talep yayınlandı', detay: 'Akıştan çıkış' },
    ],
  },
  doluyor: {
    ad: 'Talebin 3 gün sonra doluyor',
    tur: 'İşlemsel',
    sablonlar: ['talep.suresi_doluyor', 'akis.adim.doluyor'],
    varsayilan: true,
    adimlar: [
      {
        tip: 'Tetikleyici',
        baslik: 'Talebin bitmesine 7, 3 ve 1 gün kaldı',
        detay: 'İşçi süre dolumlarıyla birlikte kontrol eder',
      },
      {
        tip: 'İleti',
        baslik: 'Uygulama içi ve push: “Talebin N gün sonra doluyor”',
        detay: 'Satıcı sayısıyla',
      },
      {
        tip: 'Koşul ve ileti',
        baslik: 'E-posta; son gün WhatsApp',
        detay: 'Kişinin tercihine göre (Ayarlar › Bildirimler)',
      },
      { tip: 'Hedef', baslik: 'Talep uzatıldı', detay: 'Akıştan çıkış' },
    ],
  },
  okumadin: {
    ad: 'İlk mesajı okumadın',
    tur: 'İşlemsel',
    sablonlar: ['akis.okumadin', 'akis.adim.okumadin'],
    varsayilan: false,
    adimlar: [
      {
        tip: 'Tetikleyici',
        baslik: 'Talebe gelen ilk mesaj 24 saattir okunmadı',
        detay: 'Her gün 09.30’da kontrol edilir',
      },
      { tip: 'İleti', baslik: 'Uygulama içi ve e-posta hatırlatması', detay: 'Sohbet başına bir kez' },
      { tip: 'Hedef', baslik: 'Mesaj okundu', detay: 'Akıştan çıkış' },
    ],
  },
  galeri7: {
    ad: 'Galeri 7 gündür mesaj göndermedi',
    tur: 'İşlemsel',
    sablonlar: ['akis.galeri_sessiz', 'akis.adim.galeri7'],
    varsayilan: true,
    adimlar: [
      {
        tip: 'Tetikleyici',
        baslik: 'Paketli galeri 7 gündür ilk mesaj göndermedi',
        detay: 'Portföyüne uyan yeni talep varsa',
      },
      {
        tip: 'İleti',
        baslik: 'Uygulama içi ve e-posta: “Portföyüne uyan N talep”',
        detay: 'Galeri sahibi ve yöneticilerine',
      },
      { tip: 'Hedef', baslik: 'İlk mesaj gönderildi', detay: 'Akıştan çıkış · 7 gün sonra yeniden' },
    ],
  },
  deneme: {
    ad: 'Deneme bitiyor',
    tur: 'İşlemsel',
    sablonlar: ['galeri.deneme_bitiyor', 'galeri.deneme_bitti', 'akis.adim.deneme'],
    varsayilan: true,
    adimlar: [
      { tip: 'Tetikleyici', baslik: 'Denemenin bitmesine 7, 3 ve 1 gün kaldı', detay: 'Karar 12.5' },
      {
        tip: 'İleti',
        baslik: 'Uygulama içi ve e-posta: paket seç',
        detay: 'Kart istenmez, kendiliğinden ücretliye geçmez',
      },
      { tip: 'Hedef', baslik: 'Paket alındı', detay: 'Akıştan çıkış' },
    ],
  },
  odeme: {
    ad: 'Ödeme başarısız',
    tur: 'İşlemsel',
    sablonlar: ['abonelik.odeme_basarisiz', 'akis.adim.odeme'],
    varsayilan: true,
    adimlar: [
      {
        tip: 'Tetikleyici',
        baslik: 'Abonelik yenileme ödemesi alınamadı',
        detay: '3 gün günde bir yeniden denenir',
      },
      {
        tip: 'İleti',
        baslik: 'Uygulama içi, e-posta ve WhatsApp: kartı güncelle',
        detay: 'Ödeme sorunu kritik sayılır (Karar 49)',
      },
      { tip: 'Hedef', baslik: 'Ödeme alındı', detay: 'Akıştan çıkış; alınamazsa paket askıya alınır' },
    ],
  },
} as const satisfies Record<string, Automation>;
export type AutomationKey = keyof typeof AUTOMATIONS;
export const AUTOMATION_KEYS = Object.keys(AUTOMATIONS) as AutomationKey[];

/**
 * Akış düzenleyicisi (Karar 51; Teknik tasarım: her akış bir JSON tanımı, her kişinin akıştaki durumu ayrı tutulur).
 * Tetikleyici ve ilk ileti kodda tanımlıdır; "Adım ekle" ile ilk iletiden sonra bekleme, koşul ve ileti adımları
 * eklenir. Her adımdan önce hedefe bakılır: hedefe ulaşan kişi akıştan çıkar. Koşul sağlanmazsa kişi akıştan çıkar.
 * İleti adımı akışın kendi şablonuyla (`akis.adim.<akış>`) bildirim katmanından gider: tercih, ticari onay, haftada 2
 * ve sessiz saat orada uygulanır. WhatsApp ileti adımında yoktur (yalnızca kritik iletiler WhatsApp ile gider, Karar 49).
 */
export const FLOW_CONDITIONS = {
  okunmadi: {
    ad: 'Önceki ileti okunmadıysa',
    not: 'Kişi bu akıştaki son iletiyi uygulamada açmadıysa devam eder',
  },
  ticari_onay: { ad: 'Ticari ileti onayı varsa', not: 'Onayı olmayan kişi akıştan çıkar (Karar 49)' },
  eposta_var: { ad: 'Doğrulanmış e-postası varsa', not: 'E-postası olmayan kişi akıştan çıkar' },
} as const;
export type FlowCondition = keyof typeof FLOW_CONDITIONS;

export const FLOW_CHANNELS = { uygulama: 'Uygulama içi ve push', eposta: 'E-posta' } as const;
export type FlowChannel = keyof typeof FLOW_CHANNELS;

/** Akışın hedefi (kodda denetlenir) ve adım iletilerinin varsayılan bağlantısı */
export const FLOW_GOALS: Record<AutomationKey, { hedef: string; url: string; eposta: boolean }> = {
  hosgeldin: { hedef: 'İlk talep yayınlandı', url: '/talep-olustur', eposta: false },
  ilk_talep: { hedef: 'Talep yayınlandı', url: '/talep-olustur', eposta: true },
  doluyor: { hedef: 'Talep uzatıldı ya da kapandı', url: '/taleplerim', eposta: true },
  okumadin: { hedef: 'Mesaj okundu', url: '/mesajlarim?sohbet={{conversationId}}', eposta: true },
  galeri7: { hedef: 'Galeri ilk mesaj gönderdi', url: '/galeri-paneli?bolum=eslesme', eposta: true },
  deneme: { hedef: 'Paket alındı', url: '/galeri-paneli?bolum=paket', eposta: true },
  odeme: { hedef: 'Ödeme alındı', url: '/galeri-paneli?bolum=paket', eposta: true },
};

const metinAlani = (en: number, cok: number) => z.string().trim().min(en).max(cok);
export const flowStepSchema = z.discriminatedUnion('tip', [
  z.object({ tip: z.literal('bekle'), saat: z.number().int().min(1).max(720) }).strict(),
  z
    .object({
      tip: z.literal('kosul'),
      kosul: z.enum(Object.keys(FLOW_CONDITIONS) as [FlowCondition, ...FlowCondition[]]),
    })
    .strict(),
  z
    .object({
      tip: z.literal('ileti'),
      baslik: metinAlani(3, 80),
      metin: metinAlani(3, 300),
      dugme: metinAlani(2, 30),
      kanallar: z
        .array(z.enum(Object.keys(FLOW_CHANNELS) as [FlowChannel, ...FlowChannel[]]))
        .min(1)
        .refine((k) => new Set(k).size === k.length, 'Kanal iki kez seçilemez'),
    })
    .strict(),
]);
export type FlowStep = z.infer<typeof flowStepSchema>;

/** Adımlar tek tek eklenir; sonda kalan bekleme ya da koşul yalnızca akışı bitirir (konsol uyarır) */
export const flowEditSchema = z.object({ adimlar: z.array(flowStepSchema).max(8) }).strict();

/** Adımın konsoldaki satırı */
export function flowStepText(a: FlowStep): { tip: string; baslik: string; detay: string } {
  if (a.tip === 'bekle')
    return {
      tip: 'Bekle',
      baslik: a.saat % 24 === 0 ? `${a.saat / 24} gün` : `${a.saat} saat`,
      detay: 'Kişi bu sürede hedefe ulaşırsa akıştan çıkar',
    };
  if (a.tip === 'kosul')
    return { tip: 'Koşul', baslik: FLOW_CONDITIONS[a.kosul].ad, detay: FLOW_CONDITIONS[a.kosul].not };
  return {
    tip: 'İleti',
    baslik: `${a.kanallar.map((k, i) => (i ? FLOW_CHANNELS[k].toLocaleLowerCase('tr-TR') : FLOW_CHANNELS[k])).join(', ')}: “${a.baslik}”`,
    detay: a.metin,
  };
}

/** İleti adımında kullanılabilecek değişkenler: akışın ilk iletisindekiler ve kişinin adı */
export function flowVariables(key: AutomationKey): string[] {
  const ilk = AUTOMATIONS[key].sablonlar[0] as TemplateKey;
  // {{link}} yalnızca WhatsApp'ta, gönderim anında dolar
  return [
    ...new Set([
      'ad',
      ...templateVariables(NOTIFY_TEMPLATES[ilk] as NotifyTemplate).filter((v) => v !== 'link'),
    ]),
  ];
}

/** Şablonu gönderen akış (kapalıysa gönderilmez) */
export const automationOf = (sablon: string): AutomationKey | undefined =>
  AUTOMATION_KEYS.find((k) => (AUTOMATIONS[k].sablonlar as readonly string[]).includes(sablon));

/** Şablon metnindeki değişkenler: {{ad}}, {{talep}} … */
export function templateVariables(t: NotifyTemplate): string[] {
  const metinler = [
    t.baslik,
    t.metin,
    t.url ?? '',
    t.whatsapp?.onizleme ?? '',
    t.eposta?.konu ?? '',
    ...(t.eposta?.paragraflar ?? []),
    t.eposta?.dugme?.yazi ?? '',
    t.eposta?.dugme?.url ?? '',
  ];
  return [
    ...new Set(metinler.flatMap((m) => [...m.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((x) => x[1] as string))),
  ];
}

/** Konsolda şablonun yeni sürümü: yalnızca metinler değişir; konu, kanal kuralları ve akış kodda */
export const templateEditSchema = z
  .object({
    baslik: z.string().trim().min(2).max(120),
    metin: z.string().trim().max(400),
    eposta: z
      .object({
        konu: z.string().trim().min(2).max(160),
        paragraflar: z.array(z.string().trim().min(1).max(1000)).min(1).max(8),
        dugme: z
          .object({ yazi: z.string().trim().min(2).max(60), url: z.string().trim().min(1).max(300) })
          .optional(),
      })
      .optional(),
  })
  .strict();
export type TemplateEdit = z.infer<typeof templateEditSchema>;
