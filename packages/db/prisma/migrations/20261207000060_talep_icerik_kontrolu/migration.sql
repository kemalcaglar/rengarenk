-- Ajanın talep başlığı ve açıklaması kontrolü (sahip isteği, 7 Aralık 2026): kontrol edilen metnin özeti
ALTER TABLE "demands" ADD COLUMN "content_check_hash" TEXT;

-- Ajanın yeni işlem türü: talep metnini moderasyona gönderme (geri alınmaz; karar moderasyonda)
ALTER TABLE "agent_actions" DROP CONSTRAINT "agent_actions_kind_check";
ALTER TABLE "agent_actions" ADD CONSTRAINT "agent_actions_kind_check"
  CHECK ("kind" IN ('mesaj_gizle', 'galeri_onay', 'ticari_durdur', 'iade_onerisi', 'imha_sayimi', 'ozet', 'insana',
                    'talep_duzeltme', 'destek_yanit', 'spam_kisit', 'sms_yedek', 'teknik_duzeltme', 'talep_icerik'));
