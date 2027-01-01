# Yapılacaklar: bugünden açılışa

23 Kasım 2026. Bu liste, bugünden siteyi ve uygulamayı herkese açmaya kadar yapılacak her işi sırayla toplar. Her
adımda şunlar yazılı: ne yapılacağı, nasıl yapılacağı ve maliyeti. Biten adımın kutusunu işaretle (`[ ]` → `[x]`).

- **Avukat işleri:** listede kendi sıralarında duruyor ve sahibin isteğiyle **yapılmış sayıldı** (`[x]`). Yapılmadıysa
  o adımda yapılır.
- **Tutarlar:** ayrıntı ve kaynaklar `docs/UCRETLER-VE-GIDERLER.md`'de.
- **Ayrıntılı nasıl:** her işin uzun anlatımı `docs/CANLIYA-GECIS.md`'de.
- **Garajım'ı deneme:** `docs/GARAJ-TEST-REHBERI.md` (test sunucusunda `garaj` anahtarı açık).
- **Gizli değerler** (anahtar, şifre, jeton): sohbete yazma. `Desktop\gizli\` klasörüne bir dosya olarak koy,
  Claude'a yalnızca dosyanın adını söyle.

---

## A. Şimdi, şirket beklemeden

### 1. adım: Galeriyi baştan sona test et

- [ ] **Ne:** galeri başvurusundan araç eklemeye, eşleşmeden mesaja, paket ödemesine kadar her şeyi kendin dene.
- **Nasıl:** `docs/GALERI-TEST-REHBERI.md`'yi sırayla izle.
  - Gereken üç hesap (galeri sahibi, çalışan, alıcı) ve deneme numaraları rehberde yazılı.
  - Test sunucusunda sahte kurum doğrulaması, sahte EİDS ve sahte ödeme açık; para hareketi yok.
  - Başka bir ağdan gireceksen o ağın IP adresini Claude'a söyle.
- **Maliyet:** yok.

### 2. adım: Mobil uygulamayı telefonda dene

- [ ] **Ne:** son değişiklikler (tasarım değerleri, teknik tablo, galeri paneli) gerçek telefonda görülmedi.
- **Nasıl:** `docs/DURUM-VE-TEST.md` › 8'deki adımları izle. Gördüğün sorunları ekran görüntüsüyle Claude'a ver.
- **Maliyet:** yok.

### 3. adım: Expo ve Firebase hesaplarını aç

- [x] **Ne:**
  - Expo: mobil derleme için.
  - Firebase: push bildirimi için.
  - İkisi de şirket istemez.
- **Yapıldı (24 Kasım 2026):**
  - Expo projesi bağlandı, `eas.json` yazıldı.
  - Firebase'e Android ve iOS uygulamaları eklendi; ayar dosyaları Expo'ya yüklendi.
  - Sunucu için yalnızca bildirim yetkili hizmet hesabı açıldı.
- [x] Sunucunun bildirim anahtarı oluşturuldu: kural yalnızca Firebase projesinde kapatıldı, anahtar
  `Desktop\gizli\`'de.
- [x] Anahtar test sunucusuna girdi, bildirim açık (24 Kasım 2026).
- [ ] Android test APK'sını telefona kur ve bildirimi dene (Expo › Builds'teki bağlantıdan ya da Claude'un verdiği
  adresten).
- iPhone bildirimi Apple Developer hesabıyla (20. adım) gelir: APNs anahtarı ve sunucu kodu hazır, ilk iPhone
  derlemesi bekliyor.
- **Maliyet:** ikisi de ücretsiz başlar. Expo'nun ücretsiz planında aylık derleme sayısı sınırlı.

### 4. adım: Avukat görüşmesi

- [x] **Ne:** 46 soruluk liste ve bilgi notu (masaüstünde `Rengarenk-avukat-gorusme-notu.pdf`). Konular:
  - yasal metinler;
  - AWS ve Meta için yurt dışına aktarım;
  - yönetmelik m.22 (ilan platformu, kimlik doğrulaması, telefon kanalı);
  - BTK yer sağlayıcı belgesi;
  - 5651 kayıtları.
- **Nasıl:** dönen notları ve düzeltilmiş metinleri Claude'a ver. Claude, kararları ilgili belgelere ve koda işler.
- **Maliyet:** avukatın teklifi (serbest ücret).
- **Yapıldı sayıldı.**

---

## B. Şirket (şahıs işletmen)

### 5. adım: Şahıs işletmesi, esnaf sicili ve oda kaydı

**Durum (2 Aralık 2026, sahibin bildirdiği):** sahibin kendi adına açtığı tek şahıs işletmesi var; kuaför işletmesi
üzerinde değil (23 Kasım notu geçersiz). e-Tebligat açık, esnaf odası kaydı henüz yapılmadı. Sahibin emekli ya da başka bir işte SGK'lı
olup olmadığı bilinmiyor; Bağ-Kur buna bağlı.

- [x] **Ne:** vergi dairesine işe başlama bildirimi (şahıs işletmesi açılışı).
- [x] Vergi levhasındaki ana faaliyet kodu 63.92.00 (3 Aralık 2026'da levhadan kontrol edildi). İşe başlama 1 Aralık
  2026, yani **esnaf sicili için 30 günlük süre 31 Aralık 2026'da doluyor**.
- **Kod (23 Kasım 2026, sahip ve mali müşavir kararı): 63.92.00 Diğer bilgi hizmeti faaliyetleri.**
  - 63.91.02 "Web arama portalı" internet arama motorları içindir; bize uymaz.
  - "Aracılık" geçen kodlar (47.92.00, 47.91.15) seçilmedi, çünkü platform araç satışına aracılık etmiyor.
- **Nasıl:**
  1. [x] **Bağ-Kur durumunu mali müşavirle netleştir.** Gerekmiyor (5 Aralık 2026, sahibin bildirdiği: başka bir
     işyerinde SGK'lı çalışıyor).
  2. [x] **Elektronikçiler (bilgisayarcılar) esnaf odasına kaydol** (5 Aralık 2026, sahibin bildirdiği: esnaf sicili ve oda kaydı tamam) (mali müşavirin söylediği). Kayıt ücretini ve
     yıllık aidatı odaya sor. Site künyesinde "bağlı olduğun meslek odası" olarak bu oda yazılır.
     - **Süre:** esnaf siciline tescil, işe başlamadan sonra **30 gün içinde** (5362 md. 68). Önce sicil, sonra oda
       kaydı yapılır. Kaydı olmayanın faaliyeti kayıt yapılana kadar durdurulabilir.
  3. [x] Vergi levhanı, oda adını ve sicil numaranı Claude'a ver (5 Aralık 2026): Yomra Esnaf ve Sanatkârlar Odası
     (oda sicil no 4111, meslek F.01), esnaf sicil no 118630 (Trabzon Esnaf ve Sanatkârlar Odaları Birliği). Künyeye yazıldı. Bunlar site künyesine, ön bilgilendirme formuna ve
     sözleşmelere yazılır.
- [ ] **Yurt dışından alınan hizmetlerin KDV'si (2 No.lu KDV beyannamesi; KDV Kanunu md. 9, sorumlu sıfatıyla).**
  - Mali müşavirin söylediği iş. Yurt dışı firmalardan aldığın hizmetin KDV'sini (%20) her ay sen beyan eder ve
    ödersin: AWS, Apple Developer, Google Play, Google Workspace, Meta (WhatsApp), Expo, RevenueCat.
  - Ödediğin bu KDV, aynı ay 1 No.lu KDV beyannamesinde indirilir. Satış başlayınca satışların KDV'sinden düşülür.
    Satış yokken "devreden KDV" olarak birikir ve sonra düşülür, yani gerçek gider olmaz, yalnızca önce cebinden çıkar.
  - Her ay yurt dışı faturalarını (AWS faturası Billing › Invoices'tan indirilir) mali müşavire gönder.
  - Faturada zaten Türk KDV'si yazıyorsa aynı tutar için ayrıca beyan edilmez. Bunu faturayı mali müşavire
    göstererek netleştir. Firmaya vergi numaranı girmek KDV'nin faturaya eklenmesini durdurabilir.
  - AWS faturası Activate kredisiyle 0 USD olduğunda ne beyan edileceğini mali müşavire sor.
  - 2 No.lu beyannamenin de damga vergisi olabilir (1 No.lu için 791 TL). Mali müşavire sor.
- **Bilanço defterine geçmen gerekmiyor.**
  - MERSİS numarası bilançoya geçmekle değil, ticaret siciline kayıtla verilir. Ticaret siciline kayıtlı kişi de
    işletme defteri tutabilir.
  - Senin işlerinin hiçbiri MERSİS istemiyor:
    - PayTR: vergi levhası, kimlik, imza beyannamesi ve banka belgesi.
    - İYS: "MERSİS numarası yoksa" diye ayrı bir başvuru yolu var.
    - ETBİS: esnaftan TC kimlik ve vergi numarası.
    - e-Arşiv: vergi numarası.
    - Apple: bireysel hesap.
    - Google Play: kişisel hesap.
  - Sitede yazılacaklar (e-ticaret yönetmeliği md. 5/1; mesafeli sözleşmeler yönetmeliği md. 5/1-b): ad soyad, vergi
    numarası, adres, **KEP adresi**, e-posta, telefon, bağlı olduğun meslek odası. MERSİS yerine vergi numarası
    yeterli.
- **Ne zaman değişir:**
  - **Esnaflık sınırı:** hizmet hasılatı yılda 1.200.000 TL (2026). Bu aşılınca ticaret siciline geçmek isteğe
    bağlı; 7.200.000 TL'yi (altı katı) aşınca kaydın ticaret siciline aktarılır.
  - **Bilanço defteri:** bir yılda yaklaşık 1.440.000 TL'yi ya da iki yıl üst üste 1.200.000 TL'yi aşarsan ertesi
    yıldan zorunlu.
- **Maliyet:**

  | Kalem | Tutar |
  | --- | --- |
  | İşe başlama bildirimi | Vergi dairesinde harç görülmedi |
  | Elektronikçiler esnaf odası | Kayıt ücreti ve yıllık aidat odaya göre (odaya sor) |
  | KDV2 (yurt dışı hizmetler) | Yurt dışı faturaların %20'si. Sonradan indirilir, gerçek gider değil |
  | Bağ-Kur | Emekli değilsen ve başka işte SGK'lı (4/a) çalışmıyorsan ayda 11.808,23 TL; borcun yoksa 10.156,73 TL (2026). Başka işte SGK'lıysan ya da emekliysen mali müşavir teyit edince 0 |
  | Mali müşavir | İşletme hesabında ayda 3.593 TL'den başlar; ilk kez defter tutana ilk iki yıl %50 indirim |
  | Beyanname damga vergisi | KDV ve muhtasar 791 TL, yıllık gelir vergisi 1.189,50 TL (beyanname başına) |

- **Mali müşavire sorulacaklar:**
  - Bağ-Kur ödeyecek miyim (emeklilik ya da başka işte SGK durumuma göre)?
  - Genç girişimci kazanç istisnası bana uyuyor mu (18–29 yaş, ilk kez mükellef)? İşe başlarken istenmesi gereken bir
    bildirim varsa yapıldı mı?
  - Platform "ticari işletme" sayılıp ticaret siciline kayıt gerektirir mi?
  - KDV: platform hizmetlerinde %20.
  - KDV2: kredisiyle 0 USD çıkan AWS faturası, 2 No.lu beyannamenin damga vergisi.

### 6. adım: e-Tebligat'a katıl

- [x] **Ne:** vergi dairesinin elektronik tebligat adresi. İşe başladıktan sonra **15 gün içinde** zorunlu (VUK 596).
- **Yapıldı (2 Aralık 2026):** Dijital Vergi Dairesi'nde açık görünüyor.
- Telefon ve e-posta bildirimini de aç: tebligat okunmasa da adrese ulaştıktan sonraki 5. günün sonunda yapılmış
  sayılır (VUK md. 107/A).
- **Nasıl:** mali müşavir ya da Dijital Vergi Dairesi üzerinden.
- **Maliyet:** ücretsiz.

### 7. adım: Nitelikli e-imza ve KEP adresi al

- [x] **e-imza alındı** (5 Aralık 2026). **İmza beyannamesi** de alındı (PayTR başvurusunda istenir).
- [x] **KEP adresi** açıldı (5 Aralık 2026, PTT): `kemal.caglar.2@hs01.kep.tr`. Künyeye yazıldı.
- **Ne:** e-imza; e-Arşiv bağlantısı, KEP ve bazı kurum başvuruları için gerekir. KEP adresi zorunlu:
  e-ticaret yönetmeliği sitede yazılmasını istiyor. Yıllık 215 TL, ileti başı 8,70 TL (PTT).
- **Nasıl:** PTT şubesinden ya da PTT'nin e-imza sayfasından başvur. Mali mühür gerekip gerekmediğini e-Arşiv
  entegratörüne sor (gerçek kişi mükellef çoğu zaman e-imzayla idare eder).
- **Maliyet:** e-imza 1 yıl 2.000 TL, 2 yıl 2.750 TL, 3 yıl 3.500 TL (KDV dahil); KEP yıllık 215 TL.

### 8. adım: Marka başvurusu

- [ ] **Ne:** "Rengarenk" markasını TÜRKPATENT'te tescil ettir.
- **Nasıl:**
  - turkpatent.gov.tr'de e-Devlet ile kendin başvurabilir ya da bir marka vekili tutabilirsin.
  - Sınıflar marka vekiliyle ya da avukatla seçilir. Olasılar: 35 (çevrim içi pazar yeri), 42 (yazılım), gerekirse 38
    (iletişim).
  - SMS yedeği açılacaksa başvuru belgesini İleti Merkezi'ne gönder.
- **Maliyet:**
  - 1 sınıf: 9.830 TL + KDV (başvuru 2.820 TL + tescil 7.010 TL).
  - 2. sınıf +2.820 TL, sonraki her sınıf +3.150 TL.
  - Varsa marka vekili ücreti.
  - 10 yılda bir yenilenir (8.730 TL).

---

## C. Yasal metinler ve KVKK

### 9. adım: Yasal metinleri avukatla son hâline getir

- [x] **Ne:** kullanım koşulları, KVKK aydınlatma metni, çerez metni, galeri hizmet sözleşmesi, ön bilgilendirme
  formu, mesafeli sözleşme.
  - Bilinen düzeltme: barındırma yeri "Amazon Web Services, Frankfurt (Almanya)" olacak.
  - Şirket bilgileri 5. adımdan gelecek.
- **Nasıl:** avukatın son hâli Claude'a verilir; Claude metinleri konsola taslak olarak koyar.
- **Maliyet:** avukat teklifine dahil.
- **Yapıldı sayıldı.**

### 10. adım: Yasal metinleri konsoldan yayınla

- [x] **Ne:** 9 metnin hepsi yayında (6 Aralık 2026, sahip onayıyla): kullanım koşulları, KVKK aydınlatma, ticari ileti,
  ön bilgilendirme, mesafeli sözleşme, galeri sözleşmesi s.3; reklam ölçümü, çerez politikası, künye s.2.
  - Bu metinleri yalnızca sen onaylayabilirsin. Değişiklik yeni sürüm açar; esaslı değişiklikte kullanıcılardan
    yeniden onay istenir.
- **Nasıl:** Konsol › Görünüm › Yardım ve yasal metinler › ilgili metin › taslak › onayla.
- **Maliyet:** yok.

### 11. adım: AWS ile KVKK standart sözleşmesi ve Kurul'a bildirim

- [x] **Avukat kısmı:** sözleşme metni ve imza yolu (AWS'nin hazır metni var mı) avukatla netleşti. **Yapıldı sayıldı.**
- [ ] **Senin kısmın:**
  1. AWS ile standart sözleşmeyi imzala.
  2. İmzadan sonraki **5 iş günü içinde** Kişisel Verileri Koruma Kurumu'nun standart sözleşme bildirim modülünden
     bildir.
  3. Aynısını WhatsApp (Meta) için de yap. Firebase ve reklam ölçümü açıldıkça onlar için de yapılır.
- **Neden:** bu olmadan canlıya gerçek kullanıcı verisi girmez (Karar 37).
- **Maliyet:** bildirim ücretsiz. Bildirmemenin cezası 2026'da 90.308 – 1.806.377 TL.

### 12. adım: VERBİS

- [x] **Ne:** 50 çalışan ve 100 milyon TL bilanço altında kayıt gerekmiyor. Avukat aksini söylemediyse bir şey
  yapılmaz.
- **Maliyet:** yok.

---

## D. Kayıtlar ve iletişim hesapları

### 13. adım: ETBİS kaydı

- [x] **Ne:** e-ticaret bilgi sistemi kaydı. Satışa başlamadan önce zorunlu.
- **Yapıldı (5 Aralık 2026):** `https://www.rengarenksite.com` kayıtlı (işletme adı RENGARENKSİTE, "Aracı Hizmet
  Sağlayıcı ve Hizmet Sağlayıcı"). Herkese açık sayfası ETBİS › Site Sorgulama'da.
- [ ] ETBİS sayfasında KEP adresi boş görünüyor; işletme bilgilerinde girilebiliyorsa `kemal.caglar.2@hs01.kep.tr` eklenir.
- **Nasıl:**
  1. `etbis.ticaret.gov.tr` › İşletme Girişi › e-Devlet ile gir, "Hizmet Sağlayıcı" olarak `rengarenksite.com`'u ve
     Rengarenksite uygulamasını kaydet (seçimler 5 Aralık 2026'da sahibe adım adım verildi).
  2. Karekod 2 Eylül 2025'ten beri sitede gösterilmiyor; alt bilgiye bir şey eklenmez.
  3. Bilgi değişirse (ödeme kuruluşu PayTR gelince, uygulama mağazaya çıkınca) 30 gün içinde güncellenir.
  4. "Aracı hizmet sağlayıcı" seçeneği şimdilik seçilmez: platformun aracı hizmet sağlayıcı sayılıp sayılmadığı avukata
     soruların arasında (yasal taslak › 10).
- **Maliyet:** resmî kaynakta ücret yok.

### 14. adım: İYS kaydı

- [ ] **Ne:** ileti yönetim sistemi. Ticari e-posta göndermeden önce zorunlu.
- **Nasıl:**
  1. iys.org.tr'de hizmet sağlayıcı olarak kaydol (marka: Rengarenksite). Entegratöre gerek yok.
     **MERSİS yok (şahıs işletmesi): elle başvuru** (İYS sitesindeki "MERSİS numarası yoksa" yönergesi, 5 Aralık 2026):
     bilgiler ve PDF belgeler (vergi levhası, kimlik, imza beyannamesi, oda kayıt belgesi, kaşeli ve imzalı Temel
     Hizmetler Kullanım Taahhütnamesi) `onkayit@iys.org.tr`'ye; taahhütnamenin ıslak imzalı aslı kargoyla İYS A.Ş.
     Hukuk Departmanı, TOBB İkiz Kuleleri C Blok Kat 21, Dumlupınar Bulv. No:252, 06530 Çankaya / Ankara. İşletme adı
     RENGARENKSİTE marka adıyla aynı olduğu için marka belgesi gerekmez.
     - [ ] E-posta gönderildi  - [ ] Taahhütnamenin aslı kargolandı  - [ ] İYS onayı geldi
  2. Her gün Konsol › Uyum ve KVKK › Rıza ve çerez kayıtları › İYS'ye aktarım'dan CSV'yi indir.
  3. Dosyayı İYS Web'e Bireysel olarak yükle, sonra konsolda "Yüklendi"ye bas.
  4. Ayrıntılar `docs/CANLIYA-GECIS.md` › İYS'de.
- **Maliyet:** Temel Hizmetler (elle yükleme) ücretsiz.

### 15. adım: WhatsApp (Meta) hesabı ve şablonlar

- [x] **Ne:** üyelikte telefon kodu ve kritik bildirimler WhatsApp'tan gider. Bu olmadan yeni kullanıcı üye olamaz.
- **Durum (6 Aralık 2026):** hesap, numara (0850 510 05 17) ve üç şablon hazır; deneme mesajları ulaştı; test sunucusunda açık.
  - [ ] Meta işletme doğrulaması (değerlendirmede). Doğrulanmamış işletmenin günlük gönderim sınırı düşük; kapalı beta
    için yeter, herkese açmadan önce gerekir.
  - [x] Jeton yenilenmeyecek (sahip kararı, 6 Aralık 2026). Meta'da tanınmayan gönderim ya da ücret görülürse
    İşletme ayarları › Sistem kullanıcıları'ndan yenilenir, gizli klasörde `whatsapp.txt`'ye yazılır, Claude sunucuya girer.
- **Nasıl:**
  1. business.facebook.com'da işletme hesabı aç ve şirket belgeleriyle işletme doğrulamasını yap.
  2. WhatsApp Business Platform'a, normal WhatsApp'ta kullanılmayan **ayrı bir telefon numarası** ekle.
  3. Şu üç şablonu Türkçe olarak oluştur ve onaya gönder. Metinler `docs/CANLIYA-GECIS.md` › 2'de:
     - `rengarenk_kod` (Kimlik doğrulama türü);
     - `rengarenk_talep_doluyor` (Yardımcı türü);
     - `rengarenk_odeme_alinamadi` (Yardımcı türü).
  4. Sistem kullanıcısıyla süresiz bir jeton üret. Jetonu ve telefon numarası kimliğini `Desktop\gizli\`'ye koy.
  5. Claude sunucuya girer ve kendi numarana deneme kodu gönderir.
- **Maliyet:**
  - Meta hesabı ücretsiz.
  - Mesaj başına 0,0009 USD; 10.000 kod yaklaşık 9 USD.
  - Ayrı numara için bir hat (operatörün ücreti).

### 16. adım: TSB yazılı izni

- [x] **Gerek yok (6 Aralık 2026, sahibin TSB ile görüşmesi):** TSB, listenin herkese açık veri olduğunu ve yazılı izin
  gerekmediğini söyledi. Yanıt yazılıysa (e-posta) bir kopyasını gizli klasörde sakla.
  - Önlemler yine sürer (Karar 33): kasko bedeli hiçbir yerde saklanmaz ve gösterilmez, yalnızca yayınlanan aylık
    dosyalar kullanılır, TSB kayıtları ayrılabilir tutulur, kaynak Veri kaynakları sayfasında yazılı.
- **Maliyet:** yok.

### 17. adım: EİDS ve kurum doğrulamaları için Ticaret Bakanlığı'na başvur

- [x] **EİDS bitti (31 Aralık 2026):** Firma Kodu ve servis bilgileri geldi, test sunucusunda gerçek Bakanlık bağlantısı
  açık, sahibin aracıyla doğrulandı. Yetki belgesi, GİB ve MERSİS erişimi yok: galeri başvuruları elle incelenir.
- **Ne:**
  - EİDS erişimi olmadan galerinin portföy aracı ve bireyselin garaj aracı canlıda yayına giremez (yönetmelik
    m.22/1-b ve ç; aykırılık başına 228.000 TL'ye kadar ceza).
  - Yetki belgesi, GİB ve MERSİS erişimi gelirse galeri başvuruları otomatik kontrol edilir. Gelmezse elle incelenir.
- **Ayrıntı:** `docs/EIDS-REHBERI.md` (9 Aralık 2026'da Bakanlığın resmî yazısı ve entegrasyon belgelerinden baştan
  araştırıldı; e-posta taslağı orada).
- **Kısaca nasıl çalışır:** kullanıcı bir kez EİDS üzerinden e-Devlet'e girer, bize adı, soyadı ve değişmeyen bir
  kullanıcı kodu gelir (T.C. kimlik no gelmez, istenmez). Sonra her araçta plakayla sorgu yapılır ve yanıt **anında**
  gelir. Bireyselde araç kendisinin, eşinin ya da 1.–2. derece yakınının ise olumludur. Galeride araç sahibi önce
  e-Devlet'te galeriyi en az 3 aylığına yetkilendirir. Bugünkü kod "istek aç, sonucu bekle" varsayımıyla yazıldı;
  erişim gelince değişecek (rehber › 4).
- **Nasıl:**
  1. [x] Kararları ver (rehber › 5): garajda eşin ya da yakının aracı **kabul edildi** (9 Aralık 2026); dönüş adresleri
     `https://rengarenksite.com/eids/donus` ve kapalı test için `https://beta.rengarenksite.com/eids/donus`.
  2. [x] **eids@ticaret.gov.tr**'ye e-posta gönder (9 Aralık 2026'da gönderildi). Sunucu IP'si
     63.184.9.173 sabittir (Lightsail statik IP).
  3. [ ] Yanıt 23 Aralık 2026'ya (10 iş günü) kadar gelmezse İç Ticaret Genel Müdürlüğü'nü ara: 0312 449 48 87.
  4. [ ] Firma Kodu ve servis şifresi gelince `gizli\eids.txt`'ye koy, belgeleri Claude'a ver; Claude yazar (yaklaşık 3
     gün), test sunucusunda kendi aracınla denenir, canlıda senin onayınla açılır.
  5. Avukata: talep açan alıcı kapsamda mı, EİDS'ten gelen ad, soyad ve kullanıcı kodu için aydınlatma metni.
- **Maliyet:** entegrasyon ücretine dair resmî kaynak yok; e-postada soruluyor.

---

## E. Satış

### 18. adım: iyzico (PayTR'nin yerine)

- **Karar (8 Aralık 2026):** PayTR başvuruyu kabul etmedi; web ödemesi ve galeri aboneliği iyzico ile alınır.
- [ ] **iyzico web sitesi ölçütleri.** Hakkımızda, SSL, Teslimat ve İade Şartları, Gizlilik, Mesafeli Satış Sözleşmesi,
  Visa ve Mastercard logoları, "iyzico ile Öde" logosu. Hazırlandı (8 Aralık 2026): tanıtım sitesinde ayrı sayfalar ve alt
  bilgide logo bandı (`deploy/tanitim`), uygulamanın sitesinde `/hakkimizda`, `/teslimat-ve-iade`, `/gizlilik` ve alt
  bilgide logo bandı. Yapılacaklar:
  1. [ ] Konsol › Yasal metinler: yeni taslakları yayınla (Kullanım koşulları, KVKK, Ön bilgilendirme'de PayTR → iyzico;
     yeni "Teslimat ve iade şartları"). Sahip onayıyla.
  2. [x] ~~Tanıtım sitesinin yeni paketini Güzel Hosting'e yükle.~~ Gerek kalmadı: tanıtım sitesi 25 Aralık 2026'da
     kapandı, site kök alan adında (`/hakkimizda`, `/teslimat-ve-iade`, `/fiyatlar`).
  3. [ ] iyzico başvurusunda site adresi olarak rengarenksite.com'u ver.
  4. [ ] iyzico'nun incelemesi (12 Aralık 2026): abonelik paketleri, fiyat ve içerikleri sitede satın alınabilir şekilde
     görünmeli. Tanıtım sitesine `fiyatlar.html` eklendi (paketler, ek hizmetler, "Nasıl satın alınır?"; menüde ve alt
     bilgide "Fiyatlar"). Yeni paketi Güzel Hosting'e yükle, sonra iyzico'ya https://www.rengarenksite.com/fiyatlar.html
     adresiyle yanıt ver.
- [x] **iyzico bağdaştırıcısı (8 Aralık 2026, sahip onayıyla; iade yürütücüsü dahil).** Ödeme formu çerçevede açılır,
  sonuç imzalı sorguyla alınır, dönüş gelmezse işçi sorar; galeri aboneliğinde kart saklama ve saklı karttan yenileme;
  iade iyzico'nun iade ucuna ödeme no'suyla. Canlı iyzico'da ödeme formu açma ve sonuç sorgusu denendi (15 Aralık 2026,
  ödeme yapılmadan); gerçek ödeme ve iade sandbox denemesini bekliyor. İade kilidi değişmedi.
- [ ] **iyzico'dan istenecekler ve deneme** (`docs/CANLIYA-GECIS.md` › 3):
  1. [x] Üye işyeri başvurusu (site rengarenksite.com). Sözleşme onaylandı (15 Aralık 2026).
  2. [ ] entegrasyon@iyzico.com'dan: ödeme formunda kart saklama ve kart anahtarlarının dönüşü, saklı karttan 3D'siz çekim
     (abonelik yenilemesi). Açılmazsa yenilemede galeri sahibi elle öder.
  3. [ ] Sandbox anahtarlarını gizli klasöre koy; Claude test sunucusunda dener (kart 5528 7900 0000 0008, 3D kodu 123456).
     Sandbox hesabı canlı hesaptan ayrıdır: https://sandbox-merchant.iyzipay.com adresinden açılır, anahtarlar Ayarlar ›
     Firma ayarları'nda. Sahip kararı (15 Aralık 2026): beta herkese açık olduğu için önce sandbox, sonra canlı.
  4. [ ] Canlı anahtarlar ve iade yürütücüsünün açılması (`REFUND_PROVIDER=iyzico`) senin onayınla. Canlı anahtarlar
     geldi (15 Aralık 2026, gizli klasörde `iyzicoApiAnahtarı.txt`); para çekmeyen denetimle doğrulandı (kart sorgusu,
     ödeme formu açma). İade yürütücüsünün iyzico'ya bağlanması onaylandı (15 Aralık 2026): ödemeyle aynı ortamda
     (önce sandbox) açılır.

### 18. adım (eski): PayTR

- [x] **Ne:** web ödemesi ve galeri aboneliği. PayTR başvuruyu kabul etmedi (8 Aralık 2026); aşağıdakiler yapılmayacak.
- **Nasıl:**
  1. Şirketle üye işyeri başvurusu yap. PayTR sitede yasal metinlerin yayında olmasını ister (10. adım).
  2. Bildirim adresi olarak `https://api.rengarenksite.com/odeme/bildirim` gir; kart saklamayı açtır.
  3. Mağaza numarası, anahtar ve tuzu `Desktop\gizli\`'ye koy. Claude önce test kipinde dener, sonra gerçeğe geçer.
  4. İade yürütücüsünün açılması ayrıca senin onayınla yapılır.
- **Maliyet:** komisyon teklifle belirlenir (tek çekim %2,19'dan başlıyor). Kurulum ve yıllık ücreti başvururken sor.

### 19. adım: e-Arşiv entegratörü

- [ ] **Ne:** fatura kesilmeden satış açılmaz. İşletme hesabında 1 Ocak 2027'den itibaren her fatura e-Arşiv olmalı.
- **Durum (2 Aralık 2026):** Nilvera'nın test ortamıyla bağdaştırıcı yazıldı ve denendi (`apps/api/src/payments/nilvera.ts`).
  Bireysel alıcıya ve mükellef olmayan firmaya e-Arşiv, e-Fatura mükellefine e-Fatura kesiliyor; PDF iniyor; aynı sipariş
  ikinci kez kesilmiyor.
- **Nasıl:**
  1. [x] Nilvera'nın cevapları (2 Aralık 2026): 300 kontörlük paket yeterli; kurulum, yıllık kullanım ve API ücreti yok;
     bireysel e-imza yeterli; e-Fatura ve e-Arşiv başvurusunu Nilvera yapıyor; e-Arşiv raporunu GİB'e Nilvera gönderiyor,
     hata olursa sahibe e-posta atıyor. Paketin fiyatı ve kontör süresi buraya yazılacak.
  2. [x] Fatura bilgileri (2 Aralık 2026): bireyselde 11111111111 yazılabilir, açık adres zorunlu. Açık adres ödeme
     ekranına eklendi; galeride kayıtlı adresten gelir.
  3. [x] **İade belgesi (sahip onayı 2 Aralık 2026).** Para iadesi ve iade kilidi değişmedi; yalnızca sonraki belge:
     - Bireysel, kullanılmamış, tam iade ve faturadan sonra 7 gün içinde: e-Arşiv kendiliğinden iptal edilir.
     - Bireysel, süresi geçmiş, kullanılmış ya da kısmi iade: %0 stopajlı gider pusulası. Nilvera'nın e-Gider Pusulası
       test ortamında denendi: alıcının geçerli T.C. kimlik no'sunu, telefonunu ve onay kodunu (SMS ya da iade kodu)
       zorunlu tutuyor. T.C. kimlik no toplamadığımız için belgeyi sen Nilvera portalından düzenlersin, no ve dosyayı
       Konsol › Ödemeler › İadeler'e yüklersin (uyarı gelir).
     - Kurumsal alıcı: iade faturası alıcıdan istenir, gelince aynı yere yüklenir.
     - [ ] e-Gider Pusulası'nı sisteme kestirmek istersen önce karar ver: iadede müşteriden T.C. kimlik no istemek
       (KVKK metnine eklenir, avukata sorulur).
  4. [x] Sözleşme imzalandı, canlı hesap açık (6 Aralık 2026). API anahtarı `rengarenk-nilvera-api`, gizli klasörde
     `nilvera-api-key.txt`. Canlı hesapta salt okuma denemesi geçti: firma KEMAL ÇAĞLAR (Yomra V.D.), e-Fatura posta
     kutuları tanımlı, seriler e-Fatura `RGR`, e-Arşiv `ARR` (ikisi de etkin ve varsayılan).
  5. [x] Nilvera firma bilgisindeki telefon 0850 510 05 17 yapıldı (6 Aralık 2026; faturada bu numara görünür).
  6. [ ] Sunucuya canlı ayar gerçek PayTR ile birlikte girer (`env.ts` başka türlü izin vermez): `EARSIV_PROVIDER=nilvera`,
     `NILVERA_ORTAM=canli`, `NILVERA_EARSIV_SERI=ARR`, `NILVERA_EFATURA_SERI=RGR`, anahtar gizli dosyadan.
- **Maliyet:** Nilvera'nın 300 kontörlük paketi (fiyatı yazılacak). Piyasada 1.000 faturalık kontör yaklaşık 2.750 – 5.250 TL + KDV.

### 20. adım: Apple Developer Program

- [x] **Ne:** iPhone uygulaması için.
- **Durum (3 Aralık 2026):**
  1. [x] developer.apple.com kaydı (bireysel; mağazada senin adın görünür).
  2. [x] App Store Small Business Program başvurusu yapıldı (komisyon %15); onay e-postası bekleniyor.
  3. [x] Push anahtarı (APNs) alındı, Firebase'e yüklendi; sunucu kodu hazır.
  4. [x] App Store Connect'te uygulama kaydı (3 Aralık 2026, sahibin bildirdiği) (Bundle ID `com.rengarenksite.app`). Ad: Rengarenksite (sahip kararı, 3 Aralık
     2026; marka adı da Rengarenksite).
  5. [x] App Store için ikinci anahtar: Sign in with Apple (3 Aralık 2026; Apple'a karşı denendi, test sunucusunda açık).
  6. [x] İlk iPhone derlemesi ve TestFlight (15 Aralık 2026). Gerçek iPhone'da deneme bekliyor.
- **Maliyet:** yılda 99 USD (Türkiye'de yaklaşık 1.029 TL). Satışlardan %15 komisyon.

### 21. adım: Google Play Console

- [ ] **Ne:** Android uygulaması için.
- **Nasıl:**
  - Hesap aç.
  - Kişisel hesapta yayından önce belirli sayıda test kullanıcısıyla kapalı test şartı var.
  - Kurumsal hesap D-U-N-S numarası ister (ücretsiz, 30 güne kadar sürebilir).
- **Maliyet:** bir kez 25 USD. Satışlardan %15 komisyon (yıllık ilk 1 milyon USD'de).

### 22. adım: RevenueCat

- [ ] **Ne:** mobilde mağaza içi satın alma (Karar 38).
- **Nasıl:**
  1. Hesap aç. Apple ve Google'da ürünleri `rr_<ürün>` adıyla tanımla.
  2. Webhook adresi `https://api.rengarenksite.com/odeme/magaza`.
  3. Claude uygulama tarafını yazar.
- **Maliyet:** belli bir aylık gelire kadar ücretsiz.

---

## F. Sunucu ve mobil hazırlık (Claude yapar, sen onay verirsin)

### 23. adım: Yedek, sırların şifrelenmesi, izleme

- [x] **Yedek ve SOPS kuruldu, izlemenin çoğu açık (1 Ocak 2027).** Kalanlar `docs/CANLIYA-GECIS.md` › 5'te: Lightsail
  alarm e-postasını doğrula, AWS bütçesini 60 USD yap, iki gizli dosyanın bilgisayar dışı kopyası; isteğe bağlı Route 53
  yetkisi ve GlitchTip için DNS kaydı.
- **Ne:**
  - Lightsail günlük anlık görüntüsü ve veritabanı yedeği (Karar 56).
  - `.env.prod` ve `.env.iade`'nin SOPS ile şifrelenmesi.
  - Hata bildirimi ve sunucu uyarıları.
  - AWS bütçe uyarısının gerçek tutara çekilmesi.
- **Nasıl:** Claude'a "yedeği kur", "SOPS'u kur", "izlemeyi kur" de. SOPS anahtarını nasıl saklayacağını Claude adım
  adım gösterir.
- **Maliyet:**
  - Anlık görüntü için disk boyutuna göre küçük bir aylık ücret.
  - Sunucu zaten ayda 44 USD (şimdilik krediden).

### 24. adım: Mağaza sayfaları, TestFlight ve iç test

- [ ] **Ne:** uygulama açıklaması, ekran görüntüleri, gizlilik bilgileri ve deneme dağıtımı.
- **Nasıl:**
  1. Claude metinleri ve ekran görüntülerini hazırlar; sen gözden geçirirsin.
  2. Claude derler ve TestFlight ile Google Play iç teste yükler.
  3. Apple incelemesi genelde 1–3 gün sürer.
- **Maliyet:** yok (hesap ücretleri 20. ve 21. adımlarda).

---

## G. Açılış

### 25. adım: Canlıya al

- [ ] **Ne:** test verisinin silinmesi, sunucu ayarları, DNS, güvenlik duvarı, kurulum ve duman testi.
- **Nasıl:** Claude'a "canlıya al" de. Claude `docs/CANLIYA-GECIS.md` › 7'yi adım adım, her adımda sorarak yürütür.
  - Sahte sağlayıcılar kapatılır ve `KAPALI_TEST` kaldırılır.
  - DNS'te yalnızca `rengarenksite.com` ve `www` A kayıtları değişir. MX ve doğrulama kayıtlarına dokunulmaz.
  - Güzel Hosting'deki tanıtım sayfası kapanır.
- **Önce şunlar bitmiş olmalı:** 10, 11, 13 ve 15. adımlar (yasal metinler, KVKK bildirimi, ETBİS, WhatsApp).
  - Ödeme yoksa site satın alma kapalı açılabilir.
  - EİDS yoksa galeriler taleplere yazabilir ama portföy araçları görünmez.
- **Maliyet:** yok. Tanıtım barındırması (Güzel Hosting) artık gerekmeyebilir.

### 26. adım: Kapalı beta

- [ ] **Ne:** 10 galeri ve 100 alıcı davet edilir, geri bildirim toplanır, sonra herkese duyurulur.
- **Nasıl:** davet listesini sen hazırlarsın. Konsol › Büyüme'den kampanya ve bildirim, Teslim raporu'ndan kod ve
  e-posta takibi yapılır.
- **Maliyet:** WhatsApp ve e-posta kullanım kadar, birkaç dolar.

---

## H. Açılıştan sonra

### 27. adım: Bekleyen bağlantılar

- [ ] **Yapay zekâ (Bedrock):** test sunucusunda açık (Amazon Nova 2 Lite, 7 Aralık 2026); gerçek kullanıcı verisiyle
  KVKK sözleşmesinden sonra açık kalır. AWS Claude Haiku 5.5 kotasını açınca ona geçilir. Kullanım kadar ücretli; bütçe
  konsolda sınırlı.
- [ ] **Reklam ölçümü (Meta, Google Ads):** hesaplar ve KVKK bildirimi gelince açılır.
- [ ] **EEA teknik değerleri:** EEA'dan erişim gelince.
- [ ] **SMS yedeği (isteğe bağlı):** gerek görülürse İleti Merkezi'nden paket alınır; fiyat teklifle belirlenir.
- [ ] **Eşleştirme ayarı:** ilk gerçek taleplerle ağırlıklar gözden geçirilir.

### Her yıl

- [ ] Apple Developer yenilemesi (99 USD).
- [ ] Alan adı yenilemesi.
- [ ] Oda aidatı.
- [ ] Yasal ücret ve harçların Ocak'taki yeniden değerlemesine bak; Claude bu listeyi ve ücretler belgesini günceller.
