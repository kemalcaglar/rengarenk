-- Gerçek EİDS (Ticaret Bakanlığı belgeleri, Faz 1 ve Faz 2; sahip onayı 25 Aralık 2026). Kişi bir kez e-Devlet ile
-- doğrulanır (kullanıcı kodu), araç sorgusu anında yanıt verir. T.C. kimlik numarası artık alınmaz; "istek aç, bekle"
-- varsayımının referans alanı kalkar. Garajda doğrulanmış araç kalmadığı için (25 Aralık 2026 sıfırlama) sütunlar
-- veri kaybı olmadan silinir.
ALTER TABLE "garage_vehicles" DROP COLUMN "tckn_sealed";
ALTER TABLE "garage_vehicles" DROP COLUMN "eids_reference";
ALTER TABLE "garage_vehicles" ADD COLUMN "eids_make" TEXT;
ALTER TABLE "garage_vehicles" ADD COLUMN "eids_model" TEXT;
ALTER TABLE "garage_vehicles" ADD COLUMN "eids_year" TEXT;
ALTER TABLE "garage_vehicles" ADD COLUMN "eids_until" TIMESTAMPTZ(3);

ALTER TABLE "portfolio_vehicles" ADD COLUMN "eids_make" TEXT;
ALTER TABLE "portfolio_vehicles" ADD COLUMN "eids_model" TEXT;
ALTER TABLE "portfolio_vehicles" ADD COLUMN "eids_year" TEXT;
ALTER TABLE "portfolio_vehicles" ADD COLUMN "eids_until" TIMESTAMPTZ(3);
ALTER TABLE "portfolio_vehicles" ADD COLUMN "eids_verified_at" TIMESTAMPTZ(3);

CREATE TABLE "eids_identities" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "tax_no" TEXT,
  "user_code" TEXT,
  "first_name" TEXT,
  "last_name" TEXT,
  "phone" TEXT,
  "provider" TEXT NOT NULL,
  "verified_at" TIMESTAMPTZ(3) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "revoked_at" TIMESTAMPTZ(3),
  "revoke_reason" TEXT,
  "purged_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "eids_identities_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "eids_identities_account_id_revoked_at_expires_at_idx" ON "eids_identities"("account_id", "revoked_at", "expires_at");
CREATE INDEX "eids_identities_user_id_idx" ON "eids_identities"("user_id");
CREATE INDEX "eids_identities_expires_at_idx" ON "eids_identities"("expires_at");
ALTER TABLE "eids_identities" ADD CONSTRAINT "eids_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "eids_identities" ADD CONSTRAINT "eids_identities_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "eids_sessions" (
  "id" UUID NOT NULL,
  "token_hash" TEXT NOT NULL,
  "user_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "platform" TEXT NOT NULL,
  "target" TEXT,
  "status" TEXT NOT NULL DEFAULT 'bekliyor',
  "note" TEXT,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "done_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "eids_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "eids_sessions_platform_check" CHECK ("platform" IN ('web', 'mobil')),
  CONSTRAINT "eids_sessions_status_check" CHECK ("status" IN ('bekliyor', 'tamam', 'hata'))
);
CREATE UNIQUE INDEX "eids_sessions_token_hash_key" ON "eids_sessions"("token_hash");
CREATE INDEX "eids_sessions_created_at_idx" ON "eids_sessions"("created_at");
ALTER TABLE "eids_sessions" ADD CONSTRAINT "eids_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "eids_sessions" ADD CONSTRAINT "eids_sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Aynı taşıt için birden fazla galeri yetkilendirilebilir (Bakanlık uygulama esasları, madde 3): ilanlar birbirini
-- fiyatıyla gösterir. Tek açık ilan kuralı artık galeri başına.
DROP INDEX "portfolio_vehicles_open_plate";
CREATE UNIQUE INDEX "portfolio_vehicles_open_plate" ON "portfolio_vehicles"("account_id", "plate")
  WHERE "plate" IS NOT NULL AND "status" IN ('PENDING_EIDS', 'PUBLISHED', 'PASSIVE');
