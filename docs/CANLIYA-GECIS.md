# Canlıya geçiş listesi

Son güncelleme: 1 Ocak 2027 (kod, sunucu ayarları ve yayındaki yasal metinlerle karşılaştırılarak doğrulandı). Siteyi ve uygulamayı herkese açmadan önce yapılacak her işi ve nasıl yapılacağını
toplar. Biten maddenin kutusunu işaretle (`[ ]` → `[x]`); Claude da iş bitince işaretler.

**Kim yapar:**
- **Sen:** hesap açmak, sözleşme imzalamak, kurumlara başvurmak. Bunları Claude yapamaz.
- **Claude:** kod, sunucu ayarı ve kurulum. Her sunucu değişikliği, `git push` ve sürüm için önce senin onayını alır.
- **Avukat / mali müşavir:** hukuki görüş.

**Gizli değerler (anahtar, şifre, jeton):** sohbete yazma. Bir metin dosyasına kaydet, `Desktop\gizli\` klasörüne
koy ve Claude'a yalnızca dosyanın adını söyle. Claude değerleri ekrana basmadan sunucuya aktarır.

---

## Şu an ne durumda (1 Ocak 2027)

| Konu | Durum |
| --- | --- |
| Sunucu | AWS Frankfurt'ta `rengarenk-1`. Site kök alan adında (`rengarenksite.com`; `www` ve `beta` oraya yönlenir), 443 herkese açık (beta, 15 Aralık 2026), SSH yalnızca sahibin iki adresine. Yeni üyelik (`bakim.uyelik`) ve satın alma (`bakim.odeme`) bakımla kapalı |
| Yazılım | 64 kararın kodu bitti. Test sunucusunda `test-033e4eb` (31 Aralık 2026); GitHub güncel |
| Konsol girişi | Google Workspace + zorunlu iki adımlı doğrulama |
| E-posta (SES) | Hazır, üretim erişimi var (günde 50.000) |
| Google ve Apple ile giriş | Açık |
| Yasal metinler | 9 metin yayında, ama **üçünün iyzico'lu yeni sürümü onay bekliyor** (kullanım koşulları, KVKK aydınlatma, ön bilgilendirme; yayındakiler "PayTR" diyor) ve **"Teslimat ve iade şartları" hiç yayınlanmadı** |
| Telefon kodu | WhatsApp'tan (`VERIFY_CHANNELS=whatsapp`); Meta işletme doğrulaması bekleniyor |
| EİDS | **Gerçek Bakanlık bağlantısı açık** (31 Aralık 2026, `EIDS_PROVIDER=bakanlik`); sahip kendi aracıyla denedi, plakayla marka/model/yıl geliyor. Garajım açık |
| Galeri kurum doğrulaması | Sahte (`GALLERY_VERIFY_PROVIDER=fake`, `KAPALI_TEST=1`); açılışta `none`, başvurular konsoldan elle onaylanır |
| Ödeme, fatura, mağaza | iyzico sözleşmesi onaylı, canlı anahtarlar gizli klasörde; test sunucusunda ödeme sahte (sandbox bekleniyor). Nilvera canlı hesabı hazır, iyzico ile açılır. Mobilde satın alma (RevenueCat) yazılmadı |
| Push, yapay zekâ | Açık: Firebase (Android), Apple (iPhone), AWS Bedrock (Amazon Nova 2 Lite) |
| Yedek, izleme, sırlar | **Kuruldu** (1 Ocak 2027): gece tam + 5 dakikada bir artımlı yedek İrlanda'da, günlük anlık görüntü, sırların şifreli kopyası depoda, servis, disk, yedek ve 5xx uyarıları. Kalanlar bölüm 5'te |
| AWS kredisi | Activate: 1.000 USD (21 Kasım 2026) |

### Sıradaki en önemli işler

1. **Sen:** AWS ile KVKK standart sözleşmesi ve 5 iş günü içinde Kurum'a bildirim (bölüm 1). Bu olmadan üyelik açılmaz.
2. **Sen:** iyzico'lu yasal metinleri ve "Teslimat ve iade şartları"nı konsoldan onayla (bölüm 1).
3. **Sen:** iyzico sandbox hesabı ve anahtarları (bölüm 3), İYS başvurusu, Meta işletme doğrulaması, Google Play hesabı.
4. **Claude:** yedek ve SOPS kuruldu, izleme büyük ölçüde açık (1 Ocak 2027, bölüm 5); mağaza sayfası metinleri hazır (`docs/MAGAZA-SAYFALARI.md`).

---

## 0. Kararlar (19 Kasım 2026, sahip)

- [x] **Canlı sunucu:** şu anki `rengarenk-1` canlı sunucu olur. Açılıştan hemen önce veritabanındaki test
  kullanıcıları silinir; katalog ve ayarlar yeniden aktarılır. Denemeler bundan sonra bu bilgisayardaki canlı
  provasında yapılır.
- [x] **Ödemesiz açılış:** ödeme ve fatura hesapları gelmeden açılabilir; talepler ve mesajlaşma çalışır, satın
  alma kapalı kalır. Önce kapalı beta (10 galeri, 100 alıcı).
- [x] **Marka ve mağaza adı: Rengarenksite** (sahip kararı, 3 Aralık 2026). Site, uygulama, e-posta, PDF ve WhatsApp
  metinleri değişti; teknik adlar (veritabanı, paketler, `rengarenk://`) aynı kaldı. Yeni adla yayınlanacak kalanlar:
  yasal metinler (taslaklar yeni adla hazır, `docs/kapsam/06-yasal-metin-taslaklari.md`; şirket bilgileri
  dolu sürüm yalnızca gizli klasörde `yasal-metinler-dolu.md`; sunucuya `yasal:yukle` ile taslak girer, yayın sahip
  onayıyla; esnaf sicili, oda ve KEP gelince yeniden doldurulur), tanıtım sitesi (Güzel Hosting'e yeniden yükleme), WhatsApp görünen adı ve profili, Google giriş ekranı adı.
- [x] **Mobil uygulama paket adı:** `com.rengarenksite.app` (alan adının tersi; iOS ve Android'de aynı).
  Mağazaya yüklendikten sonra değişmez.
- [x] **Sürüm kurma:** imajlar sunucuda derlenir (`~/derle.sh`); sunucu anahtarı GitHub'a girmez. `deploy.yml`
  kullanılmaz.
- [x] **Şirket:** şahıs şirketi kurulacak. Kurulana kadar SMS yok, telefon kodu yalnızca WhatsApp'tan gider
  (`VERIFY_CHANNELS=whatsapp`, `SMS_PROVIDER=none`).
- [x] **SMS'in yerine WhatsApp** (22 Kasım 2026): kritik bildirimler (talebin son günü, paket ödemesi alınamadı) de
  WhatsApp'tan gider; kampanya SMS ya da WhatsApp'tan gitmez, yalnızca e-posta ve bildirimle. SMS altyapısı kapalı
  yedek olarak durur (yalnızca doğrulama kodunun yedeği).
- [x] **Barındırma yeri: Frankfurt** (avukat görüşü, 21 Kasım 2026). Sistem AWS `eu-central-1`'de (Lightsail,
  Bedrock, SES) kalır; İstanbul Local Zone'a (EC2) taşınılmaz. Yurt dışına aktarım bu yüzden sürer: AWS ile KVKK
  standart sözleşmesi ve Kurum'a bildirim (aşağıda) canlıdan önce zorunlu.

---

## 1. Şirket ve hukuk (çoğu hesap bunları ister)

- [x] **Şirket kuruluşu ve vergi levhası.** Şahıs işletmesi (işe başlama 1 Aralık 2026), esnaf sicil 118630, Yomra
  Esnaf ve Sanatkârlar Odası, KEP `kemal.caglar.2@hs01.kep.tr`; künyede yazılı. Aşağıdaki eski notlar tarihçedir.
  - Neden: SMS başlığı, PayTR, e-Arşiv, Apple kurumsal hesabı, ETBİS, İYS ve Meta işletme doğrulaması şirket ister.
  - Nasıl: mali müşavirle. Şirket unvanı, adresi, vergi numarası ve MERSİS numarası, ön bilgilendirme formu ile
    sözleşmelere yazılacak; bunları Claude'a ilet.
- [ ] **Marka tescili başvurusu (Türk Patent).** İleti Merkezi, `RENGARENK` başlığı için marka tescili istedi.
  - Nasıl: turkpatent.gov.tr üzerinden e-Devlet ile ya da bir marka vekili aracılığıyla başvur. Başvuru belgesini
    İleti Merkezi'ne gönder.
- [x] **Avukat görüşmesi** (sahibin isteğiyle yapılmış sayıldı; `YAPILACAKLAR.md` 4. adım). Bilgi notu ve 46 soruluk liste PDF olarak hazır: masaüstünde
  `Rengarenk-avukat-gorusme-notu.pdf` (19 Kasım 2026). Kaynaklar:
  - `docs/kapsam/01-urun-kapsami.md` › Karar 37 ve 39'daki "Avukata sorulacaklar".
  - Yasal metin taslakları: `docs/kapsam/06-yasal-metin-taslaklari.md`.
  - Ayrıca: AWS ile KVKK standart sözleşmesi; 5651 trafik kayıtları ile fatura kayıtlarının yurt dışında tutulması;
    VUK 538 ilan bildirimi; telefon gösteriminin dayanağı; hakların cayma istisnası; çerezsiz ziyaretçi sayımının
    aydınlatma metnine yazılması.
  - Nasıl: taslak dosyasını avukata gönder, dönen notları Claude'a ver. Claude metinleri düzeltir, sen konsoldan onaylarsın.
- [ ] **KVKK standart sözleşmesi (AWS) ve Kurum'a bildirim.** Bu olmadan canlıya gerçek kullanıcı verisi girmez (Karar 37).
  - Nasıl: AWS ile KVKK'nın standart sözleşmesi imzalanır. AWS'nin hazır bir metni olup olmadığını ve imza yolunu
    avukatla birlikte AWS'ye sor. İmzadan sonra **5 iş günü içinde** Kişisel Verileri Koruma Kurumu'na bildirilir;
    bildirimin biçimini avukat söyler.
  - Aynı işlem, açıldıkça öteki yurt dışı aktarımlar için de yapılır: WhatsApp (Meta; telefon numarası ve kritik
    bildirim metni gider), Firebase/Apple push, Meta ve Google reklam ölçümü, hata raporlama.
- [ ] **Yasal metinleri güncelle ve yayınla.** 9 metnin hepsi yayında (6 Aralık 2026, sahip onayıyla). **Açık (1 Ocak
  2027):** kullanım koşulları, KVKK aydınlatma ve ön bilgilendirmenin iyzico'lu 4. sürümleri taslakta; "Teslimat ve iade
  şartları" (`teslimat_iade`) hiç yayınlanmadı. iyzico ile gerçek satıştan önce onayla. **KVKK aydınlatmada EİDS:**
  yayındaki ve taslaktaki bütün sürümler garajın "T.C. kimlik numarası" aldığını yazıyor; 25 Aralık 2026'dan beri
  T.C. no alınmıyor, EİDS'ten ad, soyad ve kullanıcı kodu geliyor (bir yıl geçerli, bittikten 5 yıl sonra imha).
  Taslak dosyası düzeltildi (1 Ocak 2027); konsoldaki 4. sürüme bu iki satır da işlenip onaylanmalı, avukata da
  sorulmalı (esaslı değişiklik). Taslağın kendi notuna göre bu metin yayına girmeden canlıda `garaj` açılmaz.
  - Nasıl (sonraki değişiklikler): Konsol › Görünüm › Yardım ve yasal metinler › ilgili metin › düzenle › Onaya gönder,
    sonra Onay kuyruğu. Bu metinleri yalnızca sen onaylayabilirsin. Esaslı değişiklikte kullanıcılardan yeniden onay
    istenir.
- [x] **ETBİS kaydı** (5 Aralık 2026). **Açık:** ödeme kuruluşunu iyzico olarak güncelle, uygulama mağazaya çıkınca 30
  gün içinde uygulamayı ekle, KEP adresi boşsa gir (`YAPILACAKLAR.md` 13. adım).
  - Nasıl: şirket yetkilisi etbis.ticaret.gov.tr'ye e-Devlet ile girer ve `rengarenksite.com`'u kaydeder.
  - Kayıttan sonra verilen karekodu Claude'a gönder; sitenin altına konur.
- [ ] **İYS kaydı** (ileti yönetim sistemi; sahip kararı 21 Kasım 2026: entegratör yok, izinler elle yüklenir).
  Şahıs işletmesinde MERSİS olmadığı için elle başvuru: `YAPILACAKLAR.md` 14. adım (e-posta, taahhütnamenin aslı, onay).
  - Nasıl: şirket kurulunca iys.org.tr'de hizmet sağlayıcı olarak kaydol (marka: Rengarenksite). Entegratöre para
    verilmez; API gerekmez.
  - Onay ve retler kanal başına kaydedilir: Konsol › Uyum ve KVKK › Rıza ve çerez kayıtları › **İYS'ye aktarım**.
    Üyelikte ve galeri başvurusunda ticari ileti onayı kanal kanal alınır (e-posta ve bildirim; yasal metin taslağı
    bölüm 4); işaretlenen kanalın kampanya ayarı açılır. İYS'ye yalnızca e-posta (EPOSTA) onayları gider; kampanya
    SMS'ten gitmediği için eski SMS (MESAJ) onayları İYS'ye ret olarak aktarılır (22 Kasım 2026).
  - İYS kuralı: "İYS üzerinde onayı bulunmayan alıcılara ticari elektronik ileti gönderilemez." Bu yüzden ticari
    e-posta yalnızca paketi **"Yüklendi"** işaretlenmiş onaylara gider; adres değişince yeni adres yüklenene kadar
    gitmez. Uygulama içi bildirim ve push İYS kapsamında değildir, onay verilince gider. "Yüklendi"ye yalnızca dosya
    İYS'de başarıyla yüklendikten sonra bas.
  - Her gün sonunda "CSV'yi hazırla ve indir"e bas. Dosyayı İYS Web'de (hs.iys.org.tr) İzin Ekle › Dosyadan Çoklu
    İzin Yükle ekranından **Bireysel** olarak yükle, sonra pakette "Yüklendi"ye bas.
  - İYS bir dosyada en fazla 50 izin aktarır (fazlası yok sayılır). Bu yüzden her paket en fazla 50 satırdır; 50'den
    fazla bekleyen varsa düğmeye her dosya için bir kez bas, en eskiler önce gelir.
  - Dosya biçimi İYS Web'in resmî örnek dosyasıyla aynı (`Ornek_Bireysel.csv`, 21 Kasım 2026'da indirildi): .csv,
    Windows-1254 kodlama, virgülle ayrılmış, ilk satır `IZIN TURU,ALICI,ONAY(1)-RET(0),IZIN KAYNAGI,IZIN TARIHI,IZNIN
    ALINDIGI BAYI IYS NO`. Durum onay 1 / ret 0, telefon +90'sız 10 hane, tarih Türkiye saatiyle `GG-AA-YYYY SS:DD:ss`,
    kaynak HS_WEB ya da HS_MOBIL, bayi sütunu boş. Dosyayı Excel'de açıp kaydetme (biçimi bozabilir), indirdiğin
    gibi yükle.
  - Yasal süre: İYS dışında alınan onay ve ret 3 iş günü içinde İYS'ye kaydedilmeli; kaydedilmeyen onay geçersiz
    sayılır. 2 iş günü geçince sahibe "İYS aktarımı gecikiyor" uyarısı gelir.
  - **Dikkat:** kişi iznini doğrudan İYS'den (İYS uygulaması ya da sitesi) geri alabilir. Bunu sistem göremez; İYS
    panelinde gelen retleri ara ara kontrol et, ret varsa kişinin kampanya iletisini Ayarlar'dan kapat ya da Claude'a
    bildir.
  - İYS kaydı yapılana kadar paket yüklenemeyeceği için ticari e-posta zaten gitmez. Uygulama içi kampanya
    bildirimini de durdurmak istersen Konsol › Büyüme › Bildirim merkezi'nde ticari iletiyi kapat. İşlemsel iletiler
    (kod, talep ve mesaj bildirimi) bundan etkilenmez.
- [x] **TSB yazılı izni.** Gerek yok (6 Aralık 2026): TSB listenin herkese açık veri olduğunu, izin gerekmediğini söyledi.
  Kasko bedeli yine saklanmaz ve gösterilmez (Karar 33).
- [x] **VERBİS:** 50 çalışan ve 100 milyon TL bilanço altında zorunlu değil (Karar 37); bir şey yapmana gerek yok.
  Avukat aksini söylerse kayıt yapılır.

---

## 2. Açılış için zorunlu hesaplar

Bunlar olmadan yeni kullanıcı üye olamaz ya da e-posta alamaz.

- [x] **WhatsApp doğrulama kodu (Karar 18).** Üyelikte telefon kodu önce WhatsApp'tan gider.
  - **Durum (6 Aralık 2026):** numara 0850 510 05 17 bağlı ve doğrulanmış (görünen ad Rengarenksite), üç şablon onaylı, dört
    numaraya üç şablonun deneme gönderimi ulaştı. Test sunucusunda `WHATSAPP_PROVIDER=meta`,
    `VERIFY_CHANNELS=whatsapp,ekran`. Açık kalanlar: işletme doğrulaması (Meta'da değerlendirmede; herkese açmadan
    önce). Jeton 6 Aralık 2026'da bir araç çıktısına yazıldı; sahip yenilememeye karar verdi, şüpheli gönderimde
    yenilenir.
  1. business.facebook.com'da işletme hesabı aç. Şahıs şirketi kurulunca işletme doğrulamasını yap (vergi levhası
     ve adres belgesiyle). Doğrulanmamış işletmenin günlük gönderim sınırı düşüktür; kapalı beta için yeter, herkese
     açmadan önce doğrulama gerekir (Meta'nın güncel sınırına bak).
  2. WhatsApp Business Platform'a bir telefon numarası ekle. Bu numara normal WhatsApp'ta kullanılmıyor olmalı.
  3. "Kimlik doğrulama" (Authentication) türünde, Türkçe, adı `rengarenk_kod` olan bir mesaj şablonu oluştur ve
     onaya gönder.
  4. Sistem kullanıcısıyla süresiz bir erişim jetonu üret. Jetonu ve telefon numarası kimliğini
     (`Phone number ID`) `Desktop\gizli\`'ye koy.
  5. Kritik bildirimler için "Yardımcı" (Utility) türünde, Türkçe iki şablon daha oluştur ve onaya gönder (metin
     aynen böyle; `{{1}}`, `{{2}}` değişkendir; Meta değişkenle biten metni kabul etmez):
     - `rengarenk_talep_doluyor`: `Rengarenksite: “{{1}}” talebinin süresi yarın doluyor. Uzatmak için {{2}} adresini aç.`
     - `rengarenk_odeme_alinamadi`: `Rengarenksite: {{1}} paketinin yenileme ödemesi alınamadı. Kartını güncellemek için {{2}} adresini aç.`
     Meta örnek değer ister: `BMW 3 Serisi 320i` / `Yıldız Otomotiv` ve `https://rengarenksite.com/taleplerim`.
  6. Claude sunucuda `WHATSAPP_TOKEN` ve `WHATSAPP_PHONE_NUMBER_ID` değerlerini girer, `WHATSAPP_PROVIDER=meta` yapar,
     kendi numarana deneme kodu ve bildirimi gönderir.
  - Meta'nın kuralı: işletme, kişiye WhatsApp'tan yazmadan önce onun bunu kabul ettiğini almış olmalı. Üyelikte numara
    WhatsApp koduyla doğrulanıyor; kritik bildirimlerin WhatsApp'tan gideceği aydınlatma metninde ve Ayarlar'da yazılı,
    kişi Ayarlar › Bildirimler'den kapatabilir. Bunun yeterli olup olmadığını avukata da sor.
- [ ] **SMS, kapalı yedek (isteğe bağlı; sahip kararı 22 Kasım 2026: SMS'in yerine WhatsApp).** Kullanıcıya SMS
  gitmez. Şirket kurulunca istersen İleti Merkezi'nden SMS paketi al ve `RENGARENK` başlığını onaylat; Claude
  `SMS_PROVIDER=iletimerkezi`, `VERIFY_CHANNELS=whatsapp,sms` yapar: SMS yalnızca WhatsApp'a ulaşamayan kişiye
  doğrulama kodu için kullanılır. O zamana kadar WhatsApp'ı olmayan kişi üye olamaz.
- [x] **Amazon SES üretim erişimi:** verildi (inceleme sonucu "GRANTED", günde 50.000 e-posta, saniyede 14;
  19 Kasım 2026'da kontrol edildi). Açılışta yalnızca kendi adresin dışındaki bir adrese deneme e-postası atılır.
- [x] **Google ile üye girişi yayında** (21 Kasım 2026, sahip): `rengarenk-uye` uygulaması "Üretimde", dönüş adresi
  `https://rengarenksite.com/api/oturum/google/donus` eklendi. Kalan tek iş sonraya: kök alan adı açılıp gizlilik
  politikası herkese açık olunca Marka bölümüne logo, ana sayfa, gizlilik politikası bağlantısı ve yetkili alan adı
  girilir, alan adı Google Search Console'da DNS TXT kaydıyla doğrulanır (marka incelemesi birkaç gün). O zamana kadar
  giriş ekranında logo görünmez, giriş çalışır.

---

## 3. Satış için gerekenler

Bunlar gelmeden site satın alma kapalı açılabilir.

- [ ] **iyzico (web ödemesi ve galeri aboneliği; 8 Aralık 2026'da PayTR'nin yerine, PayTR başvuruyu kabul etmedi).**
  **Durum (1 Ocak 2027):** sözleşme onaylandı, canlı anahtarlar gizli klasörde (`iyzicoApiAnahtarı.txt`), para çekmeyen
  denetim geçti. Bekleyen: sandbox hesabı ve anahtarları (sahip kararı: önce sandbox), kart saklama ve 3D'siz çekim
  talebi, yeni yasal metinlerin yayını.
  Web sitesi ölçütleri ve sıradaki işler `docs/YAPILACAKLAR.md` 18. adımda. Bağdaştırıcı hazır (8 Aralık 2026):
  ödeme formu çerçevede açılır, dönüş `https://api.rengarenksite.com/odeme/iyzico/donus/<sipariş>`, sonuç imzalı sorguyla
  alınır; dönüş gelmezse işçi formun anahtarıyla sorar. İade yürütücüsü iyzico'nun iade ucuna (ödeme no'suyla) bağlı.
  1. iyzico'ya şirketle üye işyeri başvurusu (site: rengarenksite.com).
  2. iyzico'dan (entegrasyon@iyzico.com) iste: (a) ödeme formunda kart saklama ve `cardUserKey`/`cardToken` dönüşü,
     (b) saklı karttan 3D'siz çekim (galeri aboneliğinin otomatik yenilemesi), (c) isteğe bağlı bildirim (webhook) imzası.
     (a) ve (b) açılmazsa abonelik yine alınır, ama yenilemede galeri sahibi ödemeyi elle yapar.
  3. Sandbox anahtarlarını (merchant panel › Ayarlar) gizli klasöre koy; Claude test sunucusunda
     `PAYMENT_PROVIDER=iyzico`, `IYZICO_ORTAM=sandbox` ile dener (test kartı 5528 7900 0000 0008, 3D kodu 123456).
  4. Canlı anahtarlar gelince `IYZICO_ORTAM=canli`; iade için `.env.iade`'ye `REFUND_PROVIDER=iyzico` ve `IADE_IYZICO_*`
     (açılması iade akışına dokunduğu için senin onayınla).
- [ ] ~~**PayTR (web ödemesi ve galeri aboneliği).**~~ Yapılmayacak.
  1. PayTR'ye şirketle üye işyeri başvurusu yap. Sitede yasal metinlerin yayında olması istenir.
  2. Mağaza panelinde bildirim adresi: `https://api.rengarenksite.com/odeme/bildirim`.
  3. Kart saklama (abonelik için) özelliğini açtır.
  4. Mağaza numarası, anahtar ve tuz değerlerini `Desktop\gizli\`'ye koy. Claude önce test kipinde
     (`PAYTR_TEST_MODE=1`) deneme ödemesi yapar, sonra gerçeğe geçer.
  - **İade:** iade yürütücüsü ayrı anahtarla çalışır (`.env.iade`). Açılması iade akışına dokunduğu için ayrıca senin
    onayınla yapılır.
- [ ] **e-Arşiv fatura entegratörü.** Fatura kesilmeden satış açılmaz.
  - Kod hazır: Nilvera bağdaştırıcısı test ortamında denendi (2 Aralık 2026). Sözleşme imzalandı, canlı hesap ve API
    anahtarı hazır (6 Aralık 2026; gizli klasörde `nilvera-api-key.txt`). iyzico gerçeğe geçene kadar canlı fatura kapalı.
  - Açarken `.env.prod`: `EARSIV_PROVIDER=nilvera`, `NILVERA_ORTAM=canli`, `NILVERA_API_KEY`, `NILVERA_EARSIV_SERI=ARR`,
    `NILVERA_EFATURA_SERI=RGR`. Canlı ortam yalnızca gerçek iyzico ödemesiyle açılır (`env.ts` denetler).
  - İade belgesi hazır: kullanılmamış bireysel satış 7 gün içindeyse e-Arşiv iptal edilir; gider pusulası ve kurumsal
    alıcının iade faturası Konsol › Ödemeler › İadeler'e elle yüklenir (YAPILACAKLAR 19. adım).
- [x] **Apple Developer Program** (bireysel hesap açık, App Store Connect'te uygulama kayıtlı, TestFlight'a ilk derleme yüklendi). Apple, şahıs şirketlerinin "bireysel" hesapla kaydolmasını istiyor; o zaman mağazada
  satıcı adı olarak senin adın görünür (Apple'ın güncel kuralına bak). Kurumsal hesap (şirket adı görünür) tüzel kişilik
  ve D-U-N-S numarası ister. Hesap yıllık ücretli. Sonra App Store Small Business Program'a başvur (komisyon %15).
- [ ] **Google Play Console** (tek seferlik ücret). Kişisel hesaplarda yayından önce belirli sayıda test kullanıcısıyla
  kapalı test şartı var; kurumsal hesap D-U-N-S ister. Google'ın güncel kuralına bak.
- [ ] **RevenueCat (mağaza içi satın alma, Karar 38).**
  - Nasıl: hesap aç. Apple ve Google'da ürünleri `rr_<ürün>` adıyla tanımla (fiyatlar Karar 38'de).
  - Webhook adresi `https://api.rengarenksite.com/odeme/magaza`. Yetki başlığı en az 24 karakterlik rastgele bir değer
    olur; Claude üretip sunucuya girer.
  - Uygulama tarafı (`react-native-purchases`) hesap açılınca Claude tarafından yazılır.
- [x] **Firebase (push bildirimi).**
  - [x] Proje `rengarenksite-firebase` (24 Kasım 2026). Uygulamalar "Rengarenk Android" ve "Rengarenk iOS"
    (`com.rengarenksite.app`). Ayar dosyaları `apps/mobile` altında, Git dışında. EAS'ta dosya değişkeni
    (`GOOGLE_SERVICES_JSON`, `GOOGLE_SERVICE_INFO_PLIST`), `app.config.ts` okur.
  - [x] Sunucu için yalnızca FCM yetkili hizmet hesabı: `rengarenk-push@rengarenksite-firebase.iam.gserviceaccount.com`.
  - [x] Anahtar (24 Kasım 2026): kuruluş kuralı `iam.managed.disableServiceAccountKeyCreation` yalnızca bu projede
    kapatıldı (diğer projelerde açık). Anahtar `Desktop\gizli\firebase-push-hizmet-hesabi.json`; FCM'e doğrulama
    kipinde denendi.
  - [x] Test sunucusunda açık (24 Kasım 2026, sahip onayıyla): `.env.prod`'da `PUSH_PROVIDER=fcm` ve
    `FCM_SERVICE_ACCOUNT` (base64), yedek `.env.prod.yedek-push`. Canlıya geçişte aynı değerler kalır.
  - [x] iPhone anahtarı (3 Aralık 2026): APNs anahtarı (canlı ve deneme, takım geneli) gizli klasörde
    (`AuthKey_8H5KRZM7HL.p8`), Firebase'e de yüklendi. Apple'a karşı uydurma cihazla denendi, anahtar kabul ediliyor.
  - [x] iPhone gönderimi: sunucu doğrudan Apple'a gönderir (`ApnsPush`). Uygulama zaten Apple'ın cihaz anahtarını
    kaydettiği için Firebase SDK'sı eklenmedi (yeni React Native sürümlerinde sık derleme hatası veriyor); iPhone
    push'u Google'dan geçmez.
  - [x] Test sunucusunda açık (3 Aralık 2026, sahip onayıyla): `.env.prod`'da `APNS_KEY` (.p8 dosyası base64),
    `APNS_KEY_ID`, `APNS_TEAM_ID`; Apple ile giriş de açık (`APPLE_AUTH_PROVIDER=apple`). Yedek `.env.prod.yedek-cc7e432`.
  - [ ] Gerçek iPhone'da deneme: ilk iPhone derlemesiyle (EAS hakkı harcar; sahip isteyince).

---

## 4. Galeri tarafı için kurum erişimleri

Gelene kadar galeri başvuruları insana düşer; konsoldan sen ya da çalışan onaylar.

- [x] **EİDS (Ticaret Bakanlığı).** Servis bilgileri 31 Aralık 2026'da geldi; test sunucusunda `EIDS_PROVIDER=bakanlik`,
  sahibin aracıyla doğrulandı (plakayla marka, model, yıl geliyor). Aşağıdaki eski notlar tarihçedir. Bakanlıktan entegrasyon erişimi iste (eids@ticaret.gov.tr'ye e-posta: Firma Kodu,
  Basic Authentication, sunucu IP'si ve `returnUrl`; ayrıntı ve e-posta taslağı `EIDS-REHBERI.md`, sıra
  `YAPILACAKLAR.md` › 17. adım). Firma Kodu geldi, kod hazır (25 Aralık 2026). Servis kullanıcı adı ve şifresi gelince
  `.env.prod`'a `EIDS_PROVIDER=bakanlik`, `EIDS_FIRMA_KODU`, `EIDS_KULLANICI`, `EIDS_SIFRE` yazılır ve kendi aracınla
  denenir (kendi plakan yetkili, başka plaka yetkisiz). Gelene kadar canlıda `EIDS_PROVIDER=none`
  kalır ve galerinin portföy araçları alıcılara gösterilmez. Galeriler taleplere yine mesaj atabilir.
- [x] **Garajım (Karar 60–64).** EİDS gerçek olduğu için açık kalır. Kullanıcının garaj aracı da EİDS ile doğrulanır; erişim gelene kadar canlıda `garaj`
  özellik anahtarı kapalı kalır. Garaj bildirimleri (alıcı var, hatırlatma) WhatsApp'tan gitmez; WhatsApp istenirse Meta'da
  yardımcı türünde şablon onaylatılmalı.
- [ ] **Yetki belgesi, GİB vergi, MERSİS doğrulaması.** Kurum erişimi gelince Claude bağdaştırıcıyı yazar
  (`verification.ts`).

---

## 5. Sunucu ve güvenlik

Bu bölümü Claude yapar; senden yalnızca onay ve birkaç bilgi ister.

- [x] **Yedek (Karar 56; 1 Ocak 2027).** pgBackRest: her gece tam yedek ve 5 dakikada bir sürekli artımlı (WAL), AES-256
  şifreli, İrlanda'da (eu-west-1) Lightsail deposunda; günlükler 30 gün, aylıklar 12 ay. Lightsail'in günlük anlık
  görüntüsü (son 7 gün) açık. Ayın 2'sinde otomatik geri yükleme testi; ilk test geçti. Aksarsa sahibe kritik uyarı.
  Ayrıntı `deploy/README.md` › Yedek ve geri yükleme.
  - **Senin işin:** gizli klasördeki `yedek-pgbackrest.conf` ve `sops-age-anahtari.txt`'nin bir kopyasını bilgisayar
    dışında da sakla (şifre yöneticisi ya da çevrimdışı bellek). Sunucu kaybolursa yedek yalnızca bunlarla açılır.
- [x] **Sırların şifrelenmesi (SOPS; 1 Ocak 2027).** `.env.prod`, `.env.iade`, `.env.yedek`, `seaweedfs.s3.json`
  şifreli olarak `deploy/sirlar/`'da; anahtar gizli klasörde `sops-age-anahtari.txt`. Sunucuda bir ayar değişince
  `bash deploy/sirlar/guncelle.sh`.
- [ ] **İzleme.** Yapılanlar (1 Ocak 2027): servis 3 dakikadır yanıt vermezse, API 5xx oranı %5'i aşarsa, disk %85'i
  aşarsa ya da yedek aksarsa sahibe kritik uyarı (konsol + şirket e-postası); Lightsail alarmları (sunucu durumu,
  işlemci, patlama kapasitesi). Kalanlar:
  - **Senin işin:** AWS'nin `kemal.caglar@rengarenksite.com`'a gönderdiği "Lightsail notification contact" doğrulama
    e-postasındaki bağlantıya tıkla; yoksa alarm e-postası gelmez.
  - Dışarıdan HTTP yoklaması (Route 53 + SNS): kurulum kullanıcısına (`rengarenk-kurulum`) Route 53 sağlık denetimi,
    CloudWatch alarmı ve SNS yetkisi verirsen Claude kurar (ayda yaklaşık 3 USD).
  - GlitchTip (hata ayrıntısı, gruplanmış hatalar): `hata.rengarenksite.com` için DNS A kaydı (63.184.9.173) açarsan
    Claude aynı sunucuya kurar. Şimdilik hatalar sunucu günlüğünde, oranı Sistem sağlığı ekranında.
- [ ] **5651 erişim kayıtları.** Uygulama kayıtları zaten 2 yıl saklanıyor. Web sunucusunun erişim günlüklerinin de
  bütünlük özetiyle 2 yıl saklanması gerekiyorsa (avukata sor) Claude Caddy günlüğünü açar ve saklama düzenini kurar.
- [ ] **AWS bütçe uyarısı.** Bütçe `rengarenk-aylik` 10 USD; Aralık 2026'nın gerçek tutarı 45,29 USD (krediden düştü),
  yedek ve anlık görüntüyle birkaç dolar artar. **Senin işin:** AWS konsolu › Billing › Budgets › `rengarenk-aylik` ›
  Edit › tutarı 60 USD yap (kurulum kullanıcısının bütçe değiştirme yetkisi yok).
- [ ] **Yük testi ve sızma testi.**
  - Yük testini Claude yazar ve canlı provasında çalıştırır.
  - Sızma testi için dış bir firma önerilir (yılda bir; teknik tasarım §13). Firmaya test edilecek adresleri ve
    kapsamı Claude hazırlar.
- [ ] **Yönetim konsolunu kısıtla.** `yonetim.rengarenksite.com` yalnızca belirlediğin IP adreslerinden açılsın.
  IP adresin sık değiştiği için (modem her açılışta yeni adres alıyor) IP listesi pratik değil: ya bir VPN kullanılır ya
  da konsol şimdiki gibi Google Workspace girişi ve zorunlu iki adımlı doğrulamayla açık kalır. Karar senin.

---

## 6. Mobil uygulama

- [x] Paket adı `com.rengarenksite.app` (`apps/mobile/app.json`, Apple girişinin hedef kitlesi `APPLE_CLIENT_IDS`).
- [ ] **Telefonda deneme.** Uygulamanın son değişiklikleri (tasarım değerleri, teknik tablo) gerçek telefonda
  denenmedi. Yöntem: `docs/DURUM-VE-TEST.md` › 8. Gördüğün sorunları ekran görüntüsüyle Claude'a ver.
- [x] **EAS derleme ayarı (24 Kasım 2026).** Expo hesabı `www.rengarenksite.com`, proje `rengarenksite`
  (slug da `rengarenksite`; `scheme` yine `rengarenk`). Komutlar robot kullanıcıyla çalışır: anahtar
  `Desktop\gizli\expo-token.txt`, `EXPO_TOKEN` olarak verilir. `apps/mobile/eas.json` profilleri:
  - `test`: Android APK, iç dağıtım, test sunucusu (`beta.rengarenksite.com`).
  - `production`: mağaza, `rengarenksite.com`.
  Her ikisinde API `https://api.rengarenksite.com`.
- [ ] **TestFlight ve Google Play iç test.** (15 Aralık 2026: ilk iPhone derlemesi TestFlight'a yüklendi, profil
  `testflight`; Google Play iç testi bekliyor.) Apple ve Google hesapları açılınca Claude derleme ve yükleme adımlarını
  yürütür.
- [ ] **Mağaza sayfaları.** Metinler, gizlilik formlarının yanıtları (Apple "App Privacy", Google "Veri güvenliği"),
  yaş derecelendirmesi ve inceleme notu hazır (1 Ocak 2027): `docs/MAGAZA-SAYFALARI.md`; sen gözden geçirirsin. Kalan:
  ekran görüntüleri (demo veriyle, telefondan ya da öykünücüden) ve inceleme için canlıda deneme hesabı.
- [ ] **İnceleme.** Apple incelemesi genelde 1–3 gün sürer, ret gelirse düzeltilip yeniden gönderilir. Galeri
  aboneliği uygulamada satılmadığı için Apple soru sorabilir; yanıt Karar 38'de hazır.

---

## 7. Açılış günü sırası

Yukarıdaki zorunlu maddeler (bölüm 1'deki KVKK ve yasal metinler, bölüm 2'deki WhatsApp) bitince. Her adımı Claude
yapar, ama her biri için önce senin onayını ister.

1. [ ] **Son sürüm ve testler:** lint, tip denetimi ve testler temiz; commit GitHub'a gönderilir. Yasal metinler
   yayında, ticari ileti kararı verilmiş (bölüm 1 › İYS).
2. [ ] **Test verisinin silinmesi** (geri alınamaz): sunucudaki veritabanının yedeği alınır. Veritabanı sıfırlanır,
   katalog ve ayarlar yeniden aktarılır (`deploy/veri-aktar.py`). Sahip hesabı yeniden açılır.
   **25 Aralık 2026'da bir kez yapıldı** (sahip kararı, site kök alan adına geçerken): katalog, ayarlar, yasal metinler
   ve çalışan hesapları yerelden değil sunucunun kendisinden taşındı (`veri-aktar.py` + çalışan tabloları, fiyat
   listesi, zamanlanmış raporlar). O günden sonra yeni üyelik kapalı; açılışta yalnızca o tarihten sonraki test
   hesapları kalır.
3. [ ] **Sunucu ayarları (`.env.prod`):** (`WEB_HOSTS`/`WEB_ORIGIN` 25 Aralık 2026'da yapıldı; EİDS `bakanlik` kalır)
   Açılışta ayrıca Konsol › Özellik anahtarları'nda `bakim.uyelik` kapatılır; `bakim.odeme` gerçek ödeme açılınca.
   - `WEB_HOSTS=rengarenksite.com`
   - `WEB_ORIGIN=https://rengarenksite.com`
   - `VERIFY_CHANNELS=whatsapp` (SMS gelince `whatsapp,sms`)
   - `SMS_PROVIDER=none` (SMS gelince `iletimerkezi` ve `SMS_SENDER_ID=RENGARENK`)
   - `KAPALI_TEST` satırı silinir
   - `GALLERY_VERIFY_PROVIDER`, `EIDS_PROVIDER` ve `PAYMENT_PROVIDER` `none` yapılır (gerçek erişim geldiyse o
     sağlayıcı). `KAPALI_TEST` kalkınca sahte değerle API hiç açılmaz, unutulursa sunucu başlamaz
   - Google girişi `USER_AUTH_PROVIDER=google` olarak kalır (dönüş adresi `WEB_ORIGIN`'den; kök adres Google'a eklendi)
   - Ayrıca hazır olan sağlayıcılar açılır.

   `www.rengarenksite.com` ve `beta.` kök adrese yönlendirilir (Caddy `YONLENDIRME_HOSTS`, 25 Aralık 2026'da eklendi).
4. [x] **DNS** (25 Aralık 2026, site kök alan adına geçti; tanıtım sitesi kapandı): alan adı firmasının panelinde yalnızca `rengarenksite.com` ve `www` **A kayıtları** (bugün
   104.247.165.131, Güzel Hosting) `63.184.9.173` olur. Güzel Hosting'deki tanıtım sayfası bununla kapanır.
   **MX kaydına** (Google Workspace e-postası, `smtp.google.com`) ve SES ile Google'ın TXT/CNAME doğrulama kayıtlarına
   dokunulmaz; yoksa şirket e-postası ve gönderim durur. `beta.` kaydı bir süre yönlendirme olarak kalabilir.
5. [x] **Güvenlik duvarı:** 443 portu herkese açılır; SSH (22) yalnızca senin IP adresinde kalır. 15 Aralık 2026'da
   beta testi için yapıldı (sahip kararı; KVKK standart sözleşmesi beklenirken kapalı test olarak).
6. [ ] **Kurulum:** yeni sürüm kurulur, göçler çalışır.
7. [ ] **Duman testi**, kendi telefonun ve gerçek e-postanla:
   - üye ol (WhatsApp kodu gelmeli)
   - Google ile giriş
   - talep aç
   - galeri başvurusu
   - mesaj gönder
   - e-posta bildirimi
   - ödeme açıksa küçük tutarlı gerçek ödeme
   - konsoldan onay kuyruğu
8. [ ] **İzleme** ilk gün açık tutulur: hata bildirimi, sunucu yükü, e-posta ve kod teslim raporları (Konsol › Büyüme ›
   Teslim raporu).
9. [ ] **Kapalı beta** (önerilen): 10 galeri, 100 alıcı davet edilir. Geri bildirim toplanır, sonra herkese duyurulur.

Bir sorun çıkarsa geri alma: her kurulumdan önce sunucuda `.env.prod.yedek-<sürüm>` alınır; `.env.prod`'daki `TAG`
önceki `test-<commit>` değerine çevrilip `up -d` yapılır (göçler geriye uyumlu). Bakım modu Konsol › Sistem ›
Özellik anahtarları ve bakım'dan tek düğmeyle açılır.

---

## 8. Açılıştan sonra (beklemeden yapılabilir)

- [ ] **AWS Bedrock (yapay zekâ):** test sunucusunda açık (`AI_PROVIDER=bedrock`;
  Amazon Nova 2 Lite, 7 Aralık 2026). Gerçek kullanıcı verisiyle KVKK sözleşmesinden sonra açık kalır. Kalan: AWS Claude
  Haiku 5.5 kotasını açınca modele geçiş (sahip kararı) ve ajanın reklam yorumu ile sınıflandırmasının yapay zekâya
  taşınması.
- [ ] **Meta ve Google Ads reklam ölçümü:** hesaplar ve KVKK bildirimi gelince.
- [ ] **Yedek SMS sağlayıcısı (Netgsm, isteğe bağlı):** SMS artık yalnızca doğrulama kodunun kapalı yedeği; gerek
  görülürse hesap açılınca bağdaştırıcı yazılır.
- [ ] **EEA teknik değerleri:** EEA'dan erişim gelince.
- [ ] **Eşleştirme ayarı:** ilk gerçek taleplerle uyum kurallarının ağırlıkları gözden geçirilir.

---

## Claude'a nasıl söylersin

| Hazır olan | Yazman yeterli |
| --- | --- |
| Bir hesabın anahtarları | "PayTR anahtarları `Desktop\gizli\paytr.txt` içinde, kur" |
| Yedek, izleme, SOPS | "yedeği kur" / "izlemeyi kur" / "SOPS'u kur" |
| Yasal metin | "avukattan dönen metin şu, konsola taslak olarak koy" (onayı sen verirsin) |
| Açılış | "canlıya al" (Claude bölüm 7'yi adım adım, her adımda sorarak yürütür) |
