import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type Prisma, uuidv7 } from '@rengarenk/db';
import {
  DEMAND_ACTIONS,
  type DemandAction,
  GARAGE_ACTIONS,
  GARAGE_VERIFY_NAMES,
  type GarageAction,
  hideDemandText,
  LISTING_ACTION_PERMISSION,
  type ListingActionInput,
  type ListingDetail,
  type ListingEditInput,
  type ListingExpiryInput,
  type ListingRow,
  type ListingTab,
  type Permission,
  satisfies,
  shortName,
  VEHICLE_ACTIONS,
  type VehicleAction,
} from '@rengarenk/shared';
import { AuditService } from '../audit/audit.service.js';
import { galeriFotoGeriCek } from '../catalog/galeri-foto.js';
import { type Db, PRISMA, type Tx } from '../database/prisma.js';
import { GarageService } from '../garage/garage.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { vehicleNames } from '../portfolio/vehicle-names.js';
import { STORAGE, type Storage } from '../storage/storage.service.js';
import { ModerationService, type ModeratorCtx } from './moderation.service.js';

const LIMIT = 100;
const tl = (n: bigint | number) => `₺${new Intl.NumberFormat('tr-TR').format(Number(n))}`;
const gun = (d: Date | null) =>
  d ? new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: 'Europe/Istanbul' }).format(d) : '—';
/** Konsolda ilan sonucu: yapılan, atlanan (uygun durumda değildi) ve kayıt başına not */
type Sonuc = { yapilan: number; atlanan: string[]; notlar: string[] };
const yeniSonuc = (): Sonuc => ({ yapilan: 0, atlanan: [], notlar: [] });

type Durum = Pick<ListingRow, 'durum' | 'ton'>;

function talepDurumu(d: {
  status: string;
  passiveReason: string | null;
  suggestedCategoryId: string | null;
  correctionAt: Date | null;
}): Durum {
  const yayinda = d.status === 'PUBLISHED';
  if (d.status === 'DRAFT') return { durum: 'Taslak', ton: 'gri' };
  if (d.status === 'PASSIVE' && d.passiveReason === 'moderasyon')
    return { durum: 'Gizlendi', ton: 'kirmizi' };
  if (d.status === 'PASSIVE' && d.passiveReason === 'yonetim') return { durum: 'Kaldırıldı', ton: 'kirmizi' };
  if (yayinda && d.suggestedCategoryId) return { durum: 'Kategori öneriliyor', ton: 'mavi' };
  if (yayinda && d.correctionAt) return { durum: 'Düzeltme istendi', ton: 'sari' };
  if (yayinda) return { durum: 'Yayında', ton: 'yesil' };
  if (d.status === 'PASSIVE' && d.passiveReason === 'sure_doldu')
    return { durum: 'Süresi doldu', ton: 'gri' };
  if (d.status === 'PASSIVE') return { durum: 'Pasif', ton: 'gri' };
  return { durum: 'Kapandı', ton: 'gri' };
}

function aracDurumu(v: {
  status: string;
  moderatedAt: Date | null;
  staffRemovedAt: Date | null;
  askida: boolean;
}): Durum {
  if (v.status === 'DRAFT') return { durum: 'Taslak', ton: 'gri' };
  if (v.moderatedAt) return { durum: 'Gizlendi', ton: 'kirmizi' };
  if (v.staffRemovedAt) return { durum: 'Kaldırıldı', ton: 'kirmizi' };
  if (v.askida) return { durum: 'Askıda', ton: 'sari' };
  if (v.status === 'PUBLISHED') return { durum: 'Yayında', ton: 'yesil' };
  if (v.status === 'PENDING_EIDS') return { durum: 'EİDS bekliyor', ton: 'sari' };
  if (v.status === 'REJECTED') return { durum: 'Reddedildi', ton: 'kirmizi' };
  if (v.status === 'SOLD') return { durum: 'Satıldı', ton: 'gri' };
  return { durum: 'Pasif', ton: 'gri' };
}

function garajDurumu(v: { status: string; staffRemovedAt: Date | null }): Durum {
  if (v.staffRemovedAt) return { durum: 'Kaldırıldı', ton: 'kirmizi' };
  if (v.status === 'AKTIF') return { durum: 'Etkin', ton: 'yesil' };
  if (v.status === 'BEKLEMEDE') return { durum: 'Beklemede', ton: 'sari' };
  return { durum: 'Garajdan çıkarıldı', ton: 'gri' };
}

/** Talep açıklaması (sihirbazın biçimli metni; çalışan asıl metni görür) */
const aciklamaOf = (data: unknown) => {
  const a = (data as { alanlar?: { aciklama?: unknown } } | null)?.alanlar?.aciklama;
  return typeof a === 'string' ? a : '';
};

/**
 * Konsol › Pazar › Talepler ve portföy (YonetimPazar.dc.html › talep; Karar 53). Talepler, portföy araçları ve garaj
 * araçları ayrı sekmelerde; seçilenlere toplu işlem. Her işlem işlem kaydına yazılır.
 *
 * - Gizleme çalışan kaynaklı moderasyon kararıdır (bildirim gerekçeyle gider, itiraz yolu açık, kullanıcı kartındaki
 *   geçmişte görünür). Düzeltme ve kategori önerisi talep sahibine, belge isteği ve not galeri ekibine bildirilir.
 * - Yayından kaldırma, yeniden yayına alma, süre, başlık/açıklama ve tek fotoğraf yönetim işlemidir (sahip kararı,
 *   7 Aralık 2026): ceza değildir, moderasyon geçmişine yazılmaz; bildirim isteğe bağlıdır. Taslaklar salt okunurdur.
 */
@Injectable()
export class ListingsService {
  constructor(
    @Inject(PRISMA) private readonly db: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly moderation: ModerationService,
    private readonly garage: GarageService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  // ── Liste ─────────────────────────────────────────────────────

  async liste(tur: ListingTab, q?: string, taslak = false): Promise<ListingRow[]> {
    if (tur === 'talep') return this.talepler(q, taslak);
    if (tur === 'arac') return this.araclar(q, taslak);
    return taslak ? [] : this.garajlar(q);
  }

  private async talepler(q: string | undefined, taslak: boolean): Promise<ListingRow[]> {
    const t = q?.trim();
    const no = t && /^\d+$/.test(t) ? BigInt(t) : null;
    const where: Prisma.DemandWhereInput = t
      ? no !== null
        ? { no }
        : {
            OR: [
              { headline: { contains: t, mode: 'insensitive' } },
              { title: { contains: t, mode: 'insensitive' } },
            ],
          }
      : {};
    const list = await this.db.demand.findMany({
      where: { ...where, status: taslak ? 'DRAFT' : { not: 'DRAFT' } },
      orderBy: { createdAt: 'desc' },
      take: LIMIT,
      select: {
        id: true,
        no: true,
        title: true,
        headline: true,
        il: true,
        status: true,
        passiveReason: true,
        correctionAt: true,
        suggestedCategoryId: true,
        category: { select: { name: true } },
        user: { select: { firstName: true, lastName: true } },
        _count: { select: { conversations: true } },
      },
    });
    const oneriIds = [
      ...new Set(list.map((d) => d.suggestedCategoryId).filter((x): x is string => Boolean(x))),
    ];
    const oneriler = oneriIds.length
      ? await this.db.category.findMany({ where: { id: { in: oneriIds } }, select: { id: true, name: true } })
      : [];
    const oneriAd = (id: string | null) => oneriler.find((c) => c.id === id)?.name ?? null;
    return list.map((d) => {
      const n = d._count.conversations;
      const oneri = oneriAd(d.suggestedCategoryId);
      return {
        id: d.id,
        ad: hideDemandText(d.headline) || d.title || d.category.name,
        alt: `No ${d.no} · ${shortName(d.user.firstName, d.user.lastName)} · ${d.il ?? 'Tüm Türkiye'}`,
        b: oneri ? `${d.category.name} → ${oneri}` : d.category.name,
        c: n ? `${n} ilk mesaj` : '0',
        ...talepDurumu(d),
        url: d.status === 'DRAFT' ? null : `/talep/${d.no}`,
      };
    });
  }

  private async araclar(q: string | undefined, taslak: boolean): Promise<ListingRow[]> {
    const t = q?.trim();
    const no = t && /^\d+$/.test(t) ? BigInt(t) : null;
    const where: Prisma.PortfolioVehicleWhereInput = t
      ? no !== null
        ? { no }
        : { account: { gallery: { displayName: { contains: t, mode: 'insensitive' } } } }
      : {};
    const list = await this.db.portfolioVehicle.findMany({
      where: { ...where, status: taslak ? 'DRAFT' : { not: 'DRAFT' } },
      orderBy: { createdAt: 'desc' },
      take: LIMIT,
      include: {
        account: { select: { status: true, gallery: { select: { displayName: true, il: true } } } },
        eidsChecks: { orderBy: { requestedAt: 'desc' }, take: 1, select: { status: true } },
      },
    });
    const ad = await vehicleNames(this.db, list);
    const kopya = new Set(
      (
        await this.db.report.findMany({
          where: {
            targetType: 'arac',
            targetId: { in: list.map((v) => v.id) },
            reason: 'kopya_foto',
            status: 'acik',
          },
          select: { targetId: true },
        })
      ).map((r) => r.targetId),
    );
    return list.map((v) => {
      const askida = v.account.status === 'SUSPENDED';
      const eids = v.eidsChecks[0]?.status;
      const dogrulama = kopya.has(v.id)
        ? 'Görsel eşleşme (kopya şüphesi)'
        : askida
          ? 'Galeri askıda'
          : eids === 'APPROVED'
            ? 'EİDS doğrulandı'
            : eids === 'PENDING'
              ? 'EİDS bekliyor'
              : eids === 'REJECTED'
                ? 'EİDS reddedildi'
                : 'Doğrulanmadı';
      return {
        id: v.id,
        ad: ad(v).ad,
        alt: `${v.account.gallery?.displayName ?? 'Bireysel satıcı'} · ${v.account.gallery?.il ?? ''}`.replace(
          / · $/,
          '',
        ),
        b: dogrulama,
        c: tl(v.priceTl),
        ...aracDurumu({ ...v, askida }),
        url: v.status === 'DRAFT' ? null : `/arac/${v.no}`,
      };
    });
  }

  /** Garaj araçları (Karar 60): herkese açık sayfası yok; sahibine, iletildiği alıcıya ve takas talebinde görünür */
  private async garajlar(q: string | undefined): Promise<ListingRow[]> {
    const t = q?.trim();
    const k = t?.toLocaleLowerCase('tr-TR');
    const list = await this.db.garageVehicle.findMany({
      where: t
        ? {
            OR: [
              { makeName: { contains: t, mode: 'insensitive' } },
              { modelName: { contains: t, mode: 'insensitive' } },
              { makeKey: { contains: k } },
              { seriesKey: { contains: k } },
              { user: { firstName: { contains: t, mode: 'insensitive' } } },
              { user: { lastName: { contains: t, mode: 'insensitive' } } },
            ],
          }
        : {},
      orderBy: { createdAt: 'desc' },
      take: LIMIT,
      include: { user: { select: { firstName: true, lastName: true } } },
    });
    const ad = await vehicleNames(this.db, list);
    return list.map((v) => ({
      id: v.id,
      ad: ad(v).ad,
      alt: `${shortName(v.user.firstName, v.user.lastName)} · ${v.il}`,
      b: GARAGE_VERIFY_NAMES[v.verify],
      c: v.expectedPriceTl === null ? '—' : tl(v.expectedPriceTl),
      ...garajDurumu(v),
      url: null,
    }));
  }

  // ── Ayrıntı (taslak dahil, salt okunur) ───────────────────────

  async detay(tur: ListingTab, id: string): Promise<ListingDetail> {
    if (tur === 'talep') {
      const d = await this.db.demand.findUnique({
        where: { id },
        include: {
          category: { select: { name: true } },
          user: { select: { firstName: true, lastName: true } },
        },
      });
      if (!d) throw new NotFoundException('Talep bulunamadı');
      const durum = talepDurumu(d);
      const yayin = d.status === 'PUBLISHED';
      const kaldirilmis = d.status === 'PASSIVE' && ['yonetim', 'moderasyon'].includes(d.passiveReason ?? '');
      return {
        tur,
        id: d.id,
        no: Number(d.no),
        baslik: d.headline ?? '',
        aciklama: aciklamaOf(d.data),
        ...durum,
        sahibi: shortName(d.user.firstName, d.user.lastName),
        bilgiler: [
          ['Başlık (katalogdan)', d.title || '—'],
          ['Kategori', d.category.name],
          ['Konum', [d.il, d.ilce].filter(Boolean).join(' / ') || 'Tüm Türkiye'],
          ['Bütçe', d.budgetMax === null ? '—' : tl(d.budgetMax)],
          ['Yıl', d.yearMin || d.yearMax ? `${d.yearMin ?? '…'}–${d.yearMax ?? '…'}` : '—'],
          ['Oluşturulma', gun(d.createdAt)],
          ['Yayın', gun(d.publishedAt)],
          ['Bitiş', gun(d.expiresAt)],
        ],
        fotolar: [],
        bitis: d.expiresAt?.toISOString() ?? null,
        kaldirmaNotu: d.passiveReason === 'yonetim' ? d.staffRemovedNote : null,
        islemler:
          d.status === 'DRAFT'
            ? []
            : [
                ...(yayin ? ['kaldir', 'duzeltme', 'gizle', 'kategori'] : []),
                ...(kaldirilmis ? ['yayinla'] : []),
                ...(yayin || (d.status === 'PASSIVE' && d.passiveReason === 'sure_doldu') ? ['sure'] : []),
              ],
        duzenlenebilir: d.status === 'PUBLISHED' || d.status === 'PASSIVE',
        url: d.status === 'DRAFT' ? null : `/talep/${d.no}`,
      };
    }
    if (tur === 'arac') {
      const v = await this.db.portfolioVehicle.findUnique({
        where: { id },
        include: {
          photos: { orderBy: { sort: 'asc' }, select: { id: true } },
          account: { select: { status: true, gallery: { select: { displayName: true, il: true } } } },
        },
      });
      if (!v) throw new NotFoundException('Araç bulunamadı');
      const durum = aracDurumu({ ...v, askida: v.account.status === 'SUSPENDED' });
      return {
        tur,
        id: v.id,
        no: Number(v.no),
        baslik: (await vehicleNames(this.db, [v]))(v).ad,
        aciklama: v.description ?? '',
        ...durum,
        sahibi: v.account.gallery?.displayName ?? 'Bireysel satıcı',
        bilgiler: [
          ['Fiyat', tl(v.priceTl)],
          ['Kilometre', `${new Intl.NumberFormat('tr-TR').format(v.km)} km`],
          ['Konum', v.account.gallery?.il ?? '—'],
          ['Durum notu', v.statusNote ?? '—'],
          ['Oluşturulma', gun(v.createdAt)],
          ['Yayın', gun(v.publishedAt)],
        ],
        fotolar: v.photos.map((p) => ({ id: p.id, url: `listings/arac/foto/${p.id}` })),
        bitis: null,
        kaldirmaNotu: v.staffRemovedNote,
        islemler:
          v.status === 'DRAFT'
            ? []
            : [
                ...(v.status === 'PUBLISHED' && !v.moderatedAt && !v.staffRemovedAt
                  ? ['kaldir', 'gizle']
                  : []),
                ...(v.moderatedAt || v.staffRemovedAt ? ['yayinla'] : []),
                'belge',
                'bildir',
              ],
        duzenlenebilir: v.status !== 'DRAFT' && v.status !== 'SOLD',
        url: v.status === 'DRAFT' ? null : `/arac/${v.no}`,
      };
    }
    const v = await this.db.garageVehicle.findUnique({
      where: { id },
      include: {
        photos: { orderBy: { sort: 'asc' }, select: { id: true } },
        user: { select: { firstName: true, lastName: true } },
      },
    });
    if (!v) throw new NotFoundException('Araç bulunamadı');
    const cikti = v.status === 'CIKARILDI';
    return {
      tur,
      id: v.id,
      no: null,
      baslik: (await vehicleNames(this.db, [v]))(v).ad,
      aciklama: v.description ?? '',
      ...garajDurumu(v),
      sahibi: shortName(v.user.firstName, v.user.lastName),
      bilgiler: [
        ['Beklenen fiyat', v.expectedPriceTl === null ? '—' : tl(v.expectedPriceTl)],
        ['Kilometre', `${new Intl.NumberFormat('tr-TR').format(v.km)} km`],
        ['Konum', [v.il, v.ilce].filter(Boolean).join(' / ')],
        ['e-Devlet doğrulaması', GARAGE_VERIFY_NAMES[v.verify]],
        ['Eklenme', gun(v.createdAt)],
      ],
      fotolar: cikti ? [] : v.photos.map((p) => ({ id: p.id, url: `listings/garaj/foto/${p.id}` })),
      bitis: null,
      kaldirmaNotu: v.staffRemovedNote,
      islemler: cikti ? [] : v.staffRemovedAt ? ['yayinla'] : ['kaldir'],
      duzenlenebilir: !cikti,
      url: null,
    };
  }

  /** Konsolda fotoğraf (galeri ve garaj aracı; garaj dosyaları herkese açık değildir) */
  async foto(tur: 'arac' | 'garaj', photoId: string) {
    const p =
      tur === 'arac'
        ? await this.db.portfolioPhoto.findUnique({ where: { id: photoId } })
        : await this.db.garagePhoto.findUnique({ where: { id: photoId } });
    if (!p) throw new NotFoundException('Fotoğraf bulunamadı');
    return { ...(await this.storage.get(p.storageKey)), mime: p.mime };
  }

  // ── Toplu işlem ───────────────────────────────────────────────

  async islem(ctx: ModeratorCtx, tur: ListingTab, b: ListingActionInput, ip?: string): Promise<Sonuc> {
    const izin = LISTING_ACTION_PERMISSION[b.islem] as Permission | undefined;
    if (!izin) throw new BadRequestException('Bilinmeyen işlem');
    if (!satisfies(ctx.grants[izin], 'tam')) throw new ForbiddenException('Bu işlem için yetkin yok');
    if (tur === 'talep') return this.talepIslem(ctx, b, ip);
    if (tur === 'arac') return this.aracIslem(ctx, b, ip);
    return this.garajIslem(ctx, b, ip);
  }

  /** Taleplere toplu işlem: yayından kaldır, yeniden yayına al, düzeltme iste, gizle, kategori öner */
  private async talepIslem(ctx: ModeratorCtx, b: ListingActionInput, ip?: string): Promise<Sonuc> {
    if (!(b.islem in DEMAND_ACTIONS)) throw new BadRequestException('Bilinmeyen işlem');
    const islem = b.islem as DemandAction;
    const list = await this.db.demand.findMany({
      where: { id: { in: b.ids } },
      select: {
        id: true,
        no: true,
        userId: true,
        accountId: true,
        status: true,
        passiveReason: true,
        categoryId: true,
        expiresAt: true,
      },
    });
    const hedef = islem === 'kategori' ? await this.kategori(b.kategori) : null;
    const s = yeniSonuc();
    const bildir = b.bildir !== false;
    for (const d of list) {
      const ad = `No ${d.no}`;
      const gizli = d.status === 'PASSIVE' && d.passiveReason === 'moderasyon';
      if (islem === 'kaldir') {
        if (d.status !== 'PUBLISHED') {
          s.atlanan.push(ad);
          continue;
        }
        await this.db.$transaction(async (tx) => {
          await tx.demand.update({
            where: { id: d.id },
            data: {
              status: 'PASSIVE',
              passiveAt: new Date(),
              passiveReason: 'yonetim',
              staffRemovedNote: b.gerekce,
            },
          });
          await tx.demandEvent.create({
            data: { demandId: d.id, type: 'yonetim_kaldirdi', data: { gerekce: b.gerekce } },
          });
          await this.outbox.add(tx, 'talep.pasife_alindi', { demandId: d.id });
          if (bildir)
            await this.outbox.add(tx, 'ilan.kaldirildi', { tur: 'talep', id: d.id, gerekce: b.gerekce });
          await this.kaydet(
            tx,
            ctx,
            'talep_yayindan_kaldirildi',
            'demand',
            d.id,
            { gerekce: b.gerekce, bildir },
            ip,
          );
        });
        s.yapilan++;
        continue;
      }
      if (islem === 'yayinla') {
        const yonetim = d.status === 'PASSIVE' && d.passiveReason === 'yonetim';
        if (!yonetim && !gizli) {
          s.atlanan.push(ad);
          continue;
        }
        const sureli = !!d.expiresAt && d.expiresAt > new Date();
        await this.db.$transaction(async (tx) => {
          // Moderasyonla gizlenen talepte karar geri alınır (itiraz kabulündeki gibi talep yayına döner)
          const geriAlindi = gizli && (await this.moderation.gizlemeyiGeriAl(tx, 'talep', d.id));
          if (!geriAlindi) {
            await tx.demand.update({
              where: { id: d.id },
              data: sureli
                ? { status: 'PUBLISHED', passiveAt: null, passiveReason: null, staffRemovedNote: null }
                : { passiveReason: 'sure_doldu', staffRemovedNote: null },
            });
            // Yayına giren talep dizine ve eşleşmeye döner; sahibine "talebin yayında" bildirimi bu olayla gider
            if (sureli) await this.outbox.add(tx, 'talep.yayinlandi', { demandId: d.id });
          }
          await tx.demandEvent.create({
            data: { demandId: d.id, type: 'yonetim_yayinladi', data: { gerekce: b.gerekce } },
          });
          await this.kaydet(tx, ctx, 'talep_yeniden_yayinda', 'demand', d.id, { gerekce: b.gerekce }, ip);
        });
        if (!sureli) s.notlar.push(`${ad}: süresi dolmuştu; "Süreyi değiştir" ile yayına alınabilir`);
        s.yapilan++;
        continue;
      }
      if (islem === 'gizle') {
        if (gizli || d.status === 'CLOSED' || d.status === 'COMPLETED' || d.status === 'DRAFT') {
          s.atlanan.push(ad);
          continue;
        }
        await this.moderasyonla(
          ctx,
          { targetType: 'talep', targetId: d.id, userId: d.userId, accountId: d.accountId },
          b.gerekce,
          ip,
        );
        s.yapilan++;
        continue;
      }
      if (d.status !== 'PUBLISHED' || (islem === 'kategori' && d.categoryId === hedef?.id)) {
        s.atlanan.push(ad);
        continue;
      }
      await this.db.$transaction(async (tx) => {
        if (islem === 'duzeltme') {
          await tx.demand.update({
            where: { id: d.id },
            data: { correctionAt: new Date(), correctionNote: b.gerekce },
          });
          await this.outbox.add(tx, 'talep.calisan_duzeltme', { demandId: d.id });
        } else {
          await tx.demand.update({ where: { id: d.id }, data: { suggestedCategoryId: hedef?.id } });
          await this.outbox.add(tx, 'talep.kategori_onerisi', { demandId: d.id, gerekce: b.gerekce });
        }
        await this.kaydet(
          tx,
          ctx,
          islem === 'duzeltme' ? 'talep_duzeltme_istendi' : 'talep_kategori_onerildi',
          'demand',
          d.id,
          { gerekce: b.gerekce, ...(hedef ? { kategori: hedef.slug } : {}) },
          ip,
        );
      });
      s.yapilan++;
    }
    return s;
  }

  /** Portföy araçlarına toplu işlem: yayından kaldır, yeniden yayına al, gizle, belge iste, galeriye bildir */
  private async aracIslem(ctx: ModeratorCtx, b: ListingActionInput, ip?: string): Promise<Sonuc> {
    if (!(b.islem in VEHICLE_ACTIONS)) throw new BadRequestException('Bilinmeyen işlem');
    const islem = b.islem as VehicleAction;
    const list = await this.db.portfolioVehicle.findMany({
      where: { id: { in: b.ids } },
      select: { id: true, no: true, accountId: true, status: true, moderatedAt: true, staffRemovedAt: true },
    });
    const s = yeniSonuc();
    const bildir = b.bildir !== false;
    for (const v of list) {
      const ad = `Araç ${v.no}`;
      if (islem === 'kaldir') {
        // Yalnızca yayındaki araç: EİDS bekleyen araç onaylanınca kendiliğinden yayına girerdi
        if (v.status !== 'PUBLISHED' || v.moderatedAt || v.staffRemovedAt) {
          s.atlanan.push(ad);
          continue;
        }
        await this.db.$transaction(async (tx) => {
          const now = new Date();
          await tx.portfolioVehicle.update({
            where: { id: v.id },
            data: { status: 'PASSIVE', passiveAt: now, staffRemovedAt: now, staffRemovedNote: b.gerekce },
          });
          await this.outbox.add(tx, 'portfoy.kalkti', { vehicleId: v.id });
          // Kaldırılan aracın fotoğrafı katalogda temsilî görsel olarak kalmaz (Karar 34)
          await galeriFotoGeriCek(tx, { vehicleId: v.id });
          if (bildir)
            await this.outbox.add(tx, 'ilan.kaldirildi', { tur: 'arac', id: v.id, gerekce: b.gerekce });
          await this.kaydet(
            tx,
            ctx,
            'portfoy_yayindan_kaldirildi',
            'portfolio_vehicle',
            v.id,
            { gerekce: b.gerekce, bildir },
            ip,
          );
        });
        s.yapilan++;
        continue;
      }
      if (islem === 'yayinla') {
        if (!v.moderatedAt && !v.staffRemovedAt) {
          s.atlanan.push(ad);
          continue;
        }
        const yayin = v.status === 'PASSIVE';
        await this.db.$transaction(async (tx) => {
          if (v.moderatedAt) await this.moderation.gizlemeyiGeriAl(tx, 'arac', v.id);
          await tx.portfolioVehicle.update({
            where: { id: v.id },
            data: {
              moderatedAt: null,
              staffRemovedAt: null,
              staffRemovedNote: null,
              ...(yayin ? { status: 'PUBLISHED', passiveAt: null, publishedAt: new Date() } : {}),
            },
          });
          if (yayin) await this.outbox.add(tx, 'portfoy.yayinlandi', { vehicleId: v.id });
          if (bildir)
            await this.outbox.add(tx, 'ilan.yeniden_yayinda', { tur: 'arac', id: v.id, gerekce: b.gerekce });
          await this.kaydet(
            tx,
            ctx,
            'portfoy_yeniden_yayinda',
            'portfolio_vehicle',
            v.id,
            { gerekce: b.gerekce },
            ip,
          );
        });
        s.yapilan++;
        continue;
      }
      if (islem === 'gizle') {
        if (v.moderatedAt || v.status === 'DRAFT') {
          s.atlanan.push(ad);
          continue;
        }
        const sahip = await this.db.accountMember.findFirst({
          where: { accountId: v.accountId, role: 'OWNER' },
          select: { userId: true },
        });
        if (!sahip) {
          s.atlanan.push(ad);
          continue;
        }
        await this.moderasyonla(
          ctx,
          { targetType: 'arac', targetId: v.id, userId: sahip.userId, accountId: v.accountId },
          b.gerekce,
          ip,
        );
        s.yapilan++;
        continue;
      }
      if (v.status === 'DRAFT') {
        s.atlanan.push(ad);
        continue;
      }
      await this.db.$transaction(async (tx) => {
        await this.outbox.add(tx, islem === 'belge' ? 'portfoy.belge_istendi' : 'portfoy.calisan_notu', {
          vehicleId: v.id,
          not: b.gerekce,
        });
        await this.kaydet(
          tx,
          ctx,
          islem === 'belge' ? 'portfoy_belge_istendi' : 'portfoy_galeriye_bildirildi',
          'portfolio_vehicle',
          v.id,
          { not: b.gerekce },
          ip,
        );
      });
      s.yapilan++;
    }
    return s;
  }

  /** Garaj araçlarına toplu işlem: kaldır (beklemeye alınır) ve geri al */
  private async garajIslem(ctx: ModeratorCtx, b: ListingActionInput, ip?: string): Promise<Sonuc> {
    if (!(b.islem in GARAGE_ACTIONS)) throw new BadRequestException('Bilinmeyen işlem');
    const islem = b.islem as GarageAction;
    const list = await this.db.garageVehicle.findMany({
      where: { id: { in: b.ids } },
      select: { id: true, status: true, staffRemovedAt: true, makeName: true, modelName: true, year: true },
    });
    const s = yeniSonuc();
    const bildir = b.bildir !== false;
    for (const v of list) {
      const ad = `Garaj aracı ${[v.year, v.makeName, v.modelName].filter(Boolean).join(' ')}`;
      const oldu = await this.db.$transaction(async (tx) => {
        const ok =
          islem === 'kaldir'
            ? await this.garage.yonetimKaldir(tx, v.id, b.gerekce)
            : await this.garage.yonetimGeriAl(tx, v.id);
        if (!ok) return false;
        if (bildir)
          await this.outbox.add(tx, islem === 'kaldir' ? 'ilan.kaldirildi' : 'ilan.yeniden_yayinda', {
            tur: 'garaj',
            id: v.id,
            gerekce: b.gerekce,
          });
        await this.kaydet(
          tx,
          ctx,
          islem === 'kaldir' ? 'garaj_araci_kaldirildi' : 'garaj_araci_geri_alindi',
          'garage_vehicle',
          v.id,
          { gerekce: b.gerekce, bildir },
          ip,
        );
        return true;
      });
      if (oldu) s.yapilan++;
      else s.atlanan.push(ad);
    }
    return s;
  }

  // ── Süre, düzenleme, fotoğraf ─────────────────────────────────

  /**
   * Talebin bitiş tarihi (ücretsiz; kullanıcının uzatma hakkı düşmez). Yayındaki talep ve süresi dolmuş talep; süresi
   * dolmuş talep yeni tarihle yeniden yayına girer. Tarih o günün sonu (İstanbul), en az bir saat sonra, en çok bir yıl.
   */
  async sure(ctx: ModeratorCtx, b: ListingExpiryInput, ip?: string): Promise<Sonuc> {
    const bitis = new Date(`${b.bitis}T23:59:59+03:00`);
    const now = new Date();
    if (bitis.getTime() - now.getTime() < 3_600_000)
      throw new BadRequestException('Bitiş en az bir saat sonra olmalı');
    if (bitis.getTime() - now.getTime() > 366 * 86_400_000)
      throw new BadRequestException('Bitiş en çok bir yıl sonrası olabilir');
    const list = await this.db.demand.findMany({
      where: { id: { in: b.ids } },
      select: { id: true, no: true, status: true, passiveReason: true, expiresAt: true },
    });
    const s = yeniSonuc();
    for (const d of list) {
      const doldu = d.status === 'PASSIVE' && d.passiveReason === 'sure_doldu';
      if (d.status !== 'PUBLISHED' && !doldu) {
        s.atlanan.push(`No ${d.no}`);
        continue;
      }
      await this.db.$transaction(async (tx) => {
        await tx.demand.update({
          where: { id: d.id },
          data: {
            expiresAt: bitis,
            reminderDays: null,
            ...(doldu ? { status: 'PUBLISHED', passiveAt: null, passiveReason: null } : {}),
          },
        });
        await tx.demandEvent.create({
          data: {
            demandId: d.id,
            type: 'yonetim_sure',
            data: { gerekce: b.gerekce, bitis: bitis.toISOString() },
          },
        });
        await this.outbox.add(tx, doldu ? 'talep.yayinlandi' : 'talep.uzatildi', { demandId: d.id });
        await this.outbox.add(tx, 'talep.sure_degisti', { demandId: d.id, gerekce: b.gerekce });
        await this.audit.record(
          {
            actorType: 'STAFF',
            actorId: ctx.staff.id,
            action: 'talep_suresi_degisti',
            entityType: 'demand',
            entityId: d.id,
            before: { bitis: d.expiresAt?.toISOString() ?? null },
            after: { bitis: bitis.toISOString(), gerekce: b.gerekce },
            ip,
          },
          tx,
        );
      });
      s.yapilan++;
    }
    return s;
  }

  /** Başlık ve açıklamayı düzeltir (talepte ikisi, araçta açıklama); sahibine bildirilir. Taslak değişmez. */
  async duzenle(ctx: ModeratorCtx, tur: ListingTab, id: string, b: ListingEditInput, ip?: string) {
    const ne = `${[
      b.baslik !== undefined ? 'başlığını' : null,
      b.aciklama !== undefined ? 'açıklamasını' : null,
    ]
      .filter(Boolean)
      .join(' ve ')} düzelttik`;
    if (tur === 'talep') {
      const d = await this.db.demand.findUnique({
        where: { id },
        select: { id: true, status: true, headline: true, data: true },
      });
      if (!d) throw new NotFoundException('Talep bulunamadı');
      if (d.status !== 'PUBLISHED' && d.status !== 'PASSIVE')
        throw new BadRequestException('Yalnızca yayındaki ya da pasif talep düzeltilir');
      const data = (d.data ?? {}) as { alanlar?: Record<string, unknown> };
      await this.db.$transaction(async (tx) => {
        await tx.demand.update({
          where: { id },
          data: {
            ...(b.baslik !== undefined ? { headline: b.baslik || null } : {}),
            ...(b.aciklama !== undefined
              ? {
                  data: {
                    ...data,
                    alanlar: { ...(data.alanlar ?? {}), aciklama: b.aciklama || undefined },
                  } as Prisma.InputJsonValue,
                }
              : {}),
          },
        });
        await tx.demandEvent.create({
          data: { demandId: id, type: 'yonetim_duzenledi', data: { gerekce: b.gerekce } },
        });
        if (d.status === 'PUBLISHED') await this.outbox.add(tx, 'talep.guncellendi', { demandId: id });
        await this.outbox.add(tx, 'ilan.duzenlendi', { tur, id, gerekce: b.gerekce, ne });
        await this.audit.record(
          {
            actorType: 'STAFF',
            actorId: ctx.staff.id,
            action: 'talep_calisan_duzenledi',
            entityType: 'demand',
            entityId: id,
            before: {
              ...(b.baslik !== undefined ? { baslik: d.headline } : {}),
              ...(b.aciklama !== undefined ? { aciklama: aciklamaOf(d.data) } : {}),
            },
            after: { ...b },
            ip,
          },
          tx,
        );
      });
      return this.detay(tur, id);
    }
    if (b.baslik !== undefined) throw new BadRequestException('Araçta başlık yok; başlık katalogdan gelir');
    if (tur === 'arac') {
      const v = await this.db.portfolioVehicle.findUnique({
        where: { id },
        select: { status: true, description: true },
      });
      if (!v) throw new NotFoundException('Araç bulunamadı');
      if (v.status === 'DRAFT' || v.status === 'SOLD')
        throw new BadRequestException('Taslak ya da satılmış araç düzeltilmez');
      await this.db.$transaction(async (tx) => {
        await tx.portfolioVehicle.update({ where: { id }, data: { description: b.aciklama || null } });
        if (v.status === 'PUBLISHED') await this.outbox.add(tx, 'portfoy.guncellendi', { vehicleId: id });
        await this.outbox.add(tx, 'ilan.duzenlendi', { tur, id, gerekce: b.gerekce, ne });
        await this.audit.record(
          {
            actorType: 'STAFF',
            actorId: ctx.staff.id,
            action: 'portfoy_calisan_duzenledi',
            entityType: 'portfolio_vehicle',
            entityId: id,
            before: { aciklama: v.description },
            after: { ...b },
            ip,
          },
          tx,
        );
      });
      return this.detay(tur, id);
    }
    const v = await this.db.garageVehicle.findUnique({
      where: { id },
      select: { status: true, description: true },
    });
    if (!v || v.status === 'CIKARILDI') throw new NotFoundException('Araç bulunamadı');
    await this.db.$transaction(async (tx) => {
      await tx.garageVehicle.update({ where: { id }, data: { description: b.aciklama || null } });
      await this.outbox.add(tx, 'ilan.duzenlendi', { tur, id, gerekce: b.gerekce, ne });
      await this.audit.record(
        {
          actorType: 'STAFF',
          actorId: ctx.staff.id,
          action: 'garaj_calisan_duzenledi',
          entityType: 'garage_vehicle',
          entityId: id,
          before: { aciklama: v.description },
          after: { ...b },
          ip,
        },
        tx,
      );
    });
    return this.detay(tur, id);
  }

  /** Tek fotoğrafı kaldırır (galeri ve garaj aracı); kalanlar yeniden sıralanır, sahibine isteğe bağlı bildirilir */
  async fotoKaldir(
    ctx: ModeratorCtx,
    tur: 'arac' | 'garaj',
    photoId: string,
    b: { gerekce: string; bildir?: boolean },
    ip?: string,
  ) {
    const bildir = b.bildir !== false;
    if (tur === 'arac') {
      const p = await this.db.portfolioPhoto.findUnique({
        where: { id: photoId },
        select: { vehicleId: true, vehicle: { select: { status: true } } },
      });
      if (!p) throw new NotFoundException('Fotoğraf bulunamadı');
      await this.db.$transaction(async (tx) => {
        await tx.portfolioPhoto.delete({ where: { id: photoId } });
        // Silinen fotoğraf katalogda temsilî görselse geri çekilir (Karar 34)
        await galeriFotoGeriCek(tx, { photoId });
        const kalan = await tx.portfolioPhoto.findMany({
          where: { vehicleId: p.vehicleId },
          orderBy: { sort: 'asc' },
        });
        for (const [i, x] of kalan.entries())
          if (x.sort !== i) await tx.portfolioPhoto.update({ where: { id: x.id }, data: { sort: i } });
        if (p.vehicle.status === 'PUBLISHED')
          await this.outbox.add(tx, 'portfoy.guncellendi', { vehicleId: p.vehicleId });
        if (bildir)
          await this.outbox.add(tx, 'ilan.duzenlendi', {
            tur,
            id: p.vehicleId,
            gerekce: b.gerekce,
            ne: 'bir fotoğrafını kaldırdık',
          });
        await this.kaydet(
          tx,
          ctx,
          'portfoy_fotografi_kaldirildi',
          'portfolio_vehicle',
          p.vehicleId,
          { foto: photoId, gerekce: b.gerekce, bildir },
          ip,
        );
      });
      return this.detay(tur, p.vehicleId);
    }
    const p = await this.db.garagePhoto.findUnique({
      where: { id: photoId },
      select: { vehicleId: true, storageKey: true },
    });
    if (!p) throw new NotFoundException('Fotoğraf bulunamadı');
    await this.db.$transaction(async (tx) => {
      await tx.garagePhoto.delete({ where: { id: photoId } });
      const kalan = await tx.garagePhoto.findMany({
        where: { vehicleId: p.vehicleId },
        orderBy: { sort: 'asc' },
      });
      for (const [i, x] of kalan.entries())
        if (x.sort !== i) await tx.garagePhoto.update({ where: { id: x.id }, data: { sort: i } });
      if (bildir)
        await this.outbox.add(tx, 'ilan.duzenlendi', {
          tur,
          id: p.vehicleId,
          gerekce: b.gerekce,
          ne: 'bir fotoğrafını kaldırdık',
        });
      await this.kaydet(
        tx,
        ctx,
        'garaj_fotografi_kaldirildi',
        'garage_vehicle',
        p.vehicleId,
        { foto: photoId, gerekce: b.gerekce, bildir },
        ip,
      );
    });
    // Garaj dosyası herkese açık değildir; kaldırılan fotoğraf depodan da silinir (sahibinin silmesiyle aynı)
    await this.storage.delete(p.storageKey);
    return this.detay(tur, p.vehicleId);
  }

  /**
   * Kullanıcı kartından bütün ilanları yayından kaldırma (yalnızca Sahip ve Yönetici): yayındaki talepleri, sahibi
   * olduğu galerinin yayındaki portföy araçları ve garaj araçları. Hesap açık kalır; askı ve engelleme ayrı işlemdir.
   */
  async kullaniciIlanlari(
    ctx: ModeratorCtx,
    userId: string,
    b: { gerekce: string; bildir?: boolean },
    ip?: string,
  ) {
    const u = await this.db.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!u) throw new NotFoundException('Kullanıcı bulunamadı');
    const [talepler, galeriler, garaj] = await Promise.all([
      this.db.demand.findMany({ where: { userId, status: 'PUBLISHED' }, select: { id: true } }),
      this.db.accountMember.findMany({
        where: { userId, role: 'OWNER', account: { kind: { not: 'INDIVIDUAL' } } },
        select: { accountId: true },
      }),
      this.db.garageVehicle.findMany({
        where: { userId, status: { not: 'CIKARILDI' }, staffRemovedAt: null },
        select: { id: true },
      }),
    ]);
    const araclar = galeriler.length
      ? await this.db.portfolioVehicle.findMany({
          where: {
            accountId: { in: galeriler.map((g) => g.accountId) },
            status: 'PUBLISHED',
            moderatedAt: null,
            staffRemovedAt: null,
          },
          select: { id: true },
        })
      : [];
    const ortak = { islem: 'kaldir', gerekce: b.gerekce, bildir: b.bildir };
    const parca = <T extends { id: string }>(xs: T[]) =>
      Array.from({ length: Math.ceil(xs.length / 50) }, (_, i) =>
        xs.slice(i * 50, i * 50 + 50).map((x) => x.id),
      );
    let talep = 0;
    let arac = 0;
    let garajSayi = 0;
    for (const ids of parca(talepler)) talep += (await this.talepIslem(ctx, { ...ortak, ids }, ip)).yapilan;
    for (const ids of parca(araclar)) arac += (await this.aracIslem(ctx, { ...ortak, ids }, ip)).yapilan;
    for (const ids of parca(garaj)) garajSayi += (await this.garajIslem(ctx, { ...ortak, ids }, ip)).yapilan;
    await this.audit.record({
      actorType: 'STAFF',
      actorId: ctx.staff.id,
      action: 'kullanici_ilanlari_kaldirildi',
      entityType: 'user',
      entityId: userId,
      after: { talep, arac, garaj: garajSayi, gerekce: b.gerekce },
      ip,
    });
    return { talep, arac, garaj: garajSayi };
  }

  // ── Yardımcılar ───────────────────────────────────────────────

  private kaydet(
    tx: Tx,
    ctx: ModeratorCtx,
    action: string,
    entityType: string,
    entityId: string,
    after: Record<string, unknown>,
    ip?: string,
  ) {
    return this.audit.record(
      {
        actorType: 'STAFF',
        actorId: ctx.staff.id,
        action,
        entityType,
        entityId,
        after: after as Prisma.InputJsonValue,
        ip,
      },
      tx,
    );
  }

  private async kategori(slug?: string) {
    if (!slug) throw new BadRequestException('Önerilecek kategoriyi seç');
    const c = await this.db.category.findUnique({
      where: { slug },
      select: { id: true, slug: true, enabled: true },
    });
    if (!c?.enabled) throw new BadRequestException('Kategori bulunamadı');
    return c;
  }

  /** Çalışan kaynaklı moderasyon kaydı açılır ve "gizle" kararıyla kapanır (bildirim, itiraz ve geçmiş aynı) */
  private async moderasyonla(
    ctx: ModeratorCtx,
    h: { targetType: 'talep' | 'arac'; targetId: string; userId: string; accountId: string | null },
    gerekce: string,
    ip?: string,
  ) {
    const id = uuidv7();
    await this.db.report.create({
      data: {
        id,
        source: 'calisan',
        targetType: h.targetType,
        targetId: h.targetId,
        targetUserId: h.userId,
        targetAccountId: h.accountId,
        reason: 'diger',
        priority: 'normal',
        note: gerekce,
        dueAt: new Date(),
      },
    });
    await this.moderation.decide(ctx, id, { karar: 'gizle', not: gerekce }, ip);
  }
}
