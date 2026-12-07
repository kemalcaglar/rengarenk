import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { uuidv7 } from '@rengarenk/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/database/prisma.js';
import { GarageService } from '../src/garage/garage.service.js';
import { NotificationService } from '../src/notifications/notification.service.js';
import { NotificationEvents } from '../src/notifications/notification-events.js';
import { DemandSearchService } from '../src/search/demand-search.service.js';
import { STORAGE, type Storage } from '../src/storage/storage.service.js';
import { call, createTestApp, uyeOl } from './helpers.js';
import { createStaff, loginAs, staffCall } from './staff-helpers.js';

let app: NestFastifyApplication;
let db: Db;

beforeAll(async () => {
  ({ app, db } = await createTestApp());
  const bmw = await db.catalogMake.create({ data: { id: uuidv7(), key: 'bmw', name: 'BMW' } });
  const s = await db.catalogSeries.create({
    data: { id: uuidv7(), key: 'bmw/3-serisi', makeId: bmw.id, name: '3 Serisi', categories: ['otomobil'] },
  });
  await db.catalogModel.create({
    data: { id: uuidv7(), key: 'bmw/3-serisi/320i', makeId: bmw.id, seriesId: s.id, name: '320i' },
  });
});
afterAll(() => app.close());

async function login(phone: string, ad: [string, string]) {
  const v = { body: await uyeOl(app, phone) };
  const token = v.body.accessToken as string;
  await call(app, 'PATCH', '/me', { firstName: ad[0], lastName: ad[1] }, token);
  const userId = (await db.user.findUniqueOrThrow({ where: { phone }, select: { id: true } })).id;
  return { token, userId };
}

async function talep(token: string) {
  const d = await call(app, 'POST', '/demands', { kategori: 'otomobil' }, token);
  const data = {
    alanlar: {
      model: { make: 'bmw', series: 'bmw/3-serisi', model: 'bmw/3-serisi/320i' },
      konum: { il: 'İstanbul', ilce: 'Kadıköy' },
    },
    alternatifler: [{ butce: { min: 2_000_000, max: 2_500_000 }, yil: { min: 2019, max: 2023 } }],
  };
  await call(app, 'PATCH', `/demands/${d.body.id}`, { data, step: 6 }, token);
  const p = await call(app, 'POST', `/demands/${d.body.id}/publish`, {}, token);
  expect(p.status).toBe(200);
  return { id: d.body.id as string, no: p.body.no as number };
}

const olaylar = () => new NotificationEvents(db, app.get(NotificationService), app.get(DemandSearchService));

describe('Talepler ve portföy (YonetimPazar.dc.html › talep; Karar 53)', () => {
  it('talepte düzeltme iste, kategori öner, gizle; araçta belge iste, gizle; sahibine gerekçeyle bildirilir', async () => {
    const alici = await login('+905339990011', ['Ayşe', 'Yılmaz']);
    const t1 = await talep(alici.token);
    const t2 = await talep((await login('+905339990013', ['Deniz', 'Ak'])).token);
    const t3 = await talep((await login('+905339990014', ['Selin', 'Kara'])).token);
    const mod = (await loginAs(app, await createStaff(db, 'MODERATOR'))).token;
    const finans = (await loginAs(app, await createStaff(db, 'FINANCE'))).token;
    expect((await staffCall(app, 'GET', '/staff/listings/talep', undefined, finans)).status).toBe(403);

    const liste = (await staffCall(app, 'GET', '/staff/listings/talep', undefined, mod)).body;
    expect(liste.find((r: { id: string }) => r.id === t1.id)).toMatchObject({
      alt: `No ${t1.no} · Ayşe Y. · İstanbul`,
      b: 'Otomobil',
      c: '0',
      durum: 'Yayında',
      ton: 'yesil',
      url: `/talep/${t1.no}`,
    });

    // Düzeltme iste: talep yayında kalır, not sahibinin Taleplerim'inde ve bildiriminde
    const gerekce = 'Başlık aradığın aracı anlatmıyor; marka ve modeli yazar mısın?';
    const d = await staffCall(
      app,
      'POST',
      '/staff/listings/talep/islem',
      { ids: [t1.id], islem: 'duzeltme', gerekce },
      mod,
    );
    expect(d.body).toEqual({ yapilan: 1, atlanan: [], notlar: [] });
    expect(await olaylar().handle('talep.calisan_duzeltme', { demandId: t1.id })).toBe(1);
    const bildirim = await db.notification.findFirstOrThrow({
      where: { userId: alici.userId, sablon: 'talep.calisan_duzeltme' },
    });
    expect(bildirim.metin).toContain(gerekce);
    const mine = (await call(app, 'GET', '/demands/mine', undefined, alici.token)).body;
    expect(mine.items.find((x: { id: string }) => x.id === t1.id).duzeltme).toMatchObject({
      alanlar: [],
      not: gerekce,
    });

    // Kategori öner: talep yerinde kalır, "Kategori öneriliyor"
    const kat = (await call(app, 'GET', '/categories')).body.find(
      (c: { slug: string }) => c.slug !== 'otomobil',
    );
    expect(
      (
        await staffCall(
          app,
          'POST',
          '/staff/listings/talep/islem',
          {
            ids: [t2.id],
            islem: 'kategori',
            gerekce: 'Talebin bu kategoride daha çok satıcıya ulaşır.',
            kategori: kat.slug,
          },
          mod,
        )
      ).body,
    ).toEqual({ yapilan: 1, atlanan: [], notlar: [] });
    expect(await olaylar().handle('talep.kategori_onerisi', { demandId: t2.id, gerekce: 'x' })).toBe(1);

    // Gizle: çalışan kaynaklı moderasyon kararı, gerekçe karar notunda; ikinci kez gizlenmez
    const g = await staffCall(
      app,
      'POST',
      '/staff/listings/talep/islem',
      { ids: [t3.id], islem: 'gizle', gerekce: 'Talep, satış ilanı gibi yazılmış.' },
      mod,
    );
    expect(g.body).toEqual({ yapilan: 1, atlanan: [], notlar: [] });
    expect(await db.demand.findUniqueOrThrow({ where: { id: t3.id } })).toMatchObject({
      status: 'PASSIVE',
      passiveReason: 'moderasyon',
    });
    expect(await db.report.findFirstOrThrow({ where: { targetId: t3.id, source: 'calisan' } })).toMatchObject(
      { decision: 'gizle', decisionNote: 'Talep, satış ilanı gibi yazılmış.', status: 'kapali' },
    );
    expect(
      (
        await staffCall(
          app,
          'POST',
          '/staff/listings/talep/islem',
          { ids: [t3.id], islem: 'gizle', gerekce: 'Talep, satış ilanı gibi yazılmış.' },
          mod,
        )
      ).body,
    ).toEqual({ yapilan: 0, atlanan: [`No ${t3.no}`], notlar: [] });

    const sonra = (await staffCall(app, 'GET', '/staff/listings/talep', undefined, mod)).body;
    const durum = (id: string) => sonra.find((r: { id: string }) => r.id === id);
    expect(durum(t1.id)).toMatchObject({ durum: 'Düzeltme istendi', ton: 'sari' });
    expect(durum(t2.id)).toMatchObject({ durum: 'Kategori öneriliyor', b: `Otomobil → ${kat.name}` });
    expect(durum(t3.id)).toMatchObject({ durum: 'Gizlendi', ton: 'kirmizi' });

    // Portföy: galeri ve araç
    const galerici = await login('+905339990012', ['Okan', 'Bulut']);
    const accountId = uuidv7();
    await db.account.create({
      data: { id: accountId, kind: 'BUSINESS', name: 'Liste Oto', businessKind: 'DEALER' },
    });
    await db.accountMember.create({ data: { accountId, userId: galerici.userId, role: 'OWNER' } });
    const applicationId = uuidv7();
    await db.galleryApplication.create({
      data: {
        id: applicationId,
        userId: galerici.userId,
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
        slug: 'liste-oto',
        businessKind: 'DEALER',
        displayName: 'Liste Oto',
        legalName: 'Liste Otomotiv Ltd. Şti.',
        taxNo: '1234567892',
        taxOffice: 'Kadıköy',
        mersisNo: '0123456789000017',
        il: 'İstanbul',
        ilce: 'Kadıköy',
        address: 'Moda Cad. No: 3',
        plan: 'profesyonel',
        applicationId,
        approvedAt: new Date(),
      },
    });
    const kategori = await db.category.findFirstOrThrow({ where: { slug: 'otomobil' } });
    const arac = await db.portfolioVehicle.create({
      data: {
        id: uuidv7(),
        accountId,
        categoryId: kategori.id,
        makeKey: 'bmw',
        seriesKey: 'bmw/3-serisi',
        modelKey: 'bmw/3-serisi/320i',
        year: 2020,
        km: 40_000,
        priceTl: 1_920_000n,
        damage: { parcalar: {} },
        status: 'PUBLISHED',
        publishedAt: new Date(),
        createdBy: galerici.userId,
      },
    });
    const araclar = (await staffCall(app, 'GET', '/staff/listings/arac', undefined, mod)).body;
    expect(araclar[0]).toMatchObject({
      ad: '2020 BMW 3 Serisi 320i',
      alt: 'Liste Oto · İstanbul',
      b: 'Doğrulanmadı',
      c: '₺1.920.000',
      durum: 'Yayında',
    });
    const not = 'Araç için güncel ekspertiz raporunu yükler misin?';
    await staffCall(
      app,
      'POST',
      '/staff/listings/arac/islem',
      { ids: [arac.id], islem: 'belge', gerekce: not },
      mod,
    );
    const olay = await db.outboxEvent.findFirstOrThrow({ where: { type: 'portfoy.belge_istendi' } });
    expect(olay.payload).toEqual({ vehicleId: arac.id, not });
    expect(await olaylar().handle('portfoy.belge_istendi', olay.payload as Record<string, unknown>)).toBe(1);
    await staffCall(
      app,
      'POST',
      '/staff/listings/arac/islem',
      {
        ids: [arac.id],
        islem: 'gizle',
        gerekce: 'Araç fotoğrafları başka bir ilandan kopyalanmış görünüyor.',
      },
      mod,
    );
    expect(
      (await db.portfolioVehicle.findUniqueOrThrow({ where: { id: arac.id } })).moderatedAt,
    ).not.toBeNull();
    expect((await staffCall(app, 'GET', '/staff/listings/arac', undefined, mod)).body[0]).toMatchObject({
      durum: 'Gizlendi',
    });
  });

  it('yayından kaldır, yeniden yayına al, süre, düzeltme, fotoğraf, garaj ve toplu kaldırma (sahip kararı, 7 Aralık 2026)', async () => {
    const sahip = await login('+905339990021', ['Can', 'Er']);
    const a = await talep(sahip.token);
    const mod = (await loginAs(app, await createStaff(db, 'MODERATOR'))).token;
    const destek = (await loginAs(app, await createStaff(db, 'SUPPORT'))).token;
    const yonetici = (await loginAs(app, await createStaff(db, 'ADMIN'))).token;
    const islem = (tur: string, b: object, t = mod) =>
      staffCall(app, 'POST', `/staff/listings/${tur}/islem`, b, t);
    const gerekce = 'Talep, Rengarenksite kullanım koşullarına uymadığı için yayından kaldırıldı.';

    // Destek listeyi görür, süreyi uzatır; kaldıramaz
    expect((await staffCall(app, 'GET', '/staff/listings/talep', undefined, destek)).status).toBe(200);
    expect((await islem('talep', { ids: [a.id], islem: 'kaldir', gerekce }, destek)).status).toBe(403);

    // Yayından kaldır: moderasyon kaydı açılmaz, sahibi yeniden yayına alamaz, gerekçe Taleplerim'de
    expect((await islem('talep', { ids: [a.id], islem: 'kaldir', gerekce })).body).toEqual({
      yapilan: 1,
      atlanan: [],
      notlar: [],
    });
    expect(await db.demand.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({
      status: 'PASSIVE',
      passiveReason: 'yonetim',
      staffRemovedNote: gerekce,
    });
    expect(await db.report.count({ where: { targetId: a.id } })).toBe(0);
    const olay = await db.outboxEvent.findFirstOrThrow({ where: { type: 'ilan.kaldirildi' } });
    expect(await olaylar().handle('ilan.kaldirildi', olay.payload as Record<string, unknown>)).toBe(1);
    expect(
      (await db.notification.findFirstOrThrow({ where: { userId: sahip.userId, sablon: 'ilan.kaldirildi' } }))
        .metin,
    ).toContain(gerekce);
    const yeniden = await call(app, 'POST', `/demands/${a.id}/activate`, {}, sahip.token);
    expect(yeniden.status).toBe(409);
    expect(yeniden.body.message).toContain('Rengarenksite ekibi');
    const mine = (await call(app, 'GET', '/demands/mine', undefined, sahip.token)).body;
    expect(mine.items.find((x: { id: string }) => x.id === a.id).yonetimNotu).toBe(gerekce);
    const satir = (await staffCall(app, 'GET', '/staff/listings/talep', undefined, mod)).body.find(
      (r: { id: string }) => r.id === a.id,
    );
    expect(satir).toMatchObject({ durum: 'Kaldırıldı', ton: 'kirmizi' });

    // Yeniden yayına al
    const tamam = 'İnceleme tamamlandı; talebin yeniden yayında.';
    expect((await islem('talep', { ids: [a.id], islem: 'yayinla', gerekce: tamam })).body.yapilan).toBe(1);
    expect(await db.demand.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({
      status: 'PUBLISHED',
      passiveReason: null,
      staffRemovedNote: null,
    });

    // Moderasyonla gizlenen talep de geri gelir; karar geri alınmış sayılır
    await islem('talep', { ids: [a.id], islem: 'gizle', gerekce: 'Talep, satış ilanı gibi yazılmış.' });
    await islem('talep', { ids: [a.id], islem: 'yayinla', gerekce: tamam });
    expect((await db.demand.findUniqueOrThrow({ where: { id: a.id } })).status).toBe('PUBLISHED');
    expect((await db.report.findFirstOrThrow({ where: { targetId: a.id } })).reversedAt).not.toBeNull();

    // Süre: ücretsiz, süresi dolmuş talep yeni tarihle yayına girer
    const ileri = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
    const sure = (ids: string[]) =>
      staffCall(
        app,
        'POST',
        '/staff/listings/talep/sure',
        { ids, bitis: ileri, gerekce: 'Destek isteğiyle uzatıldı.' },
        destek,
      );
    expect((await sure([a.id])).body.yapilan).toBe(1);
    expect(
      (await db.demand.findUniqueOrThrow({ where: { id: a.id } })).expiresAt?.toISOString().slice(0, 10),
    ).toBe(ileri);
    await db.demand.update({
      where: { id: a.id },
      data: { status: 'PASSIVE', passiveReason: 'sure_doldu', expiresAt: new Date(Date.now() - 86_400_000) },
    });
    expect((await sure([a.id])).body.yapilan).toBe(1);
    expect((await db.demand.findUniqueOrThrow({ where: { id: a.id } })).status).toBe('PUBLISHED');
    expect(await db.entitlementLedger.count({ where: { sourceType: 'demand_extension' } })).toBe(0);
    expect(
      (
        await staffCall(
          app,
          'POST',
          '/staff/listings/talep/sure',
          { ids: [a.id], bitis: '2020-01-01', gerekce: 'Geçmiş tarih denemesi' },
          destek,
        )
      ).status,
    ).toBe(400);

    // Başlık ve açıklama düzeltmesi sahibine bildirilir
    const duz = await staffCall(
      app,
      'POST',
      `/staff/listings/talep/${a.id}/duzenle`,
      {
        baslik: 'Temiz 320i arıyorum',
        aciklama: 'Bakımlı olsun.',
        gerekce: 'Başlıktaki telefon numarası kaldırıldı.',
      },
      mod,
    );
    expect(duz.status).toBe(200);
    expect(duz.body).toMatchObject({ baslik: 'Temiz 320i arıyorum', aciklama: 'Bakımlı olsun.' });
    const dOlay = await db.outboxEvent.findFirstOrThrow({ where: { type: 'ilan.duzenlendi' } });
    expect(await olaylar().handle('ilan.duzenlendi', dOlay.payload as Record<string, unknown>)).toBe(1);
    expect(
      (await db.notification.findFirstOrThrow({ where: { userId: sahip.userId, sablon: 'ilan.duzenlendi' } }))
        .baslik,
    ).toBe('Temiz 320i arıyorum: başlığını ve açıklamasını düzelttik');

    // Taslak salt okunur: ayrı listede, işlem yok, düzeltilemez
    const taslak = await call(app, 'POST', '/demands', { kategori: 'otomobil' }, sahip.token);
    const taslaklar = (await staffCall(app, 'GET', '/staff/listings/talep?taslak=1', undefined, mod)).body;
    expect(taslaklar.find((r: { id: string }) => r.id === taslak.body.id)).toMatchObject({
      durum: 'Taslak',
      url: null,
    });
    expect(
      (await staffCall(app, 'GET', `/staff/listings/talep/${taslak.body.id}/detay`, undefined, mod)).body
        .islemler,
    ).toEqual([]);
    expect(
      (
        await staffCall(
          app,
          'POST',
          `/staff/listings/talep/${taslak.body.id}/duzenle`,
          { baslik: 'x', gerekce: 'Taslak denemesi yapılıyor' },
          mod,
        )
      ).status,
    ).toBe(400);

    // Garaj aracı: kaldırılınca beklemeye düşer, sahibi etkin yapamaz; geri alınınca etkin olur; fotoğraf kaldırılır
    const kategori = await db.category.findFirstOrThrow({ where: { slug: 'otomobil' } });
    const g = await db.garageVehicle.create({
      data: {
        id: uuidv7(),
        userId: sahip.userId,
        categoryId: kategori.id,
        makeKey: 'bmw',
        seriesKey: 'bmw/3-serisi',
        year: 2018,
        km: 90_000,
        damage: { parcalar: {} },
        il: 'İstanbul',
        verify: 'DOGRULANDI',
      },
    });
    const storage = app.get<Storage>(STORAGE);
    await storage.put('garaj/test-foto', new Uint8Array([1, 2, 3]), 'image/jpeg');
    const gf = await db.garagePhoto.create({
      data: {
        id: uuidv7(),
        vehicleId: g.id,
        storageKey: 'garaj/test-foto',
        mime: 'image/jpeg',
        size: 3,
        sha256: 'x',
        sort: 0,
      },
    });
    const garajlar = (await staffCall(app, 'GET', '/staff/listings/garaj', undefined, mod)).body;
    expect(garajlar.find((r: { id: string }) => r.id === g.id)).toMatchObject({
      ad: '2018 BMW 3 Serisi',
      durum: 'Etkin',
      url: null,
    });
    const gd = (await staffCall(app, 'GET', `/staff/listings/garaj/${g.id}/detay`, undefined, mod)).body;
    expect(gd.fotolar).toEqual([{ id: gf.id, url: `listings/garaj/foto/${gf.id}` }]);
    const foto = await app.inject({
      method: 'GET',
      url: `/staff/${gd.fotolar[0].url}`,
      headers: { authorization: `Bearer ${mod}` },
    });
    expect(foto.statusCode).toBe(200);
    expect(foto.headers['content-type']).toBe('image/jpeg');
    await islem('garaj', {
      ids: [g.id],
      islem: 'kaldir',
      gerekce: 'Araç bilgileri eksik ya da tutarsız.',
      bildir: false,
    });
    expect(await db.garageVehicle.findUniqueOrThrow({ where: { id: g.id } })).toMatchObject({
      status: 'BEKLEMEDE',
    });
    await expect(app.get(GarageService).etkinYap(sahip.userId, g.id)).rejects.toThrow(/Rengarenksite ekibi/);
    await islem('garaj', { ids: [g.id], islem: 'yayinla', gerekce: tamam, bildir: false });
    expect(await db.garageVehicle.findUniqueOrThrow({ where: { id: g.id } })).toMatchObject({
      status: 'AKTIF',
      staffRemovedAt: null,
    });
    const fk = await staffCall(
      app,
      'POST',
      `/staff/listings/garaj/foto/${gf.id}/kaldir`,
      { gerekce: 'Fotoğrafta plaka okunuyor.', bildir: false },
      mod,
    );
    expect(fk.body.fotolar).toEqual([]);

    // Toplu kaldırma yalnızca Sahip ve Yönetici
    const toplu = { gerekce: 'Hesapla ilgili inceleme sürüyor.', bildir: false };
    expect(
      (await staffCall(app, 'POST', `/staff/listings/kullanici/${sahip.userId}/kaldir`, toplu, mod)).status,
    ).toBe(403);
    const tb = await staffCall(
      app,
      'POST',
      `/staff/listings/kullanici/${sahip.userId}/kaldir`,
      toplu,
      yonetici,
    );
    expect(tb.body).toEqual({ talep: 1, arac: 0, garaj: 1 });
    expect((await db.demand.findUniqueOrThrow({ where: { id: a.id } })).passiveReason).toBe('yonetim');
  });
});
