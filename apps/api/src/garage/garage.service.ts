import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { type GarageVehicle, type Prisma, uuidv7 } from '@rengarenk/db';
import {
  butceFarki,
  type CategoryDefinition,
  COLORS,
  compactBudget,
  type EidsOnSorgu,
  evaluateMatch,
  FUELS,
  GARAGE_BUYER_WEEKLY,
  GARAGE_CATEGORIES,
  GARAGE_FREE_SLOTS,
  GARAGE_PHOTO_MAX,
  GARAGE_PHOTO_MIN,
  GARAGE_PRICE_TOLERANCE,
  GARAGE_REMINDER_KINDS,
  GARAGE_SLOT_MONTHS,
  GARAGE_SLOT_PRODUCT,
  GARAGE_STATUS_NAMES,
  GARAGE_VERIFY_NAMES,
  type GarageReminderKind,
  type GarageRemoveReason,
  type GarageVehicleData,
  GEARBOXES,
  gecerliKasa,
  gecerliPaket,
  gunFarki,
  hatirlatmaEsigi,
  hideDemandText,
  katalogAnahtari,
  MATCH_MIN_SCORE,
  type MatchDemand,
  type MatchVehicle,
  normalizePlate,
  productByKey,
  tarihKalan,
} from '@rengarenk/shared';
import { AuditService } from '../audit/audit.service.js';
import { eidsKatalogOnerisi } from '../catalog/eids-oneri.js';
import { sniff } from '../common/files.js';
import { ENV, type Env } from '../config/env.js';
import { type Db, PRISMA, type Tx } from '../database/prisma.js';
import { EidsService, yetkiYokMetni } from '../eids/eids.service.js';
import { yilOku } from '../eids/eids-provider.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { photoHash } from '../portfolio/photo-hash.js';
import { vehicleNames } from '../portfolio/vehicle-names.js';
import { PricingService } from '../pricing/pricing.service.js';
import { SecretBox } from '../staff/secret-box.js';
import { STORAGE, type Storage } from '../storage/storage.service.js';
import { garajImzasi, garajLinki } from './garage-links.js';
import { takasKarti } from './trade-card.js';

const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
const REPORT_MAX_BYTES = 10 * 1024 * 1024;
const ad = <T extends { key: string; ad: string }>(list: readonly T[], k: string | null) =>
  k ? (list.find((x) => x.key === k)?.ad ?? k) : null;
const binlik = (n: number | bigint) => new Intl.NumberFormat('tr-TR').format(n);
const gun = (s: string | null | undefined) => (s ? new Date(`${s}T00:00:00Z`) : null);
const isoGun = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

type DemandRow = {
  id: string;
  no: bigint;
  userId: string;
  categoryId: string;
  schemaVersion: number | null;
  data: Prisma.JsonValue;
  headline: string | null;
  title: string | null;
  il: string | null;
  ilce: string | null;
  budgetMin: bigint | null;
  budgetMax: bigint | null;
  publishedAt: Date | null;
};
const DEMAND_SELECT = {
  id: true,
  no: true,
  userId: true,
  categoryId: true,
  schemaVersion: true,
  data: true,
  headline: true,
  title: true,
  il: true,
  ilce: true,
  budgetMin: true,
  budgetMax: true,
  publishedAt: true,
} as const;

export interface Talip {
  demand: DemandRow;
  skor: number;
  /** Beklenen fiyatın bütçeye uzaklığı (TL): 0 bütçe içinde, artı üstünde, eksi altında (pazarlık payı içinde) */
  fark: number;
}

/**
 * Garajım (Karar 60–64). Araç sahibine aittir ve yalnızca ona görünür. Plaka yalnızca EİDS sorgusu için şifreli tutulur
 * (doğrulanmış araçta ilan süresi dolunca yeniden sorgu); aynı plakanın ikinci kez eklenmemesi için anahtarlı özeti kalır. Aynı anda 1 araç
 * ücretsiz, her ek araç için hak defterindeki "ek garaj yeri" (12 ay). Talip olanlar ve "alıcı çıkarsa haber ver",
 * eşleştirme motorunun skoruyla (aracın sahibi "sahibinden") hesaplanır.
 */
@Injectable()
export class GarageService {
  private readonly log = new Logger(GarageService.name);
  private readonly box: SecretBox;
  private readonly defs = new Map<string, CategoryDefinition>();

  constructor(
    @Inject(PRISMA) private readonly db: Db,
    @Inject(ENV) env: Env,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly pricing: PricingService,
    private readonly eids: EidsService,
  ) {
    this.box = SecretBox.forGarage(env);
  }

  // ── Bağlam ────────────────────────────────────────────────────

  private async kisisel(userId: string, tx: Tx | Db = this.db) {
    const m = await tx.accountMember.findFirst({
      where: { userId, role: 'OWNER', account: { kind: 'INDIVIDUAL' } },
      select: { accountId: true },
    });
    if (!m) throw new ForbiddenException('Bireysel hesap bulunamadı');
    return m.accountId;
  }

  private async own(userId: string, id: string) {
    const v = await this.db.garageVehicle.findFirst({ where: { id, userId } });
    if (!v || v.status === 'CIKARILDI') throw new NotFoundException('Araç garajınızda yok');
    return v;
  }

  /**
   * Garaj yeri (Karar 60): 1 ücretsiz + son 12 ayda alınan ek garaj yerleri. Ek yer hak defterine satın almayla yazılır;
   * süresi defter satırının tarihinden sayılır, iade edilen satın alma (eksi satır) yeri düşürür.
   */
  async kapasite(userId: string, tx: Tx | Db = this.db, now = new Date()) {
    const accountId = await this.kisisel(userId, tx);
    const sinir = new Date(now);
    sinir.setMonth(sinir.getMonth() - GARAGE_SLOT_MONTHS);
    const satirlar = await tx.entitlementLedger.findMany({
      where: { accountId, kind: GARAGE_SLOT_PRODUCT, createdAt: { gt: sinir, lte: now } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, delta: true, createdAt: true },
    });
    const net = Math.max(
      0,
      satirlar.reduce((a, r) => a + r.delta, 0),
    );
    // Gösterimde en geç biten yerler kalır (iade edilen yer en eski satırdan düşülmüş sayılır)
    const ekler = satirlar
      .filter((r) => r.delta > 0)
      .map((r) => {
        const bitis = new Date(r.createdAt);
        bitis.setMonth(bitis.getMonth() + GARAGE_SLOT_MONTHS);
        return { id: String(r.id), bitis };
      })
      .slice(-net || satirlar.length)
      .slice(0, net);
    return { toplam: GARAGE_FREE_SLOTS + net, ekler };
  }

  private async etkinSayisi(userId: string, tx: Tx | Db = this.db, haric?: string) {
    return tx.garageVehicle.count({
      where: { userId, status: 'AKTIF', ...(haric ? { id: { not: haric } } : {}) },
    });
  }

  // ── Katalog ve kategori ───────────────────────────────────────

  private async kategori(slug: string) {
    const cat = await this.db.category.findUnique({
      where: { slug },
      include: { parent: { select: { slug: true } } },
    });
    const kok = cat?.parent?.slug ?? cat?.slug;
    if (!cat?.enabled || !kok || !(GARAGE_CATEGORIES as readonly string[]).includes(kok)) {
      throw new BadRequestException('Garaja yalnızca plakalı kara taşıtları eklenir');
    }
    return cat;
  }

  private async katalog(d: GarageVehicleData) {
    if (!d.marka) return;
    const make = await this.db.catalogMake.findUnique({ where: { key: d.marka }, select: { id: true } });
    if (!make) throw new BadRequestException('Marka katalogda yok');
    if (d.seri) {
      const s = await this.db.catalogSeries.findUnique({ where: { key: d.seri }, select: { makeId: true } });
      if (s?.makeId !== make.id) throw new BadRequestException('Seri bu markada yok');
    }
    if (d.model) {
      const m = await this.db.catalogModel.findUnique({ where: { key: d.model }, select: { makeId: true } });
      if (m?.makeId !== make.id) throw new BadRequestException('Model bu markada yok');
    }
  }

  private kolonlar(d: GarageVehicleData) {
    return {
      makeKey: d.marka ?? null,
      seriesKey: d.seri ?? null,
      modelKey: d.model ?? null,
      generationKey: d.kasa ?? null,
      trimKey: d.paket ?? null,
      makeName: d.marka ? null : (d.markaAd ?? null),
      modelName: d.model ? null : (d.modelAd ?? null),
      year: d.yil,
      km: d.km,
      fuel: d.yakit ?? null,
      gearbox: d.vites ?? null,
      color: d.renk ?? null,
      damage: d.hasar as unknown as Prisma.InputJsonValue,
      description: d.aciklama || null,
      expectedPriceTl: d.beklenenFiyat ? BigInt(d.beklenenFiyat) : null,
      il: d.il,
      ilce: d.ilce || null,
      notifyBuyers: d.haberVer,
      inspectionUntil: gun(d.muayene),
      trafficUntil: gun(d.trafik),
      cascoUntil: gun(d.kasko),
    };
  }

  // ── Ekle, düzenle, oku ────────────────────────────────────────

  async create(userId: string, d: GarageVehicleData, ip?: string) {
    const cat = await this.kategori(d.kategori);
    await this.katalog(d);
    const id = uuidv7();
    await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`garaj:${userId}`}))`;
      const { toplam } = await this.kapasite(userId, tx);
      if ((await this.etkinSayisi(userId, tx)) >= toplam) {
        throw new ConflictException({
          code: 'garaj_dolu',
          message:
            'Garajınız dolu. Yeni araç için ek garaj yeri alabilir ya da bir aracınızı garajdan çıkarabilirsiniz.',
        });
      }
      await tx.garageVehicle.create({
        data: { id, userId, categoryId: cat.id, ...this.kolonlar(d) },
      });
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: userId,
          action: 'garaj_eklendi',
          entityType: 'garage_vehicle',
          entityId: id,
          ip,
        },
        tx,
      );
    });
    return this.detail(userId, id);
  }

  async update(userId: string, id: string, d: GarageVehicleData, ip?: string) {
    const v = await this.own(userId, id);
    // EİDS'ten gelen model yılı değiştirilemez (yönetmelik m.21/1-a)
    const eidsYil = v.verify === 'DOGRULANDI' ? yilOku(v.eidsYear) : null;
    if (eidsYil && d.yil !== eidsYil)
      throw new UnprocessableEntityException(
        `Model yılı e-Devlet kaydından gelir (${eidsYil}); değiştirilemez`,
      );
    const cat = await this.kategori(d.kategori);
    await this.katalog(d);
    await this.db.$transaction(async (tx) => {
      await tx.garageVehicle.update({ where: { id }, data: { categoryId: cat.id, ...this.kolonlar(d) } });
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: userId,
          action: 'garaj_guncellendi',
          entityType: 'garage_vehicle',
          entityId: id,
          ip,
        },
        tx,
      );
      await this.takasDizini(tx, id);
    });
    return this.detail(userId, id);
  }

  /** Garaj kartındaki anahtar ve tarihler */
  async ayar(
    userId: string,
    id: string,
    a: { haberVer?: boolean; muayene?: string | null; trafik?: string | null; kasko?: string | null },
  ) {
    await this.own(userId, id);
    await this.db.garageVehicle.update({
      where: { id },
      data: {
        ...(a.haberVer === undefined ? {} : { notifyBuyers: a.haberVer }),
        ...(a.muayene === undefined ? {} : { inspectionUntil: gun(a.muayene) }),
        ...(a.trafik === undefined ? {} : { trafficUntil: gun(a.trafik) }),
        ...(a.kasko === undefined ? {} : { cascoUntil: gun(a.kasko) }),
      },
    });
    return this.detail(userId, id);
  }

  private hatirlatmalar(v: GarageVehicle) {
    const tarihler: [GarageReminderKind, Date | null][] = [
      ['muayene', v.inspectionUntil],
      ['trafik', v.trafficUntil],
      ['kasko', v.cascoUntil],
    ];
    return tarihler.map(([tur, t]) => ({
      tur,
      ad: GARAGE_REMINDER_KINDS[tur],
      tarih: isoGun(t),
      yazi: t ? tarihKalan(t) : null,
      kalan: t ? gunFarki(t) : null,
    }));
  }

  private async goster(
    vs: (GarageVehicle & { photos: { id: string }[]; category: { slug: string; name: string } })[],
  ) {
    const n = await vehicleNames(this.db, vs);
    return vs.map((v) => {
      const isim = n(v);
      const h = v.damage as GarageVehicleData['hasar'];
      return {
        id: v.id,
        ad: isim.ad,
        kisaAd: [isim.seri ?? isim.model ?? isim.marka, v.year].filter(Boolean).join(' '),
        kategori: { slug: v.category.slug, ad: v.category.name },
        durum: v.status,
        durumAd: v.staffRemovedAt ? 'Rengarenksite kaldırdı' : GARAGE_STATUS_NAMES[v.status],
        /** Konsoldan kaldırıldıysa gerekçe: sahibi aracı etkin yapamaz, destekle iletişime geçer */
        yonetimNotu: v.staffRemovedAt ? (v.staffRemovedNote ?? '') : null,
        dogrulama: v.verify,
        dogrulamaAd: GARAGE_VERIFY_NAMES[v.verify],
        eidsNot: v.eidsNote,
        /** EİDS'ten gelen, değiştirilemeyen bilgiler (yönetmelik m.21/1-a) */
        eids:
          v.verify === 'DOGRULANDI'
            ? { marka: v.eidsMake, model: v.eidsModel, yil: v.eidsYear, bitis: v.eidsUntil }
            : null,
        ozet: [
          `${binlik(v.km)} km`,
          ad(GEARBOXES, v.gearbox),
          ad(FUELS, v.fuel),
          ad(COLORS, v.color),
          h.agirHasar ? 'Ağır hasar kaydı var' : null,
          h.tramer ? `Tramer ${binlik(h.tramer)} TL` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        veri: {
          kategori: v.category.slug,
          marka: v.makeKey ?? undefined,
          seri: v.seriesKey ?? undefined,
          model: v.modelKey ?? undefined,
          kasa: gecerliKasa(v.generationKey),
          paket: gecerliPaket(v.trimKey),
          markaAd: v.makeName ?? undefined,
          modelAd: v.modelName ?? undefined,
          yil: v.year,
          km: v.km,
          yakit: v.fuel ?? undefined,
          vites: v.gearbox ?? undefined,
          renk: v.color ?? undefined,
          hasar: h,
          aciklama: v.description ?? undefined,
          beklenenFiyat: v.expectedPriceTl === null ? null : Number(v.expectedPriceTl),
          il: v.il,
          ilce: v.ilce,
          haberVer: v.notifyBuyers,
          muayene: isoGun(v.inspectionUntil),
          trafik: isoGun(v.trafficUntil),
          kasko: isoGun(v.cascoUntil),
        },
        fotolar: v.photos.map((p) => ({ id: p.id, url: garajLinki(this.box, 'foto', p.id) })),
        ekspertiz: v.reportKey
          ? {
              ad: v.reportName ?? 'ekspertiz',
              tarih: isoGun(v.reportDate),
              url: garajLinki(this.box, 'ekspertiz', v.id),
            }
          : null,
        hatirlatmalar: this.hatirlatmalar(v),
      };
    });
  }

  private async satirlar(where: Prisma.GarageVehicleWhereInput) {
    return this.db.garageVehicle.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      include: {
        photos: { orderBy: { sort: 'asc' }, select: { id: true } },
        category: { select: { slug: true, name: true } },
      },
    });
  }

  async detail(userId: string, id: string) {
    const [v] = await this.goster(await this.satirlar({ id, userId, status: { not: 'CIKARILDI' } }));
    if (!v) throw new NotFoundException('Araç garajınızda yok');
    return v;
  }

  /** Garajım sayfası: garaj yeri, araçlar, her aracın talip özeti, ürün fiyatı */
  async overview(userId: string) {
    const [k, rows, u, kitap] = await Promise.all([
      this.kapasite(userId),
      this.satirlar({ userId, status: { not: 'CIKARILDI' } }),
      this.db.user.findUnique({ where: { id: userId }, select: { il: true, ilce: true } }),
      this.pricing.bookFor(userId),
    ]);
    const araclar = await this.goster(rows);
    const talipler = await Promise.all(
      rows.map((r) => (r.status === 'AKTIF' ? this.talipler(r) : Promise.resolve([] as Talip[]))),
    );
    const urun = productByKey(GARAGE_SLOT_PRODUCT);
    return {
      kapasite: {
        toplam: k.toplam,
        etkin: rows.filter((r) => r.status === 'AKTIF').length,
        ucretsiz: GARAGE_FREE_SLOTS,
        ekler: k.ekler.map((e) => ({ bitis: e.bitis.toISOString() })),
      },
      urun: {
        key: GARAGE_SLOT_PRODUCT,
        tl: kitap.urunler[GARAGE_SLOT_PRODUCT] ?? urun?.tl ?? 0,
        mobil: urun?.mobil ?? 0,
      },
      profil: { il: u?.il ?? null, ilce: u?.ilce ?? null },
      fotoSinir: { min: GARAGE_PHOTO_MIN, max: GARAGE_PHOTO_MAX },
      araclar: araclar.map((a, i) => ({ ...a, talip: this.talipOzeti(talipler[i] ?? []) })),
    };
  }

  private talipOzeti(ts: Talip[]) {
    const butceler = ts
      .map((t) => (t.demand.budgetMax === null ? null : Number(t.demand.budgetMax)))
      .filter((x): x is number => x !== null);
    return {
      sayi: ts.length,
      butceMin: butceler.length ? Math.min(...butceler) : null,
      butceMax: butceler.length ? Math.max(...butceler) : null,
    };
  }

  // ── Araç sayfası ──────────────────────────────────────────────

  /**
   * Garaj aracının sayfası (sahip isteği, 7 Aralık 2026): fotoğraflar, araç bilgisi, boya ve hasar, açıklama, ekspertiz.
   * Görebilenler: sahibi; aracın iletildiği alıcı (fiyat iletirken gösterildiyse); araç yayındaki bir talepte takasa
   * konduysa giriş yapmış herkes. Plaka, kimlik ve ilçe yalnızca sahibine (plaka hiç gösterilmez).
   */
  async sayfa(viewerId: string, id: string) {
    const [v] = await this.satirlar({ id });
    if (!v) throw new NotFoundException('Araç bulunamadı');
    const sahibi = v.userId === viewerId;
    const iletim = sahibi ? null : await this.iletimOf(id, viewerId);
    const takas =
      !sahibi && !iletim && v.status === 'AKTIF' && v.verify === 'DOGRULANDI'
        ? await this.db.demand.findFirst({
            where: { tradeVehicleId: id, status: 'PUBLISHED' },
            select: { no: true },
          })
        : null;
    if (!sahibi && !iletim && !takas) throw new NotFoundException('Araç bulunamadı');
    if (sahibi && v.status === 'CIKARILDI') throw new NotFoundException('Araç garajınızda yok');
    const [a] = await this.goster([v]);
    if (!a) throw new NotFoundException('Araç bulunamadı');
    const n = (await vehicleNames(this.db, [v]))(v);
    const satista = v.status === 'AKTIF' && v.verify === 'DOGRULANDI';
    const fiyat =
      v.expectedPriceTl === null ? null : sahibi || iletim?.showPrice ? Number(v.expectedPriceTl) : null;
    return {
      id: v.id,
      rol: sahibi ? ('sahip' as const) : iletim ? ('alici' as const) : ('takas' as const),
      ad: a.ad,
      kisaAd: a.kisaAd,
      katalog: {
        marka: n.marka || null,
        seri: n.seri ?? null,
        model: n.model ?? null,
        paket: n.paket ?? null,
      },
      kategori: a.kategori,
      yil: v.year,
      km: v.km,
      yakit: ad(FUELS, v.fuel),
      vites: ad(GEARBOXES, v.gearbox),
      renk: ad(COLORS, v.color),
      il: v.il || null,
      ilce: sahibi ? v.ilce : null,
      ozet: a.ozet,
      dogrulandi: v.verify === 'DOGRULANDI',
      /** "EİDS'den yetki doğrulaması yapıldı" ve EİDS'in marka, ticari ad, model yılı */
      eids: a.eids ? { marka: a.eids.marka, model: a.eids.model, yil: a.eids.yil } : null,
      satista,
      durum: sahibi ? a.durum : null,
      dogrulama: sahibi ? a.dogrulama : null,
      dogrulamaAd: sahibi ? a.dogrulamaAd : null,
      fotolar: v.status === 'CIKARILDI' ? [] : a.fotolar.map((f) => f.url),
      ekspertiz: v.status === 'CIKARILDI' ? null : a.ekspertiz,
      hasar: a.veri.hasar,
      aciklama: v.description,
      fiyat,
      talepNo: iletim ? iletim.talepNo : takas ? Number(takas.no) : null,
      hatirlatmalar: sahibi ? a.hatirlatmalar : [],
      teknikAnahtar: {
        seriesKey: v.seriesKey,
        modelKey: v.modelKey,
        trimKey: v.trimKey,
        year: v.year,
        fuel: v.fuel,
        gearbox: v.gearbox,
      },
    };
  }

  /** Bu kişiye iletilmiş mi (alıcısı olduğu sohbette); en son iletim */
  private async iletimOf(vehicleId: string, viewerId: string) {
    const fs = await this.db.garageForward.findMany({
      where: { vehicleId },
      orderBy: { createdAt: 'desc' },
      select: { showPrice: true, demandId: true, conversationId: true },
    });
    if (!fs.length) return null;
    const c = await this.db.conversation.findMany({
      where: { id: { in: fs.map((f) => f.conversationId) }, buyerUserId: viewerId },
      select: { id: true },
    });
    const f = fs.find((x) => c.some((y) => y.id === x.conversationId));
    if (!f) return null;
    const d = await this.db.demand.findUnique({ where: { id: f.demandId }, select: { no: true } });
    return { showPrice: f.showPrice, talepNo: d ? Number(d.no) : null };
  }

  // ── Fotoğraf ve ekspertiz ─────────────────────────────────────

  async addPhoto(userId: string, id: string, body: Uint8Array) {
    await this.own(userId, id);
    if (body.byteLength === 0 || body.byteLength > PHOTO_MAX_BYTES)
      throw new BadRequestException('Fotoğraf en çok 8 MB olabilir');
    const mime = sniff(body);
    if (!mime || mime === 'application/pdf')
      throw new BadRequestException('Yalnızca JPG, PNG ya da WEBP fotoğraf yükleyebilirsiniz');
    const n = await this.db.garagePhoto.count({ where: { vehicleId: id } });
    if (n >= GARAGE_PHOTO_MAX)
      throw new ConflictException(`En fazla ${GARAGE_PHOTO_MAX} fotoğraf yükleyebilirsiniz`);
    const pid = uuidv7();
    const storageKey = `garaj/${id}/${pid}`;
    await this.storage.put(storageKey, body, mime);
    await this.db.garagePhoto.create({
      data: {
        id: pid,
        vehicleId: id,
        storageKey,
        mime,
        size: body.byteLength,
        sha256: createHash('sha256').update(body).digest('hex'),
        phash: await photoHash(body),
        sort: n,
      },
    });
    return this.detail(userId, id);
  }

  async removePhoto(userId: string, id: string, photoId: string) {
    await this.own(userId, id);
    const p = await this.db.garagePhoto.findFirst({ where: { id: photoId, vehicleId: id } });
    if (!p) throw new NotFoundException('Fotoğraf bulunamadı');
    await this.db.garagePhoto.delete({ where: { id: photoId } });
    await this.storage.delete(p.storageKey);
    const kalan = await this.db.garagePhoto.findMany({ where: { vehicleId: id }, orderBy: { sort: 'asc' } });
    await this.db.$transaction(
      kalan.map((x, i) => this.db.garagePhoto.update({ where: { id: x.id }, data: { sort: i } })),
    );
    return this.detail(userId, id);
  }

  /** İlk fotoğraf kapak olur */
  async kapakYap(userId: string, id: string, photoId: string) {
    await this.own(userId, id);
    const fotolar = await this.db.garagePhoto.findMany({
      where: { vehicleId: id },
      orderBy: { sort: 'asc' },
    });
    if (!fotolar.some((f) => f.id === photoId)) throw new NotFoundException('Fotoğraf bulunamadı');
    const sira = [photoId, ...fotolar.map((f) => f.id).filter((x) => x !== photoId)];
    await this.db.$transaction(
      sira.map((pid, i) => this.db.garagePhoto.update({ where: { id: pid }, data: { sort: i } })),
    );
    return this.detail(userId, id);
  }

  /** Ekspertiz raporu: PDF ya da fotoğraf */
  async setReport(userId: string, id: string, body: Uint8Array, tarih: string, fileName: string) {
    await this.own(userId, id);
    const mime = sniff(body);
    if (!mime) throw new BadRequestException('Ekspertiz raporu PDF ya da fotoğraf olmalı');
    if (body.byteLength > REPORT_MAX_BYTES) throw new BadRequestException('Rapor en çok 10 MB olabilir');
    const d = tarih ? new Date(`${tarih}T00:00:00Z`) : new Date();
    if (Number.isNaN(d.getTime()) || d > new Date())
      throw new BadRequestException('Rapor tarihi geçerli değil');
    const reportKey = `garaj/${id}/ekspertiz-${uuidv7()}`;
    await this.storage.put(reportKey, body, mime);
    await this.db.garageVehicle.update({
      where: { id },
      data: { reportKey, reportMime: mime, reportDate: d, reportName: fileName.slice(0, 200) || 'ekspertiz' },
    });
    return this.detail(userId, id);
  }

  async removeReport(userId: string, id: string) {
    const v = await this.own(userId, id);
    await this.db.garageVehicle.update({
      where: { id },
      data: { reportKey: null, reportMime: null, reportDate: null, reportName: null },
    });
    if (v.reportKey) await this.storage.delete(v.reportKey);
    return this.detail(userId, id);
  }

  /** İmzalı bağlantıyla dosya (garage-links.ts); çıkarılan aracın dosyası açılmaz */
  async dosya(tur: 'foto' | 'ekspertiz', id: string, e: string, s: string) {
    if (!garajImzasi(this.box, tur, id, e, s)) throw new NotFoundException('Bağlantının süresi dolmuş');
    if (tur === 'foto') {
      const p = await this.db.garagePhoto.findUnique({
        where: { id },
        include: { vehicle: { select: { status: true } } },
      });
      if (!p || p.vehicle.status === 'CIKARILDI') throw new NotFoundException('Fotoğraf bulunamadı');
      const f = await this.storage.get(p.storageKey);
      return { body: f.body, mime: p.mime, sha256: p.sha256 };
    }
    const v = await this.db.garageVehicle.findUnique({ where: { id } });
    if (!v?.reportKey || v.status === 'CIKARILDI') throw new NotFoundException('Rapor bulunamadı');
    const f = await this.storage.get(v.reportKey);
    return { body: f.body, mime: v.reportMime ?? 'application/pdf', sha256: v.reportKey };
  }

  // ── e-Devlet doğrulaması (EİDS) ───────────────────────────────

  /**
   * EİDS araç sorgusu (Karar 60; Bakanlık Faz 2): kişi e-Devlet ile kimliğini doğruladıysa plakayla anında sorulur.
   * Kendisinin, eşinin ya da 1.–2. derece yakınının aracı olabilir (EİDS kuralı). Yetki varsa marka, ticari ad, model
   * yılı ve ilan süresi kaydedilir; plaka şifreli kalır (süre dolunca yeniden sorgu), araç çıkınca silinir. Yetki
   * yoksa plaka silinir. Aynı plaka kişinin garajında ikinci kez doğrulanamaz.
   */
  async dogrula(userId: string, id: string, b: { plaka: string }, ip?: string) {
    const v = await this.own(userId, id);
    if (v.verify === 'DOGRULANDI') throw new ConflictException('Araç zaten doğrulandı');
    const plaka = normalizePlate(b.plaka);
    if (!plaka) throw new BadRequestException('Plaka geçerli değil');
    const ozet = this.box.digest(`plaka:${plaka}`);
    const ayni = await this.db.garageVehicle.count({
      where: { userId, plateHash: ozet, status: { not: 'CIKARILDI' }, id: { not: id } },
    });
    if (ayni) throw new ConflictException('Bu plakalı araç garajınızda zaten var');
    const accountId = await this.kisisel(userId);
    const isim = (await vehicleNames(this.db, [v]))(v);
    const r = await this.eids.aracSorgula(accountId, plaka, null, {
      marka: isim.marka,
      model: isim.seri ?? isim.model,
      yil: v.year,
    });
    if (r.durum === 'kimlik') throw new ConflictException({ code: 'eids_kimlik', message: r.mesaj });
    const ok = r.durum === 'yetkili';
    const yil = ok ? yilOku(r.modelYili) : null;
    await this.db.$transaction(async (tx) => {
      await tx.garageVehicle.update({
        where: { id },
        data: ok
          ? {
              plateSealed: this.box.seal(plaka),
              plateHash: ozet,
              verify: 'DOGRULANDI',
              eidsProvider: this.eids.saglayici.ad,
              eidsNote: null,
              eidsMake: r.marka || null,
              eidsModel: r.ticariAd || null,
              eidsYear: r.modelYili || null,
              eidsUntil: r.ilanSuresi,
              ...(yil ? { year: yil } : {}),
              verifyRequestedAt: new Date(),
              verifiedAt: new Date(),
            }
          : {
              plateSealed: null,
              plateHash: null,
              verify: 'REDDEDILDI',
              eidsProvider: this.eids.saglayici.ad,
              eidsNote: yetkiYokMetni(false),
              verifyRequestedAt: new Date(),
              verifiedAt: null,
            },
      });
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: userId,
          action: ok ? 'garaj_dogrulandi' : 'garaj_dogrulanamadi',
          entityType: 'garage_vehicle',
          entityId: id,
          after: ok ? { marka: r.marka, model: r.ticariAd, yil: r.modelYili } : { kod: r.kod },
          ip,
        },
        tx,
      );
      if (ok && yil && yil !== v.year) await this.takasDizini(tx, id);
    });
    return this.detail(userId, id);
  }

  /**
   * Plakayla ön sorgu (sahip isteği, 31 Aralık 2026): araç eklemenin ilk adımında Bakanlığa sorulur; marka, ticari ad
   * ve model yılı formu doldurur (katalogda tek karşılığı olan sütunlar seçili gelir, model yılı kilitlenir). Araç
   * kaydedilince doğrulama `dogrula` ile yapılır. Plaka saklanmaz; işlem kaydına yalnızca sonuç yazılır.
   */
  async onSorgu(userId: string, b: { plaka: string; kategori: string }, ip?: string): Promise<EidsOnSorgu> {
    const plaka = normalizePlate(b.plaka);
    if (!plaka) throw new BadRequestException('Plaka geçerli değil');
    const ayni = await this.db.garageVehicle.count({
      where: { userId, plateHash: this.box.digest(`plaka:${plaka}`), status: { not: 'CIKARILDI' } },
    });
    if (ayni) throw new ConflictException('Bu plakalı araç garajınızda zaten var');
    const accountId = await this.kisisel(userId);
    const r = await this.eids.aracSorgula(accountId, plaka, null);
    if (r.durum === 'kimlik') throw new ConflictException({ code: 'eids_kimlik', message: r.mesaj });
    await this.audit.record({
      actorType: 'USER',
      actorId: userId,
      action: 'garaj_eids_on_sorgu',
      entityType: 'account',
      entityId: accountId,
      after: r.durum === 'yetkili' ? { sonuc: 'yetkili' } : { sonuc: 'yetkisiz', kod: r.kod },
      ip,
    });
    if (r.durum !== 'yetkili') return { durum: 'yetkisiz', mesaj: yetkiYokMetni(false) };
    const yil = yilOku(r.modelYili);
    const kok = (GARAGE_CATEGORIES as readonly string[]).includes(b.kategori) ? b.kategori : 'otomobil';
    const oneri = await eidsKatalogOnerisi(
      this.db,
      [kok, ...GARAGE_CATEGORIES.filter((c) => c !== kok)].map((c) => katalogAnahtari(c) ?? c),
      { marka: r.marka, ticariAd: r.ticariAd, yil },
    );
    return {
      durum: 'yetkili',
      bakanlik: {
        marka: r.marka,
        ticariAd: r.ticariAd,
        modelYili: r.modelYili,
        ilanSuresi: r.ilanSuresi?.toISOString() ?? null,
      },
      yil,
      kategori: oneri?.katalog ?? kok,
      ...(oneri
        ? { secim: oneri.secim, ...(oneri.adaylar ? { adaylar: oneri.adaylar } : {}) }
        : { elle: { marka: r.marka, model: r.ticariAd } }),
    };
  }

  /**
   * İşçi (günlük): EİDS ilan süresi dolan doğrulanmış araçlar yeniden sorulur (Bakanlık esası: yetkinin sona erdiği
   * tarihte sorgu, olumsuzsa ilan kalkar). Yetki sürüyorsa yeni süre yazılır; yoksa doğrulama düşer, araç iletilemez
   * ve takastan çıkar, sahibine bildirim gider. Bakanlığa ulaşılamazsa ertesi gün yeniden denenir.
   */
  async eidsSuresi(now = new Date()) {
    if (!this.eids.acik) return 0;
    const vs = await this.db.garageVehicle.findMany({
      where: { verify: 'DOGRULANDI', status: { not: 'CIKARILDI' }, eidsUntil: { lt: now } },
      take: 200,
    });
    let dustu = 0;
    for (const v of vs) {
      try {
        const plaka = v.plateSealed ? this.box.open(v.plateSealed) : null;
        const accountId = await this.kisisel(v.userId);
        const r = plaka
          ? await this.eids.aracSorgula(accountId, plaka, null, { yil: v.year })
          : ({ durum: 'yetkisiz', kod: null, mesaj: '' } as const);
        if (r.durum === 'yetkili') {
          await this.db.garageVehicle.update({ where: { id: v.id }, data: { eidsUntil: r.ilanSuresi } });
          continue;
        }
        const not =
          r.durum === 'kimlik'
            ? 'e-Devlet doğrulamanızın süresi doldu; Garajım’dan yeniden doğrulayabilirsiniz'
            : 'e-Devlet’teki ilan yetkisinin süresi doldu; yetki uzatılınca Garajım’dan yeniden doğrulayabilirsiniz';
        await this.db.$transaction(async (tx) => {
          await tx.garageVehicle.update({
            where: { id: v.id },
            data: {
              verify: 'REDDEDILDI',
              verifiedAt: null,
              eidsNote: not,
              plateSealed: null,
              plateHash: null,
            },
          });
          await this.takasiKaldir(tx, v.id, false);
          await this.audit.record(
            {
              actorType: 'SYSTEM',
              action: 'garaj_eids_suresi_doldu',
              entityType: 'garage_vehicle',
              entityId: v.id,
            },
            tx,
          );
          await this.outbox.add(tx, 'garaj.reddedildi', { userId: v.userId, vehicleId: v.id, not });
        });
        dustu++;
      } catch (e) {
        this.log.warn(`garaj EİDS süresi ${v.id}: ${(e as Error).message}`);
      }
    }
    return dustu;
  }

  // ── Garajdan çıkarma ve etkin araç ────────────────────────────

  /**
   * Satıldı ya da garajdan çıkarıldı (Karar 60): iletilmiş kartlarda "Bu araç artık satışta değil" görünür, takasa
   * konduğu talep takassız sürer. Plaka özeti ve kimlik bilgisi silinir; fotoğraf ve rapor artık açılmaz.
   */
  async cikar(userId: string, id: string, neden: GarageRemoveReason | 'hesap_kapandi', ip?: string) {
    const v = await this.own(userId, id);
    await this.db.$transaction(async (tx) => {
      await tx.garageVehicle.update({
        where: { id },
        data: {
          status: 'CIKARILDI',
          removeReason: neden,
          removedAt: new Date(),
          plateSealed: null,
          plateHash: null,
        },
      });
      await this.takasiKaldir(tx, id, false);
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: userId,
          action: 'garaj_cikarildi',
          entityType: 'garage_vehicle',
          entityId: id,
          after: { neden, onceki: v.status },
          ip,
        },
        tx,
      );
    });
    await this.dosyalariSil({ id });
    return { ok: true };
  }

  /** Garajdan çıkan aracın (ya da kapanan hesabın) fotoğrafları ve ekspertiz raporu depodan silinir */
  async dosyalariSil(where: { id?: string; userId?: string }) {
    const vs = await this.db.garageVehicle.findMany({
      where: { ...where, status: 'CIKARILDI' },
      select: { id: true, reportKey: true, photos: { select: { id: true, storageKey: true } } },
    });
    for (const v of vs) {
      for (const p of v.photos) await this.storage.delete(p.storageKey).catch(() => undefined);
      if (v.reportKey) await this.storage.delete(v.reportKey).catch(() => undefined);
      await this.db.garagePhoto.deleteMany({ where: { vehicleId: v.id } });
      if (v.reportKey)
        await this.db.garageVehicle.update({
          where: { id: v.id },
          data: { reportKey: null, reportMime: null, reportName: null, reportDate: null },
        });
    }
  }

  /**
   * Beklemedeki aracı etkin yapar (Karar 60: hangi aracın etkin kalacağını kişi seçer). Yer yoksa `yerine` verilen ya da
   * tek etkin araç beklemeye alınır.
   */
  async etkinYap(userId: string, id: string, yerine?: string) {
    const v = await this.own(userId, id);
    if (v.status === 'AKTIF') return this.overview(userId);
    if (v.staffRemovedAt)
      throw new ConflictException(
        'Bu araç Rengarenksite ekibi tarafından beklemeye alındı; ayrıntı için Yardım › Destek’ten bize yazabilirsiniz',
      );
    await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`garaj:${userId}`}))`;
      const { toplam } = await this.kapasite(userId, tx);
      const etkin = await tx.garageVehicle.findMany({
        where: { userId, status: 'AKTIF' },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
      });
      if (etkin.length >= toplam) {
        const cik = yerine ? etkin.find((e) => e.id === yerine) : etkin.length === 1 ? etkin[0] : undefined;
        if (!cik) throw new ConflictException('Garaj yeriniz dolu: lütfen beklemeye alınacak aracı seçin');
        await tx.garageVehicle.update({ where: { id: cik.id }, data: { status: 'BEKLEMEDE' } });
        await this.takasiKaldir(tx, cik.id, true);
      }
      await tx.garageVehicle.update({ where: { id }, data: { status: 'AKTIF' } });
    });
    return this.overview(userId);
  }

  // ── Konsoldan kaldırma (sahip kararı, 7 Aralık 2026) ──────────

  /**
   * Araç beklemeye düşer ve işaretlenir: alıcılara iletilmez, takas kartında görünmez, sahibi etkin yapamaz. Takasa
   * konduğu talepler bozulmaz (araç geri gelince takas kartı da gelir); yayındaki talepler dizinde yenilenir.
   */
  async yonetimKaldir(tx: Tx, id: string, not: string): Promise<boolean> {
    const v = await tx.garageVehicle.findUnique({
      where: { id },
      select: { status: true, staffRemovedAt: true },
    });
    if (!v || v.status === 'CIKARILDI' || v.staffRemovedAt) return false;
    await tx.garageVehicle.update({
      where: { id },
      data: { status: 'BEKLEMEDE', staffRemovedAt: new Date(), staffRemovedNote: not },
    });
    await this.takasTalepleriniYenile(tx, id);
    return true;
  }

  /** İşaret kalkar; garajda yer varsa araç yeniden etkin olur, yoksa beklemede kalır ve sahibi seçer */
  async yonetimGeriAl(tx: Tx, id: string): Promise<boolean> {
    const v = await tx.garageVehicle.findUnique({
      where: { id },
      select: { userId: true, status: true, staffRemovedAt: true },
    });
    if (!v?.staffRemovedAt || v.status === 'CIKARILDI') return false;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`garaj:${v.userId}`}))`;
    const { toplam } = await this.kapasite(v.userId, tx);
    const etkin = await tx.garageVehicle.count({ where: { userId: v.userId, status: 'AKTIF' } });
    await tx.garageVehicle.update({
      where: { id },
      data: {
        staffRemovedAt: null,
        staffRemovedNote: null,
        ...(etkin < toplam ? { status: 'AKTIF' as const } : {}),
      },
    });
    await this.takasTalepleriniYenile(tx, id);
    return true;
  }

  private async takasTalepleriniYenile(tx: Tx, vehicleId: string) {
    const ds = await tx.demand.findMany({
      where: { tradeVehicleId: vehicleId, status: 'PUBLISHED' },
      select: { id: true },
    });
    for (const d of ds) await this.outbox.add(tx, 'talep.guncellendi', { demandId: d.id });
  }

  // ── Takas (Karar 62) ──────────────────────────────────────────

  /** Takasa konabilecek araçlar: etkin ve e-Devlet ile doğrulanmış */
  async takasAdaylari(userId: string) {
    const rows = await this.satirlar({ userId, status: 'AKTIF' });
    const g = await this.goster(rows);
    return g.map((a, i) => ({
      id: a.id,
      ad: a.ad,
      kisaAd: a.kisaAd,
      ozet: a.ozet,
      dogrulandi: rows[i]?.verify === 'DOGRULANDI',
      beklenenFiyat: a.veri.beklenenFiyat,
      foto: a.fotolar[0]?.url ?? null,
    }));
  }

  /** Talebe takas aracı ve nakit koyar ya da kaldırır (yalnızca talep sahibi) */
  async takasKoy(
    userId: string,
    demandId: string,
    b: { aracId: string | null; nakit?: number | null; fiyat?: number | null },
  ) {
    const d = await this.db.demand.findUnique({ where: { id: demandId } });
    if (!d || d.userId !== userId) throw new NotFoundException('Talep bulunamadı');
    if (!['DRAFT', 'PUBLISHED', 'PASSIVE'].includes(d.status))
      throw new ConflictException('Bu talep değiştirilemez');
    let fiyat: number | null = null;
    if (b.aracId) {
      const v = await this.db.garageVehicle.findFirst({ where: { id: b.aracId, userId } });
      if (v?.status !== 'AKTIF') throw new NotFoundException('Araç garajınızda etkin değil');
      if (v.verify !== 'DOGRULANDI')
        throw new UnprocessableEntityException('Takasa yalnızca e-Devlet ile doğrulanmış araç konabilir');
      fiyat = v.expectedPriceTl !== null ? Number(v.expectedPriceTl) : (b.fiyat ?? null);
      // Bütçe ayrıca sorulmaz (sahip kuralı, 7 Aralık 2026): iç bütçe aracın beklenen fiyatı + nakit
      if (!fiyat)
        throw new BadRequestException({
          message: 'Lütfen takas aracınız için beklediğiniz fiyatı yazın',
          issues: [{ path: 'takas.fiyat', message: 'Lütfen takas aracınız için beklediğiniz fiyatı yazın' }],
        });
    }
    await this.db.$transaction(async (tx) => {
      if (b.aracId && fiyat && b.fiyat && fiyat === b.fiyat)
        await tx.garageVehicle.update({ where: { id: b.aracId }, data: { expectedPriceTl: BigInt(fiyat) } });
      // 0: "Üstüne nakit vermeyeceğim" (sahip isteği, 14 Aralık 2026); boş: yanıtlanmadı
      const nakit = b.aracId && typeof b.nakit === 'number' ? b.nakit : null;
      await tx.demand.update({
        where: { id: demandId },
        data: {
          tradeVehicleId: b.aracId,
          tradeCashTl: nakit === null ? null : BigInt(nakit),
          // Garajdan araç konunca "Takas" alanı da evet olur (eşleşme ve süzgeç), bütçe araç + nakittir
          ...(b.aracId && fiyat ? takasVerisi(d.data, fiyat + (nakit ?? 0)) : {}),
        },
      });
      if (d.status === 'PUBLISHED') await this.outbox.add(tx, 'talep.guncellendi', { demandId });
    });
    return this.takasKarti(demandId, true);
  }

  /** Talep sayfasındaki takas kartı (trade-card.ts) */
  takasKarti(demandId: string, sahibi = false) {
    return takasKarti(this.db, this.box, demandId, sahibi);
  }

  /** Araç takastan düşer: bağlı talepler takassız sürer, arama dizini yenilenir; istenirse talep sahibine bildirilir */
  private async takasiKaldir(tx: Tx, vehicleId: string, bildir: boolean) {
    const ds = await tx.demand.findMany({
      where: { tradeVehicleId: vehicleId },
      select: { id: true, status: true, userId: true },
    });
    for (const d of ds) {
      await tx.demand.update({ where: { id: d.id }, data: { tradeVehicleId: null, tradeCashTl: null } });
      if (d.status === 'PUBLISHED') await this.outbox.add(tx, 'talep.guncellendi', { demandId: d.id });
    }
    return bildir ? ds.length : 0;
  }

  /** Araç bilgisi değişti: takasa konduğu yayındaki talepler dizinde yenilenir */
  private async takasDizini(tx: Tx, vehicleId: string) {
    const v = await tx.garageVehicle.findUnique({
      where: { id: vehicleId },
      select: { expectedPriceTl: true },
    });
    const ds = await tx.demand.findMany({
      where: { tradeVehicleId: vehicleId, status: { in: ['DRAFT', 'PUBLISHED', 'PASSIVE'] } },
      select: { id: true, status: true, data: true, tradeCashTl: true },
    });
    for (const d of ds) {
      // Beklenen fiyat değişince takaslı talebin iç bütçesi de değişir (araç + nakit)
      if (v?.expectedPriceTl)
        await tx.demand.update({
          where: { id: d.id },
          data: takasVerisi(d.data, Number(v.expectedPriceTl) + Number(d.tradeCashTl ?? 0)),
        });
      if (d.status === 'PUBLISHED') await this.outbox.add(tx, 'talep.guncellendi', { demandId: d.id });
    }
  }

  // ── Talip olanlar (Karar 63) ──────────────────────────────────

  private async def(categoryId: string, version: number) {
    const k = `${categoryId}:${version}`;
    const c = this.defs.get(k);
    if (c) return c;
    const v = await this.db.categorySchemaVersion.findUnique({
      where: { categoryId_version: { categoryId, version } },
      select: { definition: true },
    });
    if (!v) return null;
    const def = v.definition as unknown as CategoryDefinition;
    this.defs.set(k, def);
    return def;
  }

  private aracOf(v: GarageVehicle): MatchVehicle {
    return {
      make: v.makeKey,
      series: v.seriesKey,
      model: v.modelKey,
      generation: v.generationKey,
      trim: v.trimKey,
      year: v.year,
      km: v.km,
      fuel: v.fuel,
      gearbox: v.gearbox,
      color: v.color,
      price: v.expectedPriceTl === null ? 0 : Number(v.expectedPriceTl),
      tradeIn: false,
      damage: v.damage as MatchVehicle['damage'],
      il: v.il,
      ilce: v.ilce,
    };
  }

  /**
   * Bir talebin garaj aracına uyumu (eşik altıysa null). Bütçe pazarlık payı kadar genişletilir (sahip isteği,
   * 7 Aralık 2026: ±200.000 TL); `fark` fiyatın asıl bütçeye uzaklığıdır (0 = bütçe içinde, "tam uyuyor").
   */
  async uyum(v: GarageVehicle, d: DemandRow): Promise<{ skor: number; fark: number } | null> {
    if (d.categoryId !== v.categoryId || !d.schemaVersion || d.userId === v.userId) return null;
    const def = await this.def(d.categoryId, d.schemaVersion);
    if (!def) return null;
    const talep = d.data as unknown as MatchDemand;
    const fiyat = v.expectedPriceTl === null ? null : Number(v.expectedPriceTl);
    const r = evaluateMatch(def, talep, this.aracOf(v), {
      kimden: 'sahibinden',
      fiyatYok: fiyat === null,
      fiyatPayi: GARAGE_PRICE_TOLERANCE,
    });
    if (!r.ok || r.score < MATCH_MIN_SCORE) return null;
    const fark = butceFarki(talep.alternatifler?.[r.alternative]?.butce, fiyat);
    if (Math.abs(fark) > GARAGE_PRICE_TOLERANCE) return null;
    return { skor: r.score, fark };
  }

  async skor(v: GarageVehicle, d: DemandRow): Promise<number | null> {
    return (await this.uyum(v, d))?.skor ?? null;
  }

  /** Araca uyan yayındaki talepler, en yüksek skor önce */
  async talipler(v: GarageVehicle): Promise<Talip[]> {
    const ds = await this.db.demand.findMany({
      where: { status: 'PUBLISHED', categoryId: v.categoryId, userId: { not: v.userId } },
      select: DEMAND_SELECT,
      orderBy: { publishedAt: 'desc' },
      take: 500,
    });
    const out: Talip[] = [];
    for (const d of ds) {
      const u = await this.uyum(v, d);
      if (u) out.push({ demand: d, ...u });
    }
    // Önce bütçesine tam uyanlar, sonra pazarlık payındakiler; her grupta skor
    return out.sort((a, b) => Number(a.fark !== 0) - Number(b.fark !== 0) || b.skor - a.skor);
  }

  /** Garaj kartındaki "Aracına talip olanlar" listesi */
  async taliplerListesi(userId: string, id: string) {
    const v = await this.own(userId, id);
    if (v.status !== 'AKTIF') return { liste: [], ...this.talipOzeti([]) };
    const ts = await this.talipler(v);
    const iletilen = new Set(
      (
        await this.db.garageForward.findMany({
          where: { vehicleId: id, demandId: { in: ts.map((t) => t.demand.id) } },
          select: { demandId: true },
        })
      ).map((f) => f.demandId),
    );
    return {
      ...this.talipOzeti(ts),
      liste: ts.slice(0, 50).map((t) => ({
        no: Number(t.demand.no),
        baslik: hideDemandText(t.demand.headline) || t.demand.title || 'Talep',
        il: t.demand.il,
        ilce: t.demand.ilce,
        yayin: t.demand.publishedAt?.toISOString() ?? null,
        butce: compactBudget(
          t.demand.budgetMin === null ? null : Number(t.demand.budgetMin),
          t.demand.budgetMax === null ? null : Number(t.demand.budgetMax),
        ),
        takas: (t.demand.data as { alanlar?: { takas?: unknown } }).alanlar?.takas === true,
        skor: t.skor,
        uyum: t.fark === 0 ? ('tam' as const) : ('yakin' as const),
        fark: t.fark,
        iletildi: iletilen.has(t.demand.id),
      })),
    };
  }

  /**
   * Talep sayfası (GarajIlet.dc.html): kişinin garajındaki araçlardan bu talebe uyanlar. Doğrulanmamış araç da
   * listelenir (iletmek için doğrulama ister).
   */
  async talepIcin(userId: string, no: number) {
    const d = await this.db.demand.findUnique({ where: { no: BigInt(no) }, select: DEMAND_SELECT });
    if (!d) throw new NotFoundException('Talep bulunamadı');
    const rows = await this.satirlar({ userId, status: 'AKTIF' });
    const garajVar =
      (await this.db.garageVehicle.count({ where: { userId, status: { not: 'CIKARILDI' } } })) > 0;
    if (d.userId === userId) return { kendi: true, garajVar, uyan: [] };
    const g = await this.goster(rows);
    const iletilen = new Set(
      (
        await this.db.garageForward.findMany({
          where: { demandId: d.id, vehicleId: { in: rows.map((r) => r.id) } },
          select: { vehicleId: true },
        })
      ).map((f) => f.vehicleId),
    );
    const uyan: {
      id: string;
      ad: string;
      ozet: string;
      foto: string | null;
      skor: number;
      uyum: 'tam' | 'yakin';
      fark: number;
      dogrulandi: boolean;
      beklenenFiyat: number | null;
      iletildi: boolean;
    }[] = [];
    for (const [i, r] of rows.entries()) {
      const u = await this.uyum(r, d);
      const a = g[i];
      if (!u || !a) continue;
      uyan.push({
        id: r.id,
        ad: a.ad,
        ozet: a.ozet,
        foto: a.fotolar[0]?.url ?? null,
        skor: u.skor,
        uyum: u.fark === 0 ? 'tam' : 'yakin',
        fark: u.fark,
        dogrulandi: r.verify === 'DOGRULANDI',
        beklenenFiyat: a.veri.beklenenFiyat,
        iletildi: iletilen.has(r.id),
      });
    }
    return {
      kendi: false,
      garajVar,
      uyan: uyan.sort((a, b) => Number(a.fark !== 0) - Number(b.fark !== 0) || b.skor - a.skor),
    };
  }

  /** İletmeden önce: aracın bu talebe uyduğu doğrulanır (Karar 61: uyan taleplere) */
  async iletKontrol(userId: string, id: string, no: number) {
    const v = await this.own(userId, id);
    const d = await this.db.demand.findUnique({ where: { no: BigInt(no) }, select: DEMAND_SELECT });
    if (!d) throw new NotFoundException('Talep bulunamadı');
    if ((await this.skor(v, d)) === null) throw new UnprocessableEntityException('Bu araç bu talebe uymuyor');
    if (
      await this.db.garageForward.findUnique({
        where: { vehicleId_demandId: { vehicleId: id, demandId: d.id } },
      })
    )
      throw new ConflictException('Bu aracı bu talebe zaten ilettiniz');
  }

  /**
   * Yeni yayına giren talep (Karar 63): "Alıcı çıkarsa haber ver" açık, etkin garaj araçlarından uyanlara bildirim.
   * Talep başına bir kez, kişi başına haftada en çok 3.
   */
  async talepYayinlandi(demandId: string) {
    const d = await this.db.demand.findUnique({
      where: { id: demandId },
      select: { ...DEMAND_SELECT, status: true },
    });
    if (d?.status !== 'PUBLISHED') return 0;
    const vs = await this.db.garageVehicle.findMany({
      where: { categoryId: d.categoryId, status: 'AKTIF', notifyBuyers: true, userId: { not: d.userId } },
    });
    let n = 0;
    const hafta = new Date(Date.now() - 7 * 86_400_000);
    for (const v of vs) {
      const s = await this.skor(v, d);
      if (s === null) continue;
      const gonderildi = await this.db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`garaj-haber:${v.userId}`}))`;
        const say = await tx.garageNotice.count({ where: { userId: v.userId, createdAt: { gt: hafta } } });
        if (say >= GARAGE_BUYER_WEEKLY) return false;
        const r = await tx.garageNotice.createMany({
          data: [{ id: uuidv7(), vehicleId: v.id, demandId: d.id, userId: v.userId, score: s }],
          skipDuplicates: true,
        });
        if (!r.count) return false;
        await this.outbox.add(tx, 'garaj.alici_var', {
          userId: v.userId,
          vehicleId: v.id,
          demandId: d.id,
          skor: s,
        });
        return true;
      });
      if (gonderildi) n++;
    }
    return n;
  }

  // ── Günlük işler (işçi) ───────────────────────────────────────

  /**
   * Her sabah: süresi dolan ek garaj yerleri (fazla araç beklemeye), ek yerin bitiş hatırlatması, muayene ve sigorta
   * hatırlatmaları (30 ve 7 gün kala, eşik başına bir kez).
   */
  async gunluk(now = new Date()) {
    const kullanicilar = await this.db.garageVehicle.findMany({
      where: { status: { not: 'CIKARILDI' } },
      select: { userId: true },
      distinct: ['userId'],
    });
    let beklemede = 0;
    let hatirlatma = 0;
    const eidsDustu = await this.eidsSuresi(now);
    for (const { userId } of kullanicilar) {
      try {
        beklemede += await this.fazlaBeklemeye(userId, now);
        hatirlatma += await this.yerHatirlat(userId, now);
      } catch (e) {
        this.log.warn(`garaj günlük ${userId}: ${(e as Error).message}`);
      }
    }
    const vs = await this.db.garageVehicle.findMany({
      where: {
        status: 'AKTIF',
        OR: [
          { inspectionUntil: { not: null } },
          { trafficUntil: { not: null } },
          { cascoUntil: { not: null } },
        ],
      },
    });
    for (const v of vs) {
      const tarihler: [GarageReminderKind, Date | null][] = [
        ['muayene', v.inspectionUntil],
        ['trafik', v.trafficUntil],
        ['kasko', v.cascoUntil],
      ];
      for (const [tur, t] of tarihler) {
        if (!t) continue;
        const kalan = gunFarki(t, now);
        const esik = hatirlatmaEsigi(kalan);
        if (esik === null) continue;
        if (
          await this.hatirlatmaYaz(v.userId, v.id, tur, t, esik, {
            vehicleId: v.id,
            tur,
            tarih: isoGun(t),
            gun: kalan,
          })
        )
          hatirlatma++;
      }
    }
    return { beklemede, hatirlatma, eidsDustu };
  }

  private async hatirlatmaYaz(
    userId: string,
    ref: string,
    kind: GarageReminderKind,
    dueDate: Date,
    daysBefore: number,
    olay: Record<string, unknown>,
  ) {
    return this.db.$transaction(async (tx) => {
      const r = await tx.garageReminder.createMany({
        data: [{ id: uuidv7(), userId, ref, kind, dueDate, daysBefore }],
        skipDuplicates: true,
      });
      if (!r.count) return false;
      await this.outbox.add(tx, kind === 'yer' ? 'garaj.yer_bitiyor' : 'garaj.hatirlatma', {
        userId,
        ...olay,
      });
      return true;
    });
  }

  /** Ek garaj yeri bitti: en eski araçlar etkin kalır, fazlası beklemeye düşer; takasa konduysa talep takassız sürer */
  async fazlaBeklemeye(userId: string, now = new Date()) {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`garaj:${userId}`}))`;
      const { toplam } = await this.kapasite(userId, tx, now);
      const etkin = await tx.garageVehicle.findMany({
        where: { userId, status: 'AKTIF' },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      const fazla = etkin.slice(toplam);
      for (const v of fazla) {
        await tx.garageVehicle.update({ where: { id: v.id }, data: { status: 'BEKLEMEDE' } });
        const takas = await this.takasiKaldir(tx, v.id, true);
        await this.outbox.add(tx, 'garaj.beklemede', { userId, vehicleId: v.id, takas: takas > 0 });
      }
      return fazla.length;
    });
  }

  private async yerHatirlat(userId: string, now: Date) {
    const k = await this.kapasite(userId, this.db, now);
    let n = 0;
    for (const e of k.ekler) {
      const kalan = gunFarki(e.bitis, now);
      const esik = hatirlatmaEsigi(kalan);
      if (esik === null) continue;
      if (await this.hatirlatmaYaz(userId, `yer:${e.id}`, 'yer', e.bitis, esik, { gun: kalan })) n++;
    }
    return n;
  }

  // ── Bildirim metni için ───────────────────────────────────────

  /** Bildirim katmanı: aracın adı ve (varsa) talebin başlığı ve bütçesi */
  async bildirimVerisi(vehicleId: string, demandId?: string) {
    const v = await this.db.garageVehicle.findUnique({ where: { id: vehicleId } });
    if (!v) return null;
    const n = await vehicleNames(this.db, [v]);
    const isim = n(v);
    const arac = [isim.marka, isim.seri ?? isim.model, v.year].filter(Boolean).join(' ');
    if (!demandId) return { arac };
    const d = await this.db.demand.findUnique({
      where: { id: demandId },
      select: { headline: true, title: true, budgetMin: true, budgetMax: true },
    });
    return {
      arac,
      talep: d ? hideDemandText(d.headline) || d.title || 'Talep' : 'Talep',
      butce: d
        ? compactBudget(
            d.budgetMin === null ? null : Number(d.budgetMin),
            d.budgetMax === null ? null : Number(d.budgetMax),
          ) || 'belirtilmemiş'
        : 'belirtilmemiş',
    };
  }
}

/**
 * Garajdan takaslı talebin verisi (Karar 62; sahip kuralı, 7 Aralık 2026): "Takas" alanı evet, bütün alternatiflerin
 * bütçesi aracın beklenen fiyatı + nakit. Bütçe eşleşme ve sıralama içindir; herkese "Takas aracı + nakit" görünür.
 */
function takasVerisi(veri: unknown, toplam: number) {
  const data = (veri ?? {}) as {
    alanlar?: Record<string, unknown>;
    alternatifler?: Record<string, unknown>[];
  };
  const alternatifler = (data.alternatifler?.length ? data.alternatifler : [{}]).map((a) => ({
    ...a,
    butce: { max: toplam },
  }));
  return {
    data: {
      ...data,
      alanlar: { ...(data.alanlar ?? {}), takas: true },
      alternatifler,
    } as Prisma.InputJsonValue,
    budgetMin: BigInt(toplam),
    budgetMax: BigInt(toplam),
  };
}
