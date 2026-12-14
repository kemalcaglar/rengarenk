-- Yeni katalog (14 Aralık 2026, sahip kararı; docs/KATALOG-YENI.md): araç kataloğunun tek kaynağı sahibin elle derlediği
-- dosyalardır. Eski kaynakların (TSB, vehicle-makes-models, Wikidata, ADEME, VehiclesDB, yerli liste, ana liste) bütün
-- verisi, ad eşlemeleri, kasa kuşakları, eski teknik özellikler ve donanımlar, Wikimedia Commons ve eski araç
-- fotoğrafları sahibin isteğiyle silinir. "Kaynaktan düşen kayıt silinmez" kuralı (Karar 33) bu bir kerelik temizlikte
-- geçici olarak kapatılır, sonra yeniden açılır.

-- 1) Eski kaynaklara bağlı tablolar kalkar
DROP TABLE "catalog_variant_specs";
DROP TABLE "catalog_specs";
DROP TABLE "catalog_spec_checks";
DROP TABLE "catalog_aliases";
DROP TABLE "catalog_lineup";
DROP TABLE "catalog_images";
ALTER TABLE "catalog_variants" DROP COLUMN "generation_id";
DROP TABLE "catalog_generations";

-- 2) Eski teknik özellikler, donanımlar ve teknik bildirimler
ALTER TABLE "catalog_spec_overrides" DISABLE TRIGGER "catalog_spec_overrides_no_delete";
DELETE FROM "catalog_spec_overrides";
ALTER TABLE "catalog_spec_overrides" ENABLE TRIGGER "catalog_spec_overrides_no_delete";
DELETE FROM "catalog_spec_reports";

-- 3) Katalog boşalır
ALTER TABLE "catalog_variants" DISABLE TRIGGER "catalog_variants_no_delete";
DELETE FROM "catalog_variants";
ALTER TABLE "catalog_variants" ENABLE TRIGGER "catalog_variants_no_delete";
DELETE FROM "catalog_trims";
DELETE FROM "catalog_models";
DELETE FROM "catalog_series";
DELETE FROM "catalog_makes";
ALTER TABLE "catalog_imports" DISABLE TRIGGER "catalog_imports_append_only";
DELETE FROM "catalog_imports";
ALTER TABLE "catalog_imports" ENABLE TRIGGER "catalog_imports_append_only";
DELETE FROM "catalog_sources";

-- 4) Dosyanın sütunları: tip satırı dosyadaki bir araçtır (yıl hariç bütün sütunlar aynı olan satırlar)
ALTER TABLE "catalog_series" DROP COLUMN "commons_category", DROP COLUMN "commons_checked_at";
ALTER TABLE "catalog_variants"
  DROP COLUMN "drive",
  DROP COLUMN "facelift",
  DROP COLUMN "power_kw",
  DROP COLUMN "confidence",
  DROP COLUMN "engine_l",
  ALTER COLUMN "model_id" DROP NOT NULL,
  ALTER COLUMN "raw_name" DROP NOT NULL,
  ADD COLUMN "kasa" TEXT,
  ADD COLUMN "fuel_name" TEXT NOT NULL,
  ADD COLUMN "gearbox_name" TEXT,
  ADD COLUMN "body_name" TEXT,
  ADD COLUMN "engine_cc" INTEGER,
  ADD COLUMN "production" TEXT,
  ADD COLUMN "production_start" INTEGER,
  ADD COLUMN "production_end" INTEGER,
  ADD COLUMN "detail" TEXT;
CREATE INDEX "catalog_variants_make_id_idx" ON "catalog_variants"("make_id");

INSERT INTO "catalog_sources" ("key", "name", "license", "auto_fetch", "updated_at")
VALUES ('sahip', 'Rengarenksite katalog dosyası', 'Rengarenksite''nin kendi derlediği veri', false, CURRENT_TIMESTAMP);

-- 5) Araç fotoğrafları (Karar 34, sahip kararı): konsoldan elle yükleme; logo ve plaka bulanıklaştırma otomatik.
-- Kaldırılan fotoğraf silinmez (durum değişir).
CREATE TABLE "catalog_photos" (
  "id" UUID NOT NULL,
  "series_id" UUID NOT NULL,
  "year_from" INTEGER,
  "year_to" INTEGER,
  "kasa" TEXT,
  "storage_key" TEXT NOT NULL,
  "original_key" TEXT NOT NULL,
  "width" INTEGER NOT NULL,
  "height" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "blur_areas" JSONB,
  "plate_auto" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'aktif',
  "created_by" UUID NOT NULL,
  "removed_by" UUID,
  "removed_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "catalog_photos_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "catalog_photos_series_id_status_idx" ON "catalog_photos"("series_id", "status");
ALTER TABLE "catalog_photos" ADD CONSTRAINT "catalog_photos_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "catalog_series"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE TRIGGER catalog_photos_no_delete BEFORE DELETE ON "catalog_photos"
  FOR EACH ROW EXECUTE FUNCTION rr_append_only();
