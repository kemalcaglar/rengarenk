# Yeni katalog: sahibin dosyası (14 Aralık 2026)

Sahip kararı (14 Aralık 2026): araç kataloğunun tek kaynağı sahibin elle derlediği dosyalardır. Eski bütün katalog
verisi (TSB, TSB arşivi, vehicle-makes-models, Wikidata, ADEME, VehiclesDB, yerli klasikler, ana liste, ad eşleme,
kasa kuşakları), eski teknik özellikler ve donanımlar, Wikimedia Commons ve eski araç fotoğrafları silinir.
Dosyadaki veri olduğu gibi kullanılır: sahibin gözünde hata ya da eksik değildir, düzeltilmez, tahminle tamamlanmaz.

## Kararlar

| Konu | Karar |
| --- | --- |
| Kaynak | Sahibin dosyası, kategori başına. Güncelleme elle: sahip yeni dosya verir, konsoldan ya da komutla yüklenir |
| İlk kategori | Otomobil (`Otomobil-full-excel-14122026.csv`, 182.362 satır). Diğer kategorilerin dosyaları sonra gelecek |
| Diğer kategoriler | Eski verileri şimdi silinir; dosyası gelene kadar marka ve model elle yazılır |
| Seçici | Çok sütunlu seçici (Cascading Multi-Column Selector): Marka › Model › Yıl › Yakıt › Kasa › Motor › Versiyon › Araç |
| Yıl | Birden çok yıl seçilebilir (aralık: ilk ve son tıklanan yıl); sonraki sütunlar seçilen yılların hepsinden gelir |
| Zorunlu | Marka, model ve yıl; yakıt, kasa, motor, versiyon ve araç "Fark etmez" bırakılabilir |
| Hız ve koruma | Her seçim yalnızca bir sonraki sütunun seçeneklerini getirir; toplu veri veren uç yok, IP başına hız ve günlük sınır |
| Teknik özellik | Yalnızca dosyadakiler: üretim yılları, vites, kasa tipi, motor gücü, motor hacmi. Gerisini sahip konsoldan girer |
| Fotoğraf | Commons kaldırılır. Konsoldan elle yükleme; yüklenen fotoğrafa logo otomatik basılır, plaka otomatik bulanıklaşır |

## Dosya biçimi

`;` ile ayrılmış, UTF-8 (BOM'lu) CSV. Sütunlar: Kategori; Yıl; Yakıt; Marka; Model; Kasa; Motor; Versiyon; Araç;
Üretim Yılları; Vites; Kasa Tipi; Motor Gücü; Motor Hacmi; Detay. Motor, versiyon ve araç boş olabilir (yalnızca
marka ve model bilinen araç).

### Diğer kategoriler (25 Aralık 2026)

Sahibin "bütün kategorilerimiz bunlar olacak" kararıyla kategori ağacı dosyalardaki 14 kategori oldu
(`packages/shared/src/categories.ts`: `VEHICLE_CATEGORIES`, `SUB_CATEGORIES`). Kiralık, Deniz, Hava ve eski ticari alt
kategoriler kapandı (silinmedi; eski talepler durur).

- **Düz dosya** (yukarıdaki sütunlar): Otomobil, Arazi/SUV/Pick-up. Bunlar ve Minivan & Panelvan "tam katalog"tur
  (`TAM_KATALOGLAR`): seçici yakıt ve kasayı da sorar, motor hacmi, gücü, çekiş ve hasar kaydı Tercihler'de sorulmaz.
- **Seviyeli dosya** (`Kategori; Seviye 2 … Seviye 8; Araç; Üretim Yılları; Vites; Kasa Tipi; Motor Gücü; Motor Hacmi;
  Detay`): diğer kategoriler. Alt kategorisi olanda Seviye 2 alt kategori, Hasarlı'da araç türüdür; kalan seviyeler
  marka › model › motor › versiyon olur. Tarım'da "marka" makine türü, "model" marka; yedek parçada ürün grubu › tür ›
  alt tür › ürün (`KATALOG_ETIKETLERI`). Yalnızca markası olan satır (kickscooter "TNE") ve yılsız satır geçerlidir:
  yılsız araç her yılı karşılar, seçicinin yıl listesi 1950'ye kadar iner. Yedek parça ve ekipmanlarda yıl sorulmaz
  (`YILSIZ_KATALOGLAR`). Karavan satırları katalog değildir (atlanır, `atlanan`).
- **Katalog anahtarı:** her aracın `categories` dizisi [alt, üst] (`['cekici', 'ticari']`); üst anahtar portföy ve garaj
  formlarında bütün altları kapsar. Hasarlı listeleri ana kataloglarda yok, kendi anahtarları var
  (`hasarli-otomobil`, `hasarli-arazi`, `hasarli-minivan`, `hasarli-motosiklet`, `hasarli-ticari`); talepteki
  "Araç türü" seçer (`katalogAnahtari`). Okunur ad `katalogAdi`.
- **Kategori akışları:** sahibin görselleri (`KatalogVerisi\kategoriSecimiSonrasiIlerlemeGorselleri`) satıcı formudur;
  alıcı talebinde fiyat bütçe, kilometre "en çok", sayısal değerler aralık ya da "en az" oldu, plaka, ilan başlığı ve
  süresi sorulmaz (`category-defaults.ts`). Yedek parçanın akışını biz kurduk: ürün seçimi, takılacağı araç, parça
  numarası, durum, orijinallik, adet, garanti, teslimat, fatura; konum kapsamı "Bütün Türkiye" (`konumKapsami:
  'turkiye'`: il elemesi yok, yakın il skoru artırır).
- **Var olan veritabanı:** `kategori:esitle` (sunucuda `node dist/cli/kategori-esitle.js`) ağacı, adları ve sırayı
  düzeltir, listede olmayanı kapatır (işlem kaydıyla); şeması farklı kategoriyi Sahip adına Onay kuyruğuna gönderir.
  Açık taslağı olan kategoriye dokunmaz. `kategori:esitle --yenile`: Sahip adına onayda bekleyen taslak güncel
  varsayılandan farklıysa istek geri çekilir ve güncel tanım yeniden onaya gider (konsolda açık taslağa ve başka
  çalışanın isteğine dokunmaz; onayı yine Sahip verir).
- **Etiketler:** görseldeki adlar bire bir ("Yıl", "Kilometre", "Vites tipi", "Yakıt tipi", "Motor hacmi" cm³, "Hız"
  km/h, "Ağır hasar kaydı"); görselde olmayan "Kimden" sorulmaz. Ticari alt kategoriler (kamyon, çekici, dorse…) de
  aynı adları kullanır. Karavanın kataloğu yok: "Karavan türü" Araç adımında, marka elle yazılır.

## Veritabanındaki karşılığı

| Dosya | Tablo |
| --- | --- |
| Marka | `catalog_makes` |
| Model | `catalog_series` |
| Motor | `catalog_models` |
| Versiyon | `catalog_trims` (motorun altında) |
| Araç (yıl hariç bütün sütunlar aynı) | `catalog_variants` (kaynak `sahip`; yıllar `years`, üretim yılları, vites, kasa tipi, güç, hacim) |

## İş sırası

- [x] 1. Veri katmanı: eski tabloların ve verinin silinmesi (göç), dosya okuyucu, içe aktarma (komut ve konsol)
- [x] 2. Seçim uçları (sütun başına, hız sınırlı) ve eski katalog uçlarının kaldırılması
- [x] 3. Talep sihirbazında çok sütunlu seçici (web, mobil); dosyası olmayan kategoride elle marka/model
- [x] 4. Talep sayfası, arama, eşleştirme, başlık; teknik sekmesi dosyadaki değerler + elle girilenler
- [x] 5. Konsol Teknik özellikler düzenleyicisinin yeni kataloğa uyarlanması
- [x] 6. Portföy ve garaj formlarında seçici
- [x] 7. Fotoğraflar: Commons'un kaldırılması, elle yükleme, otomatik logo ve plaka bulanıklaştırma
- [x] 8. Test sunucusu: yedek, göç, dosyanın yüklenmesi, kontrol (sahip onayıyla; 14 Aralık 2026, sürüm `test-910ec7c`,
  yedek sunucuda `~/aktarim/sunucu-oncesi-yeni-katalog-20261214.dump`, dosya `~/katalog-verisi/`; 48.761 araç, 82 marka,
  900 model; SeaweedFS'teki eski `katalog/nesil` görselleri silindi)

## Nasıl çalışır

- **Yükleme:** konsol › Katalog › Katalog dosyası (`/katalog/dosya`, uç `POST /staff/catalog/dosya`, yetki
  `kategori.ayarla`) ya da sunucuda `node dist/cli/katalog-yukle.js <dosya>`. Tek veritabanı işleminde uygulanır; aynı
  dosya ikinci kez işlenmez; dosyadan çıkan araç silinmez (`in_latest = false`, yeni taleplerde görünmez, eski
  talepler bozulmaz). Tarayıcı dosyanın boyutunu `x-dosya-boyut` başlığında bildirir, yarım gelen dosya reddedilir.
- **Seçici:** `GET /catalog/secim/:sutun?kategori&marka&model&yilMin&yilMax&yakit&kasa&motor&versiyon` yalnızca
  istenen sütunu verir; IP başına dakikada 120, günde 3.000 istek. Adlar `GET /catalog/adlar`. Web
  `components/katalog-secici.tsx` (yan yana sütunlar), mobil `components/katalog-secici.tsx` (adım adım).
- **Talepte saklanan:** `alanlar.model = { make, series }`; alternatifte `yil`, `yakit`, `kasa` (dosyadaki ad),
  `motor`, `paket` (versiyon), `arac`; araç seçilince `vites`, tek kasa tipli kasa seçilince `kasaTipi`. "Fark etmez"
  `sihirbaz.gecilen` içinde. Ortak kurallar `packages/shared/src/katalog.ts` (`secimiAlternatifeYaz`).
- **Fotoğraflar:** konsol › Katalog › Araç görselleri (`/katalog/gorseller`). Fotoğraf modele, isteğe bağlı yıl
  aralığına ve kasaya bağlanır (`catalog_photos`). Yüklemede özgün kopya saklanır (yalnızca konsolda görünür),
  gösterilen kopyada plaka kapalı ve sağ altta logo (`apps/api/assets/logo/filigran.png`; stüdyo görünümünde aşağıya bakın). Plaka bulma
  `PLAKA_PROVIDER`: `rekognition` (AWS Rekognition DetectText, Frankfurt; yalnızca `rekognition:DetectText` yetkili
  ayrı IAM anahtarı `PLAKA_ACCESS_KEY_ID/SECRET`) ya da `none` (plaka konsolda elle işaretlenir). Talep, kasası ve
  yılları en iyi uyan fotoğrafı gösterir (`talepFotosu`); yoksa marka ve model kapağı.
- **Bağlantıdan yükleme (2 Ocak 2027, sahip isteği):** konsolda dosya yerine görselin bağlantısı verilebilir
  (`POST staff/catalog/foto/baglanti`); görsel `UzakGorselIndirici` (`apps/api/src/common/uzak-gorsel.ts`) ile indirilir
  ve dosya yüklemeyle aynı hattan geçer, kaynak adres işlem kaydının `after.kaynak` alanına yazılır. Sunucunun iç ağına
  istek atılamaz: yalnızca http/https ve 80/443; özel, döngü, bağlantı-yerel (169.254.169.254) ve ayrılmış adresler ad
  çözümlemesinin kendisinde (bağlanma anında) reddedilir, her yönlendirme (en çok 3) aynı denetimden geçer; en çok 10 MB,
  20 saniye. Bazı siteler otomatik indirmeye izin vermez (HTTP 403); o zaman görsel dosya olarak yüklenir.
- **Stüdyo görünümü (2 Ocak 2027, sahip isteği):** plaka alanı her yönde biraz genişletilip
  pikselleştirilerek bulanıklaştırılır, kenarı yumuşak geçişli (`plakaKapat`; beyaz kutu plakayı bazen tam
  kapatmıyordu). `ARKA_PLAN_PROVIDER=yerel` iken fotoğraf `status = isleniyor`, `arka_plan = bekliyor` kaydedilir
  (herkese gösterilmez) ve işçi `katalog.foto_isle` olayında (`CatalogPhotoService.arkaPlanIsle`) arka planı kaldırır:
  ayırıcıya plakası kapatılmış kopya gider, maske temizlenir (`maskeTemizle`: küçük ayrık parçalar düşer), araç
  1600×1200 tuvale ortalanır, kenar rengi düzeltilir (eski arka planın renkli halesi gider), gölgesiyle düz renkli
  zemine konur, zeminin üstünde logonun yazısız renkli işareti, tam canlılıkta (`vitrinUret`, `arka-plan-isaret.png`; sahip isteği). Zemin
  rengi fotoğrafın kimliğinden `ZEMIN_RENKLERI`'nden seçilir (açık gri, kum, taş, kiremit, petrol, füme, antrasit;
  sahip kuralı: logodaki mavi, pembe, sarı, yeşil kullanılmaz). Hafif modelin yerine tam boy BiRefNet denendi (970 MB,
  7 kat yavaş, tepe 1,2 GB): bu fotoğraflarda daha temiz değildi. Başarılıysa `aktif` + `arka_plan = kaldirildi`; araç bulunamazsa ya da model hata verirse
  `arka_plan = hata`, fotoğraf gizli kalır, konsolda "Yeniden dene" (`POST staff/catalog/foto/:id/yeniden-isle`; ayırıcı
  açılmadan önceki fotoğraflarda "Arka planı kaldır"). Plaka elle düzeltilince aynı yol baştan çalışır. Ayırıcı
  (`arka-plan.ts`): BiRefNet lite (MIT), ONNX, sunucunun kendisinde, yalnızca işçide; bellek havuzu kapalı (tepe
  ~500 MB, açıkken 7–9 GB), tek iş parçacığı, fotoğraf başına bilgisayarda ~15 sn, test sunucusunda ~90 sn (iki iş parçacığı ve glibc ayarları hızlandırmadı, havuz açıkken süreç bellekten öldürüldü; 2 Ocak 2027 ölçümü), 10 dk boşta kalınca model bırakılır. Model
  imaja Dockerfile'da sabit sürüm ve sağlama değeriyle girer (`/app/modeller/birefnet-lite.onnx`). AB bölgelerinde
  Bedrock'ta görsel modeli olmadığı için dış hizmet kullanılmadı (fotoğraf Frankfurt dışına çıkmaz). Komşu araç
  araca değiyorsa parçası kalabilir: fotoğraf seçerken aracın tek başına durduğu kareyi seçin.
- **Atıf ve metinler (14 Aralık 2026):** eski kaynaklar gidince web alt bilgisindeki "Vehicle data by VehiclesDB" atfı
  kaldırıldı. Veri kaynakları sayfası (web `/veri-kaynaklari`, mobil `app/veri-kaynaklari.tsx`, uç
  `GET /catalog/attributions`) yalnızca komşu il verisinin (OpenStreetMap) atfını gösterir; katalogun kendisi
  Rengarenksite tarafından derlenir. Kategori şemasındaki katalog kaynağı adları (`CATALOG_SOURCES`, anahtarlar
  değişmedi) "Rengarenksite katalog dosyası" olarak yazılır.
