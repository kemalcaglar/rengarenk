-- "Aradığım araç burada yok" bildirimi (sahip isteği, 15 Aralık 2026): talep oluştururken katalogda aracını bulamayan
-- üye bildirir; konsolda Katalog › Eksik araç bildirimleri kuyruğuna düşer. Satırlar silinmez, durum değişir.
CREATE TABLE "catalog_missing_reports" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "category" TEXT NOT NULL,
  "make" TEXT NOT NULL,
  "series" TEXT NOT NULL,
  "year" INTEGER,
  "details" TEXT,
  "status" TEXT NOT NULL DEFAULT 'yeni',
  "staff_note" TEXT,
  "handled_by" UUID,
  "handled_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "catalog_missing_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "catalog_missing_reports_status_check" CHECK ("status" IN ('yeni', 'eklendi', 'reddedildi')),
  CONSTRAINT "catalog_missing_reports_make_check" CHECK (char_length("make") BETWEEN 1 AND 80),
  CONSTRAINT "catalog_missing_reports_series_check" CHECK (char_length("series") BETWEEN 1 AND 80),
  CONSTRAINT "catalog_missing_reports_year_check" CHECK ("year" IS NULL OR "year" BETWEEN 1900 AND 2100),
  CONSTRAINT "catalog_missing_reports_details_check" CHECK ("details" IS NULL OR char_length("details") <= 500),
  CONSTRAINT "catalog_missing_reports_staff_note_check" CHECK ("staff_note" IS NULL OR char_length("staff_note") <= 500)
);
CREATE INDEX "catalog_missing_reports_status_created_at_idx" ON "catalog_missing_reports"("status", "created_at");
CREATE INDEX "catalog_missing_reports_user_id_created_at_idx" ON "catalog_missing_reports"("user_id", "created_at");
ALTER TABLE "catalog_missing_reports" ADD CONSTRAINT "catalog_missing_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
