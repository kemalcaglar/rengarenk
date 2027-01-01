# Canlı ortam el kitabı

Rengarenk canlıda AWS'de, `eu-central-1` (Frankfurt) bölgesinde çalışır (Karar 37, T06; 12 Kasım 2026'da AWS'ye
değişti): Amazon Lightsail'de tek sunucuda Docker Compose, PostgreSQL aynı sunucuda. Alan adı rengarenksite.com. Bu belge ilk kurulumu, günlük işleri ve geri almayı anlatır. Sunucu 12 Kasım 2026'dan beri kapalı test ortamı
olarak açık (aşağıda); açılıştan önce canlı sunucu olur. Denemeler bu bilgisayarda **canlı provasıyla** da yapılabilir.

## Uygulama sunucusunda neler çalışır

| Servis                       | İmaj              | Görev                                                                                   |
| ---------------------------- | ----------------- | --------------------------------------------------------------------------------------- |
| caddy                        | caddy:2.10        | 80/443, TLS sertifikasını kendisi alır ve yeniler; alan adlarını servislere yönlendirir |
| api                          | rengarenk-api     | NestJS API (:4000, dışarıya yalnızca Caddy üzerinden)                                   |
| worker                       | rengarenk-api     | Outbox aktarıcısı, onay yürütme, süre dolumları (`node dist/worker.js`)                 |
| web                          | rengarenk-web     | Kullanıcı sitesi (rengarenksite.com)                                                    |
| admin                        | rengarenk-admin   | Yönetim konsolu (yonetim.rengarenksite.com)                                             |
| migrate                      | rengarenk-migrate | Tek seferlik: veritabanı göçleri (`prisma migrate deploy`)                              |
| redis, opensearch, seaweedfs | resmî imajlar     | Önbellek ve hız sınırı, arama, dosya deposu (S3)                                        |

## İlk kurulum (12–13 Kasım 2026'da yapıldı; yeniden kurulum için)

0. **KVKK:** AWS ile standart sözleşme imzalanmış ve 5 iş günü içinde Kurum'a bildirilmiş olmalı (Karar 37).
   Gerçek kullanıcı verisi bundan önce canlıya girmez.
1. **Sunucu:** Lightsail, `eu-central-1`, Ubuntu; statik IP; güvenlik duvarında yalnızca 80/443 ve SSH. Kurulum
   `rengarenk` AWS CLI profiliyle (IAM kullanıcısı `rengarenk-kurulum`). Docker Engine ve compose eklentisi. `deploy` adında bir kullanıcı, `/srv/rengarenk` klasörü.
2. **DNS:** `rengarenksite.com`, `www`, `api`, `yonetim` kayıtları uygulama sunucusunun IP adresine.
3. **Dosyalar:** bu klasördeki `compose.prod.yml` ve `Caddyfile` → `/srv/rengarenk/`.
4. **Ortam değişkenleri:** `.env.prod.example`'dan `/srv/rengarenk/.env.prod`. İade yürütücü için ayrıca `.env.iade.example`'dan `/srv/rengarenk/.env.iade` (yalnızca `iade-yurutucu` kapsayıcısı okur; iyzico iade bilgileri yalnızca burada). Değerlerin SOPS ile
   şifreli kopyası depoda (`deploy/sirlar/`, aşağıda "Sırlar"). Canlı kipte API
   eksik değerle açılmaz; neyin eksik olduğunu günlüğe yazar.
5. **Dosya deposu anahtarları:** `seaweedfs.s3.example.json`'dan `/srv/rengarenk/seaweedfs.s3.json`.
   5a. **Yedek:** `postgres/` ve `yedek/` klasörleri → `/srv/rengarenk/`, `.env.yedek.example`'dan `/srv/rengarenk/.env.yedek`
   (aşağıda "Yedek ve geri yükleme").
6. **Google ile yönetim girişi (T10):** Google Cloud Console › API'ler ve Hizmetler › Kimlik bilgileri ›
   OAuth istemci kimliği (Web uygulaması). Yetkili yönlendirme adresi:
   `https://yonetim.rengarenksite.com/api/oturum/google/donus`. İzin ekranı türü: Dahili (yalnızca Workspace
   hesapları). Kimlik ve gizli anahtar `.env.prod` içine (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).
7. **İmajlar:** sunucuda derlenir (sahip kararı, 19 Kasım 2026); sunucu anahtarı GitHub'a girmez, `deploy.yml`
   kullanılmaz. Adımlar aşağıda "Sürüm kurma".
8. **İlk sürüm:** sahibin onayıyla "Sürüm kurma" adımları: göçler çalışır, servisler açılır.
9. **İlk Sahip hesabı** (bir kez):
   `docker compose -f compose.prod.yml run --rm api node dist/cli/sahip.js <şirket e-postası> "<ad soyad>"`.
   Sonra yönetim konsoluna Google hesabıyla girilir; ilk girişte doğrulama uygulaması kurulur.
10. **Yönetim konsolunu kısıtla (karar sahibin, `docs/CANLIYA-GECIS.md` bölüm 5):** `Caddyfile` içinde `yonetim` bloğuna
    şirket ağı ve VPN IP listesi; ya da şimdiki gibi Google Workspace girişi ve zorunlu iki adımlı doğrulama.

## Kapalı test ortamı (12 Kasım 2026'dan beri)

KVKK standart sözleşmesi bildirilene kadar sunucu bir test ortamıdır. 15 Aralık 2026'dan beri beta herkese açık (443); sahip gerçek kişi
verisini kapalı test olarak kabul etti, canlıya geçmeden test kullanıcıları silinir.

| Konu            | Değer                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Sunucu          | Lightsail `rengarenk-1`, `eu-central-1a`, Ubuntu 24.04, `large_3_0` (8 GB, 2 vCPU, 160 GB), 4 GB takas                                |
| Sabit IP        | `rengarenk-ip` → 63.184.9.173 (IPv6 da açık)                                                                                          |
| SSH             | `ssh -i ~/.ssh/rengarenk_lightsail deploy@63.184.9.173` (anahtar yalnızca sahibin bilgisayarında)                                     |
| Güvenlik duvarı | 80 herkese (yalnızca TLS sertifikası ve HTTPS'e yönlendirme); 443 herkese (15 Aralık 2026, beta testi), 22 sahibin adreslerine        |
| Adresler        | `rengarenksite.com` (site; `www` ve `beta` oraya yönlenir, 25 Aralık 2026), `api.`, `yonetim.`                                        |
| Klasör          | `/srv/rengarenk`: `compose.prod.yml`, `Caddyfile`, `.env.prod`, `.env.iade`, `.env.yedek`, `seaweedfs.s3.json`, `postgres/`, `yedek/` |

- Sırlar sunucuda `openssl rand` ile üretildi; `.env.prod` sunucuda, şifreli kopyası depoda (aşağıda "Sırlar").
  `TAG`, `POSTGRES_PASSWORD` ve `WEB_HOSTS` de bu dosyada (`--env-file .env.prod`).
- İmajlar GitHub'a gitmeden sunucuda derlenir: `git archive HEAD` → `~/kaynak`, `~/derle.sh` (etiket
  `test-<commit>`). Canlıda da aynı yol kullanılır (sahip kararı, 19 Kasım 2026); `deploy.yml` kullanılmaz.
- **Sürüm kurma** (her seferinde sahibin onayıyla; önce commit GitHub'a gönderilir):
  1. Bu bilgisayarda `git archive --format=tar.gz HEAD` → sunucuya kopyala, `~/kaynak`'a aç, commit kısaltmasını
     `~/kaynak/.surum`'a yaz.
  2. `(setsid nohup bash ~/derle.sh > ~/derle.log 2>&1 &)`; `~/derle.log` sonunda `BITTI test-<commit>` yazınca biter.
  3. `/srv/rengarenk`'te `.env.prod`'un yedeği `.env.prod.yedek-<commit>`, sonra `TAG=test-<commit>`.
  4. `C="docker compose -f compose.prod.yml --env-file .env.prod"`; `$C --profile migrate run --rm migrate`,
     `$C up -d --no-deps web api admin worker` (iade yürütücüsü ayrı sürümde kalır; ona dokunulmaz).
  5. Duman testi (`curl --resolve <alan>:443:127.0.0.1`): `api.` `/health` 200, `beta.` 200, `yonetim.` 307 (girişe
     yönlendirir); günlüklerde hata yok.
- **Disk ve eski imajlar:** her sürüm dört imaj bırakır ve derleme önbelleği büyür (1 Ocak 2027'de disk %80'e
  ulaşmıştı: 62 GB eski imaj, 54 GB önbellek). Çalışan sürüm, önceki sürüm (geri dönüş) ve iade yürütücünün sürümü
  kalır; kalanlar `docker rmi`. Önbellek pazar günleri kendiliğinden `docker builder prune -f --keep-storage 10GB`
  (`yedek/crontab`). Disk %85'i aşarsa sahibe kritik uyarı gelir (Sistem sağlığı › Sunucu diski). Geri dönüş:
  `.env.prod`'da `TAG=test-<önceki>`, `up -d --no-deps web api admin worker`.
- Sahibin IP adresi değişirse: `aws lightsail put-instance-public-ports --profile rengarenk --region eu-central-1
  --instance-name rengarenk-1 ...` ile 443 ve 22 kuralındaki adres güncellenir.
- Google OAuth (13 Kasım 2026): iki ayrı Google Cloud projesi. `rengarenk-yonetim` kitlesi Dahili (yalnızca
  Workspace), dönüş `https://yonetim.rengarenksite.com/api/oturum/google/donus` (`GOOGLE_CLIENT_*`); `rengarenk-uye`
  kitlesi Harici, yayında (21 Kasım 2026), dönüş adresleri `https://beta.rengarenksite.com/api/oturum/google/donus`
  ve `https://rengarenksite.com/api/oturum/google/donus` (`USER_GOOGLE_CLIENT_*`, `USER_AUTH_PROVIDER=google`).
  Logo, gizlilik politikası ve alan adı doğrulaması (marka incelemesi) kök alan adı açılınca. Sahip hesabı `sahip` komutuyla açıldı.
- E-posta (13 Kasım 2026): SES'te `rengarenksite.com`, `bildirim.` ve `bulten.` alt alan adları doğrulandı (DKIM,
  MAIL FROM `posta.*`), yapılandırma kümeleri `rengarenk-islemsel` / `rengarenk-ticari`, SMTP kimliği ayrı IAM
  kullanıcısıyla, `EMAIL_PROVIDER=smtp`. Üretim erişimi verildi (günde 50.000 e-posta; 19 Kasım 2026'da doğrulandı).
- Telefon kodu (13 Kasım 2026, sahip isteği): İleti Merkezi'nin `APITEST` başlığı kodu değil sabit bir deneme metni
  gönderdiği için WhatsApp hazır olana kadar `VERIFY_CHANNELS=ekran` ve `KAPALI_TEST=1`: kod gönderilmez, ekrandaki
  kutuya yazılır. 6 Aralık 2026'dan beri `whatsapp,ekran`: kod WhatsApp'tan gider, yalnızca o reddederse ekranda. Site herkese açılmadan önce ikisi de kaldırılır (`ekran` tek başına canlıda açılmaz, env.ts).
- Galeri denemesi (23 Kasım 2026, sahip kararı): `GALLERY_VERIFY_PROVIDER=fake`, `EIDS_PROVIDER=fake`,
  `PAYMENT_PROVIDER=fake`. Canlı ayarlarda yalnızca `KAPALI_TEST=1` iken izinli (env.ts); para hareketi ve fatura yok.
  Herkese açılırken üçü `none` yapılır. Davranışları `docs/GALERI-TEST-REHBERI.md`'de.
- Yapay zekâ (7 Aralık 2026): `AI_PROVIDER=bedrock` (Amazon Nova 2 Lite, AB profili; Claude Haiku 5.5 AWS kotası
  açılınca). Teknik özellikler elle girilir; eski `AI_ARASTIRMA_*` ayarları artık okunmaz.
  İstekler maskelenir; kapalı testte gerçek kullanıcı verisi yok. Garajım anahtarı (`garaj`) test sunucusunda açık.
- Yedek, izleme ve SOPS 1 Ocak 2027'de kuruldu (aşağıda). Bekleyen: GlitchTip (hata ayrıntısı; alt alan adı için DNS
  kaydı ister), Route 53 dış yoklaması (kurulum kullanıcısına yetki ister).
- SMS (22 Kasım 2026, sahip kararı: SMS'in yerine WhatsApp): sunucuda `SMS_PROVIDER=none`, kapalı yedek. İleti Merkezi
  anahtarları `.env.prod`'da duruyor; yedek açılırsa `SMS_PROVIDER=iletimerkezi`, `SMS_SENDER_ID=RENGARENK` (başlık
  onaylanınca) ve `VERIFY_CHANNELS=whatsapp,sms`.
- WhatsApp (6 Aralık 2026'dan beri açık): `WHATSAPP_PROVIDER=meta`, `WHATSAPP_TOKEN` (gizli klasörde `whatsapp.txt`),
  `WHATSAPP_PHONE_NUMBER_ID=1468682769663973`, `VERIFY_CHANNELS=whatsapp,ekran` (WhatsApp reddederse kapalı testte kod
  ekranda). Değişiklikten sonra yalnızca `api` ve `worker` yeniden açılır (`up -d --no-deps --force-recreate api worker`;
  iade yürütücüsüne dokunulmaz). Yedek `.env.prod.yedek-whatsapp-20261206`.

### Veri aktarımı (13 Kasım 2026, sahip kararı)

Test sunucusunun veritabanı sıfırlandı ve yereldeki katalog ile ayarlar taşındı: katalogun 10 tablosu (galeri
kökenli temsilî fotoğraflar hariç), kategoriler ve şema sürümleri, yardım makaleleri, yasaklı kelimeler, yapay zekâ
ayarı, yasal metin taslakları, tasarım ve ana sayfa düzeni sürümleri, içerik ayarı, kuponlar, açılış sayfaları,
segmentler, özellik anahtarları. Kullanıcı, çalışan ve işlem kaydı taşınmaz. Önceki veritabanının yedeği sunucuda
`~/aktarim/sunucu-oncesi-20261113.dump`. Tekrarlamak için:

1. Yerelde `python deploy/veri-aktar.py aktarim.sql`, dosyayı sunucuya kopyala.
2. Sunucuda `api worker iade-yurutucu web admin` durdurulur; veritabanı silinip yeniden açılır
   (`DROP DATABASE rengarenk WITH (FORCE)`), `--profile migrate run --rm migrate`, sonra
   `psql -U rengarenk -d rengarenk -q < aktarim.sql`. API açılmadan yüklenmeli: kategoriler ve yardım makaleleri
   tablo boşsa açılışta yeniden üretilir. Tetikleyiciler kapatılmaz.
3. Depodaki katalog fotoğrafları (`catalog_images.storage_key`) SeaweedFS'e `weed filer.copy` ile kopyalanır.
4. Redis boşaltılır, `up -d`. İşçi açılışta katalog kaynaklarını yoklar: yerel geride kaldıysa sunucu yeni sürümü
   çeker; birebir eşitlik için önce yerelde işçiyi bir kez çalıştır.

## Günlük işler

| İş         | Komut (sunucuda, `/srv/rengarenk`)                                                           |
| ---------- | -------------------------------------------------------------------------------------------- |
| Yeni sürüm | Yukarıda "Sürüm kurma" (sahibin onayıyla)                                                    |
| Geri alma  | `.env.prod`'da `TAG`'i önceki `test-<commit>` yap, `$C up -d` (göçler geriye uyumlu yazılır) |
| Günlükler  | `docker compose -f compose.prod.yml logs -f api worker`                                      |
| Durum      | `docker compose -f compose.prod.yml ps`                                                      |
| Bakım modu | Yönetim konsolu › Sistem › Özellik anahtarları ve bakım (kod ve dağıtım gerekmez)            |

## Canlı provası (bu bilgisayarda)

Canlı yapılandırmayı olduğu gibi kullanır; yalnızca PostgreSQL eklenir, Caddy alan adı yerine yerel portlardan
yayın yapar ve değerler `prova/prova.env` içindeki uydurma değerlerdir. Proje adı `rengarenk-prova` olduğu için
geliştirme kapsayıcılarına dokunmaz. Komutlar depo kökünden (PowerShell'de `$env:TAG='prova'`):

```bash
R=ghcr.io/kemalcaglar/rengarenk
docker build -f apps/api/Dockerfile --target runtime -t $R-api:prova .
docker build -f apps/api/Dockerfile --target migrate -t $R-migrate:prova .
docker build -f apps/web/Dockerfile --build-arg APP=web --build-arg NEXT_PUBLIC_API_URL=http://localhost:14000 -t $R-web:prova .
docker build -f apps/web/Dockerfile --build-arg APP=admin -t $R-admin:prova .

export TAG=prova
P="-f deploy/compose.prod.yml -f deploy/prova/compose.prova.yml"
docker compose $P up -d postgres redis
docker compose $P run --rm migrate          # göçler
docker compose $P up -d                     # her şey
docker compose $P down -v                   # bitince sil (veriler dahil)
```

Adresler: web http://localhost:18080, API http://localhost:14000, konsol http://localhost:13001.

## Yedek ve geri yükleme (Karar 56; 1 Ocak 2027)

- **Veritabanı:** pgBackRest (`postgres/Dockerfile`: PostgreSQL 16 + pgBackRest, ayar `postgres/pgbackrest.conf`).
  WAL arşivi açık (`archive_mode=on`, `archive_timeout=300`): her değişiklik en geç 5 dakikada İrlanda'ya gider.
  Depo Lightsail bucket `rengarenk-yedek-14cd0fa3` (eu-west-1, AES-256 şifreli): `/gunluk` her gece 03.30 tam yedek,
  30 tane; `/aylik` ayın 1'inde tam yedek, 12 tane. Sırlar `/srv/rengarenk/.env.yedek`'te (`PGBACKREST_REPO*`);
  dolu kopyası sahibin gizli klasöründe `yedek-pgbackrest.conf` — **sunucu kaybolursa yedek yalnızca bununla açılır.**
- **Sunucunun tamamı:** Lightsail otomatik anlık görüntü her gece 04.00 (Türkiye), son 7 gün (dosya deposu dahil).
- **Betik:** `yedek/yedek.sh` (deploy kullanıcısının cron'u, `yedek/crontab`; günlük `~/yedek.log`):
  `gunluk`, `artimli` (WAL arşivinin durumu), `istek` (konsoldan istenen test), `test` (ayın 2'sinde 05.00).
  Her iş `backup_runs`'a satır yazar; Konsol › Sistem sağlığı ve yedek gösterir. Tam yedek 36 saati geçerse, WAL
  2 saattir yazılamıyorsa ya da test hata verirse sahibe kritik uyarı (`yedek` kuralı).
- **Geri yükleme testi:** son yedek ayrı bir kapsayıcıya ve birime (`rengarenk-geri-yukleme-testi`) geri yüklenir,
  arşivleme kapalı açılır, üye/talep sayılır, birim silinir. Canlıya dokunmaz. İlk test 1 Ocak 2027: 1,5 dakika.
- **Gerçek geri yükleme** (yalnızca sahibin onayıyla; canlı veri değişir): `C="docker compose -f compose.prod.yml
  --env-file .env.prod"`; önce `$C stop api worker web admin iade-yurutucu postgres`, sonra
  `docker run --rm --env-file .env.yedek -v rengarenk_pg_data:/var/lib/postgresql/data -u postgres --entrypoint
  pgbackrest rengarenk-postgres:16-pgbackrest --stanza=rengarenk --delta restore` (belirli ana dönmek için
  `--type=time "--target=2027-01-05 14:30:00+03"`), sonra `$C up -d`. Yeni sunucuda önce `.env.yedek` gizli klasördeki
  dosyadan yazılır.

## İzleme (1 Ocak 2027)

- **İçeriden:** işçi dakikada bir servisleri ve sunucu diskini yoklar (`health_samples`); bir servis 3 dakikadır yanıt
  vermiyorsa, son 15 dakikada API isteklerinin %5'inden fazlası 5xx ile bittiyse ya da disk %85'i aştıysa sahibe
  kritik uyarı (`sistem` kuralı: konsolda ve şirket e-postasına).
- **Lightsail alarmları** (kişi: sahibin şirket e-postası; AWS'nin doğrulama e-postası onaylanmalı):
  `rengarenk-1-durum` (sunucu durum denetimi, veri gelmezse de alarm), `rengarenk-1-islemci` (30 dk %90 üstü),
  `rengarenk-1-patlama-kapasitesi` (%10 altı).
- **Bekleyen:** dışarıdan HTTP yoklaması (Route 53 sağlık denetimi + SNS e-postası; `rengarenk-kurulum` kullanıcısına
  `route53:*HealthCheck*`, `cloudwatch:PutMetricAlarm`, `sns:CreateTopic/Subscribe` yetkisi gerekir) ve hata ayrıntısı
  için GlitchTip (`hata.` alt alan adı için DNS kaydı).

## Sırlar (SOPS; 1 Ocak 2027)

- `.env.prod`, `.env.iade`, `.env.yedek` ve `seaweedfs.s3.json`'un şifreli kopyası `deploy/sirlar/` altında (SOPS +
  age, kural `.sops.yaml`). Gizli anahtar sahibin gizli klasöründe `sops-age-anahtari.txt`; ikinci bir kopyası şifre
  yöneticisinde ya da çevrimdışı bir bellekte durmalı (anahtar kaybolursa şifreli kopyalar açılmaz).
- Araçlar `Rengarenk Proje Harici\araclar\` (`sops.exe` 3.13.3, sağlama doğrulandı; `age.exe` 1.4.0).
- Sunucudaki dosyalardan biri her değiştiğinde: `bash deploy/sirlar/guncelle.sh` (iner, şifrelenir, açılıp
  sunucudakiyle karşılaştırılır, düz kopya silinir) ve commit.
- Açmak: `SOPS_AGE_KEY_FILE=<gizli>/sops-age-anahtari.txt sops decrypt deploy/sirlar/env.prod.sops.env`.

## Diğer

- E-posta: Amazon SES (Karar 50) hazır: alan adı doğrulandı, üretim erişimi verildi.
