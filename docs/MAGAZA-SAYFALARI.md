# Mağaza sayfaları (App Store ve Google Play)

Hazırlandı: 1 Ocak 2027. App Store Connect ve Google Play Console'a kopyalanacak metinler ve gizlilik formlarının
yanıtları. Yanıtlar kodla karşılaştırılarak yazıldı: uygulamada reklam ya da analitik SDK'sı yok, konum izni yok,
kamera ve fotoğraf izni yalnızca araç fotoğrafı ve başvuru belgesi için, hesap silme uygulamanın içinde (Hesabım ›
Kişisel verilerim › Hesabı kapat).

**Dikkat (Apple kuralı 3.1.1):** uygulamada satın alma henüz yok (RevenueCat bekliyor). Açıklamada ücretli hizmet,
fiyat ya da "web'den satın al" yazılmaz; Apple uygulama dışı satın almaya yönlendirmeyi reddeder.

---

## 1. Ortak bilgiler

| Alan | Değer |
| --- | --- |
| Uygulama adı | Rengarenksite |
| Paket / Bundle ID | `com.rengarenksite.app` |
| Dil | Türkçe (birincil) |
| Destek adresi | https://rengarenksite.com/yardim |
| Pazarlama adresi | https://rengarenksite.com |
| Gizlilik politikası | https://rengarenksite.com/kvkk |
| İletişim e-postası | destek için kullandığın şirket adresi |
| Kategori | App Store: Alışveriş (ikincil: Yaşam Tarzı). Google Play: Otomobil ve Araçlar |

## 2. Metinler

**Alt başlık** (App Store, en çok 30 karakter; 27):

> Aradığınız aracı talep edin

**Kısa açıklama** (Google Play, en çok 80 karakter; 77):

> Aradığınız aracı yazın; uygun aracı olan galeriler ve satıcılar size ulaşsın.

**Tanıtım metni** (App Store, en çok 170 karakter; 138; uygulama güncellemesi olmadan değişebilir):

> İlan ilan gezmenize gerek yok. Aradığınız aracı bir kez yazın; uygun aracı olan galeriler ve satıcılar size yazsın. Numaranız gizli kalır.

**Anahtar kelimeler** (App Store, en çok 100 karakter, virgülle, boşluksuz; 96):

> araba,otomobil,ikinci el,galeri,vasıta,talep,alıcı,satıcı,takas,suv,motosiklet,ticari araç,arazi

**Açıklama** (iki mağazada aynı):

> Rengarenksite'de ilanları tek tek gezmenize gerek yok: aradığınız aracı talep olarak yazarsınız, uygun aracı olan
> galeriler ve bireysel satıcılar size ulaşır.
>
> NASIL ÇALIŞIR
> • Aradığınız aracı seçersiniz: marka, model, yıl, yakıt, vites, kasa, bütçe ve boya-değişen tercihleriniz.
> • Birden fazla alternatif ekleyebilirsiniz: "Ya bu ya şu" dediğiniz araçlar aynı talepte toplanır.
> • Talebiniz yayına girer; aracı uyan galeriler ve satıcılar size mesaj gönderir.
> • Teklifleri karşılaştırır, beğendiğiniz satıcıyla yazışır, aracı görüp kararınızı verirsiniz.
>
> NUMARANIZ SİZDE
> Telefon numaranız siz açmadıkça kimseye görünmez. Bütün yazışmalar uygulamanın içinde yapılır; dilediğiniz zaman
> engelleyebilir, şikâyet edebilirsiniz.
>
> GÜVENLİ ALIŞVERİŞ
> • Galeriler başvuru ve belge kontrolünden geçer.
> • Galeri ilanları ve garaj araçları e-Devlet'in Elektronik İlan Doğrulama Sistemi (EİDS) ile doğrulanır.
> • Mesajlardaki kapora ve dolandırıcılık girişimleri otomatik taranır.
> • Satıcılar yıldız ve rozetlerle değerlendirilir.
>
> GARAJIM
> Kendi aracınızı garajınıza ekleyebilirsiniz; e-Devlet doğrulamasıyla aracın size ait olduğu onaylanır. Aracınıza
> uyan bir talep çıktığında size haber veririz; takas tekliflerinde aracınızı kullanabilirsiniz.
>
> GALERİLER İÇİN
> Portföyünüzü ekleyerek size uyan alıcı taleplerini anında görebilir, alıcıya ilk mesajı siz gönderebilirsiniz. Ekip
> üyelerinizle birlikte çalışabilirsiniz.
>
> Rengarenksite araç satışına aracılık etmez; alıcı ile satıcıyı buluşturur. Otomobil, arazi ve SUV, minivan,
> motosiklet, ticari araç, karavan ve daha fazlası.

**Bu sürümde yenilikler** (ilk sürüm):

> Rengarenksite'nin ilk sürümü. Talebinizi oluşturabilir, galerilerden ve satıcılardan teklif alabilirsiniz.

## 3. Apple: App Privacy (Uygulama Gizliliği)

"Veri topluyor musunuz?" → **Evet**. İzleme (tracking) → **Hayır** (reklam SDK'sı yok; Meta ve Google reklam ölçümü
mobilde kapalı). Her veri türü için: kullanıcının kimliğiyle **bağlantılı**, izleme için **kullanılmıyor**.

| Veri türü (Apple adı) | Neden | Amaç |
| --- | --- | --- |
| Contact Info › Name | Üyelik, talep sahibi adı (kısaltılmış) | App Functionality |
| Contact Info › Email Address | Giriş, bildirim e-postası | App Functionality |
| Contact Info › Phone Number | Üyelik doğrulaması (WhatsApp kodu), isteğe bağlı numara paylaşımı | App Functionality |
| Contact Info › Physical Address | Fatura adresi (web satın almasında) — uygulamada alınmıyorsa işaretleme | — |
| User Content › Photos or Videos | Araç fotoğrafları, ekspertiz, başvuru belgeleri | App Functionality |
| User Content › Emails or Text Messages | Uygulama içi mesajlar | App Functionality |
| User Content › Customer Support | Destek yazışmaları | App Functionality |
| User Content › Other User Content | Talepler, garaj araçları, yıldızlar, şikâyetler | App Functionality |
| Identifiers › User ID | Hesap kimliği | App Functionality |
| Identifiers › Device ID | Push bildirimi anahtarı, kurulum kimliği (hile önleme) | App Functionality |
| Purchases › Purchase History | Haklar ve paketler (hesapta görünür) | App Functionality |
| Other Data › Other Data Types | EİDS'ten gelen ad, soyad ve e-Devlet kullanıcı kodu; plaka (şifreli) | App Functionality |

Toplanmayanlar: konum (il ve ilçe kullanıcının yazdığı metindir, cihaz konumu alınmaz), sağlık, finansal bilgi (kart
bilgisi iyzico'da, bizde değil), kişiler, tarama geçmişi, arama geçmişi (cihazdan), teşhis verisi (uygulamada hata
raporlama SDK'sı yok), hassas bilgi.

## 4. Google Play: Veri güvenliği

| Soru | Yanıt |
| --- | --- |
| Veri topluyor ya da paylaşıyor mu? | Evet, topluyor |
| Aktarım sırasında şifreleniyor mu? | Evet (HTTPS) |
| Kullanıcı verisinin silinmesini isteyebilir mi? | Evet: uygulamada Hesabım › Kişisel verilerim › Hesabı kapat; web'de https://rengarenksite.com/ayarlar |
| Veri üçüncü taraflarla paylaşılıyor mu? | Hayır (Google'ın tanımında hizmet sağlayıcılar — barındırma, bildirim iletimi, ödeme kuruluşu — "paylaşım" sayılmaz) |

Toplanan veriler (hepsi "Uygulama işlevselliği" ve "Hesap yönetimi"; zorunlu/isteğe bağlı ayrımı parantezde):

- Kişisel bilgiler: ad (zorunlu), e-posta (zorunlu), telefon (zorunlu), kullanıcı kimlikleri (zorunlu), adres (yalnızca fatura, isteğe bağlı).
- Fotoğraflar (isteğe bağlı), mesajlar › uygulama içi mesajlar (isteğe bağlı), diğer kullanıcı içeriği: talepler ve garaj (isteğe bağlı).
- Uygulama etkinliği › diğer kullanıcı tarafından oluşturulan içerik: yıldız ve şikâyetler (isteğe bağlı).
- Cihaz veya diğer kimlikler: bildirim anahtarı ve kurulum kimliği (zorunlu; hile önleme ve bildirim).
- Finansal bilgi › satın alma geçmişi (isteğe bağlı).

Hesap silme adresi (Google zorunlu tutar): https://rengarenksite.com/ayarlar (giriş yapıp Hesap › Hesabı kapat). Yalnızca
verilerin bir kısmını silme: Ayarlar › Gizlilik › Kişisel verilerim (KVKK başvurusu).

## 5. Yaş derecelendirmesi

Ankette şöyle yanıtla (ikisinde de): şiddet, cinsellik, kumar, alkol, uyuşturucu **yok**; **kullanıcılar arası iletişim
var** (mesajlaşma; engelleme, şikâyet ve moderasyon var); **kullanıcı tarafından oluşturulan içerik var**; sınırsız web
erişimi **yok**; konum paylaşımı **yok**; dijital satın alma **yok** (RevenueCat gelene kadar). Sonuç mağazanın
anketinden çıkar; yazılmaz, elle seçilmez.

## 6. İnceleme notları (App Review / Google)

- **Deneme hesabı:** inceleme için hazır bir hesap gerekir (üyelik şu an bakımla kapalı ve telefon kodu WhatsApp'tan
  gidiyor). Göndermeden önce Claude canlıda bir inceleme hesabı açar; e-posta ve şifre buraya değil, mağaza formuna
  yazılır.
- Apple için not metni:

  > Rengarenksite is a reverse marketplace for vehicles: buyers publish what they are looking for, and dealers or
  > private sellers who have a matching vehicle contact them. The platform does not sell vehicles. Please sign in with
  > the demo account below. Dealer features (portfolio, matches) are available under "Galeri paneli" for dealer
  > accounts. Sign in with Apple is offered alongside Google sign-in. Account deletion: Hesabım › Kişisel verilerim ›
  > Hesabı kapat.

- Galeri aboneliği uygulamada satılmıyor; Apple sorarsa yanıt Karar 38'de.

## 7. Görseller (bekliyor)

| Mağaza | Gerekli |
| --- | --- |
| App Store | iPhone 6,9" ekran görüntüleri (1320 × 2868), en az 3, en çok 10. iPad desteği kapalı (`supportsTablet: false`), iPad görüntüsü gerekmez |
| Google Play | Telefon ekran görüntüleri (en az 2, en çok 8; 16:9 ya da 9:16), öne çıkan görsel 1024 × 500, simge 512 × 512 |

Önerilen sıra: ana sayfa (vitrin), talep oluşturma (araç seçimi), talep sayfası, mesajlaşma, Garajım, galeri
paneli (eşleşmeler). Görsellerde logo yazısı "rengarenksite" (marka kuralı). Görüntüler test APK'sıyla gerçek
telefondan ya da öykünücüden alınır; gerçek kişi verisi görünmez (demo veri).
