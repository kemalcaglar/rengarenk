-- Marka adı Rengarenksite (sahip kararı, 3 Aralık 2026): yayındaki yardım makalesi, açılış sayfası başlığı ve ajanın adı.
-- Geçmiş kayıtlar (bildirim, sipariş, sayfa sürümleri) ve yasal metinler değişmez; yasal metin sahip onayıyla yayınlanır.
UPDATE "help_articles" SET "body" = regexp_replace("body", 'Rengarenk(?!site)', 'Rengarenksite', 'g'),
  "title" = regexp_replace("title", 'Rengarenk(?!site)', 'Rengarenksite', 'g')
  WHERE "body" ~ 'Rengarenk(?!site|[''’])' OR "title" ~ 'Rengarenk(?!site|[''’])';
UPDATE "landing_pages" SET "seo_title" = regexp_replace("seo_title", 'Rengarenk$', 'Rengarenksite')
  WHERE "seo_title" ~ 'Rengarenk$';
UPDATE "staff_members" SET "name" = 'Rengarenksite Ajanı' WHERE "name" = 'Rengarenk Ajanı';
