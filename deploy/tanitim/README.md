# Tanıtım sitesi

Canlı sistem açılana kadar rengarenksite.com'da duran tanıtım sitesi (AWS Activate ve iyzico başvuruları "çalışan şirket
web sitesi" ister). Çerez, form, sayaç ve dış istek yok; yazı tipi sayfayla birlikte sunulur (Plus Jakarta Sans, OFL).
Renkler ve logo `docs/tasarim/Anasayfa.dc.html` ve `packages/shared/src/tokens.ts` ile aynı.

## iyzico web sitesi ölçütleri (8 Aralık 2026)

| Ölçüt                                         | Nerede                                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Hakkımızda sayfası                            | `hakkimizda.html`                                                                                            |
| SSL sertifikası                               | cPanel › SSL/TLS Status (AutoSSL)                                                                            |
| Teslimat ve iade şartları                     | `teslimat-ve-iade.html` (yasal metinlerin 10. bölümü)                                                        |
| Gizlilik sözleşmesi                           | `gizlilik.html` (KVKK aydınlatma metni ve çerez politikası)                                                  |
| Mesafeli satış sözleşmesi                     | `mesafeli-satis-sozlesmesi.html` ve `on-bilgilendirme.html`                                                  |
| Visa, Mastercard ve "iyzico ile Öde" logoları | her sayfanın alt bilgisinde iyzico'nun logo bandı (`kaynak/odeme/`, iyzico logo paketinden, değiştirilmeden) |

## Yapı

- `kaynak/sayfalar/`: ana sayfa ve Hakkımızda (elle yazılır). `kaynak/sablon.html`: ortak üst ve alt bilgi.
- `kaynak/gorseller/`: uygulamanın ekran görüntüleri (yerel ortamda demo veriyle çekildi; kişi ve galeri adları
  uydurmadır). Yenilerken yalnızca demo veri kullan, test sunucusundaki gerçek kişiler görünmesin.
- Yasal sayfalar şirket bilgisi içerdiği için depoda tutulmaz: `yap.py` gizli klasördeki dolu yasal metinden üretir
  (`docs/kapsam/06-yasal-metin-taslaklari.md` ile aynı biçim). Yasal metin değişince siteyi yeniden üret ve yükle;
  konsoldaki yayın sürümüyle aynı kalsın.

## Üretme

```powershell
python deploy/tanitim/yap.py "C:\Users\kemal\Desktop\Rengarenk Proje Harici\gizli\yasal-metinler-dolu.md" "C:\Users\kemal\Desktop\Rengarenk Proje Harici\tanitim"
```

Çıktı: `tanitim\site\` (yüklenecek dosyalar) ve `tanitim\rengarenksite-tanitim.zip`.

## Yükleme (Güzel Hosting, cPanel)

1. cPanel › Dosya Yöneticisi › `public_html`. Eski `index.html` ve `fonts/` dışındaki eski dosyaları silmen gerekmez;
   paket aynı adları üzerine yazar.
2. `rengarenksite-tanitim.zip`'i yükle, "Extract" ile `public_html` içine aç.
3. cPanel › SSL/TLS Status (AutoSSL): rengarenksite.com ve www için sertifika "aktif" olmalı.
4. Tarayıcıda https://rengarenksite.com, https://rengarenksite.com/teslimat-ve-iade.html ve alt bilgideki logolar
   kontrol edilir.

Canlı sistem gelince alan adı yeni sunucuya yönlendirilir ve bu site kalkar; uygulamanın sitesinde aynı sayfalar var
(`/hakkimizda`, `/teslimat-ve-iade`, `/gizlilik`, `/mesafeli-sozlesme`) ve alt bilgide aynı logo bandı.
