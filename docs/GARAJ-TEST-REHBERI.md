# Garajım'ı test etme rehberi

7 Aralık 2026. Garajım (Karar 60–64) test sunucusunda (`beta.rengarenksite.com`) açık. Bu rehber
web üzerinden baştan sona denemeyi anlatır. Her bölümün sonunda "Beklenen" satırı var; farklı bir şey görürsen ekran
görüntüsüyle Claude'a söyle.

## 1. Test sunucusunda Garajım nasıl çalışıyor

| Parça | Test sunucusunda |
| --- | --- |
| Özellik anahtarı `garaj` | Açık (herkese). Konsol › Özellik anahtarları ve bakım'dan kapatılabilir; kapanınca menüden kaybolur, uçlar kapanır |
| e-Devlet doğrulaması (EİDS) | **Sahte.** Önce kimlik: "e-Devlet ile doğrula" sahte e-Devlet sayfasını açar (`/gelistirme/eids`). Sonra plaka: son rakam **0** ise yetki yok, **9** ise "e-Devlet doğrulamasına şu an ulaşılamıyor", diğerleri hemen doğrulanır |
| Ek garaj yeri ödemesi | Web'de sahte ödeme sayfası (kart istemez, para hareketi ve fatura yok). Mobilde mağaza ödemesi kapalı |
| Bildirimler | Uygulama içi (zil) ve e-posta. Garaj bildirimleri WhatsApp'tan gitmez |
| Hatırlatmalar | Her sabah 09.00'dan sonra bir kez çalışır (anında görülmez, bkz. bölüm 8) |

Canlıda EİDS erişimi Ticaret Bakanlığı'ndan gelene kadar `garaj` kapalı kalacak (Canlıya geçiş listesi).

## 2. Hazırlık listesi

- [ ] **Bağlantı:** sunucuya yalnızca izinli IP adreslerinden girilir. Başka bir ağdan deneyeceksen IP adresini Claude'a söyle.
- [ ] **İki kullanıcı hesabı** (ayrı telefon ve e-posta; e-posta gerçekten gider, `adin+a@gmail.com` gibi sana ait adresler kullan):
  - **A: Satıcı.** Garajına araç ekler, talebe iletir.
  - **B: Alıcı.** Talep açar; takas denemesinde kendi garajındaki aracı takasa koyar.
  - Üyelikte kod WhatsApp'tan gelir; numara WhatsApp'ta yoksa kod ekranda görünür.
- [ ] **T.C. kimlik numarası sorulmaz.** Kimlik e-Devlet girişinden gelir (test sunucusunda sahte sayfa).
- [ ] **Deneme plakaları:** `34 TST 101` (doğrulanır), `34 TST 100` (yetki yok), `34 TST 109` (Bakanlığa ulaşılamadı).
  Aynı plaka aynı kişinin garajında iki kez doğrulanamaz.
- [ ] **Fotoğraflar:** araç başına en az 4, en çok 20; JPG, PNG ya da WEBP, her biri en çok 8 MB. Plakanın göründüğü
  fotoğraf kullanma (otomatik bulanıklaştırma yok).
- [ ] **İsteğe bağlı ekspertiz:** PDF ya da fotoğraf, en çok 10 MB.
- [ ] **Konsol hesabın:** `kemal.caglar@rengarenksite.com` (garaj özetini kullanıcı kartında görmek için).

## 3. Garaja ilk aracı ekle (A)

1. A ile gir. Sağ üstte **Hesabım › Garajım**'a tıkla (telefonda ☰ çekmecesinde).
2. Boş garaj ekranında **Araç ekle**.
3. **Araç:** kategori Otomobil, marka/seri/model (ör. Renault Clio), yıl, kilometre, yakıt, vites, renk.
4. **Durum:** boya şemasında birkaç parçayı "lokal boya" yap, tramer tutarı, araç hakkında not; aracın bulunduğu il ve ilçe.
5. **Fotoğraf ve ekspertiz:** en az 4 fotoğraf yükle; birini kapak yap, birini sil. İstersen ekspertiz raporu ekle.
6. **Fiyat ve bildirim:** beklenen fiyat (yalnızca sen görürsün), "Alıcı çıkarsa haber ver" açık; muayene, trafik
   sigortası ve kasko bitiş tarihleri.
7. **e-Devlet doğrulaması:** şimdilik **Sonra doğrularım**.

**Beklenen:** Garajım'da araç kartı; rozet "Doğrulanmadı", "Garaj yeri 1/1", tarihlerin yanında kalan gün sayısı.

## 4. Garaj dolu ve ek garaj yeri (A)

1. Garajım'da yeniden **Araç ekle**.
2. **Beklenen:** "Garajın dolu" penceresi, ek garaj yeri **149 TL · 12 ay**.
3. Satın al → sahte ödeme sayfasında **Başarılı**.
4. Garajım'a dön. **Beklenen:** "Garaj yeri 1/2", ek yerin bitiş tarihi (bugünden 12 ay sonra). Haklarım ›
   geçmişte "Ek garaj yeri · 12 ay".
5. İkinci aracı ekle (farklı marka, ör. Fiat Egea). **Beklenen:** "Garaj yeri 2/2".

## 5. e-Devlet doğrulaması (A)

1. İlk aracın kartında **e-Devlet ile doğrula**.
2. Adımdaki **e-Devlet ile doğrula** düğmesi sahte e-Devlet sayfasını açar. Önce "Süresi dolmuş yetki kodu (TB-0002)"u
   seç. **Beklenen:** "e-Devlet doğrulamasının süresi doldu; yeniden başlat" uyarısı; plaka alanı çıkmaz.
3. Yeniden **e-Devlet ile doğrula** › "Giriş yap (doğrulama başarılı)". **Beklenen:** aynı adıma dönülür, "e-Devlet ile
   doğrulandı · DENEME KULLANICI · … tarihine kadar geçerli" (bir yıl sonra); plaka alanı açılır. Mobilde sayfa uygulama içi
   tarayıcıda açılır ve kendiliğinden kapanır.
4. Plakayı `34 TST 100` yaz, **Plakayla doğrula**. **Beklenen:** "Doğrulanamadı" ve "e-Devlet'te ilan yetkisi
   bulunamadı" açıklaması.
5. Yeniden dene: `34 TST 101`. **Beklenen:** hemen "e-Devlet ile doğrulandı" rozeti, EİDS kaydındaki marka, model ve
   yıl; zilde "Aracın e-Devlet ile doğrulandı" bildirimi. Bundan sonra aracın yılı değiştirilemez.
6. İkinci araçta `34 TST 109` dene. **Beklenen:** "e-Devlet doğrulamasına şu an ulaşılamıyor" uyarısı; araç doğrulanmamış kalır,
   sonra yeniden denenebilir.

## 6. Alıcı talep açar: "alıcı var" ve talip olanlar (B → A)

1. B ile gir, **Talep oluştur**: A'nın doğrulanmış aracıyla **aynı kategori, marka ve seri**; aracın yılını ve
   kilometresini kapsayan aralık; konum A'nın aracıyla **aynı il**. Bütçe 5. adımda (Konum ve iletişim) açıklamanın
   altında, "Takas yok" seçildikten sonra sorulur: A'nın beklenen fiyatına en çok ±200.000 TL uzak olsun.
2. Talebi yayına al.
3. Birkaç saniye sonra A ile gir. **Beklenen:**
   - Zilde "Aracına uyan bir alıcı var" (ve e-posta).
   - Garajım'da aracın kartında "1 talip", bütçe aralığı; **Talip olanlar** listesinde B'nin talebi.
4. Aynı hafta içinde bu bildirim kişi başına en çok 3 kez gelir; aynı talep için bir kez.

## 7. Garajımdan ilet (A → B)

1. A ile B'nin talep sayfasını aç (Talip olanlar listesinden ya da Talepler'den).
2. Sağ sütunda **Garajımdan ilet** kutusunda uyan aracın görünür. Doğrulanmamış araç "Doğrula" ister.
3. **İlet**: kısa mesaj yaz, "Beklenen fiyatımı göster" işaretle, gönder.
4. **Beklenen:** bir ilk mesaj hakkı düşer; aynı aracı aynı talebe ikinci kez iletemezsin.
5. B ile **Mesajlarım**'ı aç. **Beklenen:** "Bireysel satıcının aracı" kartı: fotoğraflar (oklarla gezilir), özet,
   boya bilgisi, doğrulandı rozeti, beklenen fiyat, ekspertiz bağlantısı. Plaka hiçbir yerde yok.
6. A garajında aracı **Sattım / garajdan çıkar** yapsın. B'nin sohbetinde **Beklenen:** "Bu araç artık satışta değil".

## 8. Takaslı talep (B)

1. B kendi garajına bir araç eklesin ve `34 TST 202` ile doğrulasın.
2. B yeni talep oluştursun; "Konum ve iletişim" adımında açıklamanın altında takas için **Garajımdan araç vereceğim**,
   aracını seç, üstüne nakit yaz (ör. 150.000 TL). **Bütçe sorulmaz**; "Toplam bütçe: Clio 2021 + 150.000 TL" görünür.
   Aracın garajda beklenen fiyatı yoksa burada yazılır (araca da kaydedilir). Yayına al.
3. **Beklenen:**
   - Talep sayfasında takas kartı: araç fotoğrafları, özet, boya, "+ 150.000 TL nakit". Beklenen fiyatı yalnızca B görür.
   - Bütçe kutusunda sayı yerine "Takas aracı + 150.000 TL" (A ile bak; B kendi talebinde iç bütçeyi görür).
   - **Talepler** listesinde "Takaslı" süzgeci bu talebi getirir; kartta "Takas: <araç> <yıl>" ve "Takas aracı + 150.000 TL".
4. Doğrulanmamış araç takas listesinde seçilemez.
5. B o aracı garajından çıkarsın. **Beklenen:** talep takassız sürer, takas kartı kaybolur.

## 9. Hatırlatmalar ve beklemeye düşme (kendiliğinden)

- **Muayene/sigorta:** bir aracın muayene tarihini bugünden **5 gün** sonraya, kaskosunu **20 gün** sonraya ayarla.
  Ertesi sabah 09.00'dan sonra iki bildirim gelmeli ("7 gün" ve "30 gün" eşiği). Ertesi gün aynı hatırlatma tekrar gelmez.
- **Ek garaj yerinin bitişi:** 12 ay sonra gerçekleşir, test sunucusunda beklenemez. Otomatik testte denendi: süre
  dolunca en eski araç etkin kalır, fazlası **Beklemede** olur (silinmez), takasa konduysa talep takassız sürer.
  Beklemedeki aracı **Etkin yap** ile seçebilirsin.

## 10. Konsolda

- Kullanıcılar ve galeriler › A'nın kartı: sayılarda "Garaj: 2 araç · 1 doğrulandı". Plaka ve kimlik no konsolda görünmez.
- Pazar › Talepler ve portföy › **Garaj araçları** sekmesi: A'nın aracını bul, adına tıklayınca ayrıntı ve fotoğraflar
  açılır. "Yayından kaldır" (gerekçe yaz, "Kullanıcıya bildir" işaretli) → A'nın Garajım ekranında araç "Rengarenksite
  ekibi beklemeye aldı" notuyla görünür, "Etkin yap" yerine "Destek ekibine yaz" çıkar. "Yayına al" ile geri gelir (garajda
  yer varsa etkin olur).
- Sistem › Özellik anahtarları ve bakım: `garaj` açık. Kapatıp web'i yenile: Hesabım'da Garajım kaybolmalı, Haklarım'da ek garaj
  yeri görünmemeli. Sonra yeniden aç.

## 11. Mobil uygulama

Mobil Garajım ekranları (Garajım, araç ekleme, talep sayfasında ilet ve takas kartı, sohbette garaj kartı) kodda hazır
ama telefondaki test uygulaması (APK) eski sürüm. Görmek için iki yol:
- **Yeni APK derlemesi** (EAS, Aralık hakkı: Android 0/15 kullanıldı). Claude senin onayınla başlatır.
- **Expo Go** ile aynı Wi-Fi'da (`docs/DURUM-VE-TEST.md` › 8.1).

Mobilde ek garaj yeri mağaza ödemesiyle alınır; test sunucusunda mağaza ödemesi kapalı olduğu için satın almayı web'de dene.

## 12. Bilinen farklar (tasarımdan bilinçli sapmalar)

- Fotoğraflarda plaka otomatik bulanıklaştırılmaz; kullanıcıya "Fotoğraflarda plakan görünmesin" denir.
- Bildirim kanalları araç eklemede sorulmaz; Ayarlar'daki tercihler geçerlidir.
- Web'de araç kaydı 2. adımın sonunda oluşur; mobilde 1. adımın sonunda.
- e-Devlet kimliği hesap başına bir kez alınır ve bir yıl geçerlidir; süre dolunca "e-Devlet ile doğrula" yeniden çıkar
  (ayrı hatırlatma bildirimi yok).
- "Takaslı" süzgeci eski "takasa açığım" taleplerini de getirir.

## 13. Sorun olursa

- Garajım menüde yoksa: sayfayı yenile (anahtar bir dakikaya kadar önbellekte kalır).
- "Garajım henüz açık değil": anahtar kapalı.
- Fotoğraf açılmıyorsa: bağlantılar 7 gün geçerlidir; sayfayı yenile.
- Hata mesajını ve saatini Claude'a yaz; sunucu günlüklerinden bakar.
