-- Eksik araç bildirimleri KVKK'ya bağlanır (sahip isteği, 15 Aralık 2026): periyodik imhada 1 yılı dolan bildirimin
-- notu silinir ve kişiyle bağı kopar (user_id NULL); satır kalır (marka, model, yıl katalog için).
ALTER TABLE "catalog_missing_reports" ALTER COLUMN "user_id" DROP NOT NULL;
ALTER TABLE "catalog_missing_reports" ADD COLUMN "purged_at" TIMESTAMPTZ(3);
