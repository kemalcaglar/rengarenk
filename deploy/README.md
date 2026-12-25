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
   şifreli kopyası depoya konacak (`deploy/secrets.prod.enc.env`; henüz kurulmadı, `docs/CANLIYA-GECIS.md` bölüm 5). Canlı kipte API
   eksik değerle açılmaz; neyin eksik olduğunu günlüğe yazar.
5. **Dosya deposu anahtarları:** `seaweedfs.s3.example.json`'dan `/srv/rengarenk/seaweedfs.s3.json`.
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

| Konu            | Değer                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Sunucu          | Lightsail `rengarenk-1`, `eu-central-1a`, Ubuntu 24.04, `large_3_0` (8 GB, 2 vCPU, 160 GB), 4 GB takas                         |
| Sabit IP        | `rengarenk-ip` → 63.184.9.173 (IPv6 da açık)                                                                                   |
| SSH             | `ssh -i ~/.ssh/rengarenk_lightsail deploy@63.184.9.173` (anahtar yalnızca sahibin bilgisayarında)                              |
| Güvenlik duvarı | 80 herkese (yalnızca TLS sertifikası ve HTTPS'e yönlendirme); 443 herkese (15 Aralık 2026, beta testi), 22 sahibin adreslerine |
| Adresler        | `rengarenksite.com` (site; `www` ve `beta` oraya yönlenir, 25 Aralık 2026), `api.`, `yonetim.`                                 |
| Klasör          | `/srv/rengarenk`: `compose.prod.yml`, `Caddyfile`, `.env.prod`, `.env.iade`, `seaweedfs.s3.json`                               |

- Sırlar sunucuda `openssl rand` ile üretildi; `.env.prod` yalnızca sunucuda (SOPS kurulunca şifreli kopyası depoya).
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
- **Eski imajlar** (3 Aralık 2026'da sahip isteğiyle temizlendi): her sürüm dört imaj bırakır. Çalışan sürüm, önceki iki
  sürüm (geri dönüş) ve iade yürütücünün sürümü kalır; kalanlar `docker rmi`, derleme artıkları `docker builder prune
  --filter until=48h`. Geri dönüş: `.env.prod`'da `TAG=test-<önceki>`, `up -d --no-deps web api admin worker`.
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
- Bekleyenler: yedek, izleme, SOPS.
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

## Henüz kurulmayanlar

- Yedek: pgBackRest ile günlük tam, sürekli artımlı yedek; başka bir AB bölgesindeki Lightsail depolama alanına (`eu-west-1`); ayda bir geri yükleme provası (Karar 56).
  Konsol › Sistem sağlığı ve yedek yedek bilgisini `backup_runs` tablosundan okur. Yedekleme betiği her çalışmada bir
  satır yazar (kişisel veri içermez):

  ```sql
  INSERT INTO backup_runs (id, kind, status, size_bytes, location, started_at, finished_at)
  VALUES (gen_random_uuid(), 'tam', 'basarili', 30064771072, 'Lightsail depolama · eu-west-1', now() - interval '41 min', now());
  -- kind: tam | artimli | geri_yukleme_testi · status: istendi | calisiyor | basarili | hata
  ```

  Konsoldaki "Geri yükleme testini şimdi başlat" `status = 'istendi'` bir `geri_yukleme_testi` satırı açar. Sunucudaki
  zamanlanmış görev bu satırı alır (`calisiyor`), yedeği ayrı bir ortama geri yükler (canlıya dokunmaz), bitince
  `basarili` ya da `hata` ve `started_at`/`finished_at` yazar. Görev ayda bir kendiliğinden de çalışır.
- İzleme: Prometheus, Grafana, Loki, Alertmanager, GlitchTip (Teknik tasarım §13). API `/metrics` hazır.
- SOPS ile şifreli `.env.prod`.
- E-posta: Amazon SES (Karar 50) hazır: alan adı doğrulandı, üretim erişimi verildi.
