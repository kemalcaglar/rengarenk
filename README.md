# Rengarenk

Tersine ilan pazaryeri: alıcı aradığı aracı yazar, uygun aracı olan galeriler ve satıcılar ona yazar.
Ürün kararları, teknik tasarım ve geliştirme planı ürün kapsam dokümanındadır (Claude dokümanı:
_Tersine İlan Uygulaması – Ürün Kapsam Dokümanı_; sekmeler: Teknik tasarım, Geliştirme planı).

## Yapı

```
apps/
  api/      NestJS (Fastify) · API ve arka plan işçisi aynı kod tabanı
  web/      Next.js · rengarenksite.com
  admin/    Next.js · yönetim konsolu (yonetim.rengarenksite.com)
  mobile/   Expo (iOS + Android) · expo-router
packages/
  db/       Prisma şeması, göçler (migration), başlangıç verisi
  shared/   Ortak tipler, doğrulama şemaları (zod), kategoriler, renkler
deploy/     Canlı ortam: Docker Compose, Caddy, ortam değişkeni örneği
docs/       Ürün kapsam dokümanının kopyası (kararlar, teknik tasarım, plan) ve ekran tasarımları
```

IDE'de Claude ile çalışırken proje kuralları ve kaldığımız yer `CLAUDE.md` dosyasındadır.

## Gerekenler

- Node.js 22 (`.nvmrc`), pnpm 10 (`corepack enable`)
- Docker (yerel PostgreSQL, Redis, OpenSearch, SeaweedFS (S3) ve e-posta yakalayıcı için)
- Mobil için: Expo Go uygulaması veya iOS Simulator / Android Emulator

## İlk kurulum

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm infra:up            # PostgreSQL, Redis, OpenSearch, SeaweedFS, Mailpit
pnpm db:migrate          # göçleri uygular (ilk çalıştırmada aşağıdaki nota bak)
pnpm build               # paylaşılan paketleri derler, Prisma istemcisini üretir
pnpm db:seed             # yerel başlangıç verisi
pnpm dev                 # API :4000, web :3000, yönetim :3001, Expo
```

- API belgeleri: http://localhost:4000/docs
- Doğrulama kodu (üyelik, numara değiştirme, hassas işlem) yerelde gönderilmez: ekrandaki kutuya yazılır ve API
  günlüğüne düşer. Giriş e-posta ve şifreyle (demo hesapları `docs/DURUM-VE-TEST.md` › 9)
- E-postalar: http://localhost:8025 (Mailpit)

**İlk göç hakkında:** `packages/db/prisma/migrations/20261109000000_init` elle yazıldı, çünkü
iskelet Prisma motorunun indirilemediği bir ortamda kuruldu. Tabloların yanında Prisma'nın
ifade edemediği veritabanı kurallarını da içerir (yalnızca ekleme yapılan tablolar ve iade
kilidi). İlk `pnpm db:migrate` sonrasında Prisma şemayla göç arasında fark bulursa küçük bir
düzeltme göçü önerir; adını `init_duzeltme` koyup kabul etmen yeterli.

## Komutlar

| Komut                                     | Ne yapar                                                     |
| ----------------------------------------- | ------------------------------------------------------------ |
| `pnpm dev`                                | Tüm uygulamaları izleme kipinde çalıştırır                   |
| `pnpm --filter @rengarenk/api dev:worker` | Arka plan işçisini çalıştırır (outbox aktarıcısı)            |
| `pnpm test`                               | Testler; API testleri `rengarenk_test` veritabanını kullanır |
| `pnpm lint` / `pnpm format`               | Biome ile denetim ve biçimlendirme                           |
| `pnpm typecheck`                          | Tüm paketlerde tip denetimi                                  |
| `pnpm db:migrate`                         | Şema değişikliğinden yeni göç üretir ve uygular              |

Docker'daki PostgreSQL bilgisayarın **5433** portundan açılır (5432'yi bilgisayarda kurulu bir
PostgreSQL kullanıyor olabilir). Test veritabanı `rengarenk_test` kapsayıcı ilk kez kurulurken
kendiliğinden oluşur. Farklı bir adres için `.env` içindeki `DATABASE_URL` ve `TEST_DATABASE_URL`
değerlerini değiştir.

**Windows:** Docker Desktop açık olmalı. `corepack enable` nvm klasörüne yazamazsa hata verir;
pnpm zaten kuruluysa bu adımı atlayabilirsin.

## Şu an neler var (Sprint 1)

- Telefon ve SMS koduyla giriş (12 Kasım 2026'dan beri giriş e-posta ve şifre, Google ya da Apple ile; telefon
  üyelikte bir kez WhatsApp koduyla doğrulanır, Karar 18, aşağıda "Sprint 30 ve sonrası"): kod isteme, doğrulama, 15 dakikalık erişim jetonu, 90 günlük
  yenileme jetonu, jeton döndürme ve çalınan jetonun tekrar kullanımında tüm oturumları kapatma (T09)
- İşlem kaydı (yalnızca ekleme), outbox ve PostgreSQL kuyruğu (pg-boss) ile olay aktarımı
- Hak defteri: tek kaynak bir kez işlenir, eş zamanlı kullanım aynı hakkı iki kez harcayamaz
- İade kilidi 1: Sahip onayı olmadan, 72 saatten eski onayla veya farklı tutarla iade kaydı
  veritabanı tarafından reddedilir
- Web: ana sayfa iskeleti ve giriş; yönetim: giriş ekranı yer tutucusu; mobil: alt sekmeler ve giriş
- CI (GitHub Actions) ve etiketli sürümle canlıya dağıtım iş akışı

## SMS, günlük ve izleme (Sprint 2)

- **SMS:** `SMS_PROVIDER` ana sağlayıcı, `SMS_FALLBACK_PROVIDER` yedek. Ana sağlayıcı geçici hata verirse
  aynı mesaj yedekle gider; art arda 3 hatada ana sağlayıcı 5 dakika devre dışı kalır. Geçersiz numara
  gibi kalıcı hatalarda yedeğe geçilmez. Şu an `iletimerkezi` bağdaştırıcısı var; ikinci sağlayıcı
  seçildiğinde `apps/api/src/sms/` altına eklenir. Canlıda `console` kullanılamaz.
  22 Kasım 2026'dan beri (sahip kararı) SMS kapalı yedek: doğrulama kodu ve kritik bildirimler WhatsApp'tan
  (`apps/api/src/sms/whatsapp.ts`, `WHATSAPP_PROVIDER`), SMS yalnızca `VERIFY_CHANNELS=whatsapp,sms` ile kodun yedeği.
- **Hız sınırı:** aynı IP'den saatte en fazla 20 kod isteği ve 60 doğrulama (Redis).
- **Günlük:** JSON (pino); telefon, kod, jeton, çerez ve yetki başlığı maskelenir. Geliştirmede okunur biçimde.
- **Ölçümler:** `GET /metrics` (Prometheus). Canlıda `METRICS_TOKEN` zorunlu.
- **Hata izleme:** `SENTRY_DSN` verilirse 5xx hataları GlitchTip'e gider.
- **Web oturumu:** yenileme jetonu `rr_yenileme` adlı httpOnly çerezde; erişim jetonu yalnızca bellekte.

## Yönetim konsolu: giriş, roller, onay kuyruğu (Sprint 3)

- **Giriş (T10, Karar 40):** şirket Google hesabı (`STAFF_EMAIL_DOMAINS`, şimdilik `rengarenksite.com`),
  ardından doğrulama uygulaması kodu zorunlu. İlk girişte karekodla kurulur ve 10 tek kullanımlık
  kurtarma kodu verilir. 30 dakika işlem yapılmazsa, en geç 12 saatte oturum kapanır. Yeni cihazdan
  giriş `calisan.yeni_cihaz` olayını yazar (bildirim katmanı gelince sahibe iletilecek).
- **Google hesabı açılana kadar:** `STAFF_AUTH_PROVIDER=fake`. "Google ile giriş" düğmesi konsoldaki
  `/gelistirme/google` sayfasına gider; e-postayı yazıp devam edersin. Canlıda `google` zorunludur.
- **Yerelde ilk giriş:** `pnpm db:migrate`, `pnpm db:seed`, sonra http://localhost:3001 ve
  `sahip@rengarenksite.com`. Canlıda ilk sahip bir kez komutla açılır:
  `node dist/cli/sahip.js <e-posta> "<ad soyad>"` (yerelde `pnpm --filter @rengarenk/api sahip ...`).
- **Roller ve yetkiler:** 8 hazır rol + Ajan; matris `packages/shared/src/staff.ts` içinde ve onaylı
  tasarımla aynı. Sahip özel rol oluşturur; çalışan yönetimi ve iadede tam yetki özel role verilemez.
  Her `/staff` uç noktası bir izin ister; işaretsiz uç nokta kapalıdır ve bir test hepsini tarar.
- **Dört göz onay motoru:** iade, fiyat/paket, toplu gönderim, kupon, kalıcı engelleme, hesap silme.
  İsteyen kendi isteğini onaylayamaz (Sahip hariç). İadeyi yalnızca Sahip onaylar; motor iade kaydı
  açmaz ve iade yürütmez, veritabanı iade kilidi aynen geçerlidir. Bekleyen istek 7 günde düşer.
  Onaylanan işlem işçide `onay.onaylandi` kuyruğundan, ilgili modülün kaydettiği işlevle yürütülür.
- **Konsol ekranları:** Onay kuyruğu, Çalışanlar (davet, rol, 2FA sıfırlama, hesap kapatma), Roller ve
  yetkiler, İşlem kaydı (IP adresi kişisel veri yetkisi olmayana maskeli).

- Ana dal her zaman dağıtılabilir; yarım özellikler özellik anahtarının arkasında kalır.
- Kişisel veri içeren her alan şemada `/// @pii` ile etiketlenir.
- İşlem kaydı ve olay (outbox), değişiklikle aynı veritabanı işleminde yazılır.
- Değişiklik notlarında ilgili karar numarası anılır (ör. "Karar 12").

## Özellik anahtarları ve bakım (Sprint 4)

- Anahtarlar `packages/shared/src/flags.ts` içinde tanımlı; konsolda Sistem › Özellik anahtarları ve bakım'dan
  açılır. Kapsam: kitle (herkes, kurumsal galeriler, yalnızca çalışanlar), yüzde, platform. Yeni özellik yazarken API'de
  `FeatureFlagService.isOn('anahtar', { userId, platform })`, istemcide `GET /flags` kullanılır.
- Bakım: tüm site (API kullanıcı uçları 503), ödemeler, mesajlaşma, talep. Bir modül yazma işleminden önce
  `assertAvailable('odeme')` çağırır. Web ve mobilde duyuru üst şeritte çıkar.

## Araç kataloğu (Sprint 5)

- `packages/catalog`: veritabanına dokunmayan hat (Excel okuyucu, TSB ayrıştırıcı, kalite kontrolü, imzalı paket).
  API ve işçide çalışır.
- TSB dosyası: konsol › Sistem › Entegrasyonlar › TSB kartı › Katalog ayrıntıları'ndan yükleme ya da otomatik çekme (6 saatte bir, konsoldan açılır).
  Komut satırından: `pnpm --filter @rengarenk/api katalog:yukle <dosya.xlsx>` (dosya verilmezse TSB'den en son dosya).
- Yıllar: 2006 ve sonrası TSB (güncel liste + arşiv: `katalog:yukle --arsiv`), 1985–2005 vehicle-makes-models
  (`katalog:yukle --vmm`; ODbL, avukat teyidine kadar yalnızca eski yıllar, konsoldan kapatılabilir).
  Türkiye'ye özgü eski modeller (Şahin, Toros, Anadol …) kaynaklı listeden: `katalog:yukle --yerli`.
- Kasko bedelleri okunduğu anda atılır; hiçbir tabloda ve yanıtta yoktur. Kaynaktan düşen tipler silinmez.
- Okuma uçları: `GET /catalog/makes?kategori=`, `/catalog/makes/:id/series`, `/catalog/series/:id?yil=`.

## Kasa kuşağı ve ad eşleme (Sprint 6)

- **Kasa kuşağı:** vehicle-makes-models kuşakları (kasa ve makyaj dönemine göre) bütün yıllar için saklanır. Wikidata
  nesil kodlarını (E46, Mk7, W205) ve Commons kategorisini verir; yıl yoksa İngilizce Vikipedi bilgi kutusundan
  okunur. Kuşak koda bağlanınca makyaj sırası çıkar: 0 makyajsız, 1 ilk makyaj. Seri ayrıntısı (`?yil=`) o yılın
  kuşaklarını, kodlarını ve makyaj seçeneklerini döndürür; kodsuz yıllarda TSB'nin "LCI/FL" işareti kullanılır.
  Wikidata haftada bir çekilir: `katalog:yukle --wikidata`.
- **Ad eşleme:** aynı serinin farklı yazımları (TSB "Touraeg", vehicle-makes-models "Focus CC") kurala göre önerilir;
  konsol › Sistem › Entegrasyonlar › Açık veri setleri › Ad eşleme'den onaylanınca tipler hedef seriye taşınır. Önerileri yeniden üretmek için
  `katalog:yukle --oneri`. Kayıtlar silinmez.
- TSB ayrıştırıcısının sürümü var (`TSB_PARSER`); kurallar değişince sürümü artır, aynı dosya yeniden işlenir.
- **VehiclesDB** (CC BY 4.0): motosiklet, moped, kamyon, otobüs, van (`katalog:yukle --vehiclesdb`). Atıf zorunlu:
  sitede `/veri-kaynaklari` ve alt bilgideki bağlantı, mobilde Hesabım › Veri kaynakları. Atıf metni
  `GET /catalog/attributions`.
- **Nesil fotoğrafları** (Karar 34): `katalog:yukle --commons` Commons'tan aday toplar; seçim konsol › Sistem › Entegrasyonlar ›
  Nesil fotoğrafları. Seçilen dosya SeaweedFS'e (`S3_*` ayarları) kopyalanır, `GET /catalog/images/:id` ile sunulur;
  atfı seri ayrıntısında `photo.caption`.

## Kategoriler ve alanlar (Sprint 7)

- **Ağaç (Karar 19, 23):** 14 vasıta kategorisi ve Ticari Araçlar'ın alt kategorileri ilk açılışta 1. sürümle yayına
  girer (`packages/shared/src/category-defaults.ts`). Ticari Hat & Plaka avukat görüşüne kadar kapalı. Kategori
  silinmez, kapatılır. Emlak ve İkinci el aynı yapıyla taslak olarak eklenir, yayına girene kadar kapalı kalır.
- **Şema (Karar 45):** taban şema (konum, bütçe, açıklama) kodda ve kilitli; her kategori kendi alanlarını, kurallarını
  (yayın süresi, tarife, yasal uyarı, galeri doğrulamaları, katalog kaynağı, ücretsiz ilk mesaj) ve eşleştirme
  ağırlıklarını sürümünde taşır. Talep doğrulayıcı ortak pakette (`demandSchema`); web, mobil ve API aynısını kullanır.
- **Yayın:** konsol › Katalog › Kategoriler ve alanlar'da değişiklik taslağa yazılır, web ve mobil önizlemesiyle
  kontrol edilir, "Yayına gönder" dört göz onayı ister (CATEGORY_SCHEMA; sahip veya yönetici onaylar). Onaylanan
  sürümü işçi yayına alır. Eski sürüme "Bu sürüme dön" ile yeni bir taslak açılır. Veritabanı kilidi: yayındaki sürüm
  değişmez ve silinmez, onaysız yayına girmez (RR030–RR033).
- **Uçlar:** `GET /categories` (menü), `GET /categories/:slug/schema?surum=` (alanlar, kurallar, JSON Schema). Web ana
  sayfası ve mobil menü kategorileri buradan okur; API'ye ulaşılamazsa ilk kurulumdaki listeyi gösterir.
- **Eşleştirme ayarı:** ağırlıklar ikişer artar, taslağa yazılır ve şemayla aynı onaydan geçer. Skor işlevi
  `packages/shared/src/matching.ts` (Teknik tasarım §6). Deneme alanı talep ve portföy gelince çalışır.

## Sprint 30 ve sonrası (12 Kasım – 7 Aralık 2026)

- Üyelik ve giriş (Sprint 30, Karar 18, 50): `apps/api/src/auth/signup.service.ts`; üye ol `POST /auth/register` →
  `/auth/register/verify` (bilgiler `pending_signups`'ta, şifre scrypt `auth/password.ts`), giriş `POST /auth/login`,
  Google `/auth/google/*` (`USER_AUTH_PROVIDER`), Apple `POST /auth/apple` (`APPLE_AUTH_PROVIDER`; hesap kapanınca
  `hesap.apple_kes`). Telefon kodu `POST /auth/code`; kanallar `VERIFY_CHANNELS` (WhatsApp `sms/code-sender.ts`, yedek SMS).
- WhatsApp (Karar 48, 49): bildirim kanalı `whatsapp`, kritik iletiler Meta'nın onaylı şablonlarıyla
  (`NotifyTemplate.whatsapp`, gönderici `sms/whatsapp.ts`, `WHATSAPP_PROVIDER` meta/none/console/test).
- İYS elle (Karar 49): `apps/api/src/notifications/iys.ts` (`IysKayitService.esitle`, `iysCsv`), tablolar `iys_records`,
  `iys_batches`; konsol Rıza ve çerez kayıtları › İYS'ye aktarım.
- Push: Android FCM, iPhone doğrudan Apple (`ApnsPush`, `APNS_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID`; `PlatformPush`).
- Garajım (Karar 60–64): `apps/api/src/garage/` (uçlar `/garaj/*`, `GarajAcik`; anahtar `garaj`), ortak
  `packages/shared/src/garage.ts`; tablolar `garage_vehicles`, `garage_photos`, `garage_forwards`, `garage_notices`,
  `garage_reminders`. Web `/garajim`, `/garaj-araci/[id]`; mobil `app/garaj/`, `app/garaj-araci/[id].tsx`. Rehber
  `docs/GARAJ-TEST-REHBERI.md`.
- Ajanın teknik özellik kontrolü (Karar 41, 57): `apps/api/src/catalog/teknik-ajan.service.ts` (istem
  `teknik-kontrol-v3`, tablo `catalog_spec_checks`, iş `katalog.teknik_kontrol`), web araştırması
  `ai/arastirma.provider.ts` (`AI_ARASTIRMA_PROVIDER`). Alanlar ortak `TEKNIK_GUNCEL_ALANLAR`, donanım listesi
  `packages/shared/src/donanim.ts`. Konsol uçları `/staff/catalog/teknik/*` (`.../model/:id/arastir`, ajan kontrolleri).
- Talep metninin moderasyonu (Karar 41, 42): `ModerationService.ajanTalepIcerik` (istem `talep-icerik-v1`, `kufurVar`).
- İlan yönetimi (Karar 13): `apps/api/src/moderation/listings.service.ts`, `listings.module.ts` (uçlar
  `/staff/listings/*`: liste, ayrıntı, fotoğraf, işlem, `talep/sure`, düzenle, fotoğraf kaldır,
  `kullanici/:userId/kaldir`); ortak `packages/shared/src/listings.ts`; yetkiler `ilan.yonet`, `ilan.sure`,
  `ilan.toplu_kaldir`; göç `20261207000061_ilan_yonetimi`. Konsol `/talepler-ve-portfoy`.

## Aşama 8 kalanları (Sprint 27)

- 1 yıldıza itiraz (Karar 55): `RatingAppealService` (`apps/api/src/trust/rating-appeal.service.ts`), tablo
  `rating_appeals`. Galeri: `GET /gallery/:id/ratings/low`, `POST /gallery/:id/ratings/:ratingId/appeal`. Konsol:
  `GET /staff/trust/appeals`, `POST /staff/trust/appeals/:id/decide` (Moderasyon › İtirazlar). Kabulde yıldızın işareti
  `itiraz`, sonuç olayı `yildiz.itiraz_sonuc`.
- İletişim tercihleri (Karar 29): `packages/shared/src/contact.ts` (`contactPrefsSchema`, `aranabilir`, `trSaat`);
  `PUT /me/contact`, `PATCH /me` (il, ilçe, `nameMode`). Talep sayfasında `owner.aramaSaati`. Numarayı değiştir:
  `POST /me/phone/request`, `POST /me/phone/verify` (`AuthService.requestPhoneChange`, `confirmPhoneChange`).
- Oturumlar: döndürülen jetonun oturumu `rotated = true`; yalnızca böyle bir jeton tekrar gelirse bütün oturumlar kapanır.
- Cihaz kara listesi: mobil `kurulumKimligi()` (`apps/mobile/lib/api.ts`), girişte `kurulum`; `devices.install_hash`
  (`blockHash(…, 'cihaz', …)`); konsol `POST /staff/people/kisi/:id/devices/:deviceId/block`.
- Giriş bağlantısı: `POST /staff/people/:tip/:id/login-link` (`PeopleService.sendLoginLink`), tablo `login_links`,
  şablon `hesap.giris_baglantisi` (kod `veri.kodKutu` içinde şifreli, gönderimden sonra silinir), `POST /auth/link/verify`,
  web `/giris/baglanti` → `/api/oturum/baglanti`.
- Galeri müşteri yönetimi: `packages/shared/src/gallery-care.ts` (`churnRisk`, `renewalOf`),
  `apps/api/src/people/gallery-care.service.ts`; `GET /staff/galleries/care?filtre=`, `POST /staff/people/galeri/:id/manager`;
  `galleries.manager_staff_id`. Konsol `/galeri-musterileri`.
- Kontrol paneli (Karar 44): `packages/shared/src/dashboard.ts` (`goalStatus`, `DASH_METRICS`),
  `apps/api/src/dashboard/` (`GET /staff/dashboard?donem=`, `GET /staff/dashboard/breakdown/:metrik`,
  `PUT /staff/dashboard/goals`, `POST /staff/dashboard/notes`); tablolar `monthly_goals`, `chart_notes`
  (`grafikNotu(tx, …)` fiyat ve kural değişikliğinde). Konsol `/panel`.
- Raporlar: `packages/shared/src/reports.ts`, `apps/api/src/dashboard/report.service.ts`; `GET /staff/reports/:sekme`,
  `GET /staff/reports/:sekme/export` (rapor.disa_aktar), `GET/POST/DELETE /staff/reports/views`. Konsol `/raporlar`.
- Zamanlanmış raporlar (Karar 44): `packages/shared/src/scheduled-reports.ts` (`lastSlot`, `nextSlot`, `scheduleText`,
  `BUILTIN_REPORTS`), `apps/api/src/dashboard/scheduled-report.service.ts` (işçide dakikada bir `dispatchDue`; rapor ve
  zaman başına tek gönderim `scheduled_report_runs`), PDF `report-pdf.ts` (pdfkit, Plus Jakarta Sans gömülü:
  `apps/api/assets/fonts/`, SIL OFL). Uçlar `/staff/scheduled-reports`; galeri raporunu açmak BULK_SEND onayı
  (`ApprovalExecutor.register(tür, işlev, konu)`). Konsol `/zamanlanmis-raporlar`.
- Akış düzenleyicisi (Karar 51): `packages/shared/src/notifications.ts` (`flowStepSchema`, `FLOW_CONDITIONS`, `FLOW_GOALS`,
  `flowVariables`), motor `apps/api/src/notifications/flows.ts` (`FlowService.baslat` tetikleyicide ilk iletiden sonra,
  `tick` işçide dakikada bir); tablolar `automation_flows`, `automation_runs`. Uçlar
  `PUT /staff/notifications/automations/:key/steps`, `POST /staff/notifications/automations/:key/test`. Konsol `/akislar`.
- Banner, duyuru ve vitrin (Karar 46): `packages/shared/src/content.ts` (`bannerSchema`, `bannerStatus`, `bannerMatches`),
  `apps/api/src/content/` (`GET /icerik/banner?yer=&platform=`, `POST /icerik/banner/:id/olay`, konsol `/staff/banners`,
  `PUT /staff/banners/vitrin/editor`); tablolar `banners`, `banner_stats`, `content_settings`. Web ve mobil
  `components/banner.tsx`. Konsol `/banner-ve-vitrin`.
- Ana sayfa düzeni (Karar 46): `packages/shared/src/home-layout.ts` (`HOME_SECTIONS`, `defaultHomeLayout`,
  `homeLayoutSchema`, `homeLayoutChanges`), `apps/api/src/content/home.service.ts` (`GET /icerik/anasayfa?platform=`,
  konsol `/staff/home-layout`), tablo `home_layout_versions`. Web `app/(site)/ana-duzen.tsx` ve `ana-bolumler.tsx`,
  mobil `components/ana-bolumler.tsx`. Konsol `/ana-sayfa-duzeni`. Aranan modeller `dashboard/aranan-modeller.ts`.
- Kuponlar (Karar 40, 51): `packages/shared/src/coupons.ts` (`couponSchema`, `couponStatus`, `couponDiscount`,
  `COUPON_MAX_PERCENT`), `apps/api/src/payments/coupon.service.ts` (`resolve`, `apply`, `redeem` ödemede aynı işlemde;
  COUPON onay yürütücüsü); uçlar `POST /orders/kupon`, siparişte ve abonelikte `kupon`, konsol `/staff/coupons`;
  tablolar `coupons`, `coupon_redemptions`, `orders.coupon_id/discount_kurus`, `campaigns.coupon_id`.
- A/B testleri: `packages/shared/src/experiments.ts` (`armOf`, `abTest`, `abSummary`), sonuçlar
  `apps/api/src/dashboard/experiments.service.ts` (Raporlar › Deneyler, çalışan uyarısı `deney`); kampanya ve bannerda
  `variant_b`, `banner_stats.arm`; `POST /staff/banners/:id/ab/:kol`. Ziyaretçi kolu web `localStorage.rr_z`, mobil ayrı
  rastgele kimlik (`ziyaretciKimligi`).
- Arayüz deneyleri (Karar 44): `UI_EXPERIMENTS` (`packages/shared/src/flags.ts`), `apps/api/src/flags/ui-experiments.ts`
  (`uiDeneySenkron` anahtar değişikliğiyle aynı işlemde, `uiDeneyOlayi`, `uiDeneySonuc`); uçlar `POST /flags/deney/:anahtar`,
  `POST /staff/flags/:anahtar/deney/:kol`. Tablolar `ui_experiment_runs`, `ui_experiment_events`. Web
  `components/sihirbaz/deney.tsx` (bütçe adımı kolu, kaydırıcı, olaylar).
- Fiyat deneyleri (Karar 56): `packages/shared/src/price-experiments.ts`, `meanTest` (`experiments.ts`),
  `apps/api/src/pricing/price-experiments.service.ts` (`PriceExperimentsModule`; onay yürütücüsü
  `PRICE_CHANGE:price_experiment`); kullanıcıya göre fiyat `PricingService.bookFor(userId, kaydet)`; uçlar
  `/staff/pricing/experiments` (`:id/stop`, `:id/propose`), `GET /orders/fiyatlar`. Tablolar `price_experiments`,
  `price_experiment_exposures`. Konsol Kurallar ve fiyatlar › Fiyat deneyleri, Raporlar › Deneyler.
- Reklam ölçümü (Karar 35): `packages/shared/src/ads.ts` (`AD_EVENTS`, `adEventId`, `touchFromUrl`, `kanalOf`),
  `apps/api/src/ads/` (`AdsService.temas/olay/gonder/harcamaCek/rapor`, ağlar `ad-networks.ts`); olay işlemle aynı
  veritabanı işleminde `ads.olay(tx, kullanıcı, ad, { ref, platform })`. Uçlar `POST /me/temas`, `GET/PUT
  /me/reklam-olcum`. Tablolar `user_attributions`, `ad_events`, `ad_spend`, `ad_network_status`. Web `lib/olcum.ts`
  (temas, Pixel ve Google etiketi yalnızca izinle, `olcumOlayi`), `components/olcum.tsx`. Sağlayıcı `META_PROVIDER`
  (`none`, `fake`, `capi` + `META_PIXEL_ID`, `META_CAPI_TOKEN`, `META_AD_ACCOUNT`), `GOOGLE_ADS_PROVIDER` (`none`, `fake`);
  web `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_GOOGLE_TAG_ID` (yerelde boş: dış betik yüklenmez).
- Web analitiği ve arama günlüğü: `apps/api/src/analytics/` (`AnalyticsService.ziyaret/arama/aktar/ziyaretci/aramalar`);
  uçlar `POST /analitik/ziyaret` (web `sayfaGoruntulendi`), `POST /talepler/arama` (web `talepler/arama-bildir.tsx`,
  mobil `app/talepler.tsx`). Çerez yok; ziyaretçi günlük tuzla özetlenir ve Redis'te sayılır, işçi beş dakikada bir
  `web_traffic_daily` ve `search_log_daily` tablolarına yazar (kişisel veri yok). Raporlar › Huni ve En çok talep edilenler.
- Sözleşme e-postası (Karar 39): `apps/api/src/payments/contract-mail.service.ts` (işçide `odeme.alindi` →
  `odeme-sozlesme`), PDF `apps/api/src/common/document-pdf.ts` (sürümlü yasal metnin basit Markdown'ı). Yalnızca web
  siparişi; `orders.contract_sent_at`, `contract_note`.
- Rozet eşikleri (Karar 55, 56): fiyat listesinde `rozetler` (`BadgeThresholds`, `badgeRulesOf`; eski listede başlangıç
  değerleri); `TrustService.kurallar()`, `badgesOf(f, kurallar)`. Konsol Kurallar ve fiyatlar › Rozet eşikleri.
- Nesil fotoğrafı makyaj ve plaka (Karar 34): `catalog_images.facelift/edited/original_key/blur_areas`, seçim
  `POST /staff/catalog/images/:id/select { makyaj }`, `.../blur { alanlar }`, `.../unblur`; görüntü işleme `sharp`.
  Gösterimde `makyajFoto` (`apps/api/src/catalog/photo-pick.ts`).
- Galeri fotoğrafı temsilî görsel (Karar 34): `catalog_images.origin` (`commons` | `galeri`), `portfolio_photo_id`,
  `portfolio_vehicle_id`, `gallery_account_id`; adaylar `CatalogImageService.galleryCandidates` (Commons kontrolüyle),
  seçim `select { makyaj, alanlar | plakaYok }`; izin kalkınca `galeriFotoGeriCek(tx, …)` (`catalog/galeri-foto.ts`).
  Nesilde fotoğraf yoksa `nesilFoto` en yakın neslin fotoğrafını `nesil: 'onceki' | 'sonraki'` ile döndürür.
- Araç favorisi: `vehicle_favorites`, `PortfolioService.favoriEkle/favoriCikar/favoriMi/favoriler`; web
  `arac/[no]/arac-istemci.tsx` (`AracFavori`), `favoriler/araclar.tsx`; mobil `app/arac/[no].tsx`, `app/favoriler.tsx`.
- Fotoğraf kopya tespiti: `portfolio/photo-hash.ts` (`photoHash`, `PHOTO_HASH_DISTANCE`), `portfolio_photos.phash`;
  şikâyet nedeni `kopya_foto` (kural).
- Komşu il: `packages/shared/src/il-komsulari.ts` (`ilKomsulari`), kategori şemasında `konumKapsami` (`il` | `komsu`),
  `konumKomsulari(fields)`; konsol Eşleştirme ayarı › Sert koşullar.
- Taleplerim istatistikleri: `GET /demands/mine` → `istatistik` (görüntülenme `demands.view_count`, favori, sohbet,
  etkin eşleşme); görüntülenme `POST /talepler/:no/goruntu` (sahibi ve 24 saat içinde tekrar sayılmaz).
- Kampanyalar ve segmentler (Karar 49, 51): `packages/shared/src/campaigns.ts`, `apps/api/src/campaigns/`
  (`SegmentService.preview/reach`, `CampaignService.estimate/create/dispatchDue`, işçide dakikada bir); uçlar
  `/staff/segments`, `/staff/campaigns`; bildirimlerde `campaign_id`. Konsol `/segmentler`, `/kampanyalar`.
- Açılış sayfaları (Karar 46): `packages/shared/src/landing.ts`, `apps/api/src/landing/`; herkese açık
  `GET /acilis/:slug`, `POST /acilis/:slug/olay`; konsol `/staff/landing`. Web `app/(site)/[...yok]/page.tsx` kök
  adresteki yayında sayfayı `components/acilis.tsx` ile çizer. Konsol `/acilis-sayfalari`.
- Kurallar ve fiyatlar: `packages/shared/src/pricing.ts` (`PriceBook`, `DEFAULT_PRICE_BOOK`, `plansOf`, `priceChanges`),
  `apps/api/src/pricing/` (`PricingService.current()/plans()/productTl()`, küresel modül; işçide PRICE_CHANGE yürütücüsü).
  `galleryAccess`, `planNetKurus`, `memberLimit` isteğe bağlı paket tablosu alır; API'de her zaman
  `await pricing.plans()` verilir. Uçlar: `GET/POST /staff/pricing`, `POST /staff/pricing/:id/cancel`, `GET /fiyatlar`.

## Kullanıcı tarafı yapay zekâ (Sprint 26)

- Talep asistanı: `parseDemandText` (`packages/shared/src/assistant.ts`), `DemandAssistant`
  (`apps/api/src/demands/demand-assistant.ts`), `POST /demands/:id/asistan`; `GET /demands/:id` içinde `asistan`.
- İlk mesaj taslağı: `FirstMessageDraft`, `POST /talepler/:no/mesaj/taslak { hesap?, aracId?, sira? }`.
- Mesaj güvenliği: `MessageSafety` (işçi: `mesaj.ilk`, `mesaj.geldi`), kalıplar `SAFETY_PREFILTER`, `SAFETY_RISK`.
- Toplu yükleme yardımı: `BulkAssist` (`apps/api/src/portfolio/bulk-assist.ts`); önizlemede `asistan` ve `bilgiler`.
- Destek sohbeti: `POST /support/tickets/oneri` (`SupportAgent.hemenYanit`).
- Yapay zekâ çıktısı her zaman doğrulanır (şema, katalog, `scanMessage`); okunamazsa ya da kurala takılırsa kural metni
  kullanılır. Testte `FakeAiProvider.yanit` ile sağlayıcının kurala aykırı yanıtı denenir.

## Ajanın işleri (Sprint 25)

- Talep metni: `scanDemandText`, `hideDemandText` (`packages/shared/src/moderation.ts`); herkese açık çıktıda gizleme,
  `ModerationService.ajanTalepKontrolu` (işçi: `talep.yayinlandi`, `talep.guncellendi`).
- Destek: `apps/api/src/support/support-agent.ts` (`SupportAgent.isle`, işçi: `destek.acildi`); eşik `AGENT_SUPPORT`.
- Spam: `ModerationService.ajanSpamKontrolu` (işçi: `mesaj.ilk`, `sikayet.acildi`); eşikler `AGENT_SPAM`.
- SMS yedeğe geçiş: `FailoverSmsSender` `onFailover` → ajan akışı. Ana ölçü: `StaffAlertService.anaOlcu`.
- Ajanın yeni işlem türleri (`AGENT_ACTION_KINDS`): `talep_duzeltme`, `destek_yanit`, `spam_kisit` geri alınır; `sms_yedek`.

## Çalışan uyarıları (Sprint 24)

- Kurallar `packages/shared/src/staff-alerts.ts` (`STAFF_ALERT_RULES`), servis `apps/api/src/staff-alerts/`. Olaylar
  (`STAFF_ALERT_EVENTS`) işçide uyarıya çevrilir; saatte bir `StaffAlertService.denetle()` (KVKK 7 gün, imha onayı,
  VERBİS, ödeme hatası oranı, ajanın geri alınan işlemleri), 30 saniyede bir `teslim()` (şirket e-postası).
- Sahip her uyarıyı alır; diğer alıcılar kuralın yetkisi ya da rolüyle belirlenir. Kritik uyarı kapatılamaz. Uyarı metnine
  kişisel veri yazılmaz (e-posta Google Workspace'e gider). Yeni kural eklerken olay eşlemesine (`onEvent`) ve teste ekle.
- **Konsol:** `GET /staff/alerts` (kendi uyarıların), `POST /staff/alerts/read` (`{ ids }` ya da `{ hepsi: true }`),
  `GET /staff/alerts/rules`, `POST /staff/alerts/rules/:kural` (yalnızca Sahip); `/staff/me` içinde `unreadAlerts`.
  Ekranlar: üst çubukta "Uyarı N", `/uyarilar`, Büyüme › `/zamanlanmis-raporlar`.

## Rengarenk Ajanı ve yapay zekâ (Sprint 23)

- **Ağ geçidi:** `apps/api/src/ai/` (`AiGateway.run`): maskeleme (`maskPii`, `packages/shared/src/agent.ts`), görev
  anahtarı, aylık sınır, çağrı kaydı (`ai_calls`). Sağlayıcı `AI_PROVIDER`: `none` (çağrı yok, kural metni), `fake` (yerel),
  `vertex` (`VERTEX_SERVICE_ACCOUNT` base64 JSON, `VERTEX_LOCATION`).
- **Ajan:** `apps/api/src/agent/` (`AgentService`: `calisiyor`, `kaydet`, `undo`, `oneriUret`, `ozet`; `AgentAsk`).
  Yeni bir ajan işlemi eklerken değişiklikle aynı işlemde `agent.kaydet(tx, …)` çağır, türü `AGENT_ACTION_KINDS`'e ve
  `agent_actions_kind_check` kısıtına ekle; geri alınabiliyorsa `AgentService.undo`'ya dalını yaz.
- **Konsol:** `GET /staff/agent`, `POST /staff/agent/run` (`sistem.ayarla`), `POST /staff/agent/actions/:id/undo`,
  `POST /staff/agent/ask`; `GET /staff/ai`, `POST /staff/ai/limit` (yalnızca Sahip), `POST /staff/ai/tasks/:gorev`.

## Saklama, imha ve ihlal (Sprint 22)

- **Konsol:** `GET /staff/retention` (süreler, sıradaki dönem listesi, VERBİS), `POST /staff/retention/:id/approve`
  (yalnızca Sahip), `GET /staff/retention/:id/report` (tutanak); `GET/POST /staff/breach`,
  `POST /staff/breach/:id/steps/:adim`, `POST /staff/breach/:id/close`; `GET/POST /staff/official`,
  `POST /staff/official/:id/document` (PDF ya da görsel, ham gövde), `POST /staff/official/:id/give`,
  `POST /staff/official/:id/reply`.
- İşçi: günde bir sayım (`RetentionService.countDue`), saatte bir günü gelmiş onaylı imha (`runDue`) ve süresi dolan veri
  kopyası dosyalarının silinmesi. Kurallar `packages/shared/src/retention.ts`.
- İşlem kaydındaki IP dönem anahtarıyla şifreli (`AuditService.ips`, `apps/api/src/audit/ip-vault.ts`); 2 yıl sonra
  anahtar imha edilir, konsolda "imha edildi" görünür.

## KVKK araçları (Sprint 21)

- **Hesap kapatma:** `GET /me/close` (ne olacağı, iade önerisi, engel), `POST /me/close` (`{ challengeId, code, neden? }`).
  Kişisel veri anonimleşir; iade yalnızca ajanın açtığı REFUND isteğidir, Sahip onaylar (`RefundsService.closureQuote`).

- **Kullanıcı:** `POST /me/data-exports` (`{ challengeId, code }` kişinin kendi numarasına `/auth/otp/request` ile alınan
  kod), `GET /me/data-exports`, `GET /me/data-exports/:id/download`; `POST /me/kvkk` (`{ tur, metin, challengeId, code }`),
  `GET /me/kvkk`; `GET /me/blocks`, `DELETE /me/blocks/:hesap`.
- **Konsol:** `GET/POST /staff/kvkk`, `GET /staff/kvkk/:id`, `POST /staff/kvkk/:id/reply` (`{ metin, okudum: true }`,
  `kvkk.yanitla` tam); `GET /staff/consents/overview`, `GET /staff/consents?q=`.
- İşçi `veri.indirme_istendi` olayında kopyayı hazırlar (`veri-indirme/<id>.json`). Kurallar `packages/shared/src/kvkk.ts`.

## Destek (Sprint 20)

- **Kullanıcı:** `POST /support/tickets` (`{ konu, referans?, metin }`), `GET /support/tickets`, `GET /support/tickets/:no`,
  `POST …/:no/messages`, `POST …/:no/rating` (`{ puan }`). Web `/yardim` ve `/destek`, mobil `app/yardim.tsx` ve
  `app/destek/[no].tsx`.
- **Konsol:** `GET /staff/support/tickets[/:id]`, `POST …/:id/reply` (`{ metin, coz? }`), `POST …/:id/resolve`; izin
  `destek.yanitla`.
- **E-posta:** `POST /destek/eposta` (`{ kimden, konu, metin }`, `x-rr-eposta-imza` = `EPOSTA_WEBHOOK_SECRET` ile HMAC).
  Konu satırında `D-12345` varsa o talebe eklenir. Kurallar ve sık sorulanlar `packages/shared/src/support.ts`.

## Kullanıcı ve galeri kartı, kara liste (Sprint 19)

- **Konsol:** `GET /staff/people?q=&tur=`, `GET /staff/people/:tip/:id` (`tip`: `kisi` | `galeri`), `POST …/reveal`
  (`{ gerekce }`), `…/action` (`{ karar: uyari|aski|engel, gerekce }`), `…/grant` (`{ tur, adet, gerekce }`),
  `…/sessions/revoke`, `…/notes`; kara liste `GET/POST /staff/blocklist`, `DELETE /staff/blocklist/:id`.
- Kart görmek `kisisel_veri.gor` (maskeli de yeter), hak tanımlamak `hak.tanimla`, kara liste `sikayet.coz`. Servis
  `apps/api/src/people/`, kurallar `packages/shared/src/people.ts`, kara liste özeti `apps/api/src/moderation/blocklist.ts`.

## Moderasyon (Sprint 18)

- **Kullanıcı:** `POST /reports` (`{ hedef: mesaj|talep|arac, id, neden, aciklama? }`; mesajda mesaj kimliği, talep ve
  araçta numara), `GET /moderation/decisions/:id`, `POST /moderation/decisions/:id/appeal` (`{ metin }`).
- **Konsol:** `/staff/moderation/reports[/:id][/decide]`, `/appeals[/:id/decide]`, `/filters[/:key]`, `/words[/:kelime]`.
  Görmek ve uyarı/gizle/red `sikayet.coz`, askı `hesap.askiya_al`, kalıcı engelleme önerisi `hesap.kalici_engelle`
  (onay kuyruğunda PERMANENT_BAN; işçi yürütür).
- **İşçi:** `mesaj.uyari` olayında ajan kontrolü (kapora ve IBAN/ödeme isteği). Kurallar `packages/shared/src/moderation.ts`,
  servis `apps/api/src/moderation/`. Şikâyet, itiraz ve yaptırım kayıtları silinmez.

## Bildirimler (Sprint 17)

- **Katman:** `apps/api/src/notifications/`; şablonlar ve konular `packages/shared/src/notifications.ts`. Olaylar işçide
  bildirime çevrilir (`notification-events.ts`), teslimi işçi 5 saniyede bir yapar (`delivery.service.ts`). Yerelde
  e-postalar Mailpit'e düşer (http://localhost:8025), push sahte, WhatsApp bildirimleri yalnızca günlüğe şablon adıyla
  yazılır (`WHATSAPP_PROVIDER=console`). Kritik iletiler (talebin son günü, ödeme alınamadı) WhatsApp'tan; kampanya
  yalnızca e-posta ve bildirimle.
- **Uçlar:** `GET /notifications`, `GET /notifications/unread`, `POST /notifications/read`, `GET/PUT /me/notification-preferences`,
  `POST/DELETE /me/push-tokens`, `POST /me/email`, `POST /eposta/dogrula`, `POST /iletisim/ayril`, e-posta sunucusu
  geri bildirimi `POST /eposta/geri-bildirim` (`x-rr-eposta-imza` = `EPOSTA_WEBHOOK_SECRET` ile HMAC).
- **Sağlayıcılar:** `EMAIL_PROVIDER` (`none` | `smtp` | `memory`), `PUSH_PROVIDER` (`none` | `fcm` hizmet hesabıyla
  `FCM_SERVICE_ACCOUNT` | `fake`), `IYS_PROVIDER` (`none` | `fake`). Ticari e-posta `EPOSTA_ISINMA_BASLANGIC` tarihinden bir hafta sonra başlar.
- **Konsol › Büyüme:** Şablonlar (`/staff/notifications/templates`), Bildirim merkezi (`/center`, ticari gönderim
  `POST /commercial`), Teslim raporu (`/report`), Otomatik akışlar (`/automations`). Görmek `rapor.gor`, şablon ve akış
  değiştirmek `kampanya.hazirla`, ticari gönderimi durdurmak `sistem.ayarla` ister. Şablonun yeni sürümü bir dakika
  içinde gönderimlere yansır.
- **İşçi:** her gün 09.00'dan sonra kayıtlı arama özeti, 09.30'dan sonra zamanlı akışlar; saatte bir e-posta itibarı
  denetimi (sınır aşılırsa ticari e-posta durur, konsoldan yeniden başlatılır).

## İadeler (Sprint 16)

- **Konsol:** `GET /staff/refunds/quote/:siparisId`, `POST /staff/refunds` (`{ siparis, tutarKurus, neden }`, izin `iade`
  öneri), `GET /staff/refunds`; onay `POST /staff/approvals/:id/approve` (`{ tutarKurus }` yalnızca düşürmek için).
- **İade yürütücü:** ayrı süreç `node dist/refund-executor.js` (`IADE_YURUTUCU=1`, `REFUND_PROVIDER`, `IADE_PAYTR_*`
  yalnızca `.env.iade`'de). Geliştirmede: `IADE_YURUTUCU=1 pnpm --filter @rengarenk/api dev:iade`.

## Galeri abonelikleri ve mağaza ödemeleri (Sprint 15)

- **Abonelik uçları:** `GET /gallery/:id/subscription`, `POST …/checkout` (`{ plan, donem, eposta, onay }`),
  `POST …/pay` (bekleyen yenileme), `PATCH …/next` (sonraki dönem), `POST …/cancel` (`{ iptal }`); kart sayfası
  `GET /odeme/kart/:no` (PayTR'de kart formu doğrudan PayTR'ye gider; sahte sağlayıcıda sahte sayfaya yönlenir).
- **İşçi:** dönem sonu yenileme ve 3 gün yeniden deneme, hatırlatma, aylık hak döngüsü, kart adı (`abonelik.kart_kaydedildi`).
- **Mağaza:** `POST /store/intents`, RevenueCat bildirimi `POST /odeme/magaza` (Authorization = `REVENUECAT_WEBHOOK_AUTH`),
  geliştirmede `POST /store/fake-purchase`. `STORE_PROVIDER`: `none` | `revenuecat` | `fake`. Ürün kimlikleri `rr_<ürün>`
  (ör. `rr_ek_talep`), App Store Connect ve Google Play Console'da tüketilebilir ürün olarak.
- **Konsol:** `GET /staff/payments` (izin `rapor.gor`), sayfa `/odemeler`.

## Web ödemeleri (Sprint 14)

- **Uçlar:** `GET /orders/overview`, `POST /orders` (`{ kalemler, fatura, onay }`), `GET /orders/:no`,
  `GET /orders/:id/invoice`, `GET /orders/:id/contract`; PayTR bildirimi `POST /odeme/bildirim` (yanıt düz "OK").
- **Sağlayıcı:** `PAYMENT_PROVIDER` — `none` (canlıda sözleşmeye kadar), `paytr` (`PAYTR_MERCHANT_ID/KEY/SALT`,
  `PAYTR_TEST_MODE`), `fake` (geliştirme: `/odeme/sahte/:no` sayfası PayTR'yle aynı biçimde bildirim gönderir).
  PayTR panelinde bildirim adresi `https://<api>/odeme/bildirim` olarak tanımlanır.
- **e-Arşiv:** `EARSIV_PROVIDER` — `none`, `fake` (sahte PDF) ya da `nilvera` (`NILVERA_ORTAM` test/canli,
  `NILVERA_API_KEY`, `NILVERA_EARSIV_SERI`, `NILVERA_EFATURA_SERI`; alıcı e-Fatura mükellefiyse e-Fatura). İşçi
  `odeme.alindi` olayında keser.

## Yıldız, rozetler, takip (Sprint 13)

- **Uçlar:** `GET/POST /conversations/:id/rating` (`{ yildiz }`), `GET /ratings/pending`, `GET /gallery/:hesap/trust`,
  `GET/PUT/DELETE /galeriler/:slug/takip`, `PATCH /gallery/:hesap/members/:kişi/limit` (`{ gunlukSinir }`), konsol
  `GET /staff/trust/overview`. Kurallar `packages/shared/src/ratings.ts`, hesaplama `apps/api/src/trust/`.
- İşçi her gece satıcı göstergelerini ve rozetleri yeniler, takip özetini yazar.

## Mesajlaşma (Sprint 12)

- **İlk mesaj:** `GET/POST /talepler/:no/mesaj` (durum, kalan hak; gönderim `{ metin, hesap?, aracId? }`),
  `POST /araclar/:no/mesaj` (alıcıdan galeriye). Sohbet: `GET /conversations`, `GET /conversations/unread`,
  `GET /conversations/:id`, `POST …/messages`, `…/decline`, `…/share-phone`, `POST/DELETE …/block`, `…/read`.
- **Anlık iletim:** `ws://…/ws`; bağlanınca `{"tip":"giris","jeton":"<erişim jetonu>"}` gönderilir, sunucu sohbet
  değişince `{"tip":"sohbet","id":"…"}` yollar. Birden çok API sürecinde Redis yayınıyla dağıtılır.
- **Şifreleme:** mesaj gövdesi `MESSAGE_SECRET_KEY` ile (AES-256-GCM); canlıda zorunlu, değiştirilirse eski mesajlar
  açılamaz. Geliştirmede boşsa `JWT_SECRET`'ten türetilir.

## Eşleştirme (Sprint 11)

- **Skor:** `evaluateMatch` (`packages/shared/src/matching.ts`); motor `apps/api/src/matching/`. Talep ve araç olaylarında
  işçi yeniden skorlar; OpenSearch'te `<önek>_portfoy` (araçlar) ve `<önek>_talep_sorgu` (talep sorguları, percolator).
- **Uçlar:** `GET /gallery/:hesap/matches` (`?arac=`), `POST …/matches/seen`, `GET /me/matches` (ana sayfa),
  `GET /araclar/:no/uyum` (girişli alıcı), konsol `POST /staff/categories/:id/matching/simulate`.
- Yerelde eşleşme işçide hesaplanır: `pnpm --filter @rengarenk/api dev:worker` açılışta indeksleri kurar ve bütün
  yayındaki talepleri skorlar.

## Galeri portföyü (Sprint 10)

- **Panel:** `/gallery/:hesap/portfolio` (liste, ekle, `PUT :id`, `photos`, `report?tarih=`, `submit`, `passivate`,
  `activate`, `sold`, `template`, `bulk?onizle=1`, `bulk`, `api-keys`). Herkese açık: `GET /araclar/:no`,
  `/araclar/:no/iletisim` (girişli), `/portfoy/fotolar/:id`, `/galeriler/:slug/araclar`.
- **EİDS:** `EIDS_PROVIDER` — `none` (varsayılan, canlı) araç doğrulama bekler ve görünmez; `fake` yerel ve test içindir:
  "0" ile biten plaka reddedilir, "9" ile biten bekler. İşçi `portfoy.eids_istendi` olayında ve 5 dakikada bir sorar.
- **Entegrasyon (Kurumsal):** `Authorization: Bearer rgk_…` ile `GET/PUT /entegrasyon/v1/araclar/:stokNo`,
  `POST …/satildi`, `POST …/pasif`.

## Galeri hesapları (Sprint 9)

- **Başvuru:** web `/kurumsal-basvuru`, mobilde Hesabım › Kurumsal hesap başvurusu. Uçlar `/gallery-applications/me`
  (taslak, `documents/:tür` ham gövdeyle belge, `verify-authority`, `submit`). Kontroller işçide `galeri.basvuru_alindi`
  olayıyla çalışır.
- **Doğrulama sağlayıcısı:** `GALLERY_VERIFY_PROVIDER` — `none` (varsayılan, canlı) her başvuruyu insana bırakır;
  `fake` yerel ve test içindir: "0" ile başlayan yetki belgesi bulunamaz, "9" ile biten uyarı verir.
- **Konsol:** Galeri başvuruları (`galeri_basvuru.onayla` izni). **Galeri:** web `/galeri-paneli`, mobil Galeri paneli,
  herkese açık profil `/galeri/:slug` (API `GET /galeriler/:slug`).

## Talepler, liste ve arama (Sprint 8)

- **Sihirbaz:** web `/talep-olustur`, mobilde "Talep oluştur". Alanlar kategorinin yayındaki şemasından gelir; taslak
  her değişiklikte kaydedilir. İlk talep telefon numarası başına ücretsiz; sonrası ödeme modülüyle satın alınacak.
- **Yaşam döngüsü:** Taslak → Yayında ⇄ Pasif → Tamamlandı / Kapatıldı. Uçlar `/demands` (sahip) ve
  `GET /talepler/:no` (herkese açık; telefon izinliyse ve girişli kullanıcıya). İşçi süresi dolanı pasife alır, 7/3/1
  gün kala `talep.suresi_doluyor` olayı yazar.
- **Arama:** `GET /talepler?kategori=&marka=&seri=&makyaj=&paket=&yilMin=&yilMax=&butceMin=&butceMax=&il=&telefon=1&q=&sira=`.
  OpenSearch (`OPENSEARCH_URL`, indeks öneki `OPENSEARCH_PREFIX`, varsayılan `rr`); indeks işçide güncellenir, açılışta
  ve her gece veritabanıyla eşitlenir. Testler `rrtest_` önekini kullanır; yerelde `pnpm infra:up` OpenSearch'ü açar.
- **İl ve ilçe:** `packages/shared/src/iller.ts` (81 il, 973 ilçe; kaynağı dosyada).
- **Favoriler ve kayıtlı aramalar:** `PUT/DELETE /favorites/:no`, `GET /favorites`; `GET/POST /saved-searches`,
  `PATCH/DELETE /saved-searches/:id` (en fazla 10; bildirim `anlik`/`gunluk`/`kapali`; `gordum: true` "yeni" sayacını
  sıfırlar). Web `/favoriler`, mobilde Hesabım › Favoriler ve aramalar. Bildirimlerin iletimi Aşama 7'de.
- **Ana sayfa:** `GET /talepler/vitrin?boyut=17` (karışık sıra, fotoğraflı talepler önce) ve son talepler
  (`/talepler?sira=yeni`). Talep kartlarındaki temsilî fotoğraf arama belgesindeki `foto` alanından gelir; yeni alan
  işçinin ilk turunda ya da gece eşitlemesinde indekse yazılır.

## Canlıya alma

Ayrıntılı el kitabı ve bu bilgisayarda canlı provası: [deploy/README.md](deploy/README.md).

`deploy/` klasörü sunucuda `/srv/rengarenk` altına kopyalanır, `.env.prod` yalnızca sunucuda oluşturulur (SOPS ile
şifreli kopyası henüz yok). Sürüm, kaynak arşivi sunucuya kopyalanıp imajlar sunucuda derlenerek kurulur
(sahip kararı, 19 Kasım 2026); `.github/workflows/deploy.yml` kullanılmaz. Adımlar `deploy/README.md` › Sürüm kurma.
