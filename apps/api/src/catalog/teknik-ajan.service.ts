import { Inject, Injectable, Logger } from '@nestjs/common';
import { type Prisma, uuidv7 } from '@rengarenk/db';
import {
  TEKNIK_ALANLARI,
  TEKNIK_SATIR_ANAHTARLARI,
  TEKNIK_SATIRLAR,
  type TeknikDuzeltme,
  type TeknikOzet,
  tipSecimeUyar,
} from '@rengarenk/shared';
import { AgentService } from '../agent/agent.service.js';
import { AiGateway } from '../ai/ai-gateway.service.js';
import type { ArastirmaKaynagi } from '../ai/arastirma.provider.js';
import { ajanAktor } from '../approvals/agent-actor.js';
import { type Db, PRISMA } from '../database/prisma.js';
import { alternatifAraligi } from '../demands/teknik-aralik.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { dogrula, TeknikDuzeltmeService } from './teknik-duzeltme.service.js';

/** İstem sürümü: istem ya da kurallar değişince artır */
export const TEKNIK_KONTROL_ISTEM = 'teknik-kontrol-v1';
/** Bir talepten en çok bu kadar araç kontrole girer */
const TALEP_BASINA = 8;
/** Günde en çok bu kadar yeni kontrol (bütçe koruması) */
export const GUNLUK_KONTROL = 100;
/** Bu güvenin altında düzeltme yazılmaz */
const ESIK = 0.7;

const VITES_AD: Record<string, string> = {
  manuel: 'Manuel',
  otomatik: 'Otomatik',
  yari_otomatik: 'Yarı otomatik',
};

export interface KontrolDegisikligi {
  alan: string;
  ad: string;
  once: unknown;
  sonra: unknown;
}

/**
 * Ajanın teknik özellik kontrolü (sahip kararı, 7 Aralık 2026): talep yayına girince talebin araçları (motor sürümü,
 * paket, vites, yıllar) için kontrol satırı açılır; aynı araç ikinci kez kontrol edilmez. İşçi her satır için web
 * araştırması yapar (Nova Web Grounding; yalnızca araç adı gider), kaynakta açıkça yazan ve şimdikinden farklı değerleri
 * elle düzeltme kaydı olarak yazar (ajanın servis hesabıyla, işlemi ve kontrol satırı aynı veritabanı işleminde).
 * Kaynaksız ya da düşük güvenli yanıt yazılmaz. Konsol › Katalog › Teknik özellikler › Ajanın kontrolleri'nden geri
 * alınır. Durdurma: `ajan` anahtarı ya da Yapay zekâ › görevler'de "Teknik özellik kontrolü".
 */
@Injectable()
export class TeknikAjanService {
  private readonly log = new Logger(TeknikAjanService.name);

  constructor(
    @Inject(PRISMA) private readonly db: Db,
    private readonly ai: AiGateway,
    private readonly agent: AgentService,
    private readonly duzeltme: TeknikDuzeltmeService,
    private readonly outbox: OutboxService,
  ) {}

  private async acik() {
    return (
      this.ai.arastirmaVar && (await this.agent.calisiyor()) && (await this.ai.gorevAcik('teknik_kontrol'))
    );
  }

  /** Talep yayına girdi: araçları için (yoksa) kontrol satırı açar; açılan satır sayısı */
  async talepYayinlandi(demandId: string, simdi = new Date()): Promise<number> {
    if (!(await this.acik())) return 0;
    const d = await this.db.demand.findUnique({
      where: { id: demandId },
      select: { id: true, status: true, seriesKey: true, modelKey: true, data: true },
    });
    if (d?.status !== 'PUBLISHED' || !d.seriesKey) return 0;
    const series = await this.db.catalogSeries.findUnique({
      where: { key: d.seriesKey },
      select: { id: true, name: true, make: { select: { name: true } } },
    });
    if (!series) return 0;
    const model = d.modelKey
      ? await this.db.catalogModel.findUnique({ where: { key: d.modelKey }, select: { id: true } })
      : null;
    const sources = (
      await this.db.catalogSource.findMany({ where: { active: true }, select: { key: true } })
    ).map((x) => x.key);
    const gens = await this.db.catalogGeneration.findMany({
      where: { seriesId: series.id, source: { in: sources } },
      select: { key: true, code: true, facelift: true, startYear: true, endYear: true, source: true },
    });
    const yil = simdi.getFullYear();
    const veri = (d.data ?? {}) as { alternatifler?: Record<string, unknown>[] };
    const adaylar = new Map<
      string,
      {
        modelId: string;
        trimId: string | null;
        gearbox: string | null;
        aralik: [number, number] | null;
        title: string;
      }
    >();
    for (const a of veri.alternatifler ?? []) {
      const aralik = alternatifAraligi(gens, a, yil);
      const paketKeys = (a.paket as string[] | undefined) ?? [];
      const yillar = aralik
        ? Array.from({ length: Math.min(aralik[1] - aralik[0] + 1, 80) }, (_, i) => aralik[0] + i)
        : null;
      const tipler = await this.db.catalogVariant.findMany({
        where: {
          seriesId: series.id,
          source: { in: ['tsb', 'yerli'] },
          ...(model ? { modelId: model.id } : {}),
          ...(yillar ? { years: { hasSome: yillar } } : {}),
          ...(paketKeys.length ? { trim: { key: { in: paketKeys } } } : {}),
        },
        select: {
          fuel: true,
          gearbox: true,
          body: true,
          drive: true,
          model: { select: { id: true, name: true } },
          trim: { select: { id: true, name: true } },
        },
        take: 2000,
      });
      const vites = Array.isArray(a.vites) ? (a.vites as string[]) : null;
      for (const t of tipler) {
        if (!tipSecimeUyar(t, a)) continue;
        const gv = t.gearbox ?? (vites?.length === 1 ? (vites[0] as string) : null);
        // Paket seçilmediyse bütün paketler için tek kontrol; seçildiyse paket başına
        const trim = paketKeys.length ? t.trim : null;
        const key = [t.model.id, trim?.id ?? '*', gv ?? '*', aralik ? `${aralik[0]}-${aralik[1]}` : '*'].join(
          '|',
        );
        if (adaylar.has(key)) continue;
        adaylar.set(key, {
          modelId: t.model.id,
          trimId: trim?.id ?? null,
          gearbox: gv,
          aralik,
          title: [
            `${series.make.name} ${series.name} ${t.model.name}`,
            trim?.name ?? 'Bütün paketler',
            gv ? (VITES_AD[gv] ?? gv) : 'Vites belirtilmemiş',
            aralik
              ? aralik[0] === aralik[1]
                ? `${aralik[0]}`
                : `${aralik[0]}–${aralik[1]}`
              : 'Bütün yıllar',
          ].join(' · '),
        });
      }
    }
    if (!adaylar.size) return 0;
    const gun = new Date(simdi.getTime() - 24 * 3_600_000);
    const bugun = await this.db.catalogSpecCheck.count({ where: { createdAt: { gte: gun } } });
    const kalan = Math.max(0, Math.min(TALEP_BASINA, GUNLUK_KONTROL - bugun));
    if (!kalan) return 0;
    const yeni = [...adaylar.entries()].slice(0, kalan);
    return this.db.$transaction(async (tx) => {
      const acilan = await tx.catalogSpecCheck.createManyAndReturn({
        data: yeni.map(([key, c]) => ({
          id: uuidv7(),
          key,
          modelId: c.modelId,
          trimId: c.trimId,
          gearbox: c.gearbox,
          yearFrom: c.aralik?.[0] ?? null,
          yearTo: c.aralik?.[1] ?? null,
          title: c.title.slice(0, 300),
          demandId: d.id,
        })),
        skipDuplicates: true,
        select: { id: true },
      });
      for (const c of acilan) await this.outbox.add(tx, 'katalog.teknik_kontrol', { checkId: c.id });
      return acilan.length;
    });
  }

  /** Bir kontrol satırını işler (işçi): araştırır, gerekirse düzeltme yazar; sonuç durumu */
  async kontrolEt(checkId: string): Promise<string> {
    const c = await this.db.catalogSpecCheck.findUnique({ where: { id: checkId } });
    if (c?.status !== 'bekliyor') return 'islem_yok';
    if (!(await this.acik())) return 'kapali';
    const aralik: [number, number] | null = c.yearFrom && c.yearTo ? [c.yearFrom, c.yearTo] : null;
    const bitir = (status: string, note: string, ek: Prisma.CatalogSpecCheckUpdateInput = {}) =>
      this.db.catalogSpecCheck.update({
        where: { id: c.id },
        data: { status, note: note.slice(0, 500), checkedAt: new Date(), attempts: { increment: 1 }, ...ek },
      });
    let mevcut: TeknikOzet | null;
    let tipler: string[];
    try {
      const m = await this.duzeltme.model(c.modelId, aralik, c.trimId, c.gearbox);
      mevcut = m.sonuc;
      tipler = m.tipler.map((t) => t.ad).slice(0, 12);
    } catch (e) {
      await bitir('yapilamadi', `Araç katalogda bulunamadı: ${(e as Error).message}`);
      return 'yapilamadi';
    }
    const r = await this.ai.arastir({
      task: 'teknik_kontrol',
      promptVersion: TEKNIK_KONTROL_ISTEM,
      system: SISTEM,
      prompt: istem(c.title, tipler, mevcut),
      maxOutputTokens: 2048,
    });
    if (r.durum !== 'tamam') {
      const neden: Record<string, string> = {
        yok: 'Web araştırması ayarlı değil',
        kapali: 'Görev kapalı',
        butce: 'Aylık yapay zekâ bütçesi doldu',
        hata: 'Araştırma başarısız oldu',
      };
      await bitir('yapilamadi', neden[r.durum] ?? r.durum);
      return 'yapilamadi';
    }
    const kaynaklar = r.kaynaklar.slice(0, 10);
    const y = yanitOku(r.text);
    if (!y) {
      await bitir('yapilamadi', 'Yanıt okunamadı', {
        sources: kaynaklar as unknown as Prisma.InputJsonValue,
      });
      return 'yapilamadi';
    }
    if (!kaynaklar.length || y.guven < ESIK) {
      await bitir(
        'bulunamadi',
        !kaynaklar.length
          ? 'Kaynak bulunamadı; değer yazılmadı'
          : `Güven düşük (${y.guven}); değer yazılmadı`,
        { sources: kaynaklar as unknown as Prisma.InputJsonValue },
      );
      return 'bulunamadi';
    }
    const { degerler, degisiklikler } = farklar(y.degerler, mevcut);
    const gizli = y.gizle.filter((k) => TEKNIK_SATIR_ANAHTARLARI.has(k) && satirDolu(k, mevcut));
    for (const k of gizli)
      degisiklikler.push({
        alan: k,
        ad: TEKNIK_SATIRLAR.find((t) => t.key === k)?.etiket ?? k,
        once: TEKNIK_SATIRLAR.find((t) => t.key === k)?.deger(mevcut as TeknikOzet) ?? null,
        sonra: 'gizlendi',
      });
    const not = y.aciklama ? y.aciklama.slice(0, 400) : 'Kaynaklarla aynı';
    if (!degisiklikler.length) {
      await bitir('dogru', not, { sources: kaynaklar as unknown as Prisma.InputJsonValue });
      return 'dogru';
    }
    const ajan = await ajanAktor(this.db);
    try {
      await this.duzeltme.ekle(
        c.modelId,
        {
          yilBas: c.yearFrom,
          yilSon: c.yearTo,
          paket: c.trimId,
          vites: c.gearbox,
          degerler,
          gizli,
          not: `Ajan · web araştırması: ${kaynaklar
            .map((k) => k.alan ?? k.url)
            .slice(0, 4)
            .join(', ')}`.slice(0, 500),
        },
        ajan.staff.id,
        undefined,
        async (tx, overrideId) => {
          await this.agent.kaydet(tx, {
            kind: 'teknik_duzeltme',
            title: `Teknik özellik düzeltildi: ${c.title}`.slice(0, 200),
            reason: `${degisiklikler.map((x) => x.ad).join(', ')} · ${not}`.slice(0, 500),
            confidence: String(y.guven),
            entityType: 'catalog_spec_override',
            entityId: overrideId,
            undo: { overrideId, checkId: c.id },
          });
          await tx.catalogSpecCheck.update({
            where: { id: c.id },
            data: {
              status: 'duzeltildi',
              note: not,
              changes: degisiklikler as unknown as Prisma.InputJsonValue,
              sources: kaynaklar as unknown as Prisma.InputJsonValue,
              overrideId,
              checkedAt: new Date(),
              attempts: { increment: 1 },
            },
          });
        },
      );
    } catch (e) {
      this.log.warn(`teknik kontrol yazılamadı (${c.id}): ${(e as Error).message}`);
      await bitir('yapilamadi', `Düzeltme yazılamadı: ${(e as Error).message}`, {
        changes: degisiklikler as unknown as Prisma.InputJsonValue,
        sources: kaynaklar as unknown as Prisma.InputJsonValue,
      });
      return 'yapilamadi';
    }
    return 'duzeltildi';
  }

  // ── Konsol ──────────────────────────────────────────────

  async liste(durum?: string) {
    const satirlar = await this.db.catalogSpecCheck.findMany({
      where: durum ? { status: durum } : {},
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const sayim = await this.db.catalogSpecCheck.groupBy({ by: ['status'], _count: { _all: true } });
    return {
      sayim: Object.fromEntries(sayim.map((s) => [s.status, s._count._all])),
      kontroller: satirlar.map((s) => ({
        id: s.id,
        arac: s.title,
        durum: s.status,
        not: s.note,
        degisiklikler: (s.changes ?? []) as unknown as KontrolDegisikligi[],
        kaynaklar: (s.sources ?? []) as unknown as ArastirmaKaynagi[],
        modelId: s.modelId,
        yillar: s.yearFrom && s.yearTo ? [s.yearFrom, s.yearTo] : null,
        duzeltme: s.overrideId,
        acildi: s.createdAt,
        kontrolEdildi: s.checkedAt,
      })),
    };
  }

  /** Yapılamayan ya da bulunamayan kontrolü yeniden kuyruğa alır */
  async yeniden(id: string) {
    return this.db.$transaction(async (tx) => {
      const n = await tx.catalogSpecCheck.updateMany({
        where: { id, status: { in: ['yapilamadi', 'bulunamadi'] } },
        data: { status: 'bekliyor', note: null },
      });
      if (n.count) await this.outbox.add(tx, 'katalog.teknik_kontrol', { checkId: id });
      return { yeniden: n.count === 1 };
    });
  }

  /** Düzeltmeyi geri alır: ajanın işlemi üzerinden (yetki ve işlem kaydı orada) */
  async geriAlEylemi(id: string) {
    const c = await this.db.catalogSpecCheck.findUnique({
      where: { id },
      select: { overrideId: true, status: true },
    });
    if (c?.status !== 'duzeltildi' || !c.overrideId) return null;
    const a = await this.db.agentAction.findFirst({
      where: { kind: 'teknik_duzeltme', entityId: c.overrideId, undoneAt: null },
      select: { id: true },
    });
    return a?.id ?? null;
  }
}

const SISTEM = [
  "Sen Rengarenksite'nin araç kataloğu editörüsün. Türkiye'de satılan bir aracın teknik özelliklerini internette araştır.",
  'Önce üreticinin ya da distribütörün Türkiye sitesine, fiyat listesine ve teknik broşürüne bak; sonra güvenilir',
  'Türk otomobil sitelerine. Türkiye verisi yoksa üreticinin Avrupa verisini kullanabilirsin.',
  'Yalnızca kaynakta bu motor, paket ve vites için açıkça yazan değerleri yaz; tahmin etme, benzer motordan aktarma.',
  'Yanıtın yalnızca tek bir JSON nesnesi olsun; açıklama metni ekleme.',
].join(' ');

/** Alanların açıklaması: anahtar, ad, birim ve biçim */
const ALAN_LISTESI = TEKNIK_ALANLARI.map((a) => {
  const bicim =
    a.tur === 'aralik'
      ? '[en az, en çok] sayı'
      : a.tur === 'secim'
        ? `liste, değerler: ${(a.secenekler ?? []).map(([k]) => k).join(', ')}`
        : a.key === 'vitesler'
          ? 'liste, "otomatik:7" gibi (tür:vites sayısı)'
          : 'metin listesi';
  return `- ${a.key}: ${a.ad}${a.birim ? ` (${a.birim})` : ''} · ${bicim}`;
}).join('\n');

function istem(arac: string, tipler: string[], mevcut: TeknikOzet | null) {
  const simdiki: Record<string, unknown> = {};
  if (mevcut)
    for (const a of TEKNIK_ALANLARI) {
      const v = (mevcut as unknown as Record<string, unknown>)[a.key];
      if (v !== null && v !== undefined && !(Array.isArray(v) && !v.length)) simdiki[a.key] = v;
    }
  return [
    `Araç: ${arac}`,
    tipler.length ? `Türkiye sigorta listesindeki tip adları: ${tipler.join(' | ')}` : '',
    '',
    `Sitemizde şu an gösterilen değerler (JSON): ${JSON.stringify(simdiki)}`,
    '',
    'Alanlar:',
    ALAN_LISTESI,
    '',
    'Görev: Gösterilen değerlerden yanlış olanları ve eksik olanları kaynaklarla bul.',
    'Yanıt biçimi:',
    '{"degerler": {"<alan>": <değer>}, "gizle": ["<alan>"], "aciklama": "<kısa Türkçe not>", "guven": <0 ile 1 arası>}',
    '- degerler: yalnızca yanlış ya da eksik olup kaynakta açıkça yazan alanlar; doğru olanları yazma.',
    '- gizle: bu araçta hiç olmayan ama sitede gösterilen alanlar (ör. benzinli araçta batarya ya da menzil).',
    '- guven: kaynakların bu araçla (motor, paket, vites, yıllar) birebir örtüşme düzeyi.',
  ]
    .filter((x, i, l) => x !== '' || l[i - 1] !== '')
    .join('\n');
}

/** Yanıttaki JSON nesnesini okur; okunamazsa null */
export function yanitOku(
  text: string,
): { degerler: Record<string, unknown>; gizle: string[]; aciklama: string; guven: number } | null {
  const bas = text.indexOf('{');
  const son = text.lastIndexOf('}');
  if (bas < 0 || son <= bas) return null;
  try {
    const j = JSON.parse(text.slice(bas, son + 1)) as Record<string, unknown>;
    const guven = Number(j.guven);
    return {
      degerler:
        j.degerler && typeof j.degerler === 'object' && !Array.isArray(j.degerler)
          ? (j.degerler as Record<string, unknown>)
          : {},
      gizle: Array.isArray(j.gizle) ? j.gizle.filter((x): x is string => typeof x === 'string') : [],
      aciklama: typeof j.aciklama === 'string' ? j.aciklama : '',
      guven: Number.isFinite(guven) ? Math.min(1, Math.max(0, guven)) : 0,
    };
  } catch {
    return null;
  }
}

/** Geçerli ve şimdikinden farklı değerler; tek sayı [n, n] olur, geçersiz alan düşer */
export function farklar(
  gelen: Record<string, unknown>,
  mevcut: TeknikOzet | null,
): { degerler: TeknikDuzeltme; degisiklikler: KontrolDegisikligi[] } {
  const degerler: Record<string, [number, number] | string[]> = {};
  const degisiklikler: KontrolDegisikligi[] = [];
  for (const [k, ham] of Object.entries(gelen)) {
    const a = TEKNIK_ALANLARI.find((x) => x.key === k);
    if (!a) continue;
    const v =
      a.tur === 'aralik' && typeof ham === 'number'
        ? [ham, ham]
        : a.tur !== 'aralik' && typeof ham === 'string'
          ? [ham]
          : ham;
    let temiz: [number, number] | string[] | undefined;
    try {
      temiz = dogrula({ [k]: v })[k as keyof TeknikDuzeltme];
    } catch {
      continue;
    }
    if (!temiz) continue;
    const once = (mevcut as unknown as Record<string, unknown> | null)?.[k] ?? null;
    if (ayni(once, temiz)) continue;
    degerler[k] = temiz;
    degisiklikler.push({ alan: k, ad: a.ad, once, sonra: temiz });
  }
  return { degerler: degerler as TeknikDuzeltme, degisiklikler };
}

function ayni(a: unknown, b: [number, number] | string[]) {
  if (!Array.isArray(a)) return false;
  if (typeof b[0] === 'number')
    return (
      a.length === 2 &&
      Math.abs((a[0] as number) - (b[0] as number)) < 0.051 &&
      Math.abs((a[1] as number) - (b[1] as number)) < 0.051
    );
  const k = (l: unknown[]) =>
    l
      .map((x) => String(x).toLocaleLowerCase('tr-TR'))
      .sort()
      .join('|');
  return k(a) === k(b);
}

/** Satır şu an gösteriliyor mu (gizlenecek satırın değeri olmalı) */
function satirDolu(k: string, o: TeknikOzet | null) {
  if (!o) return false;
  const t = TEKNIK_SATIRLAR.find((x) => x.key === k);
  return Boolean(t?.deger(o));
}
