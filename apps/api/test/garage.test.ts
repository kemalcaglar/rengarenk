import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { uuidv7 } from '@rengarenk/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/database/prisma.js';
import { FeatureFlagService } from '../src/flags/feature-flag.service.js';
import { GarageService } from '../src/garage/garage.service.js';
import { call, createTestApp, eidsDogrula, katalogYukle, uyeOl } from './helpers.js';

let app: NestFastifyApplication;
let db: Db;
let garaj: GarageService;

const JPG = (i: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, i, 9, 8, 7]);

beforeAll(async () => {
  ({ app, db } = await createTestApp());
  garaj = app.get(GarageService);
  const bmw = await db.catalogMake.create({ data: { id: uuidv7(), key: 'bmw', name: 'BMW' } });
  const s = await db.catalogSeries.create({
    data: { id: uuidv7(), key: 'bmw/3-serisi', makeId: bmw.id, name: '3 Serisi', categories: ['otomobil'] },
  });
  await db.catalogModel.create({
    data: { id: uuidv7(), key: 'bmw/3-serisi/320i', makeId: bmw.id, seriesId: s.id, name: '320i' },
  });
  const vw = await db.catalogMake.create({ data: { id: uuidv7(), key: 'volkswagen', name: 'Volkswagen' } });
  const p = await db.catalogSeries.create({
    data: { id: uuidv7(), key: 'volkswagen/passat', makeId: vw.id, name: 'Passat', categories: ['otomobil'] },
  });
  await db.catalogModel.create({
    data: { id: uuidv7(), key: 'volkswagen/passat/1-5-tsi', makeId: vw.id, seriesId: p.id, name: '1.5 TSI' },
  });
});
afterAll(() => app.close());

async function login(phone: string, eids = true) {
  const b = await uyeOl(app, phone);
  if (eids) await eidsDogrula(app, b.accessToken as string);
  return { token: b.accessToken as string, userId: b.userId as string };
}

async function garajAc(acik: boolean) {
  await db.featureFlag.upsert({
    where: { key: 'garaj' },
    create: { key: 'garaj', enabled: acik, percent: 100 },
    update: { enabled: acik, percent: 100 },
  });
  await app.get(FeatureFlagService).invalidate();
}

const BMW = {
  kategori: 'otomobil',
  marka: 'bmw',
  seri: 'bmw/3-serisi',
  model: 'bmw/3-serisi/320i',
  yil: 2020,
  km: 62_000,
  yakit: 'benzin',
  vites: 'otomatik',
  renk: 'beyaz',
  hasar: { parcalar: { motorKaputu: 'lokal' }, tramer: 0 },
  beklenenFiyat: 2_300_000,
  il: 'İstanbul',
  ilce: 'Kadıköy',
};
const PASSAT = { ...BMW, marka: 'volkswagen', seri: 'volkswagen/passat', model: 'volkswagen/passat/1-5-tsi' };

async function talep(token: string) {
  const d = await call(app, 'POST', '/demands', { kategori: 'otomobil' }, token);
  const data = {
    alanlar: {
      model: { make: 'bmw', series: 'bmw/3-serisi', model: 'bmw/3-serisi/320i' },
      konum: { il: 'İstanbul', ilce: 'Kadıköy' },
    },
    alternatifler: [{ butce: { min: 2_100_000, max: 2_450_000 }, yil: { min: 2019, max: 2023 }, km: 80_000 }],
  };
  await call(app, 'PATCH', `/demands/${d.body.id}`, { data, step: 6 }, token);
  const p = await call(app, 'POST', `/demands/${d.body.id}/publish`, {}, token);
  expect(p.status).toBe(200);
  return { id: d.body.id as string, no: p.body.no as number };
}

async function hesap(userId: string) {
  const m = await db.accountMember.findFirstOrThrow({
    where: { userId, role: 'OWNER', account: { kind: 'INDIVIDUAL' } },
  });
  return m.accountId;
}

describe('Garajım (Karar 60–64)', () => {
  it('anahtar kapalıyken uçlar kapalı; 1 ücretsiz yer, ek garaj yeri hak defterinden', async () => {
    const u = await login('+905339990001');
    await garajAc(false);
    expect((await call(app, 'GET', '/garaj', undefined, u.token)).status).toBe(404);
    await garajAc(true);

    const a = await call(app, 'POST', '/garaj', BMW, u.token);
    expect(a.status).toBe(201);
    expect(a.body).toMatchObject({ ad: '2020 BMW 3 Serisi 320i', durum: 'AKTIF', dogrulama: 'TASLAK' });
    expect(a.body.ozet).toContain('62.000 km');

    // Garaja yalnızca plakalı kara taşıtı; ikinci araç ücretli
    const dolu = await call(app, 'POST', '/garaj', PASSAT, u.token);
    expect(dolu.status).toBe(409);
    expect(dolu.body.code).toBe('garaj_dolu');

    const accountId = await hesap(u.userId);
    await db.entitlementLedger.create({
      data: {
        accountId,
        kind: 'garaj_yeri',
        delta: 1,
        reason: 'satin_alma',
        sourceType: 'test',
        sourceId: uuidv7(),
        createdBy: u.userId,
      },
    });
    expect((await call(app, 'POST', '/garaj', PASSAT, u.token)).status).toBe(201);
    const o = await call(app, 'GET', '/garaj', undefined, u.token);
    expect(o.body.kapasite).toMatchObject({ toplam: 2, etkin: 2, ucretsiz: 1 });
    expect(o.body.kapasite.ekler).toHaveLength(1);
    expect(o.body.urun).toMatchObject({ key: 'garaj_yeri', tl: 149, mobil: 179.99 });

    // Ek yerin süresi dolunca en yeni araç beklemeye düşer, silinmez
    // (hak defteri yalnızca ekleme kabul eder: günlük iş 13 ay sonrasıymış gibi çalışır)
    const g = await garaj.gunluk(new Date(Date.now() + 400 * 86_400_000));
    expect(g.beklemede).toBe(1);
    const o2 = await call(app, 'GET', '/garaj', undefined, u.token);
    expect(o2.body.araclar.map((x: { durum: string }) => x.durum)).toEqual(['AKTIF', 'BEKLEMEDE']);
    expect(await db.outboxEvent.count({ where: { type: 'garaj.beklemede' } })).toBe(1);

    // Beklemedeki araç yer varken (bugün ek yer hâlâ geçerli) yeniden etkin yapılır
    const pasat = o2.body.araclar[1].id as string;
    const e = await call(app, 'POST', `/garaj/${pasat}/etkin`, {}, u.token);
    expect(e.status).toBe(200);
    expect(e.body.araclar.map((x: { durum: string }) => x.durum)).toEqual(['AKTIF', 'AKTIF']);
  });

  it('fotoğraf imzalı bağlantıyla açılır; e-Devlet doğrulaması kimlik numarasını saklamaz', async () => {
    const u = await login('+905339990002');
    const a = await call(app, 'POST', '/garaj', BMW, u.token);
    const id = a.body.id as string;
    const f = await app.inject({
      method: 'POST',
      url: `/garaj/${id}/fotolar`,
      payload: JPG(1),
      headers: { authorization: `Bearer ${u.token}`, 'content-type': 'image/jpeg' },
    });
    expect(f.statusCode).toBe(201);
    const url = (JSON.parse(f.body).fotolar[0].url as string).replace(/^\/garaj/, '/garaj');
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: url.replace(/s=[0-9a-f]/, 's=x') })).statusCode).toBe(404);

    // Geçersiz plaka reddedilir; T.C. kimlik no artık istenmez (kişi e-Devlet ile doğrulandı)
    expect((await call(app, 'POST', `/garaj/${id}/dogrula`, { plaka: '34 AB' }, u.token)).status).toBe(400);
    // "0" ile biten plaka: EİDS'te yetki yok (ERR-300); plaka saklanmaz
    const r = await call(app, 'POST', `/garaj/${id}/dogrula`, { plaka: '34 ABC 120' }, u.token);
    expect(r.body).toMatchObject({ dogrulama: 'REDDEDILDI' });
    expect(r.body.eidsNot).toContain('yetki');
    expect((await db.garageVehicle.findUniqueOrThrow({ where: { id } })).plateSealed).toBeNull();
    // "9" ile biten plaka: Bakanlığa ulaşılamadı, hiçbir şey değişmez
    expect((await call(app, 'POST', `/garaj/${id}/dogrula`, { plaka: '34 ABC 129' }, u.token)).status).toBe(
      503,
    );
    const d = await call(app, 'POST', `/garaj/${id}/dogrula`, { plaka: '34 ABC 123' }, u.token);
    expect(d.status).toBe(200);
    expect(d.body).toMatchObject({ dogrulama: 'DOGRULANDI', eids: { marka: 'BMW', yil: '2020' } });
    const row = await db.garageVehicle.findUniqueOrThrow({ where: { id } });
    // Plaka ilan süresi dolunca yeniden sorgu için şifreli kalır; açık hâli hiçbir yerde yok
    expect(row.plateSealed).not.toBeNull();
    expect(row.plateSealed).not.toContain('34ABC123');
    expect(row.plateHash).not.toBeNull();
    expect(row.eidsUntil).not.toBeNull();
    // EİDS'in model yılı değiştirilemez
    expect((await call(app, 'PUT', `/garaj/${id}`, { ...BMW, yil: 2018 }, u.token)).status).toBe(422);
  });

  it('uyan talebe iletme ilk mesaj hakkıyla ve araç kartıyla; alıcı bildirimi haftada en çok 3', async () => {
    const satici = await login('+905339990003');
    const alici = await login('+905339990004');
    const v = await call(app, 'POST', '/garaj', BMW, satici.token);
    const id = v.body.id as string;
    const t = await talep(alici.token);

    // Alıcı bildirimi: talep başına bir kez
    expect(await garaj.talepYayinlandi(t.id)).toBeGreaterThanOrEqual(1);
    expect(await db.garageNotice.count({ where: { vehicleId: id, demandId: t.id } })).toBe(1);
    expect(await garaj.talepYayinlandi(t.id)).toBe(0);

    const l = await call(app, 'GET', `/garaj/talep/${t.no}`, undefined, satici.token);
    expect(l.body.uyan).toHaveLength(1);
    expect(l.body.uyan[0]).toMatchObject({ id, dogrulandi: false, iletildi: false });

    // Doğrulanmamış araç iletilmez
    const once = await call(
      app,
      'POST',
      `/garaj/${id}/ilet`,
      { talepNo: t.no, metin: 'Aracım uyuyor' },
      satici.token,
    );
    expect(once.status).toBe(422);
    await call(app, 'POST', `/garaj/${id}/dogrula`, { plaka: '34 DEF 456' }, satici.token);
    const ilet = await call(
      app,
      'POST',
      `/garaj/${id}/ilet`,
      { talepNo: t.no, metin: 'Aracım talebine uyuyor', fiyatGoster: true },
      satici.token,
    );
    expect(ilet.status).toBe(201);
    expect(await db.garageForward.count({ where: { vehicleId: id, demandId: t.id } })).toBe(1);
    expect(
      (await call(app, 'POST', `/garaj/${id}/ilet`, { talepNo: t.no, metin: 'Tekrar' }, satici.token)).status,
    ).toBe(409);

    const tl = await call(app, 'GET', `/garaj/${id}/talipler`, undefined, satici.token);
    expect(tl.body.liste[0]).toMatchObject({ no: t.no, iletildi: true });

    // Alıcı sohbette garaj kartını görür; araç garajdan çıkınca "satışta değil"
    const c = await db.conversation.findFirstOrThrow({ where: { demandId: t.id } });
    const s = await call(app, 'GET', `/conversations/${c.id}`, undefined, alici.token);
    const kart = JSON.stringify(s.body);
    expect(kart).toContain('"fiyat":2300000');
    expect(kart).toContain('"satista":true');
    // Araç sayfası: sahibi ve iletilen alıcı görür, başkası görmez; plaka yok
    const sayfaAlici = await call(app, 'GET', `/garaj/${id}/sayfa`, undefined, alici.token);
    expect(sayfaAlici.status).toBe(200);
    expect(sayfaAlici.body).toMatchObject({
      rol: 'alici',
      fiyat: 2_300_000,
      talepNo: t.no,
      ilce: null,
      satista: true,
    });
    expect(sayfaAlici.body.fotolar).toEqual([]);
    expect(Array.isArray(sayfaAlici.body.teknik)).toBe(true);
    expect(JSON.stringify(sayfaAlici.body)).not.toContain('DEF');
    expect((await call(app, 'GET', `/garaj/${id}/sayfa`, undefined, satici.token)).body.rol).toBe('sahip');
    const baska = await login('+905339990007');
    expect((await call(app, 'GET', `/garaj/${id}/sayfa`, undefined, baska.token)).status).toBe(404);

    await call(app, 'POST', `/garaj/${id}/cikar`, { neden: 'sattim' }, satici.token);
    const s2 = await call(app, 'GET', `/conversations/${c.id}`, undefined, alici.token);
    expect(JSON.stringify(s2.body)).toContain('"satista":false');
  });

  it('pazarlık payı: bütçeden en çok 200.000 TL uzak araç "yakın" çıkar, daha uzağı çıkmaz', async () => {
    const alici = await login('+905339990008');
    const t = await talep(alici.token);
    const yakin = await login('+905339990009');
    const y = await call(app, 'POST', '/garaj', { ...BMW, beklenenFiyat: 2_600_000 }, yakin.token);
    const uzak = await login('+905339990010');
    await call(app, 'POST', '/garaj', { ...BMW, beklenenFiyat: 2_700_000 }, uzak.token);
    const ly = await call(app, 'GET', `/garaj/talep/${t.no}`, undefined, yakin.token);
    expect(ly.body.uyan[0]).toMatchObject({ id: y.body.id, uyum: 'yakin', fark: 150_000 });
    const ty = await call(app, 'GET', `/garaj/${y.body.id}/talipler`, undefined, yakin.token);
    expect(ty.body.liste.find((x: { no: number }) => x.no === t.no)).toMatchObject({
      uyum: 'yakin',
      fark: 150_000,
    });
    expect((await call(app, 'GET', `/garaj/talep/${t.no}`, undefined, uzak.token)).body.uyan).toEqual([]);
    // Bütçe içindeki araç "tam"
    const tam = await login('+905339990091');
    const v = await call(app, 'POST', '/garaj', BMW, tam.token);
    const lt = await call(app, 'GET', `/garaj/talep/${t.no}`, undefined, tam.token);
    expect(lt.body.uyan[0]).toMatchObject({ id: v.body.id, uyum: 'tam', fark: 0 });
  });

  it('takaslı talep: yalnızca doğrulanmış araç; araç çıkınca talep takassız sürer', async () => {
    const u = await login('+905339990005');
    const v = await call(app, 'POST', '/garaj', PASSAT, u.token);
    const id = v.body.id as string;
    const t = await talep(u.token);
    expect(
      (await call(app, 'PUT', `/garaj/takas/${t.id}`, { aracId: id, nakit: 400_000 }, u.token)).status,
    ).toBe(422);
    await call(app, 'POST', `/garaj/${id}/dogrula`, { plaka: '34 GHI 777' }, u.token);
    const k = await call(app, 'PUT', `/garaj/takas/${t.id}`, { aracId: id, nakit: 400_000 }, u.token);
    expect(k.status).toBe(200);
    expect(k.body).toMatchObject({ aracId: id, nakit: 400_000, beklenenFiyat: 2_300_000 });
    const p = await call(app, 'GET', `/talepler/${t.no}`);
    expect(p.body.takas).toMatchObject({ aracId: id, nakit: 400_000, beklenenFiyat: null });
    expect(JSON.stringify(p.body.takas)).not.toContain('34 GHI');
    // Bütçe ayrıca sorulmaz: iç bütçe beklenen fiyat + nakit (eşleşme), başkasına gösterilmez (sahip kuralı, 7 Aralık 2026)
    const ic = await db.demand.findUniqueOrThrow({ where: { id: t.id } });
    expect(Number(ic.budgetMax)).toBe(2_700_000);
    expect((ic.data as { alternatifler: { butce: unknown }[] }).alternatifler[0]?.butce).toEqual({
      max: 2_700_000,
    });
    expect(p.body.budgetMax).toBeNull();
    expect(JSON.stringify(p.body.data)).not.toContain('2700000');
    const sahibi = await call(app, 'GET', `/talepler/${t.no}`, undefined, u.token);
    expect(sahibi.body.budgetMax).toBe(2_700_000);
    // Beklenen fiyatı garajda olmayan araç: sihirbazda yazılan fiyat araca da kaydedilir
    const u2 = await login('+905339990015');
    const f = await call(app, 'POST', '/garaj', { ...BMW, beklenenFiyat: null }, u2.token);
    expect(f.status).toBe(201);
    const fid = f.body.id as string;
    await call(app, 'POST', `/garaj/${fid}/dogrula`, { plaka: '34 GHI 778' }, u2.token);
    const t2 = await talep(u2.token);
    expect((await call(app, 'PUT', `/garaj/takas/${t2.id}`, { aracId: fid }, u2.token)).status).toBe(400);
    const k2 = await call(
      app,
      'PUT',
      `/garaj/takas/${t2.id}`,
      { aracId: fid, fiyat: 900_000, nakit: 100_000 },
      u2.token,
    );
    expect(k2.body.beklenenFiyat).toBe(900_000);
    expect(Number((await db.demand.findUniqueOrThrow({ where: { id: t2.id } })).budgetMax)).toBe(1_000_000);

    await call(app, 'POST', `/garaj/${id}/cikar`, { neden: 'vazgectim' }, u.token);
    expect((await call(app, 'GET', `/talepler/${t.no}`)).body.takas).toBeNull();
    const d = await db.demand.findUniqueOrThrow({ where: { id: t.id } });
    expect(d.tradeVehicleId).toBeNull();
  });

  it('muayene ve sigorta hatırlatması eşik başına bir kez', async () => {
    const u = await login('+905339990006');
    const gun = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const v = await call(app, 'POST', '/garaj', { ...BMW, muayene: gun(5), kasko: gun(20) }, u.token);
    expect(v.body.hatirlatmalar.find((h: { tur: string }) => h.tur === 'muayene').kalan).toBeLessThanOrEqual(
      5,
    );
    const once = await db.garageReminder.count({ where: { ref: v.body.id } });
    await garaj.gunluk();
    expect(await db.garageReminder.count({ where: { ref: v.body.id } })).toBe(once + 2);
    await garaj.gunluk();
    expect(await db.garageReminder.count({ where: { ref: v.body.id } })).toBe(once + 2);
  });

  it("plakayla ön sorgu: marka, ticari ad ve model yılı e-Devlet'ten, form katalogdan dolar", async () => {
    // Sahte Bakanlık ön sorguda "RENAULT", "YENİ CLIO TOUCH 1.0 TCE", 2021 döner
    await garajAc(true);
    await katalogYukle(app, [
      {
        yil: 2021,
        marka: 'Renault',
        model: 'Clio',
        kasa: 'Hatchback 5 kapı',
        motor: '1.0 TCe',
        versiyon: 'Touch',
      },
      {
        yil: 2021,
        marka: 'Renault',
        model: 'Clio',
        kasa: 'Hatchback 5 kapı',
        motor: '1.0 TCe',
        versiyon: 'Joy',
      },
      {
        yil: 2021,
        marka: 'Renault',
        model: 'Clio',
        yakit: 'Dizel',
        kasa: 'Hatchback 5 kapı',
        motor: '1.5 Blue dCi',
        versiyon: 'Touch',
      },
      { yil: 2021, marka: 'Renault', model: 'Captur', kasa: 'SUV', motor: '1.0 TCe', versiyon: 'Touch' },
    ]);
    const u = await login('+905339990077');
    const s = await call(
      app,
      'POST',
      '/garaj/eids-sorgu',
      { plaka: '61 ABC 123', kategori: 'otomobil' },
      u.token,
    );
    expect(s.status).toBe(200);
    expect(s.body).toMatchObject({
      durum: 'yetkili',
      bakanlik: { marka: 'RENAULT', ticariAd: 'YENİ CLIO TOUCH 1.0 TCE', modelYili: '2021' },
      yil: 2021,
      kategori: 'otomobil',
      secim: { yakit: 'benzin', kasa: 'Hatchback 5 kapı' },
    });
    const secim = s.body.secim as Record<string, string>;
    const adlar = await call(
      app,
      'GET',
      `/catalog/adlar?marka=${secim.marka}&model=${secim.model}&motor=${secim.motor}&versiyon=${secim.versiyon}`,
    );
    expect(adlar.body).toMatchObject({
      marka: 'Renault',
      model: 'Clio',
      motor: '1.0 TCe',
      versiyon: 'Touch',
    });
    // Plaka ve sonuç saklanmaz; işlem kaydında yalnızca sonuç
    const kayit = await db.auditLog.findFirstOrThrow({
      where: { action: 'garaj_eids_on_sorgu', actorId: u.userId },
    });
    expect(JSON.stringify(kayit.after)).not.toContain('61ABC123');
    expect(kayit.after).toEqual({ sonuc: 'yetkili' });
    expect(await db.garageVehicle.count({ where: { userId: u.userId } })).toBe(0);

    // Yetki yok: yol gösterilir; Bakanlığa ulaşılamazsa 503; kimliksiz kişi önce e-Devlet'e
    const y = await call(
      app,
      'POST',
      '/garaj/eids-sorgu',
      { plaka: '61 ABC 120', kategori: 'otomobil' },
      u.token,
    );
    expect(y.body).toMatchObject({ durum: 'yetkisiz' });
    expect(y.body.mesaj).toContain('yetki');
    expect(
      (await call(app, 'POST', '/garaj/eids-sorgu', { plaka: '61 ABC 129', kategori: 'otomobil' }, u.token))
        .status,
    ).toBe(503);
    const k = await login('+905339990078', false);
    const kk = await call(
      app,
      'POST',
      '/garaj/eids-sorgu',
      { plaka: '61 ABC 123', kategori: 'otomobil' },
      k.token,
    );
    expect(kk.status).toBe(409);
    expect(kk.body.code).toBe('eids_kimlik');

    // Araç kaydedilip doğrulanınca aynı plaka yeniden sorulamaz
    const a = await call(
      app,
      'POST',
      '/garaj',
      { ...BMW, marka: secim.marka, seri: secim.model, model: secim.motor, paket: secim.versiyon, yil: 2021 },
      u.token,
    );
    expect(a.status).toBe(201);
    const d = await call(app, 'POST', `/garaj/${a.body.id}/dogrula`, { plaka: '61 ABC 123' }, u.token);
    expect(d.body.dogrulama).toBe('DOGRULANDI');
    expect(
      (await call(app, 'POST', '/garaj/eids-sorgu', { plaka: '61ABC123', kategori: 'otomobil' }, u.token))
        .status,
    ).toBe(409);
  });
});
