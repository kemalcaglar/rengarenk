# EİDS (e-Devlet ile ilan doğrulama) rehberi

9 Aralık 2026. Bakanlığın resmî yazısından, entegrasyon belgelerinden ve yönetmelikten baştan araştırıldı (kaynaklar
en sonda). Kısa yapılacaklar listesi `YAPILACAKLAR.md` › 17. adımda; bu belge ayrıntıdır.

---

## 1. Neden zorunlu

Motorlu Kara Taşıtlarının Ticareti Hakkında Yönetmelik (RG 27.08.2024, sayı 32645) m.22/1, başkalarına ait taşıtların
satış ilanlarına elektronik ortam sağlayan platformlara şunları yükler:

| Bent | Yükümlülük | Nasıl karşılanır |
|---|---|---|
| a | Galerinin üyeliğinden ve yenilenmesinden önce **yetki belgesi kontrolü** (Bakanlığın Bilgi Sistemi üzerinden) | Ayrı erişim; Bakanlığa sorulacak (bölüm 6) |
| b | İlan veren gerçek kişinin **ad, soyad, T.C. kimlik no, telefon**; tüzel kişinin unvan ve telefonunu üyelikten ya da ilandan önce doğrulamak, **yılda en az bir kez** kontrol etmek, **5 yıl saklamak** | EİDS Faz 1 (e-Devlet girişi) |
| c | İlan verenin adını tam ad soyad ya da baş harfleriyle göstermek | Arayüzde |
| ç | İlandaki taşıtın ilan verene, eşine, 1.–2. derece kan hısımına ait olduğunu ya da sahibinin onu yetkilendirdiğini **yayından önce** Bakanlık sisteminden doğrulamak | EİDS Faz 2 (araç sorgusu) |
| d–e | Telefon ve internetten şikâyet kanalı, yanıltıcı ilanı önleme | Var (destek, moderasyon) |

Aykırılık başına idari para cezası (6563 sayılı Kanun m.12/1-d): 2025 için 228.000 TL'ye kadar.

Bizde bu iki yerde geçerli: **galerinin portföy aracı** (Karar 17) ve **bireyselin garaj aracı** (Karar 60–62).
Alıcının açtığı talep bir satış ilanı değildir; talep açana EİDS gerekip gerekmediği avukata ve Bakanlığa sorulacak
(bölüm 6). O zamana kadar talep açmak EİDS istemez.

---

## 2. EİDS nasıl çalışır (Bakanlığın belgesi, Faz 1 ve Faz 2, V2.2)

### Faz 1: kişinin kimliği (bir kez, sonra yılda bir)

1. Kullanıcıyı `https://eids.ticaret.gov.tr/oturum?firmaKodu=<Firma Kodu>` adresine yönlendiririz.
2. Kullanıcı orada e-Devlet şifresiyle (ya da e-imza, mobil imza) giriş yapar.
3. EİDS kullanıcıyı önceden bildirdiğimiz dönüş adresine (`returnUrl`) geri gönderir:
   `returnUrl?yetkiKodu=...&durum=...`. Yetki kodu 20 karakterdir ve **2 dakika** geçerlidir.
4. Sunucumuz hemen `POST https://ws.gtb.gov.tr:8443/EidsApi/Kullanici/GetKullaniciKodu` çağırır (Basic
   Authentication): `yetkiKodu`, `gsmNo` (bizim kodla doğruladığımız telefon, zorunlu), `vergiNo` (yalnızca şirket
   adına doğrulamada).
5. Yanıt: `ad`, `soyad`, `kullaniciKodu` (kişiye özel, değişmeyen bir GUID) ya da hata.
   - TB-0002: yetki kodu hatalı ya da süresi geçmiş.
   - TB-0003: kişi bu şirketi temsile yetkili değil.
   - TB-0005: vergi no ile kimlik no eşleşmiyor.
   - TB-0001 ve TB-0004: Bakanlık tarafında hata.
6. Servisin ayakta olup olmadığı: `https://ws.gtb.gov.tr:8443/EidsApi/health` ("Healthy" / "Unhealthy").

T.C. kimlik numarasını biz hiç görmeyiz ve istemeyiz. e-Devlet doğrular; bize ad, soyad ve kullanıcı kodu gelir.

### Faz 2: araç yetkisi (her ilanda)

1. Sunucumuz `POST https://ws.gtb.gov.tr:8443/EidsAracApi` çağırır: `firmaKod`, `kullaniciKodu`, `plakaNo`, isteğe
   bağlı `vergiNo` (doluysa ilan veren şirket sayılır) ve `ilanNo`.
2. Yanıt **anında** gelir; "bekliyor" diye bir durum yoktur.
   - Yetki var: `markaAdi`, `ticariAdi`, `modelYili`, `ilanSuresi` (araç sahibinin belirlediği bitiş tarihi).
   - Yetki yok: `ERR-300` "Araca ait yetkilendirme bilgisi bulunmadı."
   - İstek hatası: `ERR-100` (plaka ya da firma kodu), `ERR-200` (kullanıcı kodu), `ERR-400` (vergi no, Faz 1'deki
     ile aynı değil), 500 (Bakanlık tarafında hata).

### Araç kimin adına ilana çıkabilir

- **Bireysel:** araç kendisinin, eşinin ya da 1.–2. derece kan hısımının (anne, baba, çocuk, büyükanne, büyükbaba,
  torun, kardeş) ise sorgu olumlu döner. Ayrıca onay gerekmez; Bakanlık bunu Noterler Birliği ve Nüfus kayıtlarıyla
  kendisi kontrol eder.
- **Galeri:** araç sahibi önce e-Devlet'te **"EİDS Taşıt / Araç İlanı Yetkilendirme İşlemleri"** ekranında aracı ve
  galeriyi seçer. Yalnızca yetki belgeli galeri seçilebilir; yetki **en az 3 ay**dır ve sahibi uzatabilir. Sonra
  galerinin sorgusu olumlu döner.

---

## 3. Bakanlığın uygulama esasları (İç Ticaret Genel Müdürlüğü yazısı, 28.11.2024)

1. Yetki doğrulaması yapılmadan taşıt ilanı verilemez. Bütün taşıtlar için 16 Haziran 2025'ten beri zorunlu.
2. Doğrulanmış ilanda **"EİDS'den yetki doğrulaması yapıldı"** logosu ya da ibaresi bulunur.
3. Aynı araç için birden çok galeri yetkilendirilebilir. Aynı araç başka ilanlarda da varsa, ilanda **diğer ilanların
   fiyatı ve onlara giden bağlantı** gösterilir.
4. Araç sahibi yetkiyi iptal ederse ilan kendiliğinden kalkmaz:
   - İlanın bitişi yetkinin bitişinden önceyse: bitişe kadar değişikliklerde sorgu yapılmaz. Yenilemede yeniden
     sorgulanır; olumsuzsa ilan yenilenemez.
   - Yetkinin bitişi ilanın bitişinden önceyse: yetkinin bittiği gün yeniden sorgulanır; olumsuzsa ilan kaldırılır.
5. Sorgudan gelen **marka, ticari ad ve model yılı** ilanda gösterilir ve değiştirilemez (yönetmelik m.21/1-a da
   bunu ister).
6. Galeri, satış olunca ya da ilan yetkisi bitince ilanı gecikmeden kaldırır (m.21/1-c).

---

## 4. Kodda nasıl yapıldı (25 Aralık 2026)

Eski "istek aç, araç sahibi onaylasın, bekle" kodu (`apps/api/src/portfolio/eids.ts`) silindi; gerçek akış yazıldı.
Bakanlıktan servis kullanıcı adı ve şifresi gelene kadar test sunucusunda sahte sağlayıcı (`EIDS_PROVIDER=fake`) çalışır.

| Konu | Nasıl |
|---|---|
| Sağlayıcı | `apps/api/src/eids/eids-provider.ts`: `BakanlikEids` (Faz 1 `GetKullaniciKodu`, Faz 2 `EidsAracApi`, Basic Auth, 20 sn zaman aşımı, hata kodları), `FakeEids`, `NoEids` |
| Faz 1 (kimlik) | "e-Devlet ile doğrula" → API `eids_sessions` satırı açar (yalnızca jeton özeti saklanır) → web `/eids/baslat` jetonu `rr_eids` çerezine koyar ve Bakanlığın giriş sayfasına yönlendirir → Bakanlık `/eids/donus?yetkiKodu=…` adresine döner → API kullanıcı kodunu alır, `eids_identities`'e yazar. Mobilde e-Devlet uygulama içi tarayıcıda açılır, sonuç `rengarenk://eids` ile uygulamaya döner |
| Kimlik kaydı | Ad, soyad, telefon, kullanıcı kodu, vergi no (galeride); 1 yıl geçerli, süresi dolunca yeniden doğrulanır. Süresi dolduktan 5 yıl sonra kişisel alanlar imha edilir (imha kalemi `eids_kimlik`); hesap kapanınca kayıt geçersiz olur ama saklama süresince durur |
| Telefon biçimi | Bakanlığa "5XXXXXXXXX" (10 hane, başında 0 ve +90 yok) gider. **Belgede örnek yok; ilk gerçek denemede kontrol edilecek** |
| Galeri | Yalnızca galeri sahibi ya da yöneticisi doğrulamayı başlatır (vergi no galerininki); satış çalışanı durumu görür. Araç gönderilince anında sorgu: yetki varsa hemen yayında, yoksa "Yetki yok" ve galeriye "araç sahibinden e-Devlet'te yetki iste" yönlendirmesi |
| Garaj | Yalnızca plaka sorulur, T.C. kimlik no alınmaz (sütun göçle kaldırıldı). Anında sonuç: doğrulandı ya da reddedildi |
| Araç bilgisi | Marka, ticari ad, model yılı EİDS'ten gelir ve saklanır; model yılı değiştirilemez (422) |
| İlan süresi | `ilanSuresi` dolunca işçi galeri ilanını pasife alır, garaj aracının doğrulamasını düşürür; yeniden yayına alırken yeniden sorgu |
| İlanda işaret | "EİDS'den yetki doğrulaması yapıldı" ve EİDS kaydı (web ve mobil araç sayfası) |
| Aynı araç birden çok galeride | Araç sayfasında "Bu aracın diğer ilanları" (galeri ve fiyat; plaka özetiyle eşleşir, plaka görünmez) |
| Hatalar | Kimlik geçersizse (`ERR-200`, `ERR-400`) kayıt düşürülür ve yeniden doğrulama istenir; Bakanlığa ulaşılamazsa 503 ve araç taslakta kalır |
| Ayarlar | `EIDS_PROVIDER` (none / bakanlik / fake; fake yalnızca `KAPALI_TEST=1`), `EIDS_FIRMA_KODU`, `EIDS_KULLANICI`, `EIDS_SIFRE`, isteğe bağlı `EIDS_API` (varsayılan `https://ws.gtb.gov.tr:8443`) ve `EIDS_OTURUM` (varsayılan `https://eids.ticaret.gov.tr/oturum`) |
| Sahte sağlayıcı | Giriş sayfası `/gelistirme/eids`. Plaka 0 ile biterse yetki yok, 9 ile biterse Bakanlığa ulaşılamadı; diğerlerinde yetkili, ilan süresi 90 gün |

Sunucunun IP adresi sabittir: Lightsail statik IP `rengarenk-ip` = 63.184.9.173, `rengarenk-1`'e bağlı (9 Aralık 2026'da
kontrol edildi). Test ve canlı aynı sunucu olduğu için tek IP bildirilir. Sunucu taşınırsa ya da IP değişirse
Bakanlığa yeni adres bildirilmeden EİDS çalışmaz.

**Bağlantı denemesi (31 Aralık 2026, test sunucusundan, uydurma değerlerle):** kullanıcı adı ve şifre kabul edildi (bilgisiz
istek 401), IP izni var, Firma Kodu doğru (yanlış Firma Kodu `ERR-100`, bizimki kullanıcı koduna kadar geçti: `ERR-200`).
Belgede yazmayan iki şey: `GetKullaniciKodu` hata yanıtında da `kullaniciKodu` dolu gelir (boş GUID
`00000000-0000-0000-0000-000000000000`; bağdaştırıcı yalnızca hata kodu yokken ve sıfırdan farklı GUID'i başarı sayar,
`gecerliGuid`) ve yanıtta `girisTipi` alanı vardır. Araç servisi hatayı HTTP 400 ve `statusCode` ile döner; boş GUID'i
"GUID olmak zorundadır" diye reddeder. `/EidsApi/health` da Basic Auth ister.

---

## 5. Sahibin karar vermesi gerekenler

1. **Garajda eşin ya da yakının aracı: kabul edildi (sahip kararı, 9 Aralık 2026).** Kullanıcı kendi aracının yanında
   eşinin ve 1.–2. derece kan hısımının aracını da garajına koyabilir; EİDS'in ve yönetmeliğin kuralıyla aynı.
2. **Dönüş adresi.** Kök alan adı bugün tanıtım sitesini açıyor (Güzel Hosting). Bakanlığa iki adres bildir:
   `https://rengarenksite.com/eids/donus` (canlı; açılışta kök alan adı uygulamaya bağlanır) ve
   `https://beta.rengarenksite.com/eids/donus` (kapalı test). Tek adres kabul ederlerse önce beta, açılışta değişiklik.

---

## 6. Bakanlığa sorulacaklar (e-postada)

1. Firma Kodu, servis kullanıcı adı ve şifresi (Basic Authentication), IP izni.
2. Test ortamı var mı? Yoksa canlı servisle nasıl denenir?
3. Güncel entegrasyon belgesi (elimizdeki Faz 1 ve Faz 2 V2.2, Ekim 2023 / Ekim 2024).
4. m.22/1-a yetki belgesi kontrolü için Bilgi Sistemi (İETTS) sorgu servisi var mı, nasıl erişilir?
5. Galeri ekibinde şirket yetkilisi olmayan çalışan ilan girerse hangi kullanıcı kodu kullanılır?
6. Alıcının "aradığım araç" talebi (satış ilanı değil) ve kullanıcının kendi aracını yalnızca bir talebe karşılık olarak
   göstermesi kapsamda mı?
7. Entegrasyonun bir ücreti var mı?

---

## 7. Adım adım

### Sahip

1. [x] **Kararları ver** (bölüm 5): garajda yakının aracı kabul edildi; dönüş adresleri e-postadaki iki adres
   (9 Aralık 2026).
2. [x] **E-postayı gönder (9 Aralık 2026'da gönderildi):** kime `eids@ticaret.gov.tr` (adres Bakanlığın 28.11.2024 tarihli resmî yazısında ve
   entegrasyon belgesinde geçiyor). Şirketin KEP adresinden gönderirsen iz de kalır. Taslak aşağıda. 5 Aralık 2026'da
   gönderdiysen ve yanıt gelmediyse, bu taslağı önceki e-postaya yanıt olarak yeniden gönder.
3. [ ] **Yanıt 23 Aralık 2026'ya (10 iş günü) kadar gelmezse ara:** İç Ticaret Genel Müdürlüğü, 0312 449 48 87 (2024 yazısındaki numara).
4. [x] **Yanıt geldi (31 Aralık 2026):** kullanıcı adı ve şifre gizli klasörde `Rengarenk-Kullanıcı-Bilgileri-eids.docx`,
   Firma Kodu `eids-donus-arac.txt` (taşınmaz dosyasındakiyle aynı).
5. [ ] **Avukata sor:** talep açan alıcı ve garaj aracını talebe ileten bireysel kapsamda mı; EİDS'ten gelen ad,
   soyad ve kullanıcı kodu için aydınlatma metni (5 yıl saklama).

### Claude (25 Aralık 2026'da yapıldı; yalnızca gerçek anahtarla deneme kaldı)

1. [x] `EidsProvider` yeni akışa göre: Faz 1 (yönlendirme, dönüş, `GetKullaniciKodu`), Faz 2 (anında araç sorgusu),
   sağlık kontrolü, hata kodları. Sahte sağlayıcı da aynı akışla (test ve kapalı test).
2. [x] Kimlik kaydı tablosu (kullanıcı kodu, ad, soyad, telefon, doğrulama tarihi; 5 yıl). Yılda bir yenileme için
   ayrı hatırlatma bildirimi yok: süre dolunca "e-Devlet ile doğrula" düğmesi yeniden çıkar.
3. [x] Web `/eids/donus`, mobil dönüş; "e-Devlet ile doğrula" düğmesi galeri panelinde ve Garajım'da.
4. [x] Garajdan T.C. kimlik no alanının kaldırılması (göç `20261225000068_eids_gercek`; sütunla birlikte eski şifreli
   değerler silinir, test sunucusuna kurulum sahibe sorularak).
5. [x] Portföy: anında sorgu, yetki yoksa yönlendirme, EİDS'ten gelen marka / ticari ad / model yılı kilidi,
   `ilanSuresi` ile otomatik kaldırma, yenilemede yeniden sorgu, "EİDS'den yetki doğrulaması yapıldı" ibaresi, aynı
   araçtaki diğer ilanlar.
6. [x] Testler (`test/eids.test.ts`), `GARAJ-TEST-REHBERI.md` ve `GALERI-TEST-REHBERI.md` güncellemesi.

### Plakayla e-Devlet'ten getir (31 Aralık 2026, sahip isteği)

Sahip kendi aracıyla denedi: Bakanlık marka (DACIA), ticari ad (Y SANDERO AMBİANCE 1.2 16V) ve model yılını (2013)
döndürdü; ilan süresi kişinin kendi aracında boş. Araç ekleme akışı buna göre değişti: plaka ilk adımda sorulur
(garaj ve galeri portföyü, web ve mobil), gelen marka ve ticari ad katalogla eşleşir, model yılı kilitlenir. Kilometre,
yakıt türü (LPG), renk ve hasar Bakanlıktan gelmez; kişi yazar.

### Deneme ve açılış

1. [ ] Bakanlığın test ortamında (yoksa canlı servisle, kendi aracınla) test sunucusundan dene: kendi plakan olumlu
   (31 Aralık 2026, sahip denedi, geçti), başka bir plaka `ERR-300` (henüz denenmedi).
2. [ ] Senin onayınla canlı ayar: `EIDS_PROVIDER` gerçek sağlayıcıya geçer, `garaj` anahtarı açılır, galeri araçları yayına girebilir.
3. [ ] Bakanlığın "EİDS'ye entegre olan firmalar" listesinde Rengarenksite'nin göründüğünü kontrol et.

---

## E-posta taslağı

> **Konu:** EİDS entegrasyonu: taşıt ilan platformu erişim talebi (Rengarenksite)
>
> Sayın İlgili,
>
> Motorlu Kara Taşıtlarının Ticareti Hakkında Yönetmeliğin 22 nci maddesi kapsamında, ikinci el taşıt ilanlarına
> elektronik ortam sağlayan Rengarenksite platformunu (https://rengarenksite.com; Android ve iOS uygulaması)
> Elektronik İlan Doğrulama Sistemi'ne (EİDS) Faz 1 (kimlik doğrulama) ve Faz 2 (EidsAracApi, araç yetki kontrolü)
> olarak entegre etmek istiyoruz.
>
> İşletme bilgileri: [işletme adı ve unvanı], vergi no [vergi no], [vergi dairesi]; esnaf sicil no [sicil no];
> KEP adresi [KEP adresi]; e-posta [şirket e-postası]; telefon [telefon]. ETBİS kaydımız mevcuttur.
>
> Teknik bilgiler:
> - Uygulama sunucusu IP adresi: 63.184.9.173
> - Dönüş adresi (returnUrl): https://rengarenksite.com/eids/donus
> - Kapalı test için ikinci dönüş adresi (mümkünse): https://beta.rengarenksite.com/eids/donus
>
> Talep ve sorularımız:
> 1. Firma Kodu ile servis kullanıcı adı ve şifresi (Basic Authentication) tanımlanması ve IP izni verilmesi.
> 2. Varsa test ortamı erişimi ve entegrasyon belgelerinin güncel sürümü.
> 3. Yönetmeliğin 22/1-a bendindeki yetki belgesi kontrolü için kullanılabilecek bir sorgu servisi olup olmadığı.
> 4. Galeri hesabında şirket yetkilisi olmayan çalışanların ilan girişinde hangi kullanıcı kodunun kullanılacağı.
> 5. Platformumuzda alıcıların "aradığı aracı" yayınladığı talep ilanlarının ve bireysel kullanıcının kendi aracını
>    yalnızca bir talebe yanıt olarak göstermesinin EİDS kapsamında değerlendirilip değerlendirilmediği.
> 6. Entegrasyon için bir ücret olup olmadığı.
>
> Saygılarımızla,
> [Ad Soyad], [unvan]

---

## Kaynaklar

- Ticaret Bakanlığı İç Ticaret Genel Müdürlüğü, "EİDS Yetki Doğrulama: Uygulama Esasları" (28.11.2024), TOBB
  aracılığıyla: https://www.mutso.org.tr/wp-content/uploads/1.01.0001-36.pdf (ekinde Faz 1 ve Faz 2 belgeleri)
- EİDS Entegrasyon Dokümanı Faz 1 (V2.2, Ekim 2023) ve Faz 2 Araç Yetki Kontrolü (V2.2, Ekim 2024):
  https://www.kayserito.tr/dokuman/eids-yetki-dogrulama-uygulama-esaslari-ve-faz1-faz2-dokumanlar.pdf
- Motorlu Kara Taşıtlarının Ticareti Hakkında Yönetmelik, RG 27.08.2024 sayı 32645:
  https://www.resmigazete.gov.tr/eskiler/2024/08/20240827-1.htm
- Ticaret Bakanlığı, "Tüm taşıt ilanlarında EİDS yetki doğrulama uygulaması başladı":
  https://ticaret.gov.tr/haberler/ticaret-bakanligindan-yeni-ve-zorunlu-uygulama-tum-tasit-ilanlarinda-eids-yetki-dogrulama-uygulamasi-basladi
- Ticaret Bakanlığı, "Yetkisiz işletme ihbar modülü ve EİDS yetki doğrulamasına ilişkin basın açıklaması":
  https://ticaret.gov.tr/haberler/yetkisiz-isletme-ihbar-modulu-ve-eids-yetki-dogrulamasina-iliskin-basin-aciklamasi
- EİDS Araç API'ye entegre firmalar duyurusu (Ocak 2026):
  https://www.alomaliye.com/2026/01/27/tasit-ilanlarinda-eidsye-entegre-olan-firmalara-iliskin-duyuru/
