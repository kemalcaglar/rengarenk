-- İlan yönetimi (sahip kararı, 7 Aralık 2026): konsoldan yayından kaldırma moderasyon cezası değildir (itiraz yolu yok,
-- kullanıcı geçmişine yazılmaz). Talep "yonetim" gerekçesiyle pasife düşer; galeri ve garaj aracında işaret ayrı tutulur.
-- Sahibi kaldırılan ilanı kendisi yeniden yayına alamaz; konsoldan "Yeniden yayına al" ile geri gelir.
ALTER TABLE "demands" DROP CONSTRAINT "demands_passive_reason_check";
ALTER TABLE "demands" ADD CONSTRAINT "demands_passive_reason_check"
  CHECK ("passive_reason" IS NULL OR "passive_reason" IN ('sure_doldu', 'kullanici', 'moderasyon', 'yonetim'));
ALTER TABLE "demands" ADD COLUMN "staff_removed_note" TEXT;

ALTER TABLE "portfolio_vehicles" ADD COLUMN "staff_removed_at" TIMESTAMPTZ(3);
ALTER TABLE "portfolio_vehicles" ADD COLUMN "staff_removed_note" TEXT;

ALTER TABLE "garage_vehicles" ADD COLUMN "staff_removed_at" TIMESTAMPTZ(3);
ALTER TABLE "garage_vehicles" ADD COLUMN "staff_removed_note" TEXT;
