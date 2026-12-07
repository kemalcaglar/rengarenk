-- Yapay zekâ görevi: konsolda sahibin yazdığı teknik özellik ve donanım metnini okuma (sahip isteği, 8 Aralık 2026;
-- Karar 41, 57). Görev konsoldan açılıp kapatılabilsin diye görev listesi kısıtına eklenir.
ALTER TABLE "ai_task_switches" DROP CONSTRAINT "ai_task_switches_task_check";
ALTER TABLE "ai_task_switches" ADD CONSTRAINT "ai_task_switches_task_check"
  CHECK ("task" IN ('moderasyon', 'destek', 'talep_asistani', 'mesaj_guvenligi', 'rapor', 'kampanya', 'toplu_yukleme', 'teknik_metin'));
