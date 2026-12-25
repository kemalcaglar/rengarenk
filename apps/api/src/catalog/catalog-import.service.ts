import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  anahtarParcasi,
  SAHIP_PARSER,
  SahipDosyaHatasi,
  type SahipOkuma,
  type SahipTipi,
  sahipDosyasiOku,
} from '@rengarenk/catalog';
import { Prisma, uuidv7 } from '@rengarenk/db';
import { AuditService } from '../audit/audit.service.js';
import { type Db, PRISMA, type Tx } from '../database/prisma.js';
import { OutboxService } from '../outbox/outbox.service.js';

export const SAHIP = 'sahip';

export interface DosyaMeta {
  dosyaAdi?: string;
  /** elle (konsol) | komut (sunucuda komut satırı) */
  trigger: 'elle' | 'komut';
  staffId?: string;
  ip?: string;
}

export interface DosyaSonucu {
  id: string;
  durum: 'APPLIED' | 'SKIPPED' | 'FAILED';
  /** Dosyadaki katalog anahtarları */
  kategoriler?: string[];
  /** Katalog olarak yüklenmeyen kategorilerin satır sayısı */
  atlanan?: Record<string, number>;
  ozet?: {
    satir: number;
    ayniSatir: number;
    hataliSatir: number;
    tip: number;
    marka: number;
    model: number;
    yeni: number;
    dosyadanDusen: number;
  };
  hatalar?: { satir: number; neden: string }[];
  hata?: string;
}

/** Bir üst kaydın altındaki adlar ve anahtarlar: aynı ad aynı anahtarı alır, ayrı adlar ayrı anahtar */
class Anahtarlar {
  private readonly adla = new Map<string, string>();
  private readonly kullanilan = new Set<string>();
  constructor(mevcut: readonly { key: string; ad: string; ust: string }[]) {
    for (const m of mevcut) {
      this.adla.set(`${m.ust}\u0001${m.ad}`, m.key);
      this.kullanilan.add(m.key);
    }
  }
  /** Anahtar ve yeni mi */
  al(ust: string, ad: string): [string, boolean] {
    const k = `${ust}\u0001${ad}`;
    const var_ = this.adla.get(k);
    if (var_) return [var_, false];
    const taban = `${ust ? `${ust}/` : ''}${anahtarParcasi(ad) || 'x'}`;
    let key = taban;
    for (let n = 2; this.kullanilan.has(key); n++) key = `${taban}-${n}`;
    this.adla.set(k, key);
    this.kullanilan.add(key);
    return [key, true];
  }
}

const ustu = (key: string) => key.slice(0, key.lastIndexOf('/'));

/**
 * Katalog dosyasının içe aktarılması (sahip kararı, 14 Aralık 2026; docs/KATALOG-YENI.md). Dosya bir kategorinin bütün
 * verisidir: dosyadaki araçlar yazılır, o kategoride dosyada olmayan araçlar silinmez, `in_latest = false` olup
 * seçicide görünmez. Marka, model, motor ve versiyon anahtarları adla eşleşir (aynı ad, aynı anahtar): talepler,
 * portföy ve elle girilen teknik bilgiler yeni dosyadan sonra da aynı kayda bağlı kalır. Tek veritabanı işlemi; içe
 * aktarma kaydı, işlem kaydı ve olay aynı işlemde (kural 5). Aynı dosya ikinci kez uygulanmaz.
 */
@Injectable()
export class CatalogImportService {
  constructor(
    @Inject(PRISMA) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async dosyaYukle(dosya: Uint8Array, meta: DosyaMeta): Promise<DosyaSonucu> {
    const sha256 = createHash('sha256').update(dosya).digest('hex');
    let okuma: SahipOkuma;
    try {
      okuma = sahipDosyasiOku(new TextDecoder('utf-8', { fatal: true }).decode(dosya));
    } catch (e) {
      const hata =
        e instanceof SahipDosyaHatasi
          ? e.message
          : e instanceof TypeError
            ? 'Dosya UTF-8 değil (Excel\'de "CSV UTF-8" olarak kaydet)'
            : (e as Error).message;
      return this.kaydet('FAILED', meta, sha256, null, {}, hata);
    }
    const surum = `${new Date().toISOString().slice(0, 10)}-${sha256.slice(0, 8)}`;
    const id = uuidv7();
    try {
      const sonuc = await this.db.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`katalog:${SAHIP}`}))`;
          const ayni = await tx.catalogImport.findFirst({
            where: {
              sourceKey: SAHIP,
              sha256,
              status: 'APPLIED',
              stats: { path: ['parser'], equals: SAHIP_PARSER },
            },
            select: { id: true },
          });
          if (ayni) return { atlandi: ayni.id } as const;
          const yazim = await this.yaz(tx, okuma, surum);
          const ozet = {
            satir: okuma.satir,
            ayniSatir: okuma.ayniSatir,
            hataliSatir: okuma.hatalar.length,
            tip: okuma.tipler.length,
            marka: okuma.markalar,
            model: okuma.modeller,
            ...yazim,
          };
          await tx.catalogImport.create({
            data: {
              id,
              sourceKey: SAHIP,
              version: surum,
              fileName: meta.dosyaAdi ?? null,
              sha256,
              trigger: meta.trigger,
              status: 'APPLIED',
              stats: {
                ...ozet,
                kategoriler: okuma.kategoriler,
                atlanan: okuma.atlanan,
                parser: SAHIP_PARSER,
              },
              quality: { hatalar: okuma.hatalar.slice(0, 200) } as Prisma.InputJsonValue,
              createdBy: meta.staffId ?? null,
            },
          });
          await tx.catalogSource.update({
            where: { key: SAHIP },
            data: {
              lastSuccessAt: new Date(),
              lastCheckedAt: new Date(),
              lastVersion: surum,
              lastFileName: meta.dosyaAdi ?? null,
              lastError: null,
            },
          });
          await this.audit.record(
            {
              actorType: meta.staffId ? 'STAFF' : 'SYSTEM',
              actorId: meta.staffId ?? null,
              action: 'katalog_dosyasi_yuklendi',
              entityType: 'catalog_import',
              entityId: id,
              after: {
                kategoriler: okuma.kategoriler,
                surum,
                tip: ozet.tip,
                yeni: ozet.yeni,
                dusen: ozet.dosyadanDusen,
              },
              ip: meta.ip,
            },
            tx,
          );
          await this.outbox.add(tx, 'katalog.guncellendi', {
            importId: id,
            source: SAHIP,
            categories: okuma.kategoriler,
            version: surum,
            added: ozet.yeni,
            missing: ozet.dosyadanDusen,
          });
          return { ozet } as const;
        },
        { timeout: 600_000, maxWait: 60_000 },
      );
      if ('atlandi' in sonuc) {
        return this.kaydet('SKIPPED', meta, sha256, surum, { neden: 'ayni_dosya', onceki: sonuc.atlandi });
      }
      return {
        id,
        durum: 'APPLIED',
        kategoriler: okuma.kategoriler,
        atlanan: okuma.atlanan,
        ozet: sonuc.ozet,
        hatalar: okuma.hatalar.slice(0, 50),
      };
    } catch (e) {
      return this.kaydet(
        'FAILED',
        meta,
        sha256,
        surum,
        { kategoriler: okuma.kategoriler },
        (e as Error).message,
      );
    }
  }

  /** Marka, model, motor, versiyon ve araçları yazar; dosyada olmayan araçlar son sürümden düşer */
  private async yaz(tx: Tx, o: SahipOkuma, surum: string) {
    const makes = await tx.catalogMake.findMany({ select: { id: true, key: true, name: true } });
    const series = await tx.catalogSeries.findMany({ select: { id: true, key: true, name: true } });
    const models = await tx.catalogModel.findMany({ select: { id: true, key: true, name: true } });
    const trims = await tx.catalogTrim.findMany({ select: { id: true, key: true, name: true } });
    const ust = (rows: { key: string; name: string }[], koklu = false) =>
      rows.map((r) => ({ key: r.key, ad: r.name, ust: koklu ? '' : ustu(r.key) }));
    const mA = new Anahtarlar(ust(makes, true));
    const sA = new Anahtarlar(ust(series));
    const moA = new Anahtarlar(ust(models));
    const tA = new Anahtarlar(ust(trims));

    // Yeni kayıtlar: anahtar → ad (ve üst anahtar)
    const yeniMarka = new Map<string, string>();
    const yeniSeri = new Map<string, { ad: string; marka: string; kategoriler: string[] }>();
    const yeniMotor = new Map<string, { ad: string; marka: string; seri: string }>();
    const yeniVersiyon = new Map<string, { ad: string; marka: string; seri: string }>();
    /** Katalog anahtarı → o anahtardaki modeller (bir model birden çok kategoride olabilir) */
    const seriler = new Map<string, Set<string>>();
    const satirlar = o.tipler.map((t: SahipTipi) => {
      const [mk, ym] = mA.al('', t.marka);
      if (ym) yeniMarka.set(mk, t.marka);
      if (!t.model) return { t, mk, sk: null, mok: null, tk: null };
      const [sk, ys] = sA.al(mk, t.model);
      if (ys) yeniSeri.set(sk, { ad: t.model, marka: mk, kategoriler: t.kategoriler });
      for (const k of t.kategoriler) {
        const x = seriler.get(k) ?? new Set<string>();
        x.add(sk);
        seriler.set(k, x);
      }
      let mok: string | null = null;
      let tk: string | null = null;
      if (t.motor) {
        const [k, y] = moA.al(sk, t.motor);
        if (y) yeniMotor.set(k, { ad: t.motor, marka: mk, seri: sk });
        mok = k;
        if (t.versiyon) {
          const [k2, y2] = tA.al(k, t.versiyon);
          if (y2) yeniVersiyon.set(k2, { ad: t.versiyon, marka: mk, seri: sk });
          tk = k2;
        }
      }
      return { t, mk, sk, mok, tk };
    });

    const parcala = <T>(xs: T[], n = 1000) =>
      Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
    for (const p of parcala([...yeniMarka])) {
      await tx.$executeRaw`INSERT INTO catalog_makes (id, key, name) VALUES ${Prisma.join(
        p.map(([k, ad]) => Prisma.sql`(${uuidv7()}::uuid, ${k}, ${ad})`),
      )}`;
    }
    const idler = async (tablo: string, keys: string[]) => {
      const m = new Map<string, string>();
      for (const p of parcala(keys, 5000)) {
        const rows = await tx.$queryRawUnsafe<{ id: string; key: string }[]>(
          `SELECT id, key FROM ${tablo} WHERE key = ANY($1::text[])`,
          p,
        );
        for (const r of rows) m.set(r.key, r.id);
      }
      return m;
    };
    const makeId = await idler('catalog_makes', [...new Set(satirlar.map((s) => s.mk))]);
    for (const p of parcala([...yeniSeri])) {
      await tx.$executeRaw`INSERT INTO catalog_series (id, key, make_id, name, categories) VALUES ${Prisma.join(
        p.map(
          ([k, s]) =>
            Prisma.sql`(${uuidv7()}::uuid, ${k}, ${makeId.get(s.marka)}::uuid, ${s.ad}, ${s.kategoriler}::text[])`,
        ),
      )}`;
    }
    // Var olan modellere kategori eklenir (bir model birden çok kategoride olabilir: otomobil ve hasarlı otomobil)
    for (const [k, keys] of seriler) {
      await tx.$executeRaw`
        UPDATE catalog_series SET categories = array_append(categories, ${k})
        WHERE key = ANY(${[...keys]}::text[]) AND NOT (${k} = ANY(categories))`;
    }
    const seriesId = await idler('catalog_series', [
      ...new Set([...seriler.values()].flatMap((x) => [...x])),
    ]);
    for (const p of parcala([...yeniMotor])) {
      await tx.$executeRaw`INSERT INTO catalog_models (id, key, make_id, series_id, name) VALUES ${Prisma.join(
        p.map(
          ([k, m]) =>
            Prisma.sql`(${uuidv7()}::uuid, ${k}, ${makeId.get(m.marka)}::uuid, ${seriesId.get(m.seri)}::uuid, ${m.ad})`,
        ),
      )}`;
    }
    for (const p of parcala([...yeniVersiyon])) {
      await tx.$executeRaw`INSERT INTO catalog_trims (id, key, make_id, series_id, name) VALUES ${Prisma.join(
        p.map(
          ([k, m]) =>
            Prisma.sql`(${uuidv7()}::uuid, ${k}, ${makeId.get(m.marka)}::uuid, ${seriesId.get(m.seri)}::uuid, ${m.ad})`,
        ),
      )}`;
    }
    const modelId = await idler('catalog_models', [
      ...new Set(satirlar.flatMap((s) => (s.mok ? [s.mok] : []))),
    ]);
    const trimId = await idler('catalog_trims', [...new Set(satirlar.flatMap((s) => (s.tk ? [s.tk] : [])))]);

    let yeni = 0;
    for (const p of parcala(satirlar, 500)) {
      const r = await tx.$queryRaw<{ yeni: boolean }[]>`
        INSERT INTO catalog_variants (id, source, source_key, make_id, series_id, model_id, trim_id, categories, kasa,
          body, body_name, fuel, fuel_name, gearbox, gearbox_name, power_hp, engine_cc, production, production_start,
          production_end, detail, years, raw_name, in_latest, first_version, last_version, updated_at)
        VALUES ${Prisma.join(
          p.map(
            ({ t, mk, sk, mok, tk }) => Prisma.sql`(${uuidv7()}::uuid, ${SAHIP}, ${t.kimlik},
              ${makeId.get(mk)}::uuid, ${sk ? seriesId.get(sk) : null}::uuid, ${mok ? modelId.get(mok) : null}::uuid,
              ${tk ? trimId.get(tk) : null}::uuid, ${t.kategoriler}::text[], ${t.kasa}, ${t.kasaTipi}, ${t.kasaTipiAd},
              ${t.yakit}, ${t.yakitAd}, ${t.vites}, ${t.vitesAd}, ${t.gucHp}::int, ${t.hacimCc}::int, ${t.uretimAd},
              ${t.uretimBas}::int, ${t.uretimSon}::int, ${t.detay}, ${t.yillar}::int[], ${t.arac}, true, ${surum},
              ${surum}, now())`,
          ),
        )}
        ON CONFLICT (source, source_key) DO UPDATE SET make_id = EXCLUDED.make_id, series_id = EXCLUDED.series_id,
          model_id = EXCLUDED.model_id, trim_id = EXCLUDED.trim_id, years = EXCLUDED.years, in_latest = true,
          last_version = EXCLUDED.last_version, updated_at = now()
        RETURNING (xmax = 0) AS yeni`;
      yeni += r.filter((x) => x.yeni).length;
    }
    const dosyadanDusen = await tx.$executeRaw`
      UPDATE catalog_variants SET in_latest = false, updated_at = now()
      WHERE source = ${SAHIP} AND categories[1] = ANY(${o.kategoriler}::text[]) AND in_latest
        AND last_version <> ${surum}`;
    return { yeni, dosyadanDusen };
  }

  private async kaydet(
    durum: 'SKIPPED' | 'FAILED',
    meta: DosyaMeta,
    sha256: string,
    surum: string | null,
    stats: Record<string, unknown>,
    hata?: string,
  ): Promise<DosyaSonucu> {
    const id = uuidv7();
    await this.db.catalogImport.create({
      data: {
        id,
        sourceKey: SAHIP,
        version: surum,
        fileName: meta.dosyaAdi ?? null,
        sha256,
        trigger: meta.trigger,
        status: durum,
        stats: { ...stats, parser: SAHIP_PARSER } as Prisma.InputJsonValue,
        error: hata ?? null,
        createdBy: meta.staffId ?? null,
      },
    });
    if (durum === 'FAILED') {
      await this.db.catalogSource.update({
        where: { key: SAHIP },
        data: { lastCheckedAt: new Date(), lastError: hata ?? null },
      });
    }
    return { id, durum, ...(hata ? { hata } : {}) };
  }

  /** Konsoldaki "Katalog dosyası" sayfası: son yüklemeler ve kategori başına özet */
  async durum() {
    const [yuklemeler, kategoriler] = await Promise.all([
      this.db.catalogImport.findMany({
        where: { sourceKey: SAHIP },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          version: true,
          fileName: true,
          trigger: true,
          status: true,
          stats: true,
          quality: true,
          error: true,
          createdAt: true,
        },
      }),
      this.db.$queryRaw<{ kategori: string; tip: bigint; marka: bigint; model: bigint }[]>`
        SELECT categories[1] AS kategori, count(*) AS tip, count(DISTINCT make_id) AS marka,
          count(DISTINCT series_id) AS model
        FROM catalog_variants WHERE in_latest GROUP BY 1 ORDER BY 1`,
    ]);
    return {
      yuklemeler,
      kategoriler: kategoriler.map((k) => ({
        kategori: k.kategori,
        tip: Number(k.tip),
        marka: Number(k.marka),
        model: Number(k.model),
      })),
    };
  }
}
