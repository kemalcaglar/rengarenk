-- İade belgesi türü (Karar 12.7, 39; sahip onayı 2 Aralık 2026): iptal | gider_pusulasi | alici_faturasi.
-- İade kilidi (rr_refund_guard, rr_approval_immutable) ve silme engeli (refund_invoices_no_delete) değişmedi.
ALTER TABLE "refund_invoices" ADD COLUMN "kind" TEXT;
ALTER TABLE "refund_invoices" ADD CONSTRAINT "refund_invoices_kind_check"
  CHECK ("kind" IS NULL OR "kind" IN ('iptal', 'gider_pusulasi', 'alici_faturasi'));
