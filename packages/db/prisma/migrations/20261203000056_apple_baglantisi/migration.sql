-- Apple ile giriş bağlantısı (Karar 18, 31): hesap kapanınca Apple'da kesilebilmesi için yenileme anahtarı şifreli saklanır.
ALTER TABLE "users" ADD COLUMN "apple_refresh" TEXT;
ALTER TABLE "pending_signups" ADD COLUMN "apple_refresh" TEXT;
