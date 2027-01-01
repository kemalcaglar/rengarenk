import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { readFirstSheet } from '@rengarenk/catalog';
import { uuidv7 } from '@rengarenk/db';
import { BULK_COLUMNS, gallerySlug, RULE_6M_6000KM_UNTIL } from '@rengarenk/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/database/prisma.js';
import { PortfolioService } from '../src/portfolio/portfolio.service.js';
import { call, createTestApp, eidsDogrula, uyeOl } from './helpers.js';
import { createStaff, loginAs, staffCall } from './staff-helpers.js';

let app: NestFastifyApplication;
let db: Db;
let portfolio: PortfolioService;

const DAY = 86_400_000;
const JPG = (i: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, i, 1, 2, 3]);
const PDF = Buffer.from('%PDF-1.7\n%%EOF\n');

beforeAll(async () => {
  ({ app, db } = await createTestApp());
  portfolio = app.get(PortfolioService);
  const bmw = await db.catalogMake.create({ data: { id: uuidv7(), key: 'bmw', name: 'BMW' } });
  const s = await db.catalogSeries.create({
    data: { id: uuidv7(), key: 'bmw/3-serisi', makeId: bmw.id, name: '3 Serisi', categories: ['otomobil'] },
  });
  await db.catalogModel.create({
    data: { id: uuidv7(), key: 'bmw/3-serisi/320i', makeId: bmw.id, seriesId: s.id, name: '320i' },
  });
  await db.catalogTrim.create({
    data: {
      id: uuidv7(),
      key: 'bmw/3-serisi/paket/m-sport',
      makeId: bmw.id,
      seriesId: s.id,
      name: 'M Sport',
    },
  });
});
afterAll(() => app.close());

async function login(phone: string) {
  const v = { body: await uyeOl(app, phone) };
  return { token: v.body.accessToken as string, userId: v.body.userId };
}

/** Onaylı galeri (başvuru akışı galeri testlerinde; burada doğrudan) */
async function galeri(phone: string, ad: string, plan = 'deneme', eids = true) {
  const u = await login(phone);
  const userId = (await db.user.findUniqueOrThrow({ where: { phone } })).id;
  const accountId = uuidv7();
  const applicationId = uuidv7();
  await db.account.create({ data: { id: accountId, kind: 'BUSINESS', name: ad, businessKind: 'DEALER' } });
  await db.accountMember.create({ data: { accountId, userId, role: 'OWNER' } });
  await db.galleryApplication.create({
    data: {
      id: applicationId,
      userId,
      status: 'APPROVED',
      submittedAt: new Date(),
      decidedAt: new Date(),
      accountId,
      data: {},
    },
  });
  await db.gallery.create({
    data: {
      accountId,
      slug: gallerySlug(ad),
      businessKind: 'DEALER',
      displayName: ad,
      legalName: `${ad} Ltd. Şti.`,
      taxNo: '1234567890',
      taxOffice: 'Kadıköy',
      mersisNo: '0123456789000015',
      il: 'İstanbul',
      ilce: 'Kadıköy',
      address: 'Moda Cad. No: 1',
      authorityNo: '34-2021-001',
      plan,
      trialEndsAt: new Date(Date.now() + 30 * DAY),
      applicationId,
      approvedAt: new Date(),
    },
  });
  // Galerinin yetkilisi e-Devlet ile doğrulanır (EİDS Faz 1, vergi no ile)
  if (eids) await eidsDogrula(app, u.token, accountId);
  return { token: u.token, accountId, userId };
}

const arac = (ek: Record<string, unknown> = {}) => ({
  kategori: 'otomobil',
  marka: 'bmw',
  seri: 'bmw/3-serisi',
  model: 'bmw/3-serisi/320i',
  kasa: 'G20:0',
  paket: 'bmw/3-serisi/paket/m-sport',
  yil: 2020,
  km: 62000,
  yakit: 'benzin',
  vites: 'otomatik',
  renk: 'beyaz',
  fiyat: 2_390_000,
  plaka: '34 ABC 123',
  sasiSon6: 'A12345',
  ilkTescil: '2020-03-15',
  takas: true,
  fiyatBeyani: true,
  hasar: { parcalar: { solArkaCamurluk: 'lokal' }, tramer: 12000 },
  aciklama: 'İlk sahibinden.',
  ...ek,
});

const raw = (url: string, token: string, body: Buffer, type: string, method: 'POST' | 'PUT' = 'POST') =>
  app
    .inject({
      method,
      url,
      payload: body,
      headers: { authorization: `Bearer ${token}`, 'content-type': type },
    })
    .then((r) => ({ status: r.statusCode, body: r.body ? JSON.parse(r.body) : undefined }));

async function fotolar(token: string, acc: string, id: string, n = 6) {
  for (let i = 0; i < n; i++) {
    expect((await raw(`/gallery/${acc}/portfolio/${id}/photos`, token, JPG(i), 'image/jpeg')).status).toBe(
      201,
    );
  }
}

describe('portföy: ekle, fotoğraf, kurallar, EİDS, yayın (Karar 07, 17)', () => {
  it('taslaktan yayına; alıcıya plakanın yalnızca il kodu; satılınca kalkar', async () => {
    const g = await galeri('+905339990001', 'Yıldız Otomotiv');
    const base = `/gallery/${g.accountId}/portfolio`;
    const c = await call(app, 'POST', base, arac({ ilkTescil: undefined }), g.token);
    expect(c.status).toBe(201);
    expect(c.body.durum).toBe('DRAFT');
    const id = c.body.id as string;
    // 6 ay / 6.000 km (geçici m.2) yalnızca RULE_6M_6000KM_UNTIL'e kadar; sonrası ortak paketin birim testinde
    const altiAyGecerli = new Date() < new Date(`${RULE_6M_6000KM_UNTIL}T00:00:00+03:00`);
    const altiAy = c.body.kurallar.find((k: { key: string }) => k.key === 'alti_ay');
    if (altiAyGecerli) expect(altiAy).toMatchObject({ ok: false, engel: true });
    else expect(altiAy).toBeUndefined();

    // Fotoğraf: tür baytlardan; en az 6 olmadan gönderilemez
    expect((await raw(`${base}/${id}/photos`, g.token, PDF, 'image/jpeg')).status).toBe(400);
    await fotolar(g.token, g.accountId, id, 3);
    expect((await call(app, 'POST', `${base}/${id}/submit`, undefined, g.token)).status).toBe(422);
    await fotolar(g.token, g.accountId, id, 3);
    // İlk tescil olmadan 6 ay / 6.000 km kontrolü engel
    if (altiAyGecerli) {
      const engel = await call(app, 'POST', `${base}/${id}/submit`, undefined, g.token);
      expect(engel.status).toBe(422);
      expect(engel.body.message).toContain('İlk tescil');
    }
    await call(app, 'PUT', `${base}/${id}`, arac(), g.token);

    // Ekspertiz raporu (PDF, tarih)
    const rap = await raw(`${base}/${id}/report?tarih=2026-11-01`, g.token, PDF, 'application/pdf');
    expect(rap.body.ekspertiz).toMatchObject({ ad: 'ekspertiz.pdf' });

    // EİDS anında yanıt verir: araç sahibi galeriye yetki verdiyse araç yayına girer
    const s = await call(app, 'POST', `${base}/${id}/submit`, undefined, g.token);
    expect(s.body).toMatchObject({ durum: 'PUBLISHED', eidsBilgi: { marka: 'BMW', yil: '2020' } });
    const no = s.body.no as number;
    const p = await call(app, 'GET', `/araclar/${no}`);
    expect(p.status).toBe(200);
    expect(p.body.dogrulamalar).toContain("EİDS'den yetki doğrulaması yapıldı.");
    expect(p.body.eids).toMatchObject({ marka: 'BMW', yil: '2020' });
    // EİDS'in model yılı değiştirilemez
    expect((await call(app, 'PUT', `${base}/${id}`, arac({ yil: 2019 }), g.token)).status).toBe(422);
    expect(p.body).toMatchObject({
      ad: '2020 BMW 3 Serisi 320i M Sport',
      fiyat: 2_390_000,
      galeri: { yetkiNo: '34-2021-001' },
    });
    expect(JSON.stringify(p.body)).not.toContain('ABC');
    expect(p.body.bilgiler).toContainEqual(['Plaka', 'TR plakalı · 34']);
    expect(p.body.hasar.ozet).toBe('1 lokal boya, değişen yok');
    expect(p.body.fotolar).toHaveLength(6);
    const foto = await app.inject({ method: 'GET', url: p.body.fotolar[0] });
    expect(foto.headers['content-type']).toBe('image/jpeg');
    expect((await app.inject({ method: 'GET', url: `/araclar/${no}/ekspertiz` })).statusCode).toBe(200);
    // Telefon yalnızca girişli kullanıcıya
    expect((await call(app, 'GET', `/araclar/${no}/iletisim`)).status).toBe(401);
    const alici = await login('+905339990009');
    expect((await call(app, 'GET', `/araclar/${no}/iletisim`, undefined, alici.token)).body.phone).toBe(
      '+905339990001',
    );
    // Galeri profilinde
    expect((await call(app, 'GET', '/galeriler/yildiz-otomotiv')).body.portfoy.toplam).toBe(1);
    expect((await call(app, 'GET', '/galeriler/yildiz-otomotiv/araclar')).body).toHaveLength(1);

    // Aynı plakayla ikinci açık ilan olmaz
    const ikinci = await call(app, 'POST', base, arac(), g.token);
    await fotolar(g.token, g.accountId, ikinci.body.id);
    expect((await call(app, 'POST', `${base}/${ikinci.body.id}/submit`, undefined, g.token)).status).toBe(
      409,
    );

    // Satıldı: hemen kalkar, düzenlenemez
    expect((await call(app, 'POST', `${base}/${id}/sold`, undefined, g.token)).body.durum).toBe('SOLD');
    expect((await call(app, 'GET', `/araclar/${no}`)).status).toBe(404);
    expect((await call(app, 'PUT', `${base}/${id}`, arac(), g.token)).status).toBe(409);
    await expect(db.portfolioVehicle.delete({ where: { id } })).rejects.toThrow();
  });

  it('e-Devlet kimliği gerekir; yetki yoksa yayınlanamaz; plaka değişince ve süre dolunca yeniden sorgu', async () => {
    const g = await galeri('+905339990002', 'Kaya Motors', 'deneme', false);
    const base = `/gallery/${g.accountId}/portfolio`;
    const c = await call(app, 'POST', base, arac({ plaka: '06 AB 1230' }), g.token);
    const id = c.body.id as string;
    await fotolar(g.token, g.accountId, id);
    // Galerinin yetkilisi e-Devlet ile doğrulanmadan EİDS'e sorulamaz
    const k = await call(app, 'POST', `${base}/${id}/submit`, undefined, g.token);
    expect(k.status).toBe(409);
    expect(k.body.code).toBe('eids_kimlik');
    expect(
      (await call(app, 'GET', `/eids/kimlik?hesap=${g.accountId}`, undefined, g.token)).body,
    ).toMatchObject({
      galeri: true,
      gecerli: false,
    });
    await eidsDogrula(app, g.token, g.accountId);
    const kim = await db.eidsIdentity.findFirstOrThrow({ where: { accountId: g.accountId } });
    expect(kim).toMatchObject({ taxNo: '1234567890', phone: '+905339990002', firstName: 'DENEME' });

    // "0" ile biten plaka: araç sahibi galeriye yetki vermemiş (ERR-300)
    const red = await call(app, 'POST', `${base}/${id}/submit`, undefined, g.token);
    expect(red.body.durum).toBe('REJECTED');
    expect(red.body.not).toContain('yetki');
    expect(await db.eidsCheck.count({ where: { vehicleId: id, status: 'REJECTED' } })).toBe(1);
    await call(app, 'PUT', `${base}/${id}`, arac({ plaka: '06 AB 1231' }), g.token);
    expect((await call(app, 'POST', `${base}/${id}/submit`, undefined, g.token)).body.durum).toBe(
      'PUBLISHED',
    );

    // Yayındaki aracın plakası değişirse anında yeniden sorulur: yetki yoksa değişiklik kaydedilmez
    expect((await call(app, 'PUT', `${base}/${id}`, arac({ plaka: '06 AB 1230' }), g.token)).status).toBe(
      422,
    );
    const u = await call(app, 'PUT', `${base}/${id}`, arac({ plaka: '06 AB 1232' }), g.token);
    expect(u.body.durum).toBe('PUBLISHED');

    // Aynı araç başka galeride de ilanda olabilir; ilanlar birbirini fiyatıyla gösterir (plaka görünmez)
    const g2 = await galeri('+905339990012', 'Deniz Oto');
    const c2 = await call(
      app,
      'POST',
      `/gallery/${g2.accountId}/portfolio`,
      arac({ plaka: '06 AB 1232' }),
      g2.token,
    );
    await fotolar(g2.token, g2.accountId, c2.body.id);
    const s2 = await call(
      app,
      'POST',
      `/gallery/${g2.accountId}/portfolio/${c2.body.id}/submit`,
      undefined,
      g2.token,
    );
    expect(s2.body.durum).toBe('PUBLISHED');
    const sayfa = await call(app, 'GET', `/araclar/${u.body.no}`);
    expect(sayfa.body.digerIlanlar).toEqual([
      expect.objectContaining({ no: s2.body.no, galeri: 'Deniz Oto', fiyat: expect.any(Number) }),
    ]);
    expect(JSON.stringify(sayfa.body)).not.toContain('1232');

    // EİDS ilan süresi dolunca yeniden sorulur: yetki sürüyorsa yeni süre, yoksa yayından kalkar
    await db.portfolioVehicle.update({ where: { id }, data: { eidsUntil: new Date(Date.now() - 1000) } });
    expect(await portfolio.eidsSuresi()).toBe(0);
    expect(
      (await db.portfolioVehicle.findUniqueOrThrow({ where: { id } })).eidsUntil?.getTime(),
    ).toBeGreaterThan(Date.now());
    await db.portfolioVehicle.update({
      where: { id },
      data: { eidsUntil: new Date(Date.now() - 1000), plate: '06AB1240' },
    });
    expect(await portfolio.eidsSuresi()).toBe(1);
    const kalkti = await db.portfolioVehicle.findUniqueOrThrow({ where: { id } });
    expect(kalkti.status).toBe('PASSIVE');
    expect(await db.outboxEvent.count({ where: { type: 'portfoy.eids_reddedildi' } })).toBeGreaterThan(0);
    // Yeniden yayına alırken süre dolmuşsa yeniden sorulur
    expect((await call(app, 'POST', `${base}/${id}/activate`, undefined, g.token)).status).toBe(422);
    await db.portfolioVehicle.update({ where: { id }, data: { plate: '06AB1232' } });
    expect((await call(app, 'POST', `${base}/${id}/activate`, undefined, g.token)).body.durum).toBe(
      'PUBLISHED',
    );

    const parca = await call(
      app,
      'POST',
      base,
      {
        kategori: 'otomotiv-ekipmanlari',
        markaAd: 'Fren sistemi',
        modelAd: 'Balata',
        yil: 2018,
        km: 0,
        fiyat: 3_000_000,
        fiyatBeyani: true,
      },
      g.token,
    );
    expect(parca.status).toBe(201);
    await fotolar(g.token, g.accountId, parca.body.id);
    expect((await call(app, 'POST', `${base}/${parca.body.id}/submit`, undefined, g.token)).body.durum).toBe(
      'PUBLISHED',
    );
  });

  it('satış temsilcisi yalnızca kendi aracını düzenler; deneme sınırı; deneme bitince yazma kapanır', async () => {
    const g = await galeri('+905339990003', 'Ege Oto');
    const base = `/gallery/${g.accountId}/portfolio`;
    const sahibin = await call(app, 'POST', base, arac({ plaka: '35 AB 101' }), g.token);
    const satis = await login('+905339990004');
    const satisId = (await db.user.findUniqueOrThrow({ where: { phone: '+905339990004' } })).id;
    await db.accountMember.create({ data: { accountId: g.accountId, userId: satisId, role: 'SALES' } });
    const kendi = await call(app, 'POST', base, arac({ plaka: '35 AB 102' }), satis.token);
    expect(kendi.body.atanan).toBe(satisId);
    expect(
      (await call(app, 'PUT', `${base}/${kendi.body.id}`, arac({ km: 70000 }), satis.token)).status,
    ).toBe(200);
    expect(
      (await call(app, 'PUT', `${base}/${sahibin.body.id}`, arac({ km: 70000 }), satis.token)).status,
    ).toBe(403);

    // Deneme: 15 araç
    for (let i = 3; i <= 15; i++) await call(app, 'POST', base, arac({ plaka: `35 AB ${100 + i}` }), g.token);
    const fazla = await call(app, 'POST', base, arac({ plaka: '35 AB 199' }), g.token);
    expect(fazla.status).toBe(409);
    expect(fazla.body.message).toContain('15');

    await db.gallery.update({
      where: { accountId: g.accountId },
      data: { trialEndsAt: new Date(Date.now() - DAY) },
    });
    expect((await call(app, 'PUT', `${base}/${kendi.body.id}`, arac(), g.token)).status).toBe(403);
    expect((await call(app, 'GET', base, undefined, g.token)).status).toBe(200); // görüntüleme açık
  });
});

describe('toplu yükleme ve API (Karar 07.2, 07.3)', () => {
  it('şablon, önizleme, içe aktarma, stok no ile güncelleme', async () => {
    const g = await galeri('+905339990005', 'Bursa Premium');
    const base = `/gallery/${g.accountId}/portfolio`;
    const t = await app.inject({
      method: 'GET',
      url: `${base}/template`,
      headers: { authorization: `Bearer ${g.token}` },
    });
    const sheet = readFirstSheet(new Uint8Array(t.rawPayload));
    expect(sheet[0]).toEqual(BULK_COLUMNS.map(([b]) => b));

    const baslik = BULK_COLUMNS.map(([b]) => b).join(';');
    const csv = [
      baslik,
      'S-1;Otomobil;BMW;3 Serisi;320i;M Sport;2020;62.000;Benzin;Otomatik;Beyaz;2.390.000;16 ABC 123;A12345;15.03.2020;12000;E;E;Bakımlı, temiz',
      'S-2;Otomobil;Togg;T10X;;;2024;10000;Elektrik;Otomatik;Beyaz;1.900.000;16 ABC 124;B12345;01.02.2024;0;H;E;',
      'S-3;Otomobil;BMW;3 Serisi;320i;Luxury;2019;;Benzin;Otomatik;Gri;1.900.000;16 ABC 125;C12345;01.02.2019;0;H;E;',
    ].join('\n');
    const on = await raw(`${base}/bulk?onizle=1`, g.token, Buffer.from(csv), 'text/csv');
    expect(on.status).toBe(200);
    expect(on.body).toMatchObject({ toplam: 3, hazir: 1, yeni: 1 });
    expect(on.body.hatalar.map((h: { satir: number }) => h.satir)).toEqual([3, 4]);
    expect(on.body.hatalar[0].hata).toContain('Togg');
    expect(on.body.hatalar[1].hata).toContain('Luxury');
    expect(await db.portfolioVehicle.count({ where: { accountId: g.accountId } })).toBe(0); // önizleme yazmaz

    const ice = await raw(`${base}/bulk`, g.token, Buffer.from(csv), 'text/csv');
    expect(ice.body).toMatchObject({ eklendi: 1, guncellendi: 0, hatali: 2 });
    const v = await db.portfolioVehicle.findFirstOrThrow({
      where: { accountId: g.accountId, externalId: 'S-1' },
    });
    expect(v).toMatchObject({ km: 62000, plate: '16ABC123', status: 'DRAFT', description: 'Bakımlı, temiz' });
    // Aynı stok no tekrar gelince güncellenir
    const ikinci = await raw(
      `${base}/bulk`,
      g.token,
      Buffer.from(csv.replace('2.390.000', '2.350.000')),
      'text/csv',
    );
    expect(ikinci.body).toMatchObject({ eklendi: 0, guncellendi: 1 });
    expect(Number((await db.portfolioVehicle.findUniqueOrThrow({ where: { id: v.id } })).priceTl)).toBe(
      2_350_000,
    );
  });

  it('toplu yükleme yardımı: karışık adlar kataloğa bağlanır, boş açıklamaya taslak (Karar 42)', async () => {
    const g = await galeri('+905339990015', 'Yardım Oto');
    const base = `/gallery/${g.accountId}/portfolio`;
    const csv = [
      BULK_COLUMNS.map(([b]) => b).join(';'),
      'Y-1;Otomobil;bmw;3serisi;3.20i;;2020;62000;Benzin;Otomatik;Beyaz;2.390.000;16 ABC 223;A22345;15.03.2020;0;H;E;',
      'Y-2;Otomobil;;;BMW 320i;;2021;30000;Dizel;Otomatik;Siyah;2.500.000;16 ABC 224;B22345;01.02.2021;8500;E;E;',
    ].join('\n');
    // Anahtar kapalıyken birebir ad gerekir
    const kapali = await raw(`${base}/bulk?onizle=1`, g.token, Buffer.from(csv), 'text/csv');
    expect(kapali.body.asistan).toBeNull();
    expect(kapali.body.hatalar[0].hata).toContain('3serisi');

    const sahip = (await loginAs(app, await createStaff(db, 'OWNER'))).token;
    await staffCall(app, 'PATCH', '/staff/flags/toplu_portfoy', { enabled: true, percent: 100 }, sahip);
    const on = await raw(`${base}/bulk?onizle=1`, g.token, Buffer.from(csv), 'text/csv');
    expect(on.body).toMatchObject({ toplam: 2, hazir: 2, asistan: { baglanan: 2, aciklama: 2 } });
    expect(on.body.bilgiler[0]).toEqual({
      satir: 2,
      arac: '2020 bmw 3serisi 3.20i',
      not: 'Katalogla bağlandı: “bmw 3serisi 3.20i” → BMW 3 Serisi 320i · Açıklama taslağı yazıldı',
    });
    const ice = await raw(`${base}/bulk`, g.token, Buffer.from(csv), 'text/csv');
    expect(ice.body).toMatchObject({ eklendi: 2 });
    const [y1, y2] = await db.portfolioVehicle.findMany({
      where: { accountId: g.accountId },
      orderBy: { externalId: 'asc' },
    });
    expect(y1).toMatchObject({ makeKey: 'bmw', seriesKey: 'bmw/3-serisi', modelKey: 'bmw/3-serisi/320i' });
    expect(y1?.description).toBe(
      '2020 BMW 3 Serisi 320i · 62.000 km, benzin, otomatik, beyaz. Tramer kaydı yok.',
    );
    expect(y2).toMatchObject({ makeKey: 'bmw', seriesKey: 'bmw/3-serisi', modelKey: 'bmw/3-serisi/320i' });
    expect(y2?.description).toContain('Tramer kaydı 8.500 TL. Takasa uygun.');
  });

  it('API anahtarı yalnızca Kurumsal pakette; stok no ile ekle, listele, satıldı', async () => {
    const g = await galeri('+905339990006', 'Anadolu Oto');
    const base = `/gallery/${g.accountId}/portfolio`;
    expect((await call(app, 'POST', `${base}/api-keys`, { ad: 'Stok sistemi' }, g.token)).status).toBe(403);
    await db.gallery.update({ where: { accountId: g.accountId }, data: { plan: 'kurumsal' } });
    const k = await call(app, 'POST', `${base}/api-keys`, { ad: 'Stok sistemi' }, g.token);
    expect(k.body.anahtar).toMatch(/^rgk_/);
    const liste = await call(app, 'GET', `${base}/api-keys`, undefined, g.token);
    expect(JSON.stringify(liste.body)).not.toContain(k.body.anahtar);

    const api = (method: 'GET' | 'PUT' | 'POST', url: string, body?: object) =>
      app
        .inject({ method, url, payload: body, headers: { authorization: `Bearer ${k.body.anahtar}` } })
        .then((r) => ({ status: r.statusCode, body: JSON.parse(r.body) }));
    expect((await app.inject({ method: 'GET', url: '/entegrasyon/v1/araclar' })).statusCode).toBe(401);
    const put = await api('PUT', '/entegrasyon/v1/araclar/STK-77', arac({ plaka: '41 AB 777' }));
    expect(put.status).toBe(200);
    expect(put.body.durum).toBe('DRAFT');
    await api('PUT', '/entegrasyon/v1/araclar/STK-77', arac({ plaka: '41 AB 777', fiyat: 2_200_000 }));
    const l = await api('GET', '/entegrasyon/v1/araclar');
    expect(l.body).toEqual([expect.objectContaining({ stokNo: 'STK-77', fiyat: 2_200_000 })]);
    expect((await api('POST', '/entegrasyon/v1/araclar/STK-77/satildi')).body.durum).toBe('SOLD');

    await call(app, 'DELETE', `${base}/api-keys/${k.body.id}`, undefined, g.token);
    expect((await api('GET', '/entegrasyon/v1/araclar')).status).toBe(403);
  });

  it('kopya fotoğraf: başka galerinin ilanındaki fotoğrafın küçültülmüş kopyası kural şikâyeti açar', async () => {
    // Desenli gerçek görsel: sol yarı açık, sağ yarı koyu, ortada şerit
    const desen = (w: number, h: number) =>
      sharp({ create: { width: w, height: h, channels: 3, background: '#F0F0F0' } })
        .composite([
          {
            input: { create: { width: Math.round(w / 2), height: h, channels: 3, background: '#202020' } },
            left: Math.round(w / 2),
            top: 0,
          },
          {
            input: {
              create: { width: w, height: Math.round(h / 8), channels: 3, background: '#808080' },
            },
            left: 0,
            top: Math.round(h / 3),
          },
        ])
        .jpeg({ quality: 90 })
        .toBuffer();
    const a = await galeri('+905339990091', 'Asıl Otomotiv');
    const b = await galeri('+905339990092', 'Kopya Otomotiv');
    const ca = await call(
      app,
      'POST',
      `/gallery/${a.accountId}/portfolio`,
      arac({ plaka: '34 KPY 001' }),
      a.token,
    );
    const cb = await call(
      app,
      'POST',
      `/gallery/${b.accountId}/portfolio`,
      arac({ plaka: '34 KPY 002' }),
      b.token,
    );
    const yukle = (g: { token: string; accountId: string }, id: string, body: Buffer) =>
      raw(`/gallery/${g.accountId}/portfolio/${id}/photos`, g.token, body, 'image/jpeg');
    expect((await yukle(a, ca.body.id, await desen(1200, 800))).status).toBe(201);
    // Aynı galerinin kendi fotoğrafını tekrar kullanması şikâyet açmaz
    const ca2 = await call(
      app,
      'POST',
      `/gallery/${a.accountId}/portfolio`,
      arac({ plaka: '34 KPY 003' }),
      a.token,
    );
    expect((await yukle(a, ca2.body.id, await desen(1200, 800))).status).toBe(201);
    expect(await db.report.count({ where: { reason: 'kopya_foto' } })).toBe(0);

    // Başka galeri küçültülmüş kopyayı yükler: yükleme olur, şikâyet açılır (bir kez)
    expect((await yukle(b, cb.body.id, await desen(600, 400))).status).toBe(201);
    expect((await yukle(b, cb.body.id, await desen(800, 533))).status).toBe(201);
    const r = await db.report.findMany({ where: { reason: 'kopya_foto' } });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      source: 'kural',
      targetType: 'arac',
      targetId: cb.body.id,
      targetAccountId: b.accountId,
      priority: 'yuksek',
    });
    expect(r[0]?.signals[0]).toMatch(/^Araç No \d+ \(Asıl Otomotiv\) ile aynı fotoğraf$/);
    expect(await db.outboxEvent.count({ where: { type: 'sikayet.acildi' } })).toBeGreaterThan(0);

    // Farklı görsel şikâyet açmaz
    const farkli = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#3366FF' } })
      .composite([
        {
          input: { create: { width: 200, height: 600, channels: 3, background: '#FFCC00' } },
          left: 0,
          top: 0,
        },
      ])
      .jpeg()
      .toBuffer();
    const cb2 = await call(
      app,
      'POST',
      `/gallery/${b.accountId}/portfolio`,
      arac({ plaka: '34 KPY 004' }),
      b.token,
    );
    expect((await yukle(b, cb2.body.id, farkli)).status).toBe(201);
    expect(await db.report.count({ where: { reason: 'kopya_foto' } })).toBe(1);
  });
});
