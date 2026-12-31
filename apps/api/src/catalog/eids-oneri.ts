import {
  type EidsAday,
  type EidsAracSatiri,
  type EidsKatalogSecimi,
  eidsAdAyni,
  eidsAdaylari,
  eidsArdisik,
  eidsDoldur,
  eidsParcalari,
  tekEnIyi,
} from '@rengarenk/shared';
import type { Db } from '../database/prisma.js';

/** Yanıta konan en çok aday (ticari ada uyan araç); daha çoksa kişi seçiciden seçer */
const ADAY_SINIRI = 60;

/**
 * EİDS'ten gelen marka, ticari ad ve model yılını katalogla eşleştirir (Karar 60; sahip isteği 31 Aralık 2026).
 * Kategoriler sırayla denenir (garajda kişinin seçtiği önce); markanın ve serinin tek karşılığı olan ilk katalog
 * alınır. Seri bulunamazsa yalnızca marka (ilk katalogda). Kurallar ortak `eids-katalog.ts`'te.
 */
export async function eidsKatalogOnerisi(
  db: Db,
  kataloglar: readonly string[],
  b: { marka: string; ticariAd: string; yil: number | null },
): Promise<{ katalog: string; secim: EidsKatalogSecimi; adaylar?: EidsAday[] } | null> {
  const metin = eidsParcalari(b.ticariAd);
  let yalnizMarka: { katalog: string; secim: EidsKatalogSecimi } | null = null;
  for (const katalog of kataloglar) {
    const markalar = await db.$queryRaw<{ key: string; name: string }[]>`
      SELECT DISTINCT m.key, m.name FROM catalog_variants v JOIN catalog_makes m ON m.id = v.make_id
      WHERE v.in_latest AND ${katalog} = ANY(v.categories)`;
    const uyan = markalar.filter((m) => eidsAdAyni(m.name, b.marka));
    if (uyan.length !== 1) continue;
    const marka = uyan[0] as { key: string; name: string };
    yalnizMarka ??= { katalog, secim: { marka: marka.key } };

    const seriler = await db.$queryRaw<{ key: string; name: string }[]>`
      SELECT DISTINCT sr.key, sr.name FROM catalog_variants v
        JOIN catalog_makes m ON m.id = v.make_id JOIN catalog_series sr ON sr.id = v.series_id
      WHERE v.in_latest AND ${katalog} = ANY(v.categories) AND m.key = ${marka.key}`;
    const seri = tekEnIyi(seriler, (s) => eidsArdisik(s.name, metin));
    if (!seri) continue;

    const secim: EidsKatalogSecimi = { marka: marka.key, model: seri.key };
    let adaylar: EidsAday[] | undefined;
    if (b.yil) {
      const satirlar = await db.$queryRaw<EidsAracSatiri[]>`
        SELECT v.fuel AS yakit, v.kasa, mo.key AS motor, mo.name AS "motorAd", t.key AS versiyon,
          t.name AS "versiyonAd"
        FROM catalog_variants v
          JOIN catalog_makes m ON m.id = v.make_id JOIN catalog_series sr ON sr.id = v.series_id
          LEFT JOIN catalog_models mo ON mo.id = v.model_id LEFT JOIN catalog_trims t ON t.id = v.trim_id
        WHERE v.in_latest AND ${katalog} = ANY(v.categories) AND m.key = ${marka.key} AND sr.key = ${seri.key}
          AND (cardinality(v.years) = 0 OR ${b.yil}::int = ANY(v.years))`;
      const hepsi = eidsAdaylari(satirlar, b.ticariAd);
      Object.assign(secim, eidsDoldur(hepsi, {}));
      // Uzun liste gönderilmez: kesilmiş liste yanlış "tek seçenek" gösterebilir
      if (hepsi.length <= ADAY_SINIRI) adaylar = hepsi;
    }
    return { katalog, secim, ...(adaylar?.length ? { adaylar } : {}) };
  }
  return yalnizMarka;
}
