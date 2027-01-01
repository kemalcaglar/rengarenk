# Yazım dili: müşteriye nasıl yazarız

Sahip kararı (1 Ocak 2027): "Karşımızdaki kişiler arkadaşımız değil, müşterimiz." Kullanıcının gördüğü her metin
(web, mobil uygulama, e-posta, bildirim, WhatsApp önizlemesi, hata mesajı, yapay zekânın kullanıcıya yazdığı yanıt,
mağaza metinleri, yasal metinler) bu kurallarla yazılır. Yönetim konsolu yalnızca çalışanlara açık olduğu için iç
dilinde kalır; ama konsoldan müşteriye giden her metin (hazır yanıt, şablon, bildirim, moderasyon kararı) bu kurala uyar.

## Kurallar

1. **Hitap her zaman "siz".** "sen", "sana", "seni", "-ın/-in" iyelikleri ve "-sın/-sin" çekimleri müşteri metninde
   yoktur. "Aracını" → "Aracınızı", "gönderemezsin" → "gönderemezsiniz", "Galeri misin?" → "Galeri misiniz?".
2. **Cümle içinde çıplak emir yok.** Açıklama ve uyarılarda emir yerine bilgi ya da olanak verilir:
   - "Numaranı doğrula." → "Numaranızı doğrulamanız gerekiyor." ya da "Numaranızı doğrulayın." (yalnızca tek adımlık,
     açık bir yönlendirmede)
   - "Aşağıdan seç." → "Aşağıdan seçebilirsiniz."
   - "Fotoğraf ekle, alıcılar daha çok ilgilenir." → "Fotoğraf eklerseniz alıcıların ilgisi artar."
   Tek başına yönlendirme gerekiyorsa kibar emir kipi (-in/-ın/-un/-ün): "Lütfen tekrar deneyin.", "Kodu girin."
3. **Düğme, sekme, menü ve bağlantı etiketleri kısa kalır.** Türk ilan sitelerindeki yerleşik biçim: "Araç ekle",
   "Talep oluştur", "Giriş yap", "Kaydet", "Mesaj gönder", "Favorilere ekle". Bunlar değişmez. Etikette iyelik varsa
   iyeliksiz kısa biçime çevrilir: "Aracını seç" → "Araç seç", "Talebini yaz" → "Talep yaz". Etiket uzamaz; dar
   ekranda kayma olmaması için mümkünse aynı ya da daha kısa kalır.
4. **Hata mesajı suçlamaz, ne olduğunu ve ne yapılabileceğini söyler.** "Yanlış kod girdin" → "Girilen kod hatalı.
   Lütfen tekrar deneyin." "Bunu yapamazsın" → "Bu işlem için yetkiniz bulunmuyor."
5. **Samimi ve argo ifade yok.** "Hadi", "haydi", "süper", "harika!", "merak etme", "dert etme", "kafana takma",
   "bak", ünlem yağmuru yok. Ünlem işareti yalnızca gerçekten gerekiyorsa ve bir tane.
6. **Kurum "biz" ya da "Rengarenksite" diye konuşur.** "Ekibimiz inceliyor", "Rengarenksite ekibi kaldırdı".
   "Sayın" yalnızca e-posta selamlamasında ve adla birlikte ("Sayın Ayşe Yılmaz,"); arayüzde kullanılmaz.
7. **Soru kipleri edilgen ya da "siz"li.** "Talep kapatılsın mı?" (olduğu gibi kalabilir), "Emin misin?" →
   "Emin misiniz?", "Neden çıkarıyorsun?" → "Aracı neden çıkarıyorsunuz?".
8. **Sloganlar da "siz".** "Satıcılar sana yazsın" → "Satıcılar size yazsın". "Alıcılar seni bekliyor" → "Alıcılar
   sizi bekliyor".
9. **Seçenek yazıları** kişinin ağzından kısa kalabilir: "Sen seç" → "Kendim seçeceğim", "Fark etmez" kalır.
10. **Türkçe ekler doğru kalır:** marka "Rengarenksite'nin, 'de, 'ye". Kişi adı `adBuyut` ile.

## Yasal metinler

Yasal metinler (kullanım koşulları, KVKK aydınlatma, ön bilgilendirme, mesafeli satış, çerez, teslimat ve iade,
künye vb.) Türk ilan sitelerindeki resmî dille yazılır: sözleşmelerde taraflar üçüncü kişiyle ("Kullanıcı", "Üye",
"Galeri", "Rengarenksite"), aydınlatma ve bilgilendirme metinlerinde "siz" ("kişisel verileriniz", "talebiniz
üzerine"). Anlam, süre, hak, oran ve yükümlülük değişmez; yalnızca dil resmîleşir. Başka sitenin metni kopyalanmaz.

## Değişmeyenler

- Kodda anahtar ya da karşılaştırma değeri olarak kullanılan metinler (ör. seçenek değerleri, `'Fark etmez'` gibi
  sabitler, olay adları) yalnızca görüntüsü değişecekse ve kod buna göre güncellenirse değişir.
- Yönetim konsolunun iç metinleri, kod yorumları, test adları, günlük iletileri.
- Uygulanmış göçler.
