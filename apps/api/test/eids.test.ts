import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { uuidv7 } from '@rengarenk/db';
import { gallerySlug } from '@rengarenk/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/database/prisma.js';
import { EidsService, gsmBicimi } from '../src/eids/eids.service.js';
import { BakanlikEids, EidsUlasilamadi, gecerliGuid, hataAyir, tarihOku } from '../src/eids/eids-provider.js';
import { FeatureFlagService } from '../src/flags/feature-flag.service.js';
import { GarageService } from '../src/garage/garage.service.js';
import type { MemorySmsSender } from '../src/sms/console.sender.js';
import { call, createTestApp, eidsDogrula, uyeOl } from './helpers.js';

let app: NestFastifyApplication;
let db: Db;
let sms: MemorySmsSender;

beforeAll(async () => {
  ({ app, db, sms } = await createTestApp());
  const bmw = await db.catalogMake.create({ data: { id: uuidv7(), key: 'bmw', name: 'BMW' } });
  const s = await db.catalogSeries.create({
    data: { id: uuidv7(), key: 'bmw/3-serisi', makeId: bmw.id, name: '3 Serisi', categories: ['otomobil'] },
  });
  await db.catalogModel.create({
    data: { id: uuidv7(), key: 'bmw/3-serisi/320i', makeId: bmw.id, seriesId: s.id, name: '320i' },
  });
  await db.featureFlag.upsert({
    where: { key: 'garaj' },
    create: { key: 'garaj', enabled: true, percent: 100 },
    update: { enabled: true, percent: 100 },
  });
  await app.get(FeatureFlagService).invalidate();
});
afterAll(() => app.close());

/** Bakanlığın sunucusunu taklit eden fetch: istekleri kaydeder, sırayla yanıt verir */
function sahteBakanlik(yanitlar: { status: number; body: unknown }[]) {
  const istekler: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    istekler.push({ url, init });
    const y = yanitlar.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(y.body), { status: y.status });
  }) as unknown as typeof fetch;
  const p = new BakanlikEids({
    firmaKodu: '11111111-2222-3333-4444-555555555555',
    kullanici: 'rengarenk',
    sifre: 'gizli',
    api: 'https://ws.gtb.gov.tr:8443',
    oturum: 'https://eids.ticaret.gov.tr/oturum',
    fetch: f,
  });
  return { p, istekler };
}

describe('EİDS: Bakanlık bağdaştırıcısı (Faz 1 ve Faz 2 belgeleri)', () => {
  it('giriş adresi, kullanıcı kodu ve hata kodları', async () => {
    const { p, istekler } = sahteBakanlik([
      {
        status: 200,
        body: { ad: 'AYŞE', soyad: 'YILMAZ', kullaniciKodu: '3fa85f64-5717-4562-b3fc-2c963f66afa6' },
      },
      {
        status: 200,
        // Bakanlığın gerçek hata yanıtı (31 Aralık 2026, sunucudan denendi): kullanıcı kodu boş GUID gelir
        body: {
          ad: null,
          soyad: null,
          kullaniciKodu: '00000000-0000-0000-0000-000000000000',
          hataMesaji: 'Yetki kodu hatalı veya geçerlilik süresi dolmuş!',
          hataKodu: 'TB-0002',
          girisTipi: null,
        },
      },
      {
        status: 400,
        body: { kullaniciKodu: '', islemSonucKodu: 'TB-0003', islemSonucMesaji: 'Temsil yetkisi yok' },
      },
      {
        status: 200,
        body: { kullaniciKodu: null, hataKodu: 'TB-0001', hataMesaji: 'Beklenmeyen bir hata oluştu!' },
      },
      { status: 401, body: {} },
    ]);
    expect(p.oturumAdresi()).toBe(
      'https://eids.ticaret.gov.tr/oturum?firmaKodu=11111111-2222-3333-4444-555555555555',
    );
    expect(await p.kullaniciKodu({ yetkiKodu: 'A'.repeat(20), gsmNo: '5321234567', vergiNo: null })).toEqual({
      ok: true,
      ad: 'AYŞE',
      soyad: 'YILMAZ',
      kullaniciKodu: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    });
    const ilk = istekler[0] as { url: string; init: RequestInit };
    expect(ilk.url).toBe('https://ws.gtb.gov.tr:8443/EidsApi/Kullanici/GetKullaniciKodu');
    expect((ilk.init.headers as Record<string, string>).authorization).toBe(
      `Basic ${Buffer.from('rengarenk:gizli').toString('base64')}`,
    );
    // Bireyselde vergi no gönderilmez (Bakanlık gerçek kişi sayar)
    expect(JSON.parse(ilk.init.body as string)).toEqual({ yetkiKodu: 'A'.repeat(20), gsmNo: '5321234567' });
    expect(
      await p.kullaniciKodu({ yetkiKodu: 'x', gsmNo: '5321234567', vergiNo: '1234567890' }),
    ).toMatchObject({
      ok: false,
      kod: 'TB-0002',
    });
    expect(JSON.parse((istekler[1] as { init: RequestInit }).init.body as string).vergiNo).toBe('1234567890');
    expect(await p.kullaniciKodu({ yetkiKodu: 'x', gsmNo: '5', vergiNo: '1' })).toMatchObject({
      ok: false,
      kod: 'TB-0003',
      mesaj: 'Temsil yetkisi yok',
    });
    // Bakanlık tarafının hatası ve erişim reddi: yeniden denenir, kişiye hata sayılmaz
    await expect(p.kullaniciKodu({ yetkiKodu: 'x', gsmNo: '5', vergiNo: null })).rejects.toBeInstanceOf(
      EidsUlasilamadi,
    );
    await expect(p.kullaniciKodu({ yetkiKodu: 'x', gsmNo: '5', vergiNo: null })).rejects.toThrow(
      'reddedildi',
    );
  });

  it('araç sorgusu: yetkili, yetki yok, kullanıcı kodu hatalı, istek hatası ve sunucu hatası', async () => {
    const { p, istekler } = sahteBakanlik([
      {
        status: 200,
        body: {
          data: { markaAdi: 'BMW', ticariAdi: '320İ', modelYili: '2019', ilanSuresi: '2027-03-31T00:00:00' },
          statusCode: 200,
          errors: null,
        },
      },
      {
        status: 200,
        body: {
          data: null,
          statusCode: 200,
          errors: ['Araca ait yetkilendirme bilgisi bulunmadı.', 'ERR-300'],
        },
      },
      {
        status: 400,
        body: { data: null, statusCode: 400, errors: ['Kullanıcı Kodu hatalıdır.', 'ERR-200'] },
      },
      { status: 400, body: { data: null, statusCode: 400, errors: ['Firma Kodu hatalıdır.', 'ERR-100'] } },
      { status: 500, body: { data: null, statusCode: 500, errors: ['Bir hata oluştu.'] } },
    ]);
    const i = { kullaniciKodu: 'k', plakaNo: '34ABC123', vergiNo: null, ilanNo: '77100001' };
    const r = await p.aracSorgu(i);
    expect(r).toMatchObject({ durum: 'yetkili', marka: 'BMW', ticariAd: '320İ', modelYili: '2019' });
    // Saat dilimi yazılmamış tarih Türkiye saatidir
    expect(r.durum === 'yetkili' && r.ilanSuresi?.toISOString()).toBe('2027-03-30T21:00:00.000Z');
    const g = JSON.parse((istekler[0] as { init: RequestInit }).init.body as string);
    expect(g).toEqual({
      firmaKod: '11111111-2222-3333-4444-555555555555',
      kullaniciKodu: 'k',
      plakaNo: '34ABC123',
      ilanNo: '77100001',
    });
    expect((istekler[0] as { url: string }).url).toBe('https://ws.gtb.gov.tr:8443/EidsAracApi');
    expect(await p.aracSorgu(i)).toMatchObject({ durum: 'yetkisiz', kod: 'ERR-300' });
    expect(await p.aracSorgu(i)).toMatchObject({ durum: 'kimlik', kod: 'ERR-200' });
    await expect(p.aracSorgu(i)).rejects.toThrow('ERR-100');
    await expect(p.aracSorgu(i)).rejects.toBeInstanceOf(EidsUlasilamadi);
  });

  it('yardımcılar', () => {
    expect(hataAyir(['PlakaNo boş olamaz.', 'Firma Kod zorunludur.', 'ERR-100'])).toEqual({
      kod: 'ERR-100',
      mesaj: 'PlakaNo boş olamaz. Firma Kod zorunludur.',
    });
    expect(tarihOku('2027-01-15T10:00:00Z')?.toISOString()).toBe('2027-01-15T10:00:00.000Z');
    expect(tarihOku('')).toBeNull();
    expect(gsmBicimi('+905321234567')).toBe('5321234567');
    expect(gecerliGuid('3fa85f64-5717-4562-b3fc-2c963f66afa6')).toBe(true);
    expect(gecerliGuid('00000000-0000-0000-0000-000000000000')).toBe(false);
    expect(gecerliGuid('')).toBe(false);
  });
});

describe('EİDS: e-Devlet ile kimlik doğrulaması (Faz 1, Karar 60)', () => {
  it('oturum, dönüş, hatalar ve tek kullanımlık jeton', async () => {
    const u = await uyeOl(app, '+905339991001');
    const token = u.accessToken as string;
    expect((await call(app, 'POST', '/eids/oturum', { platform: 'web' })).status).toBe(401);
    expect((await call(app, 'GET', '/eids/kimlik', undefined, token)).body).toMatchObject({
      acik: true,
      galeri: false,
      gecerli: false,
    });
    // Dışarıya dönüş adresi kabul edilmez
    const o = await call(app, 'POST', '/eids/oturum', { platform: 'web', hedef: '//kotu.example' }, token);
    const t = new URL(o.body.yol, 'http://x').searchParams.get('t') as string;
    const y = await call(app, 'POST', '/eids/oturum/yonlendir', { token: t });
    expect(y.body.adres).toBe('http://localhost:3000/gelistirme/eids');
    // Kişi e-Devlet'ten vazgeçti: yetki kodu yok
    const v = await call(app, 'POST', '/eids/donus', { token: t, durum: 'Kullanıcı işlemi iptal etti' });
    expect(v.body).toMatchObject({ sonuc: 'hata', hedef: '/eids/sonuc', platform: 'web' });
    expect(v.body.mesaj).toContain('iptal');
    // Jeton tek kullanımlık
    expect((await call(app, 'POST', '/eids/oturum/yonlendir', { token: t })).status).toBe(404);
    expect((await call(app, 'POST', '/eids/donus', { token: t, yetkiKodu: 'SAHTE1' })).body.mesaj).toContain(
      'bulunamadı',
    );

    // Yetki kodunun süresi dolmuş (TB-0002)
    const o2 = await call(app, 'POST', '/eids/oturum', { platform: 'mobil' }, token);
    const t2 = new URL(o2.body.yol, 'http://x').searchParams.get('t') as string;
    const h = await call(app, 'POST', '/eids/donus', { token: t2, yetkiKodu: 'SAHTEHATA' });
    expect(h.body).toMatchObject({ sonuc: 'hata', platform: 'mobil' });
    expect(h.body.mesaj).toContain('süresi doldu');

    // Oturumun süresi dolmuş
    const o3 = await call(app, 'POST', '/eids/oturum', { platform: 'web' }, token);
    const t3 = new URL(o3.body.yol, 'http://x').searchParams.get('t') as string;
    await db.eidsSession.updateMany({
      where: { status: 'bekliyor' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await call(app, 'POST', '/eids/donus', { token: t3, yetkiKodu: 'SAHTE1' })).body.sonuc).toBe(
      'hata',
    );

    // Başarılı: kimlik bir yıl geçerli; yeniden doğrulayınca eskisi iptal edilir
    await eidsDogrula(app, token);
    await eidsDogrula(app, token);
    const k = await call(app, 'GET', '/eids/kimlik', undefined, token);
    expect(k.body).toMatchObject({ gecerli: true, adSoyad: 'DENEME KULLANICI' });
    const kayitlar = await db.eidsIdentity.findMany({
      where: { userId: u.userId },
      orderBy: { verifiedAt: 'asc' },
    });
    expect(kayitlar).toHaveLength(2);
    expect(kayitlar[0]?.revokeReason).toBe('yenilendi');
    expect(kayitlar[1]).toMatchObject({ taxNo: null, phone: '+905339991001', revokedAt: null });
    const gun =
      ((kayitlar[1]?.expiresAt.getTime() ?? 0) - (kayitlar[1]?.verifiedAt.getTime() ?? 0)) / 86_400_000;
    expect(gun).toBe(365);
    expect(
      await db.auditLog.count({ where: { action: 'eids_kimlik_dogrulandi', actorId: u.userId as string } }),
    ).toBe(2);
    // İşçi bir günü geçen oturum satırlarını siler
    await db.eidsSession.updateMany({
      where: { userId: u.userId },
      data: { createdAt: new Date(Date.now() - 2 * 86_400_000) },
    });
    expect(await app.get(EidsService).temizle()).toBeGreaterThanOrEqual(4);
  });

  it('galeride yalnızca sahip ya da yönetici doğrular; satış temsilcisi doğrulayamaz', async () => {
    const sahip = await uyeOl(app, '+905339991002');
    const temsilci = await uyeOl(app, '+905339991003');
    const accountId = uuidv7();
    const applicationId = uuidv7();
    await db.account.create({
      data: { id: accountId, kind: 'BUSINESS', name: 'Test Oto', businessKind: 'DEALER' },
    });
    await db.accountMember.create({ data: { accountId, userId: sahip.userId, role: 'OWNER' } });
    await db.accountMember.create({ data: { accountId, userId: temsilci.userId, role: 'SALES' } });
    await db.galleryApplication.create({
      data: {
        id: applicationId,
        userId: sahip.userId,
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
        slug: gallerySlug('Test Oto'),
        businessKind: 'DEALER',
        displayName: 'Test Oto',
        legalName: 'Test Oto Ltd. Şti.',
        taxNo: '9876543210',
        taxOffice: 'Kadıköy',
        mersisNo: '0123456789000016',
        il: 'İstanbul',
        ilce: 'Kadıköy',
        address: 'Moda Cad. No: 1',
        plan: 'deneme',
        trialEndsAt: new Date(Date.now() + 30 * 86_400_000),
        applicationId,
        approvedAt: new Date(),
      },
    });
    const r = await call(
      app,
      'POST',
      '/eids/oturum',
      { hesap: accountId, platform: 'web' },
      temsilci.accessToken,
    );
    expect(r.status).toBe(403);
    await eidsDogrula(app, sahip.accessToken as string, accountId);
    // Galerinin kaydı bütün ekip için geçerlidir
    expect(
      (await call(app, 'GET', `/eids/kimlik?hesap=${accountId}`, undefined, temsilci.accessToken)).body,
    ).toMatchObject({ galeri: true, gecerli: true });
    expect(await db.eidsIdentity.count({ where: { accountId, taxNo: '9876543210' } })).toBe(1);

    // Portföyde plakayla ön sorgu galerinin kaydıyla (satış temsilcisi de sorar); katalog yoksa adlar elle
    const on = await call(
      app,
      'POST',
      `/gallery/${accountId}/portfolio/eids-sorgu`,
      { plaka: '34 ABC 123', kategori: 'karavan' },
      temsilci.accessToken,
    );
    expect(on.status).toBe(200);
    expect(on.body).toMatchObject({
      durum: 'yetkili',
      yil: 2021,
      elle: { marka: 'RENAULT', model: 'YENİ CLIO TOUCH 1.0 TCE' },
    });
    const yok = await call(
      app,
      'POST',
      `/gallery/${accountId}/portfolio/eids-sorgu`,
      { plaka: '34 ABC 120', kategori: 'otomobil' },
      temsilci.accessToken,
    );
    expect(yok.body.durum).toBe('yetkisiz');
    expect(yok.body.mesaj).toContain('galerinize');
  });

  it('garaj: kimliksiz sorgu olmaz; ilan süresi dolunca yeniden sorgu; hesap kapanınca kayıt iptal edilir', async () => {
    const tel = '+905339991004';
    const u = await uyeOl(app, tel);
    const token = u.accessToken as string;
    const v = await call(
      app,
      'POST',
      '/garaj',
      {
        kategori: 'otomobil',
        marka: 'bmw',
        seri: 'bmw/3-serisi',
        model: 'bmw/3-serisi/320i',
        yil: 2019,
        km: 40_000,
        yakit: 'benzin',
        vites: 'otomatik',
        renk: 'beyaz',
        hasar: { parcalar: {}, tramer: 0 },
        il: 'İstanbul',
        haberVer: true,
      },
      token,
    );
    expect(v.status).toBe(201);
    const id = v.body.id as string;
    const k = await call(app, 'POST', `/garaj/${id}/dogrula`, { plaka: '34 KL 1234' }, token);
    expect(k.status).toBe(409);
    expect(k.body.code).toBe('eids_kimlik');
    await eidsDogrula(app, token);
    expect(
      (await call(app, 'POST', `/garaj/${id}/dogrula`, { plaka: '34 KL 1234' }, token)).body.dogrulama,
    ).toBe('DOGRULANDI');

    const garaj = app.get(GarageService);
    // Süre doldu, yetki sürüyor: yeni süre yazılır
    await db.garageVehicle.update({ where: { id }, data: { eidsUntil: new Date(Date.now() - 1000) } });
    expect(await garaj.eidsSuresi()).toBe(0);
    expect((await db.garageVehicle.findUniqueOrThrow({ where: { id } })).verify).toBe('DOGRULANDI');
    // Süre doldu, kişinin e-Devlet kaydı da bitmiş: doğrulama düşer, plaka silinir, bildirim gider
    await db.eidsIdentity.updateMany({
      where: { userId: u.userId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await db.garageVehicle.update({ where: { id }, data: { eidsUntil: new Date(Date.now() - 1000) } });
    expect(await garaj.eidsSuresi()).toBe(1);
    const d = await db.garageVehicle.findUniqueOrThrow({ where: { id } });
    expect(d).toMatchObject({ verify: 'REDDEDILDI', plateSealed: null, plateHash: null });
    expect(await db.outboxEvent.count({ where: { type: 'garaj.reddedildi' } })).toBeGreaterThan(0);

    // Verilerimi indir'de görünür; hesap kapanınca kayıt iptal edilir ama yasal süre saklanır
    await eidsDogrula(app, token);
    await db.otpChallenge.updateMany({
      where: { phone: tel },
      data: { createdAt: new Date(Date.now() - 120_000) },
    });
    const c = await call(app, 'POST', '/auth/code', {}, token);
    const kapat = await call(
      app,
      'POST',
      '/me/close',
      { challengeId: c.body.challengeId, code: sms.lastCode(tel), neden: 'buldum' },
      token,
    );
    expect(kapat.status).toBe(200);
    const kayitlar = await db.eidsIdentity.findMany({ where: { userId: u.userId } });
    expect(kayitlar.every((x) => x.revokedAt)).toBe(true);
    expect(kayitlar.some((x) => x.revokeReason === 'hesap_kapandi' && x.firstName === 'DENEME')).toBe(true);
    expect(await db.eidsSession.count({ where: { userId: u.userId } })).toBe(0);
  });
});
