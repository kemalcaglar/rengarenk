import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { uuidv7 } from '@rengarenk/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AgentService } from '../src/agent/agent.service.js';
import { ARASTIRMA_PROVIDER, type FakeArastirmaProvider } from '../src/ai/arastirma.provider.js';
import {
  donanimBirlestir,
  euroTemiz,
  farklar,
  TeknikAjanService,
} from '../src/catalog/teknik-ajan.service.js';
import type { Db } from '../src/database/prisma.js';
import { call, createTestApp, uyeOl } from './helpers.js';
import { createStaff, loginAs, staffCall } from './staff-helpers.js';

let app: NestFastifyApplication;
let db: Db;
let ajan: TeknikAjanService;
let arama: FakeArastirmaProvider;
let tel = 0;
const ids = { model: '', touch: '', joy: '', touchOto: '' };

beforeAll(async () => {
  ({ app, db } = await createTestApp());
  ajan = app.get(TeknikAjanService);
  arama = app.get<FakeArastirmaProvider>(ARASTIRMA_PROVIDER);
  await db.featureFlag.upsert({
    where: { key: 'ajan' },
    create: { key: 'ajan', enabled: true },
    update: { enabled: true },
  });
  AgentService.unut();
  await db.catalogSource.upsert({
    where: { key: 'vmm' },
    create: { key: 'vmm', name: 'vehicle-makes-models', license: 'ODbL', active: true },
    update: { active: true },
  });
  const make = await db.catalogMake.create({ data: { id: uuidv7(), key: 'renault', name: 'Renault' } });
  const series = await db.catalogSeries.create({
    data: { id: uuidv7(), key: 'renault/megane', makeId: make.id, name: 'Megane', categories: ['otomobil'] },
  });
  const model = await db.catalogModel.create({
    data: {
      id: uuidv7(),
      key: 'renault/megane/1-3-tce',
      makeId: make.id,
      seriesId: series.id,
      name: '1.3 TCe',
    },
  });
  const trim = (k: string, ad: string) =>
    db.catalogTrim.create({
      data: {
        id: uuidv7(),
        key: `renault/megane/paket/${k}`,
        makeId: make.id,
        seriesId: series.id,
        name: ad,
      },
    });
  const touch = await trim('touch', 'Touch');
  const joy = await trim('joy', 'Joy');
  const tip = (anahtar: string, trimId: string, gearbox: string) =>
    db.catalogVariant.create({
      data: {
        id: uuidv7(),
        source: 'tsb',
        sourceKey: anahtar,
        makeId: make.id,
        seriesId: series.id,
        modelId: model.id,
        trimId,
        categories: ['otomobil'],
        years: [2019, 2020],
        fuel: 'benzin',
        gearbox,
        powerHp: 140,
        rawName: anahtar,
        confidence: 'yuksek',
        firstVersion: 't',
        lastVersion: 't',
      },
    });
  const touchOto = await tip('MEGANE SEDAN TOUCH 1.3 TCE EDC 140', touch.id, 'otomatik');
  await tip('MEGANE SEDAN TOUCH 1.3 TCE 140', touch.id, 'manuel');
  await tip('MEGANE SEDAN JOY 1.3 TCE EDC 140', joy.id, 'otomatik');
  // Kaynaktaki yanlış değer: benzinli araçta batarya (sahip bildirimi, 7 Aralık 2026)
  await db.$executeRaw`INSERT INTO catalog_variant_specs (variant_id, source, summary, signature, updated_at)
    VALUES (${touchOto.id}::uuid, 'vmm', ${JSON.stringify({ vitesler: ['otomatik:7'], hp: [140, 140], batarya: [9.8, 9.8], tuketim: [7.9, 7.9], surum: 1 })}::jsonb, 't', now())`;
  Object.assign(ids, { model: model.id, touch: touch.id, joy: joy.id, touchOto: touchOto.id });
});
afterAll(() => app.close());

async function talep(alt: Record<string, unknown>) {
  const t = (await uyeOl(app, `+90532888${String(3000 + ++tel)}`)).accessToken as string;
  const d = await call(app, 'POST', '/demands', { kategori: 'otomobil' }, t);
  await call(
    app,
    'PATCH',
    `/demands/${d.body.id}`,
    {
      data: {
        alanlar: {
          model: { make: 'renault', series: 'renault/megane', model: 'renault/megane/1-3-tce' },
          konum: { il: 'Bursa' },
        },
        alternatifler: [{ butce: { max: 1_500_000 }, yil: { min: 2019, max: 2020 }, ...alt }],
      },
      contact: { phoneVisible: false, whatsappVisible: false, nameMode: 'tam' },
    },
    t,
  );
  const p = await call(app, 'POST', `/demands/${d.body.id}/publish`, {}, t);
  expect(p.status).toBe(200);
  return { id: d.body.id as string, no: p.body.no as number };
}

const kontrolleri = () => db.catalogSpecCheck.findMany({ orderBy: { createdAt: 'asc' } });

describe('ajanın teknik özellik kontrolü (sahip kararı, 7 Aralık 2026)', () => {
  it('aynı araç bir kez kontrol edilir; paket ve vites ayrı araçtır', async () => {
    const touchOto = { paket: ['renault/megane/paket/touch'], vites: ['otomatik'] };
    const a = await talep(touchOto);
    expect(await ajan.talepYayinlandi(a.id)).toBe(1);
    // Aynı araç (Touch, otomatik, aynı yıllar) ikinci talepte yeniden kontrol edilmez
    const b = await talep(touchOto);
    expect(await ajan.talepYayinlandi(b.id)).toBe(0);
    // Touch manuel ve Joy otomatik ayrı araçlardır
    const c = await talep({ paket: ['renault/megane/paket/touch'], vites: ['manuel'] });
    expect(await ajan.talepYayinlandi(c.id)).toBe(1);
    const e = await talep({ paket: ['renault/megane/paket/joy'], vites: ['otomatik'] });
    expect(await ajan.talepYayinlandi(e.id)).toBe(1);
    const k = await kontrolleri();
    expect(k.map((x) => x.title)).toEqual([
      'Renault Megane 1.3 TCe · Touch · Otomatik · 2019–2020',
      'Renault Megane 1.3 TCe · Touch · Manuel · 2019–2020',
      'Renault Megane 1.3 TCe · Joy · Otomatik · 2019–2020',
    ]);
    expect(k.every((x) => x.status === 'bekliyor')).toBe(true);
    expect(await db.outboxEvent.count({ where: { type: 'katalog.teknik_kontrol' } })).toBe(3);
  });

  it('kaynaklı yanıt düzeltme olarak yazılır, talep sayfasına geçer ve konsoldan geri alınır', async () => {
    const [touchOto, touchManuel, joyOto] = await kontrolleri();
    arama.kaynaklar = [{ url: 'https://www.renault.com.tr/fiyat-listesi.html', alan: 'renault.com.tr' }];
    arama.yanit = `İşte sonuç:\n${JSON.stringify({
      degerler: { tuketim: 5.6, tork: [240, 240], hp: [140, 140], uydurma: [1, 1], azamiHiz: [-5, 3] },
      donanim: { güvenlik: ['ABS', 'Isofix'], Uydurma: ['Uçan halı'] },
      gizle: ['batarya'],
      aciklama: 'Renault Türkiye fiyat listesi ve teknik broşür',
      guven: 0.9,
    })}`;
    expect(await ajan.kontrolEt(touchOto?.id as string)).toBe('duzeltildi');
    // İstekte yalnızca araç adı ve katalog değerleri var
    const istek = arama.calls.at(-1);
    expect(istek?.prompt).toContain('Renault Megane 1.3 TCe · Touch · Otomatik · 2019–2020');
    expect(istek?.prompt).toContain('MEGANE SEDAN TOUCH 1.3 TCE EDC 140');
    // Boş alanlar açıkça istenir; donanım Türkiye'deki paket listesinden
    expect(istek?.prompt).toMatch(/Sitemizde boş olan alanlar: .*hizlanma/);
    expect(istek?.prompt).toContain('Donanım listesi (yalnızca bu öğeler, adı aynen yazılır):');
    expect(istek?.prompt).toContain('- Güvenlik: ABS | ESP / ESC');
    expect(istek?.prompt).not.toContain('Metalik Boya');
    expect(istek?.system).toContain("Türkiye'de satılan sürümü araştır");
    const c = await db.catalogSpecCheck.findUniqueOrThrow({ where: { id: touchOto?.id } });
    expect(c.status).toBe('duzeltildi');
    // Aynı değer (hp) ve geçersiz alanlar yazılmaz
    expect((c.changes as { alan: string }[]).map((x) => x.alan).sort()).toEqual([
      'batarya',
      'donanim',
      'tork',
      'tuketim',
    ]);
    const o = await db.catalogSpecOverride.findUniqueOrThrow({ where: { id: c.overrideId as string } });
    expect(o).toMatchObject({
      trimId: ids.touch,
      gearbox: 'otomatik',
      yearFrom: 2019,
      yearTo: 2020,
      hiddenRows: ['batarya'],
      values: { tuketim: [5.6, 5.6], tork: [240, 240] },
      // Donanım sahibin listesine göre: adlar listeden, listede olmayan öğe yazılmaz
      equipment: [{ ad: 'Güvenlik', ogeler: ['ABS', 'ISOFIX'] }],
    });
    expect(await db.agentAction.count({ where: { kind: 'teknik_duzeltme', entityId: o.id } })).toBe(1);
    expect(await db.aiCall.count({ where: { task: 'teknik_kontrol', status: 'tamam' } })).toBe(1);
    // İkinci kez işlenmez
    expect(await ajan.kontrolEt(touchOto?.id as string)).toBe('islem_yok');

    // Talep sayfası: otomatik Touch'ta tüketim düzeldi, batarya gizli
    const t = await talep({ paket: ['renault/megane/paket/touch'], vites: ['otomatik'] });
    const ozet = (await call(app, 'GET', `/talepler/${t.no}`)).body.gorunum.alternatifler[0].motorlar[0].ozet;
    expect(ozet.tuketim).toEqual([5.6, 5.6]);
    expect(ozet.gizli).toContain('batarya');

    // Kaynaksız ya da düşük güvenli yanıt yazılmaz
    arama.kaynaklar = [];
    expect(await ajan.kontrolEt(touchManuel?.id as string)).toBe('bulunamadi');
    arama.kaynaklar = [{ url: 'https://ornek.com', alan: 'ornek.com' }];
    arama.yanit = JSON.stringify({ degerler: { tork: [240, 240] }, gizle: [], aciklama: '', guven: 0.4 });
    expect(await ajan.kontrolEt(joyOto?.id as string)).toBe('bulunamadi');
    expect(await db.catalogSpecOverride.count({ where: { status: 'aktif' } })).toBe(1);

    // Konsol: liste, yeniden dene ve geri al
    const owner = (await loginAs(app, await createStaff(db, 'OWNER'))).token;
    const liste = (await staffCall(app, 'GET', '/staff/catalog/teknik/ajan', undefined, owner)).body;
    expect(liste.sayim).toMatchObject({ duzeltildi: 1, bulunamadi: 2 });
    const satir = liste.kontroller.find((x: { id: string }) => x.id === touchOto?.id);
    expect(satir.kaynaklar[0].url).toBe('https://www.renault.com.tr/fiyat-listesi.html');
    expect(
      (await staffCall(app, 'POST', `/staff/catalog/teknik/ajan/${joyOto?.id}/yeniden`, {}, owner)).body,
    ).toEqual({ yeniden: true });
    expect((await db.catalogSpecCheck.findUniqueOrThrow({ where: { id: joyOto?.id } })).status).toBe(
      'bekliyor',
    );
    expect(
      (await staffCall(app, 'POST', `/staff/catalog/teknik/ajan/${touchOto?.id}/geri-al`, {}, owner)).status,
    ).toBe(200);
    expect((await db.catalogSpecOverride.findUniqueOrThrow({ where: { id: o.id } })).status).toBe(
      'kaldirildi',
    );
    expect((await db.catalogSpecCheck.findUniqueOrThrow({ where: { id: touchOto?.id } })).status).toBe(
      'geri_alindi',
    );
    expect(
      (await staffCall(app, 'POST', `/staff/catalog/teknik/ajan/${touchOto?.id}/geri-al`, {}, owner)).status,
    ).toBe(409);
  });

  it('değerler Türkçe ve sitedeki yazımla, donanım eksikleri eklenir', () => {
    const { degerler } = farklar(
      {
        yakitSistemleri: ['Turbocharged Direct Injection'],
        euro: ['Euro 6d-temp', 'EU6.2'],
        frenOn: 'Ventilated discs',
        govdeler: ['sedan'],
      },
      null,
    );
    expect(degerler).toEqual({
      yakitSistemleri: ['Turbo Direkt enjeksiyon'],
      euro: ['6d-TEMP'],
      frenOn: ['Havalandırmalı disk'],
      govdeler: ['sedan'],
    });
    expect(euroTemiz('EU 6')).toBe('6');
    expect(euroTemiz('Euro 6.2')).toBeNull();
    const b = donanimBirlestir(
      [{ ad: 'Güvenlik', ogeler: ['ABS', 'Isofix'] }],
      [
        { ad: 'Güvenlik', ogeler: ['abs', 'ESP', 'Metalik boya'] },
        { ad: 'Konfor', ogeler: ['Dijital klima'] },
      ],
    );
    expect(b?.liste).toEqual([
      { ad: 'Güvenlik', ogeler: ['ABS', 'ESP / ESC', 'ISOFIX'] },
      { ad: 'Konfor', ogeler: ['Otomatik Klima'] },
    ]);
    expect(b?.eklenen).toEqual([
      { ad: 'Güvenlik', ogeler: ['ESP / ESC'] },
      { ad: 'Konfor', ogeler: ['Otomatik Klima'] },
    ]);
    expect(
      donanimBirlestir([{ ad: 'Güvenlik', ogeler: ['ABS'] }], [{ ad: 'Güvenlik', ogeler: ['ABS'] }]),
    ).toBeNull();
  });

  it('konsoldan "Bu aracı yeniden araştır": her durumda kuyruğa girer, işlem kaydı yazılır', async () => {
    const owner = await createStaff(db, 'OWNER');
    const tok = (await loginAs(app, owner)).token;
    const yol = `/staff/catalog/teknik/model/${ids.model}/arastir`;
    // Talepte olmayan araç: yeni kontrol açılır
    const a = await staffCall(
      app,
      'POST',
      yol,
      { paket: ids.joy, vites: 'manuel', yilBas: 2020, yilSon: 2020 },
      tok,
    );
    expect(a.status).toBe(200);
    expect(a.body.yeniden).toBe(false);
    const c = await db.catalogSpecCheck.findUniqueOrThrow({ where: { id: a.body.id } });
    expect(c).toMatchObject({ status: 'bekliyor', title: 'Renault Megane 1.3 TCe · Joy · Manuel · 2020' });
    // Sırada beklerken yeniden istenirse ikinci iş açılmaz
    expect(
      (
        await staffCall(
          app,
          'POST',
          yol,
          { paket: ids.joy, vites: 'manuel', yilBas: 2020, yilSon: 2020 },
          tok,
        )
      ).body,
    ).toEqual({ id: a.body.id, yeniden: false });
    // Sonuçlanmış (düzeltilmiş ya da bulunamamış) kontrol yeniden kuyruğa girer
    arama.kaynaklar = [];
    expect(await ajan.kontrolEt(a.body.id)).toBe('bulunamadi');
    const b = await staffCall(
      app,
      'POST',
      yol,
      { paket: ids.joy, vites: 'manuel', yilBas: 2020, yilSon: 2020 },
      tok,
    );
    expect(b.body).toEqual({ id: a.body.id, yeniden: true });
    expect((await db.catalogSpecCheck.findUniqueOrThrow({ where: { id: a.body.id } })).status).toBe(
      'bekliyor',
    );
    expect(
      await db.auditLog.count({ where: { action: 'teknik_arastirma_istendi', actorId: owner.id } }),
    ).toBe(2);
    // Paketsiz, vitessiz, yılsız: bütün sürüm
    const t = await staffCall(app, 'POST', yol, {}, tok);
    expect((await db.catalogSpecCheck.findUniqueOrThrow({ where: { id: t.body.id } })).title).toBe(
      'Renault Megane 1.3 TCe · Bütün paketler · Vites belirtilmemiş · Bütün yıllar',
    );
    // Ajan kapalıyken araştırma istenemez
    await db.featureFlag.update({ where: { key: 'ajan' }, data: { enabled: false } });
    AgentService.unut();
    expect((await staffCall(app, 'POST', yol, {}, tok)).status).toBe(409);
    await db.featureFlag.update({ where: { key: 'ajan' }, data: { enabled: true } });
    AgentService.unut();
  });

  it('ajan durunca kontrol açılmaz', async () => {
    await db.featureFlag.update({ where: { key: 'ajan' }, data: { enabled: false } });
    AgentService.unut();
    const t = await talep({ paket: ['renault/megane/paket/joy'], vites: ['manuel'] });
    expect(await ajan.talepYayinlandi(t.id)).toBe(0);
    await db.featureFlag.update({ where: { key: 'ajan' }, data: { enabled: true } });
    AgentService.unut();
  });
});
