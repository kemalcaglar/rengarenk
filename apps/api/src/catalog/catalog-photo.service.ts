import { createHash } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, uuidv7 } from '@rengarenk/db';
import { kasaDegerleri } from '@rengarenk/shared';
import { AuditService } from '../audit/audit.service.js';
import { type Db, PRISMA, type Tx } from '../database/prisma.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { STORAGE, type Storage } from '../storage/storage.service.js';
import { akisOku, gosterimUret, ozgunHazirla } from './foto-isle.js';
import { type Alan, PLAKA_BULUCU, type PlakaBulucu } from './plaka.js';
import { FOTO_ALANLARI, fotoVerisi, talepFotolari, yilAraligi } from './talep-foto.js';

/**
 * Araç görselleri (Karar 34; sahip kararı, 14 Aralık 2026): fotoğraflar konsoldan elle yüklenir, modele (isteğe bağlı
 * yıl aralığı ve kasa) bağlanır. Yüklemede plaka otomatik bulunup bulanıklaştırılır ve logo basılır; yanlışsa plaka
 * alanları konsolda elle düzeltilir. Özgün kopya saklanır ve yalnızca konsolda görünür. Kayıt silinmez (kaldırılır).
 */

export interface FotoBilgisi {
  seriesId: string;
  yilMin?: number | null;
  yilMax?: number | null;
  kasa?: string | null;
}

const alanlarOku = (v: unknown): Alan[] => (Array.isArray(v) ? (v as Alan[]) : []);

@Injectable()
export class CatalogPhotoService {
  constructor(
    @Inject(PRISMA) private readonly db: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(PLAKA_BULUCU) private readonly plaka: PlakaBulucu,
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

  async yukle(b: FotoBilgisi, dosya: Uint8Array, staffId: string, ip?: string) {
    await this.bilgiDenetle(b);
    const ozgun = await ozgunHazirla(dosya);
    const plaka = await this.plaka.bul(ozgun.govde);
    const gosterim = await gosterimUret(ozgun.govde, plaka.alanlar);
    const sha256 = createHash('sha256').update(gosterim.govde).digest('hex');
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
          createdBy: staffId,
        },
        select: { ...FOTO_ALANLARI, plateAuto: true, blurAreas: true },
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
          },
          ip,
        },
        tx,
      );
      await this.degisti(tx, b.seriesId);
      return f;
    });
  }

  /** Plaka alanlarını elle düzeltir: gösterilen kopya özgünden yeniden üretilir (boş liste: bulanık alan yok) */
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
    return this.db.$transaction(async (tx) => {
      const g = await tx.catalogPhoto.update({
        where: { id },
        data: {
          storageKey,
          sha256,
          width: gosterim.width,
          height: gosterim.height,
          blurAreas: alanlar.length ? (alanlar as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
        },
        select: { ...FOTO_ALANLARI, plateAuto: true, blurAreas: true },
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
      await this.degisti(tx, f.seriesId);
      return g;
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
        select: { ...FOTO_ALANLARI, plateAuto: true, blurAreas: true, status: true, createdAt: true },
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
