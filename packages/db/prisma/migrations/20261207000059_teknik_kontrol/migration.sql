-- Ajanın teknik özellik kontrolü (sahip kararı, 7 Aralık 2026): web araştırmasıyla bir kez kontrol, düzeltme kaydıyla

-- CreateTable
CREATE TABLE "catalog_spec_checks" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "model_id" UUID NOT NULL,
    "trim_id" UUID,
    "gearbox" TEXT,
    "year_from" INTEGER,
    "year_to" INTEGER,
    "title" TEXT NOT NULL,
    "demand_id" UUID,
    "status" TEXT NOT NULL DEFAULT 'bekliyor',
    "changes" JSONB,
    "sources" JSONB,
    "note" TEXT,
    "override_id" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checked_at" TIMESTAMPTZ(3),

    CONSTRAINT "catalog_spec_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "catalog_spec_checks_key_key" ON "catalog_spec_checks"("key");

-- CreateIndex
CREATE INDEX "catalog_spec_checks_status_created_at_idx" ON "catalog_spec_checks"("status", "created_at");

-- CreateIndex
CREATE INDEX "catalog_spec_checks_model_id_idx" ON "catalog_spec_checks"("model_id");

-- Ajanın yeni işlem türü: teknik özellik düzeltmesi (geri alınabilir)
ALTER TABLE "agent_actions" DROP CONSTRAINT "agent_actions_kind_check";
ALTER TABLE "agent_actions" ADD CONSTRAINT "agent_actions_kind_check"
  CHECK ("kind" IN ('mesaj_gizle', 'galeri_onay', 'ticari_durdur', 'iade_onerisi', 'imha_sayimi', 'ozet', 'insana',
                    'talep_duzeltme', 'destek_yanit', 'spam_kisit', 'sms_yedek', 'teknik_duzeltme'));
