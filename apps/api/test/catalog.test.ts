import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ARKA_PLAN, type ArkaPlanAyirici } from '../src/catalog/arka-plan.js';
import { SECIM_DAKIKA } from '../src/catalog/catalog.controller.js';
import { CatalogPhotoService } from '../src/catalog/catalog-photo.service.js';
import { maskeTemizle, plakaKapat, zeminRengi } from '../src/catalog/foto-isle.js';
import { genislet, plakaMi, RekognitionPlaka } from '../src/catalog/plaka.js';
import { type FotoSatiri, talepFotolari, talepFotosu } from '../src/catalog/talep-foto.js';
import { CSV_MIME } from '../src/catalog/xlsx-body.js';
import { UZAK_GORSEL, type UzakGorsel } from '../src/common/uzak-gorsel.js';
import type { Db } from '../src/database/prisma.js';
import { createTestApp, type KatalogSatiri, katalogCsv } from './helpers.js';
import { createStaff, loginAs } from './staff-helpers.js';

let app: NestFastifyApplication;
let db: Db;
let owner: string;

beforeAll(async () => {
  ({ app, db } = await createTestApp());
  owner = (await loginAs(app, await createStaff(db, 'OWNER'))).token;
});
afterAll(() => app.close());

const yillar = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const clio = { marka: 'Renault', model: 'Clio', kasa: 'Hatchback/5', motor: '1.0 TCe', guc: 90, hacim: 999 };
/** Örnek dosya: Clio 2019–2023 (benzinli manuel ve otomatik, dizel), Clio 2012 (eski kasa), Megane sedan, Kadett */
const DOSYA: KatalogSatiri[] = [
  ...yillar(2019, 2023).flatMap((yil) => [
    {
      ...clio,
      yil,
      versiyon: '1.0 TCe Touch',
      arac: '1.0 TCe Touch Manuel',
      vites: 'Düz',
      uretim: '2019 - ',
      detay: '2019 - • Düz • Hatchback/5 • 90hp, 999cc',
    },
    {
      ...clio,
      yil,
      versiyon: '1.0 TCe Touch',
      arac: '1.0 TCe Touch X-Tronic',
      vites: 'Otomatik',
      uretim: '2019 - ',
    },
    {
      ...clio,
      yil,
      yakit: 'Dizel',
      motor: '1.5 dCi',
      versiyon: '1.5 dCi Joy',
      arac: '1.5 dCi Joy Manuel',
      vites: 'Düz',
      guc: 85,
      hacim: 1461,
    },
  ]),
  {
    ...clio,
    yil: 2012,
    kasa: 'Hatchback/3',
    motor: '1.2',
    versiyon: '1.2 Authentique',
    arac: '1.2 Authentique',
    vites: 'Düz',
    guc: 75,
    hacim: 1149,
  },
  {
    marka: 'Renault',
    model: 'Megane',
    kasa: 'Sedan',
    yil: 2021,
    motor: '1.3 TCe',
    versiyon: '1.3 TCe Icon',
    arac: '1.3 TCe Icon EDC',
    vites: 'Otomatik',
    guc: 140,
    hacim: 1333,
  },
  // Yalnızca marka ve model (sahibin dosyasında 571 satır böyle)
  { marka: 'Opel', model: 'Kadett', yil: 1985 },
];

const yukle = (dosya: Uint8Array, token = owner, tur = CSV_MIME, ad = 'Otomobil-14122026.csv') =>
  app
    .inject({
      method: 'POST',
      url: '/staff/catalog/dosya',
      payload: Buffer.from(dosya),
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': tur,
        'x-dosya-adi': encodeURIComponent(ad),
      },
    })
    .then((r) => ({ status: r.statusCode, body: JSON.parse(r.body) }));

const secenek = (sutun: string, q: Record<string, string>, ip = '10.0.0.1') =>
  app
    .inject({ method: 'GET', url: `/catalog/secim/${sutun}?${new URLSearchParams(q)}`, remoteAddress: ip })
    .then((r) => ({ status: r.statusCode, body: JSON.parse(r.body), headers: r.headers }));

describe('katalog dosyası (sahip kararı, 14 Aralık 2026)', () => {
  it('konsoldan yüklenir: yetki, dosya türü; araçlar, işlem kaydı ve olay aynı işlemde', async () => {
    const destek = (await loginAs(app, await createStaff(db, 'SUPPORT'))).token;
    expect((await yukle(katalogCsv(DOSYA), destek)).status).toBe(403);
    expect((await yukle(katalogCsv(DOSYA), owner, 'text/plain')).status).toBe(400);

    const r = await yukle(katalogCsv(DOSYA));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      durum: 'APPLIED',
      kategoriler: ['otomobil'],
      ozet: {
        satir: DOSYA.length,
        ayniSatir: 0,
        hataliSatir: 0,
        tip: 6,
        marka: 2,
        model: 3,
        yeni: 6,
        dosyadanDusen: 0,
      },
    });
    // Yılları farklı aynı araç tek kayıt; değerler dosyadaki gibi
    const tip = await db.catalogVariant.findFirstOrThrow({ where: { rawName: '1.0 TCe Touch Manuel' } });
    expect(tip).toMatchObject({
      source: 'sahip',
      years: [2019, 2020, 2021, 2022, 2023],
      fuel: 'benzin',
      gearbox: 'manuel',
      kasa: 'Hatchback/5',
      body: 'hatchback',
      powerHp: 90,
      engineCc: 999,
      production: '2019 -',
      categories: ['otomobil'],
      inLatest: true,
    });
    const kadett = await db.catalogVariant.findFirstOrThrow({ where: { series: { key: 'opel/kadett' } } });
    expect(kadett).toMatchObject({ modelId: null, trimId: null, rawName: null, years: [1985] });

    const imp = await db.catalogImport.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(imp).toMatchObject({ sourceKey: 'sahip', trigger: 'elle', fileName: 'Otomobil-14122026.csv' });
    expect(
      await db.auditLog.count({ where: { action: 'katalog_dosyasi_yuklendi', entityId: r.body.id } }),
    ).toBe(1);
    expect(await db.outboxEvent.count({ where: { type: 'katalog.guncellendi' } })).toBe(1);

    // Aynı dosya ikinci kez uygulanmaz
    expect((await yukle(katalogCsv(DOSYA))).body.durum).toBe('SKIPPED');
    const durum = await app.inject({
      method: 'GET',
      url: '/staff/catalog/dosya',
      headers: { authorization: `Bearer ${owner}` },
    });
    expect(JSON.parse(durum.body).kategoriler).toEqual([
      expect.objectContaining({ kategori: 'otomobil', tip: 6, marka: 2, model: 3 }),
    ]);
  });

  it('bozuk dosya uygulanmaz, nedeni söylenir', async () => {
    const latin = new Uint8Array([...new TextEncoder().encode('Kategori;Yıl\n'), 0xfe, 0x0a]);
    expect((await yukle(latin)).body).toMatchObject({
      durum: 'FAILED',
      hata: expect.stringContaining('UTF-8'),
    });
    const eksik = await yukle(new TextEncoder().encode('Kategori;Yıl;Marka\nOtomobil;2020;Fiat\n'));
    expect(eksik.body.durum).toBe('FAILED');
  });

  it('yeni dosya: düşen araç silinmez, seçicide görünmez; anahtarlar adla aynı kalır', async () => {
    const once = await db.catalogModel.findMany({ select: { key: true, id: true }, orderBy: { key: 'asc' } });
    const yeni = DOSYA.filter((s) => s.kasa !== 'Hatchback/3');
    const r = await yukle(katalogCsv([...yeni, { ...yeni[0], yil: 2024 } as KatalogSatiri]));
    expect(r.body).toMatchObject({ durum: 'APPLIED', ozet: { yeni: 0, dosyadanDusen: 1 } });
    const eski = await db.catalogVariant.findFirstOrThrow({ where: { rawName: '1.2 Authentique' } });
    expect(eski.inLatest).toBe(false);
    expect(
      (await db.catalogVariant.findFirstOrThrow({ where: { rawName: '1.0 TCe Touch Manuel' } })).years,
    ).toEqual([2019, 2020, 2021, 2022, 2023, 2024]);
    const sonra = await db.catalogModel.findMany({
      select: { key: true, id: true },
      orderBy: { key: 'asc' },
    });
    expect(sonra).toEqual(once);
    // Silinmez: veritabanı reddeder
    await expect(db.catalogVariant.delete({ where: { id: eski.id } })).rejects.toThrow();
  });
});

describe('çok sütunlu seçici: sütun sütun okuma (sahip isteği: "bu veriyi bizden alamamalılar")', () => {
  const k = { kategori: 'otomobil' };
  it('her istek tek sütun; önceki zorunlu seçimler olmadan sonraki sütun verilmez', async () => {
    const markalar = await secenek('marka', k);
    expect(markalar.status).toBe(200);
    expect(markalar.headers['cache-control']).toBe('private, max-age=600');
    expect(markalar.body).toEqual({
      sutun: 'marka',
      secenekler: [
        { deger: 'opel', ad: 'Opel' },
        { deger: 'renault', ad: 'Renault' },
      ],
    });
    expect((await secenek('model', k)).status).toBe(400);
    expect((await secenek('yil', { ...k, marka: 'renault' })).status).toBe(400);
    expect((await secenek('yakit', { ...k, marka: 'renault', model: 'renault/clio' })).status).toBe(400);
    expect((await secenek('uydurma', k)).status).toBe(400);
    expect((await secenek('marka', { kategori: 'yok' })).status).toBe(400);

    const modeller = await secenek('model', { ...k, marka: 'renault' });
    expect(modeller.body.secenekler.map((s: { ad: string }) => s.ad)).toEqual(['Clio', 'Megane']);
    // Yıl sütunu: düşen aracın yılı (2012) yok
    const yil = await secenek('yil', { ...k, marka: 'renault', model: 'renault/clio' });
    expect(yil.body.secenekler.map((s: { deger: string }) => s.deger)).toEqual([
      '2024',
      '2023',
      '2022',
      '2021',
      '2020',
      '2019',
    ]);
  });

  it('yıl aralığıyla yakıt, kasa, motor, versiyon ve araç daralır', async () => {
    const clioQ = { ...k, marka: 'renault', model: 'renault/clio', yil: '2020-2021' };
    const ad = async (sutun: string, q: Record<string, string>) =>
      (await secenek(sutun, q)).body.secenekler.map((s: { ad: string }) => s.ad);
    expect(await ad('yakit', clioQ)).toEqual(['Benzin', 'Dizel']);
    const yakit = (await secenek('yakit', clioQ)).body.secenekler[0].deger;
    expect(yakit).toBe('benzin');
    expect((await secenek('kasa', { ...clioQ, yakit })).body.secenekler).toEqual([
      { deger: 'Hatchback/5', ad: 'Hatchback/5', tip: 'hatchback' },
    ]);
    expect(await ad('motor', { ...clioQ, yakit, kasa: 'Hatchback/5' })).toEqual(['1.0 TCe']);
    // Fark etmez: kasa seçilmeden motor (dizel ve benzin)
    expect(await ad('motor', clioQ)).toEqual(['1.0 TCe', '1.5 dCi']);
    const motor = (await secenek('motor', { ...clioQ, yakit })).body.secenekler[0].deger;
    expect(await ad('versiyon', { ...clioQ, motor })).toEqual(['1.0 TCe Touch']);
    const versiyon = (await secenek('versiyon', { ...clioQ, motor })).body.secenekler[0].deger;
    const araclar = (await secenek('arac', { ...clioQ, motor, versiyon })).body.secenekler;
    expect(araclar).toEqual([
      {
        deger: '1.0 TCe Touch Manuel',
        ad: '1.0 TCe Touch Manuel',
        alt: '2019 - • Düz • Hatchback/5 • 90hp, 999cc',
        vites: 'manuel',
      },
      { deger: '1.0 TCe Touch X-Tronic', ad: '1.0 TCe Touch X-Tronic', vites: 'otomatik' },
    ]);
    // Başka yılda olmayan seçim boş döner
    expect(await ad('yakit', { ...clioQ, yil: '1990-1995' })).toEqual([]);
  });

  it('seçilen anahtarların adları', async () => {
    const motor = (await secenek('motor', { ...k, marka: 'renault', model: 'renault/clio', yil: '2020' }))
      .body.secenekler[0].deger;
    const r = await app.inject({
      method: 'GET',
      url: `/catalog/adlar?marka=renault&model=renault/clio&motor=${encodeURIComponent(motor)}`,
    });
    expect(JSON.parse(r.body)).toEqual({ marka: 'Renault', model: 'Clio', motor: '1.0 TCe', versiyon: null });
  });

  it('hız sınırı: IP başına dakikada sınır aşılınca 429', async () => {
    const ip = '10.9.9.9';
    for (let i = 0; i < SECIM_DAKIKA; i++) expect((await secenek('marka', k, ip)).status).toBe(200);
    expect((await secenek('marka', k, ip)).status).toBe(429);
    // Başka IP etkilenmez
    expect((await secenek('marka', k, '10.9.9.8')).status).toBe(200);
  });

  it('dosyası olmayan kategori: marka ve model elle yazılır', async () => {
    const var_ = async (kat: string) =>
      JSON.parse((await app.inject({ method: 'GET', url: `/catalog/var/${kat}` })).body).katalog;
    expect(await var_('otomobil')).toBe(true);
    expect(await var_('motosiklet')).toBe(false);
    expect((await app.inject({ method: 'GET', url: '/catalog/var/yok' })).statusCode).toBe(400);
  });
});

describe('talep görseli seçimi (sahip kararı, 14 Aralık 2026)', () => {
  const f = (id: string, yil: [number, number] | null, kasa: string | null = null): FotoSatiri => ({
    id,
    seriesId: 's',
    yearFrom: yil?.[0] ?? null,
    yearTo: yil?.[1] ?? null,
    kasa,
    width: 1200,
    height: 800,
    sha256: `${id}0000000000`,
  });

  it('kasa uymayan seçilmez; yılları örtüşen > yılsız > en yakın; eşitlikte kasası tam uyan, sonra yeni', () => {
    const eski = f('eski', [2005, 2011]);
    const yeni = f('yeni', [2019, 2026]);
    const genel = f('genel', null);
    const sedan = f('sedan', [2019, 2026], 'Sedan');
    const hb = f('hb', [2019, 2026], 'Hatchback/5');
    expect(talepFotosu([eski, yeni, genel], null, [2020, 2022])?.id).toBe('yeni');
    expect(talepFotosu([eski, yeni, genel], null, [2013, 2016])?.id).toBe('genel');
    expect(talepFotosu([eski, yeni], null, [2013, 2016])?.id).toBe('eski');
    expect(talepFotosu([eski, yeni, genel], null, null)?.id).toBe('eski');
    // Kasa: kasası farklı fotoğraf hiç seçilmez, kasası boş olan uyar; kasası tam uyan önde
    expect(talepFotosu([hb, yeni], 'Sedan', [2020, 2020])?.id).toBe('yeni');
    expect(talepFotosu([yeni, sedan], 'Sedan', [2020, 2020])?.id).toBe('sedan');
    expect(talepFotosu([hb], 'Sedan', [2020, 2020])).toBeUndefined();
    // Eşitlikte listede önce olan (en yeni yüklenen)
    expect(talepFotosu([f('a', null), f('b', null)], null, null)?.id).toBe('a');
  });

  it('alternatif başına görsel; kartın görseli fotoğraflı ilk alternatif', () => {
    const v = { seriesId: 's', fotolar: [f('sedan', [2019, 2026], 'Sedan')] };
    const r = talepFotolari(v, { yearMin: 2019, yearMax: 2021 }, [
      { kasa: ['Hatchback/5'] },
      { kasa: ['Sedan'] },
    ]);
    expect(r.alternatifler.map((x) => x?.id)).toEqual([undefined, 'sedan']);
    expect(r.ana?.id).toBe('sedan');
  });
});

describe('araç görselleri: elle yükleme, plaka ve logo (sahip kararı, 14 Aralık 2026; Karar 34)', () => {
  const gri = () =>
    sharp({ create: { width: 1000, height: 700, channels: 3, background: { r: 200, g: 200, b: 200 } } })
      .jpeg()
      .toBuffer();
  const fotoYukle = async (q: Record<string, string>, govde: Buffer, token = owner) => {
    const r = await app.inject({
      method: 'POST',
      url: `/staff/catalog/foto?${new URLSearchParams(q)}`,
      payload: govde,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' },
    });
    return { status: r.statusCode, body: JSON.parse(r.body) };
  };
  const indir = (url: string, token?: string) =>
    app.inject({ method: 'GET', url, headers: token ? { authorization: `Bearer ${token}` } : {} });

  it('Türkiye plakası tanınır; AWS yazı tanımadan yalnızca plaka satırları alınır', async () => {
    for (const p of ['34 ABC 123', '06 A 1234', 'TR 35 KL 42', '81AB999']) expect(plakaMi(p)).toBe(true);
    for (const p of ['Renault', '1.0 TCe', '2019', '99 AB 123', '34 ABCD 12', 'rengarenksite'])
      expect(plakaMi(p)).toBe(false);
    const bulucu = new RekognitionPlaka({
      send: async () => ({
        TextDetections: [
          {
            Type: 'LINE',
            DetectedText: '34 ABC 123',
            Geometry: { BoundingBox: { Left: 0.4, Top: 0.7, Width: 0.2, Height: 0.05 } },
          },
          {
            Type: 'LINE',
            DetectedText: 'CLIO',
            Geometry: { BoundingBox: { Left: 0.1, Top: 0.1, Width: 0.1, Height: 0.05 } },
          },
          {
            Type: 'WORD',
            DetectedText: '34',
            Geometry: { BoundingBox: { Left: 0.4, Top: 0.7, Width: 0.05, Height: 0.05 } },
          },
        ],
      }),
    } as never);
    const r = await bulucu.bul(new Uint8Array([1]));
    expect(r.durum).toBe('bulundu');
    expect(r.alanlar).toEqual([genislet({ x: 0.4, y: 0.7, w: 0.2, h: 0.05 })]);
    const hatali = new RekognitionPlaka({
      send: async () => Promise.reject(new Error('yetki yok')),
    } as never);
    expect((await hatali.bul(new Uint8Array([1]))).durum).toBe('kapali');
  });

  it('yükleme: modele, yıllara ve kasaya bağlanır; logo basılır; plaka elle düzeltilir; kaldırılınca gösterilmez', async () => {
    const seri = await db.catalogSeries.findUniqueOrThrow({
      where: { key: 'renault/clio' },
      select: { id: true },
    });
    const destek = (await loginAs(app, await createStaff(db, 'SUPPORT'))).token;
    expect((await fotoYukle({ seri: seri.id }, await gri(), destek)).status).toBe(403);
    expect((await fotoYukle({ seri: seri.id, kasa: 'Sedan' }, await gri())).status).toBe(400);
    expect((await fotoYukle({ seri: seri.id }, Buffer.from('fotoğraf değil'))).status).toBe(400);
    const kucuk = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#888' } })
      .jpeg()
      .toBuffer();
    expect((await fotoYukle({ seri: seri.id }, kucuk)).status).toBe(400);

    const r = await fotoYukle(
      { seri: seri.id, yilMin: '2019', yilMax: '2023', kasa: 'Hatchback/5' },
      await gri(),
    );
    expect(r.status).toBe(200);
    // Plaka bulucu testte kapalı: plaka konsolda elle işaretlenir
    expect(r.body).toMatchObject({
      yearFrom: 2019,
      yearTo: 2023,
      kasa: 'Hatchback/5',
      plateAuto: 'kapali',
      width: 1000,
      // Ayırıcı testte kapalı: fotoğraf arka planıyla hemen yayına girer
      status: 'aktif',
      arkaPlan: 'yok',
    });
    const id = r.body.id as string;
    expect(await db.auditLog.count({ where: { action: 'katalog_fotograf_yuklendi', entityId: id } })).toBe(1);
    expect(await db.outboxEvent.count({ where: { type: 'katalog.fotograf_degisti' } })).toBe(1);

    // Herkese açık kopya: sağ altta logo (düz gri fotoğrafta koyu zemin)
    const acik = await indir(`/catalog/foto/${id}`);
    expect(acik.statusCode).toBe(200);
    expect(acik.headers['content-type']).toBe('image/jpeg');
    // stats() kesmeyi yok sayar: önce kesilen parça ayrı okunur
    const enKoyu = async (left: number, top: number) => {
      const parca = await sharp(acik.rawPayload).extract({ left, top, width: 300, height: 100 }).toBuffer();
      return Math.min(...(await sharp(parca).stats()).channels.map((c) => c.min));
    };
    expect(await enKoyu(700, 600)).toBeLessThan(120);
    expect(await enKoyu(0, 0)).toBeGreaterThan(180);
    // Özgün kopya yalnızca konsolda
    expect((await indir(`/staff/catalog/foto/${id}/ozgun`)).statusCode).toBe(401);
    expect((await indir(`/staff/catalog/foto/${id}/ozgun`, owner)).statusCode).toBe(200);

    // Plaka alanı elle: gösterilen kopya özgünden yeniden üretilir
    const p = await app.inject({
      method: 'POST',
      url: `/staff/catalog/foto/${id}/plaka`,
      payload: { alanlar: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }] },
      headers: { authorization: `Bearer ${owner}` },
    });
    expect(p.statusCode).toBe(200);
    // Düz gri fotoğrafta bulanıklaştırma görüntüyü değiştirmez; düzeltme işlem kaydına yazılır
    expect(await db.auditLog.count({ where: { action: 'katalog_fotograf_plaka', entityId: id } })).toBe(1);

    const s = JSON.parse((await indir(`/staff/catalog/foto/seri/${seri.id}`, owner)).body);
    // Önceki testteki ikinci dosyadan sonra yalnızca güncel araçlar
    const guncel = await db.catalogVariant.findMany({
      where: { seriesId: seri.id, inLatest: true },
      select: { years: true, kasa: true },
    });
    const ys = guncel.flatMap((t) => t.years);
    expect(s.yillar).toEqual([Math.min(...ys), Math.max(...ys)]);
    expect(s.kasalar.map((k: { ad: string }) => k.ad)).toEqual(
      [...new Set(guncel.map((t) => t.kasa))].sort(),
    );
    expect(s.fotolar[0]).toMatchObject({
      id,
      yillar: [2019, 2023],
      alanlar: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }],
    });

    const k = await app.inject({
      method: 'POST',
      url: `/staff/catalog/foto/${id}/kaldir`,
      headers: { authorization: `Bearer ${owner}` },
    });
    expect(k.statusCode).toBe(200);
    expect((await indir(`/catalog/foto/${id}`)).statusCode).toBe(404);
    expect(await db.catalogPhoto.count({ where: { id, status: 'kaldirildi' } })).toBe(1);
  });

  it('bağlantıdan yükleme: iç ağ adresi reddedilir; indirilen görsel dosya yüklemeyle aynı hattan geçer, kaynak kayda yazılır', async () => {
    const seri = await db.catalogSeries.findUniqueOrThrow({
      where: { key: 'renault/clio' },
      select: { id: true },
    });
    const gonder = (adres: string, ek: Record<string, unknown> = {}) =>
      app.inject({
        method: 'POST',
        url: '/staff/catalog/foto/baglanti',
        payload: { seri: seri.id, adres, ...ek },
        headers: { authorization: `Bearer ${owner}` },
      });
    for (const adres of [
      'http://127.0.0.1/a.jpg',
      'http://169.254.169.254/latest/meta-data/',
      'http://localhost/a.jpg',
      'http://[::1]/a.jpg',
      'http://10.0.0.5/a.jpg',
      'https://ornek.com:8443/a.jpg',
      'ftp://ornek.com/a.jpg',
    ]) {
      const r = await gonder(adres);
      expect(r.statusCode, adres).toBe(400);
    }

    const uzak = app.get<UzakGorsel>(UZAK_GORSEL);
    const casus = vi.spyOn(uzak, 'getir').mockResolvedValueOnce(new Uint8Array(await gri()));
    const adres = 'https://gorsel.ornek.com/clio.jpg';
    const r = await gonder(adres, { yilMin: 2019, kasa: 'Hatchback/5' });
    expect(r.statusCode).toBe(200);
    expect(casus).toHaveBeenCalledWith(adres);
    const f = JSON.parse(r.body) as { id: string };
    expect(JSON.parse(r.body)).toMatchObject({ yearFrom: 2019, kasa: 'Hatchback/5', plateAuto: 'kapali' });
    const kayit = await db.auditLog.findFirstOrThrow({
      where: { action: 'katalog_fotograf_yuklendi', entityId: f.id },
      select: { after: true },
    });
    expect(kayit.after).toMatchObject({ kaynak: adres });

    // Görsel olmayan içerik dosyadaki gibi reddedilir
    vi.spyOn(uzak, 'getir').mockResolvedValueOnce(new Uint8Array(Buffer.from('<html></html>')));
    expect((await gonder(adres)).statusCode).toBe(400);
    casus.mockRestore();
  });

  it('arka plan kapalıyken "yeniden işle" reddedilir', async () => {
    const f = await db.catalogPhoto.findFirstOrThrow({ select: { id: true } });
    const r = await app.inject({
      method: 'POST',
      url: `/staff/catalog/foto/${f.id}/yeniden-isle`,
      headers: { authorization: `Bearer ${owner}` },
    });
    expect(r.statusCode).toBe(400);
  });

  it('katalog dosyası yarım gelirse uygulanmaz', async () => {
    const dosya = Buffer.from(katalogCsv(DOSYA));
    const r = await app.inject({
      method: 'POST',
      url: '/staff/catalog/dosya',
      payload: dosya.subarray(0, dosya.length - 10),
      headers: {
        authorization: `Bearer ${owner}`,
        'content-type': CSV_MIME,
        'x-dosya-boyut': String(dosya.length),
      },
    });
    expect(r.statusCode).toBe(400);
    expect(JSON.parse(r.body).message).toContain('eksik');
  });
});

describe('araç görselleri: stüdyo görünümü (sahip isteği, 2 Ocak 2027; Karar 34)', () => {
  // Sahte ayırıcı: kırmızı pikseller araçtır. Ayırıcıya giden kopyada plaka kapalı olmalı (beyaz plaka kırmızı değil).
  let hataVer = false;
  let gelenler: Buffer[] = [];
  const sahte: ArkaPlanAyirici = {
    ad: 'test',
    async maske(jpeg, w, h) {
      if (hataVer) throw new Error('model açılamadı');
      gelenler.push(jpeg);
      const { data } = await sharp(jpeg).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const m = Buffer.alloc(w * h);
      for (let i = 0; i < w * h; i++)
        m[i] = (data[i * 3] ?? 0) > 150 && (data[i * 3 + 1] ?? 0) < 90 ? 255 : 0;
      return m;
    },
  };
  let app2: NestFastifyApplication;
  let sahip: string;
  beforeAll(async () => {
    ({ app: app2 } = await createTestApp((b) => b.overrideProvider(ARKA_PLAN).useValue(sahte)));
    sahip = (await loginAs(app2, await createStaff(db, 'OWNER'))).token;
  });
  afterAll(() => app2.close());

  /** Gri zeminde ortada kırmızı araç; sol üstte ayrık küçük kırmızı leke (komşu aracın parçası gibi) */
  const aracFoto = () =>
    sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: 120, g: 140, b: 110 } } })
      .composite([
        {
          input: Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect x="300" y="300" width="600" height="300" fill="#d01818"/><rect x="10" y="10" width="40" height="40" fill="#d01818"/></svg>',
          ),
          left: 0,
          top: 0,
        },
      ])
      .jpeg()
      .toBuffer();
  const piksel = async (govde: Buffer, x: number, y: number) => {
    const { data, info } = await sharp(govde).raw().toBuffer({ resolveWithObject: true });
    const i = (y * info.width + x) * info.channels;
    return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
  };
  const istek = (method: 'GET' | 'POST', url: string, payload?: object) =>
    app2.inject({ method, url, payload, headers: { authorization: `Bearer ${sahip}` } });

  it('plaka alanı bulanıklaşır: yazı geri okunamaz, alanın dışı değişmez', async () => {
    // Siyah-beyaz ince çizgiler (plaka yazısı gibi keskin): bulanıklaşınca alandaki renk farkı kaybolur
    const cizgi = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">${Array.from({ length: 200 }, (_, i) => `<rect x="${i * 4}" y="0" width="2" height="600" fill="#000"/>`).join('')}</svg>`,
    );
    const foto = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#fff' } })
      .composite([{ input: cizgi }])
      .jpeg({ quality: 95 })
      .toBuffer();
    const kapali = await plakaKapat(foto, [{ x: 0.4, y: 0.5, w: 0.2, h: 0.1 }]);
    const sapma = async (b: Buffer, left: number, top: number) => {
      const p = await sharp(b).extract({ left, top, width: 100, height: 30 }).toBuffer();
      return (await sharp(p).stats()).channels[0]?.stdev ?? 0;
    };
    expect(await sapma(foto, 350, 315)).toBeGreaterThan(80);
    expect(await sapma(kapali, 350, 315)).toBeLessThan(25);
    expect(await sapma(kapali, 50, 50)).toBeGreaterThan(80);
  });

  it('küçük ayrık parçalar maskeden düşer, araç kalır', () => {
    const w = 100;
    const h = 50;
    const m = Buffer.alloc(w * h);
    for (let y = 10; y < 40; y++) for (let x = 30; x < 90; x++) m[y * w + x] = 255;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) m[y * w + x] = 255;
    const t = maskeTemizle(m, w, h);
    expect(t[25 * w + 60]).toBe(255);
    expect(t[1 * w + 1]).toBe(0);
  });

  it('yükleme işleniyor durumunda gizli; işçi arka planı kaldırınca araç ortalanmış, logolu zeminde yayında', async () => {
    const seri = await db.catalogSeries.findUniqueOrThrow({
      where: { key: 'renault/clio' },
      select: { id: true },
    });
    const olaylar = await db.outboxEvent.count({ where: { type: 'katalog.fotograf_degisti' } });
    const y = await app2.inject({
      method: 'POST',
      url: `/staff/catalog/foto?seri=${seri.id}`,
      payload: await aracFoto(),
      headers: { authorization: `Bearer ${sahip}`, 'content-type': 'image/jpeg' },
    });
    expect(y.statusCode).toBe(200);
    const id = JSON.parse(y.body).id as string;
    expect(JSON.parse(y.body)).toMatchObject({ status: 'isleniyor', arkaPlan: 'bekliyor' });
    expect(
      await db.outboxEvent.count({ where: { type: 'katalog.foto_isle', payload: { equals: { id } } } }),
    ).toBe(1);
    // İşçi bitirmeden: herkese gösterilmez, talep görseli sayılmaz, konsolda önizleme var
    expect((await app2.inject({ method: 'GET', url: `/catalog/foto/${id}` })).statusCode).toBe(404);
    expect((await istek('GET', `/staff/catalog/foto/${id}/onizleme`)).statusCode).toBe(200);
    expect(await db.outboxEvent.count({ where: { type: 'katalog.fotograf_degisti' } })).toBe(olaylar);

    const svc = app2.get(CatalogPhotoService);
    expect(await svc.arkaPlanIsle(id)).toBe('kaldirildi');
    expect(await svc.arkaPlanIsle(id)).toBe('atlandi');
    const acik = await app2.inject({ method: 'GET', url: `/catalog/foto/${id}` });
    expect(acik.statusCode).toBe(200);
    const meta = await sharp(acik.rawPayload).metadata();
    expect([meta.width, meta.height]).toEqual([1600, 1200]);
    // Araç ortada (kırmızı); köşeler fotoğrafın kimliğinden seçilen zemin renginde, sol üstteki ayrık leke yok
    const [r, g] = await piksel(acik.rawPayload, 800, 720);
    expect(r).toBeGreaterThan(150);
    expect(g).toBeLessThan(90);
    const zemin = [1, 3, 5].map((k) => Number.parseInt(zeminRengi(id).hex.slice(k, k + 2), 16));
    for (const [x, yy] of [
      [5, 700],
      [1594, 700],
      [60, 330],
    ] as const) {
      const p = await piksel(acik.rawPayload, x, yy);
      for (let k = 0; k < 3; k++) expect(Math.abs((p[k] ?? 0) - (zemin[k] ?? 0))).toBeLessThan(40);
    }
    expect(await db.outboxEvent.count({ where: { type: 'katalog.fotograf_degisti' } })).toBe(olaylar + 1);
    expect(await db.auditLog.count({ where: { action: 'katalog_fotograf_arka_plan', entityId: id } })).toBe(
      1,
    );

    // Plaka elle işaretlenir: ayırıcıya bulanıklaştırılmış kopya gider, fotoğraf yeniden işlenene kadar gizli
    const p = await istek('POST', `/staff/catalog/foto/${id}/plaka`, {
      alanlar: [{ x: 0.5, y: 0.5, w: 0.1, h: 0.05 }],
    });
    expect(JSON.parse(p.body)).toMatchObject({ status: 'isleniyor', arkaPlan: 'bekliyor' });
    expect((await app2.inject({ method: 'GET', url: `/catalog/foto/${id}` })).statusCode).toBe(404);
    gelenler = [];
    expect(await svc.arkaPlanIsle(id)).toBe('kaldirildi');
    expect(gelenler).toHaveLength(1);

    // Ayırıcı hata verirse fotoğraf gizli kalır; konsoldan yeniden denenir
    await istek('POST', `/staff/catalog/foto/${id}/plaka`, { alanlar: [] });
    hataVer = true;
    expect(await svc.arkaPlanIsle(id)).toBe('hata');
    expect((await app2.inject({ method: 'GET', url: `/catalog/foto/${id}` })).statusCode).toBe(404);
    const s = JSON.parse((await istek('GET', `/staff/catalog/foto/seri/${seri.id}`)).body);
    expect(s.arkaPlanAcik).toBe(true);
    expect(s.fotolar.find((f: { id: string }) => f.id === id)).toMatchObject({
      durum: 'isleniyor',
      arkaPlan: 'hata',
    });
    hataVer = false;
    const yi = await istek('POST', `/staff/catalog/foto/${id}/yeniden-isle`);
    expect(yi.statusCode).toBe(200);
    expect((await istek('POST', `/staff/catalog/foto/${id}/yeniden-isle`)).statusCode).toBe(400);
    expect(await svc.arkaPlanIsle(id)).toBe('kaldirildi');
    expect((await app2.inject({ method: 'GET', url: `/catalog/foto/${id}` })).statusCode).toBe(200);
  });

  it('araç bulunamazsa (kırmızı yok) fotoğraf yayına girmez', async () => {
    const seri = await db.catalogSeries.findUniqueOrThrow({
      where: { key: 'renault/clio' },
      select: { id: true },
    });
    const gri = await sharp({ create: { width: 1000, height: 700, channels: 3, background: '#888' } })
      .jpeg()
      .toBuffer();
    const y = await app2.inject({
      method: 'POST',
      url: `/staff/catalog/foto?seri=${seri.id}`,
      payload: gri,
      headers: { authorization: `Bearer ${sahip}`, 'content-type': 'image/jpeg' },
    });
    const id = JSON.parse(y.body).id as string;
    expect(await app2.get(CatalogPhotoService).arkaPlanIsle(id)).toBe('hata');
    expect(await db.catalogPhoto.count({ where: { id, status: 'isleniyor', arkaPlan: 'hata' } })).toBe(1);
  });
});

describe('veri kaynakları', () => {
  it('katalog kendi verimizdir; yalnızca il komşuluklarının atfı', async () => {
    const r = JSON.parse((await app.inject({ method: 'GET', url: '/catalog/attributions' })).body);
    expect(r.map((x: { key: string }) => x.key)).toEqual(['iller']);
  });
});
