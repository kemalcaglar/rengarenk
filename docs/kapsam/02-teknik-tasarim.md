# Teknik tasarım

Sürüm 0.2 · 7 Kasım 2026 (son güncelleme 7 Aralık 2026). Bu sekme, ürün kapsamındaki 64 kararın teknik karşılığıdır. Teknik kararların hepsi onaylandı.

## 1. Teknik kararlar

| No | Konu | Karar | Durum |
| --- | --- | --- | --- |
| T01 | Mimari | Modüler monolit (NestJS) ve ayrı arka plan işçileri; mikroservis yok | Kesin |
| T02 | Depo | TypeScript monorepo (pnpm + Turborepo): web, mobil, yönetim, API, işçiler, ortak paketler | Kesin |
| T03 | Veritabanı | PostgreSQL 16; şema ve göçler Prisma ile; esnek kategori alanları JSONB | Kesin |
| T04 | Arama | OpenSearch; araçtan talebe ters eşleştirme için kayıtlı sorgular (percolator) | Kesin |
| T05 | Olaylar | PostgreSQL tabanlı kuyruk (pg-boss) ve outbox tablosu; olay kaybolmaz. Yük artınca RabbitMQ'ya geçilir | Kesin |
| T06 | Barındırma | Sistemin tamamı AWS `eu-central-1` (Frankfurt) kredilerle: başlangıçta Amazon Lightsail'de tek sunucuda Docker Compose, büyüyünce EC2 ya da yönetilen servisler; yurt dışına aktarım standart sözleşmeyle (Karar 37; 11 Kasım 2026'da Radore'den GCP'ye, 12 Kasım'da AWS'ye değişti) | Kesin |
| T07 | Gerçek zaman | NestJS WebSocket ağ geçidi, Redis yayın kanalıyla | Kesin |
| T08 | Dosyalar | SeaweedFS (S3 uyumlu, Apache-2.0) uygulama sunucusunda; ileride Lightsail depolama alanına ya da S3'e geçilebilir; görseller imgproxy ile boyutlanır. MinIO topluluk sürümü Ekim 2025'te Docker imajı yayınlamayı bıraktı ve Nisan 2026'da arşivlendi; 7 Kasım 2026'da değiştirildi | Kesin |
| T09 | Kullanıcı girişi | Google, Apple ya da e-posta ve şifre; telefon üyelikte bir kez WhatsApp koduyla; uzun oturum (12 Kasım 2026'da değişti, Karar 18) | Kesin |
| T10 | Yönetim girişi | Şirket e-postasıyla Google Workspace tek oturum ve zorunlu 2FA | Kesin |
| T11 | Yapay zekâ | Tüm görevlerde AWS Bedrock, Amazon Nova 2 Lite, AB çıkarım profili (7 Aralık 2026 sahip kararı: Claude Haiku 5.5 seçildi, AWS kotası 0 olduğu için kota açılana kadar Nova 2 Lite; 12 Kasım 2026'da Vertex AI'dan değişti); ağ geçidi sağlayıcıdan bağımsız, Vertex bağdaştırıcısı da durur | Kesin |
| T12 | Hata izleme | GlitchTip (Sentry uyumlu) kendi sunucumuzda (AWS Frankfurt, Karar 37); kayıtlar başka bir hizmete gitmez | Kesin |
| T13 | Özellik anahtarları | Kendi tablomuz ve Redis önbelleği; ayrı ürün yok | Kesin |
| T14 | Mobil yayın | Expo EAS Build; küçük düzeltmeler mağaza beklemeden EAS Update ile | Kesin |

Tüm maddeler kesinleşti: T10 ve T11 7 Kasım 2026'da sahip tarafından onaylandı.

### Tek geliştirici için sadeleştirme (karar, 7 Kasım 2026)

Geliştirmeyi sahip tek başına yapacak; ürün kapsamı değişmedi (Karar 15: kararların tamamı ilk sürümde). İşletme yükünü azaltmak için altyapı sadeleştirildi. Kodun modüler yapısı, OpenSearch ve konteyner yapısı aynen korunur.

| Önce | Şimdi | Ne zaman geri dönülür |
| --- | --- | --- |
| 3 düğümlü k3s kümesi | Tek sunucuda Docker Compose; PostgreSQL aynı sunucuda (AWS Lightsail, Karar 37) | Uygulama sunucusunda işlemci veya bellek sürekli %70'in üstündeyse ya da kesintisiz güncelleme gerekirse |
| RabbitMQ | PostgreSQL tabanlı kuyruk (pg-boss), outbox korunur | Kuyrukta saniyede 200'den fazla iş birikirse |
| Argo CD | İmajlar sunucuda derlenir, Compose yeniden başlatılır (sahip kararı, 19 Kasım 2026; `deploy.yml` kullanılmaz) | k3s'e geçilince |
| Kubernetes sırları | SOPS ile şifreli dosya, yalnızca sunucuda açılır | k3s'e geçilince |

Kuyruk, depolama ve arama birer arayüzün arkasındadır; geri dönüşte yalnızca o arayüzün uygulaması değişir.

## 2. Mimari

&#91;embedded content: sistem mimarisi · Radore'de kişisel veri, GCP'de kişisel olmayan iş\]

Not (12 Kasım 2026): yukarıdaki çizim eski barındırma kararını gösteriyor; artık bütün kutular AWS Frankfurt'ta (Karar 37).

- **İstemciler:** web sitesi (Next.js, arama motorları için sunucuda üretilen sayfalar), mobil uygulama (Expo) ve yönetim konsolu (Next.js, yonetim.rengarenksite.com, ayrı dağıtım). Üçü de aynı API'yi kullanır (Karar 47).
- **API:** NestJS modüler monolit. Modüller: kimlik, hesap, katalog, kategori, talep, portföy, eşleştirme, sohbet, haklar, ödeme, bildirim, moderasyon, destek, kampanya, rapor, ayar, uyum, ajan. Modüller birbirini yalnızca servis arayüzüyle çağırır ve veritabanında her modülün kendi şeması vardır; ileride bir modül gerekirse ayrı servise ayrılabilir.
- **Arka plan işçileri:** aynı kod tabanından ayrı süreçler; kuyruktan iş alır, yük artınca çoğaltılır.
- **Neden modüler monolit:** küçük ekip, düşük altyapı maliyeti ve tek veritabanı işlemi. Örneğin ilk mesajın gönderilmesi ile hakkın düşmesi aynı işlemde olur; biri olup diğeri olmaz durumu yaşanmaz.

## 3. Altyapı, ortamlar ve dağıtım

- **AWS (`eu-central-1`, Frankfurt):** başlangıçta Amazon Lightsail'de tek sunucu (Docker Compose, Caddy ile otomatik TLS, PostgreSQL aynı sunucuda). Kurulum 8 GB'lık pakette başlar, kredi gelince 16 GB'lık pakete büyütülür (anlık görüntüden). Aşağıdaki büyüme eşiklerinden biri aşılınca EC2 ya da yönetilen servislere geçilir; uygulama baştan konteyner olarak paketlendiği için geçiş kod değişikliği gerektirmez. E-posta Amazon SES ile gönderilir (Karar 50).
- **Ortamlar:** geliştirme (yerelde Docker Compose), canlı provası (bu bilgisayarda, `deploy/prova/`, uydurma değerlerle) ve AWS Lightsail'deki `rengarenk-1`. Bu sunucu bugün kapalı test ortamıdır (yalnızca sentetik veri); açılıştan önce test kullanıcıları silinip canlı sunucu olur (sahip kararı, 19 Kasım 2026). Canlı veri test ortamına hiçbir zaman kopyalanmaz.
- **Dağıtım:** GitHub Actions ile lint, derleme, tip kontrolü ve testler (CI). Sürüm, kaynak arşivi sunucuya kopyalanıp imajlar sunucuda derlenerek kurulur (`~/derle.sh`, etiket `test-<commit>`); sunucu anahtarı GitHub'a girmez, `deploy.yml` kullanılmaz (sahip kararı, 19 Kasım 2026). Her kurulum sahibin onayıyla yapılır. Geri alma, `.env.prod`'daki `TAG`'i önceki etikete çevirmekle tek adımdır (`deploy/README.md`).
- **Veritabanı göçleri** geriye uyumludur: önce yeni yapı eklenir, veri taşınır, eski yapı sonra kaldırılır. Böylece dağıtım sırasında kesinti olmaz.
- **Yedek:** pgBackRest ile günlük tam yedek ve sürekli artımlı yedek; şifreli olarak başka bir AB bölgesindeki depolama alanında (ör. `eu-west-1`, İrlanda). Günlük yedekler 30 gün, aylık yedekler 12 ay saklanır. Ayda bir yedek ayrı bir ortama otomatik geri yüklenerek test edilir (Karar 56).

## 4. Veri modeli

Her modülün PostgreSQL'de kendi şeması vardır. Ana tablolar:

| Alan | Ana tablolar | Not |
| --- | --- | --- |
| Kimlik ve hesap | users, accounts, account\_members, devices, sessions | Bir telefon numarasına bir bireysel hesap; galeri hesabına paket sınırı kadar çalışan eklenir |
| Yetki | roles, permissions, staff\_members, approvals, audit\_log | İşlem kaydı yalnızca ekleme, aylık bölümlenir, 2 yıl saklanır |
| Katalog | makes, series, models, generations, facelifts, trims, trim\_specs, catalog\_aliases | Her kaydın kaynak kimliği saklanır; güncelleme farkla işlenir |
| Kategori | categories, category\_schema\_versions | Sürümlü; yayındaki sürüm işaretli (Karar 45). Kategori kuralları ve eşleştirme ağırlıkları sürümün tanımındadır (ayrı category\_rules ve matching\_configs tablosu yok): tasarımdaki Sürümler ağırlık değişikliğini de sürüm sayar, talep ve eşleşme tek sürüm numarası taşır |
| Talep | demands, demand\_photos, demand\_events | Talep, oluşturulduğu şema sürümünü taşır; sık filtrelenen alanlar ayrı kolon, geri kalanı JSONB |
| Portföy | portfolio\_vehicles, vehicle\_photos, eids\_checks |  |
| Garaj (Karar 60–64) | garage\_vehicles, garage\_photos, garage\_forwards, garage\_notices, garage\_reminders | Plaka ve T.C. kimlik no şifreli; garaj yeri ayrı tablo tutmaz, hak defterinden hesaplanır |
| Eşleşme | matches | Skor ve hesaplandığı ayar sürümü birlikte saklanır |
| Sohbet | conversations, messages, message\_flags | Mesaj gövdesi şifreli kolon |
| Haklar | entitlement\_ledger, entitlement\_balances | Defter yalnızca ekleme; bakiye defterden hesaplanır |
| Ödeme | orders, payments, subscriptions, invoices, refunds, coupons | İade satırı sahip onayı olmadan oluşamaz (bölüm 7) |
| Güven | ratings, reports, moderation\_cases, appeals, badges |  |
| Destek | tickets, ticket\_messages, canned\_replies |  |
| Bildirim | notifications, templates, template\_versions, segments, campaigns, flows, flow\_runs, deliveries, suppression\_list |  |
| Uyum | consents, consent\_texts, iys\_records, iys\_batches, kvkk\_requests, retention\_policies, destruction\_logs, legal\_requests, breach\_cases |  |
| Ajan | agent\_tasks, agent\_actions, ai\_usage | Her eylem geri alma bilgisiyle saklanır |
| Ayar | settings, feature\_flags, packages, prices | Sürümlü |

**Kişisel veri etiketi:** şemadaki her kişisel veri kolonu (telefon, e-posta, ad soyad, adres, T.C. kimlik no, IBAN) etiketlenir. Ekranlardaki maskeleme, kullanıcının veri kopyası (Karar 58), anonimleştirme ve periyodik imha (Karar 59) bu etiketlerden otomatik çalışır; yeni bir kolon eklendiğinde ayrıca kod yazmak gerekmez.

**Yalnızca ekleme yapılan tablolarda imha:** işlem kaydı, hak defteri ve rıza kayıtlarının satırları hiçbir zaman
değiştirilmez ya da silinmez. İşlem kaydındaki IP adresi yarıyıl dönem anahtarıyla şifreli yazılır (`pii_keys`); saklama
süresi (2 yıl) dolunca periyodik imhada dönemin anahtarı silinir ve o dönemin IP adresleri okunamaz olur. Anahtar
değiştirilemez, süresi dolmadan silinemez (RR040). Bu kayıtlar kişiye kullanıcı kimliğiyle bağlıdır; hesap kapanınca kişi
anonimleştiği için bağ kopar.

Hak defteri örneği:

```sql
create table entitlement_ledger (
  id          bigint generated always as identity primary key,
  account_id  uuid not null references accounts(id),
  kind        text not null,  -- talep, ilk_mesaj, uzatma, ust_sira, acil, vitrin
  delta       int  not null,  -- artı: satın alma veya tanımlama, eksi: kullanım veya iade
  reason      text not null,  -- satin_alma, paket, tanimlama, kullanim, iade, sure_dolumu
  source_type text not null,  -- order, staff_grant, package_cycle, message, refund
  source_id   text not null,
  created_by  text not null,  -- kullanıcı, çalışan veya ajan
  created_at  timestamptz not null default now(),
  unique (source_type, source_id, kind)  -- aynı olay iki kez işlenmez
);
```

## 5. Kategori şeması ve katalog hattı

- **Şema:** her kategori sürümü alan tanımları (tip, zorunluluk, filtre, eşleşme, sihirbaz adımı, talep ya da alternatif kapsamı, koşul), kurallar ve ağırlıklardan oluşur; taban şema (konum, bütçe, açıklama) koddadır ve her kategoriye eklenir. Doğrulayıcı ve JSON Schema bu tanımdan üretilir (`packages/shared/src/category-schema.ts`); web, mobil ve API aynısıyla doğrular. Veritabanı kilidi yayındaki sürümü değiştirmeye, silmeye ve onaysız yayına almaya izin vermez (RR030–RR033).
- **Yayın:** taslak → önizleme → dört göz onayı → yayında. Talep o anki sürümle kaydedilir; eski talepler eski sürümle okunur (Karar 45).
- **Arama:** şemada "filtrede" işaretli alanlar OpenSearch eşlemesine kendiliğinden eklenir; yeni alan için yeniden indeksleme arka planda yapılır.
- **Bugünkü durum (14 Aralık 2026, sahip kararı; Karar 33, 34):** katalogun tek kaynağı sahibin elle derlediği dosyadır
  (`packages/catalog/src/sahip.ts`, konsol › Katalog › Katalog dosyası; ayrıntı `docs/KATALOG-YENI.md`). Bu bölümün
  aşağıdaki maddeleri (ana liste, TSB, VehiclesDB, vehicle-makes-models, Wikidata, ADEME, ad eşleme, kasa kuşağı, Commons
  görselleri) tarihçedir; o kod ve veri silindi. Teknik özellik ve donanım konsoldan elle girilir, araç fotoğrafları
  konsoldan yüklenir (`catalog_photos`). Veri kaynakları sayfasında (`GET /catalog/attributions`) yalnızca komşu il
  verisinin (OpenStreetMap) atfı kalır; web alt bilgisindeki VehiclesDB atfı kaldırıldı.
- **Sonradan eklenenler (13–18 Kasım 2026, sahip istekleri; Karar 33):** otomobil ve SUV'de marka, seri ve yılları sahibin ana listesi belirler (`packages/catalog/src/ana-liste/`, kaynak `ana`); 2006–2019 TSB listeleri ve "15 model yılından eski araçlar" listeleri İnternet Arşivi'nden alınır, böylece yalnızca Türkiye'de satılmış motor ve paketler 1950'ye kadar seçilir; teknik özellikler ADEME (Fransa araç onay verisi, Licence Ouverte) ve vehicle-makes-models motor kayıtlarından Türkiye'deki tiple eşleştirilir (`catalog_specs`, `catalog_variant_specs`); katalog sorumlusu konsoldan düzeltme, donanım ve ek satır girer (`catalog_spec_overrides`, silinmez). EEA verisi erişim izni bekliyor; aşağıdaki tabloda EEA'ya verilen işlerin 2001–2015 ve güncel kısmını şimdilik ADEME karşılar.
- **Katalog hattı (kişisel veri yok):** işçideki zamanlanmış işler ana kaynak olan TSB listesini ayda bir, VehiclesDB'yi ayda bir, Wikidata ve vehicle-makes-models'ı haftada bir, AB Çevre Ajansı veri setini yayınlandıkça, motodb'yi haftada bir çeker. Adımlar: indir → normalize et → önceki sürümle karşılaştır → kalite kontrolü (kaybolan model, olağandışı değişim) → imzalı paket olarak canlı ortama yayınla. Kontrol geçmezse yayın durur ve ajan bildirir.
- **Ad eşleme:** aynı modelin farklı kaynaklardaki adları catalog\_aliases tablosunda birleşir; eşleşmeyenler ajan önerisiyle onaya düşer (Karar 33). Ajan gelene kadar öneriyi kural üretir (ek, bitişik yazım, noktalama farkı, tek harf farkı, elektrikli sürüm); onaylanan eşleme tipleri hedef seriye taşır ve sonraki içe aktarmalarda uygulanır. TSB'nin yapısal yazım farkları (Jeep'in Chrysler altında olması, Range Rover'da seri adının yazılmaması, Transit kısaltmaları) ayrıştırıcıda düzeltilir; ayrıştırıcının sürümü vardır, kurallar değişince aynı dosya yeniden işlenir.
- **Kasa kuşağı ve makyaj:** vehicle-makes-models kuşağı kasa başına ve makyaj dönemine göre ayrı verir (ör. 3 Serisi Sedan 2018, 2022, 2024); bütün yıllar için kuşak olarak saklanır, tip kaydı yalnızca eski yıllar için alınır. Wikidata nesil kodunu (G20) verir; yıl Wikidata'da yoksa İngilizce Vikipedi bilgi kutusundaki üretim yılından alınır, madde ve sürüm numarası saklanır. Kuşak, başlangıç yılını kapsayan en geç kodla eşleşir; aynı kod ve kasada sırası makyaj numarasıdır. Kodu eksik nesli önceki kodun makyajı saymamak için çakışan kuşak ve kodun bitişini aşan kuşak kodsuz bırakılır. Kodsuz yıllarda makyaj TSB'deki işaretten okunur. vehicle-makes-models kapatılırsa kuşakları da görünmez.
- **Görseller:** her nesil ve makyaj için Wikimedia Commons'tan seçilen açık lisanslı fotoğraf, yazar ve lisans bilgisiyle catalog\_images tablosunda saklanır; dosyanın kopyası kendi S3 depomuza (SeaweedFS) alınır. Adayları Commons API'sinden ajan bulur, katalog sorumlusu onaylar (Karar 34). Fotoğraf nesle, kasa kuşağına ya da seriye (`series_id`, isteğe bağlı `year_from`/`year_to`) bağlanır; konsoldan elle yüklenen fotoğraf `origin = yukleme` (kaynak, yazar, lisans zorunlu), kaldırılan `status = kaldirildi`. Talep görseli `apps/api/src/catalog/photo-pick.ts` `talepFotosu` (kasa → kuşak → yıl → model geneli) ile seçilir; talep sayfası, arama dizini ve konsol kuyruğu aynı kuralı kullanır. Fotoğraf değişince `katalog.fotograf_degisti` olayı aynı işlemde yazılır, işçi serinin yayındaki taleplerini dizinde yeniler. Teknik özelliklerin elle düzeltmesi ve donanım `catalog_spec_overrides`'ta (model, isteğe bağlı yıl aralığı, paket `trim_id` ve vites `gearbox` başına; düzenlenen kaydın yerine geçen `replaced_by`; satır düzeni `hidden_rows` (gizlenen satır anahtarları, ortak `TEKNIK_SATIRLAR`) ve `extra_rows` (`{ bolum, etiket, deger }`), gizlenenler birleşir, aynı bölüm ve etiketli ek satırda sonraki geçerli; değerler okunurken kaynak özetinin üstüne yazılır, donanımda `equipment` aynı paketin en yeni listesi geçerli; konsolda yapıştırılan metin `teknikMetniOku` ile okunur), kullanıcıların "yanlış" bildirimleri `catalog_spec_reports`'ta.

### TSB ve açık kaynaklarla katalog (karar, 7 Kasım 2026)

Sahip kararı: katalog TSB listesiyle kurulur; TSB'nin eksik kaldığı her yer açık kaynaklardan tamamlanır; auto-data.net kullanılmaz. Katalogun ihtiyacı ve kaynağı:

| İhtiyaç | Açık kaynak | Lisans | Kapsam ve not |
| --- | --- | --- | --- |
| Marka ve model listesi: otomobil, motosiklet, moped, hafif ticari, kamyon, otobüs | VehiclesDB | CC BY 4.0, atıfla | 18 ülkenin resmi tescil kayıtlarından uzlaştırılmış yaklaşık 19 bin model, kasa tipleriyle; aylık sürüm. Türkiye listede yok, ama modellerin çoğu ortak. |
| Nesil ve motor seçenekleri: güç, hacim, yakıt, şanzıman, çekiş, ölçüler, ağırlık | vehicle-makes-models (GitHub) | ODbL 1.0, paylaşım koşullu | 164 marka, 7.169 nesil, 30.390 motor seçeneği; haftalık güncelleme. Veriler autoevolution.com'dan derlenmiş; köken riski var (aşağıda). |
| Resmî teknik değerler: motor hacmi, güç, yakıt, ağırlık, aks mesafesi, CO2, elektrik tüketimi | AB Çevre Ajansı (EEA) yeni otomobil CO2 veri seti | CC BY 4.0, atıfla | AB'de 2010–2025 arasında tescil edilen tüm yeni otomobiller; tip, varyant ve versiyon düzeyinde. Türkiye'de satılan modellerin büyük kısmı AB'de de satıldığı için kapsar. |
| Nesil yılları ve makyaj | Wikidata ve Wikimedia Commons kategorileri | CC0 | Yaygın modellerde iyi; nadir modellerde eksik olabilir. Kapsamı ilk denemede ölçülür. |
| Fotoğraf | Wikimedia Commons | Açık lisanslar, atıfla | Karar 34 |
| Uçak | FAA kayıtları | Kamu malı | Var |
| Türkiye'ye özgü donanım paketleri (ör. Clio Joy, Touch) | Açık kaynakta yok | — | TSB listesi (yazılı izinle) ya da galeri ve kullanıcı girdileri |
| Tekne, karavan, ATV ve UTV | Açık kaynakta yok | — | Kullanıcı girdileriyle büyür (Karar 33'te de böyleydi) |

**Birleştirme:** TSB ana kaynaktır: otomobil, arazi ve hafif ticari araçlarda marka, model, tip ve paket TSB'den gelir. TSB'de olmayanlar şu kaynaklardan tamamlanır: nesil, yıllar ve makyaj Wikidata ile vehicle-makes-models'tan; resmî motor değerleri EEA'dan; TSB'nin kapsamadığı marka, model ve araç türleri (motosiklet, kamyon, otobüs) VehiclesDB'den; 15 yaşından eski araçlar Wikidata ve vehicle-makes-models'tan. Kaynaklar çelişirse resmî kaynak (EEA, TSB) kazanır; eşleşmeyen kayıtları ajan önerir, katalog sorumlusu onaylar. Her kaydın kaynağı ve lisansı saklanır; atıflar sitenin "Veri kaynakları" sayfasında gösterilir.

**Riskler:**

- **Türkiye paketleri:** açık kaynakların tek gerçek boşluğu. TSB listesinin izinsiz kullanımı hukuki risk taşır: FSEK Ek m.8 veri tabanı yapımcısını korur (liste her ay yenilendiği için koruma sürekli tazelenir) ve TTK m.55/1-c-3 haksız rekabet hükmü de uygulanabilir. Sahip bu riski bilerek aldı; katalog TSB ile kurulur ve izin sonra istenir (Karar 33). İzin reddedilirse paket adları (gerçek bilgi oldukları için tek tek serbestçe kullanılabilir) galeri ve kullanıcı girdilerinden ve markaların Türkiye sitelerindeki model sayfalarından ajanın önerisiyle eklenir, katalog sorumlusu onaylar. İlk aylarda yaygın modellerin paketleri elle tamamlanır.
- **vehicle-makes-models'in kökeni:** veriler autoevolution.com'dan derlenmiş. Bu sitenin kullanım koşulları toplu veri alımına izin vermiyorsa veri seti hukuken sorunlu olabilir. Bu yüzden avukat teyidine kadar yalnızca kataloğu başlatmak ve çapraz kontrol için kullanılır; kalıcı değerler resmî kaynaklardan (EEA, TSB) gelir.
- **ODbL paylaşım koşulu:** ODbL'li bir veri tabanından türetilen veri tabanı herkese açık kullanılırsa aynı lisansla paylaşılmalıdır. Bu yüzden ODbL'li veriler katalogda ayrı işaretlenir ve TSB verisiyle karıştırılmaz.
- **Eski araçlar:** EEA 2010 öncesini kapsamaz; daha eski araçlarda teknik değerler Wikidata ve vehicle-makes-models'tan gelir.

**Sonuç:** TSB ile açık kaynakların birleşimi katalogun tüm ihtiyacını ücretsiz karşılar; yalnızca tekne, karavan ve ATV/UTV kullanıcı girdileriyle büyür. TSB izni katalog kurulduktan sonra resmî kanaldan istenir. Riski sınırlamak için kasko değerleri hiçbir yerde gösterilmez ve saklanmaz, yalnızca yayınlanan aylık dosyalar kullanılır ve TSB kayıtları ayrılabilir tutulur; izin reddedilirse bu kayıtlar açık kaynaklar ve kullanıcı girdileriyle değiştirilir. Güncelleme (6 Aralık 2026): TSB, listenin herkese açık veri olduğunu ve yazılı izin gerekmediğini bildirdi; önlemler sürer.

**TSB dosyasının alınması (sahip kararı, 7 Kasım 2026):** dosya iki yoldan girer ve ikisi de aynı hattan geçer. (1) Konsoldan yükleme: bir çalışan dosyayı TSB sitesinden indirip yönetim konsoluna yükler. (2) Otomatik çekme: sitenin "Dosyayı İndir" düğmesinin kullandığı adres (`/InsuranceData/GetLatestExcelFile`) 6 saatte bir sorulur, yeni dosya varsa indirilir; konsoldan açılıp kapatılır, başlangıçta kapalıdır. Bu adres belgelenmiş bir API değildir ve değişebilir; değişirse kalite kontrolü yayını durdurur, 48 saat güncellenemezse uyarı gider ve dosya konsoldan yüklenir. Dosya biçimi (Ekim 2026): dönem satırı, başlık (Marka Kodu, Tip Kodu, Marka Adı, Tip Adı, 15 model yılı), her tip bir satır; TSB'de seri ve paket ayrı alan değildir, tip adından ayrıştırılır.

Kaynaklar: [VehiclesDB](https://github.com/vehiclesdb/vehiclesdb) · [vehicle-makes-models](https://github.com/gor3a/vehicle-makes-models) · [EEA yeni otomobil CO2 veri seti](https://sdi.eea.europa.eu/catalogue/srv/api/records/b4044b06-2e6b-4f8e-a6e6-66e0e98bb0dd) · [EEA veri klasörü, 2010–2025](https://www.eea.europa.eu/data-and-maps/data/co2-cars-emission-22/folder_contents) · [NHTSA vPIC (ABD, kamu malı)](https://vpic.nhtsa.dot.gov/About)

## 6. Eşleştirme motoru

- **Talepten araçlara:** talep yayınlanınca ya da değişince işçi, OpenSearch'te sert koşullarla aday araçları bulur: kategori, il veya alıcının seçtiği mesafe, bütçe üst sınırı +%5, alıcı "kesin" dediyse vites ve yakıt. Sonra her aday için skor hesaplanır.
- **Araçtan taleplere:** galeri portföyüne araç eklediğinde yayındaki talepler kayıtlı sorgularla bulunur; her talep OpenSearch'te bir kayıtlı sorgu olarak durur. Böylece eklenen araç, uyan bütün taleplerle tek sorguda eşleşir.
- **Skor:** ağırlıklı uyumun yüzdesi, yani her ölçütün ağırlığı ile uyum değerinin çarpımlarının toplamı, ağırlıkların toplamına bölünür. Ağırlıklar kategori bazında ayardan gelir ve yönetim konsolundan değişir (Karar 45).

| Ölçüt | Başlangıç uyum kuralı |
| --- | --- |
| Marka, seri, model | aynı model 1 · aynı seri farklı model 0,7 · aynı marka 0,3 · diğer 0 |
| Model yılı | aralıkta 1 · aralık dışında her yıl için −0,2 |
| Bütçe | aralıkta 1 · üst sınırın %0–5 üstü 1'den 0,5'e iner · alt sınırın altı 0,9 |
| Kilometre | sınırın altında 1 · her %10 aşım için −0,2 |
| Kasa, makyaj, yakıt, renk | seçimdeyse ya da seçim yapılmamışsa 1 · değilse 0 |
| Donanım paketi | aynı paket 1 · üst paket 0,6 · alt paket 0,2 |
| Hasar kaydı | alıcının isteğine uygunsa 1 · değilse 0,3 |
| Konum | aynı ilçe 1 · aynı il 0,8 · komşu il 0,5 |

Bu değerler başlangıç içindir ve ayardadır; gerçek taleplerle ayarlanacak.

- **Bildirim:** skoru 80 ve üstü olan galeri "sana uygun talep" bildirimi alır. Galeri başına günde en fazla 20 anlık eşleşme bildirimi gider; fazlası günlük özete eklenir.
- **Deneme alanı:** yönetim konsolundaki simülasyon aynı fonksiyonu taslak ağırlıklarla çağırır; ekranda görülen sonuç canlıda çıkacak sonuçla aynıdır.

## 7. Haklar, ödemeler ve iade güvencesi

- **Hak defteri:** her satın alma, paket yenilemesi, çalışan tanımlaması, kullanım ve iade defterde bir satırdır. Aynı anda iki işlemin aynı hakkı kullanmasını hesap bazında kilit önler.
- **Kullanım sırası:** önce günlük ücretsiz hak (gece 00.00'da, İstanbul saatiyle yenilenir), sonra paket hakkı, en son satın alınan ek hak. İlk mesajın gönderilmesi ile hakkın düşmesi aynı veritabanı işlemindedir.
- **Web ödemesi:** PayTR iFrame. Ödeme sonucu bildirimi imzasıyla doğrulanır ve aynı bildirim iki kez gelse de bir kez işlenir. Galeri abonelikleri saklanan kartla tekrarlı tahsil edilir; başarısız ödeme 3 gün içinde yeniden denenir.
- **Mobil ödeme:** App Store ve Google Play; satın alma ve mağaza iadeleri RevenueCat bildirimleriyle deftere düşer (Karar 38).
- **Fatura:** ödeme onaylanınca e-Arşiv entegratörüne gönderilir; başarısızsa kuyrukta yeniden denenir.
- **İade güvencesi** ("bana sorulmadan sistemde hiçbir zaman iade yapılmasın"): teknik olarak dört kilitle sağlanır.
  1. İade satırı, yalnızca sahibin onayladığı bir onay kaydıyla oluşabilir. Veritabanı kuralı onaylayanın Sahip rolünde olduğunu ve onayın 72 saatten eski olmadığını kontrol eder; kural uygulama kodundan bağımsızdır.
  2. PayTR iade anahtarı yalnızca "iade yürütücü" işçisinde bulunur. API, yönetim konsolu ve ajan bu anahtara erişemez.
  3. Yürütücü iadeden hemen önce onayı yeniden doğrular, tutarın ödemeyi aşmadığını kontrol eder ve işlem kaydına yazar.
  4. Ajan servis hesabının iade oluşturma izni yoktur; yalnızca öneri kaydı açabilir.

  Apple ve Google'ın kendi iade kararları bizim kontrolümüzde değildir; yalnızca kayda geçer.

  Tetikleyicilerin hata kodları (`packages/db/prisma/migrations/20261109000000_init/migration.sql`): RR001 yalnızca
  ekleme yapılan tabloda güncelleme ya da silme; RR010 iade kaydının tutarı, ödemesi veya onayı değiştirilemez; RR011
  onay yok; RR012 onaylanmamış; RR013 onaylayan Sahip değil; RR014 onay 72 saatten eski; RR015 tutar veya ödeme onayla
  eşleşmiyor; RR020 karara bağlanmış onay değiştirilemez. Bu kilitler hiçbir gerekçeyle gevşetilmez.

- **Hesap kapatmada iade (Karar 31, 39; sahip onayı 9 Kasım 2026):** kapatma iade yapmaz. Web'den alınıp kullanılmamış
  haklar (kalan hak en yeni satın almadan geriye dağıtılır, satın alınan adetle sınırlı) için ajan servis hesabı her
  sipariş adına Onay kuyruğunda bir iade isteği açar; istek yukarıdaki dört kilitten geçer, yalnızca Sahip onaylar.
  Kimlik ve telefon doğrulama kaydı `account_closures` tablosunda 5 yıl şifreli saklanır (Karar 59).

## 8. Mesajlaşma ve güvenlik

- Mesajlar WebSocket ile anında iletilir; alıcı çevrimdışıysa bildirim katmanına düşer.
- Telefon numarası, alıcı izin verene kadar gizlidir; numara paylaşımı bir olay olarak kaydedilir.
- **Mesaj güvenliği iki katmanlıdır:** önce anında kurallar (IBAN, telefon, kısaltılmış bağlantı, kapora kalıpları) uyarı etiketi ekler; ardından maskeli yapay zekâ sınıflandırması birkaç saniye içinde çalışır. Yüksek riskli mesaj gizlenir ve moderasyona düşer (Karar 41, 42).
- Yüklenen araç fotoğraflarında plaka, yükleme anında uygulama sunucusunda çalışan açık kaynaklı bir modelle bulanıklaştırılır.
- Mesaj gövdesi şifreli saklanır; moderasyon ekranında yalnızca şikâyet edilen kesit, maskeli olarak açılır.

## 9. Bildirim katmanı

- **Akış:** olay → alıcıların bulunması → tercih ve rıza kontrolü (İYS) → sıklık sınırı (ticari iletide kişi başı haftada 2) → sessiz saat (ticari ileti 21.00–09.00 arasında sabaha ertelenir) → kanal sırası (uygulama içi → push → e-posta → WhatsApp) → kanal bağdaştırıcısı → teslim kaydı (Karar 48, 49).
- **Bağdaştırıcılar:** uygulama içi (veritabanı ve WebSocket), push (FCM, web ve mobil), e-posta (Amazon SES, SMTP ile; Karar 50), WhatsApp (Meta Cloud API, onaylı utility şablonlarıyla; yalnızca kritik iletiler, 22 Kasım 2026'da SMS'in yerine). SMS (ana ve yedek sağlayıcı, hata oranı eşiği aşılınca otomatik yedeğe geçiş) yalnızca doğrulama kodunun kapalı yedeğidir.
- **E-posta gönderimi:** Amazon SES (SMTP ile, Karar 50). İşlemsel ve ticari ayrı alt alan adı ve yapılandırma kümesi; ticari gönderim limiti bildirim servisinde uygulanır; geri dönen ve şikâyet bildirimleri adresleri otomatik olarak gönderim dışı listesine alır.
- **Şablonlar:** e-postalar MJML'den HTML'e derlenir; değişkenler Handlebars ile doldurulur; tasarım değerleri (Karar 46) derlemede eklenir. WhatsApp metni Meta'daki şablondadır; uygulama yalnızca şablon adını ve sıralı değişkenleri gönderir. Her teslim kaydı kullanılan şablon sürümünü taşır.
- **Otomatik akışlar:** her akış bir JSON tanımıdır (tetikleyici, bekleme, koşul, ileti, hedef); beklemeler gecikmeli kuyrukla yapılır; her kişinin akıştaki durumu ayrı tutulur (Karar 51).

## 10. Yapay zekâ katmanı ve ajan

- **Ağ geçidi uygulama sunucusunda çalışır.** Her istek önce maskelenir: telefon, e-posta, IBAN, T.C. kimlik no, plaka ve ad soyad yer tutucuyla değiştirilir; yanıt dönünce yer tutucular gerektiğinde geri konur. Kişisel veri sağlayıcıya maskelenmeden gitmez (Karar 41, 57).
- **Bütçe:** görev başına maliyet sayacı; %80'de uyarı, sınırda yalnızca kritik görevler (Karar 57).
- **İstemler sürümlüdür;** her çağrı görev, istem sürümü, token ve maliyetle kaydedilir. İçerik kaydı da maskelidir.
- **Sağlayıcı (T11):** tüm görevlerde AWS Bedrock Converse API ile iki boyda da Amazon Nova 2 Lite kullanılır (`eu.` çıkarım profili, istek AB bölgelerinde kalır). 7 Aralık 2026'da sahip Claude Haiku 5.5'i seçti; AWS kotası 0 olduğu için aynı gün kota açılana kadar Nova 2 Lite kararı verildi. Kota açılınca model tablosu Haiku 5.5'e döner (sıcaklık yok, düşünme kapalı). Teknik özellik ve donanımı yapay zekâ araştırmaz: değerleri sahip konsoldan girer (7 Aralık 2026 sahip kararı; aynı gün denenen web araştırması kaldırıldı). Sahibin yazdığı metni yapay zekâ okuyup alanlara ve donanım listesine yerleştirir (görev `teknik_metin`, 8 Aralık 2026 sahip isteği); çıktı metne ve listelere göre doğrulanır, metinde olmayan değer alınmaz, sahip kontrol edip kaydeder. AWS kredileri maliyeti karşılar ve AWS ile yapılacak standart sözleşme bu kullanımı da kapsar (Karar 37). Uygulama yalnızca model çağırma yetkili ayrı bir IAM kullanıcısının anahtarını kullanır. Yayından önce her görev 200 gerçekçi, maskeli örnekle sınanır; Türkçe kalitesi yetmeyen görevde başka bir Bedrock modeli denenir. Ağ geçidi sağlayıcıdan bağımsızdır; Vertex bağdaştırıcısı da kodda durur.
- **Ajan bir görev çalıştırıcıdır.** Her görev bir tetikleyici, kurallar, izin verilen eylemler ve günlük limitten oluşur (Karar 41). Ajan, yönetim konsolunun kullandığı API'yi "Ajan" rolündeki bir servis hesabıyla çağırır; bu yüzden rolünün izin vermediği hiçbir şeyi teknik olarak yapamaz. Her eylem geri alma bilgisiyle işlem kaydına yazılır. Durdurma düğmesi bir özellik anahtarıdır; her görev ilk adımda onu kontrol eder.

## 11. Kimlik, yetki ve işlem kaydı

- **Kullanıcı girişi (Karar 18, 12 Kasım 2026'da değişti):** Google (OpenID Connect, yetki kodu + PKCE; yönetim girişiyle aynı bağdaştırıcı), iPhone'da Apple (kimlik jetonu Apple'ın açık anahtarlarıyla doğrulanır) ya da e-posta ve şifre (scrypt özeti; hız sınırı ve kara liste girişle aynı). Üyelik telefon kodu doğrulanınca tek veritabanı işleminde açılır; kod WhatsApp ile, yedekte SMS ile gider ve 6 hanelidir, denemeler sınırlıdır. Kısa ömürlü erişim jetonu ve cihaz başına 90 günlük yenileme jetonu kullanılır. E-posta doğrulama ve şifre sıfırlama bağlantıları tek kullanımlıktır, veritabanında yalnızca özetleri durur.
- **Yönetim girişi:** şirket e-postasıyla tek oturum ve zorunlu 2FA; 30 dakika hareketsizlikte oturum kapanır (Karar 40).
- **Yetki:** izin tabanlıdır, roller izin kümeleridir; her API uç noktası belirli bir izin ister. Kişisel veri alanları yanıtta varsayılan olarak maskelidir; açmak gerekçe ister ve kayda geçer.
- **İlan yönetimi (7 Aralık 2026):** çalışan talep, galeri aracı ve garaj aracını yayından kaldırabilir ve yeniden yayına alabilir; bu moderasyon kararı değildir, ilanda `staff_removed_at` / `staff_removed_note` (talepte `passive_reason = yonetim`) tutulur ve kullanıcı kaldırılan ilanı kendisi açamaz. Yetkiler `ilan.yonet`, `ilan.sure`, `ilan.toplu_kaldir`; bir uç birden çok izinden birini kabul edebilir (`RequireAnyPermission`), işlem başına izin ayrıca denetlenir. Her işlem, bildirim olayıyla aynı veritabanı işleminde işlem kaydına yazılır.
- **Dört göz:** tek bir onay motoru vardır (istek, kimin onaylayacağı, süre, sonuç); onaylanan işlem kuyruktan yürütülür. Fiyat, toplu gönderim, kupon, kalıcı engelleme ve iade aynı motoru kullanır.
- **İşlem kaydı:** yalnızca ekleme yapılır; her satır bir öncekinin özetini taşıdığı için sonradan değiştirilmesi fark edilir. 2 yıl saklanır.

## 12. Olaylar, arama ve raporlama

- **Outbox:** her işlem kendi olayını aynı veritabanı işleminde outbox tablosuna yazar; bir aktarıcı olayları PostgreSQL tabanlı kuyruğa (pg-boss) iletir; işçiler kuyruktan iş alır. Böylece kayıt yapılıp olayın kaybolması mümkün olmaz.
- **Olay örnekleri:** talep.yayinlandi, talep.suresi\_doluyor, portfoy.arac\_eklendi, eslesme.bulundu, ilk\_mesaj.gonderildi, sohbet.acildi, arac.bulundu, odeme.alindi, odeme.basarisiz, iade.onaylandi, sikayet.acildi, galeri.basvurdu, riza.degisti.
- **Arama:** talepler, portföy ve katalog için OpenSearch indeksleri; Türkçe dil çözümleyici. İndeksler olaylarla güncel tutulur, her gece tam tutarlılık kontrolü yapılır.
- **Raporlama:** ürün olayları aylık bölümlenmiş bir tabloda tutulur ve her gece özet tablolara toplanır; kontrol paneli ve raporlar özet tablolardan okur (Karar 44). Kişisel veri içeren ham kayıtlar raporlara girmez.
- **Reklam ölçümü:** rızası olan kullanıcılar için dönüşümler sunucudan Meta ve Google'a gönderilir; reklam harcamaları her gece çekilir (Karar 35, 44).

## 13. Güvenlik, KVKK ve izleme

- **Kişisel verinin yeri:** veritabanı, dosyalar, yedekler, uygulama kayıtları ve hata izleme AWS Frankfurt'tadır (Karar 37). Yurt dışına aktarım KVKK m.9 standart sözleşmesiyle yapılır ve 5 iş günü içinde Kurum'a bildirilir; canlıya çıkmadan önce zorunlu. Yapay zekâ isteklerinde maskeleme sürer, test ortamına canlı veri kopyalanmaz.
- **Şifreleme:** aktarımda TLS, diskte şifreleme; telefon, e-posta, T.C. kimlik no ve mesaj gövdesi uygulama düzeyinde ayrıca şifrelenir. Şifreleme anahtarları veriden ayrı tutulur.
- **Sırlar:** depoda SOPS ile şifreli saklanır, yalnızca sunucuda açılır; hiçbir anahtar kodda ya da ekranda görünmez (Karar 56).
- **Uygulama güvenliği:** hız sınırları, bot koruması, OWASP kontrolleri, bağımlılık taraması; yılda bir dış sızma testi.
- **İzleme:** Prometheus, Grafana, Loki, Alertmanager ve GlitchTip (henüz kurulmadı). Kritik uyarılar konsolda ve şirket e-postasıyla gelir; SMS ile gitmez (sahip kararı, 9 Kasım 2026).

## 14. Aylık maliyet tahmini

| Kalem | Tahmin | Not |
| --- | --- | --- |
| AWS Lightsail: 16 GB sunucu (4 çekirdek, 320 GB, 6 TB trafik, IP dahil) | 84 USD (krediler sürdükçe 0) | Karar 37; Activate kredisi 1.000 USD, bitiş tarihi takip edilir |
| Yedek alanı ve anlık görüntüler | 6–8 USD | Lightsail depolama (100 GB 3 USD) ve haftalık görüntü |
| E-posta (Amazon SES) | ~1 USD | 1.000 e-posta 0,10 USD (Karar 50) |
| Telefon doğrulama kodu | Kullanıma göre | Yalnızca üyelikte bir kez (Karar 18); WhatsApp kimlik doğrulama mesajı Türkiye'de kod başına yaklaşık 0,001 USD |
| Yapay zekâ (Bedrock, Nova 2 Lite; sonra Claude Haiku 5.5) | ~15 USD (krediler sürdükçe 0) | Sınır konsoldan (Karar 57) |
| Apple ve Google geliştirici hesabı | 99 USD/yıl ve 25 USD bir kez |  |
| RevenueCat | Başlangıçta ücretsiz | Gelir eşiği aşılınca ücretli |

Krediler sürerken sabit gider yalnızca geliştirici hesapları ve WhatsApp mesajları; krediler bitince ayda yaklaşık 105–120 USD (sunucu, yedek, yapay zekâ) ve WhatsApp. WhatsApp'ın kritik bildirim (utility) mesajları da Meta'nın Türkiye fiyatıyla ücretlidir; tutar Meta faturasında görünür.

## 15. Geliştirme sırası

1. **Temel:** monorepo, CI/CD, ortamlar, kullanıcı girişi, yetki ve işlem kaydı iskeleti, outbox, izleme. (İlk plandaki kendi e-posta sunucusu ve ısınması yerine 12 Kasım 2026'dan beri Amazon SES; Karar 50.)
2. **Pazar çekirdeği:** katalog hattı, kategori şemaları, talep sihirbazı, liste ve arama, galeri başvurusu, portföy, eşleştirme, ilk mesaj, sohbet, haklar.
3. **Ödemeler:** PayTR, mağaza ödemeleri, abonelik, e-Arşiv, iade akışı.
4. **Bildirimler:** bildirim katmanı, push, e-posta, WhatsApp (SMS'in yerine), şablonlar, otomatik akışlar.
5. **Güven ve yönetim:** moderasyon, destek, rozetler, yönetim konsolu; ajan görevleri tek tek açılır.
6. **Büyüme:** kampanyalar, açılış sayfaları, reklam ölçümü, raporlar.

Her aşama özellik anahtarının arkasında canlıya çıkar; önce çalışanlarla denenir, sonra herkese açılır.

## 16. Açık teknik konular

- [x] Yapay zekâ sağlayıcısı: tüm görevlerde AWS Bedrock, Amazon Nova 2 Lite (Claude Haiku 5.5 seçildi, AWS kotası açılınca ona geçilir; 7 Aralık 2026; 12 Kasım 2026'da Vertex AI'dan değişti)
- [x] Yönetim girişi için Google Workspace (onaylandı)
- [x] AWS kurulumu: Lightsail sunucusu, statik IP, güvenlik duvarı (12–13 Kasım 2026, kapalı test)
- [x] AWS Bedrock'un açılması (test sunucusunda çalışıyor, 7 Aralık 2026)
- [ ] AWS: yedek alanı, izleme, SOPS, KVKK standart sözleşmesi ve bildirimi (Karar 37)
- [x] E-posta: Amazon SES alan adı doğrulaması ve üretim erişimi (Karar 50; 19 Kasım 2026)
- [x] Telefon doğrulama kodu ve kritik bildirimler: WhatsApp (numara ve üç onaylı şablon hazır, test sunucusunda açık, 6 Aralık 2026; Meta işletme doğrulaması değerlendirmede); SMS kapalı yedek (Karar 18, 48)
- [x] e-Arşiv entegratörünün seçimi: Nilvera (sözleşme imzalandı, 2–6 Aralık 2026)
- [ ] Apple ve Google geliştirici hesaplarının şirket adına açılması (Apple kurumsal hesap için D-U-N-S numarası gerekir)
- [ ] Eşleştirme uyum kurallarının ilk değerlerinin gerçek taleplerle ayarlanması
