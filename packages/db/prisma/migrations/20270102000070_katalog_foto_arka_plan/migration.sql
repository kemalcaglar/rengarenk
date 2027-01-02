-- Katalog fotoğrafında arka plan kaldırma (Karar 34; sahip isteği, 2 Ocak 2027): arka planın durumu. Var olan
-- fotoğraflar ayırıcı yokken yüklendiği için "yok"; konsoldan "Yeniden işle" ile stüdyo görünümüne çevrilir.
ALTER TABLE "catalog_photos" ADD COLUMN "arka_plan" TEXT NOT NULL DEFAULT 'yok';
