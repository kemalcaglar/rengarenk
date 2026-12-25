import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@rengarenk/db';
import {
  KATALOG_SUTUNLARI,
  type KatalogSecenek,
  type KatalogSutunu,
  trCompare,
  YILSIZ_KATALOGLAR,
} from '@rengarenk/shared';
import { type Db, PRISMA } from '../database/prisma.js';

/** Seçicinin süzgeçleri: anahtarlar (marka, model, motor, versiyon), yıllar, yakıt anahtarı, kasa adı */
export interface SecimSuzgeci {
  kategori: string;
  marka?: string;
  model?: string;
  yil?: [number, number];
  yakit?: string;
  kasa?: string;
  motor?: string;
  versiyon?: string;
}

const YAKIT_SIRASI = ['benzin', 'lpg_benzin', 'dizel', 'hibrit', 'elektrik'];
/** Yılı olmayan katalogda yıl listesinin en eskisi */
const YILSIZ_EN_ESKI = 1950;

/**
 * Çok sütunlu seçicinin verisi (sahip kararı, 14 Aralık 2026): her istek yalnızca bir sütunun seçeneklerini verir.
 * Sütundan önceki zorunlu seçimler (marka; modelden sonra model; yıldan sonra yıl) verilmeden sonraki sütun
 * istenemez: katalog tek istekte toplu alınamaz. Yalnızca son yüklenen dosyadaki araçlar (`in_latest`).
 */
@Injectable()
export class KatalogSecimService {
  constructor(@Inject(PRISMA) private readonly db: Db) {}

  async secenekler(sutun: KatalogSutunu, s: SecimSuzgeci): Promise<KatalogSecenek[]> {
    const sira = KATALOG_SUTUNLARI.indexOf(sutun);
    if (sira >= 1 && !s.marka) throw new BadRequestException('Önce marka seçilmeli');
    // Seviyeli dosyada yalnızca markası olan araç var (ör. kickscooter markası): o markada model sorulmaz
    if (sira >= 2 && !s.model && (await this.modeliVar(s.kategori, s.marka as string)))
      throw new BadRequestException('Önce model seçilmeli');
    if (sira >= 3 && !s.yil && !YILSIZ_KATALOGLAR.includes(s.kategori))
      throw new BadRequestException('Önce yıl seçilmeli');

    // Sütunun kendisi ve sonrakiler süzgeç olarak uygulanmaz (yıl sütunu bütün yılları gösterir)
    const once = (k: KatalogSutunu) => KATALOG_SUTUNLARI.indexOf(k) < sira;
    const kosul: Prisma.Sql[] = [Prisma.sql`v.in_latest`, Prisma.sql`${s.kategori} = ANY(v.categories)`];
    if (s.marka && once('marka')) kosul.push(Prisma.sql`m.key = ${s.marka}`);
    if (s.model && once('model')) kosul.push(Prisma.sql`sr.key = ${s.model}`);
    // Yılı olmayan araç (seviyeli dosya: motosiklet, traktör …) her yılda seçilebilir
    if (s.yil && once('yil'))
      kosul.push(
        Prisma.sql`(cardinality(v.years) = 0 OR EXISTS (SELECT 1 FROM unnest(v.years) y WHERE y BETWEEN ${s.yil[0]} AND ${s.yil[1]}))`,
      );
    if (s.yakit && once('yakit')) kosul.push(Prisma.sql`v.fuel = ${s.yakit}`);
    if (s.kasa && once('kasa')) kosul.push(Prisma.sql`v.kasa = ${s.kasa}`);
    if (s.motor && once('motor')) kosul.push(Prisma.sql`mo.key = ${s.motor}`);
    if (s.versiyon && once('versiyon')) kosul.push(Prisma.sql`t.key = ${s.versiyon}`);
    const where = Prisma.join(kosul, ' AND ');
    const from = Prisma.sql`catalog_variants v
      JOIN catalog_makes m ON m.id = v.make_id
      LEFT JOIN catalog_series sr ON sr.id = v.series_id
      LEFT JOIN catalog_models mo ON mo.id = v.model_id
      LEFT JOIN catalog_trims t ON t.id = v.trim_id`;

    const adli = async (deger: Prisma.Sql, ad: Prisma.Sql) => {
      const rows = await this.db.$queryRaw<{ deger: string | null; ad: string | null }[]>`
        SELECT DISTINCT ${deger} AS deger, ${ad} AS ad FROM ${from} WHERE ${where}`;
      return rows
        .filter((r): r is { deger: string; ad: string } => !!r.deger && !!r.ad)
        .sort((a, b) => trCompare(a.ad, b.ad));
    };
    switch (sutun) {
      case 'marka':
        return adli(Prisma.sql`m.key`, Prisma.sql`m.name`);
      case 'model':
        return adli(Prisma.sql`sr.key`, Prisma.sql`sr.name`);
      case 'yil': {
        // Dosyada yılı olmayan araçta (seviyeli dosya) yıl listesi bu yıldan 1950'ye; yıl talebin ölçütüdür
        const [y] = await this.db.$queryRaw<{ yillar: number[] | null; yilsiz: boolean }[]>`
          SELECT array_agg(DISTINCT y.y ORDER BY y.y DESC) FILTER (WHERE y.y IS NOT NULL) AS yillar,
            bool_or(cardinality(v.years) = 0) AS yilsiz
          FROM ${from} LEFT JOIN LATERAL unnest(v.years) y(y) ON true WHERE ${where}`;
        const yillar = new Set(y?.yillar ?? []);
        if (y?.yilsiz) for (let n = new Date().getFullYear() + 1; n >= YILSIZ_EN_ESKI; n--) yillar.add(n);
        return [...yillar].sort((a, b) => b - a).map((n) => ({ deger: String(n), ad: String(n) }));
      }
      case 'yakit': {
        const rows = await adli(Prisma.sql`v.fuel`, Prisma.sql`v.fuel_name`);
        const yer = (d: string) => (YAKIT_SIRASI.includes(d) ? YAKIT_SIRASI.indexOf(d) : YAKIT_SIRASI.length);
        return rows.sort((a, b) => yer(a.deger) - yer(b.deger) || trCompare(a.ad, b.ad));
      }
      case 'kasa': {
        // Kasa tipi (şemanın `kasaTipi` seçeneği) tekse verilir: sihirbaz soruyu sormadan yazar
        const rows = await this.db.$queryRaw<{ ad: string; tipler: (string | null)[] }[]>`
          SELECT v.kasa AS ad, array_agg(DISTINCT v.body) AS tipler
          FROM ${from} WHERE ${where} AND v.kasa IS NOT NULL GROUP BY v.kasa`;
        return rows
          .map((r) => {
            const tip = r.tipler.filter((x): x is string => !!x);
            return { deger: r.ad, ad: r.ad, ...(tip.length === 1 ? { tip: tip[0] } : {}) };
          })
          .sort((a, b) => trCompare(a.ad, b.ad));
      }
      case 'motor':
        return adli(Prisma.sql`mo.key`, Prisma.sql`mo.name`);
      case 'versiyon':
        return adli(Prisma.sql`t.key`, Prisma.sql`t.name`);
      case 'arac': {
        // Aynı adlı araçlar tek seçenektir; farklı güç ya da üretim yılları altta yazılır
        const rows = await this.db.$queryRaw<
          { ad: string; vitesler: (string | null)[]; detaylar: (string | null)[] }[]
        >`
          SELECT v.raw_name AS ad, array_agg(DISTINCT v.gearbox) AS vitesler, array_agg(DISTINCT v.detail) AS detaylar
          FROM ${from} WHERE ${where} AND v.raw_name IS NOT NULL GROUP BY v.raw_name`;
        return rows
          .map((r) => {
            const vites = r.vitesler.filter((x): x is string => !!x);
            const alt = r.detaylar.filter((x): x is string => !!x).sort();
            return {
              deger: r.ad,
              ad: r.ad,
              ...(alt.length ? { alt: alt.join(' / ') } : {}),
              ...(vites.length === 1 ? { vites: vites[0] } : {}),
            };
          })
          .sort((a, b) => trCompare(a.ad, b.ad));
      }
    }
  }

  /** Markanın bu katalogda modeli olan aracı var mı */
  private async modeliVar(kategori: string, marka: string) {
    const r = await this.db.$queryRaw<{ var: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM catalog_variants v JOIN catalog_makes m ON m.id = v.make_id
        WHERE v.in_latest AND ${kategori} = ANY(v.categories) AND m.key = ${marka} AND v.series_id IS NOT NULL) AS var`;
    return Boolean(r[0]?.var);
  }

  /** Seçilen anahtarların adları (talep başlığı, taslağa dönüş, talep sayfası) */
  async adlar(k: {
    marka?: string | null;
    model?: string | null;
    motor?: string | null;
    versiyon?: string | null;
  }) {
    const [m, s, mo, t] = await Promise.all([
      k.marka ? this.db.catalogMake.findUnique({ where: { key: k.marka }, select: { name: true } }) : null,
      k.model ? this.db.catalogSeries.findUnique({ where: { key: k.model }, select: { name: true } }) : null,
      k.motor ? this.db.catalogModel.findUnique({ where: { key: k.motor }, select: { name: true } }) : null,
      k.versiyon
        ? this.db.catalogTrim.findUnique({ where: { key: k.versiyon }, select: { name: true } })
        : null,
    ]);
    return {
      marka: m?.name ?? null,
      model: s?.name ?? null,
      motor: mo?.name ?? null,
      versiyon: t?.name ?? null,
    };
  }

  /** Kategorinin dosyası yüklendi mi (yüklenmediyse marka ve model elle yazılır) */
  async katalogVar(kategori: string) {
    const r = await this.db.$queryRaw<{ var: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM catalog_variants WHERE in_latest AND ${kategori} = ANY(categories)) AS var`;
    return Boolean(r[0]?.var);
  }
}
