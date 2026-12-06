import { COLORS, FUELS, type GarageVehicleData, GEARBOXES } from '@rengarenk/shared';
import type { Db } from '../database/prisma.js';
import { vehicleNames } from '../portfolio/vehicle-names.js';
import type { SecretBox } from '../staff/secret-box.js';
import { garajLinki } from './garage-links.js';

const ad = <T extends { key: string; ad: string }>(list: readonly T[], k: string | null) =>
  k ? (list.find((x) => x.key === k)?.ad ?? k) : null;
const binlik = (n: number | bigint) => new Intl.NumberFormat('tr-TR').format(n);

/**
 * Takaslı talebin araç kartı (Takas.dc.html; Karar 62): yalnızca e-Devlet ile doğrulanmış ve etkin garaj aracı; plaka ve
 * konum yok, fotoğraf ve ekspertiz imzalı bağlantıyla. Beklenen fiyat yalnızca talep sahibine.
 */
export async function takasKarti(db: Db, box: SecretBox, demandId: string, sahibi = false) {
  const d = await db.demand.findUnique({
    where: { id: demandId },
    select: { tradeVehicleId: true, tradeCashTl: true },
  });
  if (!d?.tradeVehicleId) return null;
  const v = await db.garageVehicle.findFirst({
    where: { id: d.tradeVehicleId, status: 'AKTIF', verify: 'DOGRULANDI' },
    include: { photos: { orderBy: { sort: 'asc' }, select: { id: true } } },
  });
  if (!v) return null;
  const isim = (await vehicleNames(db, [v]))(v);
  const h = v.damage as GarageVehicleData['hasar'];
  const parcalar = Object.values(h.parcalar ?? {});
  const say = (k: string) => parcalar.filter((x) => x === k).length;
  return {
    aracId: v.id,
    ad: isim.ad,
    kisaAd: [isim.seri ?? isim.model ?? isim.marka, v.year].filter(Boolean).join(' '),
    ozet: [`${binlik(v.km)} km`, ad(GEARBOXES, v.gearbox), ad(FUELS, v.fuel), ad(COLORS, v.color)]
      .filter(Boolean)
      .join(' · '),
    boya: [
      say('lokal') ? `${say('lokal')} parça lokal boya` : null,
      say('boya') ? `${say('boya')} parça boyalı` : null,
      say('degisen') ? `${say('degisen')} parça değişen` : null,
      h.tramer ? `Tramer ${binlik(h.tramer)} TL` : null,
      h.agirHasar ? 'Ağır hasar kaydı var' : null,
    ].filter((x): x is string => Boolean(x)),
    nakit: d.tradeCashTl === null ? null : Number(d.tradeCashTl),
    fotolar: v.photos.map((p) => garajLinki(box, 'foto', p.id)),
    ekspertiz: v.reportKey ? garajLinki(box, 'ekspertiz', v.id) : null,
    beklenenFiyat: sahibi && v.expectedPriceTl !== null ? Number(v.expectedPriceTl) : null,
  };
}
