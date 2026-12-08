import {
  type DonanimGrubu,
  donanimDuzenle,
  type EkSatir,
  type TeknikDuzeltme,
  type TeknikDuzen,
} from '@rengarenk/shared';
import type { Db } from '../database/prisma.js';

export interface MotorDonanimi {
  /** Pakete özel kayıtsa paketin adı; boşsa bütün paketler */
  paket: string | null;
  gruplar: DonanimGrubu[];
}

/** Etkin bir elle giriş kaydı (konsol › Teknik özellikler) */
export interface ElleKayit {
  modelId: string;
  trimId: string | null;
  paket: string | null;
  gearbox: string | null;
  /** Kasaya bağlı kayıtta kasa tipi (sedan, hatchback …); boşsa bütün kasa tipleri */
  govde: string | null;
  values: TeknikDuzeltme;
  equipment: DonanimGrubu[] | null;
  /** Satır düzeni: gizlenen satırlar ve ek satırlar */
  duzen: TeknikDuzen;
}

/**
 * Konsoldan elle girilen teknik değerler ve donanım (sahip isteği, 17 ve 18 Kasım 2026): motor sürümlerinin (model)
 * etkin kayıtları, yıl aralığı talebin ya da seçilen kasanın yıllarıyla örtüşenler. Yıl bilinmiyorsa yalnızca yılı
 * yazılmamış kayıtlar gelir. Pakete özel kayıt yalnızca o paket seçildiyse gelir (`paketKeys`). Sıra: genelden özele
 * (paketsiz ve vitessiz önce), aynı özgüllükte eskiden yeniye; böylece `kayitlariSec` sonrakini öncekinin üstüne yazar.
 */
export async function elleKayitlari(
  db: Db,
  modelIds: readonly string[],
  aralik: [number, number] | null,
  paketKeys: readonly string[] = [],
): Promise<ElleKayit[]> {
  if (!modelIds.length) return [];
  const rows = await db.catalogSpecOverride.findMany({
    where: {
      modelId: { in: [...new Set(modelIds)] },
      status: 'aktif',
      OR: [{ trimId: null }, ...(paketKeys.length ? [{ trim: { key: { in: [...paketKeys] } } }] : [])],
      ...(aralik
        ? {
            AND: [
              { OR: [{ yearFrom: null }, { yearFrom: { lte: aralik[1] } }] },
              { OR: [{ yearTo: null }, { yearTo: { gte: aralik[0] } }] },
            ],
          }
        : { yearFrom: null, yearTo: null }),
    },
    select: {
      modelId: true,
      values: true,
      equipment: true,
      trimId: true,
      gearbox: true,
      body: true,
      hiddenRows: true,
      extraRows: true,
      createdAt: true,
      trim: { select: { name: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  const ozgul = (r: { trimId: string | null; gearbox: string | null; body: string | null }) =>
    (r.trimId ? 1 : 0) + (r.gearbox ? 1 : 0) + (r.body ? 1 : 0);
  return rows
    .sort((a, b) => ozgul(a) - ozgul(b) || a.createdAt.getTime() - b.createdAt.getTime())
    .map((r) => ({
      modelId: r.modelId,
      trimId: r.trimId,
      paket: r.trim?.name ?? null,
      gearbox: r.gearbox,
      govde: r.body,
      values: r.values as TeknikDuzeltme,
      equipment: (r.equipment as DonanimGrubu[] | null) ?? null,
      duzen: { gizli: r.hiddenRows, ekSatirlar: (r.extraRows as EkSatir[] | null) ?? [] },
    }));
}

/**
 * Bir motor sürümünün tip grubuna uyan kayıtlar: vitese özel kayıt yalnızca vitesi aynı olan tipe uygulanır
 * (`vitesler`: grubun vitesleri; boş ya da null ise yalnızca vitessiz kayıtlar). Kasaya bağlı kayıt yalnızca grubun
 * bilinen kasa tiplerinin hepsi o kasa tipindeyse uygulanır (`govdeler`: grubun tiplerinin kasa tipleri, `kasaTipiOf`;
 * bilinmeyen null). Teknik değerler sırayla
 * (`duzeltmeUygula`); donanımda paket başına en özel ve en yeni liste geçerlidir.
 */
export function kayitlariSec(
  kayitlar: readonly ElleKayit[],
  modelId: string,
  vitesler: readonly string[] | null,
  govdeler: readonly (string | null)[] | null = null,
): { degerler: TeknikDuzeltme[]; donanim: MotorDonanimi[]; duzen: TeknikDuzen[] } {
  const bilinen = (govdeler ?? []).filter((g): g is string => !!g);
  const uyan = kayitlar.filter(
    (k) =>
      k.modelId === modelId &&
      (!k.gearbox || (vitesler ?? []).includes(k.gearbox)) &&
      (!k.govde || (bilinen.length > 0 && bilinen.every((g) => g === k.govde))),
  );
  const degerler = uyan.map((k) => k.values).filter((v) => Object.keys(v).length);
  const paketBasina = new Map<string, MotorDonanimi>();
  // Donanım sahibin listesiyle (sahip isteği, 7 Aralık 2026): listedeki adlar ve sıra, karşılığı olmayan öğe gösterilmez
  for (const k of uyan) {
    if (!k.equipment) continue;
    const gruplar = donanimDuzenle(k.equipment).liste;
    if (gruplar.length) paketBasina.set(k.trimId ?? '', { paket: k.paket, gruplar });
    // Boş liste: sahip bu paketin donanımını boşalttı, önceki liste gösterilmez
    else if (!k.equipment.length) paketBasina.delete(k.trimId ?? '');
  }
  // Bütün paketlerin listesi önce, sonra paketler adıyla
  const donanim = [...paketBasina.values()].sort((a, b) =>
    a.paket === null ? -1 : b.paket === null ? 1 : a.paket.localeCompare(b.paket, 'tr'),
  );
  const duzen = uyan.map((k) => k.duzen).filter((d) => d.gizli?.length || d.ekSatirlar?.length);
  return { degerler, donanim, duzen };
}

/** Teknik değerler ve satır düzeni, vitessiz kayıtlar (sihirbazdaki seri ayrıntısı; pakete özel kayıtlar uygulanmaz) */
export async function duzeltmeleri(
  db: Db,
  modelIds: readonly string[],
  aralik: [number, number] | null,
): Promise<Map<string, { degerler: TeknikDuzeltme[]; duzen: TeknikDuzen[] }>> {
  const kayitlar = await elleKayitlari(db, modelIds, aralik);
  return new Map(
    modelIds.map((id) => {
      const k = kayitlariSec(kayitlar, id, null);
      return [id, { degerler: k.degerler, duzen: k.duzen }];
    }),
  );
}
