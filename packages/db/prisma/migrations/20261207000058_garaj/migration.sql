-- Garajım (Karar 60–64): kullanıcının kendi araçları, iletme, alıcı bildirimi, hatırlatma; talepte takas aracı

-- CreateEnum
CREATE TYPE "GarageVerify" AS ENUM ('TASLAK', 'BEKLIYOR', 'DOGRULANDI', 'REDDEDILDI');

-- CreateEnum
CREATE TYPE "GarageStatus" AS ENUM ('AKTIF', 'BEKLEMEDE', 'CIKARILDI');

-- AlterTable
ALTER TABLE "demands" ADD COLUMN     "trade_cash_tl" BIGINT,
ADD COLUMN     "trade_vehicle_id" UUID;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "garage_vehicle_id" UUID;

-- CreateTable
CREATE TABLE "garage_vehicles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "make_key" TEXT,
    "series_key" TEXT,
    "model_key" TEXT,
    "generation_key" TEXT,
    "trim_key" TEXT,
    "make_name" TEXT,
    "model_name" TEXT,
    "year" INTEGER NOT NULL,
    "km" INTEGER NOT NULL,
    "fuel" TEXT,
    "gearbox" TEXT,
    "color" TEXT,
    "damage" JSONB NOT NULL,
    "description" TEXT,
    "expected_price_tl" BIGINT,
    "il" TEXT NOT NULL,
    "ilce" TEXT,
    "plate_sealed" TEXT,
    "plate_hash" TEXT,
    "tckn_sealed" TEXT,
    "verify" "GarageVerify" NOT NULL DEFAULT 'TASLAK',
    "eids_provider" TEXT,
    "eids_reference" TEXT,
    "eids_note" TEXT,
    "verify_requested_at" TIMESTAMPTZ(3),
    "verified_at" TIMESTAMPTZ(3),
    "status" "GarageStatus" NOT NULL DEFAULT 'AKTIF',
    "remove_reason" TEXT,
    "removed_at" TIMESTAMPTZ(3),
    "notify_buyers" BOOLEAN NOT NULL DEFAULT true,
    "inspection_until" DATE,
    "traffic_until" DATE,
    "casco_until" DATE,
    "report_key" TEXT,
    "report_name" TEXT,
    "report_mime" TEXT,
    "report_date" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "garage_vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "garage_photos" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "phash" BIGINT,
    "sort" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "garage_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "garage_forwards" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "demand_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "show_price" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "garage_forwards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "garage_notices" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "demand_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "garage_notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "garage_reminders" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "due_date" DATE NOT NULL,
    "days_before" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "garage_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "garage_vehicles_user_id_status_idx" ON "garage_vehicles"("user_id", "status");

-- CreateIndex
CREATE INDEX "garage_vehicles_category_id_status_idx" ON "garage_vehicles"("category_id", "status");

-- CreateIndex
CREATE INDEX "garage_vehicles_plate_hash_idx" ON "garage_vehicles"("plate_hash");

-- CreateIndex
CREATE INDEX "garage_photos_vehicle_id_sort_idx" ON "garage_photos"("vehicle_id", "sort");

-- CreateIndex
CREATE INDEX "garage_forwards_conversation_id_idx" ON "garage_forwards"("conversation_id");

-- CreateIndex
CREATE UNIQUE INDEX "garage_forwards_vehicle_id_demand_id_key" ON "garage_forwards"("vehicle_id", "demand_id");

-- CreateIndex
CREATE INDEX "garage_notices_user_id_created_at_idx" ON "garage_notices"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "garage_notices_vehicle_id_demand_id_key" ON "garage_notices"("vehicle_id", "demand_id");

-- CreateIndex
CREATE UNIQUE INDEX "garage_reminders_ref_kind_due_date_days_before_key" ON "garage_reminders"("ref", "kind", "due_date", "days_before");

-- AddForeignKey
ALTER TABLE "demands" ADD CONSTRAINT "demands_trade_vehicle_id_fkey" FOREIGN KEY ("trade_vehicle_id") REFERENCES "garage_vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garage_vehicles" ADD CONSTRAINT "garage_vehicles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garage_vehicles" ADD CONSTRAINT "garage_vehicles_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garage_photos" ADD CONSTRAINT "garage_photos_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "garage_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garage_forwards" ADD CONSTRAINT "garage_forwards_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "garage_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garage_notices" ADD CONSTRAINT "garage_notices_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "garage_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Araç kartı portföy aracını ya da garaj aracını gösterir (Karar 61)
ALTER TABLE "messages" DROP CONSTRAINT "messages_card_check";
ALTER TABLE "messages" ADD CONSTRAINT "messages_card_check" CHECK ("kind" <> 'kart' OR "vehicle_id" IS NOT NULL OR "garage_vehicle_id" IS NOT NULL);
