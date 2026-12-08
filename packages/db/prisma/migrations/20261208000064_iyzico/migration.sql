-- iyzico (8 Aralık 2026, sahip kararı; Karar 12, 38): ödeme kuruluşunun ödeme no'su iade için ödeme satırında
-- (ödeme satırı yalnızca eklenir; değer eklemede yazılır), ödeme formunun anahtarı siparişte (dönüş gelmezse işçi sorar).
ALTER TABLE "payments" ADD COLUMN "provider_ref" TEXT;
ALTER TABLE "orders" ADD COLUMN "provider_token" TEXT;
