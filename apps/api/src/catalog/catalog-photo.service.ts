import { createHash } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, uuidv7 } from '@rengarenk/db';
import { kasaDegerleri } from '@rengarenk/shared';
import sharp from 'sharp';
import { AuditService } from '../audit/audit.service.js';
import { type Db, PRISMA, type Tx } from '../database/prisma.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { STORAGE, type Storage } from '../storage/storage.service.js';
import { ARKA_PLAN, type ArkaPlanAyirici } from './arka-plan.js';
import { akisOku, gosterimUret, ozgunHazirla, plakaKapat, vitrinUret } from './foto-isle.js';
import { type Alan, PLAKA_BULUCU, type PlakaBulucu } from './plaka.js';
import { FOTO_ALANLARI, fotoVerisi, talepFotolari, yilAraligi } from './talep-foto.js';

/**
 * Araç görselleri (Karar 34; sahip kararı, 14 Aralık 2026): fotoğraflar konsoldan elle yüklenir, modele (isteğe bağlı
 * yıl aralığı ve kasa) bağlanır. Yüklemede plaka otomatik bulunup kapatılır ve logo basılır; yanlışsa plaka alanları
 * konsolda elle düzeltilir. Özgün kopya saklanır ve yalnızca konsolda görünür. Kayıt silinmez (kaldırılır).
 *
 * Stüdyo görünümü (sahip isteği, 2 Ocak 2027): arka plan ayırıcısı açıksa fotoğraf `isleniyor` durumunda kaydedilir
 * (herkese gösterilmez) ve işçi `katalog.foto_isle` olayında arka planı kaldırır (`arkaPlanIsle`): araç ortalanıp
 * logolu açık zemine konur, fotoğraf yayına girer. Kaldırılamazsa `arka_plan = hata` ile konsolda bekler ("Yeniden
 * dene"). Plaka alanı değişince ya da "Yeniden işle" denince aynı yol baştan çalışır.
 */

export interface FotoBilgisi {
  seriesId: string;
  yilMin?: number | null;
  yilMax?: number | null;
  kasa?: string | null;
}

const alanlarOku = (v: unknown): Alan[] => (Array.isArray(v) ? (v as Alan[]) : []);
const FOTO_YANITI = {
  ...FOTO_ALANLARI,
  plateAuto: true,
  blurAreas: true,
  status: true,
  arkaPlan: true,
} as const;

@Injectable()
export class CatalogPhotoService {
  private readonly log = new Logger('KatalogFoto');
  constructor(
    @Inject(PRISMA) private readonly db: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(PLAKA_BULUCU) private readonly plaka: PlakaBulucu,
    @Inject(ARKA_PLAN) private readonly arkaPlan: ArkaPlanAyirici,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  /** Herkese açık gösterim: yalnızca etkin fotoğrafın işlenmiş kopyası */
  async dosya(id: string) {
    const f = await this.db.catalogPhoto.findUnique({
      where: { id },
      select: { storageKey: true, sha256: true, status: true },
    });
    if (f?.status !== 'aktif') throw new NotFoundException('Fotoğraf bulunamadı');
    const d = await this.storage.get(f.storageKey);
    return { body: await akisOku(d.body), sha256: f.sha256 };
  }

  /** Konsol: özgün kopya (plaka işaretlemek için; herkese açık değil) */
  async ozgun(id: string) {
    const f = await this.db.catalogPhoto.findUnique({ where: { id }, select: { originalKey: true } });
    if (!f) throw new NotFoundException('Fotoğraf bulunamadı');
    return akisOku((await this.storage.get(f.originalKey)).body);
  }

  /** Konsol: işlenmiş kopya (kaldırılmışlar da) */
  async onizleme(id: string) {
    const f = await this.db.catalogPhoto.findUnique({ where: { id }, select: { storageKey: true } });
    if (!f) throw new NotFoundException('Fotoğraf bulunamadı');
    return akisOku((await this.storage.get(f.storageKey)).body);
  }

  private async bilgiDenetle(b: FotoBilgisi) {
    const seri = await this.db.catalogSeries.findUnique({ where: { id: b.seriesId }, select: { id: true } });
    if (!seri) throw new NotFoundException('Model bulunamadı');
    if (b.yilMin && b.yilMax && b.yilMin > b.yilMax)
      throw new BadRequestException('İlk yıl son yıldan büyük olamaz');
    if (b.kasa) {
      const var_ = await this.db.catalogVariant.findFirst({
        where: { seriesId: b.seriesId, kasa: b.kasa },
        select: { id: true },
      });
      if (!var_) throw new BadRequestException('Bu modelde böyle bir kasa yok');
    }
  }

  /** `kaynak`: görsel bir bağlantıdan indirildiyse o adres (işlem kaydına, fotoğrafın nereden geldiği bilinsin) */
  async yukle(b: FotoBilgisi, dosya: Uint8Array, staffId: string, ip?: string, kaynak?: string) {
    await this.bilgiDenetle(b);
    const ozgun = await ozgunHazirla(dosya);
    const plaka = await this.plaka.bul(ozgun.govde);
    // Ayırıcı açıksa bu kopya yalnızca konsolda, işçi stüdyo görünümünü üretene kadar görünür
    const gosterim = await gosterimUret(ozgun.govde, plaka.alanlar);
    const sha256 = createHash('sha256').update(gosterim.govde).digest('hex');
    const ayirici = this.ayiriciAcik;
    const id = uuidv7();
    const originalKey = `katalog/foto/${id}/ozgun.jpg`;
    const storageKey = `katalog/foto/${id}/${sha256}.jpg`;
    await this.storage.put(originalKey, ozgun.govde, 'image/jpeg');
    await this.storage.put(storageKey, gosterim.govde, 'image/jpeg');
    return this.db.$transaction(async (tx) => {
      const f = await tx.catalogPhoto.create({
        data: {
          id,
          seriesId: b.seriesId,
          yearFrom: b.yilMin ?? null,
          yearTo: b.yilMax ?? null,
          kasa: b.kasa ?? null,
          storageKey,
          originalKey,
          width: gosterim.width,
          height: gosterim.height,
          sha256,
          blurAreas: plaka.alanlar.length
            ? (plaka.alanlar as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          plateAuto: plaka.durum,
          status: ayirici ? 'isleniyor' : 'aktif',
          arkaPlan: ayirici ? 'bekliyor' : 'yok',
          createdBy: staffId,
        },
        select: FOTO_YANITI,
      });
      await this.audit.record(
        {
          actorType: 'STAFF',
          actorId: staffId,
          action: 'katalog_fotograf_yuklendi',
          entityType: 'catalog_photo',
          entityId: id,
          after: {
            seriesId: b.seriesId,
            yil: [b.yilMin ?? null, b.yilMax ?? null],
            kasa: b.kasa ?? null,
            plaka: plaka.durum,
            ...(kaynak ? { kaynak } : {}),
          },
          ip,
        },
        tx,
      );
      if (ayirici) await this.outbox.add(tx, 'katalog.foto_isle', { id });
      else await this.degisti(tx, b.seriesId);
      return f;
    });
  }

  private get ayiriciAcik() {
    return this.arkaPlan.ad !== 'none';
  }

  /**
   * Plaka alanlarını elle düzeltir: gösterilen kopya özgünden yeniden üretilir (boş liste: kapatılan alan yok). Ayırıcı
   * açıksa stüdyo görünümü işçide yeniden üretilir; o sürede fotoğraf herkese gösterilmez (eski kopyada plaka kalmış
   * olabilir).
   */
  async plakaDuzenle(id: string, alanlar: Alan[], staffId: string, ip?: string) {
    const f = await this.db.catalogPhoto.findUnique({
      where: { id },
      select: { seriesId: true, originalKey: true, blurAreas: true, status: true },
    });
    if (!f) throw new NotFoundException('Fotoğraf bulunamadı');
    if (f.status !== 'aktif') throw new BadRequestException('Kaldırılmış fotoğraf düzenlenemez');
    const ozgun = await akisOku((await this.storage.get(f.originalKey)).body);
    const gosterim = await gosterimUret(ozgun, alanlar);
    const sha256 = createHash('sha256').update(gosterim.govde).digest('hex');
    const storageKey = `katalog/foto/${id}/${sha256}.jpg`;
    await this.storage.put(storageKey, gosterim.govde, 'image/jpeg');
    const ayirici = this.ayiriciAcik;
    return this.db.$transaction(async (tx) => {
      const g = await tx.catalogPhoto.update({
        where: { id },
        data: {
          storageKey,
          sha256,
          width: gosterim.width,
          height: gosterim.height,
          blurAreas: alanlar.length ? (alanlar as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
          ...(ayirici ? { status: 'isleniyor', arkaPlan: 'bekliyor' } : { arkaPlan: 'yok' }),
        },
        select: FOTO_YANITI,
      });
      await this.audit.record(
        {
          actorType: 'STAFF',
          actorId: staffId,
          action: 'katalog_fotograf_plaka',
          entityType: 'catalog_photo',
          entityId: id,
          before: { alanlar: alanlarOku(f.blurAreas) } as unknown as Prisma.InputJsonValue,
          after: { alanlar } as unknown as Prisma.InputJsonValue,
          ip,
        },
        tx,
      );
      if (ayirici) await this.outbox.add(tx, 'katalog.foto_isle', { id });
      await this.degisti(tx, f.seriesId);
      return g;
    });
  }

  /**
   * Konsol: fotoğrafı stüdyo görünümüne yeniden çevirir (ayırıcı açılmadan önce yüklenenler ya da kaldırılamayanlar
   * için). İşçi bitirene kadar fotoğraf herkese gösterilmez.
   */
  async yenidenIsle(id: string, staffId: string, ip?: string) {
    if (!this.ayiriciAcik) throw new BadRequestException('Arka plan kaldırma kapalı');
    const f = await this.db.catalogPhoto.findUnique({
      where: { id },
      select: { seriesId: true, status: true, arkaPlan: true },
    });
    if (!f) throw new NotFoundException('Fotoğraf bulunamadı');
    if (f.status === 'kaldirildi') throw new BadRequestException('Kaldırılmış fotoğraf işlenemez');
    if (f.arkaPlan === 'bekliyor') throw new BadRequestException('Fotoğraf zaten işleniyor');
    return this.db.$transaction(async (tx) => {
      const g = await tx.catalogPhoto.update({
        where: { id },
        data: { status: 'isleniyor', arkaPlan: 'bekliyor' },
        select: FOTO_YANITI,
      });
      await this.audit.record(
        {
          actorType: 'STAFF',
          actorId: staffId,
          action: 'katalog_fotograf_yeniden_isle',
          entityType: 'catalog_photo',
          entityId: id,
          before: { arkaPlan: f.arkaPlan },
          ip,
        },
        tx,
      );
      await this.outbox.add(tx, 'katalog.foto_isle', { id });
      if (f.status === 'aktif') await this.degisti(tx, f.seriesId);
      return g;
    });
  }

  /**
   * İşçi: arka planı kaldırır ve stüdyo görünümünü üretir. Ayırıcıya plakası kapatılmış kopya gider. Başarılıysa
   * fotoğraf yayına girer; değilse `hata` ile konsolda bekler (yeniden deneme konsoldan, iş tekrarlanmaz).
   */
  async arkaPlanIsle(id: string): Promise<'kaldirildi' | 'hata' | 'atlandi'> {
    const f = await this.db.catalogPhoto.findUnique({
      where: { id },
      select: { seriesId: true, originalKey: true, blurAreas: true, status: true, arkaPlan: true },
    });
    if (!f || f.status === 'kaldirildi' || f.arkaPlan !== 'bekliyor') return 'atlandi';
    const ozgun = await akisOku((await this.storage.get(f.originalKey)).body);
    const kapali = await plakaKapat(ozgun, alanlarOku(f.blurAreas));
    const { width = 0, height = 0 } = await sharp(kapali).metadata();
    let vitrin: Awaited<ReturnType<typeof vitrinUret>> = null;
    let neden = 'araç bulunamadı';
    try {
      const maske = await this.arkaPlan.maske(kapali, width, height);
      if (maske) vitrin = await vitrinUret(kapali, maske, id);
      else neden = 'ayırıcı kapalı';
    } catch (e) {
      neden = e instanceof Error ? e.message : String(e);
    }
    if (!vitrin) {
      this.log.warn(`fotoğraf ${id}: arka plan kaldırılamadı (${neden})`);
      await this.db.catalogPhoto.updateMany({
        where: { id, arkaPlan: 'bekliyor' },
        data: { arkaPlan: 'hata' },
      });
      return 'hata';
    }
    const sha256 = createHash('sha256').update(vitrin.govde).digest('hex');
    const storageKey = `katalog/foto/${id}/${sha256}.jpg`;
    await this.storage.put(storageKey, vitrin.govde, 'image/jpeg');
    return this.db.$transaction(async (tx) => {
      const r = await tx.catalogPhoto.updateMany({
        where: { id, arkaPlan: 'bekliyor', status: { not: 'kaldirildi' } },
        data: {
          storageKey,
          sha256,
          width: vitrin.width,
          height: vitrin.height,
          arkaPlan: 'kaldirildi',
          status: 'aktif',
        },
      });
      if (!r.count) return 'atlandi' as const;
      await this.audit.record(
        {
          actorType: 'SYSTEM',
          action: 'katalog_fotograf_arka_plan',
          entityType: 'catalog_photo',
          entityId: id,
          after: { ayirici: this.arkaPlan.ad },
        },
        tx,
      );
      await this.degisti(tx, f.seriesId);
      return 'kaldirildi' as const;
    });
  }

  /** Fotoğrafı kaldırır (kayıt ve özgün kopya durur; talepler başka fotoğrafa ya da kapağa döner) */
  async kaldir(id: string, staffId: string, ip?: string) {
    const f = await this.db.catalogPhoto.findUnique({
      where: { id },
      select: { seriesId: true, status: true },
    });
    if (!f) throw new NotFoundException('Fotoğraf bulunamadı');
    if (f.status !== 'aktif') return { ok: true };
    await this.db.$transaction(async (tx) => {
      await tx.catalogPhoto.update({
        where: { id },
        data: { status: 'kaldirildi', removedBy: staffId, removedAt: new Date() },
      });
      await this.audit.record(
        {
          actorType: 'STAFF',
          actorId: staffId,
          action: 'katalog_fotograf_kaldirildi',
          entityType: 'catalog_photo',
          entityId: id,
          ip,
        },
        tx,
      );
      await this.degisti(tx, f.seriesId);
    });
    return { ok: true };
  }

  /** Fotoğraf değişince serinin yayındaki talepleri arama dizininde yenilenir (işçi) */
  private degisti(tx: Tx, seriesId: string) {
    return this.outbox.add(tx, 'katalog.fotograf_degisti', { seriesId });
  }

  /** Konsol: modelin kasaları, yılları ve fotoğrafları */
  async seri(seriesId: string) {
    const seri = await this.db.catalogSeries.findUnique({
      where: { id: seriesId },
      select: { id: true, name: true, make: { select: { name: true } } },
    });
    if (!seri) throw new NotFoundException('Model bulunamadı');
    const [tipler, fotolar] = await Promise.all([
      this.db.catalogVariant.findMany({
        where: { seriesId, inLatest: true },
        select: { kasa: true, years: true },
      }),
      this.db.catalogPhoto.findMany({
        where: { seriesId },
        orderBy: { createdAt: 'desc' },
        select: { ...FOTO_YANITI, createdAt: true },
      }),
    ]);
    const kasalar = new Map<string, [number, number]>();
    let ilk = 9999;
    let son = 0;
    for (const t of tipler) {
      for (const y of t.years) {
        ilk = Math.min(ilk, y);
        son = Math.max(son, y);
        if (!t.kasa) continue;
        const k = kasalar.get(t.kasa) ?? [y, y];
        kasalar.set(t.kasa, [Math.min(k[0], y), Math.max(k[1], y)]);
      }
    }
    return {
      id: seri.id,
      ad: `${seri.make.name} ${seri.name}`,
      yillar: son ? ([ilk, son] as [number, number]) : null,
      arkaPlanAcik: this.ayiriciAcik,
      kasalar: [...kasalar]
        .map(([ad, yillar]) => ({ ad, yillar }))
        .sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
      fotolar: fotolar.map((f) => ({
        id: f.id,
        yillar: [f.yearFrom, f.yearTo] as [number | null, number | null],
        kasa: f.kasa,
        width: f.width,
        height: f.height,
        sha: f.sha256.slice(0, 8),
        plaka: f.plateAuto,
        alanlar: alanlarOku(f.blurAreas),
        durum: f.status,
        arkaPlan: f.arkaPlan,
        zaman: f.createdAt,
      })),
    };
  }

  /**
   * Görsel bekleyen yayındaki talepler (konsol): modele göre gruplu; her talep için alternatiflerin kasası ve yılları
   * (yüklenecek fotoğrafın yeri buna göre seçilir). Talep görseli `talepFotolari` ile aynı kuralla bulunur.
   */
  async bekleyenler() {
    const talepler = await this.db.demand.findMany({
      where: { status: 'PUBLISHED', seriesKey: { not: null } },
      orderBy: { publishedAt: 'desc' },
      take: 2000,
      select: { no: true, seriesKey: true, yearMin: true, yearMax: true, data: true },
    });
    const veriler = new Map<string, Awaited<ReturnType<typeof fotoVerisi>>>();
    const gruplar = new Map<
      string,
      {
        seriesId: string;
        ad: string;
        talepler: { no: number; kasa: string | null; yillar: [number, number] | null }[];
      }
    >();
    for (const d of talepler) {
      const key = d.seriesKey as string;
      if (!veriler.has(key)) veriler.set(key, await fotoVerisi(this.db, key));
      const v = veriler.get(key);
      if (!v) continue;
      const alts = (d.data as { alternatifler?: Record<string, unknown>[] } | null)?.alternatifler ?? [];
      if (talepFotolari(v, d, alts).ana) continue;
      const a0 = alts[0] ?? {};
      const y = a0.yil as { min?: number; max?: number } | undefined;
      let g = gruplar.get(v.seriesId);
      if (!g) {
        const s = await this.db.catalogSeries.findUnique({
          where: { id: v.seriesId },
          select: { name: true, make: { select: { name: true } } },
        });
        g = { seriesId: v.seriesId, ad: s ? `${s.make.name} ${s.name}` : key, talepler: [] };
        gruplar.set(v.seriesId, g);
      }
      g.talepler.push({
        no: Number(d.no),
        kasa: kasaDegerleri(a0)[0] ?? null,
        yillar: yilAraligi(y?.min ?? d.yearMin, y?.max ?? d.yearMax),
      });
    }
    return [...gruplar.values()].sort((a, b) => b.talepler.length - a.talepler.length);
  }
}
