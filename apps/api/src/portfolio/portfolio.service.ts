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
import { type PortfolioVehicle, type Prisma, uuidv7 } from '@rengarenk/db';
import {
  COLORS,
  type Damage,
  damageSummary,
  type EidsOnSorgu,
  eidsRequired,
  FUELS,
  formatPlate,
  type GalleryPlanKey,
  GEARBOXES,
  galleryAccess,
  gecerliKasa,
  gecerliPaket,
  normalizePlate,
  PAINT_PARTS,
  PAINT_STATES,
  PHOTO_MAX,
  PHOTO_MAX_BYTES,
  PHOTO_MIN,
  PORTFOLIO_STATUS_NAMES,
  type PortfolioVehicleData,
  PRIORITY_HOURS,
  portfolioRules,
  REPORT_REASONS,
} from '@rengarenk/shared';
import { AuditService } from '../audit/audit.service.js';
import { eidsKatalogOnerisi } from '../catalog/eids-oneri.js';
import { sniff } from '../common/files.js';
import { type Db, PRISMA, type Tx } from '../database/prisma.js';
import { EidsService, yetkiYokMetni } from '../eids/eids.service.js';
import { type AracSonucu, yilOku } from '../eids/eids-provider.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { PricingService } from '../pricing/pricing.service.js';
import { STORAGE, type Storage } from '../storage/storage.service.js';
import { PHOTO_HASH_DISTANCE, photoHash } from './photo-hash.js';
import { vehicleNames } from './vehicle-names.js';

const AKTIF = ['DRAFT', 'PENDING_EIDS', 'PUBLISHED', 'PASSIVE'] as const;
const ad = <T extends { key: string; ad: string }>(list: readonly T[], k: string | null) =>
  k ? (list.find((x) => x.key === k)?.ad ?? k) : null;
const binlik = (n: number | bigint) => new Intl.NumberFormat('tr-TR').format(n);

/** Galeri bağlamı: rol ve paket; yazma işlemlerinde askı ve bitmiş deneme engeldir (Karar 12.5) */
export interface Ctx {
  userId: string;
  accountId: string;
  role: 'OWNER' | 'MANAGER' | 'SALES';
  plan: GalleryPlanKey;
  limit: number | null;
  toplu: boolean;
  api: boolean;
  taxNo: string;
  slug: string;
  ad: string;
}

/**
 * Galeri portföyü (Karar 07, 17, 20). Araç taslak olarak eklenir; fotoğraf ve kurallar tamamlanınca "Kaydet ve
 * yayınla" ile EİDS'e sorulur (galerinin yetkilisi önce e-Devlet ile doğrulanır): araç sahibi galeriye e-Devlet'te
 * yetki verdiyse araç anında yayına girer, EİDS'in marka, ticari ad ve model yılı ilanda değiştirilemez. Satılan araç
 * hemen kalkar.
 */
/** Galeriye gösterilen not: konsoldan kaldırıldıysa gerekçe, değilse durum notu (EİDS vb.) */
const yonetimNotu = (v: {
  staffRemovedAt: Date | null;
  staffRemovedNote: string | null;
  statusNote: string | null;
}) =>
  v.staffRemovedAt
    ? `Rengarenksite ekibi yayından kaldırdı: ${v.staffRemovedNote ?? ''} Ayrıntı için Yardım › Destek’ten bize yazabilirsiniz.`
    : v.statusNote;

@Injectable()
export class PortfolioService {
  private readonly log = new Logger(PortfolioService.name);

  constructor(
    @Inject(PRISMA) private readonly db: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly eids: EidsService,
    private readonly pricing: PricingService,
  ) {}

  // ── Bağlam ve yetki ───────────────────────────────────────────

  async ctx(userId: string, accountId: string, yaz: boolean): Promise<Ctx> {
    const m = await this.db.accountMember.findUnique({
      where: { accountId_userId: { accountId, userId } },
      include: { account: { include: { gallery: true } } },
    });
    const g = m?.account.gallery;
    if (!m || !g) throw new NotFoundException('Galeri bulunamadı');
    const { plan, ozellik, saltOkunur } = galleryAccess(g, new Date(), await this.pricing.plans());
    if (yaz) {
      if (m.account.status !== 'ACTIVE') throw new ForbiddenException('Galeri hesabı askıda');
      if (saltOkunur) {
        throw new ForbiddenException(
          `${plan === 'deneme' ? 'Deneme süreniz bitti' : 'Paketiniz sona erdi'}; paket seçene kadar portföyünüzü yalnızca görüntüleyebilirsiniz`,
        );
      }
    }
    return {
      userId,
      accountId,
      role: m.role,
      plan,
      limit: ozellik.portfoy,
      toplu: ozellik.toplu,
      api: ozellik.api,
      taxNo: g.taxNo,
      slug: g.slug,
      ad: g.displayName,
    };
  }

  /** Satış temsilcisi yalnızca kendine atanan aracı düzenler (Karar 20) */
  private async own(c: Ctx, id: string) {
    const v = await this.db.portfolioVehicle.findFirst({ where: { id, accountId: c.accountId } });
    if (!v) throw new NotFoundException('Araç bulunamadı');
    if (c.role === 'SALES' && v.assignedTo !== c.userId) {
      throw new ForbiddenException('Bu aracı yalnızca atanan satış temsilcisi ya da yönetici düzenleyebilir');
    }
    return v;
  }

  private async capacity(c: Ctx, tx: Tx | Db = this.db) {
    if (c.limit === null) return Number.POSITIVE_INFINITY;
    const n = await tx.portfolioVehicle.count({
      where: { accountId: c.accountId, status: { in: [...AKTIF] } },
    });
    return c.limit - n;
  }

  // ── Katalog ve kategori ───────────────────────────────────────

  private async category(slug: string) {
    const cat = await this.db.category.findUnique({
      where: { slug },
      include: { parent: { select: { slug: true } } },
    });
    if (!cat?.enabled) throw new BadRequestException('Kategori geçerli değil');
    return { id: cat.id, slug: cat.slug, root: cat.parent?.slug ?? cat.slug };
  }

  /** Katalog anahtarlarının varlığı ve birbirine bağlılığı */
  private async checkCatalog(d: PortfolioVehicleData) {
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
    if (
      d.paket &&
      !(await this.db.catalogTrim.findUnique({ where: { key: d.paket }, select: { id: true } }))
    ) {
      throw new BadRequestException('Paket katalogda yok');
    }
  }

  private columns(
    d: PortfolioVehicleData,
  ): Omit<Prisma.PortfolioVehicleUncheckedCreateInput, 'id' | 'accountId' | 'categoryId' | 'createdBy'> {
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
      priceTl: BigInt(d.fiyat),
      plate: d.plaka ? normalizePlate(d.plaka) : null,
      chassisTail: d.sasiSon6 ?? null,
      firstRegistration: d.ilkTescil ? new Date(`${d.ilkTescil}T00:00:00Z`) : null,
      lien: d.rehin,
      warranty: d.garanti || null,
      tradeIn: d.takas,
      damage: d.hasar as unknown as Prisma.InputJsonValue,
      description: d.aciklama || null,
      priceDeclared: d.fiyatBeyani,
      manufacturerPrice: d.ureticiFiyati ? BigInt(d.ureticiFiyati) : null,
      externalId: d.disNo || null,
      photoCatalogOk: d.fotoKatalogIzni,
    };
  }

  // ── Ekle, düzenle ─────────────────────────────────────────────

  async create(c: Ctx, d: PortfolioVehicleData, ip?: string) {
    const cat = await this.category(d.kategori);
    await this.checkCatalog(d);
    if ((await this.capacity(c)) <= 0) {
      throw new ConflictException(`Paketinizde en çok ${c.limit} araçlık portföy olabilir`);
    }
    const id = uuidv7();
    await this.db.$transaction(async (tx) => {
      await tx.portfolioVehicle.create({
        data: {
          id,
          accountId: c.accountId,
          categoryId: cat.id,
          createdBy: c.userId,
          assignedTo: c.role === 'SALES' ? c.userId : null,
          ...this.columns(d),
        },
      });
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: c.userId,
          action: 'portfoy_eklendi',
          entityType: 'portfolio_vehicle',
          entityId: id,
          ip,
        },
        tx,
      );
    });
    return this.detail(c, id);
  }

  /**
   * Düzenleme. Yayındaki araçta plaka değişirse araç yeniden EİDS doğrulamasına gider; fiyat ve kurallar her
   * değişiklikte yeniden denetlenir.
   */
  async update(c: Ctx, id: string, d: PortfolioVehicleData, ip?: string) {
    const v = await this.own(c, id);
    if (v.status === 'SOLD') throw new ConflictException('Satılan araç düzenlenemez');
    const cat = await this.category(d.kategori);
    await this.checkCatalog(d);
    const cols = this.columns(d);
    const plakaDegisti = (cols.plate ?? null) !== v.plate;
    const yeniden = plakaDegisti && ['PUBLISHED', 'PASSIVE', 'PENDING_EIDS'].includes(v.status);
    // EİDS'ten gelen model yılı değiştirilemez (yönetmelik m.21/1-a); plaka değişirse yeni araç yeniden sorulur
    const eidsYil = !plakaDegisti ? yilOku(v.eidsYear) : null;
    if (eidsYil && d.yil !== eidsYil)
      throw new UnprocessableEntityException(`Model yılı EİDS kaydından gelir (${eidsYil}); değiştirilemez`);
    let sorgu: Extract<AracSonucu, { durum: 'yetkili' }> | null = null;
    if (yeniden && cols.plate && eidsRequired(cat.root)) {
      const r = await this.sorgula(c, v.no, cols.plate as string, d);
      if (r.durum !== 'yetkili')
        throw new UnprocessableEntityException(`Yeni plaka kaydedilmedi. ${yetkiYokMetni(true)}`);
      sorgu = r;
    }
    if (v.status !== 'DRAFT' && v.status !== 'REJECTED') {
      const engel = portfolioRules(d, { rootSlug: cat.root, ekspertizTarihi: v.reportDate }).find(
        (r) => r.engel,
      );
      if (engel) throw new UnprocessableEntityException(engel.metin);
    }
    await this.db.$transaction(async (tx) => {
      await tx.portfolioVehicle.update({
        where: { id },
        data: {
          ...cols,
          categoryId: cat.id,
          ...(sorgu ? this.eidsKolonlari(sorgu) : {}),
        },
      });
      if (sorgu) await this.eidsKaydi(tx, id, cols.plate as string, sorgu);
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: c.userId,
          action: 'portfoy_guncellendi',
          entityType: 'portfolio_vehicle',
          entityId: id,
          before: { fiyat: Number(v.priceTl), km: v.km, durum: v.status },
          after: { fiyat: d.fiyat, km: d.km },
          ip,
        },
        tx,
      );
      if (v.status === 'PUBLISHED' && !yeniden)
        await this.outbox.add(tx, 'portfoy.guncellendi', { vehicleId: id });
    });
    return this.detail(c, id);
  }

  /** Aracı satış temsilcisine atar (sahip ve yönetici) */
  async assign(c: Ctx, id: string, userId: string | null) {
    if (c.role === 'SALES') throw new ForbiddenException('Atamayı sahip ya da yönetici yapar');
    await this.own(c, id);
    if (userId) {
      const m = await this.db.accountMember.findUnique({
        where: { accountId_userId: { accountId: c.accountId, userId } },
      });
      if (!m) throw new BadRequestException('Bu kişi ekipte değil');
    }
    await this.db.portfolioVehicle.update({ where: { id }, data: { assignedTo: userId } });
    return this.detail(c, id);
  }

  // ── Fotoğraf ve ekspertiz ─────────────────────────────────────

  async addPhoto(c: Ctx, id: string, body: Uint8Array) {
    const v = await this.own(c, id);
    if (v.status === 'SOLD') throw new ConflictException('Satılan aracın fotoğrafı değiştirilemez');
    if (body.byteLength === 0 || body.byteLength > PHOTO_MAX_BYTES)
      throw new BadRequestException('Fotoğraf en çok 8 MB olabilir');
    const mime = sniff(body);
    if (!mime || mime === 'application/pdf')
      throw new BadRequestException('Yalnızca JPG, PNG ya da WEBP fotoğraf yükleyebilirsiniz');
    const n = await this.db.portfolioPhoto.count({ where: { vehicleId: id } });
    if (n >= PHOTO_MAX) throw new ConflictException(`En fazla ${PHOTO_MAX} fotoğraf yükleyebilirsiniz`);
    const pid = uuidv7();
    const storageKey = `portfoy/${id}/${pid}`;
    await this.storage.put(storageKey, body, mime);
    const phash = await photoHash(body);
    // İlan kopyalama (sazan sarmalı): başka bir galerinin aracındaki fotoğrafa çok benziyorsa kural şikâyeti
    const kopyalar =
      phash === null
        ? []
        : await this.db.$queryRaw<{ no: bigint; galeri: string | null }[]>`
            SELECT DISTINCT v.no, g.display_name AS galeri
            FROM portfolio_photos p
            JOIN portfolio_vehicles v ON v.id = p.vehicle_id
            LEFT JOIN galleries g ON g.account_id = v.account_id
            WHERE v.account_id <> ${c.accountId}::uuid
              AND p.phash IS NOT NULL
              AND bit_count((p.phash # ${phash})::bit(64)) <= ${PHOTO_HASH_DISTANCE}
            LIMIT 3`;
    await this.db.$transaction(async (tx) => {
      await tx.portfolioPhoto.create({
        data: {
          id: pid,
          vehicleId: id,
          storageKey,
          mime,
          size: body.byteLength,
          sha256: createHash('sha256').update(body).digest('hex'),
          phash,
          sort: n,
        },
      });
      if (kopyalar.length) await this.kopyaSikayeti(tx, v, kopyalar);
    });
    if (v.status === 'PUBLISHED')
      await this.db.$transaction((tx) => this.outbox.add(tx, 'portfoy.guncellendi', { vehicleId: id }));
    return this.detail(c, id);
  }

  /**
   * Kopya fotoğraf kuralı (Karar 13, güvenlik önlemleri › ilan kopyalama): aynı araca açık kural şikâyeti varsa yenisi
   * açılmaz. Hangi galerinin hangi ilanıyla eşleştiği işaret olarak yazılır; karar moderasyondadır (yükleme engellenmez).
   */
  private async kopyaSikayeti(
    tx: Tx,
    v: { id: string; accountId: string; assignedTo: string | null; createdBy: string },
    kopyalar: { no: bigint; galeri: string | null }[],
  ) {
    const acik = await tx.report.findFirst({
      where: { source: 'kural', targetType: 'arac', targetId: v.id, reason: 'kopya_foto', status: 'acik' },
      select: { id: true },
    });
    if (acik) return;
    const id = uuidv7();
    await tx.report.create({
      data: {
        id,
        source: 'kural',
        targetType: 'arac',
        targetId: v.id,
        targetUserId: v.assignedTo ?? v.createdBy,
        targetAccountId: v.accountId,
        reason: 'kopya_foto',
        priority: REPORT_REASONS.kopya_foto.oncelik,
        signals: kopyalar.map((k) => `Araç No ${k.no}${k.galeri ? ` (${k.galeri})` : ''} ile aynı fotoğraf`),
        dueAt: new Date(Date.now() + PRIORITY_HOURS[REPORT_REASONS.kopya_foto.oncelik] * 3_600_000),
      },
    });
    await this.outbox.add(tx, 'sikayet.acildi', { reportId: id });
  }

  async removePhoto(c: Ctx, id: string, photoId: string) {
    const v = await this.own(c, id);
    const n = await this.db.portfolioPhoto.count({ where: { vehicleId: id } });
    if (v.status === 'PUBLISHED' && n <= PHOTO_MIN) {
      throw new ConflictException(`Yayındaki araçta en az ${PHOTO_MIN} fotoğraf olmalı`);
    }
    const r = await this.db.portfolioPhoto.deleteMany({ where: { id: photoId, vehicleId: id } });
    if (!r.count) throw new NotFoundException('Fotoğraf bulunamadı');
    const kalan = await this.db.portfolioPhoto.findMany({
      where: { vehicleId: id },
      orderBy: { sort: 'asc' },
    });
    await this.db.$transaction(
      kalan.map((p, i) => this.db.portfolioPhoto.update({ where: { id: p.id }, data: { sort: i } })),
    );
    return this.detail(c, id);
  }

  /** Fotoğraf sırası: ilk fotoğraf kapak olur */
  async reorderPhotos(c: Ctx, id: string, sira: string[]) {
    await this.own(c, id);
    const fotolar = await this.db.portfolioPhoto.findMany({ where: { vehicleId: id }, select: { id: true } });
    const var_ = new Set(fotolar.map((f) => f.id));
    if (sira.length !== var_.size || !sira.every((x) => var_.has(x)))
      throw new BadRequestException('Fotoğraf listesi eksik');
    await this.db.$transaction(
      sira.map((pid, i) => this.db.portfolioPhoto.update({ where: { id: pid }, data: { sort: i } })),
    );
    return this.detail(c, id);
  }

  async setReport(c: Ctx, id: string, body: Uint8Array, tarih: string, fileName: string) {
    await this.own(c, id);
    if (sniff(body) !== 'application/pdf') throw new BadRequestException('Ekspertiz raporu PDF olmalı');
    if (body.byteLength > 10 * 1024 * 1024) throw new BadRequestException('Rapor en çok 10 MB olabilir');
    const d = new Date(`${tarih}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d > new Date())
      throw new BadRequestException('Rapor tarihi geçerli değil');
    const reportKey = `portfoy/${id}/ekspertiz-${uuidv7()}`;
    await this.storage.put(reportKey, body, 'application/pdf');
    await this.db.portfolioVehicle.update({
      where: { id },
      data: { reportKey, reportDate: d, reportName: fileName.slice(0, 200) || 'ekspertiz.pdf' },
    });
    return this.detail(c, id);
  }

  // ── Yayın akışı ───────────────────────────────────────────────

  private dataOf(v: PortfolioVehicle) {
    return {
      yil: v.year,
      km: v.km,
      fiyat: Number(v.priceTl),
      fiyatBeyani: v.priceDeclared,
      ureticiFiyati: v.manufacturerPrice === null ? undefined : Number(v.manufacturerPrice),
      ilkTescil: v.firstRegistration ? v.firstRegistration.toISOString().slice(0, 10) : undefined,
    };
  }

  /**
   * EİDS araç sorgusu (Faz 2) galerinin e-Devlet kaydıyla. Kimlik yoksa ya da yenilenmesi gerekiyorsa 409
   * (`code: eids_kimlik`; panel "e-Devlet ile doğrula"yı gösterir), Bakanlığa ulaşılamazsa 503.
   */
  private async sorgula(
    c: Ctx,
    no: bigint,
    plaka: string,
    d: { marka?: string; seri?: string; markaAd?: string; modelAd?: string; yil: number },
  ) {
    const ipucu = { marka: d.markaAd ?? d.marka ?? null, model: d.modelAd ?? d.seri ?? null, yil: d.yil };
    const r = await this.eids.aracSorgula(c.accountId, plaka, String(no), ipucu);
    if (r.durum === 'kimlik') throw new ConflictException({ code: 'eids_kimlik', message: r.mesaj });
    return r;
  }

  /**
   * Plakayla ön sorgu (sahip isteği, 31 Aralık 2026): araç formunda plaka yazılınca galerinin e-Devlet kaydıyla
   * Bakanlığa sorulur; marka, ticari ad ve model yılı formu doldurur (katalogda tek karşılığı olan sütunlar). Resmî
   * sorgu yine "Kaydet ve yayınla"da ilan numarasıyla yapılır. Plaka saklanmaz; işlem kaydına yalnızca sonuç.
   */
  async onSorgu(c: Ctx, b: { plaka: string; kategori: string }, ip?: string): Promise<EidsOnSorgu> {
    const plaka = normalizePlate(b.plaka);
    if (!plaka) throw new BadRequestException('Plaka geçerli değil');
    const r = await this.eids.aracSorgula(c.accountId, plaka, null);
    if (r.durum === 'kimlik') throw new ConflictException({ code: 'eids_kimlik', message: r.mesaj });
    await this.audit.record({
      actorType: 'USER',
      actorId: c.userId,
      action: 'portfoy_eids_on_sorgu',
      entityType: 'account',
      entityId: c.accountId,
      after: r.durum === 'yetkili' ? { sonuc: 'yetkili' } : { sonuc: 'yetkisiz', kod: r.kod },
      ip,
    });
    if (r.durum !== 'yetkili') return { durum: 'yetkisiz', mesaj: yetkiYokMetni(true) };
    const yil = yilOku(r.modelYili);
    const oneri = await eidsKatalogOnerisi(this.db, [b.kategori], {
      marka: r.marka,
      ticariAd: r.ticariAd,
      yil,
    });
    return {
      durum: 'yetkili',
      bakanlik: {
        marka: r.marka,
        ticariAd: r.ticariAd,
        modelYili: r.modelYili,
        ilanSuresi: r.ilanSuresi?.toISOString() ?? null,
      },
      yil,
      kategori: b.kategori,
      ...(oneri
        ? { secim: oneri.secim, ...(oneri.adaylar ? { adaylar: oneri.adaylar } : {}) }
        : { elle: { marka: r.marka, model: r.ticariAd } }),
    };
  }

  private eidsKolonlari(r: Extract<AracSonucu, { durum: 'yetkili' }>) {
    const yil = yilOku(r.modelYili);
    return {
      eidsMake: r.marka || null,
      eidsModel: r.ticariAd || null,
      eidsYear: r.modelYili || null,
      eidsUntil: r.ilanSuresi,
      eidsVerifiedAt: new Date(),
      ...(yil ? { year: yil } : {}),
    };
  }

  /** Her sorgu bir satır (uyum kaydı) */
  private async eidsKaydi(tx: Tx, vehicleId: string, plate: string, r: AracSonucu) {
    await tx.eidsCheck.create({
      data: {
        id: uuidv7(),
        vehicleId,
        provider: this.eids.saglayici.ad,
        plate,
        status: r.durum === 'yetkili' ? 'APPROVED' : 'REJECTED',
        note: r.durum === 'yetkili' ? null : (r.kod ?? r.mesaj).slice(0, 300),
        attempts: 1,
        decidedAt: new Date(),
      },
    });
  }

  /**
   * "Kaydet ve yayınla": kurallar (engel olanlar), en az 6 fotoğraf ve plaka; EİDS'e anında sorulur. Yetki varsa araç
   * yayına girer, yoksa "yayınlanamadı" olur ve galeriye araç sahibinden e-Devlet'te yetki istemesi söylenir. EİDS
   * gerekmeyen kategoride (deniz, hava, kiralık) araç doğrudan yayına girer.
   */
  async submit(c: Ctx, id: string, ip?: string) {
    const v = await this.own(c, id);
    if (!['DRAFT', 'REJECTED'].includes(v.status)) throw new ConflictException('Araç zaten gönderildi');
    const cat = await this.db.category.findUniqueOrThrow({
      where: { id: v.categoryId },
      include: { parent: { select: { slug: true } } },
    });
    const root = cat.parent?.slug ?? cat.slug;
    const engel = portfolioRules(this.dataOf(v), { rootSlug: root, ekspertizTarihi: v.reportDate }).find(
      (r) => r.engel,
    );
    if (engel) throw new UnprocessableEntityException(engel.metin);
    const fotolar = await this.db.portfolioPhoto.count({ where: { vehicleId: id } });
    if (fotolar < PHOTO_MIN)
      throw new UnprocessableEntityException(
        `En az ${PHOTO_MIN} fotoğraf yüklemeniz gerekiyor (şu an ${fotolar})`,
      );
    const eids = eidsRequired(root);
    if (eids && !v.plate) throw new UnprocessableEntityException('EİDS doğrulaması için plaka gerekir');
    // Aynı araç başka galeride de ilanda olabilir (Bakanlık esası; ilanlar birbirini gösterir), galerinin kendi
    // portföyünde iki kez olamaz
    const ayni = v.plate
      ? await this.db.portfolioVehicle.findFirst({
          where: {
            accountId: c.accountId,
            plate: v.plate,
            id: { not: id },
            status: { in: ['PENDING_EIDS', 'PUBLISHED', 'PASSIVE'] },
          },
          select: { id: true },
        })
      : null;
    if (ayni) throw new ConflictException('Bu plakayla portföyünüzde açık bir ilan zaten var');
    const ad = eids ? (await this.names([v]))(v) : null;
    const sorgu = eids
      ? await this.sorgula(c, v.no, v.plate as string, {
          marka: v.makeKey ?? undefined,
          seri: v.seriesKey ?? undefined,
          markaAd: ad?.marka ?? undefined,
          modelAd: ad?.seri ?? undefined,
          yil: v.year,
        })
      : null;
    await this.db.$transaction(async (tx) => {
      if (sorgu) {
        const ok = sorgu.durum === 'yetkili';
        await tx.portfolioVehicle.update({
          where: { id },
          data: ok
            ? { status: 'PUBLISHED', publishedAt: new Date(), statusNote: null, ...this.eidsKolonlari(sorgu) }
            : { status: 'REJECTED', statusNote: yetkiYokMetni(true) },
        });
        await this.eidsKaydi(tx, id, v.plate as string, sorgu);
        if (ok) await this.outbox.add(tx, 'portfoy.yayinlandi', { vehicleId: id });
      } else {
        await tx.portfolioVehicle.update({
          where: { id },
          data: { status: 'PUBLISHED', publishedAt: new Date(), statusNote: null },
        });
        await this.outbox.add(tx, 'portfoy.yayinlandi', { vehicleId: id });
      }
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: c.userId,
          action: !sorgu || sorgu.durum === 'yetkili' ? 'portfoy_yayinlandi' : 'portfoy_eids_reddedildi',
          entityType: 'portfolio_vehicle',
          entityId: id,
          ip,
        },
        tx,
      );
    });
    return this.detail(c, id);
  }

  async passivate(c: Ctx, id: string, ip?: string) {
    const v = await this.own(c, id);
    if (v.status !== 'PUBLISHED') throw new ConflictException('Yalnızca yayındaki araç pasife alınır');
    return this.change(
      c,
      v,
      { status: 'PASSIVE', passiveAt: new Date() },
      'portfoy_pasife_alindi',
      'portfoy.kalkti',
      ip,
    );
  }

  /** Pasif araç yeniden yayına: EİDS ilan süresi sürüyorsa doğrudan, dolduysa yeniden sorgu */
  async activate(c: Ctx, id: string, ip?: string) {
    const v = await this.own(c, id);
    if (v.status !== 'PASSIVE') throw new ConflictException('Yalnızca pasif araç yeniden yayına alınır');
    if (v.moderatedAt) {
      throw new ConflictException(
        'Araç moderasyon kararıyla yayından kaldırıldı; kararı bildirimlerden görüp itiraz edebilirsiniz',
      );
    }
    if (v.staffRemovedAt) {
      throw new ConflictException(
        'Araç Rengarenksite ekibi tarafından yayından kaldırıldı; ayrıntı için Yardım › Destek’ten bize yazabilirsiniz',
      );
    }
    let eidsVeri = {};
    if (v.plate && (await this.eidsGerekli(v.categoryId)) && !(v.eidsUntil && v.eidsUntil > new Date())) {
      const r = await this.sorgula(c, v.no, v.plate, { yil: v.year });
      await this.db.$transaction((tx) => this.eidsKaydi(tx, v.id, v.plate as string, r));
      if (r.durum !== 'yetkili') throw new UnprocessableEntityException(yetkiYokMetni(true));
      eidsVeri = this.eidsKolonlari(r);
    }
    return this.change(
      c,
      v,
      { status: 'PUBLISHED', passiveAt: null, publishedAt: new Date(), statusNote: null, ...eidsVeri },
      'portfoy_yayinlandi',
      'portfoy.yayinlandi',
      ip,
    );
  }

  /** Satıldı (m.21): araç alıcılardan hemen kalkar, bir daha düzenlenmez */
  async markSold(c: Ctx, id: string, ip?: string) {
    const v = await this.own(c, id);
    if (v.status === 'SOLD') throw new ConflictException('Araç zaten satıldı');
    return this.change(c, v, { status: 'SOLD', soldAt: new Date() }, 'portfoy_satildi', 'portfoy.kalkti', ip);
  }

  private async change(
    c: Ctx,
    v: PortfolioVehicle,
    data: Prisma.PortfolioVehicleUpdateInput,
    action: string,
    event: 'portfoy.kalkti' | 'portfoy.yayinlandi',
    ip?: string,
  ) {
    await this.db.$transaction(async (tx) => {
      await tx.portfolioVehicle.update({ where: { id: v.id }, data });
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: c.userId,
          action,
          entityType: 'portfolio_vehicle',
          entityId: v.id,
          before: { durum: v.status },
          after: { durum: data.status as string },
          ip,
        },
        tx,
      );
      await this.outbox.add(tx, event, { vehicleId: v.id });
    });
    return this.detail(c, v.id);
  }

  // ── EİDS ilan süresi (işçi) ───────────────────────────────────

  private async eidsGerekli(categoryId: string) {
    const cat = await this.db.category.findUniqueOrThrow({
      where: { id: categoryId },
      include: { parent: { select: { slug: true } } },
    });
    return eidsRequired(cat.parent?.slug ?? cat.slug);
  }

  /**
   * EİDS'in ilan süresi dolan yayındaki araçlar yeniden sorulur (Bakanlık esası: yetkinin bittiği tarihte sorgu,
   * olumsuzsa ilan yayından kalkar). Yetki sürüyorsa yeni süre yazılır; değilse araç pasife düşer ve galeriye bildirim
   * gider. Bakanlığa ulaşılamazsa bir sonraki turda yeniden denenir.
   */
  async eidsSuresi(now = new Date()) {
    if (!this.eids.acik) return 0;
    const vs = await this.db.portfolioVehicle.findMany({
      where: { status: 'PUBLISHED', eidsUntil: { lt: now } },
      take: 100,
    });
    let kalkti = 0;
    for (const v of vs) {
      try {
        const r = v.plate
          ? await this.eids.aracSorgula(v.accountId, v.plate, String(v.no), { yil: v.year })
          : ({ durum: 'yetkisiz', kod: null, mesaj: 'Plaka yok' } as const);
        await this.db.$transaction(async (tx) => {
          if (v.plate) await this.eidsKaydi(tx, v.id, v.plate, r);
          if (r.durum === 'yetkili') {
            await tx.portfolioVehicle.update({ where: { id: v.id }, data: this.eidsKolonlari(r) });
            return;
          }
          await tx.portfolioVehicle.update({
            where: { id: v.id },
            data: {
              status: 'PASSIVE',
              passiveAt: now,
              statusNote:
                r.durum === 'kimlik'
                  ? 'Galerinizin e-Devlet doğrulamasının süresi doldu; yeniden doğruladıktan sonra aracı yeniden yayına alabilirsiniz'
                  : 'EİDS ilan yetkisinin süresi doldu; araç sahibi e-Devlet’te yetkiyi uzatınca aracı yeniden yayına alabilirsiniz',
            },
          });
          await this.audit.record(
            {
              actorType: 'SYSTEM',
              action: 'portfoy_eids_suresi_doldu',
              entityType: 'portfolio_vehicle',
              entityId: v.id,
            },
            tx,
          );
          await this.outbox.add(tx, 'portfoy.kalkti', { vehicleId: v.id });
          await this.outbox.add(tx, 'portfoy.eids_reddedildi', { vehicleId: v.id });
        });
        if (r.durum !== 'yetkili') kalkti++;
      } catch (e) {
        this.log.warn(`EİDS süresi ${v.id}: ${(e as Error).message}`);
      }
    }
    return kalkti;
  }

  // ── Görünümler ────────────────────────────────────────────────

  /** Katalog adları (marka, seri, model, paket) toplu */
  private names(vs: PortfolioVehicle[]) {
    return vehicleNames(this.db, vs);
  }

  private ozet(v: PortfolioVehicle) {
    return [`${binlik(v.km)} km`, ad(FUELS, v.fuel), ad(GEARBOXES, v.gearbox)].filter(Boolean).join(' · ');
  }

  /** Panel listesi (GaleriPanel.dc.html › Portföy) */
  async list(c: Ctx) {
    const vs = await this.db.portfolioVehicle.findMany({
      where: { accountId: c.accountId, ...(c.role === 'SALES' ? {} : {}) },
      orderBy: { updatedAt: 'desc' },
      include: {
        photos: { orderBy: { sort: 'asc' }, take: 1, select: { id: true } },
        eidsChecks: { orderBy: { requestedAt: 'desc' }, take: 1, select: { status: true, note: true } },
        _count: { select: { photos: true } },
      },
    });
    const n = await this.names(vs);
    const aktif = vs.filter((v) => (AKTIF as readonly string[]).includes(v.status)).length;
    // "Eşleşme" sütunu: aracın açık eşleşmeleri (yayındaki taleplerle)
    const eslesme = new Map(
      (
        await this.db.match.groupBy({
          by: ['vehicleId'],
          where: { accountId: c.accountId, active: true, demand: { status: 'PUBLISHED' } },
          _count: { _all: true },
        })
      ).map((r) => [r.vehicleId, r._count._all]),
    );
    return {
      sinir: c.limit,
      aktif,
      toplu: c.toplu,
      api: c.api,
      araclar: vs.map((v) => ({
        id: v.id,
        no: Number(v.no),
        ad: n(v).ad,
        detay: this.ozet(v),
        fiyat: Number(v.priceTl),
        durum: v.status,
        durumAd: v.staffRemovedAt ? 'Rengarenksite kaldırdı' : PORTFOLIO_STATUS_NAMES[v.status],
        not: yonetimNotu(v),
        /** Konsoldan kaldırıldı: galeri yeniden yayına alamaz */
        kaldirildi: !!v.staffRemovedAt,
        eids: v.eidsChecks[0]?.status ?? null,
        foto: v.photos[0] ? `/portfoy/fotolar/${v.photos[0].id}` : null,
        fotoSayisi: v._count.photos,
        atanan: v.assignedTo,
        duzenlenebilir: c.role !== 'SALES' || v.assignedTo === c.userId,
        disNo: v.externalId,
        eslesme: v.status === 'PUBLISHED' ? (eslesme.get(v.id) ?? 0) : null,
      })),
    };
  }

  /** Düzenleme formu: bütün alanlar, fotoğraflar, rapor, kural sonuçları */
  async detail(c: Ctx, id: string) {
    const v = await this.db.portfolioVehicle.findFirst({
      where: { id, accountId: c.accountId },
      include: {
        photos: { orderBy: { sort: 'asc' } },
        category: { include: { parent: { select: { slug: true } } } },
        eidsChecks: { orderBy: { requestedAt: 'desc' }, take: 1 },
      },
    });
    if (!v) throw new NotFoundException('Araç bulunamadı');
    const root = v.category.parent?.slug ?? v.category.slug;
    return {
      id: v.id,
      no: Number(v.no),
      ad: (await this.names([v]))(v).ad,
      durum: v.status,
      durumAd: v.staffRemovedAt ? 'Rengarenksite kaldırdı' : PORTFOLIO_STATUS_NAMES[v.status],
      not: yonetimNotu(v),
      kaldirildi: !!v.staffRemovedAt,
      eids: v.eidsChecks[0] ? { durum: v.eidsChecks[0].status, not: v.eidsChecks[0].note } : null,
      eidsGerekli: eidsRequired(root),
      /** EİDS'ten gelen, ilanda değiştirilemeyen bilgiler (yönetmelik m.21/1-a) */
      eidsBilgi: v.eidsVerifiedAt
        ? {
            marka: v.eidsMake,
            model: v.eidsModel,
            yil: v.eidsYear,
            bitis: v.eidsUntil,
            zaman: v.eidsVerifiedAt,
          }
        : null,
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
        fiyat: Number(v.priceTl),
        plaka: v.plate ? formatPlate(v.plate) : undefined,
        sasiSon6: v.chassisTail ?? undefined,
        ilkTescil: v.firstRegistration?.toISOString().slice(0, 10),
        rehin: v.lien,
        garanti: v.warranty ?? undefined,
        takas: v.tradeIn,
        hasar: v.damage as unknown as Damage,
        aciklama: v.description ?? undefined,
        fiyatBeyani: v.priceDeclared,
        ureticiFiyati: v.manufacturerPrice === null ? undefined : Number(v.manufacturerPrice),
        disNo: v.externalId ?? undefined,
        fotoKatalogIzni: v.photoCatalogOk,
      },
      fotolar: v.photos.map((p) => ({ id: p.id, url: `/portfoy/fotolar/${p.id}` })),
      ekspertiz: v.reportKey ? { ad: v.reportName, tarih: v.reportDate } : null,
      kurallar: portfolioRules(this.dataOf(v), { rootSlug: root, ekspertizTarihi: v.reportDate }),
      atanan: v.assignedTo,
      yayin: v.publishedAt,
    };
  }

  // ── Herkese açık ──────────────────────────────────────────────

  async publicListBySlug(slug: string) {
    const g = await this.db.gallery.findUnique({
      where: { slug },
      include: { account: { select: { status: true } } },
    });
    if (g?.account.status !== 'ACTIVE') throw new NotFoundException('Galeri bulunamadı');
    return this.publicList(g.accountId);
  }

  // ── Favori araçlar (PortfoyArac.dc.html › "Favorilere ekle") ─────

  private async publicVehicle(no: number) {
    const v = await this.db.portfolioVehicle.findUnique({
      where: { no: BigInt(no) },
      select: { id: true, status: true, accountId: true, account: { select: { status: true } } },
    });
    if (v?.status !== 'PUBLISHED' || v.account.status !== 'ACTIVE')
      throw new NotFoundException('Araç bulunamadı');
    return v;
  }

  async favoriEkle(userId: string, no: number) {
    const v = await this.publicVehicle(no);
    const uye = await this.db.accountMember.findUnique({
      where: { accountId_userId: { accountId: v.accountId, userId } },
    });
    if (uye) throw new BadRequestException('Kendi galerinizin aracını favorilere ekleyemezsiniz');
    await this.db.vehicleFavorite.createMany({ data: [{ userId, vehicleId: v.id }], skipDuplicates: true });
  }

  /** Favoriden çıkarma satıştan kalkmış araçta da çalışır */
  async favoriCikar(userId: string, no: number) {
    const v = await this.db.portfolioVehicle.findUnique({ where: { no: BigInt(no) }, select: { id: true } });
    if (v) await this.db.vehicleFavorite.deleteMany({ where: { userId, vehicleId: v.id } });
  }

  async favoriMi(userId: string, no: number) {
    const v = await this.db.portfolioVehicle.findUnique({ where: { no: BigInt(no) }, select: { id: true } });
    return {
      favori: v
        ? Boolean(
            await this.db.vehicleFavorite.findUnique({
              where: { userId_vehicleId: { userId, vehicleId: v.id } },
            }),
          )
        : false,
    };
  }

  /** Favoriler › Favori araçlar (tasarıma ek sekme): satıştan kalkan araç "Satışta değil" olarak kalır */
  async favoriler(userId: string) {
    const rows = await this.db.vehicleFavorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        vehicle: {
          include: {
            photos: { orderBy: { sort: 'asc' }, take: 1, select: { id: true } },
            account: { select: { status: true, gallery: { select: { displayName: true, slug: true } } } },
          },
        },
      },
      take: 200,
    });
    const n = await this.names(rows.map((r) => r.vehicle));
    return rows.map(({ vehicle: v, createdAt }) => {
      const satista = v.status === 'PUBLISHED' && v.account.status === 'ACTIVE';
      return {
        no: Number(v.no),
        ad: n(v).ad,
        ozellik: this.ozet(v),
        fiyat: satista ? Number(v.priceTl) : null,
        foto: satista && v.photos[0] ? `/portfoy/fotolar/${v.photos[0].id}` : null,
        galeri: v.account.gallery
          ? { ad: v.account.gallery.displayName, slug: v.account.gallery.slug }
          : null,
        satista,
        eklendi: createdAt,
      };
    });
  }

  /** Galeri profilindeki yayındaki araçlar (GaleriProfil.dc.html) */
  async publicList(accountId: string) {
    const vs = await this.db.portfolioVehicle.findMany({
      where: { accountId, status: 'PUBLISHED' },
      orderBy: { publishedAt: 'desc' },
      include: {
        photos: { orderBy: { sort: 'asc' }, take: 1, select: { id: true } },
        _count: { select: { photos: true } },
      },
      take: 200,
    });
    const n = await this.names(vs);
    return vs.map((v) => ({
      no: Number(v.no),
      ad: n(v).ad,
      ozellik: this.ozet(v),
      fiyat: Number(v.priceTl),
      foto: v.photos[0] ? `/portfoy/fotolar/${v.photos[0].id}` : null,
      fotoSayisi: v._count.photos,
      yayin: v.publishedAt,
    }));
  }

  /** Portföy aracı sayfası (PortfoyArac.dc.html): yalnızca yayındaki araç; plakanın yalnızca il kodu */
  async publicDetail(no: number) {
    const v = await this.db.portfolioVehicle.findUnique({
      where: { no: BigInt(no) },
      include: {
        photos: { orderBy: { sort: 'asc' } },
        category: { select: { slug: true, name: true } },
        account: { include: { gallery: true } },
      },
    });
    const g = v?.account.gallery;
    if (!v || !g || v.status !== 'PUBLISHED' || v.account.status !== 'ACTIVE')
      throw new NotFoundException('Araç bulunamadı');
    const n = (await this.names([v]))(v);
    // Kasa: katalog dosyasındaki adıyla (sahip kararı, 14 Aralık 2026)
    const gen = gecerliKasa(v.generationKey) ?? null;
    const hasar = v.damage as unknown as Damage;
    const temsilci = await this.contactOf(v);
    // Aynı aracın başka galerilerdeki ilanları (Bakanlık esası): fiyat ve bağlantı; plaka gösterilmez
    const digerleri = v.plate
      ? await this.db.portfolioVehicle.findMany({
          where: {
            plate: v.plate,
            id: { not: v.id },
            status: 'PUBLISHED',
            account: { status: 'ACTIVE' },
          },
          include: { account: { include: { gallery: { select: { displayName: true, slug: true } } } } },
          orderBy: { priceTl: 'asc' },
          take: 20,
        })
      : [];
    return {
      no: Number(v.no),
      ad: n.ad,
      baslik: [n.ad, `${binlik(v.km)} km`, ad(COLORS, v.color)].filter(Boolean).join(' · '),
      kategori: v.category,
      marka: n.marka,
      seri: n.seri,
      model: n.model,
      galeri: { slug: g.slug, ad: g.displayName, isletmeAdi: g.legalName, yetkiNo: g.authorityNo },
      temsilci: temsilci.ad,
      fotolar: v.photos.map((p) => `/portfoy/fotolar/${p.id}`),
      bilgiler: [
        ['Marka', n.marka],
        ['Seri', n.seri],
        ['Model', n.model],
        ['Donanım paketi', n.paket],
        ['Kasa', gen],
        ['Yıl', String(v.year)],
        ['Kilometre', `${binlik(v.km)} km`],
        ['Yakıt', ad(FUELS, v.fuel)],
        ['Vites', ad(GEARBOXES, v.gearbox)],
        ['Renk', ad(COLORS, v.color)],
        ['Garanti', v.warranty ?? 'Yok'],
        ['Plaka', v.plate ? `TR plakalı · ${v.plate.slice(0, 2)}` : null],
        ['Takas', v.tradeIn ? 'Kabul ediyor' : 'Yok'],
        ['Kimden', 'Galeriden'],
      ].filter((x): x is [string, string] => Boolean(x[1])),
      hasar: {
        ozet: damageSummary(hasar),
        parcalar: PAINT_PARTS.map((p) => ({
          key: p.key,
          ad: p.ad,
          durum: hasar.parcalar[p.key] ?? 'orijinal',
        })),
        durumlar: PAINT_STATES.map((s) => ({
          ...s,
          sayi: PAINT_PARTS.filter((p) => (hasar.parcalar[p.key] ?? 'orijinal') === s.key).length,
        })),
        satirlar: [
          ['Ağır hasar kaydı', hasar.agirHasar ? 'Var' : 'Yok', !hasar.agirHasar],
          [
            'Şasi ve podye',
            hasar.sasiIslem || hasar.podyeIslem ? 'İşlem var' : 'İşlem yok',
            !(hasar.sasiIslem || hasar.podyeIslem),
          ],
          ['Airbag', hasar.airbagAcildi ? 'Açılmış' : 'Açılmamış', !hasar.airbagAcildi],
          ['Tramer kaydı', hasar.tramer ? `${binlik(hasar.tramer)} TL` : 'Yok', !hasar.tramer],
        ],
      },
      ekspertiz: v.reportKey ? { tarih: v.reportDate, url: `/araclar/${Number(v.no)}/ekspertiz` } : null,
      aciklama: v.description,
      fiyat: Number(v.priceTl),
      yayin: v.publishedAt,
      /** "EİDS'den yetki doğrulaması yapıldı" ve EİDS'in değiştirilemeyen bilgileri */
      eids: v.eidsVerifiedAt ? { marka: v.eidsMake, model: v.eidsModel, yil: v.eidsYear } : null,
      digerIlanlar: digerleri.map((d) => ({
        no: Number(d.no),
        galeri: d.account.gallery?.displayName ?? null,
        galeriSlug: d.account.gallery?.slug ?? null,
        fiyat: Number(d.priceTl),
      })),
      dogrulamalar: [
        v.eidsVerifiedAt ? "EİDS'den yetki doğrulaması yapıldı." : null,
        g.authorityNo
          ? 'Galerinin yetki belgesi Bakanlık sisteminden doğrulandı.'
          : 'Galerinin ticari belgeleri Rengarenksite tarafından incelendi.',
        v.reportKey ? 'Kilometre ve hasar kaydı ekspertiz raporunda var.' : null,
      ].filter(Boolean),
    };
  }

  /** Aracın satış temsilcisi; atanmadıysa hesap sahibi */
  private async contactOf(v: PortfolioVehicle) {
    const uid =
      v.assignedTo ??
      (
        await this.db.accountMember.findFirst({
          where: { accountId: v.accountId, role: 'OWNER' },
          select: { userId: true },
        })
      )?.userId;
    const u = uid
      ? await this.db.user.findUnique({
          where: { id: uid },
          select: { firstName: true, lastName: true, phone: true },
        })
      : null;
    return { ad: [u?.firstName, u?.lastName].filter(Boolean).join(' ') || null, phone: u?.phone ?? null };
  }

  /** "Telefonu göster": girişli kullanıcıya temsilcinin numarası (PortfoyArac.dc.html) */
  async contact(no: number) {
    const v = await this.db.portfolioVehicle.findUnique({ where: { no: BigInt(no) } });
    if (v?.status !== 'PUBLISHED') throw new NotFoundException('Araç bulunamadı');
    return this.contactOf(v);
  }

  async photo(id: string) {
    const p = await this.db.portfolioPhoto.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Fotoğraf bulunamadı');
    return { ...(await this.storage.get(p.storageKey)), mime: p.mime, sha256: p.sha256 };
  }

  /** Ekspertiz raporu yalnızca yayındaki araçta açılır */
  async report(no: number) {
    const v = await this.db.portfolioVehicle.findUnique({ where: { no: BigInt(no) } });
    if (v?.status !== 'PUBLISHED' || !v.reportKey) throw new NotFoundException('Rapor bulunamadı');
    return this.storage.get(v.reportKey);
  }

  /** Galerinin yayındaki araç sayısı (profil) */
  publishedCount(accountId: string) {
    return this.db.portfolioVehicle.count({ where: { accountId, status: 'PUBLISHED' } });
  }
}
