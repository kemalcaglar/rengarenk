-- Konsol › Teknik özellikler: kayıt kasaya bağlanır (sahip isteği, 8 Aralık 2026). Kasa seçilince kaydın yıl aralığı
-- kasanın yılları, kasa tipi (sedan, hatchback …) bu sütunda; aynı yıllardaki başka kasa tipine uygulanmaz. Boşsa
-- bütün kasa tipleri (eski kayıtlar).
ALTER TABLE "catalog_spec_overrides" ADD COLUMN "body" TEXT;
