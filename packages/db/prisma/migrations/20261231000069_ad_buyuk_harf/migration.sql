-- Ad ve soyadın baş harfi büyük (sahip kuralı, 31 Aralık 2026; Karar 29). Yeni kayıtlar uygulamada
-- `adBuyut` (ortak paket) ile yazılır; bu göç var olan üyelerin adlarını aynı kurala getirir:
-- her sözcüğün ilk harfi Türkçe büyük, tamamı büyük yazılmış sözcük küçültülür, diğer harflere dokunulmaz.

CREATE FUNCTION pg_temp.rr_tr_buyuk(t TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT upper(replace(replace(t, 'i', 'İ'), 'ı', 'I'))
$$;

CREATE FUNCTION pg_temp.rr_tr_kucuk(t TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(replace(replace(t, 'I', 'ı'), 'İ', 'i'))
$$;

CREATE FUNCTION pg_temp.rr_sozcuk(w TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN w = '' THEN w
    WHEN length(w) > 1 AND w = pg_temp.rr_tr_buyuk(w)
      THEN pg_temp.rr_tr_buyuk(left(w, 1)) || pg_temp.rr_tr_kucuk(substr(w, 2))
    ELSE pg_temp.rr_tr_buyuk(left(w, 1)) || substr(w, 2)
  END
$$;

CREATE FUNCTION pg_temp.rr_ad_buyut(t TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN t IS NULL THEN NULL ELSE (
    SELECT string_agg(
      (SELECT string_agg(pg_temp.rr_sozcuk(p), '-' ORDER BY j)
         FROM unnest(string_to_array(s, '-')) WITH ORDINALITY AS y(p, j)),
      ' ' ORDER BY i)
    FROM unnest(regexp_split_to_array(btrim(t), '\s+')) WITH ORDINALITY AS x(s, i)
  ) END
$$;

UPDATE "users"
SET "first_name" = pg_temp.rr_ad_buyut("first_name"),
    "last_name" = pg_temp.rr_ad_buyut("last_name"),
    "display_name" = pg_temp.rr_ad_buyut("display_name")
WHERE "first_name" IS DISTINCT FROM pg_temp.rr_ad_buyut("first_name")
   OR "last_name" IS DISTINCT FROM pg_temp.rr_ad_buyut("last_name")
   OR "display_name" IS DISTINCT FROM pg_temp.rr_ad_buyut("display_name");

UPDATE "pending_signups"
SET "first_name" = pg_temp.rr_ad_buyut("first_name"),
    "last_name" = pg_temp.rr_ad_buyut("last_name");
