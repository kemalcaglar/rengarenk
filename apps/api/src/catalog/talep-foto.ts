import { kasaDegerleri } from '@rengarenk/shared';
import type { Db } from '../database/prisma.js';

/**
 * Talep görseli (Karar 34; sahip kararı, 14 Aralık 2026: fotoğraflar konsoldan elle yüklenir, logo ve plaka
 * bulanıklaştırma otomatik). Talep sayfası, arama dizini (liste ve vitrin kartı) ve konsoldaki "Görsel bekleyen
 * talepler" aynı kuralı kullanır (`talepFotosu`): aynı model; önce kasası ve yılları uyan, sonra yılları uyan, sonra
 * yılı yazılmamış (model geneli), en son yılı en yakın fotoğraf.
 */

export const FOTO_ALANLARI = {
  id: true,
  seriesId: true,
  yearFrom: true,
  yearTo: true,
  kasa: true,
  width: true,
  height: true,
  sha256: true,
} as const;

export interface FotoSatiri {
  id: string;
  seriesId: string;
  yearFrom: number | null;
  yearTo: number | null;
  kasa: string | null;
  width: number;
  height: number;
  sha256: string;
}

export interface FotoVerisi {
  seriesId: string;
  fotolar: FotoSatiri[];
}

/** Talep ya da alternatif yılları: "2019 ve sonrası" → [2019, bu yıl]; "2015 ve öncesi" → [2015, 2015] */
export function yilAraligi(
  min: number | null | undefined,
  max: number | null | undefined,
  buYil = new Date().getFullYear(),
): [number, number] | null {
  if (!min && !max) return null;
  const a = min ?? (max as number);
  return [a, Math.max(a, max ?? buYil)];
}

/** Modelin etkin fotoğrafları */
export async function fotoVerisi(db: Db, seriesKey: string): Promise<FotoVerisi | null> {
  const series = await db.catalogSeries.findUnique({ where: { key: seriesKey }, select: { id: true } });
  if (!series) return null;
  const fotolar = await db.catalogPhoto.findMany({
    where: { seriesId: series.id, status: 'aktif' },
    orderBy: { createdAt: 'desc' },
    select: FOTO_ALANLARI,
  });
  return { seriesId: series.id, fotolar };
}

/** Yıl aralıkları arasındaki uzaklık (örtüşüyorsa 0) */
const uzaklik = (a: [number, number], b: [number, number]) => Math.max(0, a[0] - b[1], b[0] - a[1]);

/**
 * Alternatifin fotoğrafı: kasa yazılıysa kasası farklı fotoğraf seçilmez (kasası boş fotoğraf bütün kasalara uyar).
 * Puan: yıllar örtüşüyor > yılı yazılmamış > en yakın yıllar; eşitlikte kasası tam uyan, sonra en yeni yüklenen.
 */
export function talepFotosu(
  fotolar: readonly FotoSatiri[],
  kasa: string | null,
  yillar: [number, number] | null,
): FotoSatiri | undefined {
  const uyan = fotolar.filter((f) => !kasa || !f.kasa || f.kasa === kasa);
  const puan = (f: FotoSatiri) => {
    const fy: [number, number] | null =
      f.yearFrom || f.yearTo ? [f.yearFrom ?? (f.yearTo as number), f.yearTo ?? 9999] : null;
    const yil = !yillar || !fy ? 1_000 : uzaklik(fy, yillar) === 0 ? 0 : 2_000 + uzaklik(fy, yillar);
    return yil * 2 + (kasa && f.kasa === kasa ? 0 : 1);
  };
  // `fotolar` en yeniden eskiye; sıralama kararlı olduğu için eşitlikte yeni olan önde kalır
  return [...uyan].sort((a, b) => puan(a) - puan(b))[0];
}

/**
 * Talebin alternatif başına görseli. `ana`: kartta gösterilen (fotoğraflı ilk alternatif); hiçbirinde yoksa boş.
 */
export function talepFotolari(
  v: FotoVerisi,
  talep: { yearMin: number | null; yearMax: number | null },
  alternatifler: readonly Record<string, unknown>[],
): { alternatifler: (FotoSatiri | undefined)[]; ana: FotoSatiri | undefined } {
  const alts = (alternatifler.length ? alternatifler : [{}]).map((a) => {
    const y = a.yil as { min?: number; max?: number } | undefined;
    const kasa = kasaDegerleri(a)[0] ?? null;
    return talepFotosu(v.fotolar, kasa, yilAraligi(y?.min ?? talep.yearMin, y?.max ?? talep.yearMax));
  });
  return { alternatifler: alts, ana: alts.find(Boolean) };
}

/** İstemciye giden fotoğraf: adres (düzenlenince değişir) ve not */
export function publicFoto(f: Pick<FotoSatiri, 'id' | 'sha256' | 'width' | 'height'>) {
  return {
    id: f.id,
    url: `/catalog/foto/${f.id}?v=${f.sha256.slice(0, 8)}`,
    width: f.width,
    height: f.height,
    caption: 'Temsilî görsel',
  };
}

/**
 * Yayına giren talebin görseli yoksa uyarı bilgisi (işçi; konsolda "Talep görselsiz yayına girdi"). Metinde kişisel
 * veri yok: talep numarası ve aracın marka/model adı.
 */
export async function gorselsizTalep(db: Db, demandId: string) {
  const d = await db.demand.findUnique({
    where: { id: demandId },
    select: { no: true, status: true, seriesKey: true, yearMin: true, yearMax: true, data: true },
  });
  if (d?.status !== 'PUBLISHED' || !d.seriesKey) return null;
  const v = await fotoVerisi(db, d.seriesKey);
  if (!v) return null;
  const alts = (d.data as { alternatifler?: Record<string, unknown>[] } | null)?.alternatifler ?? [];
  if (talepFotolari(v, d, alts).ana) return null;
  const s = await db.catalogSeries.findUnique({
    where: { id: v.seriesId },
    select: { name: true, make: { select: { name: true } } },
  });
  return { no: Number(d.no), arac: s ? `${s.make.name} ${s.name}` : d.seriesKey };
}
