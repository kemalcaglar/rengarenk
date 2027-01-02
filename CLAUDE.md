# Rengarenk · Claude için proje notları

Tersine ilan pazaryeri (vasıta): alıcı aradığı aracı talep olarak yayınlar, uygun aracı olan
galeriler ve bireysel satıcılar ona yazar. Platform araç satışına aracılık etmez, yalnızca kendi
hizmetleri (ek talep hakkı, ilk mesaj hakkı, vitrin, galeri aboneliği) için ücret alır.

- Sahibi ve tek geliştiricisi Kemal (GitHub: kemalcaglar). Kullanıcıyla **Türkçe** konuş; sade
  anlat, gereksiz jargon kullanma. Arayüz metinleri, commit mesajları ve README Türkçedir.
- Ürün kararları, teknik tasarım, plan ve tasarımlar `docs/` altında (önce `docs/README.md`).
  Bir konuda karar ararken `docs/kapsam/01-urun-kapsami.md` (Karar 01–64) ve
  `docs/kapsam/02-teknik-tasarim.md` dosyalarına bak; tahmin etme.

## Değişmez kurallar

1. **Sahibine sorulmadan hiçbir zaman iade yapılmaz.** Sahibin sözü: "bana sorulmadan sistemde
   hiç bir zaman iade yapılmasın". Veritabanındaki iade kilidi (`rr_refund_guard`,
   `rr_approval_immutable` tetikleyicileri; hata kodları RR001, RR010–RR015, RR020) hiçbir
   gerekçeyle gevşetilmez, atlatılmaz ya da test için kapatılmaz. İade akışına dokunan her
   değişiklik için önce sahibe sor. Ayrıntı: Teknik tasarım bölüm 7.
2. **GitHub yalnızca bu bilgisayardan.** claude.ai GitHub bağlantısı veya başka bir hesap
   erişimi kurulmaz. Commit atabilirsin; `git push`, etiket (`v*`, canlıya dağıtımı başlatır) ve
   uzak depoyu değiştiren her şey için önce sahibe sor. Commit kimliği
   `kemalcaglar <caglarkemalofficial@gmail.com>` (depo ayarında tanımlı).
3. **Barındırma AWS Frankfurt'ta, kişisel veri korunarak** (Karar 37; 11 Kasım 2026'da Radore'den GCP'ye, 12 Kasım'da
   AWS'ye değişti). Sistemin tamamı AWS `eu-central-1` (Lightsail, yapay zekâ Bedrock); yurt dışına aktarım KVKK standart sözleşmesiyle ve Kurum'a bildirimle, bu
   olmadan canlıya gerçek kullanıcı verisi girmez. Yapay zekâ isteklerinde maskeleme sürer, test ortamına canlı veri
   kopyalanmaz. Kişisel veri içeren her şema alanı `/// @pii` ile etiketlenir.
4. `audit_log` ve `entitlement_ledger` yalnızca ekleme yapılan tablolardır (tetikleyiciyle
   korunur). Güncelleme veya silme ekleme.
5. İşlem kaydı ve outbox olayı, değişiklikle **aynı veritabanı işleminde** yazılır.
6. Gerçek sırlar (API anahtarları, `.env`, `.env.prod`) depoya yazılmaz. Canlı sırlar SOPS ile
   şifreli tutulur.
7. Kapsam: kararların tamamı (Karar 01–64) ilk sürümde (Karar 15). Kapsamı kendiliğinden daraltma; yarım
   özellikler özellik anahtarının arkasında ana dala girer.
8. Günlüklere telefon, SMS kodu, jeton, çerez ve yetki başlığı yazılmaz (pino maskeleri
   `apps/api/src/observability/logging.ts`). Yeni hassas alan eklersen maskeye de ekle.

## Yapı ve yığın

```
apps/api      NestJS 12 (saf ESM) + Fastify · API (:4000, /docs) ve arka plan işçisi (worker.ts)
apps/web      Next.js 16, React 19 · :3000
apps/admin    Next.js · yönetim konsolu :3001 (şimdilik giriş yer tutucusu)
apps/mobile   Expo 58, React Native 0.88, expo-router
packages/db   Prisma 7 (prisma-client üretici, adapter-pg, prisma.config.ts), göçler, seed
packages/shared  zod şemaları, telefon yardımcıları, 14 kategori, renkler (tokens.ts)
deploy/       Canlı: Docker Compose + Caddy, SeaweedFS ayarı, .env.prod örneği
```

pnpm 10 + Turborepo, TypeScript 6, zod 4, vitest 5 (unplugin-swc), Biome 2 (lint ve biçim).
Kuyruk: pg-boss (PostgreSQL'de, RabbitMQ yok). Dosyalar: SeaweedFS S3 (:8333, MinIO değil).
Önbellek ve hız sınırı: Redis. Arama: OpenSearch. Yerel e-posta: Mailpit (:8025).

## Komutlar (Windows, PowerShell, depo kökü)

```powershell
pnpm infra:up      # Docker Desktop açık olmalı: PostgreSQL (:5433), Redis, OpenSearch, SeaweedFS, Mailpit
pnpm db:migrate    # göç üret ve uygula
pnpm db:seed
pnpm dev           # tüm uygulamalar
pnpm --filter @rengarenk/api dev:worker   # outbox aktarıcısı
pnpm lint; pnpm typecheck; pnpm test      # commit öncesi üçü de temiz olmalı
pnpm format        # Biome ile biçimlendir
```

- API testleri gerçek veritabanı ister: `rengarenk_test` (Docker ilk kurulumda oluşturur) ve
  Redis 15 numaralı veritabanı. `apps/api/test/setup.ts` şemayı her çalıştırmada sıfırlar.
- CI (`.github/workflows/ci.yml`): kurulum, lint, build, typecheck, test. `deploy.yml` (kullanılmıyor: imajlar sunucuda derlenir) yalnızca
  `v*` etiketiyle ya da elle çalışır.

## Bu bilgisayardaki tuzaklar

- Docker'daki PostgreSQL **5433** portunda; 5432'de bilgisayarda kurulu başka bir PostgreSQL var.
  "rengarenk rolü mevcut değil" hatası yanlış porta bağlanıldığını gösterir.
- `corepack enable` EPERM verebilir; pnpm kurulu olduğu için zararsız.
- Git ayarları: `core.autocrlf=false`, `core.filemode=false`. Satır sonları LF kalmalı.
- İlk göç (`packages/db/prisma/migrations/20261109000000_init`) elle yazıldı ve Prisma'nın
  ifade edemediği tetikleyicileri içerir. Prisma bir "düzeltme" göçü önerirse içinde
  tetikleyicileri silen bir şey olmadığını kontrol et.
- `compose.prod.yml` ile yerel `docker-compose.yml` aynı proje adını (`rengarenk`) taşır. Canlı yapılandırmayı
  bu bilgisayarda yalnızca `deploy/prova/compose.prova.yml` ile çalıştır (proje adı `rengarenk-prova`); yoksa
  geliştirme kapsayıcıları değişir.
- gcloud'un etkin hesabı başka bir şirketin (`hellosmpl.com`); ona ve `default` yapılandırmasına dokunma. Rengarenk
  için her komutta `--account=kemal.caglar@rengarenksite.com` ver (REST çağrısında `x-goog-user-project:
  rengarenksite-firebase` başlığı). Expo komutları robot kullanıcıyla: `EXPO_TOKEN` = `Desktop\gizli\expo-token.txt`.
- Docker'ın içinden ad çözümleme zaman zaman düşüyor (`ENOTFOUND`, `no such host`); imaj derlemesini yeniden dene.
- Depo kökündeki `rengarenk.bundle`, `rengarenk-depo.tar.gz`, PDF ve `*.patch` dosyaları
  `.git/info/exclude` ile dışarıda tutulur; bundle ve tar.gz artık gerekmiyor.

## Nerede kaldık (son güncelleme 14 Aralık 2026)

- **Sprint 1 bitti:** monorepo, yerel ortam, telefon + SMS koduyla giriş (15 dk erişim, 90 gün
  yenileme jetonu, döndürme, çalınan jeton kullanılırsa tüm oturumları kapatma), işlem kaydı,
  outbox ve pg-boss, hak defteri, iade kilidi 1, web/yönetim/mobil iskeletleri, CI yeşil.
- **Sprint 2 bitti** (son commit "Sprint 2: ana ve yedek SMS, hız sınırı, günlük, ölçüm, oturum
  yönetimi"): ana/yedek SMS yönlendirici ve İleti Merkezi bağdaştırıcısı, Redis IP hız sınırı,
  pino günlük maskeleri, `/metrics`, GlitchTip bildirimi, `/me` profil ve oturum uçları, web'de
  httpOnly yenileme çerezi (`rr_yenileme`). API'de 25 test geçiyor.
- **Sprint 3 bitti:** yönetim girişi (Google Workspace + zorunlu TOTP 2FA, 30 dk hareketsizlik,
  kurtarma kodları, yeni cihaz olayı), izin matrisi (`packages/shared/src/staff.ts`, tasarımdan; 7 Aralık 2026'da ilan yönetimi yetkileri eklendi),
  her `/staff` ucunda `RequirePermission`/`StaffOnly`/`StaffPublic` (işaretsiz uç kapalı, test tarar),
  dört göz onay motoru (`apps/api/src/approvals/`), konsolda Onay kuyruğu, Çalışanlar, Roller, İşlem
  kaydı. API'de 49 test. Google hesabı açılana kadar `STAFF_AUTH_PROVIDER=fake`.
- **Sahip kararları (7 Kasım 2026):** Sahip kendi isteğini onaylayabilir, diğerlerinde isteyen ≠
  onaylayan; iade isteklerini yalnızca Sahip onaylar ve onay motoru iade yürütmez; CATALOG rolü
  atanamaz (özel rol kullanılır); yönetim e-posta alanı `rengarenksite.com`.
- **Sprint 4 (sunucusuz kısmı) bitti:** özellik anahtarları ve bakım modu (`apps/api/src/flags/`,
  `packages/shared/src/flags.ts`), canlı provası (`deploy/prova/`, el kitabı `deploy/README.md`). API'de 59 test.
- **Sprint 5 (Aşama 2) bitti:** katalog veri modeli, hat (`packages/catalog`, API `apps/api/src/catalog/`), TSB
  iki yoldan (konsoldan yükleme + otomatik çekme, sahip kararı), konsolda "Katalog kaynakları". Yerel veritabanında
  Ekim 2026 TSB listesi, TSB arşivi (2006'ya kadar), vehicle-makes-models (1985–2005) ve yerli klasikler yüklü: 1967–2026. API'de 75 test.
- **Eski yıllar (sahip isteği, en az 1990'lar):** TSB arşivi Nisan 2020'den başlar (`GetInsuranceDataArchiveFile`,
  ay kimliği = ay + 1). 2005 ve öncesi vehicle-makes-models'tan; ODbL ve autoevolution kökenli olduğu için kaynak
  ayrı tutulur ve konsoldan kapatılabilir (Teknik tasarım §5). Türkiye'ye özgü eski modeller (Şahin, Doğan, Kartal,
  Serçe, Murat, Toros, Renault 12, Anadol) `packages/catalog/src/yerli/klasikler.ts` içinde kaynaklı listedir (sahip
  kararı; Karar 33'e sınırlı istisna). Yeni değer eklerken maddeden oku, kaynak ve sürüm numarasını yaz, `YERLI_SURUM`'u artır.
- Catalog listeleri Türkçe alfabeyle sıralanır (veritabanı Ş'yi S'nin önüne koyar).
- **TSB dosyası:** `https://www.tsb.org.tr/InsuranceData/GetLatestExcelFile` → dosya yolu. Kasko bedeli asla
  saklanmaz ve gösterilmez (Karar 33). TSB dosyası depoya girmez.
- **Sprint 6 (8 Kasım 2026) ilk bölüm bitti:** TSB seri yazımları (`packages/catalog/src/tsb/series.ts`), ayrıştırıcı
  sürümü (`TSB_PARSER`, `VMM_PARSER`, `WIKIDATA_PARSER`: kural değişince artır, aynı dosya yeniden işlenir), kasa
  kuşakları bütün yıllar, Wikidata nesil kodu + Vikipedi üretim yılı, kod ↔ kuşak eşleşmesi ve makyaj sırası
  (`packages/catalog/src/generations.ts`, `apps/api/src/catalog/catalog-generations.ts`), ad eşleme
  (`catalog_aliases`, `catalog-alias.service.ts`, konsolda Katalog › Ad eşleme). API'de 77, katalogda 33 test.
  Kapsam: TSB otomobil serilerinin %83'ünde kasa kuşağı, %22'sinde nesil kodu (tip ağırlıklı).
- **Sprint 6 ikinci bölüm (8 Kasım 2026):** VehiclesDB kaynağı ve Veri kaynakları sayfası (web, mobil), nesil
  fotoğrafları (`catalog_images`, `catalog-image.service.ts`, depolama `apps/api/src/storage/`, konsolda Katalog ›
  Nesil fotoğrafları). İçe aktarma tek işlem ve kaynak başına kilitli. API'de 79, katalogda 36 test.
- **Tasarım uyum geçişi (8 Kasım 2026):** web, mobil ve konsoldaki her ekran tasarım dosyaları, PDF görselleri ve
  tasarım tuvaliyle eşitlendi (liste: `docs/kapsam/03-gelistirme-plani.md` sonu). Sahip "eksik ya da farklı bir şey
  olmasın" dedi: yeni ekranda `.dc.html` ile birlikte PDF'deki görüntüye de bak, renk noktaları gibi ayrıntıları atlama.
  Katalog sayfaları konsolda Sistem › Entegrasyonlar altında (`/entegrasyonlar/katalog`, `/ad-esleme`, `/fotograflar`).
  Konsol ekran görüntüsü için oturum: yerelde sahibe geçici `staff_sessions` satırı + `rr_yonetim` çerezi, işten sonra iptal.
- **EEA bekliyor (sahip kararı, 8 Kasım 2026: EEA'dan erişim istenecek):** Discodata ağ geçidi sütun seçen,
  toplulaştıran ve birden çok koşullu sorguları 403 ile reddediyor; ayrı toplu dosya yok. Engeli dolanmaya
  çalışma. Erişim biçimi (toplu dosya ya da sorgu izni) gelince hat yazılacak.
- **Sprint 7 (8 Kasım 2026) bitti:** kategori ağacı ve sürümlü şema (`packages/shared/src/category-schema.ts`,
  başlangıç tanımları `category-defaults.ts`, API `apps/api/src/categories/`), konsolda Katalog › Kategoriler ve alanlar,
  Eşleştirme ayarı. Kurallar ve ağırlıklar sürümün içinde; yayın dört göz onayıyla (CATEGORY_SCHEMA), işçi yayına alır.
  Kilit: RR030–RR033. `category-defaults.ts` yalnızca ilk kurulumu etkiler; var olan kategori konsoldan değişir.
  Web ana sayfası ve mobil menü `GET /categories` okur. API'de 88, ortak pakette 33 test.
- **Sprint 8 (8 Kasım 2026, Aşama 3 ilk bölüm):** talepler (`apps/api/src/demands/`, `packages/shared/src/demand.ts`),
  yaşam döngüsü ve süreler (işçi), ilk talep ücretsiz (hak defteri, telefon özeti), arama OpenSearch
  (`apps/api/src/search/`, testler `rrtest_` öneki), il/ilçe listesi (`iller.ts`). Web: `/talep-olustur`, `/taleplerim`,
  `/talepler`, `/talep/[no]`; mobil aynı ekranlar. API'de 93 test. Web ekran görüntüsü için yerelde API kodu yanıtta
  verdiğinden deneme numarasıyla oturum açılabilir (OTP hız sınırı yüzünden her denemede başka numara).
- **Favoriler ve kayıtlı aramalar (8 Kasım 2026):** `favorites` ve `saved_searches` tabloları,
  `apps/api/src/demands/favorites.*`, web `/favoriler`, listede "Aramayı kaydet", talep sayfasında kalp, mobil
  `app/favoriler.tsx`. Aynı aramanın kayıtlı olup olmadığı `searchQueryKey` (ortak paket) ile bulunur. API'de 94 test.
  Web'de `<body suppressHydrationWarning>`: bu bilgisayardaki ColorZilla eklentisi body'ye nitelik ekliyor.
- **Ana sayfa vitrini ve son talepler (8 Kasım 2026):** `GET /talepler/vitrin`, arama belgesinde `foto`, web ve mobil
  ana sayfa, ana sayfada "Kayıtlı aramalarınız". Vitrin boş yerlerini yayındaki talepler doldurur (ücretli vitrin
  Aşama 6). Mobil fiyatlar `mobil` alanında (Karar 38), `fiyatYaz` ile "359,99". Aşama 3 tamam.
- **Sprint 9 (8 Kasım 2026, Aşama 4 ilk bölüm):** kurumsal başvuru, kontroller ve ajan onayı, konsolda Galeri
  başvuruları, galeri hesabı ve 30 gün deneme, ekip ve davetler, galeri paneli ve profili (web, mobil).
  `apps/api/src/galleries/`, `packages/shared/src/gallery.ts`. Bakanlık/GİB/MERSİS erişimi yok: sağlayıcı arayüzü
  `verification.ts`, canlıda `none` (her başvuru insana). İşçiye yeni hizmet eklerken işçi modülüne de sağlayıcı ekle
  (`GalleriesWorkerModule` testi bunu yakalar). API'de 99 test, ortak pakette 46.
- **Sprint 10 (8 Kasım 2026, Aşama 4 bitti):** portföy (`apps/api/src/portfolio/`, `packages/shared/src/portfolio.ts`):
  elle ekleme, fotoğraf, ekspertiz, kurallar (ilk tescil süresi `TESCIL_KURALI`: 25 Aralık 2026 Resmî Gazete ile 4 ay, km yok, 1 Temmuz 2027'ye kadar; üretici fiyatı, m.16), EİDS
  sağlayıcısı (`eids.ts`, canlıda `none`), toplu yükleme (Excel/CSV), Kurumsal API anahtarı, araç sayfası (web, mobil).
  API testleri bellek içi depo kullanır (`test/helpers.ts`), CI'da SeaweedFS yok. API'de 104 test, ortak pakette 52.
  Yerelde OTP IP hız sınırı dolarsa Redis'te `rl:otp:ip:*` anahtarı silinebilir (yalnızca yerel).
- **Sprint 11 (8 Kasım 2026, Aşama 5 ilk bölüm):** eşleştirme motoru (`apps/api/src/matching/`, skor
  `packages/shared/src/matching.ts` `evaluateMatch`), OpenSearch'te araç indeksi ve talep kayıtlı sorguları (percolator),
  `matches` tablosu, `eslesme.bulundu` olayı (günde 20 anlık), galeri Eşleşmeler (web, mobil), ana sayfa "Portföyünüze
  uyan talepler", araç sayfası "talebine uyuyor", konsol deneme alanı. Skor talebin şema sürümüyle; marka sert koşul.
  API'de 106, ortak pakette 58 test.
- **Sprint 12 (8 Kasım 2026, Aşama 5 ikinci bölüm):** mesajlaşma (`apps/api/src/messages/`, `packages/shared/src/messages.ts`):
  talebe tek ilk mesaj, haklar (günlük → ek, hak defteri), sohbet, araç kartı, alıcıdan araca mesaj (Karar 27), numara
  paylaşımı, engelle, mesaj güvenliği kuralları, `/ws` anlık iletim (Redis yayını). Mesaj gövdesi `MESSAGE_SECRET_KEY` ile
  şifreli (canlıda zorunlu). Web `/mesajlarim`, mobil Mesajlar sekmesi ve `app/sohbet/[id].tsx`. API'de 109, ortak pakette 61 test.
  Telefon başına yeni SMS kodu için kısa bekleme var; ekran görüntüsünde aynı numarayla art arda giriş 429 verir.
- **Sprint 13 (8 Kasım 2026, Aşama 5 bitti):** yıldız ve rozetler (`apps/api/src/trust/`, `packages/shared/src/ratings.ts`),
  hile kuralları (yeni hesap, aynı cihaz ve ağ özeti, bağlı hesap), seller_stats, galeri takibi, çalışan başına günlük ilk
  mesaj sınırı, konsol `/puan`. API'de 111, ortak pakette 63 test. Şikâyet oranı moderasyona kadar 0.
- **Ekran görüntüsü betikleri** (scratchpad `betik/`): Edge başsız açılır; Windows'ta `p.kill()` yetmez, betik sonunda
  profil klasörünü kullanan bütün `msedge.exe` süreçleri kapatılır. Çekimden sonra Edge sayısını kontrol et.
- **Sprint 14 (8 Kasım 2026, Aşama 6 ilk bölüm):** web ödemeleri (`apps/api/src/payments/`, `packages/shared/src/payments.ts`):
  sipariş, Karar 39 onayları, PayTR bağdaştırıcısı ve sahte sağlayıcı (`PAYMENT_PROVIDER`), bildirim bir kez işlenir,
  haklar ve öne çıkarma (`demand_promotions`), e-Arşiv sağlayıcısı (`EARSIV_PROVIDER`), web `/haklarim`. API'de 113,
  ortak pakette 66 test. İade tablosu ve kilidine dokunulmadı. Ekran görüntüsünde sahte ödeme çerçevedeki sayfaya
  `fetch(src, {method:'POST', body:'durum=success'})` ile onaylanır.
- **Sprint 15 (8 Kasım 2026, Aşama 6 ikinci bölüm):** galeri abonelikleri (`subscriptions.service.ts`,
  `subscription-billing.ts`, `packages/shared/src/subscriptions.ts`; PayTR Kart Saklama, otomatik yenileme, üst pakete
  geçiş, iptal, askı ve "pasif" paket; erişim kuralı `galleryAccess`), web galeri paneli `paket.tsx`, mağaza ödemeleri
  (`store.service.ts`, `STORE_PROVIDER`, `store_events`), mobil `app/haklarim.tsx`, konsol `/odemeler`. API'de 118,
  ortak pakette 71 test. Mağaza iadesinde kullanılmamış hak düşülür (sahip kararı). Test ve ekranda abonelik dönem sonu, aboneliğin
  `current_period_end` alanı geçmişe çekilerek denenir (başlangıç da geriye alınmalı: dönem kısıtı).
- **Galeri adına talep (8 Kasım 2026):** `POST /demands { kategori, hesap }`, `GET /demands/rights?hesap=`, hakla öne
  çıkarma `POST /demands/:id/promote { tur }`; web ve mobil sihirbazda "Kimin adına?". API'de 120 test.
- **İade akışı (8 Kasım 2026, sahip onayıyla):** öneri `apps/api/src/refunds/` (konsol › Ödemeler › "İade öner"),
  Sahip Onay kuyruğundan onaylar (tutarı düşürebilir), yürütme yalnızca `src/refund-executor.ts` sürecinde
  (`refunds/executor/`; API ve işçi içe aktarmaz, test denetler). Kilit tetikleyicileri değişmedi. API'de 124 test.
  İade akışında yeni bir değişiklik yine önce sahibe sorulur.
- **Sprint 17 (8 Kasım 2026, Aşama 7 bitti):** bildirim katmanı (`apps/api/src/notifications/`,
  `packages/shared/src/notifications.ts`): olay → tercih ve rıza → kanal sırası → teslim kaydı (`deliveries` silinmez).
  Uygulama içi, push (FCM), e-posta (SMTP, yerelde Mailpit :8025), SMS yalnızca kritik. Ticari iletide onay, haftada 2,
  sessiz saat, tek tıkla ayrılma, İYS olayı, ısınma, itibar denetimi (sınır aşılırsa ajan ticari e-postayı durdurur).
  Web zil, `/bildirimler`, `/ayarlar`; mobil bildirimler, ayarlar, push kaydı (`lib/push.tsx`). Konsol › Büyüme:
  Şablonlar (sürümlü, `notification_templates`), Bildirim merkezi, Teslim raporu, Otomatik akışlar (`notification_switches`,
  `automations.ts`). Yeni olay eklerken `notification-events.ts` eşlemesine ve `NOTIFY_TEMPLATES`'e ekle. E-postada açılma
  ve tıklama izlenmez. Çalışan olaylarının sahibe iletilmesi Aşama 8'de. API'de 134 test.
- **Sprint 18 (8 Kasım 2026, Aşama 8 ilk bölüm):** şikâyet ve moderasyon (`apps/api/src/moderation/`,
  `packages/shared/src/moderation.ts`): şikâyet (mesaj, talep, araç), konsol Moderasyon (kuyruk, maskeli kanıt, karar,
  itiraz, içerik filtreleri, yasaklı kelimeler), askı (`SanctionService.assertCanMessage`), gizleme (talepte
  `passive_reason = moderasyon`, araçta `moderated_at`, mesajda `hidden_at`), kalıcı engelleme PERMANENT_BAN onayıyla,
  ajanın kural tabanlı kapora kontrolü, web `/itiraz/[id]` ve mobil itiraz ekranı. API'de 137, ortak pakette 74 test.
- **Sprint 19 (8 Kasım 2026):** kullanıcı ve galeri kartı (`apps/api/src/people/`, konsol `/kullanicilar`): maskeli
  iletişim ve gerekçeyle açma, geçmiş, karttan uyarı/askı/engelleme (moderasyon kaydı `source = calisan`,
  `target_type = kullanici`), hak tanımlama sınırı, oturum kapatma, not; kara liste (telefon, IBAN, IP; HMAC özeti).
  API'de 141 test.
- **Sprint 20 (8 Kasım 2026):** destek ve yardım merkezi (`apps/api/src/support/`, `packages/shared/src/support.ts`):
  web `/yardim` ve `/destek`, Mesajlarım'da sabit destek satırı, konsol `/destek`, mobil yardım ve destek ekranları,
  ilk yanıt süresi, memnuniyet sorusu, imzalı destek e-postası ucu. API'de 144 test.
- **Sprint 21 (9 Kasım 2026):** KVKK araçları (`apps/api/src/privacy/`, `packages/shared/src/kvkk.ts`): verilerimi indir
  (SMS kodu `AuthService.confirmCode`, işçi hazırlar), KVKK başvuruları (konsol `/kvkk`), rıza kayıtları (konsol
  `/riza`), Ayarlar › Gizlilik'te engellediklerin ve kişisel verilerim, mobil `app/kisisel-verilerim.tsx`. Hesap kapatma
  iadeye dokunduğu için sahibe soruldu ve onaylandı (aşağıda).
- **Hesap kapatma (9 Kasım 2026, sahip onayıyla):** `apps/api/src/privacy/account-closure.service.ts`, `POST /me/close`.
  Kişisel veri hemen anonimleşir (telefon alanı `kapali:<id>`, numara serbest kalır), kimlik kaydı `account_closures`'ta
  5 yıl şifreli. Kullanılmamış web haklarının iadesi yalnızca öneri: ajan servis hesabı (`approvals/agent-actor.ts`,
  rol AGENT, giriş yapamaz) Onay kuyruğunda REFUND açar, yalnızca Sahip onaylar. Galeri sahibi buradan kapatamaz.
  API'de 149 test.
- **Sprint 22 (9 Kasım 2026):** saklama, imha, VERBİS, ihlal ve resmi talepler (`apps/api/src/privacy/retention.service.ts`,
  `compliance.service.ts`, `packages/shared/src/retention.ts`; konsol `/imha`, `/ihlal`). İmha listesini yalnızca Sahip
  onaylar, işçi 1 Ocak / 1 Temmuz'da yapar; yalnızca ekleme yapılan tablolar (işlem kaydı, hak defteri, rıza) imha
  dışında: satırları hiç değişmez. İşlem kaydındaki IP yarıyıl dönem anahtarıyla şifreli (`audit/ip-vault.ts`,
  `pii_keys`); 2 yıl sonra imhada anahtar silinir (RR040: süresi dolmadan silinemez). IP okumak için `AuditService.ips.open`.
  Depoya `Storage.delete` eklendi. API'de 152, ortak pakette 76 test.
- **Sprint 23 (9 Kasım 2026):** yapay zekâ ağ geçidi ve bütçe (`apps/api/src/ai/`, Karar 57), Rengarenk Ajanı
  (`apps/api/src/agent/`, `packages/shared/src/agent.ts`, Karar 41), konsol `/ajan` ve `/yapay-zeka`. Sağlayıcı
  `AI_PROVIDER` (yerelde ve testte `fake`, canlıda `fake` yasak); istekler her zaman `maskPii` ile maskelenir. Durdurma
  düğmesi `ajan` özellik anahtarı: ajanın her otomatik işi önce `agent.calisiyor()` sorar ve işlemini aynı veritabanı
  işleminde `agent.kaydet` ile yazar. Ajan iade yapamaz (yalnızca öneri). Türkçe ekler `packages/shared/src/tr-ek.ts`
  (`ekle('İzmir', 'bulunma')`). Yerel betik için Nest bağlamı `node --env-file-if-exists=../../.env --import
  @swc-node/register/esm-register` ile çalışır (tsx dekoratör meta verisi üretmez). API'de 156, ortak pakette 80 test.
- **Sprint 24 (9 Kasım 2026):** çalışan uyarıları (`apps/api/src/staff-alerts/`, `packages/shared/src/staff-alerts.ts`):
  olaydan ve saatlik denetimden uyarı, Sahip her uyarıyı alır, diğer alıcılar kuralın yetkisi ya da rolüyle; kritik uyarı
  kapatılamaz. Konsolda üst çubukta "Uyarı N", `/uyarilar`, Büyüme › Zamanlanmış raporlar; şirket e-postasına teslim (işçi).
  Uyarı metnine kişisel veri yazılmaz (e-posta Google Workspace'e gider). Kritik uyarı SMS ile gitmez (sahip kararı).
  Yerelde e-postalar Mailpit'e düşer. API'de 162 test.
- **Sprint 25 (9 Kasım 2026):** ajanın kalan işleri: talep metninde telefon/IBAN/e-posta/bağlantı herkese açık çıktıda
  her zaman gizli (`hideDemandText`; yeni bir yerde talep başlığı gösterirken bunu kullan) ve ajan düzeltme ister;
  destek yanıtı (`support-agent.ts`, güven %90 eşiği, iade/hesap kapatma/dolandırıcılık insana, ajan iade önerisi
  açmaz); spam kısıtlama; SMS yedeğe geçiş akışa yazılır; ana ölçü uyarısı. API'de 167, ortak pakette 82 test.
- **Sprint 26 (9 Kasım 2026):** kullanıcı tarafı yapay zekâ (Karar 42): talep asistanı (`talep_asistani`), ilk mesaj
  taslağı, mesaj güvenliği (`mesaj_guvenligi`, işçide), toplu yükleme yardımı (`toplu_portfoy`), destek sohbeti
  (`/support/tickets/oneri`). Yapay zekâ çıktısı her zaman şema, katalog ve `scanMessage` ile doğrulanır. `kelimeVar`
  harf ve rakam sınırıyla arar ("2" "2019"da bulunmaz); sayıdan ibaret seri adı ("3") tek başına aranmaz. API'de 172,
  ortak pakette 86 test.
- **Sprint 27 (9 Kasım 2026):** galerinin 1 yıldıza itirazı (`apps/api/src/trust/rating-appeal.service.ts`, konsol
  Moderasyon › İtirazlar), Ayarlar › İletişim ve Profil (`packages/shared/src/contact.ts`; telefon/WhatsApp izni, aranabilir
  saatler dışında numara gizli, il/ilçe, görünen ad; yeni talep bunlarla açılır), numarayı değiştir (`/me/phone/*`),
  ücretsiz ilk talep numara ve hesap başına bir kez, cihaz kara listesi (mobil `kurulumKimligi()`, `devices.install_hash`),
  giriş bağlantısı (`login_links`, kod teslim kaydında şifreli ve gönderimden sonra silinir, web `/giris/baglanti`).
  Oturum düzeltmesi: elle kapatılan oturumun jetonu yalnızca reddedilir; bütün oturumları kapatma yalnızca döndürülmüş
  jeton tekrar gelince (`sessions.rotated`). API'de 178, ortak pakette 88 test. Testte aynı numaraya art arda kod için
  `otpChallenge.createdAt` geri alınır (60 sn bekleme). Galeri müşteri yönetimi: konsol `/galeri-musterileri`
  (`gallery-care.service.ts`, risk `churnRisk` ortak pakette), galeri kartında sorumlu çalışan. Kurallar ve fiyatlar:
  fiyat listesi `price_books` (`apps/api/src/pricing/`); paket fiyatı veya sınırı okurken `GALLERY_PLANS` yerine
  `await this.pricing.plans()` (ürün web fiyatı `productTl`) kullan; mobil (mağaza) fiyatları değişmez. API'de 179 test.
- **Sprint 28 (9 Kasım 2026, Aşama 9 ilk bölüm):** kontrol paneli (`apps/api/src/dashboard/`, konsol `/panel`): ana
  ölçü, ölçüler ve neden analizi, grafik notları (`grafikNotu` değişiklikle aynı işlemde), bakılacaklar, aylık hedefler
  ve `hedef_sapma` uyarısı. Talep platformu `demands.platform`. Raporlar (`report.service.ts`, konsol `/raporlar`): huni,
  harita, gelir, modeller, birim ve kohort; reklam ve deneyler bağlantı bekliyor. API testlerinde `hookTimeout` 60 sn
  (her dosya şemayı sıfırlayıp bütün göçleri uygular). Kampanyalar ve segmentler (`apps/api/src/campaigns/`, konsol
  `/segmentler`, `/kampanyalar`): gönderim bildirim katmanından (`notify({ kanallar, campaignId })`), 1.000 kişi üstü
  BULK_SEND onayı. Açılış sayfaları (`apps/api/src/landing/`, konsol `/acilis-sayfalari`; web kök adreste yakalama
  rotasından; yeni bir site rotası eklersen `LANDING_RESERVED`'a da ekle). Zamanlanmış raporlar
  (`scheduled-report.service.ts`, konsol `/zamanlanmis-raporlar`): haftalık ve aylık rapor e-postası PDF ekiyle
  (`report-pdf.ts`, pdfkit + `apps/api/assets/fonts/`), yeni rapor, galerilere aranan modeller (açmak BULK_SEND onayı).
  Aynı onay türünü iki modül kullanırsa `executor.register(tür, işlev, konu)`. Akış düzenleyicisi (`notifications/flows.ts`):
  tetikleyici ilk iletiyi gönderince `flows.baslat(akış, kişiler, bağlam, ref)`; yeni akış tetikleyicisi eklersen hedefini
  `FlowService.hedefte`'ye, adım şablonunu `akis.adim.<akış>` olarak ekle. Banner ve vitrin (`apps/api/src/content/`,
  konsol `/banner-ve-vitrin`): web ve mobil `components/banner.tsx` (yer: ana sayfa, galeri paneli, talep listesi ve
  detayı, duyuru, üst şerit). Ana sayfa düzeni (`content/home.service.ts`, konsol `/ana-sayfa-duzeni`): yeni bir ana sayfa
  bölümü eklersen `HOME_SECTIONS`'a, web `ana-duzen.tsx` ve mobil `index.tsx` bölüm haritasına ekle; tasarımda yoksa
  varsayılanı kapalı. Kuponlar (`payments/coupon.service.ts`, konsol Kampanyalar › Kuponlar): onay isteğinin
  `payload.yalnizSahip` işareti yalnızca sahibe karar verdirir. A/B (`experiments.ts`, `dashboard/experiments.service.ts`):
  kol saklanmaz, kimlikten hesaplanır (`armOf`). Reklam ölçümü (`apps/api/src/ads/`, `packages/shared/src/ads.ts`, web
  `lib/olcum.ts`; Karar 35): yeni dönüşüm olayı eklersen `AD_EVENTS`'e ekle ve işlemin içinde `ads.olay(tx, …)` çağır
  (onay yoksa yazmaz); tarayıcıda aynı `ref` ile `olcumOlayi`. Meta'ya mobil olay gitmez (SDK bekliyor). Yerelde işçi
  açılışta gece harcama çekimini çalıştırır; sahte sağlayıcı boş döndüğü için dünün `ad_spend` satırları silinir.
  Fiyat deneyleri (`pricing/price-experiments.service.ts`): bireysel web fiyatını okurken `pricing.current()` yerine
  `pricing.bookFor(userId, true)` kullan (galeri ve mağaza liste fiyatı); deney Sahip onayıyla başlar.
  Arayüz deneyi (`flags/ui-experiments.ts`): yeni deney için `UI_EXPERIMENTS`'e tanım ekle, istemcide kolu `GET /flags`
  ile oku, adımı görme ve geçmeyi `POST /flags/deney/:anahtar` ile bildir; deney anahtarın yüzdesi 1–99 iken sürer.
  API'de 196, ortak pakette 117 test.
- **Kalan geliştirmeler (10 Kasım 2026, sahip "sırayla hepsini yap" dedi):** 1) Taleplerim istatistikleri
  (`demands.view_count`, `POST /talepler/:no/goruntu`, `GET /demands/mine` → `istatistik`) bitti; 2) web analitiği ve
  arama günlüğü (`apps/api/src/analytics/`, çerezsiz, günlük tuz; `POST /analitik/ziyaret`, `POST /talepler/arama`;
  tablolar `web_traffic_daily`, `search_log_daily`) bitti. Sunucu tarafında çekilen listeyi sayma: arama istemciden
  bildirilir. 3) Ön bilgilendirme formu ve sözleşme PDF'i fatura e-postasına (`payments/contract-mail.service.ts`,
  `common/document-pdf.ts`, işçide `odeme-sozlesme`) bitti. 4) Mobil toplu yükleme: tasarım gereği mobil düğme web
  panelin Toplu yükleme bölümünü açar. 5) Rozet eşikleri fiyat listesinde (`rozetler`, `badgeRulesOf`; rozet okurken
  `TrustService.kurallar()`), makyaj başına fotoğraf (`catalog_images.facelift`, gösterimde `makyajFoto`), plaka
  bulanıklaştırma (sharp; özgün kopya saklanır). 6) Araç favorisi (`vehicle_favorites`), fotoğraf kopya tespiti (dHash
  `portfolio_photos.phash`, kural şikâyeti `kopya_foto`). 7) Komşu il: `il-komsulari.ts` (OpenStreetMap kökenli, atıf
  Veri kaynakları'nda), kategori şemasında `konumKapsami`; başlangıç "il", davranış değişmedi. Hepsi bitti. Galeri fotoğrafı
  temsilî görsel (Karar 34): Commons'ta adayı olmayan nesle izinli portföy fotoğrafı aday (`catalog_images.origin`),
  plaka seçimle birlikte bulanıklaşır; izin, fotoğraf, moderasyon ya da hesap kapanışında aynı işlemde
  `galeriFotoGeriCek` (yeni bir izin kaldırma yolu eklersen bunu çağır). `catalog_images` yalnızca ekleme kabul eder
  (silme yok, durum değişir). Nesilde fotoğraf yoksa talep sayfasında "önceki nesil" (`nesilFoto`). API'de 203,
  ortak pakette 120 test.
- **Sprint 29 (10 Kasım 2026) web düzeltmeleri:** kaybolan yenileme yanıtı için 2 dk hoşgörü (`REUSE_GRACE_MS`,
  `sessions.replaced_by`; yerine açılan oturum kullanıldıysa yine çalınma sayılır), yenileme `keepalive`, Hesabım açılır
  menüsü ve "Çıkış yap" (`cikisYap`), çıkış ucu gövdesiz istekte JSON türü göndermez. Konsolun "sonra" duran dört ekranı
  (yasal metinler ve yardım, talepler ve portföy, sistem sağlığı, tasarım değerleri) planda Sprint 29'da.
  Yasal metinler ve yardım bitti: `consents/legal.service.ts` (LEGAL_TEXT onayı yalnızca sahip, RR042 onaylanmış taslak
  değişmez, esaslı değişiklikte `yasal.guncellendi` ve girişte `/me/legal/pending`; web `components/yasal-onay.tsx`,
  mobil aynı adla), `support/help.service.ts` (`help_articles`; destek önerisi `HelpService.oner`). Yeni yasal metin
  anahtarı eklersen `LEGAL_TEXTS` ve `LEGAL_PATHS`'e (ortak paket `legal.ts`) ekle. Talepler ve portföy bitti:
  `moderation/listings.service.ts` (gizleme çalışan kaynaklı moderasyon kaydı + `decide`; düzeltme `correction_note`,
  kategori önerisi `suggested_category_id`). Sistem sağlığı bitti: `health/system-health.service.ts` (işçide dakikalık
  yoklama, `health_samples`), istek özeti `observability/request-stats.ts` (Redis tembel bağlanır: önce `redisHazir`),
  yedek `backup_runs` (yazan sunucudaki betik). Tasarım değerleri bitti: `content/design.service.ts`, ortak `design.ts`
  (`FONTS` 70 yazı tipi, `designProblems`, `applyDesignColors`, `radii`). Web'de renk için `lib/renk.ts`'teki `colors`'ı
  kullan (paletin sekiz rengi `var(--rr-*)`) ve köşede `var(--rr-kart-kose)` / `--rr-buton-kose` / `--rr-etiket-kose`;
  yeni gömülü palet hex kodu yazma. SVG niteliğinde (`fill=`, `stroke=`) CSS değişkeni çalışmaz, `style={{ fill }}`
  kullan. Mobilde köşe `radii.kart` / `radii.buton` / `radii.etiket`. Sprint 29 bitti. API'de 210, ortak pakette 125 test.
- **Tasarım değerleri 2 (10 Kasım 2026):** köşe sayıyla yazılmaz: web `calc(var(--rr-kart-kose) * N / 18)` (kart, 16 px ve
  üstü) ya da `calc(var(--rr-buton-kose) * N / 14)`, mobil `kartOran(N)` / `butonOran(N)`, hap `Math.min(radii.etiket, N)`;
  tam daire (`'50%'`, mobilde genişliğin yarısı) sayı kalır. Renkli zeminde yazı `colors.onBlue` / `onPink` / `onYellow` /
  `onGreen` (web `var(--rr-maviYazi)` …), kart zemini `colors.surface` (`--rr-kart`), ikincil metin `colors.muted`
  (`--rr-soluk`). Mobilde modül düzeyindeki sabite `colors.`/`radii.` yazma (yükleme anında bir kez okunur); gerekirse
  getter (`get borderColor() { return colors.line; }`). Yeni tasarım rengi eklerken `DESIGN_COLORS` ve `colors`'a ekle;
  eski sürümler `hex.default` ile tamamlanır. Yerel Docker servisleri `restart: unless-stopped`; ana sayfa API'ye
  ulaşamazsa açık kaldıkça yeniden dener. API'de 212, ortak pakette 128 test.
- **Durum belgesi ve demo veri (10 Kasım 2026):** `docs/DURUM-VE-TEST.md` (biten/kalan işler, kararlar, mobil test,
  giriş bilgileri); iş bitince bunu da güncelle. Demo veri `pnpm --filter @rengarenk/api demo` (`src/cli/demo-veri.ts`,
  uçlardan kurar, yarıda kalırsa devam eder; numaralar 0555 100 00 0x bireysel, 0555 200 00 0x galeri; çalışanlar
  `*@rengarenksite.com`, o anki doğrulama kodu `demo kod <e-posta>`).
- **AWS, alan adı ve Bedrock (12 Kasım 2026, sahip kararları):** barındırma AWS Frankfurt (Lightsail; Karar 37), alan adı
  rengarenksite.com (kodda, ayarlarda ve belgelerde; yönetim girişi `STAFF_EMAIL_DOMAINS=rengarenksite.com`). Kapalı test
  sunucusu `rengarenk-1` açıldı (63.184.9.173, SSH `~/.ssh/rengarenk_lightsail`, ayrıntı `deploy/README.md` › Kapalı test
  ortamı); imajlar sunucuda derlenir, `.env.prod` yalnızca sunucuda, 443/22 yalnızca sahibin IP adresine. İade yürütücü
  modülüne `PricingCoreModule` eklendi (sahip onayıyla; `test/refund-executor-module.test.ts` modülü canlıdaki gibi kurar).
  Yapay zekâ
  AWS Bedrock (`AI_PROVIDER=bedrock`, `BedrockAiProvider` Converse API, model tablosu `AI_MODELS.bedrock`, iki boyda Amazon Nova 2 Lite
  `eu.amazon.nova-2-lite-v1:0` (7 Aralık 2026 sahip kararı: Claude Haiku 5.5 seçildi ama AWS kotası 0; kota açılınca
  `eu.anthropic.claude-haiku-5-5`'e dönülür, Claude isteğinde sıcaklık yok ve düşünme kapalı); Vertex de duruyor, `aiCostMicroUsd(sağlayıcı, boy, …)`). AWS Activate Founders kabul edildi: 1.000 USD kredi
  (21 Kasım 2026; Kasım'ın ilk 20 gününde kullanım 11,95 USD, tamamı krediden). Tanıtım sayfası `deploy/tanitim` (Güzel Hosting, cPanel).
  API'de 216 test.
- **Üyelik ve giriş (12 Kasım 2026, Sprint 30, Karar 18 ve 50):** SMS sağlayıcısı şirket ve marka tescili istediği için
  giriş telefona bağlı olmaktan çıktı. Üye ol (`/auth/register` → `/auth/register/verify`; bilgiler `pending_signups`'ta,
  şifre scrypt özeti `auth/password.ts`) ve Giriş yap (`/auth/login`, `/auth/google/*`, `/auth/apple`) ayrı;
  `apps/api/src/auth/signup.service.ts`. Telefon kodu yalnızca üyelikte, numara değiştirirken ve hassas işlem onayında
  (`/auth/code`, oturumla kendi numarasına); kanallar `VERIFY_CHANNELS` (WhatsApp Cloud API `sms/code-sender.ts`, yedek SMS).
  Google üye girişi yönetim girişinin bağdaştırıcısıyla, ayrı istemci (`USER_AUTH_PROVIDER`, yerelde sahte: web
  `/gelistirme/google`); dönüş web'de `/api/oturum/google/donus`, mobil girişte `state` "m." ile başlar ve kod
  `rengarenk://google` ile uygulamaya gider. Apple `APPLE_AUTH_PROVIDER`. Üyelik jetonu ayrı anahtarla imzalı (oturum
  yerine geçmez). E-posta tekil; `PATCH /me` e-postayı değiştirmez (`POST /me/email`). Şifre sıfırlama işçiden
  (`hesap.sifre_istendi`, şifreli teslim kaydı). Testlerde kullanıcı `uyeOl(app, telefon)` ile açılır (`test/helpers.ts`;
  kayıtlıysa e-posta ve şifreyle girer). Demo girişi `demo<son 7 hane>@ornek.com` / `Demo1234`. Canlıda sahte Google ve
  Apple yasak: `.env.prod`'a `USER_AUTH_PROVIDER=none`, `APPLE_AUTH_PROVIDER=none` (istemci gelene kadar). API'de 227 test.
- **Test sunucusu eşitlendi (13 Kasım 2026):** veritabanı sıfırlandı, yereldeki katalog ve ayarlar `deploy/veri-aktar.py` ile
  taşındı (kullanıcı verisi taşınmaz). Google girişi açık: konsol `rengarenk-yonetim` (Dahili), üye `rengarenk-uye`
  (Harici; 21 Kasım 2026'dan beri yayında, logo ve marka doğrulaması kök alan adı açılınca). Sahip `kemal.caglar@rengarenksite.com`. SES: alan adı ve
  `bildirim.`/`bulten.` alt alan adları doğrulandı; e-posta `akis` alanıyla işlemsel/ticari yapılandırma kümesine gider
  (`sesBasliklari`, `SES_YAPILANDIRMA_ISLEMSEL/TICARI`); üretim erişimi verildi (19 Kasım 2026'da doğrulandı, günde 50.000). Sırlar sohbete yazılmaz:
  sahip dosyayı `Desktop\gizli\`'ye kaydeder, değerler ekrana basılmadan sunucuya aktarılır. API'de 229 test.
  Google ya da Apple'dan gelen ad, soyad ve e-posta üyelikte kilitli (jetondaki değer yazılır, formdaki yok sayılır).
  Test sunucusunda `VERIFY_CHANNELS=whatsapp` + `KAPALI_TEST=1` (`WHATSAPP_PROVIDER=meta`; `ekran` yedeği 15 Aralık
  2026'da beta herkese açılırken kaldırıldı). **Beta herkese açık (15 Aralık 2026, sahip kararı):** 443 portu herkese
  (site, `api.`, `yonetim.`; SSH yalnızca sahibin iki IP adresine); sahip çevresine test ettiriyor. KVKK standart
  sözleşmesi ve Kurum bildirimi henüz yokken gerçek kişi verisi girmesini sahip kapalı test olarak kabul etti; canlıya
  geçmeden test kullanıcıları silinir. Ödeme, galeri doğrulaması ve EİDS hâlâ sahte (`KAPALI_TEST=1`). Konsol yönlendirmeleri `konsolAdresi` (admin `lib/oturum.ts`) ile:
  kapsayıcıda `req.url` iç adres taşır, `new URL(yol, req.url)` kullanma.
- **Not (14 Aralık 2026):** aşağıdaki katalog maddeleri (TSB, ana liste, VMM, ADEME, kasa kuşakları, nesil fotoğrafı,
  Commons, galeri fotoğrafı, kasa seçimi, `uygunSecenekler`/`kesinSecenekler`/`kasaKusaklari`) tarihçedir; o kod ve
  veri silindi. Geçerli yapı aşağıda "Yeni katalog" maddesinde ve `docs/KATALOG-YENI.md`'de.
- **Katalog doğruluğu (13 Kasım 2026, sahip isteği: adım adım, önce otomobil):** 1. adım Türkiye'de satılan otomobiller
  (yıl, yakıt, marka, model, paket) TSB'den; ayrıştırıcı `TSB_PARSER = '2026-11-13'`. Doğruluk testi
  `packages/catalog/src/tsb/parse-dogruluk.test.ts` (her satır gerçek bir TSB yazımı); yeni kalıp eklerken oraya da ekle.
  `OV` otomatik vitestir; vitesi yazılmamış tip, otomatik ikizi varsa manueldir (`inferManualGearbox`), yoksa bilinmez kalır
  (tahmin edilmez). Hafif ticari seriler `VAN_SERIES`, pickup `PICKUP_SERIES` (`brands.ts`). Adlarda kısaltma `acronymCase`
  (içe aktarma yalnızca büyük/küçük harf farkında adı günceller). Denetim betiği scratchpad `denetim/denetim.mjs`. 2. adım
  teknik özellikler (vites, güç, kasa, ölçüler) sırada; 2006 öncesi (VMM) Türkiye'ye özgü değildir.
- **Ana liste (16 Kasım 2026, sahip kararı):** otomobil ve SUV'de marka, seri ve yılları sahibin elle derlediği liste
  belirler (`packages/catalog/src/ana-liste/liste.ts`, kaynak `ana`, tablo `catalog_lineup`). Her kaynağın marka ve serisi
  içe aktarmada ana listeye yerleşir (`anaYerlestir`: önce `kurallar.ts`'teki kural, sonra ad anahtarı `adAnahtari`);
  ad benzerliği yetmeyen her durum (alt seri: Kona → Kona Elektrik, farklı ad: Lantra → Elantra, TSB yazım hatası)
  marka marka kuralla bağlanır; kural yazarken TSB tip adına bak, tahmin etme. Liste ya da kural değişince
  `ANA_LISTE_SURUM`'u artır: bütün kaynaklar (`anaKural(...)` ayrıştırıcı sürümü) yeniden işlenir; arşiv için sunucuda
  `katalog:yukle --arsiv`. Yıllar = liste ∪ TSB ∪ yerli (sahip: "birleştir"); vehicle-makes-models tipleri yalnızca
  listedeki serilerde ve bu yıllarda görünür; TSB'de olup listede olmayan seri katalogda kalır (sahip kararı). Kaynak
  konsoldan kapatılırsa eski davranış döner (adlar kalır). Seri anahtarında "+" `arti` olur (206 ≠ 206+). Kural
  çıkarma raporu scratchpad `mm/rapor.py`, tip adı arama `mm/ara.py`. Listedeki bütün markalar bağlandı; kural
  seçenekleri: `tip` (tip adında desen), `yakit`, `ilkYil`, `sonYil`, `marka` (TSB'de başka marka altında: Citroen DS3 → DS,
  FIAT Doğan → Tofaş), `kaynak: '*'` (seri adı ne olursa olsun desen: BMW "320I/4"). Kural ve ad tutmazsa tip adının
  baştaki 1–3 kelimesi bir liste serisinin adıysa ona bağlanır (`basKelimeler`: "LE SABRE (1600)"). Eski TSB yazımları
  `ESKI_KURALLAR` (kurallar.ts sonu); rapor scratchpad `mm/eski-rapor.sql`, deneme `mm/dene.mjs`.
  TSB ayrıştırıcısı `2026-11-17-1`: kısaltılmış vites yazımları (GEARTRO, 9TRON, 8A/T), elektrikli otomobil otomatik;
  eski listelerdeki "İ" küçük harfte birleşik nokta bırakmaz ("Binek", "Şahin").
  Otomobil ve SUV marka seçimini ana liste belirler (sahibin Aixam itirazı, 16 Kasım 2026): `GET /catalog/makes`
  bu kategorilerde yalnızca ana listede serisi olan markaları ve yerli klasik markalarını (Anadol) döndürür; listede
  olmayan markaların kayıtları silinmez, ticari ve motosiklette görünür. Eski TSB'de üretici/ithalatçı birlikte
  yazılmış markalar `MARKA_ADI`'nda ("Fiat/Tofaş" → Fiat, "Chrysler/Jeep" → Jeep, "Ford/Otosan", "Peugeot (Karsan)",
  "Mercury/Ford"); "Willys/Jeep", Dodge/Fargo ve "Rolls-Royce/Bentley" seri adları dağınık olduğu için bağlanmadı.
  Arşivde aynı kodlu tip, markası `markaKanon` ile aynıysa (eski yazım ya da kuralla taşınan marka) yeni markaya geçer.
  Ayrı satılan iki kelimelik seriler TSB'de ilk iki kelimeden (`TWO_WORD_SERIES`: "PASSAT CC" → VW CC, "TIGUAN ALLSPACE",
  "MEGANE SCENIC", "CLIO SYMBOL", "LEGACY OUTBACK"); ikinci kelime paket sayılmaz. Eski Mercedes "280 SL", "450 SLC" SL/SLC'ye.
  Ayrıştırıcı ve ana liste sürümü `2026-11-17-1`. API'de 236, katalogda 65 test.
- **Türkiye'ye özgü tipler, bütün yıllar (16 Kasım 2026, sahip isteği: "10 paketin 3'ü Türkiye'de"):** TSB listesi yalnızca
  Türkiye'de satılan motor ve paketleri taşır. 2006–2019 listeleri (eski siteler adl.tsrsb.org.tr, tsrsb.org.tr,
  tsb.org.tr) İnternet Arşivi'nden `TSB_ESKI` (`packages/catalog/src/tsb/eski.ts`) ile `katalog:yukle --arsiv` sırasında
  indirilir; 2006 listesi 1993'e iner, "15 model yılından eski araçlar" listeleri (2010–2016, kodsuz; kimlik
  `kodsuzMarka`/`kodsuzTip`, cm³ yazımı `eskiHacim`) 1950'ye. Eski Excel (.xls, BIFF) okuyucu `xls.ts` (testte `xlsYaz`).
  Tip kodları bugünkü listeyle aynı (bazı yıllarda "003" gibi sıfırlı yazılır, okuyucu sıfırsız yapar); arşivde en yeni dosyanın yazımı geçerli, başka markadaki aynı kod birleşmez
  (motosiklet kodları yeniden kullanılmış). Seri sayfasında bir yılın TSB ya da yerli tipi varsa o yıl dünya geneli
  listenin (vehicle-makes-models) tipleri gösterilmez. Yerelde önceden indirilmiş dosyalarla `katalog:yukle --arsiv <klasör>`.
  API'de 233, katalogda 58 test.
- **Teknik özellikler (16 Kasım 2026, sahip isteği: "paketlere göre teknik özellikler, Türkiye'ye göre"):** kaynak `ademe`
  (ADEME araç onay verisi, Fransa; Licence Ouverte, atıf zorunlu): yıllık dosyalar 2001–2015 (`ADEME_DOSYALAR`, 2002 ve 2004
  yok) ve ayda bir güncel liste (data.ademe.fr). `packages/catalog/src/ademe.ts` okur (seri `ademeYerlestir`: BMW "320d" →
  3 Serisi, "CLASSE C" → C Serisi), aynı sürümün CNIT satırlarını birleştirir; `catalog_specs` (silinmez, güncellenir).
  `CatalogSpecService` (`catalog-spec.service.ts`) TSB/yerli tipini aynı marka, seri, yakıt, yıl (yayın yılı ya da bir önceki),
  güç ±2 hp (yoksa hacim) ve vites türüyle eşleştirir (`teknikEslestir`; yakıt ya da güç/hacim yoksa eşleşmez) ve
  `catalog_variant_specs`'e özet yazar (türetilmiş, her eşleştirmede baştan). Katalog değişince işçi yeniden eşleştirir
  (imza: ayrıştırıcı + son içe aktarma). Seri ayrıntısında `models[].teknik`; gösterim ortak `teknikSatirlari`
  (web ve mobil sihirbazda model seçilince). Yerelde `katalog:yukle --ademe`, sunucuda `run --rm api node dist/cli/katalog-yukle.js
  --ademe`. 2016–2024 yılları EEA erişimiyle dolacak. API'de 235, katalogda 63, ortak pakette 130 test.
- **Sihirbaz 3. ve 5. adım (17 Kasım 2026, sahip isteği):** kurallar ortak `packages/shared/src/sihirbaz.ts`: kasa ve makyaj
  tek seçilir (değer yine `[kod]`; başka kasa için alternatif), kasa seçilince yıl kasadan gelir, "Yılı kendim gireceğim"
  seçilirse kasa seçilmez; yakıt, vites ve kasa tipi kasanın tiplerine göre daralır (`uygunSecenekler`; seri ayrıntısında
  `tipler`, bilinen değer %80'den azsa daraltılmaz); hasar kaydı, motor hacmi ve gücü sorulmaz (`SIHIRBAZDA_SORULMAZ`,
  şemada durur); sorular adım adım açılır (`kriterSirasi`, `acikSoruSayisi`, "Fark etmez" oturumluk). Bütçe tek rakam:
  taban alan yine `range`, sihirbaz `{ max }` yazar (eşleşme ve arama değişmedi; deney kollarında da tek değer). Adım
  tanıtımı `SIHIRBAZ_TANITIM`, görülenler `users.tanitim` (`POST /me/tanitim`). Açıklama biçimi `aciklama.ts`
  (`[k]`, `[i]`, `[renk=mavi]`, `[boyut=buyuk]`; HTML saklanmaz, sınır düz metne); herkese açık gösterimde
  `hideDemandDescription`, tarama ve yasaklı kelimede `aciklamaDuz`. Talep sayfasında açıklama sabit yükseklikte kaydırılır
  (web `components/aciklama.tsx`, mobil `components/aciklama.tsx`). Yeni bir yerde açıklama gösterirken bunları kullan.
- **Ayrıntılı teknik özellikler ve kesin kasa tipi/çekiş (17 Kasım 2026, sahip isteği):** vehicle-makes-models
  `vehicle-data-json.zip` motor kayıtları (`packages/catalog/src/vmm-teknik.ts`, `VMM_TEKNIK_PARSER`): 0-100, azami hız,
  tork, silindir, çekiş, kasa (nesil adından), ölçüler, depo, bagaj, tüketim, lastik, fren; `catalog_specs` kaynak `vmm`
  (`year_end`, `drive`, `body`, `details`). Makul olmayan değer alınmaz (`MAKUL`); Türkiye'deki adı farklı seri
  `SERI_ESLERI` (Tipo → Egea, Passat CC → VW CC, Accent → Accent Blue). TSB tipine güç ±2 hp, yakıt, yıl ve vitesle eşleşir
  (`vmmEslestir`); `catalog_variant_specs` artık kaynak başına satır (ademe, vmm, tsb) ve gösterimde `teknikOku` açık
  kaynakları birleştirir (kapatılan kaynağınki düşer; ADEME tüketim ve ağırlıkta önce). Çekiş ve kasa tipi tip başına
  yalnızca kesinse (TSB adı ya da tek değer; seride TSB'de 4x4 tip varsa adında yazmayan 4x4 değildir). Sihirbazda kasa tipi
  ve çekiş `kesinSecenekler`: seçilen kasa ve paketteki bütün tipler kesin ve en az iki değer varsa sorulur. Talep
  sayfasında "Açıklama | Teknik özellikler" sekmesi (`teknikBolumleri`, web `components/teknik-tablo.tsx`, mobil aynı
  adla; API `gorunum.alternatifler[].motorlar`). Yerelde `katalog:yukle --ademe` iki kaynağı da yükler. API'de 238,
  katalogda 69, ortak pakette 141 test.
- **Her talep görselli (17 Kasım 2026, sahip isteği; Karar 24, 34):** fotoğraf nesle, kasa kuşağına ya da seriye
  (`catalog_images.series_id`, isteğe bağlı `year_from/year_to`) bağlanır; seçim kuralı tek yerde
  (`apps/api/src/catalog/photo-pick.ts` `talepFotosu`: kodlu kasa → kuşak → yıl → model geneli → en yakın nesil),
  veritabanı tarafı `catalog/talep-foto.ts` (`fotoVerisi`, `talepFotolari`); talep sayfası, arama dizini ve konsol kuyruğu
  bunu kullanır, yeni bir yerde talep görseli gösterirken de bunu kullan. Fotoğraf yoksa web ve mobil
  `components/arac-kapak.tsx` (`AracKapak`, ton `kapakTonu` ortak pakette) gösterilir. Konsol Entegrasyonlar › Araç
  görselleri (`/entegrasyonlar/fotograflar`): görsel bekleyen talepler, elle yükleme (`origin = yukleme`, lisans
  `GORSEL_LISANSLARI`), değiştir (`degistir`), kaldır (`status = kaldirildi`). Fotoğraf değişince aynı işlemde
  `katalog.fotograf_degisti` (işçi serinin taleplerini dizinde yeniler); görselsiz yayına giren talepte `talep_gorseli`
  uyarısı. Kartlarda bütçe tam rakam (`compactBudget` artık kısaltmaz). API'de 241 test.
- **Teknik özellik bildirimi ve elle düzeltme (17 Kasım 2026, sahip isteği):** talep sayfasının teknik sekmesinde "Bir
  değer yanlış mı? Bildir" (`POST /demands/teknik-bildir`, `catalog_spec_reports`, olay `katalog.teknik_bildirildi` →
  `teknik_hata` uyarısı). Konsol Katalog › Teknik özellikler (`/teknik-ozellikler`, uçlar `staff/catalog/teknik/*`,
  `TeknikDuzeltmeService`): bildirim kuyruğu, araç ara, motor sürümü (model) başına düzeltme ya da ekleme, isteğe bağlı
  yıl aralığı (`catalog_spec_overrides`, silinmez, kaldırınca `kaldirildi`). Düzeltme okunurken uygulanır:
  `duzeltmeleri` (`catalog/teknik-duzeltme.ts`) + ortak `duzeltmeUygula`; eşleştirme yeniden çalışınca kaybolmaz. Yeni
  bir yerde teknik özet gösterirken bunları uygula. Alanlar ortak `TEKNIK_ALANLARI`. Konsol menüsünde Katalog › Araç
  görselleri ("N görselsiz") ve Teknik özellikler ("N bildirim") rozetli. Talep sayfasında fotoğraf kırpılmadan sığar
  (kenarlar bulanık kopya), tıklanınca tam ekran (`components/gorsel-buyut.tsx`; mobilde Modal). Teknik sekmesi talepte seçilen yakıt,
  vites, kasa tipi ve çekişe uyan tiplerden (`tipSecimeUyar`, 18 Kasım 2026: otomatik Clio'da "manuel" yazıyordu); vites
  türü tipin TSB adından, kaynakta eşleşmesi olmayan tipte adından vites ve güç (`tipTeknik`, kaynak `tsb`). Tip özeti
  okurken `teknikOku` yerine `tipTeknik` kullan. API'de 243, katalogda 72, ortak pakette 144 test.
- **Teknik özellik ve donanım girişi (18 Kasım 2026, sahip isteği):** konsol Katalog › Teknik özellikler'de "Bilgisi
  eksik araçlar" (`TeknikDuzeltmeService.eksikler`, eksik alanlar ortak `teknikEksikleri`) ve düzenleyicide "Metinden
  doldur": yapıştırılan metin ortak `teknikMetniOku` (`packages/shared/src/teknik-metin.ts`) ile okunur, tanınmayan
  satır `okunamayan`'a düşer (tahmin edilmez; yeni bir etiket yazımı eklerken `KURALLAR`'a ve testine ekle).
  `catalog_spec_overrides.trim_id` (pakete özel kayıt yalnızca o paketi seçen talepte) ve `equipment` (donanım,
  `DonanimGrubu[]`). Okurken `elleGirilenler` (değerler ve donanım birlikte). Yeni özet alanları: `segmentler`,
  `kapilar`, `koltuklar`, `gucDevir`, `torkDevir`, `sanzimanlar`; talep sayfasında Genel ve Donanım bölümleri.
  Kayıt vitese de bağlanır (`catalog_spec_overrides.gearbox`; aynı paketin manuel ve otomatik tipi ayrı bilgi taşır):
  talep sayfasında motor sürümü ve vites başına ayrı sekme ("1.0 TCe · Otomatik"), kayıtlar `elleKayitlari` +
  `kayitlariSec` ile tip grubuna (paket, vites; genelden özele) uygulanır. Konsolda "Düzenle" yeni kaydı eskisinin
  yerine koyar (`yerine`, eski kayıt `kaldirildi` + `replaced_by`), düzenleyici kaydın uygulanacağı TSB tiplerini
  listeler, "Araç ara" Marka → Model → Motor seçimidir. API'de 245, ortak pakette 147 test.
- **Teknik tablo düzeni ve yeni tasarım (18 Kasım 2026, sahip isteği):** tablonun satırları ortak `TEKNIK_SATIRLAR`'da
  (anahtar, bölüm, etiket, değer); kayıtta `hidden_rows` (o araçta gösterilmez, eksik sayılmaz) ve `extra_rows`
  (`EkSatir`; yeni bölüm de olabilir). `duzeltmeUygula(o, degerler, duzen)`: üçüncü argüman `kayitlariSec(...).duzen`;
  yeni bir yerde özet gösterirken bunu da geçir. Yeni tablo satırı eklerken `TEKNIK_SATIRLAR`'a ekle (`teknikBolumleri`
  ve konsoldaki "Göster" işareti oradan). Öne çıkan kutular `teknikOneCikanlar`. `teknikMetniOku` tanınmayan satırları
  `ekAdaylari` olarak döner (bölüm `bolumEsle`). Web telefon görünümü: kenar menüler `rr-yalniz-genis` ile telefonda
  gizlenir, Hesabım bağlantıları ☰ çekmecesinde (`OGELER`); yeni bir kenar menü eklerken telefonda ikinci menü bırakma.
  Telefon taraması scratchpad `betik/mobil_tara2.mjs` (e-posta girişi, `RR_GEN` genişlik, taşan öğeleri yazar).
  API'de 246, ortak pakette 151 test.
- **Sıradaki:** Aşama 9 bitti (açık kalanlar plan dosyasında: mobil Meta SDK, Google gerçek bağdaştırıcı, ajanın
  yapay zekâ yorumu); AWS Lightsail'de kapalı test sunucusu çalışıyor (`deploy/README.md`, sürüm kurma adımları orada;
  AWS CLI profili `rengarenk`, bu bilgisayardaki `default` profiline dokunma; e-posta Amazon SES ile, Karar 50, hazır); kalan
  yedek, izleme, SOPS (`.env.prod` ve `.env.iade`). Bir sprint bitince plan kutularını işaretle ve README'yi güncelle.
- **Canlıya geçiş (19 Kasım 2026, sahip kararları):** liste `docs/CANLIYA-GECIS.md` (iş bitince kutusunu işaretle).
  Canlı sunucu bugünkü `rengarenk-1` (açılıştan önce test kullanıcıları silinir), ödemesiz açılış ve önce kapalı beta,
  imajlar sunucuda derlenir (`deploy.yml` kullanılmaz), mobil paket adı `com.rengarenksite.app`. Şahıs şirketi
  kurulana kadar SMS yok: `SMS_PROVIDER=none` (`NoSmsSender`; SMS bildirimi "atlandı"), `VERIFY_CHANNELS=whatsapp`
  (none iken `sms` kanalı env.ts'te reddedilir). Barındırma yeri Frankfurt (avukat görüşü, 21 Kasım 2026; İstanbul
  Local Zone'a geçilmez, standart sözleşme ve bildirim yine zorunlu); avukat bilgi notu PDF'i masaüstünde, üreten betik scratchpad `avukat/pdf_yap.py`. API'de 247 test.
- **İYS elle (21 Kasım 2026, sahip kararı; Karar 49):** entegratör yok, ticari ileti İYS sorgusuz gider. Onay ve retler
  kanal başına (EPOSTA, MESAJ) `iys_records`'a yazılır (`apps/api/src/notifications/iys.ts` `IysKayitService.esitle`;
  işçi `iys.izin_degisti`, `hesap.telefon_degisti`, `hesap.kapatildi` olaylarında). Konsol › Rıza ve çerez kayıtları ›
  İYS'ye aktarım: paket (`iys_batches`, en fazla 50 satır: İYS dosya sınırı) İYS Web'in resmî CSV biçiminde iner (`iysCsv`; Windows-1254, onay 1/ret 0, `GG-AA-YYYY`, telefon +90'sız; biçim `Ornek_Bireysel.csv`'dan, testi `iys.test.ts`), "Yüklendi" işaretlenir; 2 iş gününde `iys_aktarim` uyarısı. Ticari e-posta ve SMS yalnızca İYS'ye yüklenmiş onaya gider (`iysYukluOnay`: son kayıt ONAY, adres bugünkü, paket yüklendi; `NotificationService.kanallar` ve segment ulaşımı; testte `iysYuklendi(app, id)`). Üyelikte ve galeri başvurusunda (web, mobil) ticari onay kanal kanal (`ticariKanallar`, `TICARI_ILETI_KUTU`; işaretlenen kanalın kampanya tercihi `ConsentService.ticariKanallariAc` ile aynı işlemde açılır), mobil üyelikte kutu yok (Ayarlar).
  Ticari onayı, kampanya kanalını ya da e-posta/telefonu değiştiren yeni bir yol eklersen aynı işlemde
  `iys.izin_degisti` olayı yaz. Satırlar silinmez. API'de 254 test.
- **SMS'in yerine WhatsApp (22 Kasım 2026, sahip kararı; Karar 48, 49):** bildirim kanalı `sms` → `whatsapp`
  (`PREF_CHANNELS`, göç `20261201000054_sms_yerine_whatsapp`: SMS tercihleri taşındı, eski kampanya SMS onayları İYS'ye
  ret). Kritik iletiler (`talep.suresi_doluyor` son gün, `abonelik.odeme_basarisiz`) Meta Cloud API'nin onaylı utility
  şablonlarıyla (`NotifyTemplate.whatsapp`: `sablon`, sırayla `parametreler`, `onizleme`; gönderici `sms/whatsapp.ts`,
  `WHATSAPP_PROVIDER` meta/none/console/test, canlıda none ya da meta). WhatsApp metni Meta'da; konsoldan değişmez,
  yeni kritik ileti eklersen Meta'da şablonu onaylat ve `CANLIYA-GECIS.md`'ye yaz. Kampanya SMS ya da WhatsApp'tan
  gitmez (`NOTIFY_TOPICS.kampanya.kapali`, `ticariKanallar` yalnızca e-posta ve bildirim; İYS'de MESAJ yalnızca eski
  onayların reti). SMS altyapısı kapalı yedek: yalnızca doğrulama kodunun yedeği (`VERIFY_CHANNELS=whatsapp,sms`).
  Arayüzde "SMS kodu" yerine "WhatsApp kodu". API'de 255 test.
- **Galeri denemesi ve rehberler (23 Kasım 2026, sahip kararı):** canlı ayarlarda sahte galeri doğrulaması, EİDS ve
  ödeme yalnızca `KAPALI_TEST=1` iken izinli (env.ts); test sunucusunda üçü `fake`, herkese açılırken `none`. Galeri
  daveti artık bildirim gönderir (`galeri.davet_edildi`: o numarayla hesabı olan kişiye uygulama içi ve e-posta).
  Sahibin rehberleri: `docs/GALERI-TEST-REHBERI.md`, `docs/UCRETLER-VE-GIDERLER.md`, `docs/YAPILACAKLAR.md` (sıralı
  yapılacaklar; avukat işleri sahibin isteğiyle yapılmış sayıldı). Bir adım bitince oradaki kutuyu da işaretle.
  EİDS kuralı: ilanı yalnızca sahibi, eşi, 1.–2. derece yakını ya da sahibin e-Devlet'te yetkilendirdiği galeri
  verebilir; bizde yalnızca galeri ilanı var. Canlıda EİDS erişimi gelmeden galeri kara taşıtı ilanı yayına giremez.
  API'de 256 test.
- **Expo ve Firebase (24 Kasım 2026):** Expo hesabı `www.rengarenksite.com`, proje ve slug `rengarenksite`
  (`app.json` `owner`, `extra.eas.projectId`), `apps/mobile/eas.json` profilleri `test` (APK, beta) ve `production`.
  Firebase projesi `rengarenksite-firebase`; ayar dosyaları Git dışında, EAS'ta dosya değişkeni, `app.config.ts` okur.
  Sunucu hizmet hesabı `rengarenk-push` (yalnızca FCM). Anahtarı `Desktop\gizli\firebase-push-hizmet-hesabi.json`;
  anahtar oluşturma kuralı yalnızca bu projede kapalı.
  **iPhone / TestFlight (15 Aralık 2026):** profil `testflight` (mağaza dağıtımı, beta adresleri, `credentialsSource:
  local`). İmza Git dışındaki `apps/mobile/credentials.json`'dan: gizli klasörde `ios-dagitim/` (Apple Distribution
  sertifikası `dagitim.p12` + `p12-sifre.txt`, profil `rengarenksite-appstore.mobileprovision`; ikisi de 15 Aralık
  2027'ye kadar). Sertifika ve profil App Store Connect API anahtarıyla (`AuthKey_ALX2W27NDJ.p8`, Key ID ALX2W27NDJ,
  Issuer 08824ee0-8ef7-4534-ba1a-81467cd9ab14) oluşturuldu; EAS etkileşimsiz kipte kendisi oluşturamıyor. App Store
  uygulama no 6842370442 (`submit.testflight.ios.ascAppId`); gönderme `eas submit --profile testflight` ve
  `EXPO_ASC_API_KEY_PATH`/`EXPO_ASC_KEY_ID`/`EXPO_ASC_ISSUER_ID` ortam değişkenleriyle.
- **Fatura: Nilvera (2 Aralık 2026):** `EARSIV_PROVIDER=nilvera` (`apps/api/src/payments/nilvera.ts`), test ortamında
  denendi; sözleşme imzalandı, canlı anahtar `nilvera-api-key.txt`, seriler e-Arşiv `ARR`, e-Fatura `RGR` (6 Aralık 2026). Alıcı e-Fatura mükellefiyse e-Fatura, değilse e-Arşiv (Nilvera bunu engellemez, denetim
  bizde); ETTN sipariş no'dan türetilir, yeniden denemede ikinci fatura kesilmez. `NILVERA_ORTAM=canli` yalnızca gerçek
  PayTR ile. e-Arşivde durum "unknown" = rapor gece gidecek, hata değildir. İade belgesi
  (sahip onayı 2 Aralık 2026; para iadesi ve kilit değişmedi): `refundDocumentKind` (ortak `refunds.ts`), işçide
  `issueRefundInvoice`: kullanılmamış bireysel tam iade 7 gün içinde → e-Arşiv iptali; diğerleri `refund_invoices.kind`
  gider_pusulasi / alici_faturasi ile konsolda belge bekler (`refund-document.service.ts`, uyarı `iade_belgesi`). e-Gider
  API'si T.C. kimlik no ve onay kodu ister, bu yüzden bağlı değil. Fatura açık adresi `billing.adres`:
  bireyselde ödeme ekranından (zorunlu), galeride `gallery.address`.
  Test ortamı başka firmalarla ortaktır, yalnızca uydurma veri. Gizli klasör artık
  `Desktop\Rengarenk Proje Harici\gizli\` (`nilvera-test-api*.txt`, 31 Ocak 2027'ye kadar geçerli). API'de 266, ortak pakette 153 test.
- **iPhone push (3 Aralık 2026):** Android Firebase, iPhone doğrudan Apple (`ApnsPush`, HTTP/2, `APNS_KEY` base64 .p8,
  `APNS_KEY_ID`, `APNS_TEAM_ID`; `PlatformPush` cihaza göre seçer). Uygulama Apple'ın cihaz anahtarını kaydeder, Firebase
  SDK'sı yok ve eklenmez. Ek veri APNs'te `body` altında (expo-notifications oradan okur). `*.p8` Git dışında. WhatsApp
  hattı Netgsm 0850 510 05 17 (Meta kaydı sürüyor).
- **Marka adı Rengarenksite (3 Aralık 2026, sahip kararı):** görünen her metinde "Rengarenksite" (logo yazısı
  "rengarenksite"; ekler "Rengarenksite'nin, 'de, 'ye"); ajan "Rengarenksite Ajanı". Teknik adlar ("rengarenk" veritabanı,
  `@rengarenk/*`, `rengarenk://`, buluş anahtarı `rengarenk`) değişmez. Uygulanmış göçlere dokunulmaz. Uygulama simgesi
  `apps/mobile/assets`, logo dosyaları `Rengarenk Proje Harici\Rengarenk PNG JPEG\Rengarenksite Logo`.
  **Görsel kuralı (sahip, 3 Aralık 2026):** yeni üretilen her gönderi, hikâye, Reels, banner ve belgede logo yazısı
  "rengarenksite" (bu klasörden); eski oluşturulmuş gönderi ve videolar düzeltilmez.
- **Apple bağlantısını kesme (3 Aralık 2026):** Apple ile ilk girişte yetki kodu yenileme anahtarına çevrilir
  (`auth/apple-tokens.ts`), `users.apple_refresh`'te şifreli durur; hesap kapanınca `hesap.apple_kes` olayıyla işçi Apple'da
  iptal eder. Ayar `APPLE_GIRIS_KEY` (.p8 base64), `APPLE_GIRIS_KEY_ID`; yoksa giriş çalışır, anahtar saklanmaz. Yasal
  taslak dosyasında "Avukat notu" ve "İç süreç notu" paragrafları metne girmez. API'de 272 test.
- **Künye (5 Aralık 2026):** yasal metinlerin dokuzuncusu (`kunye`, web `/kunye`, alt bilgide ve mobilde bağlantı); taslak
  `06-yasal-metin-taslaklari.md` › 9 (avukata sorular artık 10. bölüm), dolu sürüm gizli klasörde. 6 Aralık 2026'da dokuz yasal metnin hepsi sahip onayıyla yayında (künye s.2).
  Esnaf sicil 118630, Yomra Esnaf ve Sanatkârlar Odası (oda sicil 4111), KEP `kemal.caglar.2@hs01.kep.tr`. EİDS başvurusu
  eids@ticaret.gov.tr'ye e-postayla (Firma Kodu, sunucu IP'si, `returnUrl` `https://rengarenksite.com/eids/donus`).
  Gerçek EİDS akışı `docs/EIDS-REHBERI.md` (9 Aralık 2026): kişi bir kez e-Devlet'e girer (Faz 1, ad + soyad +
  kullanıcı kodu döner, T.C. kimlik no gelmez), plaka sorgusu anında yanıt verir (Faz 2, marka/ticari ad/model yılı
  ilanda değiştirilemez, `ilanSuresi`). Bugünkü `eids.ts` "istek aç, bekle" varsayımıyla yazıldı ve garaj T.C. kimlik
  no alıyor; erişim gelince rehberin 4. bölümüne göre değişir. Garaja eşin ve 1.–2. derece kan hısımının aracı da
  girer (sahip kararı 9 Aralık 2026, Karar 60; EİDS kuralıyla aynı). Başvuru e-postası 9 Aralık 2026'da gönderildi
  (dönüş adresleri `rengarenksite.com` ve `beta.rengarenksite.com` `/eids/donus`); Bakanlığın yanıtı bekleniyor.
- **Garajım (7 Aralık 2026, Karar 60–64, sahip kararı):** `apps/api/src/garage/` (`garage.service.ts`, uçlar `/garaj/*`,
  işçide EİDS yoklaması, `talep.yayinlandi` → alıcı bildirimi, sabah 09.00 günlük iş), `packages/shared/src/garage.ts`,
  tablolar `garage_vehicles`, `garage_photos`, `garage_forwards`, `garage_notices`, `garage_reminders`, talepte
  `trade_vehicle_id`/`trade_cash_tl`, mesajda `garage_vehicle_id`. Garaj yeri tablo tutmaz: 1 ücretsiz + son 12 aydaki
  `entitlement_ledger` `garaj_yeri` satırları (iade eksi satırla yeri düşürür; iade koduna dokunulmadı); ürün `garaj_yeri`
  (`hemenBaslar`). Fiyat listesinde olmayan yeni ürün `kitapAninda` içinde başlangıç fiyatıyla tamamlanır. Plaka ve T.C.
  kimlik no `SecretBox.forGarage` ile şifreli, EİDS kararından sonra silinir (plakadan yalnızca özet). Fotoğraf ve rapor
  imzalı bağlantıyla (`garage-links.ts`, 7 gün); araç çıkınca ve hesap kapanınca dosyalar silinir. Eşleşme
  `evaluateMatch(..., { kimden: 'sahibinden', fiyatYok })`. Takas kartı `garage/trade-card.ts` (talep sayfası `takas`),
  arama süzgeci `takas`. Anahtar `garaj` (uçlar `GarajAcik` ile kapalı); canlıda EİDS gelene kadar kapalı. Garaj
  bildirimleri WhatsApp'tan gitmez (Meta şablonu yok). Testte ek yerin bitişi `garaj.gunluk(ilerideBirTarih)` ile denenir
  (hak defteri güncellenemez). API'de garaj testleri `test/garage.test.ts`. Sahibin test rehberi `docs/GARAJ-TEST-REHBERI.md`;
  test sunucusunda `garaj` açık (7 Aralık 2026, sürüm `test-1870437`).
  Sahip kararları (7 Aralık 2026): pazarlık payı `GARAGE_PRICE_TOLERANCE` (±200.000 TL): garaj aracı bütçeden bu kadar
  uzak talebe de "bütçesine yakın" (`uyum`, `fark`) olarak çıkar, iletilir ve alıcı bildirimi alır (`evaluateMatch`
  `fiyatPayi`, `butceFarki`; galeri eşleşmesi değişmedi). Araç sayfası `GET /garaj/:id/sayfa` (sahip, iletilen alıcı,
  yayındaki takas talebini gören), teknik özellikler `DemandService.aracTeknigi`; web `/garaj-araci/[id]`, mobil
  `app/garaj-araci/[id].tsx`. Görseller çerçevede kırpılmadan (bulanık kenar) ve tıklanınca aynı sayfada büyür (yeni
  sekme yok).
  Sihirbazda bütçe ve takas (7 Aralık 2026, sahip kuralı): bütçe taban alanı `konum_iletisim` adımında, açıklamanın altında,
  bütün alternatiflere aynı değer; önce takas seçimi (Takas yok / Garajımdan araç vereceğim / Takas olabilir). Garajdan
  takasta bütçe sorulmaz: iç bütçe = aracın beklenen fiyatı + nakit (`takasKoy`, fiyat garajda yoksa sihirbazda yazılır
  ve araca kaydedilir; fiyat değişince `takasDizini` yeniler). Başkasına iç bütçe gösterilmez: `takasButcesi` ("Takas
  aracı + 350.000 TL"), kartlarda `butceMetni`; arama, favori ve talep sayfası bütçeyi null döner. Ekspertiz şeması ortak
  `boya-semasi.ts` (web `components/arac-semasi.tsx`, mobil `components/talep/ortak.tsx`), sahibin şemasıyla: renkler
  `PAINT_STATES` (orijinal #999999, şemada açığı `BOYA_ORIJINAL_SEMA`; lokal #FE9546; boya #4083C9; değişen #FF5E39),
  parçada B / LB / D (`BOYA_HARF`, orijinalde yazı yok), lejant üstte; "belirtilmemiş" durumu yok, değeri olmayan
  parça her yerde orijinal (sahip kararı).
  Talep sayfasında ilan sahibi bütçenin ve takas kartının üstünde (web sağ sütun, mobil başlık altı). Web üst çubuğunda
  girişliyken kısayollar (`components/ust-kisayollar.tsx`: Taleplerim, Garajım, Mesajlarım, Favoriler ve aramalar; dar
  masaüstünde yalnızca simge, telefonda ☰ çekmecesinde "Hesabım" başlığı altında). Motor kayıtlarında batarya ve menzil
  yalnızca elektrikli ve hibritte (`elektrikliDegilse`, `VMM_TEKNIK_PARSER = '2026-12-07-1'`; benzinli Megane'de 9,8 kWh). Mobil talep sayfasında ilan sahibi şeridi başlığın altında, eylemler alt çubukta.
- **Teknik özellik ve donanım elle girilir (7 Aralık 2026, sahip kararı: "yapay zekâ bunu iyi yapamıyor"):** ajanın
  web araştırması (eski `TeknikAjanService`, `AI_ARASTIRMA_PROVIDER`, görev `teknik_kontrol`, konsolda "Ajanın
  kontrolleri" ve "Bu aracı yeniden araştır") kaldırıldı; teknik özellik ve donanım yalnızca konsoldan elle girilir
  (Katalog › Teknik özellikler). Yapay zekâ teknik özellik araştırmaz, bilgi eklemez. `catalog_spec_checks` tablosu eski kayıtlar için
  durur; ajanın eski düzeltmeleri `teknik_duzeltme` ajan işlemi olarak Ajan sayfasından geri alınabilir. İşçi açılışta
  eski kuyrukları `QueueService.retire` ile siler (bir dinleyiciyi kaldırırken bunu kullan). Talep sayfasının yıl aralığı
  kuralı `demands/teknik-aralik.ts`. Alanlar sahibin listesi `TEKNIK_GUNCEL_ALANLAR` (`eski: true` alanlar talep
  sayfasında ve konsolda yok, veride durur). Donanım yalnızca sabit listeden (`packages/shared/src/donanim.ts`
  `DONANIM_LISTESI`; araca özel seçenekler, ör. metalik boya, spor jant, listede yok): serbest metin `donanimEsle` ile
  listedeki öğeye çevrilir, `donanimDuzenle` kaydı listeye göre sıralar (karşılığı olmayan `disarida`, talep sayfasında
  gösterilmez); konsolda donanım tik kutularıyla seçilir. Yeni donanım öğesi eklerken `donanim.test.ts`'e eşleşme testi yaz.
- **Teknik metni yapay zekâ okur (8 Aralık 2026, sahip isteği):** düzenleyicideki "Metinden doldur" kutusuna sahip
  aracın teknik özelliklerini ve donanımını istediği düzende yazar; `POST staff/catalog/teknik/metin-oku`
  (`catalog/teknik-metin.service.ts`) önce kurallarla (`teknikMetniOku`; "--Bölüm--" işaretsiz başlıklar da tanınır:
  `TEKNIK_BASLIK`, `DONANIM_GRUBU`), sonra yapay zekâyla (görev `teknik_metin`, istem `TEKNIK_METIN_ISTEMI`) okur.
  Yapay zekânın çıktısı ortak `teknik-metin-yz.ts` `teknikYzBirlestir` ile doğrulanır: sayı metinde geçmeli (yalnızca
  litre → cc dönüşümü), seçim alanı listeden, metin değerinin sözcükleri metinde, vites sayısı metinde vitesle yazılı,
  donanım satırı metinde ve öğe `DONANIM_LISTESI`'nde; öğe adındaki nitelik (otomatik, ısıtmalı, çift…, `NITELIKLER`)
  satırda yazmalı (Nova düz "Klima"yı "Otomatik Klima" yapmıştı). Doğrulanmayan `reddedilen`'de konsolda gösterilir.
  Hiçbir şey kaydedilmez; sahip kontrol edip kaydeder. Yapay zekâ kapalıysa ya da hata verirse kural sonucu. İstemi
  değiştirirsen `TEKNIK_METIN_ISTEMI`'yi artır. Görev listesi veritabanında kısıtlı (`ai_task_switches_task_check`):
  yeni yapay zekâ görevi eklerken göçle kısıta da ekle. API'de 283, ortak pakette 163 test.
- **Konsolda kasa seçimi (8 Aralık 2026, sahip isteği: "ilk yıl son yıl burada gereksiz"):** Teknik özellikler
  düzenleyicisinde yıl kutuları yerine sihirbazdaki kasalar (ortak `kasa.ts` `kasaKusaklari`; web ve mobil sihirbaz da
  bunu kullanır, kasa listesini değiştirirken ikisi birlikte değişir). Kasa seçilince kaydın yılları kasanın yılları,
  kasa tipi `catalog_spec_overrides.body` (`kasaGovdesi`); kasaya bağlı kayıt yalnızca tip grubunun bilinen kasa
  tiplerinin hepsi o tipteyse uygulanır (`kayitlariSec(..., govdeler)`; talep sayfasında grup `kasaTipiOf(t.body)`).
  Paket listesi seçilen kasadaki tiplerden. Kasaya uymayan eski kayıt "kayıttaki yıllar" olarak görünür. Metinden
  okurken üretim yılı kasa seçer (ilk yılı ve kasa tipi tek kasaya uyarsa). API'de 284, ortak pakette 164 test.
- **Metinden okuma düzeltmeleri (8 Aralık 2026, sahip bildirimi: manuel Megane'de "benzinlik", "Manuel (manuel)", manuel
  sekmede otomatiğin donanımı):** yapay zekânın metin değeri sözcük sözcük metinde aynen yazılı olmalı (`metindeGeciyor`;
  ek eklenmiş sözcük alınmaz); yalnızca vites türünü söyleyen şanzıman adı ("manuel") alınmaz ve tabloda tekrar yazılmaz
  (`sanzimanTipi`); "Yakıt / Motor Tipi: Benzin / 4 silindir" satırında silindir dışı parça motor tipi; plaka maskesi
  "/" sonrasını almaz (lastik ölçüsü "205/55 R16" plaka sanılıyordu). Konsolda değerlerdeki vites türü seçili vitesle
  uyuşmazsa kayıt engellenir (otomatiğin metni Manuel seçiliyken kaydedilmişti). Ortak pakette 166 test.
- **Ödeme kuruluşu iyzico (8 Aralık 2026, sahip kararı; Karar 12, 38):** PayTR başvuruyu kabul etmedi. iyzico'nun web
  sitesi ölçütleri karşılandı: yasal metinlerin 10. bölümü "Teslimat ve iade şartları" (anahtar `teslimat_iade`, web
  `/teslimat-ve-iade`; avukata sorular 11. bölüm), KVKK, kullanım koşulları ve ön bilgilendirmede PayTR → iyzico (yeni
  taslaklar, yayın sahip onayıyla), web `/hakkimizda`, `/gizlilik` (→ `/kvkk`), alt bilgide ikinci satır ve iyzico logo
  bandı (`apps/web/public/odeme/`; web imajı artık `public` klasörünü kopyalar), ödeme ekranlarında "iyzico ile Öde".
  Tanıtım sitesi çok sayfalı: `deploy/tanitim/yap.py` gizli klasördeki dolu yasal metinden yasal sayfaları üretir
  (şirket bilgisi depoya girmez), ekran görüntüleri yerelde demo veriyle (`deploy/tanitim/kaynak/gorseller`). Ödeme kodu
  henüz PayTR'ye göre; iyzico bağdaştırıcısı ayrı iş (iade yürütücüsüne dokunacağı için önce sahibe sorulur).
- **iyzico bağdaştırıcısı (8 Aralık 2026, sahip onayıyla, iade yürütücüsü dahil):** `PAYMENT_PROVIDER=iyzico`
  (`IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_ORTAM` sandbox|canli; canlıda sandbox yalnızca `KAPALI_TEST=1`).
  İstemci ve imza `apps/api/src/payments/iyzico.ts` (IYZWSv2; yanıt imzası doğrulanır), sağlayıcı `IyzicoPayment`
  (`providers.ts`): ödeme formu çerçevede (`paymentPageUrl` + `iframe=true`), sepet her zaman tek kalem (v2 iade ödeme
  no'suyla), dönüş `POST /odeme/iyzico/donus/:no` (`OrdersService.iyzicoDonus`: sonuç imzalı sorguyla, yoldaki sipariş
  no'suyla aynı olmalı), dönüş gelmezse işçi `housekeeping` formun anahtarıyla (`orders.provider_token`) sorar; sonuç
  işleme tek yerde `OrdersService.isle`. Ödeme no'su `payments.provider_ref` (ödeme satırı yalnızca eklenir, değer
  eklemede). Abonelik: kart kaydeden form (`cardCheckout`), saklı karttan çekim `chargeStored` sonucu yanıtta verir
  (`ChargeResult.notification`). iyzico kart anahtarlarını ve 3D'siz çekimi kendisi açmazsa yenileme "kayıtlı kart yok"
  ile ödemesi beklenen duruma düşer. İade: `IyzicoRefund` (`refund-gateway.ts`, `REFUND_PROVIDER=iyzico`,
  `IADE_IYZICO_*`), yanıt istekle uyuşmazsa "belirsiz". Testte iyzico sahte sunucusu `test/iyzico.test.ts`
  (`vi.stubGlobal('fetch')`). **Sözleşme onaylandı (15 Aralık 2026):** canlı anahtarlar gizli klasörde
  `iyzicoApiAnahtarı.txt`; para çekmeyen denetimle doğrulandı. Canlı iyzico ödenmemiş formun sonucunda 5122 döner:
  `result` bunu bekliyor (null) sayar. Sahip kararı: beta herkese açık olduğu için önce sandbox (sahip sandbox hesabı
  açacak), o zamana kadar test sunucusunda ödeme sahte; iade yürütücüsü (`REFUND_PROVIDER=iyzico`) ödemeyle aynı
  ortamda bağlanır (onaylandı). Nilvera test ortamına gerçek kişi bilgisi gitmez: herkese açık betada fatura `none`.
- **Teknik özelliklerde işlem geçmişi (8 Aralık 2026, sahip isteği):** konsol Katalog › Teknik özellikler › "İşlem
  geçmişi" ve düzenleyicinin altında sürümün geçmişi (`gecmis.tsx`): bütün elle kayıtlar, etkin olan kaldırılır,
  kaldırılan geri getirilir (`POST staff/catalog/teknik/duzeltme/:id/geri-getir`; düzenlenmiş kaydı geri getirmek yerine
  gelen kaydı kaldırır, yani düzenlemeyi geri alır). Kayıt silinmez. Konsolda saatler Türkiye saatiyle (sunucu UTC).
  API'de 291 test.
- **Donanım zorunlu değil, manuelde vites sayısı yok (8 Aralık 2026, sahip isteği):** "Bilgisi eksik araçlar" yalnızca
  eksik değere bakar (donanımsız araç listede kalmaz). Kayıtta `donanim: null` donanıma dokunmaz, `donanim: []` o paketin
  önceki donanım listesini kaldırır (`kayitlariSec`); konsolda bütün işaretleri kaldırmak boş liste gönderir. Manuel vites
  her yerde yalnızca "Manuel" (`vitesYaz`, "Vites sayısı" satırı manueli saymaz; kaynaktaki sayı veride durur); konsol
  kutusunda "manuel", "otomatik:7" yazılır (`vitesKutuMetni`, `vitesKutuOku`). Ortak pakette 166 test.
  Konsolda kasa seçimi paketi sıfırlamaz: yeni kasanın verisi gelince paket o kasada satılmıyorsa (`paketKasada: false`,
  API seçili paketi listede tutar) sıfırlanır ve paket kutusunun altında söylenir; "Düzenle" eski kaydı olduğu gibi yükler.
- **Kasa kasa tipini belirler (7 Aralık 2026, sahip bildirimi: Megane'de sedan kasa seçilince kasa tipinde hatchback
  çıkıyordu):** sihirbazda seçilen kasanın gövdeleri (`Kusak.govdeler`) `KriterSecimi.govdeler` ile verilir;
  `secimTipleri` gövdesi bilinen tiplerden yalnızca kasanın kasa tipindekileri alır (yakıt, vites, çekiş de buna göre),
  kasa tek tipteyse kasa tipi sorulmaz ve `kasadanKasaTipi` ile talebe yazılır (yıl gibi kasadan gelir). Gövdesi
  bilinmeyen kasada eski davranış (tahmin yok).
- **Talep metninin moderasyonu (7 Aralık 2026, sahip isteği; Karar 41, 42):** `talep.yayinlandi` ve `talep.guncellendi`
  olaylarında işçi `ModerationService.ajanTalepIcerik` çalıştırır: başlık ve açıklama yapay zekâyla (görev `moderasyon`,
  istem `talep-icerik-v1`) ve küfür kuralıyla (`kufurVar`, ortak `moderation.ts`; yapay zekâ kuralın yakaladığını temiz
  sayamaz) denetlenir; sorun (`TALEP_ICERIK_SORUNLARI`: kufur, hakaret, alay, nefret, cinsel, alakasiz) varsa ajan kaynaklı
  `uygunsuz_icerik` şikâyeti (yüksek öncelik) ve `agent.kaydet` (`talep_icerik`, geri alınmaz) aynı işlemde; talep yayında
  kalır, karar moderatörde. Aynı metin bir kez (`demands.content_check_hash`), açık şikâyet varken yenisi açılmaz, ajan
  durduysa yapılmaz. Kural listesine yeni kök eklerken yanlış eşleşme testine ("sıkıştırma", "Golf MK7") bak.
  API'de 285 test.
- **İlan yönetimi (7 Aralık 2026, sahip kararı; Karar 13, 41):** konsol Talepler ve portföy üç sekme (Talepler, Galeri
  araçları, Garaj araçları; ortak `packages/shared/src/listings.ts` `LISTING_TABS`), "Taslaklar" süzgeci, satıra
  tıklayınca ayrıntı (fotoğraflar, fotoğraf kaldırma, başlık/açıklama düzeltme; üstte tek ilan için işlem düğmeleri:
  yalnızca o satırı seçip işlem çubuğunu açar, sahip bildirimi 7 Aralık 2026). API `apps/api/src/moderation/listings.service.ts`
  ve `listings.module.ts` (ayrı modül: `GarageModule` → `MessagesModule` → `moderation.module.ts` döngüsel içe aktarma
  yaptığı için; `GarageModule`'ü içe aktaran bir şeyi `moderation.module.ts`'e koyma). "Yayından kaldır" moderasyon
  cezası değildir (şikâyet ve itiraz açılmaz, bildirim isteğe bağlı `bildir`): talepte `PASSIVE`, `passive_reason = yonetim`
  ve `staff_removed_note`; galeri aracında (yalnızca yayındaki) `PASSIVE` ve `staff_removed_at/note`; garaj aracında
  `BEKLEMEDE` ve `staff_removed_at/note`. Sahibi kendisi yeniden yayına alamaz (409, ekranlarda "Rengarenksite ekibi
  kaldırdı" ve "Destek ekibine yaz", alan `yonetimNotu`). "Yayına al" hem yönetim kaldırmasını hem moderasyon gizlemesini
  geri alır (`ModerationService.gizlemeyiGeriAl`, şikâyette `reversed_at`); süresi dolmuş talep `sure_doldu` kalır, süre
  ayrı uzatılır (`POST staff/listings/talep/sure`, gün sonu +03:00, en fazla 366 gün, hak harcanmaz). Kullanıcı kartında
  "Bütün ilanlarını kaldır" (`POST staff/listings/kullanici/:userId/kaldir`). Yetkiler `ilan.yonet` (kaldır, yayına al,
  düzelt, fotoğraf), `ilan.sure`, `ilan.toplu_kaldir`; eski işlemler (gizle, düzeltme iste, kategori, belge) `sikayet.coz`
  ile; işlem başına yetki `LISTING_ACTION_PERMISSION`, uçlarda `RequireAnyPermission`. Bildirimler `ilan.kaldirildi`,
  `ilan.yeniden_yayinda`, `ilan.duzenlendi`, `talep.sure_degisti`. Göç `20261207000061_ilan_yonetimi`. Not:
  `pnpm db:migrate --create-only` Prisma'nın tetikleyici ve yabancı anahtarları silen bir "x" göçü üretebilir; göç
  klasörüne bak, böyle bir göçü tutma ve uygulama. Öne çıkarmayı kaldırma ve kalıcı silme yapılmadı (sahip kararı; talepler
  silinmez, Karar 09). Kod temizliği (7 Aralık 2026): kullanılmayan dışa aktarımlar ve yalnızca testte yaşayan işlevler
  silindi (eski OTP şemaları, `matchScore`, `weightsOf`, `donanimOku/Yaz`, `butceDegeri`, `kartOranCss`, `DbErrorCode` vb.; RR kodlarının anlamı Teknik tasarım §7); dışa
  aktarılıp yalnızca kendi dosyasında kullanılan adlar kaldı. API'de 287, ortak pakette 155, katalogda 73 test.
- **Yeni katalog (14 Aralık 2026, sahip kararı; Karar 33, 34):** katalogun tek kaynağı sahibin elle derlediği dosya
  (kategori başına; ilki otomobil `Otomobil-full-excel-14122026.csv`, `Desktop\Rengarenk Proje Harici\KatalogVerisi\`,
  depoya girmez). Dosya olduğu gibi kullanılır: hata ya da eksik sayılmaz, düzeltilmez, tahminle tamamlanmaz. Okuyucu
  `packages/catalog/src/sahip.ts` (`SAHIP_PARSER`; kural değişince artır), içe aktarma `catalog-import.service.ts`
  (tek işlem; aynı dosya atlanır; dosyadan çıkan araç silinmez, `in_latest = false`; işlem kaydı ve `katalog.guncellendi`
  aynı işlemde), konsol › Katalog › Katalog dosyası (`/katalog/dosya`; `x-dosya-boyut` ile yarım dosya reddedilir) ya da
  `katalog:yukle <dosya>`. Tablolar: Marka `catalog_makes`, Model `catalog_series`, Motor `catalog_models`, Versiyon
  `catalog_trims`, Araç `catalog_variants` (kaynak `sahip`, `kasa` dosyadaki ad). Seçici: `GET /catalog/secim/:sutun`
  (Marka › Model › Yıl › Yakıt › Kasa › Motor › Versiyon › Araç; marka, model, yıl zorunlu; tek sütun döner, IP başına
  dakikada 120 / günde 3.000; toplu veri veren uç ekleme), adlar `GET /catalog/adlar`, `GET /catalog/var/:kategori`
  (dosyası olmayan kategoride marka ve model elle yazılır, `catalogValue.elle`). Web `components/katalog-secici.tsx`,
  mobil `components/katalog-secici.tsx`; talepte `alanlar.model = {make, series}`, alternatifte `yil`, `yakit`, `kasa`,
  `motor`, `paket` (versiyon), `arac`, araçtan `vites`, kasadan `kasaTipi` (ortak `katalog.ts` `secimiAlternatifeYaz`;
  "Fark etmez" `katalogGecilenYaz`). Eşleşmede alternatifin `motor`'u katalog ölçütünün `model`'i. Arama süzgeci
  `kasa` (eski `makyaj` yok). Teknik özellik: dosyadakiler + konsoldan elle girilenler (Katalog › Teknik özellikler;
  kasa listesi dosyadaki kasa adları). Fotoğraflar `catalog_photos` (silinmez, `kaldirildi`): konsol › Katalog › Araç
  görselleri (`/katalog/gorseller`, `CatalogPhotoService`), modele + isteğe bağlı yıl aralığı ve kasa; özgün kopya
  saklanır (yalnızca konsolda), gösterilen kopyada plaka bulanık ve logo (`foto-isle.ts`, `assets/logo/filigran.png`);
  plaka bulma `PLAKA_PROVIDER` (`rekognition`: AWS Rekognition Frankfurt, ayrı IAM anahtarı `PLAKA_ACCESS_KEY_ID/SECRET`,
  yalnızca `rekognition:DetectText`; `none`: elle işaretleme), sunum `GET /catalog/foto/:id?v=`. Talep görseli
  `talepFotosu` (kasa → yıl → model geneli). Commons ve galeri fotoğrafı hattı yok. Asistan bulduğu motoru ilk
  alternatifin `motor`'una yazar. API'de 273, ortak pakette 161, katalogda 5 test. Test sunucusu aynı gün sahip onayıyla
  geçti (`test-910ec7c`): önceki veritabanı yedeği `~/aktarim/sunucu-oncesi-yeni-katalog-20261214.dump`, dosya
  `~/katalog-verisi/`, yükleme `run --rm --no-deps -v /home/deploy/katalog-verisi:/veri:ro api node
  dist/cli/katalog-yukle.js /veri/<dosya>.csv`; eski `katalog/nesil` görselleri silindi.
- **Talep oluşturma akışı (14 Aralık 2026, sahip onayı; tasarım tuvali "Talep oluşturma akışı – yeni tasarım"):**
  `KatalogSecici` (web ve mobil `components/katalog-secici.tsx`) soru soru: tek soru, metinler ortak `KATALOG_SORULARI`,
  üstte seçim kutuları, "Fark etmez", "Kalanları geç" (`kalanlariGec`); yılda aralık için yıl sorusunda kalınır.
  Adım adları `WIZARD_LABELS` (Kategori, Araç, Tercihler, Boya ve hasar, Konum ve bütçe, Önizleme). Her bilgi bir kez
  sorulur: Tercihler'de yıl, yakıt, kasa tipi sorulmaz; vites `katalogKesin`/`useKatalogKesin` kesinse sorulmaz ve
  alternatife yazılır; seçimden bilinenler adımın başında kilitli kartta. Tercihler'de sorular birden ve varsayılan
  "Fark etmez" (`acikSoruSayisi` artık kullanılmıyor). Eski katalog anahtarları (kasa `…/nesil/…`, paket `…/paket/…`)
  her yerde `kasaDegerleri`, `paketDegerleri`, `gecerliKasa`, `gecerliPaket` ile atılır; yeni bir yerde alternatifin
  kasa ya da paketini okurken bunları kullan. Ortak pakette 167 test.
- **Alt bilgi ve kaynak yazıları (14 Aralık 2026, sahip isteği):** web alt bilgisi (`components/site-footer.tsx`) marka
  sütunu + Rengarenksite / Galeriler için / Yasal sütunları + alt şerit (telif, Veri kaynakları, Çerez tercihleri, iyzico
  bandı). VehiclesDB atfı kaldırıldı; Veri kaynakları sayfasında yalnızca komşu il verisi (OSM). Yeni yasal metin
  eklersen alt bilgideki Yasal sütununa da ekle. Eski katalog kaynaklarını (TSB, VehiclesDB, Commons…) arayüz metninde anma.
- **Talep oluşturma ve talep sayfası düzeltmeleri (14 Aralık 2026, sahip isteği):** çekiş sihirbazda sorulmaz
  (`SIHIRBAZDA_SORULMAZ.cekis`; araçtan gelir). Tramer alanının yanında "Tramersiz olsun", takasta "Üstüne nakit
  vermeyeceğim" düğmesi (web `sihirbaz/alan.tsx`, mobil `talep/ortak.tsx` `TutarYaDaYok`): işaretliyken tutar girilmez,
  değer 0 (tramer 0 = tramersiz, gösterimde "Tramersiz"; nakit 0 API'de saklanır). "Toplamda en fazla kaç parça" sorusu
  kaldırıldı: boya değerinde `limit` isteğe bağlı (yalnızca eski talepler), `paintFit` sınırsa yalnızca parça başına bakar;
  özet ortak `boyaKabulMetni`. Boya şemasında orijinal parçada "Orijinal" yazar (`boyaYazisi`; yanlarda dik, yeri
  `BoyaSemaParcasi.orj`); şema çizerken bunu kullan. Talep sayfasında talep sahibi kartının hemen altında aynı görünümde
  "Alternatifler" kartı: alternatif sekmeleri, o alternatifin bütçesi ve kriterleri (bütçe alternatife göre değişir;
  web `detay.tsx` `altKart`, mobil `AlternatifKarti`); tek rakamsa yalnızca tutar (`butceAraligi`, "En çok" yok;
  süzgeç yazısında "en çok" kalır). Web'de dar ekranda (`@container`, 903 px) sağ sütun `display: contents` olur ve
  iki kart (`ustKart`) başlığın altına çıkar. Caddy web sayfalarına `Cache-Control: no-cache` ekler (`/_next/static`
  hariç): Next'in `stale-while-revalidate` başlığı yüzünden tarayıcı kurulumdan sonra eski sihirbazı gösteriyordu.
- **Talep sayfası üç kolon (15 Aralık 2026, sahip onayı; tasarım tuvali "Talep sayfası – üç kolonlu yeni tasarım"):**
  yukarıdaki "Alternatifler kartı" düzeninin yerine geçti. Web `detay.tsx`: `.ilan3` ızgarasında görsel (`Galeri`:
  alternatifin bütün görselleri, oklar, sayaç, küçük resim şeridi, `GorselBuyut` önceki/sonraki), araç bilgileri
  (alternatif sekmeleri, bütçe, satırlar) ve talep sahibi + güvenlik; kolonlar eşit boyda (görsel alanı ve güvenlik
  kartı esner). Altında çerçeveli Açıklama | Teknik özellikler sekmeleri (seçili sarı), sonra Boya ve değişen. Sol
  kategori menüsü yok. Dar ekranda 2, telefonda 1 kolon (görsel, kişi, bilgi) ve altta sabit Ara / Mesaj at çubuğu
  (`.altCubuk`). Mobil `app/talep/[no].tsx`: sabit üst çubuk (geri, paylaş, favori) ve alt çubuk (Ara, WhatsApp, Mesaj
  at), kaydırmalı galeri (sayaç, tam ekranda önceki/sonraki), talep sahibi şeridi, yol ve konum, çerçeveli Bilgiler |
  Açıklama | Teknik sekmeleri; bütçe satırların en üstünde. Alternatif düğmeleri en az 112 birim, sığmazsa yana kayar.
  Sahip kuralı: dar ekranda öğe alt satıra kaymaz, kolonların altında boşluk kalmaz, görsel ya da sahip bilgisi
  artınca düzen bozulmaz. İkinci tur (aynı gün): satırın boyunu görsel kolonu belirler (`.galeri` 4:3, şerit varsa
  görsel kısalır); bilgi ve kişi kolonu `contain: size` ile aynı boya uzar, sığmayan kart içinde kayar; 1180 px altı iki
  kolon. "Aradığı araç" başlığı görünmez, bütçe tek satır (etiket başta, tutar sonda), "Talep tarihi", Kategori satırı
  yok, Versiyon → "Paket", katalogda kasa varken "Kasa tipi" yazılmaz, tramer tek satır "Maksimum tramer" (değer
  `a.tramer ?? alanlar.tramer`: şemada alternatife de talebe de bağlı olabilir), "Motor gücü" ortak `motorGucuYaz`
  (alıcının ölçütü, yoksa yalnızca motor seçiliyse katalog gücü), numara satırında "Göster". Telefonda sıra görsel, talep sahibi, araç
  bilgileri, güvenlik (`.kisi` `display: contents`). Uygulamada aynı satırlar. Üçüncü tur (aynı gün, sahip isteği):
  kolonlarda kaydırma çubuğu yok, boy ve içerik ilandan ilana aynı: bilgi kartı her ilanda aynı satırları yazar (boşsa
  "Fark etmez"/"Belirtilmedi"; sihirbazda sorulmayan `SIHIRBAZDA_SORULMAZ` alanları ve katalog seçicinin `motor`/`arac`
  taban alanları ayrı satır değil), değer tek satır ve "…" ile kısalır; talep sahibi kartında numara satırı her zaman
  (arama saati ve "Numara paylaşılmıyor" o satırda, WhatsApp satırın sonunda simge); alternatif sekmeleri kolonların
  üstünde; takas kartı ve garajdan iletme kolonların altında (`.ekKutular`). Satırın boyunu bilgi ve kişi kolonu
  belirler, görsel kolonu `contain: size` ile aynı boya uzar. Yeni bir satır ya da kutu eklerken bu kuralı bozma.
- **Talep oluşturmada zorunlu bilgi (15 Aralık 2026, sahip kuralı):** "Devam et" ve ileri adım düğmeleri aradaki
  adımların eksiklerine bakar: ortak `adimHatalari(sema, veri, adim)` yayındaki `demandSchema` doğrulamasını çalıştırır,
  yalnızca o adımın alanlarını döner (katalog seçicinin sorduğu yıl, yakıt, kasa, motor, paket, araç Araç adımına
  sayılır). Garajdan takasta araç ya da fiyat yoksa ilerlenmez; garajda araç yoksa sarı uyarı (web `takas.tsx`, mobil
  `garaj.tsx`). Web `sihirbaz.tsx` `ilerle`, mobil `talep-olustur.tsx` `ilerle`; yeni bir ileri düğmesi eklersen bunu
  kullan. Katalog seçicide yıl seçilince sıradaki soruya kendiliğinden geçilir; aralık için "Yıl aralığı seç" (iki
  dokunuş, sonra yine kendiliğinden geçer).
- **"Aradığım araç burada yok" (15 Aralık 2026, sahip isteği):** talep oluştururken katalogda aracını bulamayan üye
  bildirir: `POST /catalog/eksik-arac { kategori, marka, model, yil?, not? }` (giriş gerekir, şema ortak
  `eksik-arac.ts` `eksikAracSchema`, kullanıcı başına 24 saatte `EKSIK_ARAC_GUNLUK` = 10), tablo
  `catalog_missing_reports` (`details` @pii, satır silinmez; durum yeni/eklendi/reddedildi), servis
  `apps/api/src/catalog/eksik-arac.service.ts`; işlem kaydı ve `katalog.eksik_arac_bildirildi` aynı işlemde, işçi
  `eksik_arac` uyarısı verir (not ve kullanıcı uyarıya yazılmaz, marka/model `maskPii`'den geçer). Konsol Katalog ›
  Eksik araç bildirimleri (`/katalog/eksik-araclar`, uçlar `GET/POST staff/catalog/eksik-arac[/:id]`, `kategori.ayarla`,
  menü rozeti `/staff/me` `newMissingReports`). İstemci bileşenleri web ve mobil `components/eksik-arac.tsx`
  `EksikAracDugmesi({ kategori, marka?, model?, yil? })`; giriş yoksa girişe gönderir. Düğme katalog seçicinin altında
  (web ve mobil), o ana kadar seçilen marka, model ve yılı forma taşır.
  API'de testler `test/eksik-arac.test.ts`. KVKK: "Verilerimi indir"de `eksikAracBildirimleri`, hesap kapanınca not
  silinir, periyodik imhada 1 yılı dolan bildirimin notu ve kişi bağı (`user_id` NULL, `purged_at`) gider (imha
  kalemi `eksik_arac`, saklama kuralı `RETENTION_RULES`; göç `20261215000067_eksik_arac_imha`). Yeni kişisel veri
  tablosu eklerken bu üç yere (dışa aktarma, `account-closure.service.ts`, `retention.service.ts`) de bağla.
- **Talep sayfası yeni tasarım (25 Aralık 2026, sahip onayı; tasarım tuvali "Talep sayfası – yeni tasarım (masaüstü ve
  mobil)"):** yukarıdaki üç kolon düzeninin yerine geçti (web). Başlıkta durum ve talep no; galeri üyesine uyan araç
  şeridi (`MatchingService.forDemandViewer`, `GET /talepler/:no/uyanlar`; `IlkMesaj` `hesap` ve `arac` ile açılır); üst
  sıra iki kart aynı boyda (`.ust2`: görsel + alternatif kartları | talep sahibi en üstte, bütçe, öne çıkanlar, iletişim,
  güvenlik); "Aradığı araç" satırları gruplu (`Satir.grup`: arac, tercih, hasar; `GRUPLAR`), sonra boya ve değişen,
  sonra Açıklama | Teknik sekmeleri. Bu sayfada köşeler kısık: `calc(var(--rr-kart-kose) * 8 / 18)`, düğmede
  `* 8 / 14`, etikette `* 6 / 14`. Sahip: boya şeması değişmez; tuvaldeki mobil sekmeler renkli (Bilgiler mavi,
  Açıklama pembe, Teknik yeşil), sarı sekme ilan sitelerine benzediği için mobilde kullanılmaz. Telefon taraması
  scratchpad `betik/telefon.mjs` (CDP ile cihaz öykünmesi, port 9471; 9333 SeaweedFS'in).
- **Site kök alan adında (25 Aralık 2026, sahip kararı):** tanıtım sayfası (Güzel Hosting) kapandı; site
  `rengarenksite.com`'da, `www` ve `beta` oraya kalıcı yönlenir (Caddy `YONLENDIRME_HOSTS`; `.env.prod`'da
  `WEB_HOSTS=rengarenksite.com`, `WEB_ORIGIN=https://rengarenksite.com`). Tanıtım sitesinin eski `.html` adresleri
  `apps/web/next.config.ts` `TANITIM_ADRESLERI` ile yönlenir; fiyatlar web `/fiyatlar` (fiyat listesinden, `GET /fiyatlar`).
  Test verisi aynı gün silindi: veritabanı sıfırlandı, katalog, ayarlar, yasal metinler ve çalışan hesapları sunucunun
  kendisinden taşındı (`~/aktarim/tasinan-20261225.sql`; önceki döküm `~/aktarim/sifirlama-oncesi-20261225.dump`,
  anlık görüntü `rengarenk-1-sifirlama-oncesi-20261225`; doğrulandıktan sonra silinecek). Yeni üyelik bakım alanı
  `uyelik` (`SignupService.uyelikAcik`, metin `UYELIK_KAPALI_METNI`): KVKK standart sözleşmesi ve bildirimi gelene
  kadar açık; Google/Apple ile hesabı olmayan da aynı mesajı alır. Satın alma `bakim.odeme` ile kapalı. İlan verme
  açık (sahip EİDS'i deneyecek). EİDS Firma Kodu geldi (gizli klasörde `eids-donus-arac.txt`, `eids-donus-tasinmaz.txt`;
  e-Devlet yönlendirmesi doğrulandı), servis kullanıcı adı ve şifresi (Basic Authentication) bekleniyor; Bakanlıkta
  kayıtlı dönüş adresi `https://rengarenksite.com/eids/donus`.
- **Gerçek EİDS akışı (25 Aralık 2026, sahip "evet başla"; Karar 17, 60):** `apps/api/src/eids/` (`eids-provider.ts`:
  `BakanlikEids` Faz 1 `GetKullaniciKodu` + Faz 2 `EidsAracApi`, `FakeEids`, `NoEids`; `eids.service.ts`; uçlar
  `/eids/*`), tablolar `eids_identities` (kimlik, bir yıl geçerli; @pii, süresi dolduktan 5 yıl sonra imha kalemi
  `eids_kimlik`; hesap kapanınca iptal) ve `eids_sessions` (yalnızca jeton özeti). Akış: `POST /eids/oturum` → web
  `/eids/baslat?t=` jetonu `rr_eids` çerezine koyar, Bakanlığın giriş sayfasına yönlendirir → Bakanlık `/eids/donus`'e
  döner → API kullanıcı kodunu alır; mobilde `openAuthSessionAsync` ve `rengarenk://eids`. Galeride yalnızca sahip ya
  da yönetici başlatır (vergi no galerinin). Araç gönderilince anında sorgu (`EidsService.aracSorgula`; kimlik yoksa
  409 `eids_kimlik`, Bakanlığa ulaşılamazsa 503); yetki yoksa `yetkiYokMetni`. EİDS'ten gelen marka/ticari ad/model
  yılı `eids_make/model/year`, ilan süresi `eids_until` (işçi `eidsSuresi`: galeri ilanı pasif, garaj doğrulaması
  düşer); model yılı değiştirilemez (422). Garajda T.C. kimlik no kaldırıldı (göç `20261225000068_eids_gercek`),
  eski `portfolio/eids.ts` ve işçi yoklaması silindi. Aynı plaka başka galeride ilanda olabilir (`digerIlanlar`).
  Web ve mobil `components/eids-kimlik.tsx` (`EidsKimlikKutusu`, `useEidsKimlik`); sahte e-Devlet sayfası web
  `/gelistirme/eids`. Sahte sağlayıcı: plaka 0 → yetki yok, 9 → ulaşılamadı. Ayarlar `EIDS_PROVIDER`
  (none/bakanlik/fake), `EIDS_FIRMA_KODU`, `EIDS_KULLANICI`, `EIDS_SIFRE`. Bakanlığın servis bilgileri 31 Aralık 2026'da
  geldi (gizli klasörde `Rengarenk-Kullanıcı-Bilgileri-eids.docx`; Firma Kodu `eids-donus-arac.txt`); sunucudan
  denendi, test sunucusu `bakanlik`'a geçti. `GetKullaniciKodu` hata yanıtında da `kullaniciKodu` boş GUID olarak dolu
  gelir: başarı yalnızca hata kodu yokken ve `gecerliGuid` iken. Telefon Bakanlığa "5XXXXXXXXX" gider (`gsmBicimi`; belgede örnek yok, ilk gerçek denemede kontrol). Testler
  `test/eids.test.ts`; testte kimlik `eidsDogrula(app, token, hesap?)` (`test/helpers.ts`). API'de 282, ortak pakette
  177 test.
- **Plakayla e-Devlet'ten getir (31 Aralık 2026, sahip isteği; Karar 17, 60):** garaja araç eklerken (web ve mobil 1.
  adım) ve galeri araç formunda plaka en başta: `POST /garaj/eids-sorgu`, `POST /gallery/:hesap/portfolio/eids-sorgu`
  (`{ plaka, kategori }`; kimlik yoksa 409 `eids_kimlik`, yetki yoksa `durum: yetkisiz`). Bakanlık yalnızca marka, ticari
  ad ("Y SANDERO AMBİANCE 1.2 16V") ve model yılı verir; katalogla eşleştirme `catalog/eids-oneri.ts` + ortak
  `eids-katalog.ts` (marka adı aynı, seri adı ticari adda art arda, motor ve paket adı ticari adda; bir sütun yalnızca
  tek seçeneğe uyuyorsa seçilir, tahmin yok). Katalogda aynı araç benzin ve LPG'li benzin satırıyla durduğu için yakıt
  çoğu kez belirsiz: yanıttaki `adaylar` ile kişi yakıtı seçince sonraki sütunlar tekse dolar (`eidsTamamla`,
  `eidsDoldur`). Model yılı kilitlenir (seçicide `yil` sütunu sorulmaz, seçimde durur). Garajda araç yazılınca aynı
  plakayla `dogrula` kendiliğinden çağrılır; portföyde resmî sorgu yine yayınlarken. Plaka ön sorguda saklanmaz,
  işlem kaydına yalnızca sonuç (`garaj_eids_on_sorgu`, `portfoy_eids_on_sorgu`). Bileşen web ve mobil
  `components/eids-plaka.tsx`. Sahte sağlayıcı ön sorguda (ipucu yok) 2021 Renault Clio döner. Bakanlık hata yanıtında
  `kullaniciKodu` boş GUID gelir (`gecerliGuid`).
- **Sade yazı ve ad yazımı (31 Aralık 2026, sahip isteği: "yazılar çok kalın ve büyük, tek ekrana az şey sığıyor"):**
  web'de bütün CSS modüllerinde yazı boyları küçüldü (20 px üstü ×0,82, 16–19 px ×0,88, 13–16 px −1 px) ve kalınlık
  bir kademe indi (800/900 → 700 ya da 600, 700 → 600, 14 px altında 600 → 500); `body` 14 px. Yeni stil yazarken
  bu ölçeğe uy: gövde 13–14 px, etiket 12–12,5 px, kalınlık çoğunlukla 500–600, 700 yalnızca başlıkta. Talep sayfasında
  kart ve düğme boşlukları sıkılaştı. Ad ve soyadın baş harfi her zaman büyük: ortak `adBuyut` (Türkçe; tamamı büyük
  sözcük küçültülür), üyelikte ve `PATCH /me`'de kayıtta, `demandOwnerName` gösterimde uygular; var olan üyeler göç
  `20261231000069_ad_buyuk_harf` ile düzeltildi. Yeni bir yerde kişi adı yazarken bunları kullan. Mobil
  uygulamada aynı ölçek (1 Ocak 2027): sayıyla yazılmış her `fontSize` ve `fontWeight` aynı kuralla, piksel
  `lineHeight` yazı boyuyla aynı oranda küçüldü; seçili/seçilmemiş kalınlıklar (`on ? … : …`) aynıya düşerse seçili
  olan bir kademe kalın kalır; açıklama varsayılanı 13,5. Logo ve araç kapağı (`arac-kapak.tsx`) değişmedi. Mobilde
  yeni stil yazarken de bu ölçeğe uy.
- **Yedek, izleme, SOPS (1 Ocak 2027, sahip "senin yapacağın her şeyi yap"; Karar 56):** veritabanı imajı
  `deploy/postgres` (PostgreSQL 16 + pgBackRest), WAL arşivi açık, depo Lightsail bucket `rengarenk-yedek-14cd0fa3`
  (eu-west-1, şifreli; `/gunluk` 30, `/aylik` 12). Sırlar sunucuda `.env.yedek`, dolu kopyası gizli klasörde
  `yedek-pgbackrest.conf`. Betik `deploy/yedek/yedek.sh` (cron `deploy/yedek/crontab`: gece tam, 10 dk artımlı durumu,
  5 dk konsol isteği, ayın 2'si geri yükleme testi, pazar derleme önbelleği temizliği) `backup_runs`'a yazar. Lightsail
  günlük anlık görüntü açık. Provada arşiv kapalı (`compose.prova.yml` `command: !override [postgres]`). Uyarılar:
  `yedek` ve `sistem` kuralları (servis 3 yoklama düşük, 5xx %5, disk %85; `STAFF_ALERT_LIMITS`), sağlık yoklamasında
  `disk`. Lightsail alarmları sahibin şirket e-postasına. SOPS: `.sops.yaml`, şifreli kopyalar `deploy/sirlar/`, anahtar
  gizli klasörde `sops-age-anahtari.txt`, araçlar `Rengarenk Proje Harici\araclar\`; sunucuda ayar değişince
  `bash deploy/sirlar/guncelle.sh` ve commit. Kurulum kullanıcısının Route 53, SNS ve bütçe yetkisi yok (kendi yetkini
  genişletme, sahibe sor). Sunucu diski 1 Ocak 2027'de %80'di (eski imajlar + önbellek); eski imajları düzenli sil.
  API testleri ortak paketin derlenmiş kopyasını kullanır: ortak pakete ekleme yaptıysan önce `pnpm --filter
  @rengarenk/shared build`.
- **Müşteriye "siz" dili (1 Ocak 2027, sahip kararı: "karşımızdaki kişiler arkadaşımız değil, müşterimiz"):** kullanıcının
  gördüğü her metin (web, mobil, e-posta, bildirim, hata iletisi, yapay zekânın kullanıcıya yazdığı yanıt, mağaza ve
  yasal metinler) `docs/YAZIM-DILI.md`'deki kurallarla: hitap "siz", cümle içinde çıplak emir yok ("…seçebilirsiniz",
  "…girmeniz gerekiyor"), düğme etiketleri kısa ve iyeliksiz ("Araç ekle", "Talep yaz"), argo ve ünlem yok. Yönetim
  konsolunun iç metinleri değişmedi. Yasal metinler ilan sitelerinin resmî dilinde (sözleşmede "Kullanıcı", aydınlatmada
  "siz"); dolu sürüm gizli klasörde `yasal-metinler-dolu.md`, sunucuya `yasal:yukle` ile taslak olarak girer. İki
  WhatsApp şablonu Meta'da eski dille onaylı: `onizleme` Meta'daki metinle aynı kalır, yeni metin onaylanınca değişir.
  Yeni metin yazarken bu kurala uy.
- **Araç görselinde stüdyo görünümü (2 Ocak 2027, sahip isteği; Karar 34):** konsoldan yüklenen katalog fotoğrafında
  plaka genişletilmiş alanda bulanıklaşır (`plakaKapat`), arka plan işçide kaldırılır, kenar rengi düzeltilir ve araç 1600×1200
  düz renkli zemine ortalanır, üstte logonun yazısız renkli işareti tam canlılıkta (`vitrinUret`, `maskeTemizle`). Zemin rengi fotoğraf kimliğinden `ZEMIN_RENKLERI`
  (sahip kuralı: logodaki mavi, pembe, sarı ve yeşil zemin olmaz; yeni renk eklerken buna uy). Ayırıcı `ARKA_PLAN_PROVIDER` (`yerel`: BiRefNet lite, MIT, ONNX,
  `apps/api/src/catalog/arka-plan.ts`; yalnızca işçide yüklenir, bellek havuzu kapalı tutulmalı: açıkken 7–9 GB, sunucuda bellek yetmez ve süreç öldürülür; test sunucusunda fotoğraf başına ~90 sn, iki iş parçacığı hızlandırmıyor). AB'de
  Bedrock görsel modeli yok, fotoğraf dışarı gönderilmez. İşlenirken `status = isleniyor` (herkese gösterilmez),
  sonuç `catalog_photos.arka_plan` (yok/bekliyor/kaldirildi/hata); olay `katalog.foto_isle`, konsolda "Yeniden dene".
  Model imaja Dockerfile'da sabit sürüm ve sağlama değeriyle girer. Arka planı kaldırmak telif sorununu çözmez:
  başkasının fotoğrafı kesilse de onun eseridir; kendi, izinli ya da lisanslı fotoğraf yüklenir (sahibe söylendi).
  Testte ayırıcı `createTestApp((b) => b.overrideProvider(ARKA_PLAN).useValue(...))` ile değiştirilir.
  Görsel bağlantısından da yüklenir (`POST staff/catalog/foto/baglanti { seri, adres, … }`; kaynak adres işlem kaydına):
  indirme `common/uzak-gorsel.ts` (`UZAK_GORSEL`): yalnızca http/https 80/443, iç ağ ve ayrılmış adresler (AWS üst veri
  dahil) bağlanma anında reddedilir, her yönlendirme denetlenir, 10 MB ve 20 sn. Sunucu adına dışarıya istek atan yeni
  bir yer yazarsan bunu kullan.
- **Bütün kategoriler sahibin dosyasından (25 Aralık 2026, sahip kararı; Karar 19, 33):** ağaç dosyalardaki 14
  kategori (`categories.ts` `VEHICLE_CATEGORIES`, `SUB_CATEGORIES`; Kiralık, Deniz, Hava ve eski ticari altlar kapalı).
  Okuyucu `sahip.ts` düz ve seviyeli biçimi okur (`SAHIP_PARSER = '2026-12-25-1'`); araç `categories` = [alt, üst];
  Hasarlı'nın kendi katalogları (`hasarli-*`, `katalogAnahtari(slug, aracTuru)`), yılsız araç her yılı karşılar,
  yedek parçada yıl yok (`YILSIZ_KATALOGLAR`), okunur ad `katalogAdi`. Yakıt, kasa ve teknik bilgi yalnızca
  `TAM_KATALOGLAR`'da (otomobil, arazi, minivan) seçiciden gelir; diğerlerinde Tercihler'de sorulur
  (`kriterSirasi(alanlar, kategori)`, `sihirbazdaSorulmaz`). Akışlar sahibin görsellerinden (`category-defaults.ts`;
  satıcı formu alıcıya çevrildi: fiyat → bütçe, km "en çok", plaka/başlık sorulmaz); yedek parça bizim tasarım, konum
  kapsamı `turkiye` (`konumHerYer`). Görseldeki etiketler bire bir (`gYil`, `gKm`, `gVites`, `gYakit`: "Yıl",
  "Kilometre", "Vites tipi", "Yakıt tipi"; birim cm³, km/h, "Ağır hasar kaydı"); görselde olmayan "Kimden" yok (ticari
  altlar dahil). Karavanda katalog yok: marka elle yazılır, yıl Tercihler'de (`adimHatalari(..., secicili)`). Yalnızca
  markası olan araçta (kickscooter, bazı traktör markaları) model sütunu kendiliğinden geçilir ve `SUTUN_ALANI.model =
  'seri'` ile "Fark etmez" kalır. Var olan veritabanında `kategori:esitle` ağacı düzeltir, şemaları Sahip adına onaya
  gönderir; `--yenile` Sahip adına bekleyen eski taslağın isteğini geri çekip güncel tanımı yeniden gönderir. Diğer dosyalarının adı `rengarenksite_diger_*`. Ayrıntı `docs/KATALOG-YENI.md`. Test sunucusunda `test-442e2cf` (25 Aralık 2026): diğer ve arazi dosyaları `~/katalog-verisi/`'de yüklü, şemalar yayında.
- **Sahibin yürüttüğü dış işler:** avukat görüşmesi, EEA veri erişimi (TSB yazılı izni gerekmedi, 6 Aralık 2026: herkese açık veri; kasko bedeli yine saklanmaz), hesaplar (Apple, Google
  Play, AWS ile KVKK standart sözleşmesi, WhatsApp (Meta İşletme hesabı ve şablonlar), PayTR, e-Arşiv, İYS kaydı). Bunlar gelmeden ilgili entegrasyonu
  gerçek anahtarla deneme; test/sahte sağlayıcı kullan.
- **SMS (22 Kasım 2026'dan beri kapalı yedek, yalnızca doğrulama kodunun yedeği):** ana sağlayıcı İleti Merkezi (bağdaştırıcı hazır; 11 Kasım 2026'da hesap açıldı, `ILETIMERKEZI_KEY/HASH`
  yerel `.env`'de, API adı `rengarenksite`; bakiye ve `RENGARENK` başlığı bekleniyor; deneme `pnpm --filter @rengarenk/api sms:dene [numara]`). Yedek için aday Netgsm; bağdaştırıcısı hesap açılınca güncel API
  belgesine göre `apps/api/src/sms/` altına yazılacak. Fiyatlar teklifle netleşecek.

## Çalışma biçimi

- Her özellik API, web, mobil ve gerekiyorsa yönetim tarafıyla birlikte biter (dikey dilim).
- Değişiklikten sonra `pnpm lint`, `pnpm typecheck`, `pnpm test` çalıştır; hata varsa düzelt.
- Commit mesajında ilgili karar numarasını an (ör. "Karar 40").
- Ekran kodlarken `docs/tasarim/` altındaki ilgili `.dc.html` dosyasını aç; renk ve ölçüleri
  oradan al.
- Geri alınamayan işlemlerden (veri silme, göçü geri alma, `git push --force`, canlıya dağıtım)
  önce sahibe sor.
