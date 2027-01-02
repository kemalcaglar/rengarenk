# Rengarenk · Durum, kalan işler ve test rehberi

Son güncelleme: 14 Aralık 2026. Bu dosya projenin nerede olduğunu, biten ve kalan işleri, alınan kararları, kalan işlerin
nasıl yapılacağını, yerelde ve telefonda nasıl test edileceğini ve demo giriş bilgilerini tek yerde toplar. Ayrıntılı
kararlar `docs/kapsam/01-urun-kapsami.md` (Karar 01–64), teknik tasarım `02-teknik-tasarim.md`, sprint sprint iş listesi
`03-gelistirme-plani.md` içindedir.

> **Giriş bilgileri yalnızca yerel geliştirme ortamı içindir.** Telefon kodları yerelde ekranda görünür; konsoldaki sahte
> Google girişi canlıda kapalıdır. Bu hesaplar canlı sisteme taşınmaz.

---

## İçindekiler

1. [Kısa durum](#1-kısa-durum)
2. [Biten işler](#2-biten-işler)
3. [Alınan notlar ve sahip kararları](#3-alınan-notlar-ve-sahip-kararları)
4. [Kalan işler](#4-kalan-işler)
5. [Kalan işleri nasıl yapmalıyız (önerilen sıra)](#5-kalan-işleri-nasıl-yapmalıyız-önerilen-sıra)
6. [Claude'un yardımcı olabileceği işler](#6-claudeun-yardımcı-olabileceği-işler)
7. [Yerel ortamı çalıştırma](#7-yerel-ortamı-çalıştırma)
8. [Mobil uygulamayı telefonda canlı test etme](#8-mobil-uygulamayı-telefonda-canlı-test-etme)
9. [Demo veri ve giriş bilgileri](#9-demo-veri-ve-giriş-bilgileri)
10. [Rol rol deneme senaryoları](#10-rol-rol-deneme-senaryoları)
11. [Sorun giderme](#11-sorun-giderme)

---

## 1. Kısa durum

| | |
| --- | --- |
| Aşama | Aşama 0–9'un kodu bitti (planda lansman 14 Ocak 2028; kod tarafı plandan çok önde) |
| Sunucu | AWS Frankfurt'ta kapalı test sunucusu `rengarenk-1` çalışıyor (`beta.rengarenksite.com`, yalnızca izinli IP adresleri; sürüm `test-442e2cf`). Açılıştan önce bu sunucu canlı olur (Karar 37) |
| Sıradaki büyük adım | Yedek, izleme, sırların şifrelenmesi (SOPS) ve dış hesaplar. Açılış listesi: `docs/CANLIYA-GECIS.md` |
| Bekleyen | Dış hesaplar ve sözleşmeler (WhatsApp/Meta, AWS ile KVKK standart sözleşmesi, Apple/Google Play, PayTR, e-Arşiv, EİDS, İYS kaydı, avukat, EEA; TSB izni gerekmedi) |
| Testler | API 273, ortak paket 171, katalog 5 test (14 Aralık 2026: eski katalog testleri kodla birlikte kaldırıldı); hepsi geçiyor. Lint ve tür denetimi temiz |
| Depo | `main` dalı GitHub'da (kemalcaglar/rengarenk). İmajlar sunucuda derlenir (`deploy.yml` kullanılmaz); her `git push` ve kurulum sahip onayıyla |
| Plan dosyası | `docs/kapsam/03-gelistirme-plani.md`: 250'den fazla madde işaretli |

Kısaca: ürünün bütün ekranları ve iş kuralları web, mobil, API ve yönetim konsolunda yazıldı ve testli. Test sunucusunda
e-posta (Amazon SES), konsol girişi (Google Workspace), Google ve Apple ile üye girişi, WhatsApp doğrulama kodu (Meta),
push bildirimi (Firebase) ve yapay zekâ (AWS Bedrock, Amazon Nova 2 Lite) gerçek. Ödeme, galeri doğrulaması ve EİDS
sahte sağlayıcıyla (yalnızca kapalı testte izinli); fatura, mağaza, reklam ölçümü, İYS ve SMS kapalı (`none`); hesaplar
açıldıkça gerçeğiyle açılacak. Canlıya çıkmak için asıl eksik dış
hesaplar, sözleşmeler (KVKK standart sözleşmesi, yasal metinler) ve yedek, izleme.

---

## 2. Biten işler

Aşama ve sprint sırasıyla. Her madde API, web, mobil ve gerekiyorsa konsol tarafıyla birlikte bitti.

### Aşama 0–1 · Temel (Sprint 1–4)
- Monorepo (pnpm + Turborepo), yerel ortam (Docker: PostgreSQL, Redis, OpenSearch, SeaweedFS, Mailpit), CI.
- Oturum: 15 dk erişim, 90 gün yenileme jetonu, döndürme, çalınan jeton kullanılırsa bütün oturumların kapanması;
  kaybolan yenileme yanıtı için 2 dk hoşgörü. Giriş 12 Kasım 2026'dan beri e-posta ve şifre, Google ya da Apple ile;
  telefon üyelikte bir kez kodla doğrulanır (Karar 18, Sprint 30).
- Ana ve yedek SMS yönlendirici, İleti Merkezi bağdaştırıcısı, IP hız sınırı. 22 Kasım 2026'dan beri SMS kapalı yedek:
  yalnızca doğrulama kodunun yedeği, kullanıcıya SMS gitmez (sahip kararı).
- İşlem kaydı (yalnızca ekleme), outbox ve pg-boss kuyruğu, hak defteri (yalnızca ekleme), iade kilidi.
- Günlük maskeleri (telefon, kod, jeton, çerez yazılmaz), `/metrics`, GlitchTip bildirimi.
- Yönetim girişi: Google Workspace + zorunlu iki adımlı doğrulama, 30 dk hareketsizlik, kurtarma kodları, yeni cihaz uyarısı.
- İzin matrisi (tasarımdaki "Roller ve yetkiler"den; 7 Aralık 2026'da ilan yönetimi için üç yetki eklendi), her `/staff`
  ucunda yetki denetimi (işaretsiz uç kapalı).
- Dört göz onay motoru: iade, fiyat, toplu gönderim, kupon, kalıcı engel, hesap silme, kategori şeması, yasal metin,
  tasarım değerleri.
- Özellik anahtarları ve bakım modu (tüm site ya da alan bazında), canlı provası (`deploy/prova/`), el kitabı
  `deploy/README.md`.

### Aşama 2 · Katalog ve kategoriler (Sprint 5–7)
> **14 Aralık 2026'dan beri** katalog yalnızca sahibin dosyasından gelir; aşağıdaki TSB, açık veri, ana liste, kasa
> kuşakları, Commons ve galeri fotoğrafı hattı kaldırıldı (`docs/KATALOG-YENI.md`). Kategoriler, şema ve teknik
> özelliklerin elle girilmesi sürüyor.

- Katalog veri modeli ve içe aktarma hattı: TSB (konsoldan yükleme ve otomatik çekme), TSB arşivi (2020'den), eski yıllar
  için vehicle-makes-models (1985–2005) ve kaynaklı yerli klasikler listesi (Şahin, Doğan, Kartal, Murat, Anadol…).
- Kasa kuşakları, Wikidata nesil kodları, makyaj sırası, ad eşleme, VehiclesDB, Veri kaynakları sayfası.
- Nesil fotoğrafları (Commons), galerinin izinli portföy fotoğrafı temsilî görsel olarak (plaka bulanıklaştırma ile).
- 14 kategori ağacı ve sürümlü kategori şeması; şema yayını dört göz onayıyla.
- TSB ayrıştırıcısı doğruluk geçişi (13 Kasım 2026, ayrıştırıcı `2026-11-13`): yakıt (DIZEL, DZL, BLUETEC …), vites (OV,
  AT6/AT8, MT6, MULTIDRIVE …; otomatik ikizi olan tip manuel), kasa (NB, CW, 4 KAPI), makyaj (MCA, FAZ2), elektrikli ve
  hibrit seriler, hafif ticari seriler otomobilden ayrıldı, kısaltmalar büyük harf (XE, RX, ASX). Otomobilde yakıtı bilinmeyen
  tip %6,4'ten %1,9'a indi. Vites (%43 dolu), güç ve kasa TSB adında çoğu zaman yazmaz: teknik özellik adımında tamamlanacak.
- Rengarenk ana listesi (16 Kasım 2026, sahip kararı): otomobil ve SUV'de marka, seri ve yıllar sahibin listesinden
  (91 marka, 1.099 seri, 1970–2026); TSB, yerli liste ve vehicle-makes-models bu serilere bağlanır, yıllar birleşir. TSB'de
  olup listede olmayanlar katalogda kalır, yalnızca dünya geneli listede olanlar gizlenir. Listedeki bütün markalar
  kurallarla bağlandı (alt seri, farklı ad, TSB yazım hatası, başka marka altında yazılan seri). Otomobil ve SUV marka
  seçiminde yalnızca listedeki markalar ve yerli klasikler (Anadol) görünür: eski TSB listelerinde birkaç kaydı olan Aixam
  gibi markalar çıkarıldı (kayıtları durur). "Fiat/Tofaş", "Ford/Otosan", "Chrysler/Jeep" gibi eski yazımlar asıl markaya bağlandı.
- Türkiye'ye özgü motor ve paketler bütün yıllarda (16 Kasım 2026): 2006–2019 TSB listeleri ve "15 model yılından eski
  araçlar" listeleri (2010–2016) İnternet Arşivi'nden alınır; böylece 1950–2005 yıllarında da TSB'nin (Türkiye'de satılmış)
  tipleri görünür. Bir yılda TSB tipi varsa dünya geneli listenin (vehicle-makes-models) o yılki tipleri gösterilmez.
- Teknik özellikler (16 Kasım 2026): ADEME araç onay verisi (Fransa, açık lisans) Türkiye'de satılan tiplerle (TSB) aynı
  marka, seri, yakıt, güç ve yıldan eşleşir; talep sihirbazında model seçilince vites, güç, karma tüketim, CO2, boş ağırlık
  ve Euro normu görünür. 2001–2015 yılları ve güncel liste; 2016–2024 EEA erişimini bekliyor.
- Ayrıntılı teknik özellikler (17 Kasım 2026): vehicle-makes-models motor kayıtlarından 0-100, azami hız, tork, silindir,
  çekiş, kasa, ölçüler, depo, bagaj, şehir içi/dışı tüketim, lastik ve fren; Türkiye'de satılan tiple eşleşir. Teknik özeti
  olan otomobil tipi: 2016 sonrası %1 → %53, 2001–2015 %48 → %76, 2000 öncesi %0 → %32. Talep sayfasında "Açıklama |
  Teknik özellikler" sekmesi. Sihirbazda kasa tipi ve çekiş yalnızca kesin bilindiğinde ve birden çok seçenek varsa sorulur.

### Aşama 3 · Talep (Sprint 8)
- Sihirbaz düzenlemeleri (17 Kasım 2026, sahip isteği): kasa ve makyaj tek seçilir (başka kasa için alternatif), kasa
  seçilince model yılı kasadan gelir, yıl elle girilirse kasa seçilmez; kasaya göre yakıt, vites ve kasa tipi daralır;
  hasar kaydı, motor hacmi ve motor gücü sorulmaz; bütçe tek rakam; sorular yukarıdan aşağı adım adım açılır; her adımın
  tanıtımı üye başına bir kez; açıklamada kalın, italik, renk ve boyut; talep sayfasında açıklama sabit yükseklikte kaydırılır.
- Her talep görselli (17 Kasım 2026, sahip isteği): fotoğraf nesle, kasa kuşağına ya da modele (model geneli) bağlanır; kasa
  yoksa talebin yıllarına uyan neslin fotoğrafı gelir. Fotoğraf yoksa liste, vitrin ve talep sayfasında marka ve model kapağı
  görünür; talep konsolda Entegrasyonlar › Araç görselleri › "Görsel bekleyen talepler" listesine düşer ve katalog
  sorumlusuna uyarı gider. Konsolda Commons'ta kategoriyle aday arama, elle yükleme (kaynak, yazar, lisans zorunlu),
  seçili fotoğrafı değiştirme ve kaldırma, "Araç ara" ile her modelin bütün görsel yerleri. İşçi, görsel bekleyen
  modeller için Commons'ta "Marka Seri" kategorisine kendiliğinden bakar.
- Teknik özellik bildirimi ve elle düzeltme (17 Kasım 2026, sahip isteği): talep sayfasının teknik sekmesinde "Bir değer
  yanlış mı? Bildir"; bildirim konsolda Katalog › Teknik özellikler'e düşer, uyarı gider. Konsolda motor sürümü başına
  değer düzeltme ya da ekleme (yıl aralığıyla); düzeltme hemen görünür, kaldırınca kaynaktaki değer döner.
- Teknik özellik ve donanım girişi (18 Kasım 2026, sahip isteği): konsol Katalog › Teknik özellikler › "Bilgisi eksik
  araçlar" (yayındaki taleplerde geçen ve temel alanı ya da donanımı eksik motor sürümleri, en çok talepte geçen önce) ve
  "Araç ara ve bilgi gir". Düzenleyicide "Metinden doldur": teknik özellik ve donanım metni yapıştırılır, alanlar, üretim
  yılı ve donanım kutusu kendiliğinden dolar, okunamayan satırlar gösterilir. Kayıt bir pakete bağlanabilir (yalnızca o
  paketi seçen talepte uygulanır). Talep sayfasının teknik sekmesinde Genel bölümü (segment, kapı, koltuk), güç ve tork
  devri, şanzıman adı ve Donanım bölümü (web, mobil). Teknik sekmesi talepteki yakıt ve vitese uyar.
  Kayıt yıl, paket ve vitese bağlanır; düzenleyici kaydın uygulanacağı TSB tiplerini adlarıyla listeler, "Düzenle"
  kaydı günceller (eskisi silinmez), "Araç ara ve bilgi gir" Marka → Model → Motor seçimiyle her araca açıktır.
  Talep sayfasında bir motorun manuel ve otomatik tipi ayrı sekmede.
  Test: konsolda bir aracın "Bilgi gir" düğmesi → metni yapıştır → "Metni oku ve doldur" → Kaydet → talep sayfası.
- Teknik tabloda satır gizleme ve ekleme (18 Kasım 2026, sahip isteği): düzenleyicide her satırın "Talep sayfasında
  Göster" işareti (kaldırılınca o araçta, kaydın yıl, paket ve vitesinde gösterilmez; gizlenen satır "bilgisi eksik"
  sayılmaz) ve "Ek satırlar" (bölüm, etiket, değer; yeni bölüm adı da yazılabilir, aynı adlı satırın yerine geçer).
  Metinde tanınmayan "Etiket – Değer" satırları tek tıkla ek satır olur. Talep sayfasının teknik bölümü yeni tasarımda:
  öne çıkan değerler renkli kutularda, bölümler noktalı başlıklı kartlarda (genişte iki sütun), donanım grup kartlarında,
  paketler sekmeli, uzun grup "+N özellik daha" (web, mobil).
- Telefon görünümü (web, 18 Kasım 2026): talep sayfasında kategori kenar çubuğu ve Hesabım sayfalarındaki yatay şerit
  telefonda gizli; Hesabım bağlantıları ☰ çekmecesinde. Galeri paneli menüsü yatay sekme, galeri profilinde boşluk
  kalmaz, talep listesinde bütçe tek satır, büyük araç kapağı yazıları sığar. Sayfalar 360 ve 390 px'te tarandı.
- Talep sayfasında fotoğraf alana kırpılmadan sığar ve tıklanınca tam ekran büyür (web; mobilde dokununca tam ekran).
- Konsol menüsü Katalog'da "Araç görselleri" (görselsiz talep sayısı) ve "Teknik özellikler" (açık bildirim sayısı).
- Kartlarda fiyat tam yazılır (17 Kasım 2026, sahip isteği): "1.000.200 TL", kısaltma ("1 mn TL") yok.
- Talep sihirbazı (web ve mobil), yaşam döngüsü ve süreler, ilk talep ücretsiz (numara ve hesap başına bir kez).
- Liste ve arama (OpenSearch), il/ilçe ve komşu il, talep detayı, favoriler, kayıtlı aramalar.
- Ana sayfa vitrini ve son talepler; giriş yapmamış ziyaretçide de görünür, API'ye ulaşılamazsa yeniden dener.
- Taleplerim istatistikleri (görüntülenme), çerezsiz web analitiği ve arama günlüğü.

### Aşama 4 · Galeri (Sprint 9–10)
- Kurumsal başvuru, beş kontrol (yetki belgesi, vergi, MERSİS, adres, telefon), ajan onayı, 30 gün deneme.
- Galeri ekibi ve davetler (yönetici, satış temsilcisi), galeri paneli ve herkese açık galeri profili.
- Portföy: elle ekleme, fotoğraf (en az 6), ekspertiz, 6 ay / 6.000 km kuralı, EİDS doğrulama (sağlayıcı arayüzü),
  Excel/CSV toplu yükleme, Kurumsal API anahtarı, araç sayfası, araç favorisi, kopya fotoğraf tespiti.

### Aşama 5 · Eşleştirme ve mesajlaşma (Sprint 11–13)
- Eşleştirme motoru ve skor (OpenSearch percolator), "Portföyünüze uyan talepler", konsolda deneme alanı.
- Talebe tek ilk mesaj, ilk mesaj hakları (günlük + ek), sohbet ve anlık iletim (WebSocket), araç kartı, numara paylaşımı,
  engelleme, mesaj gövdesi şifreli, mesaj güvenliği (kapora, IBAN, dış bağlantı).
- Yıldız ve rozetler, hile kuralları, galeri takibi, çalışan başına günlük ilk mesaj sınırı, 1 yıldıza itiraz.

### Aşama 6 · Ödemeler (Sprint 14–16)
- Web ödemeleri (PayTR bağdaştırıcısı + sahte sağlayıcı), haklar ve öne çıkarma (üst sıra, acil, vitrin).
- Galeri abonelikleri: kart saklama, otomatik yenileme, üst pakete geçiş, iptal, askı, pasif paket.
- Mağaza ödemeleri (mobil; sahte sağlayıcı, gerçeği RevenueCat ile), e-Arşiv sağlayıcı arayüzü, konsolda Ödemeler.
- İade akışı (sahip onayıyla): yalnızca öneri; yalnızca Sahip onaylar; yürütme ayrı süreçte (`refund-executor`).
- Ön bilgilendirme formu ve sözleşme PDF'i fatura e-postasında; kuponlar; fiyat listesi ve fiyat deneyleri.

### Aşama 7 · Bildirimler (Sprint 17)
- Olay → tercih ve rıza → kanal sırası → teslim kaydı. Uygulama içi, push (FCM), e-posta (SES), WhatsApp (yalnızca
  kritik; 22 Kasım 2026'da SMS'in yerine, sahip kararı). Kampanya SMS ya da WhatsApp'tan gitmez.
- Ticari iletide onay, haftada 2 sınırı, sessiz saat, tek tıkla ayrılma, İYS olayı, ısınma ve itibar denetimi.
- Konsolda şablonlar (sürümlü), bildirim merkezi, teslim raporu, otomatik akışlar.

### Aşama 8 · Yönetim ve güven (Sprint 18–27)
- Şikâyet ve moderasyon (kuyruk, maskeli kanıt, karar, itiraz, içerik filtreleri, yasaklı kelimeler, askı, kalıcı engel).
- Kullanıcı ve galeri kartı (maskeli iletişim, gerekçeyle açma, uyarı/askı/engel, hak tanımlama, not), kara liste.
- Destek ve yardım merkezi, ilk yanıt süresi, memnuniyet sorusu.
- KVKK: verilerimi indir, KVKK başvuruları, rıza kayıtları, hesap kapatma (anonimleştirme; iade yalnızca öneri),
  saklama ve imha (yarıyıllık, Sahip onayıyla), VERBİS, ihlal kaydı, resmi talepler.
- Yapay zekâ ağ geçidi ve bütçe (istekler her zaman maskeli), Rengarenk Ajanı (durdurma düğmeli), çalışan uyarıları,
  kullanıcı tarafı yapay zekâ (talep asistanı, ilk mesaj taslağı, mesaj güvenliği, toplu yükleme yardımı, destek sohbeti).
- İletişim ve profil ayarları, numara değiştirme, cihaz kara listesi, giriş bağlantısı, galeri müşteri yönetimi.

### Aşama 9 · Büyüme (Sprint 28–29)
- Kontrol paneli (ana ölçü, neden analizi, hedefler), raporlar (huni, harita, gelir, modeller, birim, kohort).
- Kampanyalar ve segmentler, açılış sayfaları, zamanlanmış raporlar (PDF), akış düzenleyicisi, banner ve vitrin,
  ana sayfa düzeni, A/B ve arayüz deneyleri, reklam ölçümü (Meta, Google; onay yoksa yazılmaz).
- Konsolun son dört ekranı: yardım ve yasal metinler (yeniden onay), talepler ve portföy (toplu işlem), sistem sağlığı ve
  yedek, tasarım değerleri.
- Tasarım değerleri: 14 renk (palet, renkli zemin üstündeki yazı, metin ve yüzeyler), 70 Türkçe destekli yazı tipi,
  oranlı köşeler (0 seçilince hepsi kalkar), mevsimsel temalar; web, mobil ve e-postaya uygulanır.
- Web düzeltmeleri: Hesabım açılır menüsü ve çıkış, oturumun bazen düşmesi, ana sayfa kategori bağlantısı.

### Sprint 30 ve canlıya hazırlık (12–22 Kasım 2026)
- Üyelik ve giriş (Karar 18, 50): Üye ol ve Giriş yap ayrı; giriş e-posta ve şifre, Google ya da Apple ile. Telefon
  yalnızca üyelikte, numara değiştirirken ve hassas işlemlerde kodla doğrulanır; şifremi unuttum, e-posta doğrulama.
- AWS Frankfurt'ta kapalı test sunucusu (Lightsail, `rengarenk-1`): imajlar sunucuda derlenir, katalog ve ayarlar
  yereldeki veritabanından taşındı (`deploy/veri-aktar.py`, kullanıcı verisi taşınmaz).
- Amazon SES: alan adı ve gönderen alt alan adları doğrulandı, işlemsel ve ticari ayrı yapılandırma kümesi, üretim
  erişimi (günde 50.000 e-posta).
- Konsol girişi Google Workspace ile, Google ile üye girişi yayında. Yapay zekâ bağdaştırıcısı AWS Bedrock (kapalı, KVKK).
- İYS elle (entegratör yok): izinler kanal başına kaydedilir, konsoldan İYS'nin resmî CSV biçiminde (dosya başına 50)
  indirilir; ticari e-posta yalnızca İYS'ye yüklenmiş onaya gider. Üyelikte ve galeri başvurusunda ticari ileti onayı
  kanal kanal (e-posta, bildirim).
- SMS'in yerine WhatsApp: doğrulama kodu ve kritik bildirimler (talebin son günü, paket ödemesi alınamadı) Meta'nın onaylı
  şablonlarıyla; kampanya yalnızca e-posta ve bildirimle; eski kampanya SMS onayları İYS'ye ret. Arayüzde "WhatsApp kodu".

### 23 Kasım – 6 Aralık 2026
- Galeri denemesi: test sunucusunda sahte galeri doğrulaması, EİDS ve ödeme yalnızca kapalı testte (`KAPALI_TEST=1`);
  galeri daveti bildirimle. Rehberler: `docs/GALERI-TEST-REHBERI.md`, `docs/UCRETLER-VE-GIDERLER.md`, `docs/YAPILACAKLAR.md`.
- Mobil: Expo hesabı ve EAS profilleri (`test` APK, `production`), Firebase (Android push), iPhone push doğrudan Apple (APNs).
- Fatura Nilvera ile (e-Arşiv `ARR`, e-Fatura `RGR`); iade belgesi akışı (para iadesi ve kilit değişmedi).
- Görünen marka adı "Rengarenksite" (teknik adlar değişmedi); Apple ile girişte hesap kapanınca Apple bağlantısı kesilir.
- Künye ve dokuz yasal metin sahip onayıyla yayında (6 Aralık 2026). WhatsApp doğrulama kodu test sunucusunda açık.

### Garajım (7 Aralık 2026, Karar 60–64)
- Kişi kendi aracını garajına ekler (yalnızca kendisi görür): araç, durum ve boya, fotoğraf ve ekspertiz, beklenen fiyat,
  muayene/trafik/kasko tarihleri. Aynı anda 1 araç ücretsiz; her ek araç için "Ek garaj yeri" (12 ay, 149 TL web,
  179,99 TL mağaza, kendiliğinden yenilenmez). Süre dolunca fazla araç silinmez, beklemeye düşer.
- e-Devlet doğrulaması EİDS ile: kişi bir kez e-Devlet'e girer (bir yıl geçerli), sonra plaka anında sorgulanır; T.C.
  kimlik no alınmaz (25 Aralık 2026). Doğrulanan
  araç uyan taleplere ilk mesaj hakkıyla "Garajımdan ilet"ilir (Karar 61) ve talebe takas olarak konur (Karar 62).
- "Aracına talip olanlar" ve "alıcı çıkarsa haber ver" (haftada en çok 3; Karar 63), 30 ve 7 gün kala hatırlatmalar (Karar 64).
- Talep sihirbazında bütçe 5. adımda açıklamanın altında, önce takas seçimiyle; "Garajımdan araç vereceğim"de bütçe
  sorulmaz (aracın beklenen fiyatı + nakit, herkese "Takas aracı + nakit" görünür).
- Özellik anahtarı `garaj`; canlıda EİDS erişimi gelene kadar kapalı. Test sunucusunda sahte EİDS ile açık
  (kimlik sahte e-Devlet sayfasından; plakası 0 ile biten aracın yetkisi yok, 9 ile bitende Bakanlığa ulaşılamaz).

### Teknik özellik ve donanım elle girilir (7 Aralık 2026, sahip kararı)
- Ajanın teknik özellikleri internetten araştırması kaldırıldı ("yapay zekâ bunu iyi yapamıyor"). Teknik özellik ve
  donanım konsolda Katalog › Teknik özellikler'den elle girilir: "Bilgisi eksik araçlar", "Araç ara ve bilgi gir",
  "Metinden doldur".
- "Metinden doldur" (8 Aralık 2026, sahip isteği): kutuya aracın teknik özellikleri ve donanımı istenen düzende yazılır
  ya da yapıştırılır; yapay zekâ anlamlandırır, değerler alanlara, üretim yılı yıl aralığına, donanım satırları listedeki
  karşılığına yerleşir. Yapay zekâ yalnızca metinde yazanı alabilir: metinde geçmeyen sayı, listede olmayan donanım ya da
  satırda yazmayan nitelik ("Klima" → "Otomatik Klima") alınmaz ve "alınmayanlar" kutusunda gösterilir. Hiçbir şey
  kendiliğinden kaydedilmez. Yapay zekâ kapalıysa (Sistem › Yapay zekâ › "Teknik özellik metnini okuma") kurallar okur.
  Test: Katalog › Teknik özellikler › bir motor sürümü › "Metinden doldur"a örnek metni yapıştır › "Metni oku ve doldur";
  mesajda "Yapay zekâ okudu" yazmalı.
- Kasa seçimi (8 Aralık 2026, sahip isteği): düzenleyicide "İlk yıl / Son yıl" yerine ilan açarken sihirbazda çıkan
  kasalar (ör. "Sedan · 2016–2020"). Kayıt yalnızca o kasanın yıllarına ve kasa tipine uygulanır: Sedan kasasına
  girilen bilgi aynı yıllardaki Hatchback'te görünmez. Paket listesi seçilen kasadaki paketlerdir.
- Metinden okuma düzeltmeleri (8 Aralık 2026, sahip bildirimi): yapay zekâ metindeki sözcüğü değiştiremez ("Benzin" →
  "benzinlik" alınmaz); "Manuel" şanzıman tabloda "Manuel (manuel)" diye tekrar yazılmaz; lastik ölçüsü artık plaka diye
  gizlenmez. Değerlerdeki vites (ör. otomatik) yukarıda seçili vitesle (ör. Manuel) uyuşmazsa kaydetmez ve uyarır.
  Test: Manuel seçiliyken otomatik aracın metnini oku; kırmızı uyarı çıkmalı, "Kaydet" hata vermeli.

### Ödeme kuruluşu iyzico (8 Aralık 2026, sahip kararı)
- PayTR başvuruyu kabul etmedi; web ödemesi ve galeri aboneliği iyzico ile alınacak. iyzico'nun web sitesi ölçütleri
  hazır: Hakkımızda, Teslimat ve iade şartları, Gizlilik politikası, Mesafeli satış sözleşmesi, alt bilgide Visa,
  Mastercard ve "iyzico ile Öde" logoları. Hem tanıtım sitesinde (rengarenksite.com) hem uygulamanın sitesinde.
- Senin yapacakların: Konsol › Yasal metinler'de yeni taslakları yayınla (Kullanım koşulları, KVKK aydınlatma, Ön
  bilgilendirme ve yeni Teslimat ve iade şartları); tanıtım paketini (`Rengarenk Proje Harici	anitim
engarenksite-tanitim.zip`)
  Güzel Hosting'e yükle; iyzico başvurusunda site adresi rengarenksite.com.
- iyzico bağdaştırıcısı yazıldı (8 Aralık 2026, onayınla; iade yürütücüsü dahil). Gerçek iyzico'yla denemek için sandbox
  anahtarları gerekiyor; ayrıca iyzico'dan kart saklama ve saklı karttan 3D'siz çekim açılmalı (abonelik yenilemesi).
  Ayrıntı `docs/YAPILACAKLAR.md` 18. adım.

### Teknik özelliklerde işlem geçmişi (8 Aralık 2026)
- Konsol › Katalog › Teknik özellikler › "İşlem geçmişi": elle girdiğin bütün kayıtlar (araç, kasa, paket, vites, kim,
  ne zaman), "Ayrıntı" ile değerler ve donanım. Etkin kaydı "Kaldır", kaldırılanı "Geri getir"; düzenlenmiş bir kaydı geri
  getirirsen düzenleme geri alınır. Aynı liste düzenleyicinin altında yalnızca o motor için de var.
- Test: bir kaydı düzenle, geçmişte eski kaydı "Düzenlemeyi geri al" ile geri getir; talep sayfasında eski değer görünmeli.
- Ajanın daha önce yaptığı düzeltmeler sitede durur; istenirse Ajan sayfasından ya da düzenleyiciden kaldırılır.

### Donanım zorunlu değil, manuelde vites sayısı yok (8 Aralık 2026)
- Değerleri tam olan araç, donanım girilmese de "Bilgisi eksik araçlar" listesinden çıkar.
- Donanımda bütün işaretleri kaldırıp kaydedersen o paketin önceki donanım listesi kaldırılır ("Donanıma dokunma" ise
  donanımı olduğu gibi bırakır).
- Manuel araçlarda vites yalnızca "Manuel" yazar (talep sayfası, sihirbaz, konsol); vites kutusuna "manuel" yazman yeter.
  Otomatikte ileri sayısı ("otomatik:7") yazılmaya devam eder.
- Kasa seçmek artık paketi "Bütün paketler"e döndürmez (Metinden doldur'un kasayı kendisi seçtiği durum dahil). Seçili
  paket yeni kasada satılmıyorsa paket sıfırlanır ve paket kutusunun altında kırmızı yazıyla söylenir.
- Donanım sabit bir listeden seçilir (Güvenlik, İç Donanım, Dış Donanım, Multimedya, Konfor;
  `packages/shared/src/donanim.ts`). Tek araca özel seçenekler (metalik boya, spor jant, spor egzoz…) listede yok.

### Kasa seçimi kasa tipini belirler (7 Aralık 2026, sahip bildirimi)
- Talep sihirbazında kasa seçilince (ör. Megane 2016–2020 Sedan) kasa tipi kasadan gelir ve ayrıca sorulmaz; yakıt,
  vites ve çekiş seçenekleri de yalnızca o kasanın tiplerinden çıkar. Birden çok gövdeli kasada (ör. hatchback ve sedan
  birlikte) kasa tipi yalnızca o gövdeler arasından sorulur.

### Talep metninin moderasyonu (7 Aralık 2026, Karar 41 ve 42, sahip isteği)
- Talep yayına girince ya da düzenlenince ajan başlık ve açıklamayı okur: küfür, hakaret, alay (ciddiyetsiz talep),
  nefret söylemi, cinsel içerik ya da araç talebiyle ilgisiz metin varsa Moderasyon kuyruğunda "Uygunsuz ya da
  ciddiyetsiz içerik" şikâyeti açar (öncelik yüksek, 4 saat). Talep yayında kalır; kararı moderatör verir.
- Yapay zekâ (görev "Moderasyon ve dolandırıcılık", maskeli istek) ve küfür kuralı birlikte çalışır: yapay zekâ kapalıyken
  de kural yakalar, yapay zekâ kuralın yakaladığını temiz sayamaz. Aynı metin bir kez kontrol edilir.
- Nasıl denenir: test sunucusunda `ajan` anahtarı açıkken açıklamasında küfür olan bir talep yayınla; birkaç saniye içinde
  konsol › Moderasyon'da görünür. Ajan akışında "Talep metni moderasyona gönderildi" satırı çıkar.

### İlan yönetimi (7 Aralık 2026, Karar 13, sahip kararı)
- Konsol › Talepler ve portföy üç sekmeli: Talepler, Galeri araçları, Garaj araçları. "Taslaklar" kutusu taslakları da
  listeler. Satırın adına tıklayınca ayrıntı açılır: fotoğraflar (tek tek kaldırılabilir), başlık ve açıklamayı düzeltme.
  Ayrıntının üstünde o ilan için işlem düğmeleri var ("Yayından kaldır", "Yayına al", "Süreyi değiştir"): basınca yalnızca
  o ilan seçilir ve gerekçe çubuğu açılır. Birden çok ilan için satırların solundaki kutular işaretlenir.
- "Yayından kaldır" ve "Yayına al": talep, galeri aracı ve garaj aracı için. Bu bir moderasyon cezası değildir (şikâyet ve
  itiraz açılmaz); gerekçe yazılır, kullanıcıya bildirim isteğe bağlıdır. Kaldırılan ilanı kullanıcı kendisi yeniden
  yayına alamaz; ekranında "Rengarenksite ekibi kaldırdı" ve "Destek ekibine yaz" görünür. "Yayına al" moderasyonla
  gizlenmiş ilanı da geri açar.
- "Süreyi uzat": seçili taleplerin bitiş tarihi (en fazla 1 yıl ileri, kullanıcının hakkı harcanmaz). Süresi dolmuş talep de
  böyle yeniden yayına girer.
- Kullanıcı kartında "Bütün ilanlarını kaldır" (talepler, galeri araçları, garaj araçları; yalnızca Sahip ve Yönetici).
- Yetkiler: `ilan.yonet` (Sahip, Yönetici, Moderatör), `ilan.sure` (bunlar ve Destek), `ilan.toplu_kaldir` (Sahip,
  Yönetici). Öne çıkarmayı geri alma ve kalıcı silme yok (sahip kararı; talepler silinmez, Karar 09).
- Nasıl denenir: konsolda bir talebi seçip "Yayından kaldır" de, "Kullanıcıya bildir" işaretli olsun; kullanıcının
  Taleplerim ekranında not ve bildirim görünür; sonra "Yayına al".

---

### Bütün kategoriler sahibin dosyasından (25 Aralık 2026, Karar 19, 33)

- Kategori ağacı dosyalardaki 14 kategori: Otomobil; Arazi, SUV & Pick-up; Motosiklet; Minivan & Panelvan; Ticari
  (9 alt); Elektrikli (5 alt); Hasarlı; Klasik (5 alt); Engelli; ATV & UTV; Karavan; Traktör; Tarım & İş Makineleri
  (3 alt); Yedek Parça, Aksesuar, Donanım & Tuning (2 alt). Kiralık, Deniz, Hava ve eski alt kategoriler kapandı.
- Katalog okuyucu iki biçimi okur (düz ve seviyeli), yılsız ve yalnızca markalı satırları kabul eder; Hasarlı'nın kendi
  katalogları var. Ayrıntı `docs/KATALOG-YENI.md`.
- Talep akışları sahibin görsellerine göre (motosiklet, otobüs/minibüs, hasarlı, ATV, elektrikli, engelli, karavan,
  klasik, traktör, tarım ve iş makineleri); yedek parçanın akışını biz kurduk (konum kapsamı bütün Türkiye).
- Düzeltmeler (sahip bildirimi, aynı gün): etiketler görsellerle bire bir, "Kimden" kaldırıldı; karavanda Araç adımı
  kilitleniyordu (yıl orada isteniyordu), modelsiz markada seçici model sorusunda kalıyordu, yedek parçada Tercihler'de
  seçici yeniden açılıyordu. Yerel onay kuyruğundaki eski taslaklar `kategori:esitle --yenile` ile yenilendi.
- Test sunucusuna aynı gün sahip talimatıyla kuruldu (`test-442e2cf`; EİDS göçü uygulandı, öncesinde yedek
  `~/aktarim/surum-oncesi-442e2cf-20261225.dump`). Diğer ve arazi katalog dosyaları yüklendi, `kategori:esitle --yenile`
  çalıştı ve bekleyen 10 kategori şeması sahibin talimatıyla Sahip adına onaylanıp yayına alındı (yerelde de 32 şema).

### Talep sayfası yeni tasarım (25 Aralık 2026, sahip onayı; Karar 08, 11, 22, 24)

- Tasarım tuvali "Talep sayfası – yeni tasarım (masaüstü ve mobil)"; web'e masaüstü hali uygulandı (mobil uygulama ayrı iş).
- Başlıkta durum, talep no ve tarih; galeri üyesine "Portföyündeki N araç bu talebe uyuyor" şeridi (yalnızca ona
  görünür, `GET /talepler/:no/uyanlar`) ve "Araç kartıyla mesaj at" (ilk mesaj penceresi o araçla açılır).
- Üst sıra iki kart, aynı boyda: solda görsel ve alternatif kartları (Alternatif N · yıl · bütçe), sağda talep sahibi,
  bütçe ve takas durumu, öne çıkan tercihler, "Uygun aracım var, mesaj at", numara satırı, güvenlik kutusu.
- Altında "Aradığı araç" üç grupta (Araç, Tercihler, Hasar ve takas; her ilanda aynı satırlar), sonra boya ve değişen
  (sahibin şeması değişmedi), açıklama ve teknik özellikler sekmeleri. Köşeler bu sayfada kısık (kart ve düğme 8 px).
- **Nasıl denenir:** bir talebi masaüstünde ve telefonda aç; iki üst kart aynı boyda olmalı, telefonda bütçe tam
  görünmeli. Galeri hesabıyla, portföyündeki araca uyan bir talepte yeşil şerit çıkmalı.
- Mobil kategori ızgarası 14 kategori; "Satın almak / Kiralamak" seçimi yalnızca Kiralık açıkken görünür.
- Test: konsolda Onay kuyruğundaki kategori şemalarını onayla; web ya da uygulamada Talep oluştur › Motosiklet › marka,
  model, yıl seç › Tercihler'de motosiklet tipi, vites, yakıt, motor hacmi, gücü… sorulur. Yedek Parça › Otomotiv
  Ekipmanları › Yedek Parça › Otomobil & Arazi Aracı › Fren ve Debriyaj › … (yıl sorulmaz).

### Araç görselinde stüdyo görünümü (2 Ocak 2027, sahip isteği; Karar 34)

- Konsoldan yüklenen araç fotoğrafında plaka bulanıklaşır, arka plan kaldırılır ve araç düz renkli
  zemine ortalanır (gölgesiyle); üstte Rengarenksite logosunun renkli işareti. Zemin rengi fotoğraftan fotoğrafa değişir (açık gri, kum, taş,
  kiremit, petrol, füme, antrasit); logodaki mavi, pembe, sarı ve yeşil kullanılmaz. Arka plan sunucunun kendisinde açık bir modelle (BiRefNet lite, MIT)
  kaldırılır; fotoğraf dışarı gönderilmez. İşlem test sunucusunda fotoğraf başına yaklaşık 1,5 dakika; bitene kadar fotoğraf sitede
  görünmez, konsolda "Arka plan kaldırılıyor…" yazar. Kaldırılamazsa "Yeniden dene".
- Arka planı kaldırmak telif sorununu çözmez: başkasının çektiği fotoğraf kesilse de onun eseridir. Kendi çektiğiniz,
  izinli ya da lisanslı fotoğraf yükleyin.
- Fotoğraf dosya yerine bağlantısıyla da yüklenebilir ("ya da görsel bağlantısı"): görselin kendi bağlantısı gerekir
  (görsele sağ tık › "Resim adresini kopyala"), sayfanın bağlantısı değil. Bazı siteler indirmeye izin vermez; o zaman
  görsel bilgisayara indirilip dosya olarak yüklenir. Bağlantı işlem kaydında durur (fotoğrafın nereden geldiği).
- **Nasıl denenir:** konsol › Katalog › Araç görselleri › model seç › fotoğraf yükle; 1–2 dakika içinde kart
  "Stüdyo görünümü" olur ve talep sayfasında yeni görsel çıkar. Plakayı düzenleyince görsel yeniden hazırlanır.

## 3. Alınan notlar ve sahip kararları

### Değişmez kurallar (CLAUDE.md)
1. **Sahibine sorulmadan hiçbir zaman iade yapılmaz.** Veritabanı kilidi (`rr_refund_guard`, `rr_approval_immutable`;
   RR001, RR010–RR015, RR020) hiçbir gerekçeyle gevşetilmez. İade akışına dokunan her değişiklik önce sahibe sorulur.
2. **GitHub yalnızca bu bilgisayardan.** Commit serbest; `git push`, etiket (`v*`) ve uzak depoyu değiştiren her şey için
   önce sahip onayı.
3. **Barındırma AWS Frankfurt'ta** (Karar 37, 12 Kasım 2026'da değişti). Yurt dışına aktarım KVKK standart sözleşmesiyle
   ve 5 iş günü içinde Kurum'a bildirimle; bu olmadan canlıya gerçek kullanıcı verisi girmez. Yapay zekâ isteklerinde
   maskeleme sürer. Kişisel veri alanları `/// @pii` ile işaretlenir.
4. `audit_log`, `entitlement_ledger` (ve portföy araçları, katalog görselleri, rıza kayıtları) yalnızca ekleme kabul eder.
5. İşlem kaydı ve outbox olayı değişiklikle aynı veritabanı işleminde yazılır.
6. Gerçek sırlar depoya yazılmaz; canlı sırlar SOPS ile şifreli.
7. Kapsam daraltılmaz (64 kararın hepsi ilk sürümde); yarım özellik anahtar arkasında.
8. Günlüklere telefon, SMS kodu, jeton, çerez, yetki başlığı yazılmaz.

### Sahip kararları (tarih sırasıyla)
- **7 Kasım 2026:** Sahip kendi isteğini onaylayabilir; diğer herkeste isteyen ≠ onaylayan. İade isteklerini yalnızca
  Sahip onaylar; onay motoru iade yürütmez. CATALOG rolü atanamaz (özel rol kullanılır). Yönetim e-posta alanı
  `rengarenksite.com`.
- **7–8 Kasım 2026:** TSB iki yoldan (konsoldan yükleme + otomatik çekme). Eski yıllar en az 1990'lara kadar; yerli
  klasikler kaynaklı listeyle (Karar 33'e sınırlı istisna). Kasko bedeli asla saklanmaz ve gösterilmez.
- **8 Kasım 2026:** Tasarım dosyalarıyla "eksik ya da farklı bir şey olmasın"; yeni ekranda `.dc.html` ve PDF birlikte
  kontrol edilir. EEA'dan resmi erişim istenecek; ağ geçidi engeli dolanılmayacak.
- **8 Kasım 2026:** Mağaza iadesinde kullanılmamış hak düşülür. İade önerisi akışı sahip onayıyla yapıldı.
- **9 Kasım 2026:** Hesap kapatma onaylandı (anonimleştirme; kullanılmamış web haklarının iadesi yalnızca öneri, Sahip
  onaylar; galeri sahibi bu yoldan kapatamaz). Kritik çalışan uyarısı SMS ile gitmez.
- **10 Kasım 2026:** "Kalan geliştirmeleri sırayla hepsini yap" (bitti). Yazı tipi seçeneği çok olsun (70). Tasarım
  panelinden her alan düzenlenebilsin; köşeler tamamen kaldırılabilsin; mavi butonlarda yazı rengi seçilebilsin.
- **11–12 Kasım 2026:** Barındırma AWS Frankfurt (Lightsail; yapay zekâ Bedrock). Alan adı `rengarenksite.com`. SMS
  sağlayıcısı şirket ve marka tescili istediği için giriş telefondan ayrıldı (Karar 18). E-posta Amazon SES (Karar 50).
- **13–18 Kasım 2026:** Katalog adım adım, önce otomobil; otomobil ve SUV'de marka, seri ve yılları sahibin listesi
  belirler (ana liste); Türkiye'de satılan motor ve paketler bütün yıllarda; teknik özellikler ve donanım konsoldan
  düzeltilebilir; her talep görselli; sihirbaz düzenlemeleri.
- **19 Kasım 2026:** Bugünkü `rengarenk-1` canlı sunucu olur (açılıştan önce test kullanıcıları silinir). Ödemesiz açılış,
  önce kapalı beta. İmajlar sunucuda derlenir. Mobil paket adı `com.rengarenksite.app`. Şahıs şirketi kurulacak.
- **21 Kasım 2026:** İYS'ye entegratörsüz, elle CSV yüklemesi. Barındırma yeri Frankfurt kalır (avukat görüşü; İstanbul
  Local Zone'a geçilmez, standart sözleşme ve bildirim yine zorunlu).
- **22 Kasım 2026:** SMS'in yerine WhatsApp (doğrulama kodu ve kritik bildirimler). SMS altyapısı kapalı yedek kalır.
  Kampanya WhatsApp'tan gitmez, yalnızca e-posta ve bildirimle.
- **23 Kasım 2026:** Sahte galeri doğrulaması, EİDS ve ödeme yalnızca kapalı testte; herkese açılırken `none`.
- **2–6 Aralık 2026:** Fatura Nilvera; iade belgesi akışı sahip onayıyla. Görünen marka adı "Rengarenksite". TSB'den yazılı
  izin gerekmedi (herkese açık veri; kasko bedeli yine saklanmaz).
- **7 Aralık 2026:** Garajım (Karar 60–64). Yapay zekâ Amazon Nova 2 Lite (Claude Haiku 5.5 seçildi, AWS kotası açılınca
  ona dönülecek). Ajan teknik özellikleri Türkiye'ye göre ve yalnızca sahibin alan listesiyle doldurur; donanım sabit
  listeden. Ajan talep metnini denetler. İlan yönetimi (kaldır, yayına al, süre, düzeltme, toplu kaldırma); öne çıkarmayı
  geri alma ve kalıcı silme yok.
- **14 Aralık 2026:** Katalog yalnızca sahibin dosyasından (Karar 33, 34): eski bütün katalog verisi, teknik özellikler,
  donanımlar, Wikimedia Commons ve eski fotoğraflar silinir; dosya olduğu gibi kullanılır ve elle güncellenir (konsol ›
  Katalog › Katalog dosyası). İlk dosya otomobil; diğer kategorilerde dosyası gelene kadar marka ve model elle yazılır.
  Sihirbazda çok sütunlu seçici (Marka › Model › Yıl › Yakıt › Kasa › Motor › Versiyon › Araç; marka, model, yıl
  zorunlu), sütun sütun ve hız sınırlı istek (veri toplu alınamaz). Araç fotoğrafları konsoldan elle yüklenir; logo ve
  plaka bulanıklaştırma otomatik (konsol › Katalog › Araç görselleri). Ayrıntı `docs/KATALOG-YENI.md`. Test sunucusu
  aynı gün sahip onayıyla geçti (`test-910ec7c`; önceki veritabanının yedeği sunucuda).
- **14 Aralık 2026 (sahip onayı, tasarım "Talep oluşturma akışı – yeni tasarım"):** Talep oluşturma yeniden düzenlendi.
  Araç seçimi soru soru (her seferinde tek soru, büyük seçenekler, üstte seçim kutuları, "Fark etmez", "Kalanları
  geç"); bu seçici garaj ve galeri araç formlarında da kullanılır. Adımlar: Kategori, Araç, Tercihler, Boya ve hasar,
  Konum ve bütçe, Önizleme. Her bilgi bir kez sorulur: yıl, yakıt ve kasa tipi seçiciden; vites araçtan ya da modelin
  bütün sürümlerinde tekse sorulmaz. Tercihler adımında bütün sorular birden ve varsayılan "Fark etmez". Eski
  katalogdan kalan kasa ve paket anahtarları talep, galeri aracı ve garaj aracı sayfalarında görünmez.
  Test sunucusuna aynı gün sahip onayıyla kuruldu (`test-e47fe7c`; göç yok, arama dizini yenilendi).
- **14 Aralık 2026 (sahip isteği):** Web alt bilgisi yeniden tasarlandı: solda logo, slogan ve "araç satışına aracılık
  etmez" notu; yanında Rengarenksite, Galeriler için ve Yasal sütunları; altta telif, Veri kaynakları, Çerez tercihleri ve
  iyzico logo bandı. VehiclesDB atfı kaldırıldı, KVKK ve Gizlilik tek bağlantı (`/gizlilik` zaten `/kvkk`'ya gider).
  Eski katalog kaynaklarını anan yazılar güncellendi: Veri kaynakları sayfası (web, mobil; yalnızca komşu il verisi),
  Hesabım'daki alt yazı, ana sayfa vitrin notu ("Fotoğraflar temsilîdir"), konsol teknik özellik açıklamaları ve
  kategori şemasındaki katalog kaynağı adları ("Rengarenksite katalog dosyası"). Kapsam belgelerine tarihçe notu eklendi.
  Test sunucusuna aynı gün sahip onayıyla kuruldu (`test-af3612c`; göç yok).
- **14 Aralık 2026 (sahip isteği):** Talep oluşturmada çekiş sorulmuyor (seçilen araçtan gelir), "Toplamda en fazla kaç
  parça" sorusu kaldırıldı (eşleşmede yalnızca parça başına kabul; eski taleplerin sınırı geçerli). Tramer kutusunun
  yanında "Tramersiz olsun", takasta "Üstüne nakit vermeyeceğim" düğmesi; işaretliyken tutar girilmez. Boya şemasında
  orijinal parçalarda "Orijinal" yazıyor. Talep sayfasında bütçe "En çok" olmadan yalnızca tutar ve talep sahibinin adının
  hemen altında; telefonda (web) bu kart başlığın altına çıkıyor, mobil uygulamada da aynı kartta.
  Test sunucusuna aynı gün sahip onayıyla kuruldu (`test-cfdda19`; göç yok).
- **14 Aralık 2026 (sahip bildirimi):** Bütçe alternatife göre değiştiği için talep sayfasında talep sahibi kartının
  altında aynı görünümde "Alternatifler" kartı var: sekmeler, seçili alternatifin bütçesi ve kriterleri (web masaüstü,
  telefon ve mobil uygulama). Beta'da yeni düğmelerin görünmemesi tarayıcının eski sayfayı göstermesindendi (Next
  önbellek başlığı); Caddy artık sayfalara `no-cache` ekliyor, bir kez Ctrl+F5 gerekir.
  Test sunucusuna aynı gün sahip onayıyla kuruldu (`test-7f80da9`; göç yok, Caddy ayarı yeniden yüklendi).
- **15 Aralık 2026 (sahip onayı, tasarım "Talep sayfası – üç kolonlu yeni tasarım"):** Talep sayfası yeniden düzenlendi.
  Web masaüstünde üç kolon yan yana (görsel, araç bilgileri, talep sahibi), kolonlar eşit boyda; altında çerçeveli
  Açıklama / Teknik özellikler sekmeleri, onun altında Boya ve değişen. Birden çok görsel varsa oklar, sayaç ve küçük
  resimler. Telefonda tek kolon ve altta ekranda sabit Ara / Mesaj at. Mobil uygulamada sabit üst ve alt çubuk,
  kaydırmalı galeri, talep sahibi şeridi, çerçeveli Bilgiler / Açıklama / Teknik sekmeleri. Alternatif 1 / 2 düğmeleri
  artık iç içe girmiyor. Mobil değişiklik yeni APK ile gelir. Test sunucusuna aynı gün sahip onayıyla kuruldu
  (`test-45924b5`; göç yok).
  **Nasıl denenir:** bir talep sayfasını masaüstünde, telefon genişliğinde ve uygulamada aç; iki alternatifli bir
  talepte alternatif değiştir, sekmelere dokun, sayfayı aşağı kaydır (alt çubuk yerinde kalmalı).
- **15 Aralık 2026, ikinci tur (sahip isteği):** Talep sayfasında görsel kısaldı ve her ilanda aynı boyda; bilgi kartı
  sığmazsa kendi içinde kayar. "Aradığı araç" başlığı ve Kategori satırı kalktı, bütçe tek satırda, "Talep tarihi",
  "Paket", tek "Maksimum tramer", "Kasa tipi" tekrar etmez, motor seçiliyse "Motor gücü", numara satırında "Göster".
  Talep oluşturmada zorunlu bilgi eksikken sonraki adıma geçilmez; "Garajımdan araç vereceğim" seçilip garajda araç
  yoksa uyarı çıkar ve ilerlenmez; yıl seçilince akış kendiliğinden ilerler (aralık için "Yıl aralığı seç").
  **Nasıl denenir:** talep oluştururken marka seçmeden "Devam et"e bas (uyarı çıkmalı); yıl seç (Yakıt sorusuna
  geçmeli); Konum adımında garajın boşken "Garajımdan araç vereceğim" seçip "Devam et"e bas (geçmemeli).
- **15 Aralık 2026, "Aradığım araç burada yok" (sahip isteği):** Talep oluştururken aracını katalogda bulamayan üye
  marka, model, isteğe bağlı yıl ve kısa not yazıp bildirir; bildirim konsolda Katalog › Eksik araç bildirimleri'ne
  düşer (menüde "N yeni" rozeti), katalog sorumlusuna uyarı gider; "Eklendi" ya da "Reddet" ile (isteğe bağlı notla)
  kapatılır. Göç `20261215000066_eksik_arac` ve `20261215000067_eksik_arac_imha`. Düğme talep oluşturmanın Araç
  adımında, soruların altında. KVKK'ya bağlı: veri kopyasında yer alır, hesap kapanınca not silinir, 1 yıl sonra
  periyodik imhada notu ve kişiyle bağı silinir (konsol › Saklama ve imha'da ayrı kalem). Test sunucusunda (`test-4c9c412`; iki göç uygulandı).
- **15 Aralık 2026, üçüncü tur (sahip isteği):** Talep sayfasında kolonlarda kaydırma çubuğu yok; bilgi kartı ve talep
  sahibi kartı her ilanda aynı satırlarla tam boy görünür, görsel aynı boya uzar; alternatif sekmeleri kolonların
  üstünde, takas kartı altta. Beta herkese açıldı (443 herkese, telefon kodu yalnızca WhatsApp'tan). Test sunucusunda
  `test-f70d7b5`. **Nasıl denenir:** farklı talepleri aç; üç kutunun boyu ve satırları aynı kalmalı, kaydırma çubuğu
  olmamalı.
- **15 Aralık 2026, iPhone ve iyzico:** İlk iPhone derlemesi TestFlight'ta (profil `testflight`, 0.1.0 (2)); iç test
  hazır, dış test Apple'ın beta incelemesini bekliyor. iyzico sözleşmesi onaylandı; canlı anahtarlar para çekmeyen
  denetimle doğrulandı. Sahip kararıyla önce sandbox: test sunucusunda ödeme sahte kalır, sandbox anahtarları gelince
  ödeme ve iade yürütücüsü iyzico sandbox'a bağlanır. Nilvera test ortamında e-Arşiv (kesme ve iptal) ve e-Fatura
  uydurma bilgiyle yeniden denendi, canlı Nilvera anahtarı okuma sorgusuyla doğrulandı.
  **Nasıl denenir:** Araç adımında "Aradığım araç burada yok"a bas, formu gönder; konsolda Katalog › Eksik araç
  bildirimleri'nde görüp "Eklendi" ile kapat.
- **25 Aralık 2026, site kök alan adında:** tanıtım sayfası kapandı, site `rengarenksite.com`'da (`www` ve `beta`
  oraya yönlenir). Test kullanıcıları ve talepler silindi; katalog, ayarlar, yasal metinler ve çalışan hesapları
  korundu. Yeni üyelik ve satın alma kapalı (bakım alanları `uyelik`, `odeme`), ilan verme açık. Tanıtım sitesindeki
  fiyatlar sayfası uygulamaya taşındı (`/fiyatlar`, fiyat listesinden). EİDS Firma Kodu geldi; servis kullanıcı adı ve
  şifresi bekleniyor.
  **Nasıl denenir:** `rengarenksite.com/uye-ol` "yeni üyelik şu an kapalı" der; mevcut hesapla giriş yapılır;
  `rengarenksite.com/fiyatlar.html` `/fiyatlar`'a, `beta.rengarenksite.com` kök adrese gider.
- **25 Aralık 2026, gerçek EİDS akışı (Karar 17, 60):** Bakanlığın belgesine göre yazıldı. Kişi (garajda kendisi,
  galeride sahip ya da yönetici) bir kez "e-Devlet ile doğrula"ya basar, e-Devlet'e girer, Bakanlık siteye döner;
  kayıt bir yıl geçerli. Araç gönderilince plaka anında sorgulanır: yetki varsa hemen yayında ("EİDS'den yetki
  doğrulaması yapıldı"), yoksa "araç sahibinden e-Devlet'te yetki iste". Garajda T.C. kimlik no artık alınmaz. EİDS'ten
  gelen marka, ticari ad ve model yılı değiştirilemez; ilan süresi dolunca araç pasife düşer; aynı aracın başka
  galerilerdeki ilanları araç sayfasında görünür. Gerçek bağlantı için servis kullanıcı adı ve şifresi bekleniyor; o
  zamana kadar test sunucusunda sahte sağlayıcı. Rehber `docs/EIDS-REHBERI.md` › 4.
  **Nasıl denenir:** `docs/GARAJ-TEST-REHBERI.md` › 5 ve `docs/GALERI-TEST-REHBERI.md` › 5.6.

### Bilinen teknik notlar
- Docker'daki PostgreSQL **5433** portunda (5432'de bilgisayarda başka PostgreSQL var).
- İlk göç elle yazıldı ve tetikleyiciler içerir; Prisma "düzeltme" göçü önerirse tetikleyici silmediğini kontrol et.
- `compose.prod.yml` yerel compose ile aynı proje adını taşır; canlı yapılandırmayı yerelde yalnızca
  `deploy/prova/compose.prova.yml` ile çalıştır.
- Yerel Docker servisleri artık `restart: unless-stopped`: bilgisayar uykudan çıkınca ya da Docker Desktop yeniden
  başlayınca kendiliğinden açılır. (Bugün ana sayfanın boş görünmesinin sebebi servislerin toplu kapanmasıydı.)
- Web'de renk için `lib/renk.ts`, köşe için `var(--rr-kart-kose)` / `--rr-buton-kose` / `--rr-etiket-kose` (oranlı
  `calc(...)`); mobilde `kartOran(N)` / `butonOran(N)`. Yeni gömülü renk ya da sabit köşe yazılmaz.
- Google Fonts'tan yazı tipi yüklenirken ziyaretçinin IP adresi Google'a gider; avukat görüşmesinde konuşulabilir ya da
  yazı tipleri kendi sunucumuzda barındırılabilir.

---

## 4. Kalan işler

### 4.1 Dış hesap ve sözleşme bekleyen entegrasyonlar
Kod hazır, sahte sağlayıcıyla çalışıyor; hesap açılınca gerçek bağdaştırıcı yazılıp denenir.

| İş | Senden gereken | Kod tarafında yapılacak | Tahmini süre |
| --- | --- | --- | --- |
| WhatsApp (Meta Cloud API) | Hazır (6 Aralık 2026): numara, üç onaylı şablon; işletme doğrulaması değerlendirmede | Test sunucusunda açık (`WHATSAPP_PROVIDER=meta`) | — |
| SMS kapalı yedek (İleti Merkezi; isteğe bağlı, yalnızca doğrulama kodunun yedeği) | **Hesap açıldı, anahtar `.env`'de (11 Kasım 2026).** Eksik: SMS paketi (bakiye 0) ve `RENGARENK` gönderici başlığı onayı | Bağdaştırıcı gerçek API'yle denendi (kimlik doğrulama geçti; başlık onaysız olduğu için kod 450). Paket ve başlık gelince `sms:dene` ile deneme SMS'i, sonra canlıda `SMS_PROVIDER=iletimerkezi` | 0,5 gün |
| SMS yedek (aday Netgsm; isteğe bağlı) | Hesap ve API belgesi | `apps/api/src/sms/` altına bağdaştırıcı, yedeğe geçiş testi | 1 gün |
| Google Workspace (konsol girişi) | **Bitti** (13 Kasım 2026): konsol girişi Google Workspace ile, Google ile üye girişi yayında (21 Kasım 2026) | — | — |
| AWS hesabı | Hesap, `rengarenk` profili ve Activate kredisi (1.000 USD) hazır. Eksik: KVKK standart sözleşmesi ve bildirimi, açılışta kök alan adının DNS kaydı | Kapalı test sunucusu çalışıyor; kalan yedek, izleme, SOPS (bkz. 4.2) | 2–3 gün |
| Apple Developer + Google Play | Hesaplar (Apple için D-U-N-S) | EAS derleme, TestFlight / iç test, mağaza ürünleri, RevenueCat | 3–4 gün |
| RevenueCat (mağaza ödemeleri) | Hesap, ürünler `rr_<ürün>` | `react-native-purchases`, sunucu bildirimi | 2 gün |
| Push | Hazır: Firebase (Android), APNs anahtarı (iPhone) | Kod hazır; iPhone'da gerçek cihaz denemesi ilk iPhone derlemesiyle | 0,5 gün |
| PayTR | Üye işyeri sözleşmesi, mağaza anahtarları | Gerçek ödeme ve kart saklama denemesi, iade (`REFUND_PROVIDER=paytr`) | 2 gün |
| e-Arşiv entegratörü (Nilvera) | Sözleşme, canlı API anahtarı, iki seri | Bağdaştırıcı hazır ve test ortamında denendi; kalan: canlı ayar. İade belgesi hazır (e-Arşiv iptali otomatik, diğerleri konsoldan) | 0,5 gün |
| EİDS (Ticaret Bakanlığı) | Firma Kodu geldi; servis kullanıcı adı ve şifresi (Basic Auth) bekleniyor | Kod hazır (`apps/api/src/eids/`, 25 Aralık 2026); kalan: anahtarla gerçek deneme, telefon biçiminin doğrulanması | 0,5 gün |
| Yetki belgesi, GİB, MERSİS | Kurum erişimleri | `verification.ts` gerçek sağlayıcı (şimdi her başvuru insana) | 2–3 gün |
| Amazon SES (Karar 50) | **Bitti**: alan adı doğrulandı, üretim erişimi verildi (19 Kasım 2026) | — | — |
| İYS | İYS kaydı | Entegratör yok (sahip kararı 21 Kasım 2026): izinler Konsol › Rıza ve çerez kayıtları'ndan İYS'nin resmî CSV biçiminde (dosya başına 50 izin) elle yüklenir; kod hazır | — |
| Meta (mobil SDK) | Meta uygulama kimliği | `react-native-fbsdk-next`, KVKK izin ekranı, iOS ATT | 1–2 gün |
| Google Ads | Ads hesabı, Data Manager erişimi | Çevrimdışı dönüşüm ve harcama çekimi | 1–2 gün |
| AWS Bedrock (yapay zekâ) | Hazır: test sunucusunda Amazon Nova 2 Lite (7 Aralık 2026). Bekleyen: AWS'nin Claude Haiku 5.5 kotası | Kota açılınca model tablosunda `eu.anthropic.claude-haiku-5-5`'e dönülür; ajanın reklam yorumu ve sınıflandırması yapay zekâya taşınacak | 1 gün |
| EEA teknik değerleri | EEA'dan erişim biçimi | İçe aktarma hattı | 1–2 gün |
| TSB yazılı izni | Gerekmedi (6 Aralık 2026, TSB: herkese açık veri) | — | — |
| Avukat görüşü | Yasal metinlerin son hali | Metinler konsoldan yayınlanır (Sahip onayı); çerezsiz ölçüm ve Google Fonts notu | 1 gün |

### 4.2 Altyapı ve canlıya çıkış
- AWS'ye ilk dağıtım (Lightsail'de `deploy/` Docker Compose + Caddy) yapıldı: kapalı test sunucusu. Kalan: açılışta kök
  alan adı (DNS), `www` yönlendirmesi ve 443'ün herkese açılması (`docs/CANLIYA-GECIS.md` bölüm 7).
- Sırlar: `.env.prod` ve `.env.iade` SOPS ile şifreli; iade sürecinin anahtarı ayrı.
- Yedek: pgBackRest, ikinci veri merkezine kopya, `backup_runs` kaydı (betik örneği `deploy/README.md`), aylık geri
  yükleme provası (Karar 56).
- İzleme: Prometheus, Grafana, Loki, GlitchTip; konsoldaki Sistem sağlığı canlı veriyle.
- Test ortamı (yalnızca sentetik veri).

### 4.3 Lansman hazırlığı (Aşama 10)
- Sızma testi (dış firma önerilir) ve yük testi.
- Kapalı beta: 10 galeri, 100 alıcı; geri bildirim toplama.
- Mağaza incelemeleri (App Store, Google Play), mağaza metinleri ve ekran görüntüleri.
- Yasal metinlerin son hali (avukat), KVKK aydınlatma ve çerez metinleri.
- Yedekten geri yükleme provası ve işletme el kitabı (runbook) son hali.

### 4.4 Küçük açık maddeler
- Kullanıcının kendisinin "İade talep et" demesi (şimdilik destek üzerinden). **İade akışına dokunduğu için önce sahip kararı.**
- Ana sayfadaki "Sık sorulanlar" bölümü (varsayılanda kapalı) hâlâ koddaki listeden okuyor; yardım makalelerine bağlanabilir.
- Ajanın reklam yorumu ve sınıflandırması şimdilik kural tabanlı (Bedrock bağlı; yapay zekâya taşınması planda açık).
- E-postada açılma ve tıklama ölçülmüyor (bilinçli karar; izleme pikseli yok).
- Mobil uygulamada tasarım değerleri cihazda görsel olarak denenmedi (tür denetimi ve lint temiz).
- Yerel veritabanında önceki testlerden kalan kayıtlar var ("Deneme Kullanıcı", "Marmara Oto" gibi; 0555 000 00 xx
  numaraları). Temizlemek geri alınamaz; istersen sorarak sıfırlarız (bkz. 11).

---

## 5. Kalan işleri nasıl yapmalıyız (önerilen sıra)

Sıra, "canlıya çıkışı en çok hızlandıran ve en az bekleten" mantığıyla:

1. **KVKK standart sözleşmesi + yedek, izleme, SOPS (en kritik).** AWS'deki kapalı test sunucusu çalışıyor (12–13
   Kasım 2026). Gerçek kullanıcı verisi için AWS ile standart sözleşme ve Kurum'a bildirim şart; sunucu tarafında
   yedek, izleme ve sırların şifrelenmesi kalıyor. Açılışın adım adım sırası `docs/CANLIYA-GECIS.md` bölüm 7'de.
2. **WhatsApp (Karar 18, 48):** numara ve üç onaylı şablon hazır, test sunucusunda açık (6 Aralık 2026); Meta'nın
   işletme doğrulaması değerlendirmede. Google ile üye girişi ve konsol girişi zaten açık.
3. **Amazon SES (Karar 50):** bitti (alan adı doğrulandı, üretim erişimi 19 Kasım 2026).
4. **Apple ve Google Play hesapları → EAS derleme → TestFlight ve iç test.** Mağaza hesapları (özellikle Apple D-U-N-S)
   gecikmeye açık; kapalı beta buna bağlı.
5. **PayTR ve e-Arşiv** (aynı anda; fatura olmadan satış açılmaz). O zamana kadar canlıda satın alma kapalı
   (`PAYMENT_PROVIDER=none`).
6. **EİDS ve kurum doğrulamaları.** Gelene kadar galeri başvuruları insana düşer, araçlar EİDS olmadan yayınlanmaz
   (canlıda `none`).
7. **İYS kaydı, Meta reklam ölçümü, Google Ads:** beta sırasında sırayla (Firebase push ve Bedrock hazır).
8. **Aşama 10:** yük ve sızma testi → kapalı beta → mağaza incelemesi → lansman.

Her adımın sonunda: testler, `pnpm lint; pnpm typecheck; pnpm test`, plan dosyasında kutu işaretleme ve bu dosyanın
güncellenmesi.

---

## 6. Claude'un yardımcı olabileceği işler

**Yapabileceklerim (bu bilgisayardan, senin onayınla):**
- Her yeni hesap için bağdaştırıcıyı yazmak, sahte sağlayıcıyla ve testlerle denemek, belge ve `.env` örneğini güncellemek
  (WhatsApp, PayTR, e-Arşiv, EİDS, GİB/MERSİS, FCM, RevenueCat, Meta, Google Ads, Bedrock, EEA, gerekirse Netgsm).
- AWS dağıtımında adım adım yönlendirme, Compose/Caddy ayarı, SOPS kurulumu, yedek ve geri yükleme betikleri,
  izleme panoları, işletme el kitabı. (Sunucuya komut çalıştırmak ve `git push` / etiket için her seferinde önce sorarım.)
- EAS derleme ayarları (`eas.json`), TestFlight ve Google Play iç test dağıtım adımları, mağaza açıklama metinleri.
- Yük testi betikleri (ör. k6), sızma testi öncesi güvenlik gözden geçirmesi ve kontrol listesi.
- Yasal metin **taslakları** (avukatın onayı şart), aydınlatma metinlerine çerezsiz ölçüm ve yazı tipi notları.
- Kapalı beta: davet e-postaları, geri bildirim formu, beta için özellik anahtarları ve kampanyalar.
- Demo veriyi genişletmek, ekran görüntüsüyle tasarım uyum denetimi, hata ayıklama.

**Yapamadıklarım:** hesap açmak, sözleşme imzalamak, ödeme yapmak, kurumlardan erişim istemek, telefonda uygulamayı
bizzat görmek (sen denersin, ben düzeltirim), senin onayın olmadan canlıya dağıtmak ya da iade akışına dokunmak.

---

## 7. Yerel ortamı çalıştırma

PowerShell, depo kökü (`C:\Users\kemal\Desktop\Rengarenk`):

```powershell
pnpm infra:up                               # Docker Desktop açık olmalı
pnpm db:migrate                             # göçler (değişiklik yoksa hızlı geçer)
pnpm dev                                    # API :4000, web :3000, konsol :3001 ve mobil Metro birlikte
pnpm --filter @rengarenk/api dev:worker     # ayrı pencerede: işçi (bildirim, eşleşme, arama, EİDS)
```

| Adres | Ne |
| --- | --- |
| http://localhost:3000 | Web sitesi (alıcı ve galeri) |
| http://localhost:3001 | Yönetim konsolu |
| http://localhost:4000/docs | API belgeleri |
| http://localhost:8025 | Mailpit: yerelde giden bütün e-postalar burada |

Demo veriyi (bir kez) kurmak: `pnpm --filter @rengarenk/api demo`. Kuruluysa dokunmaz; yarıda kaldıysa kaldığı yerden devam eder.

---

## 8. Mobil uygulamayı telefonda canlı test etme

### 8.1 Şimdi: Expo Go ile (aynı Wi-Fi)
Uygulamanın bütün paketleri Expo Go ile uyumlu. Telefon ve bilgisayar **aynı ağda** olmalı. Bilgisayarın yerel adresi şu
an `192.168.1.27` (değişirse `ipconfig` ile bak).

1. Telefona **Expo Go** uygulamasını kur (App Store / Google Play).
2. `apps/mobile/.env.local` dosyası oluştur (git'e girmez):
   ```
   EXPO_PUBLIC_API_URL=http://192.168.1.27:4000
   ```
3. Kök `.env` dosyasına ekle ki ödeme ve bağlantı adresleri telefondan açılabilsin, sonra API'yi yeniden başlat:
   ```
   API_PUBLIC_URL=http://192.168.1.27:4000
   ```
4. Windows güvenlik duvarında API ve Metro portlarını aç (PowerShell'i **yönetici olarak** çalıştır, bir kez):
   ```powershell
   New-NetFirewallRule -DisplayName "Rengarenk gelistirme" -Direction Inbound -Protocol TCP -LocalPort 4000,8081 -Action Allow -Profile Private
   ```
   Ağ profilinin "Özel" olduğundan emin ol (Ayarlar › Ağ › Wi-Fi/Ethernet › Ağ profili türü: Özel).
5. Altyapı, API ve işçi açıkken mobil geliştirme sunucusunu **ayrı bir pencerede** başlat (karekod bu pencerede net
   görünür). `pnpm dev` mobili de başlattığı için o zaman diğerlerini mobilsiz başlat:
   ```powershell
   pnpm turbo run dev --filter=!@rengarenk/mobile   # 1. pencere: API, web, konsol
   pnpm --filter @rengarenk/api dev:worker          # 2. pencere: işçi
   pnpm --filter @rengarenk/mobile dev              # 3. pencere: mobil (karekod)
   ```
6. Ekrandaki karekodu telefonda okut: iPhone'da Kamera, Android'de Expo Go içinden "Scan QR code".
7. Uygulama açılınca giriş ekranında demo e-postası ve şifresiyle gir (bkz. 9.1). Yeni üyelikte telefon kodu yerelde
   kutuya kendiliğinden yazılır.

Kodda değişiklik yaptıkça uygulama telefonda anında yenilenir. Telefondan API'nin açık olduğunu denemek için telefon
tarayıcısında `http://192.168.1.27:4000/health` açılmalı.

**Expo Go'da sınırlamalar:** uzaktan push bildirimi gelmez (uygulama içi bildirimler görünür); mağaza ödemeleri sahte
sağlayıcıyla çalışır; yazı tipi ve tasarım değerleri açılışta API'den okunur.

**Farklı ağdaysan (ör. telefon mobil veride):** `pnpm --filter @rengarenk/mobile exec expo start --tunnel` Metro'yu
tünelden açar, ama API de dışarıdan erişilebilir olmalı; bu durumda canlı sunucu (AWS) ya da geçici bir tünel gerekir.
İstersen bunu birlikte kurarız.

### 8.2 Android emülatörü (isteğe bağlı)
Android Studio ile bir emülatör kur, `pnpm --filter @rengarenk/mobile android`. Emülatörde API adresi olarak yine
`192.168.1.27` kullanılabilir.

### 8.3 Sonra: gerçek uygulama (TestFlight ve Google Play iç test)
Apple ve Google hesapları açılınca EAS ile derlenmiş gerçek uygulama dağıtılır. Push bildirimi, mağaza ödemesi ve
uygulama simgesi ancak burada tam denenir. Adımlar: `eas.json` → `eas build --profile preview` → TestFlight / iç test
bağlantısı → beta kullanıcılarına davet. Bunu hesaplar gelince birlikte kuracağız.

---

## 9. Demo veri ve giriş bilgileri

Demo veri `pnpm --filter @rengarenk/api demo` ile kuruldu (10 Kasım 2026). Hepsi API'nin kendi uçlarından geçtiği için
hak defteri, işlem kaydı, bildirimler, arama ve eşleşmeler tutarlıdır.

### 9.1 Web ve mobil girişi nasıl yapılır (Karar 18)
1. http://localhost:3000/giris (mobilde Giriş ekranı).
2. E-posta: `demo` + telefonun son 7 hanesi + `@ornek.com` (ör. Ayşe `0555 100 00 01` → `demo1000001@ornek.com`,
   Ahmet `0555 200 00 01` → `demo2000001@ornek.com`). Şifre hepsinde `Demo1234`. Demo betiği her çalıştırmada bunları
   yerine koyar.
3. Google ile denemek için "Google ile devam et": yerelde sahte Google sayfası açılır, herhangi bir Gmail adresi ve ad
   yazılır; hesap yoksa üyelik formu dolu gelir.
4. Yeni üyelik `/uye-ol`: telefon kodu yerelde gönderilmez, ekranda "Geliştirme ortamı: kod gönderilmedi, … kutuya
   yazıldı" görünür. Aynı numaraya 60 saniye içinde yeniden kod istenemez; aynı bilgisayardan saatte en çok 20 kod
   (aşılırsa bkz. 11).

### 9.2 Bireysel kullanıcılar (alıcı ve bireysel satıcı)

| Kişi | Telefon | Şehir | Hesapta neler var | Ne denenir |
| --- | --- | --- | --- | --- |
| Ayşe Yılmaz | 0555 100 00 01 | İstanbul, Kadıköy | 2 talep: BMW 3 Serisi 320i (#1000020) ve Toyota Corolla 1.5 (#1000021); Kadıköy Premium ile açık sohbet (araç kartlı, karşılıklı mesaj); Corolla talebine galeriden Elif ve bireysel satıcı Can'dan ilk mesaj; araç favorisi (Mercedes C 200) | Taleplerim, Mesajlarım, sohbet, numara paylaşma, engelleme, yıldız verme, favoriler |
| Mehmet Kaya | 0555 100 00 02 | Ankara, Çankaya | Renault Clio talebi (#1000022); Ankara Güven Oto ile sohbet; Ayşe'nin BMW talebi favoride; 1 destek talebi | Destek, favoriler, sohbet |
| Zeynep Demir | 0555 100 00 03 | İzmir, Karşıyaka | VW Passat talebi (#1000023); Can'dan "kapora" içeren mesaj (Zeynep şikâyet etti); "İstanbul BMW" kayıtlı araması | Kayıtlı arama, şikâyet, uyarı bandı |
| Can Öztürk | 0555 100 00 04 | İstanbul | Bireysel satıcı: Ayşe'nin Corolla ve Zeynep'in Passat taleplerine ilk mesaj attı (biri şikâyetli) | Bireysel satıcı gözünden talep listesi, ilk mesaj hakları, moderasyon sonucu |
| Burak Çelik | 0555 100 00 05 | Bursa, Nilüfer | Dacia Duster talebi (Arazi, SUV ve Pickup) | Kategori farkları |
| Selin Aksoy | 0555 100 00 06 | Antalya, Muratpaşa | Hyundai i20 talebi | Sade alıcı |
| (yeni üye) | 0555 100 00 07 / 08 / 09 | — | Kayıtlı değil | Üyelik, onaylar, ilk ücretsiz talep, sihirbaz |

### 9.3 Galeriler

| Galeri | Sahip / ekip | Telefon | Paket | Portföy | Ne denenir |
| --- | --- | --- | --- | --- | --- |
| Kadıköy Premium Otomotiv (`/galeri/kadikoy-premium-otomotiv`) | Ahmet Şahin (sahip) | 0555 200 00 01 | **Profesyonel** (sahte ödemeyle alındı, kart saklı, otomatik yenileme) | 7 araç yayında: BMW 320i 2021 (#77100003), Toyota Corolla 1.5 2022 (#77100004), Mercedes C 200 2020 (#77100005), VW Passat 1.5 TSI 2020, Honda Civic 1.5 2021, Peugeot 3008 1.5 BlueHDi 2021, Hyundai i20 1.4 2021 | Galeri paneli, portföy, eşleşmeler ("Portföyünüze uyan talepler"), araç kartıyla ilk mesaj, paket ve faturalar, ekip yönetimi, Kurumsal API anahtarı (Profesyonel'de yok, Kurumsal'da) |
| | Elif Arslan (satış temsilcisi) | 0555 200 00 02 | — | — | Çalışan gözünden panel, çalışan başına günlük ilk mesaj sınırı |
| Ankara Güven Oto (`/galeri/ankara-guven-oto`) | Hüseyin Koç (sahip) | 0555 200 00 03 | **30 gün deneme** (10 Aralık 2026'ya kadar) | 3 araç: Renault Clio 2022 (#77100009), Fiat Egea 2021, Ford Focus 2019 | Deneme süresi, paket alma (sahte ödeme), Mehmet ile sohbet |
| İzmir Körfez Otomotiv | Serkan Aydın | 0555 200 00 04 | Başvuru **incelemede** (yetki belgesi uyarılı) | — | Başvuranın gözünden bekleme ekranı; konsolda Galeri başvuruları'ndan onay/ret/belge isteme |

Galeriye giriş: sahibin ya da çalışanın demo e-postası ve şifresiyle giriş yapılır; üst menüde "Galeri paneli" görünür (web `/galeri-paneli`, mobilde Hesabım ›
Galeri paneli).

**Sahte ödeme:** paket ya da hak satın alırken açılan sayfada "Ödemeyi onayla (başarılı)" / "Ödemeyi reddet (başarısız)"
ve abonelikte "Kartı kaydet ve öde" / "yenilemede reddedilecek kart" düğmeleri var. Gerçek para çekilmez.

### 9.4 Yönetim konsolu çalışanları

Giriş: http://localhost:3001 → **Google Workspace ile giriş yap** → (yerelde sahte Google sayfası) e-postayı yaz →
doğrulama uygulamasındaki 6 haneli kod.

Doğrulama kodu iki yoldan alınır:
- **Telefondaki uygulamayla (önerilen):** Google Authenticator / Microsoft Authenticator → "Kurulum anahtarı gir" →
  hesap adı olarak e-postayı, anahtar olarak aşağıdaki sırrı yaz (zamana dayalı).
- **Komutla:** `pnpm --filter @rengarenk/api demo kod moderator@rengarenksite.com` o anki kodu yazar.

| E-posta | Ad | Rol | Doğrulama sırrı (yalnızca yerel) | Neler yapabilir |
| --- | --- | --- | --- | --- |
| devops@kgteknoloji.com.tr | Kemal Çağlar | **Sahip** | (senin uygulamanda kurulu) | Her şey; iade ve tasarım/yasal onayı, çalışan yönetimi |
| yonetici@rengarenksite.com | Deniz Yönetici | Yönetici | `BDH4G5C7VBB5RKZAMYBOELBT2DNMU5YA` | Çoğu modül; iade, fiyat, tasarım için yalnızca öneri; toplu gönderim onayı |
| moderator@rengarenksite.com | Mert Moderatör | Moderatör | `BGWOBAQGL3NJVEXP2LQAG2VCYGNLDDW7` | Şikâyetler, askı, kalıcı engel (onaylı); kişisel veri maskeli |
| destek@rengarenksite.com | Duygu Destek | Destek | `H5LN6OQTZXHRXKL5CCVDI3AVULP4TUP5` | Destek talepleri, küçük hak tanımlama; iade ve KVKK yanıtı için öneri; raporlar (maskeli) |
| operasyon@rengarenksite.com | Oya Operasyon | Operasyon | `Z7WKYLRYKAVMVRQ6JDHZ3PJKCS22O73W` | Galeri başvurusu onayı, destek talepleri, raporlar (maskeli) |
| pazarlama@rengarenksite.com | Pelin Pazarlama | Pazarlama | `VFHNWHK2LMH2QOQF7GJ7CYL4EJ5YLJMY` | Kampanya, kupon, banner, açılış sayfası; toplu gönderim ve tasarım önerisi |
| finans@rengarenksite.com | Fatih Finans | Finans | `UHHHR3VWPPM5PNXOA2KVB26CXZLPAIIG` | Raporlar ve dışa aktarma; iade ve fiyat önerisi |
| izleyici@rengarenksite.com | İlker İzleyici | İzleyici | `HU3JE2USYU4M5GBESFNKGDJOEINY3EGC` | Yalnızca raporlar ve işlem kaydı |

Tam izin matrisi konsolda **Ekip › Roller ve yetkiler** sayfasında. Dört göz kuralı: bir çalışanın isteğini başka biri
onaylar (Sahip hariç); iadeyi yalnızca Sahip onaylar.

> `sahip@rengarenksite.com` eski bir yerel sahip hesabıdır; doğrulama uygulaması daha önce kurulduğu için sırrı bilinmiyor.
> Kendi hesabınla (devops@…) girmen yeterli.

---

## 10. Rol rol deneme senaryoları

### Ziyaretçi (giriş yok)
- Ana sayfada vitrin ve son talepler görünüyor mu; kategoriye tıklayınca talep listesi açılıyor mu.
- Talep listesinde süzgeçler (marka, yıl, bütçe, il), talep detayı, galeri profili ve araç sayfası.

### Bireysel alıcı (Ayşe, 0555 100 00 01)
- Taleplerim: iki talep, görüntülenme sayıları; "Kapat", "Uzat", "Öne çıkar" (hak ve sahte ödeme).
- Mesajlarım: Kadıköy Premium ile sohbet (araç kartı), Elif ve Can'ın ilk mesajları; yanıtla, numara paylaş, engelle.
- Sohbet sonrası galeriye yıldız ver; Bildirimler zili; Ayarlar › Bildirimler, İletişim, Gizlilik (verilerimi indir).
- Yeni talep: ikinci talep hakkı kullanıldığı için üçüncü talepte hak satın alma ekranı çıkmalı.

### Bireysel satıcı (Can, 0555 100 00 04)
- Talep listesinden bir talebe ilk mesaj; günlük ilk mesaj hakkı sayacı; aynı talebe ikinci ilk mesaj engeli.
- Zeynep'in şikâyeti konsolda karara bağlanınca Can'a uyarı/askı bildirimi.

### Galeri sahibi (Ahmet, 0555 200 00 01)
- Galeri paneli: portföy (7 araç), araç ekle (en az 6 fotoğraf), toplu yükleme (Excel), eşleşmeler, bölgede aranan modeller.
- Ayşe'nin BMW talebine yazılan sohbet; Zeynep'in Passat talebi İzmir'de (il farklı) eşleşme listesinde nasıl görünüyor.
- Paket: Profesyonel; üst pakete geçiş (Kurumsal), iptal; faturalar ve e-posta (Mailpit).
- Ekip: Elif'in rolü ve günlük sınırı; yeni davet (ör. 0555 200 00 05).

### Galeri çalışanı (Elif, 0555 200 00 02)
- Satış temsilcisi yetkileri: ekip ve paket ekranları kısıtlı; ilk mesaj sınırı.

### Deneme galerisi (Hüseyin, 0555 200 00 03)
- Deneme süresi uyarıları, paket alma (sahte ödeme), Mehmet ile sohbet.

### Başvurusu bekleyen galeri (Serkan, 0555 200 00 04)
- Başvuru durumu ekranı. Konsolda onaylanınca 30 gün deneme başlar ve bildirim gider.

### Konsol
- **Sahip (sen):** Onay kuyruğu, Tasarım değerleri (ör. mavi üstündeki yazıyı beyaz yap → onaya gönder → onayla),
  Yasal metinler, İade öner/onayla (yalnızca sahte sağlayıcı), Sistem sağlığı.
- **Moderatör:** Moderasyon kuyruğunda Zeynep'in kapora şikâyeti ve otomatik "yasaklı kelime" kaydı → karar (uyar/askı).
- **Destek:** Mehmet'in destek talebi → yanıtla → memnuniyet sorusu.
- **Operasyon (ya da Yönetici):** Galeri başvuruları › İzmir Körfez Otomotiv → belgeler → onay / ret / belge iste.
- **Pazarlama:** segment (ör. İstanbul alıcıları) → kampanya; banner ve vitrin; açılış sayfası.
- **Finans:** Ödemeler › Kadıköy'ün abonelik siparişi ve faturası.
- **İzleyici:** raporlar açılır, düzenleme düğmeleri görünmez.
- **Yönetici:** Kullanıcılar ve galeriler kartı (maskeli iletişim, gerekçeyle açma), hak tanımlama, özellik anahtarları.

---

### SMS (İleti Merkezi, kapalı yedek) denemesi
SMS 22 Kasım 2026'dan beri yalnızca doğrulama kodunun yedeği; kullanıcıya bildirim ya da kampanya SMS'i gitmez.
- Hesap durumu, SMS göndermeden: `pnpm --filter @rengarenk/api sms:dene` (bakiye, onaylı başlıklar, `SMS_SENDER_ID` onaylı mı).
- Deneme SMS'i (bakiyeden düşer): `pnpm --filter @rengarenk/api sms:dene 05XXXXXXXXX`.
- Gerçek kodla deneme: `.env`'de `SMS_PROVIDER=iletimerkezi` (yerelde `VERIFY_CHANNELS` varsayılanı `sms`), API'yi
  yeniden başlat, üyelikte kendi numaranı yaz. Bu sırada kod ekranda görünmez ve yazılan her numaraya SMS gönderilmeye
  çalışılır; denemeden sonra `SMS_PROVIDER=console`'a geri dön.

## 11. Sorun giderme

| Belirti | Sebep ve çözüm |
| --- | --- |
| Ana sayfa boş, her şey hata veriyor | Docker servisleri kapanmış olabilir: `pnpm infra:up`. (Artık kendiliğinden açılmaları gerekir.) |
| "rengarenk rolü mevcut değil" | Yanlış porta bağlanılmış; PostgreSQL 5433'te. |
| "Yeni kod için biraz bekle" | Aynı numaraya 60 sn içinde ikinci kod. Bekle ya da başka demo numarası kullan. |
| "Çok fazla istek" (doğrulama kodu) | Saatte 20 kod sınırı. Yalnızca yerelde: `docker exec rengarenk-redis-1 sh -c "redis-cli --scan --pattern 'rl:otp:ip:*' \| xargs -r redis-cli del"` |
| Konsolda "kod geçersiz" | Telefonun saati otomatik olmalı; aynı kod ikinci kez kullanılamaz, 30 sn bekleyip yeni kodu dene. |
| Telefonda uygulama API'ye bağlanmıyor | `apps/mobile/.env.local` adresi, güvenlik duvarı kuralı, aynı Wi-Fi, ağ profili "Özel". Telefonda `http://192.168.1.27:4000/health` açılmalı. |
| E-posta gelmedi | Yerelde e-postalar gerçekten gitmez; http://localhost:8025 (Mailpit). |
| Bildirim ya da eşleşme gelmiyor | İşçi çalışıyor mu: `pnpm --filter @rengarenk/api dev:worker`. |
| Demo veriyi baştan kurmak | Yerel veritabanını sıfırlamak geri alınamaz; önce bana söyle, birlikte yapalım (göçler + seed + demo). |
