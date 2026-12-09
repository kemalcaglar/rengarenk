# Belgeler

Bu klasördeki dosyalar, Claude'da tutulan ürün kapsam dokümanının ve tasarımların kopyasıdır; iki taraf en son
7 Aralık 2026'da eşitlendi. Amaç, IDE içinde çalışırken her şeyin depoda okunabilir olmasıdır.

- Ürün kapsam dokümanı (asıl kaynak, 7 sekme): https://claude.ai/artifact/RMkAC6ibrZAduxGnkhdLNK
- Tasarımlar (canlı tuval): https://claude.ai/artifact/RyR9zdEhL6JcTHgL5tDS72
- PDF (v0.59, 71 sayfa, ekran görüntüleriyle): depo kökündeki `Rengarenk_Urun_Kapsam_Dokumani_v0.59.pdf`
  (git'e eklenmez, yalnızca bu bilgisayarda durur)

**Güncel durum, kalan işler, mobil test ve demo giriş bilgileri:** [`DURUM-VE-TEST.md`](DURUM-VE-TEST.md).
**Canlıya geçmeden önce yapılacaklar ve nasıl yapılacakları:** [`CANLIYA-GECIS.md`](CANLIYA-GECIS.md).
**Bugünden açılışa sırayla yapılacaklar ve maliyetleri:** [`YAPILACAKLAR.md`](YAPILACAKLAR.md).
**Devlete, kurumlara ve hizmetlere ödenecek ücretler:** [`UCRETLER-VE-GIDERLER.md`](UCRETLER-VE-GIDERLER.md).
**Galeriyi test sunucusunda baştan sona deneme:** [`GALERI-TEST-REHBERI.md`](GALERI-TEST-REHBERI.md).
**Garajım'ı test sunucusunda deneme:** [`GARAJ-TEST-REHBERI.md`](GARAJ-TEST-REHBERI.md).
**EİDS (e-Devlet ile ilan doğrulama) başvurusu ve entegrasyonu:** [`EIDS-REHBERI.md`](EIDS-REHBERI.md).

## kapsam/

| Dosya | İçerik |
| --- | --- |
| `01-urun-kapsami.md` | Ürün özeti ve 64 karar (Karar 01–64), açık konular |
| `02-teknik-tasarim.md` | Teknik kararlar T01–T14, tek geliştirici için sadeleştirme, veri modeli, eşleştirme skoru, iade güvencesi, bildirim, yapay zekâ, güvenlik |
| `03-gelistirme-plani.md` | 31 sprintlik plan, aşamalar, dış işlerin son tarihleri, riskler, sprint listeleri |
| `04-kategori-semalari.md` | 14 vasıta kategorisinin alanları, katalog kaynakları, eşleşme kuralları |
| `05-kullanici-akislari.md` | Ana akışlar ve ekran listesi |
| `06-yasal-metin-taslaklari.md` | Avukat incelemesi için yasal metin taslakları |

Kopyalanmayan sekme: **Yazışma taslakları** (TSB, sağlayıcılar vb. ile yazışmalar). Yalnızca
Claude dokümanında durur.

**Çelişki olursa:** altyapıyla ilgili konularda `02-teknik-tasarim.md` (sürüm 0.2) geçerlidir.
`01-urun-kapsami.md` içindeki Karar 16'nın tablosu sadeleştirmeden önce yazıldı ve RabbitMQ ile
Kubernetes'ten söz eder; kararın altındaki "Uygulamadaki durum" notu bugünkü yapıyı verir: pg-boss
(PostgreSQL kuyruğu), AWS Lightsail'de tek sunucuda Docker Compose ve SeaweedFS. Büyüme eşikleri aşılınca
tablodaki yapıya geçilir.

**Güncelleme:** bir ürün kararı değişirse önce sahibine sorulur, sonra hem bu kopya hem Claude
dokümanı güncellenir. İkisi ayrışırsa Claude dokümanı esas alınır. Tek istisna geliştirme planı: Claude
dokümanında yalnızca özet tablolar ve Sprint 1–6 durur; Sprint 7–30'un madde listesi yalnızca
`kapsam/03-gelistirme-plani.md` içindedir.

## tasarim/

`*.dc.html` dosyaları Claude tasarım tuvalinin kaynaklarıdır; ekranları kodlarken renk, boşluk,
yazı boyutu ve yerleşim için başvuru olarak kullanılır. Biçim:

- Her dosya bir ekran (tuvalde bir pano). Pano adları ve boyutları `canvas.json` içinde.
- Stiller satır içi yazılıdır (`style="..."`); yazı tipi Plus Jakarta Sans.
- `<x-dc>`, `<helmet>`, `sc-for`, `sc-if` tasarım aracının şablon etiketleridir. Dosyalar
  tarayıcıda tek başına doğru görünmez; görmek için yukarıdaki tasarım bağlantısı veya PDF kullanılır.
- Renkler kodda `packages/shared/src/tokens.ts` içinde tanımlıdır (ana renk #5B8CFF; pembe
  #FF6FB5, sarı #FFC84A, yeşil #3DD68C).

| Dosya | Ekran |
| --- | --- |
| Main, Mobil | Talep detayı · web, mobil (onaylanan referans tasarım) |
| Anasayfa, AnasayfaMobil | Ana sayfa (vitrin: web 6 sütun, mobil 3 sütun; mobilde kategori menüsü) |
| Sihirbaz, SihirbazMobil, SihirbazMobilAkis | Talep oluşturma sihirbazı |
| Liste, ListeMobil | Talep listesi |
| Mesajlar, MesajMobil, MesajlarMobil | Mesajlar, sohbet, yıldız verme |
| Taleplerim, TaleplerimMobil | Taleplerim |
| Haklarim, HaklarimMobil | Haklarım ve ödeme |
| Favoriler | Favoriler ve kayıtlı aramalar |
| Giris, GirisMobil | Giriş ve üyelik |
| Basvuru, BasvuruMobil | Kurumsal hesap başvurusu |
| GaleriPanel, GaleriMobil | Galeri paneli |
| GaleriProfil, GaleriProfilMobil, PortfoyArac | Galeri profili ve portföy aracı |
| Ayarlar, HesapMobil | Ayarlar, hesabım, KVKK |
| Yardim | Yardım merkezi |
| Yonetim, YonetimEkip, YonetimRapor, YonetimIcerik, YonetimKampanya, YonetimPazar, YonetimSistem | Yönetim konsolu |
| Garaj, GarajMobil, AracEkle, AracEkleMobil, GarajIlet, Takas | Garajım, garaja araç ekleme, garajdan iletme, takaslı talep (Karar 60–64) |
| Paletler | Renk paleti seçenekleri |
