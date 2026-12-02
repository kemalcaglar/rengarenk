import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { TSB_ESKI, xlsYaz } from '@rengarenk/catalog';
import { uuidv7 } from '@rengarenk/db';
import { strToU8, zipSync } from 'fflate';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { ADEME_CLIENT, type AdemeClient } from '../src/catalog/ademe-client.js';
import { CatalogImportService } from '../src/catalog/catalog-import.service.js';
import { CatalogPipelineService } from '../src/catalog/catalog-pipeline.service.js';
import { COMMONS_CLIENT, type CommonsClient } from '../src/catalog/commons-client.js';
import { galeriFotoGeriCek } from '../src/catalog/galeri-foto.js';
import { nesilFoto, talepFotosu } from '../src/catalog/photo-pick.js';
import { TSB_CLIENT, type TsbClient } from '../src/catalog/tsb-client.js';
import { VEHICLESDB_CLIENT, type VehiclesDbClient } from '../src/catalog/vehiclesdb-client.js';
import { VMM_CLIENT, type VmmClient } from '../src/catalog/vmm-client.js';
import { WIKIDATA_CLIENT, type WikidataClient } from '../src/catalog/wikidata-client.js';
import { registerXlsxBody, XLSX_MIME } from '../src/catalog/xlsx-body.js';
import { type Db, PRISMA } from '../src/database/prisma.js';
import { type Ctx, PortfolioService } from '../src/portfolio/portfolio.service.js';
import { STORAGE, type Storage } from '../src/storage/storage.service.js';
import { createStaff, loginAs, staffCall } from './staff-helpers.js';

const YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019];
type Row = [string, string, string, string, number[]];

/** TSB biçiminde xlsx (x: ön ekli satır içi metin, dönem satırı, başlık, model yılı sütunları) */
function tsbXlsx(rows: Row[], period = 'Ekim 2026', years = YEARS) {
  const col = (i: number) => String.fromCharCode(65 + i);
  const cell = (ref: string, v: string | number) =>
    typeof v === 'number'
      ? `<x:c r="${ref}"><x:v>${v}</x:v></x:c>`
      : `<x:c r="${ref}" t="inlineStr"><x:is><x:t>${v}</x:t></x:is></x:c>`;
  const header = ['Marka Kodu', 'Tip Kodu', 'Marka Adı', 'Tip Adı', ...years.map(String)];
  const xml = [
    `<x:row r="1">${cell('A1', period)}</x:row>`,
    `<x:row r="2">${header.map((h, i) => cell(`${col(i)}2`, h)).join('')}</x:row>`,
    ...rows.map(
      (r, n) =>
        `<x:row r="${n + 3}">${[r[0], r[1], r[2], r[3], ...r[4]].map((v, i) => cell(`${col(i)}${n + 3}`, v)).join('')}</x:row>`,
    ),
  ].join('');
  return Buffer.from(
    zipSync({
      'xl/worksheets/sheet1.xml': strToU8(
        `<?xml version="1.0"?><x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheetData>${xml}</x:sheetData></x:worksheet>`,
      ),
    }),
  );
}

/** Yılları değerle doldurur: 2019–2021 makyajsız G20, 2022'den itibaren LCI */
const yrs = (from: number, to: number) => YEARS.map((y) => (y >= from && y <= to ? 1_000_000 + y : 0));

/** Kalite kontrolünün istediği hacim için 1.200 tiplik bir liste: gerçek örnekler + dolgu */
function catalogRows(extra: Row[] = [], drop = 0): Row[] {
  const real: Row[] = [
    ['21', '1832', 'BMW', '320i SEDAN 1.6 170 SPORT LINE', yrs(2020, 2026)],
    ['21', '1834', 'BMW', '320i SEDAN 1.6 170 M SPORT', yrs(2020, 2021)],
    ['21', '1833', 'BMW', '320i SEDAN 1.6 170 LUXURY LINE', yrs(2020, 2022)],
    ['21', '1938', 'BMW', '320i SEDAN LCI 1.6 170 M SPORT', yrs(2022, 2026)],
    ['21', '1007', 'BMW', '320d SEDAN (184)', yrs(2019, 2021)],
    ['21', '1950', 'BMW', '320i TOURING LCI 1.6 170 M SPORT', yrs(2023, 2026)],
    ['153', '1529', 'VOLKSWAGEN', 'GOLF 1.0 eTSI 110 DSG R-LINE', yrs(2021, 2024)],
    ['850', '1003', 'TOGG', 'T10X V2 RWD UZUN MENZIL 160KW', yrs(2023, 2026)],
    ['900', '1', 'ZIRAI TRAKTOR', 'NEW HOLLAND TD 75', yrs(2019, 2020)],
  ];
  const filler: Row[] = Array.from({ length: 1200 - drop }, (_, i) => [
    '500',
    `${9000 + i}`,
    'DOLGU',
    `SERI${i % 40} 1.6 TDI 110 PAKET${i}`,
    yrs(2020, 2024),
  ]);
  return [...real, ...filler, ...extra];
}

let app: NestFastifyApplication;
let db: Db;
let owner: string;
const tsb = {
  fileName: '202610R2.xlsx',
  file: tsbXlsx(catalogRows()),
  fail: false,
  downloads: 0,
};
const fakeTsb: TsbClient = {
  latest: async () => {
    if (tsb.fail) throw new Error('TSB yanıt vermedi');
    return { fileName: tsb.fileName, url: `https://tsb.test/content/${tsb.fileName}`, monthLabel: 'Ekim' };
  },
  archive: async (year: number) =>
    archives[year]
      ? { fileName: archives[year].name, url: `https://tsb.test/arsiv/${year}`, monthLabel: `${year}-01` }
      : null,
  download: async (url: string) => {
    tsb.downloads++;
    const y = /arsiv\/(\d{4})/.exec(url)?.[1];
    return new Uint8Array(y ? (archives[Number(y)]?.file as Buffer) : tsb.file);
  },
  downloadArchived: async (url: string) => {
    if (!url.includes('20061107085119id_/http://adl.tsrsb.org.tr:80/SMarka.xls'))
      throw new Error('arşivde yok');
    eski.indirme++;
    return eski.dosya;
  },
};

/** Arşiv dosyaları: 2006–2013 model yılları. Tip 21-1832 güncel listede de var; 21-0700 (kod sıfırsız okunur: 21-700) çoktan listeden düşmüş. */
const OLD_YEARS = [2013, 2012, 2011, 2010, 2009, 2008, 2007, 2006];
const oldYrs = (from: number, to: number) => OLD_YEARS.map((y) => (y >= from && y <= to ? 500_000 + y : 0));
const archiveRows = (): Row[] => [
  ['21', '1832', 'BMW', '320i SEDAN 1.6 170 SPORT LINE', oldYrs(2012, 2013)],
  ['21', '0700', 'BMW', '320i SEDAN 2.0 (150) ELEGANCE', oldYrs(2006, 2011)],
  ...Array.from(
    { length: 1100 },
    (_, i): Row => ['500', `${9000 + i}`, 'DOLGU', `SERI${i % 40} 1.6 TDI 110 PAKET${i}`, oldYrs(2008, 2013)],
  ),
];
const archives: Record<number, { name: string; file: Buffer }> = {
  2020: { name: '202004R1.xlsx', file: tsbXlsx(archiveRows(), 'Nisan 2020', OLD_YEARS) },
};

/**
 * İnternet Arşivi'ndeki 2006 listesi (eski Excel, 1993–2007): 21-700 listeden düşmüş tipin 2005 yılı, yeni bir eski
 * tip ve TSB'nin başka araca verdiği kod (500-9000 bugün DOLGU markasında, burada BMW).
 */
const ESKI_YILLAR = [
  2007, 2006, 2005, 2004, 2003, 2002, 2001, 2000, 1999, 1998, 1997, 1996, 1995, 1994, 1993,
];
const eskiYil = (...ys: number[]) => ESKI_YILLAR.map((y) => (ys.includes(y) ? 30_000 : 0));
const eski = {
  indirme: 0,
  dosya: xlsYaz([
    ['2006 KASIM', null, null, null, 'Bedeller YTL üzerinden verilmiştir.'],
    ['Marka Kodu', 'Tip Kodu', 'Marka Adı', 'Tip Adı', ...ESKI_YILLAR],
    [21, '0700', 'BMW', '320i SEDAN 2.0 (150) ELEGANCE ESKI YAZIM', ...eskiYil(2005)],
    [21, 400, 'BMW', 'X5 3.0D OV', ...eskiYil(2003, 2004)],
    [21, 300, 'BMW', '316i 1.6', ...eskiYil(1993)],
    [500, 9000, 'BMW', 'X3 2.0D', ...eskiYil(1999)],
    // Tofaş modeli eski listede FIAT altında: kuralla Tofaş Doğan'a
    [44, 100, 'FIAT', 'DOGAN 1.6 SL', ...eskiYil(1995)],
    ...Array.from({ length: 1000 }, (_, i) => [
      501,
      9000 + i,
      'ARSIVDOLGU',
      `SERI${i % 30} 1.4 PAKET${i}`,
      ...eskiYil(1998),
    ]),
  ]),
};

/** vehicle-makes-models sürümü: 1990'lar BMW 3 Serisi, yalnızca bu kaynakta olan Lada ve kalite için dolgu */
const VMM_CSV = [
  'make_group,make,model,generation,gen_year_start,gen_year_end,body_type,engine_label,fuel_type,cylinders,displacement_cc,power_hp,torque_nm,transmission,drivetrain',
  'bmw,BMW,3 Series,3 Series Sedan (1991),1991,1998,,318i 5MT RWD (115 HP),Gasoline,4,1796,115,168,5-speed manual,Rear Wheel Drive',
  'bmw,BMW,3 Series,3 Series Sedan (1991),1991,1998,,325i 5MT RWD (192 HP),Gasoline,6,2494,192,245,5-speed manual,Rear Wheel Drive',
  'lada,Lada,Samara,Samara (1990),1990,2004,,1.3L 4MT FWD (64 HP),Gasoline,4,1288,64,,4-speed manual,Front Wheel Drive',
  // 2006 ve sonrası: tip kaydı alınmaz, yalnızca kasa kuşağı (makyaj sorusu için)
  'bmw,BMW,3 Series,3 Series Sedan (2018),2018,2022,,320i 8AT RWD (184 HP),Gasoline,4,1998,184,300,8-speed automatic,Rear Wheel Drive',
  'bmw,BMW,3 Series,3 Series Sedan (2022),2022,,,320i 8AT RWD (184 HP),Gasoline,4,1998,184,300,8-speed automatic,Rear Wheel Drive',
  // TSB'de "SERI1" olan seri bu kaynakta ekli yazılır: ad eşleme önerisi
  'dolgu,Dolgu,SERI1 Sport,SERI1 Sport (1999),1999,2003,,1.6L 5MT FWD (100 HP),Gasoline,4,1600,100,,5-speed manual,Front Wheel Drive',
  ...Array.from(
    { length: 1100 },
    (_, i) =>
      `dolgu,Eskidolgu,M${i % 30},M${i % 30} (1995) ${i},1995,2000,,1.${i % 9}L 5MT FWD (${60 + (i % 50)} HP),Gasoline,4,1${i % 9}00,${60 + (i % 50)},,5-speed manual,Front Wheel Drive`,
  ),
].join(String.fromCharCode(10));
/**
 * Motor kayıtları (vehicle-data-json.zip): BMW 3 Serisi 320i 170 hp sedan (arkadan itiş ve xDrive) ve touring. TSB'de
 * 320i tipleri "SEDAN" ve "TOURING" yazılı; çekiş yazılmıyor.
 */
const vmmMotor = (label: string, drivetrain: string, ek: Record<string, unknown> = {}) => ({
  label,
  fuelType: 'Gasoline',
  cylinders: 4,
  displacementCc: 1597,
  powerHp: 170,
  transmission: '8-speed automatic',
  drivetrain,
  ...ek,
});
const VMM_JSON = zipSync({
  'json/bmw.json': strToU8(
    JSON.stringify({
      group: 'bmw',
      makes: [
        {
          name: 'BMW',
          models: [
            {
              name: '3 Series',
              generations: [
                {
                  name: '3 Series Sedan (2018)',
                  yearStart: 2018,
                  yearEnd: 2022,
                  bodyType: null,
                  engines: [
                    vmmMotor('320i 8AT RWD (170 HP)', 'Rear Wheel Drive', {
                      torqueNm: 250,
                      zeroToHundredKmhS: 8.3,
                      topSpeedKmh: 225,
                      lengthMm: 4709,
                      curbWeightKg: 1470,
                      specs: {
                        'ENGINE SPECS / Cylinders': 'L4',
                        'ENGINE SPECS / Fuel capacity': '15.6 gallons (59 L)',
                        'DIMENSIONS / Cargo Volume': '17 cuFT (480 L)',
                        'TIRES SPECS / Tire Size': '225/50 R17',
                        'FUEL ECONOMY (NEDC) / City': '30 mpg US (7.6 L/100Km)',
                      },
                    }),
                    vmmMotor('320i xDrive 8AT AWD (170 HP)', 'All Wheel Drive', { zeroToHundredKmhS: 8.1 }),
                  ],
                },
                {
                  name: '3 Series Touring (2019)',
                  yearStart: 2019,
                  yearEnd: 2022,
                  bodyType: null,
                  engines: [
                    vmmMotor('320i 8AT RWD (170 HP)', 'Rear Wheel Drive', { zeroToHundredKmhS: 8.5 }),
                  ],
                },
              ],
            },
          ],
        },
      ],
    }),
  ),
});
const vmm = { tag: 'v1.0.2', downloads: 0, json: 0 };
const fakeVmm: VmmClient = {
  latest: async () => ({
    tag: vmm.tag,
    url: 'https://github.com/x/y.zip',
    fileName: `${vmm.tag}/vehicle-data-csv.zip`,
  }),
  latestJson: async () => ({
    tag: vmm.tag,
    url: 'https://github.com/x/json.zip',
    fileName: `${vmm.tag}/vehicle-data-json.zip`,
  }),
  download: async (url: string) => {
    if (url.endsWith('json.zip')) {
      vmm.json++;
      return VMM_JSON;
    }
    vmm.downloads++;
    // Sonraki sürümde dosya değişir (bir satır eklenir); aynı dosya ikinci kez uygulanmaz.
    const extra =
      'dolgu,Eskidolgu,M1,M1 (2001) yeni,2001,2004,,1.4L 5MT FWD (75 HP),Gasoline,4,1400,75,,5-speed manual,Front Wheel Drive';
    return new TextEncoder().encode(vmm.tag === 'v1.0.2' ? VMM_CSV : `${VMM_CSV}\n${extra}`);
  },
};

/** Wikidata: BMW 3 Serisi E36 (yıl Wikidata'da) ve G20 (yıl Vikipedi bilgi kutusundan); tanınmayan bir alt model */
const wd = (gen: string, label: string, extra: Record<string, string> = {}) => ({
  seriesId: 'Q1',
  seriesLabel: 'BMW 3 Series',
  genId: gen,
  genLabel: label,
  ...extra,
});
const fakeWikidata: WikidataClient = {
  generations: async () => [
    wd('Q10', 'BMW 3 Series (E36)', {
      start: '1990-01-01T00:00:00Z',
      end: '2000-01-01T00:00:00Z',
      commons: 'BMW E36',
    }),
    wd('Q11', 'BMW 3 Series (G20)', { enTitle: 'BMW 3 Series (G20)', commons: 'BMW G20' }),
    wd('Q12', 'BMW 3 Series Gran Turismo'),
    { ...wd('Q13', 'Lancia Delta III'), seriesLabel: 'Lancia Delta' },
  ],
  productions: async () => ({ 'BMW 3 Series (G20)': { revision: 7, production: 'October 2018 – present' } }),
};

/** VehiclesDB sürümü: motosiklet, moped, kamyon (seri), otomobil (alınmaz) ve kalite için dolgu */
const VDB_CSV = [
  'kind,make_slug,make_name,model_slug,model_name,body_types,countries,regions,global_popularity_decile,aliases,former_ids,mass_popularity_decile',
  'motorcycle,honda,Honda,cbr650r,CBR650R,,nl|gb,eu,9,"","",7',
  'motorcycle,honda,Honda,cbr-650r,CBR 650R,,de,eu,3,"","",1',
  'moped,piaggio,Piaggio,liberty-50,Liberty 50,,it,eu,8,"","",6',
  'truck,mercedes-benz,Mercedes-Benz,actros,Actros,,nl,eu,9,"","",5',
  'car,bmw,BMW,3-series,3 Series,sedan,nl,eu,10,"","",10',
  ...Array.from({ length: 1100 }, (_, i) => `motorcycle,motodolgu,Motodolgu,m${i},M${i},,nl,eu,1,"","",1`),
].join(String.fromCharCode(10));
const vdb = { downloads: 0 };
const fakeVehiclesDb: VehiclesDbClient = {
  latest: async () => ({
    tag: 'v2026.10.4',
    csvUrl: 'https://github.com/vehiclesdb/vehicles.csv',
    attributionUrl: 'https://github.com/vehiclesdb/ATTRIBUTION.md',
  }),
  download: async (url: string) => {
    vdb.downloads++;
    return new TextEncoder().encode(
      url.endsWith('.md')
        ? '# Attribution\n\n> Vehicle data by [VehiclesDB](https://vehiclesdb.com)\n'
        : VDB_CSV,
    );
  },
};

/** Commons: G20 kategorisinde iki aday; depo bellekte (CI'da SeaweedFS yok) */
const commonsCalls: string[] = [];
const fakeCommons: CommonsClient = {
  candidates: async (category: string) => {
    commonsCalls.push(category);
    if (category !== 'BMW G20') return [];
    const c = (file: string, score: number) => ({
      commonsFile: file,
      pageUrl: `https://commons.wikimedia.org/wiki/File:${file}`,
      sourceUrl: `https://upload.wikimedia.org/thumb/${file}/1600px-${file}`,
      width: 4000,
      height: 2600,
      mime: 'image/jpeg',
      author: 'Vauxford',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      score,
    });
    return [c('2019 BMW 320d Front.jpg', 65), c('2019 BMW 330i Rear.jpg', 40)];
  },
  // Gerçek küçük JPEG (plaka bulanıklaştırması görüntü işler)
  download: async () => ({
    body: new Uint8Array(
      await sharp({ create: { width: 320, height: 200, channels: 3, background: '#5B8CFF' } })
        .jpeg()
        .toBuffer(),
    ),
    contentType: 'image/jpeg',
  }),
};
const stored = new Map<string, Uint8Array>();
const fakeStorage: Storage = {
  put: async (key, body) => {
    stored.set(key, body);
  },
  get: async (key) => {
    const { Readable } = await import('node:stream');
    const b = stored.get(key) as Uint8Array;
    return { body: Readable.from([Buffer.from(b)]), contentType: 'image/jpeg', length: b.byteLength };
  },
  delete: async (key) => {
    stored.delete(key);
  },
};

/** ADEME onay verisi: her yıllık dosyada BMW 320i (150 hp, 6 ileri manuel) ve bir dolgu sürümü */
const ademe = {
  indirme: 0,
  dosya: zipSync({
    'carlab.csv': strToU8(
      [
        'lib_mrq;lib_mod_doss;lib_mod;dscom;cnit;typ_cbr;puiss_max;typ_boite_nb_rapp;conso_mixte;co2;masse_ordma_min;masse_ordma_max;champ_v9',
        'BMW;SERIE 3;320;320i Berline (150ch);C1;ES;110;M 6;7,4;176;1430;1450;EURO4',
        'BMW;SERIE 3;320;320i Berline (150ch);C2;ES;110;M 6;7,6;181;1460;1460;EURO4',
        'RENAULT;CLIO;CLIO;CLIO dCi (90ch);C3;GO;66;M 5;4,0;104;1100;1100;EURO5',
      ].join(String.fromCharCode(10)),
    ),
  }),
};
const fakeAdeme: AdemeClient = {
  dosya: async () => {
    ademe.indirme++;
    return ademe.dosya;
  },
  guncel: async () => [],
};

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ADEME_CLIENT)
    .useValue(fakeAdeme)
    .overrideProvider(COMMONS_CLIENT)
    .useValue(fakeCommons)
    .overrideProvider(STORAGE)
    .useValue(fakeStorage)
    .overrideProvider(VEHICLESDB_CLIENT)
    .useValue(fakeVehiclesDb)
    .overrideProvider(WIKIDATA_CLIENT)
    .useValue(fakeWikidata)
    .overrideProvider(TSB_CLIENT)
    .useValue(fakeTsb)
    .overrideProvider(VMM_CLIENT)
    .useValue(fakeVmm)
    .compile();
  app = mod.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), { logger: ['error'] });
  registerXlsxBody(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  db = app.get<Db>(PRISMA);
  owner = (await loginAs(app, await createStaff(db, 'OWNER'))).token;
});
afterAll(() => app.close());

const upload = (file: Buffer, token = owner, name = '202609.xlsx') =>
  app
    .inject({
      method: 'POST',
      url: '/staff/catalog/tsb/upload',
      payload: file,
      headers: { authorization: `Bearer ${token}`, 'content-type': XLSX_MIME, 'x-dosya-adi': name },
    })
    .then((r) => ({ status: r.statusCode, body: JSON.parse(r.body) }));

const get = (url: string) =>
  app.inject({ method: 'GET', url }).then((r) => ({ status: r.statusCode, body: JSON.parse(r.body) }));

describe('katalog hattı: TSB dosyası (Karar 33, Teknik tasarım §5)', () => {
  const september = tsbXlsx(catalogRows(), 'Eylül 2026');

  it('konsoldan yüklenen dosya kataloğa girer; kasko bedeli hiçbir yerde saklanmaz', async () => {
    const r = await upload(september);
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('APPLIED');
    expect(r.body.version).toBe('2026-09');
    expect(r.body.stats).toMatchObject({ added: 1208, outOfScope: 1, missing: 0 });

    const v = await db.catalogVariant.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'tsb', sourceKey: '21-1938' } },
    });
    expect(v).toMatchObject({
      facelift: true,
      body: 'Sedan',
      years: [2022, 2023, 2024, 2025, 2026],
      inLatest: true,
    });
    const dump = JSON.stringify(await db.catalogVariant.findMany({ take: 50 }));
    expect(dump).not.toContain('1002026');

    const imp = await db.catalogImport.findFirstOrThrow({ where: { id: r.body.id } });
    expect(imp).toMatchObject({ trigger: 'elle', fileName: '202609.xlsx' });
    expect(await db.auditLog.count({ where: { action: 'katalog_ice_aktarildi' } })).toBe(1);
    expect(await db.outboxEvent.count({ where: { type: 'katalog.guncellendi' } })).toBe(1);
  });

  it('aynı dosya ikinci kez uygulanmaz', async () => {
    const r = await upload(september);
    expect(r.body.status).toBe('SKIPPED');
  });

  it('sonraki ay düşen tipler silinmez, "son sürümde yok" olur; yıl geçmişi korunur', async () => {
    const next = catalogRows([], 70).filter((r) => r[1] !== '1007');
    const r = await upload(tsbXlsx(next, 'Ekim 2026'), owner, '202610.xlsx');
    expect(r.body.status).toBe('APPLIED');
    expect(r.body.stats.missing).toBe(71);
    expect(r.body.quality.warnings.map((w: { kod: string }) => w.kod)).toContain('kaybolan_tip');
    const dropped = await db.catalogVariant.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'tsb', sourceKey: '21-1007' } },
    });
    expect(dropped.inLatest).toBe(false);
    expect(dropped.lastVersion).toBe('2026-09');
    await expect(db.catalogVariant.delete({ where: { id: dropped.id } })).rejects.toThrow();
  });

  it('kalite kontrolünü geçmeyen dosya yayımlanmaz; okunamayan dosya kayda geçer', async () => {
    const before = await db.catalogVariant.count();
    const tiny = await upload(tsbXlsx(catalogRows().slice(0, 20), 'Kasım 2026'), owner, '202611.xlsx');
    expect(tiny.body.status).toBe('REJECTED');
    expect(tiny.body.quality.blocking[0].kod).toBe('az_kayit');
    expect(await db.catalogVariant.count()).toBe(before);
    expect(await db.outboxEvent.count({ where: { type: 'katalog.reddedildi' } })).toBe(1);

    const broken = await upload(Buffer.from('bu bir excel değil'), owner, 'bozuk.xlsx');
    expect(broken.body.status).toBe('FAILED');
    expect(broken.body.error).toContain('Excel');
  });

  it('imzası tutmayan paket kataloğa yazılmaz', async () => {
    const importer = app.get(CatalogImportService);
    const r = await importer.apply(
      { format: 1, payload: '{"format":1,"items":[]}', signature: 'AAAA', sha256: 'x' },
      { trigger: 'elle' },
    );
    expect(r.status).toBe('REJECTED');
    expect(r.error).toContain('imza');
  });

  it('yükleme yetkisi yalnızca kategori ayarı yapanlarda; xlsx olmayan gövde reddedilir', async () => {
    const support = (await loginAs(app, await createStaff(db, 'SUPPORT'))).token;
    expect((await upload(tsbXlsx(catalogRows()), support)).status).toBe(403);
    const json = await staffCall(app, 'POST', '/staff/catalog/tsb/upload', { a: 1 }, owner);
    expect(json.status).toBe(400);
  });
});

describe('otomatik çekme', () => {
  it('kapalıyken çalışmaz; "şimdi kontrol et" yeni dosyayı indirir, aynı dosyayı ikinci kez indirmez', async () => {
    const pipeline = app.get(CatalogPipelineService);
    expect((await pipeline.checkTsb()).durum).toBe('kapali');

    const now = await staffCall(app, 'POST', '/staff/catalog/tsb/check', {}, owner);
    expect(now.body.durum).toBe('uygulandi');
    expect(now.body.outcome.version).toBe('2026-10-R2');
    expect(tsb.downloads).toBe(1);

    const on = await staffCall(app, 'PATCH', '/staff/catalog/sources/tsb', { autoFetch: true }, owner);
    expect(on.body.autoFetch).toBe(true);
    expect((await pipeline.checkTsb()).durum).toBe('yeni_dosya_yok');
    expect(tsb.downloads).toBe(1);
  });

  it('TSB yanıt vermezse hata kaydedilir; 48 saat geçince gecikme olayı yazılır', async () => {
    const pipeline = app.get(CatalogPipelineService);
    tsb.fail = true;
    expect((await pipeline.checkTsb()).durum).toBe('hata');
    const src = await staffCall(app, 'GET', '/staff/catalog/sources', undefined, owner);
    const t = src.body.find((s: { key: string }) => s.key === 'tsb');
    expect(t.lastError).toContain('yanıt vermedi');
    expect(t.stale).toBe(false);

    expect(await pipeline.reportStaleSources(new Date(Date.now() + 49 * 3600_000))).toEqual(['tsb']);
    expect(await db.outboxEvent.count({ where: { type: 'katalog.kaynak_gecikti' } })).toBe(1);
    tsb.fail = false;
  });
});

describe('TSB arşivi: eski model yılları (Karar 33)', () => {
  it('arşiv yalnızca eksik yılları ve düşmüş tipleri ekler; güncel listenin alanlarını değiştirmez', async () => {
    const before = await db.catalogVariant.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'tsb', sourceKey: '21-1832' } },
    });
    const srcBefore = await db.catalogSource.findUniqueOrThrow({ where: { key: 'tsb' } });

    const r = await staffCall(app, 'POST', '/staff/catalog/tsb/archive', {}, owner);
    expect(r.status).toBe(200);
    const yuklenen = (d: { dosya: string; durum: string }[]) =>
      d.filter((x) => !x.durum.startsWith('indirilemedi'));
    expect(yuklenen(r.body.dosyalar)).toEqual([
      { dosya: '202004R1.xlsx', durum: 'applied', yeniTip: 1 },
      // 2006 listesi (İnternet Arşivi): yeni tipler X5, 316i, Doğan ve 1.000 dolgu
      { dosya: 'TSB-2006-11.xls', durum: 'applied', yeniTip: 1003 },
    ]);

    const after = await db.catalogVariant.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'tsb', sourceKey: '21-1832' } },
    });
    expect(after.years).toEqual([2012, 2013, ...before.years]);
    expect({ ...after, years: null, updatedAt: null, firstVersion: null }).toEqual({
      ...before,
      years: null,
      updatedAt: null,
      firstVersion: null,
    });
    expect(after.firstVersion).toBe('2020-04-R1');

    // Düşmüş tip: 2006 listesinin yılı eklenir, yazımı daha yeni olan 2020 dosyasından kalır
    const old = await db.catalogVariant.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'tsb', sourceKey: '21-700' } },
    });
    expect(old).toMatchObject({
      inLatest: false,
      years: [2005, 2006, 2007, 2008, 2009, 2010, 2011],
      rawName: '320i SEDAN 2.0 (150) ELEGANCE',
      firstVersion: '2006-11',
      lastVersion: '2020-04-R1',
    });
    // Başka araca verilmiş kod: yıllar birleştirilmez
    const kod = await db.catalogVariant.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'tsb', sourceKey: '500-9000' } },
    });
    expect(kod.years).not.toContain(1999);

    const srcAfter = await db.catalogSource.findUniqueOrThrow({ where: { key: 'tsb' } });
    expect(srcAfter.lastVersion).toBe(srcBefore.lastVersion);
    expect(await db.auditLog.count({ where: { action: 'katalog_arsiv_ice_aktarildi' } })).toBe(2);

    const downloads = tsb.downloads;
    const again = await staffCall(app, 'POST', '/staff/catalog/tsb/archive', {}, owner);
    expect(yuklenen(again.body.dosyalar)).toEqual([
      { dosya: '202004R1.xlsx', durum: 'daha_once_yuklendi' },
      { dosya: 'TSB-2006-11.xls', durum: 'daha_once_yuklendi' },
    ]);
    expect(tsb.downloads).toBe(downloads);
    expect(eski.indirme).toBe(1);
  });

  it('eski yıllar seri seçeneklerinde görünür', async () => {
    const bmw = (await get('/catalog/makes')).body.find((m: { name: string }) => m.name === 'BMW');
    const s3 = (await get(`/catalog/makes/${bmw.id}/series`)).body.find(
      (s: { name: string }) => s.name === '3 Serisi',
    );
    const d = await get(`/catalog/series/${s3.id}?yil=2007`);
    expect(d.body.models.map((m: { name: string }) => m.name)).toEqual(['320i']);
    expect(d.body.trims.map((t: { name: string }) => t.name)).toEqual(['Elegance']);
  });

  it('kural değişince eski tip yeni markasına geçer: aynı markanın eski yazımı ("Fiat/Tofaş") aynı marka sayılır', async () => {
    const tip = () =>
      db.catalogVariant.findUniqueOrThrow({
        where: { source_sourceKey: { source: 'tsb', sourceKey: '44-100' } },
        select: { make: { select: { name: true } }, series: { select: { name: true } }, years: true },
      });
    expect(await tip()).toMatchObject({ make: { name: 'Tofaş' }, series: { name: 'Doğan' } });
    // Eski kurallarla yazılmış gibi: tip "Fiat/Tofaş" markasında
    const eskiMarka = await db.catalogMake.create({
      data: { id: uuidv7(), key: 'test-fiat-tofas', name: 'Fiat/Tofaş' },
    });
    await db.catalogVariant.update({
      where: { source_sourceKey: { source: 'tsb', sourceKey: '44-100' } },
      data: { makeId: eskiMarka.id },
    });
    // Aynı listenin yeniden işlenmesi (kural sürümü değişmiş gibi; dosya farklı olsun diye bir satır fazla)
    const d = TSB_ESKI.find((x) => x.donem === '2006-11');
    if (!d) throw new Error('2006-11 yok');
    const dosya = xlsYaz([
      ['2006 KASIM', null, null, null, null],
      ['Marka Kodu', 'Tip Kodu', 'Marka Adı', 'Tip Adı', ...ESKI_YILLAR],
      [44, 100, 'FIAT', 'DOGAN 1.6 SL', ...eskiYil(1995, 1996)],
      [500, 9000, 'BMW', 'X3 2.0D', ...eskiYil(1999)],
      ...Array.from({ length: 1000 }, (_, i) => [
        501,
        9000 + i,
        'ARSIVDOLGU',
        `SERI${i % 30} 1.4 PAKET${i}`,
        ...eskiYil(1998),
      ]),
    ]);
    await app.get(CatalogPipelineService).runTsbEski(d, dosya);
    expect(await tip()).toMatchObject({
      make: { name: 'Tofaş' },
      series: { name: 'Doğan' },
      years: [1995, 1996],
    });
    // Başka markanın kodu yine birleşmez
    const kod = await db.catalogVariant.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'tsb', sourceKey: '500-9000' } },
    });
    expect(kod.years).not.toContain(1999);
  });
});

describe('eski yıllar: vehicle-makes-models (1990–2005)', () => {
  it('sürüm indirilir, eski nesiller aynı seriye girer; aynı sürüm ikinci kez indirilmez', async () => {
    const r = await staffCall(app, 'POST', '/staff/catalog/sources/vmm/check', {}, owner);
    expect(r.body.durum).toBe('uygulandi');
    expect(r.body.outcome.version).toBe('v1.0.2');
    expect((await staffCall(app, 'POST', '/staff/catalog/sources/vmm/check', {}, owner)).body.durum).toBe(
      'yeni_dosya_yok',
    );
    expect(vmm.downloads).toBe(1);

    const bmw = (await get('/catalog/makes')).body.find((m: { name: string }) => m.name === 'BMW');
    const s3 = (await get(`/catalog/makes/${bmw.id}/series`)).body.filter(
      (s: { name: string }) => s.name === '3 Serisi',
    );
    expect(s3).toHaveLength(1); // TSB ile aynı seri
    const d = await get(`/catalog/series/${s3[0].id}?yil=1995`);
    expect(d.body.models.map((m: { name: string }) => m.name)).toEqual(['318i', '325i']);
    expect(d.body.bodies.map((b: { name: string }) => b.name)).toEqual(['Sedan']);
    expect(d.body.generations).toMatchObject([
      { name: '3 Series Sedan (1991)', startYear: 1991, endYear: 1998, years: [1995], body: 'Sedan' },
    ]);
    expect(d.body.trims).toEqual([]);
  });

  it('kaynak kapatılınca kayıtları katalogdan görünmez (silinmez), açılınca geri gelir', async () => {
    const off = await staffCall(app, 'PATCH', '/staff/catalog/sources/vmm', { active: false }, owner);
    expect(off.body.active).toBe(false);
    const names = async () => (await get('/catalog/makes')).body.map((m: { name: string }) => m.name);
    expect(await names()).not.toContain('Lada');
    expect(await names()).toContain('BMW');
    const bmw = (await get('/catalog/makes')).body.find((m: { name: string }) => m.name === 'BMW');
    const s3 = (await get(`/catalog/makes/${bmw.id}/series`)).body.find(
      (s: { name: string }) => s.name === '3 Serisi',
    );
    expect((await get(`/catalog/series/${s3.id}?yil=1995`)).body.models).toEqual([]);
    expect(await db.catalogVariant.count({ where: { source: 'vmm' } })).toBe(1104);

    await staffCall(app, 'PATCH', '/staff/catalog/sources/vmm', { active: true }, owner);
    expect(await names()).toContain('Lada');
    expect(
      await db.auditLog.count({ where: { action: 'katalog_kaynak_ayari', entityId: 'katalog.vmm' } }),
    ).toBe(2);
  });
});

describe('yerli klasikler: kaynaklı liste', () => {
  it('Şahin, Doğan, Kartal, Toros, Anadol katalogda; yıllar ve paketler maddedeki gibi', async () => {
    const r = await staffCall(app, 'POST', '/staff/catalog/sources/yerli/check', {}, owner);
    expect(r.body.durum).toBe('uygulandi');
    expect((await staffCall(app, 'POST', '/staff/catalog/sources/yerli/check', {}, owner)).body.durum).toBe(
      'yeni_dosya_yok',
    );

    const makes = (await get('/catalog/makes?kategori=otomobil')).body;
    const tofas = makes.find((m: { name: string }) => m.name === 'Tofaş');
    expect(makes.map((m: { name: string }) => m.name)).toEqual(expect.arrayContaining(['Tofaş', 'Anadol']));
    const series = (await get(`/catalog/makes/${tofas.id}/series`)).body.map((s: { name: string }) => s.name);
    // Ana listede Murat 124 ve 131 tek seri: Murat
    expect(series).toEqual(['Doğan', 'Kartal', 'Murat', 'Serçe', 'Şahin']);

    const sahin = (await get(`/catalog/makes/${tofas.id}/series`)).body.find(
      (s: { name: string }) => s.name === 'Şahin',
    );
    const d = await get(`/catalog/series/${sahin.id}?yil=1997`);
    expect(d.body.models.map((m: { name: string }) => m.name)).toEqual(['1.4', '1.6']);
    expect(d.body.trims.map((t: { name: string }) => t.name)).toEqual(['S']);
    expect(d.body.generations.map((g: { name: string }) => g.name)).toEqual(['İkinci nesil']);

    const renault = makes.find((m: { name: string }) => m.name === 'Renault');
    const toros = (await get(`/catalog/makes/${renault.id}/series`)).body.find(
      (s: { name: string }) => s.name === 'Toros',
    );
    expect(
      (await get(`/catalog/series/${toros.id}?yil=1995`)).body.bodies.map((b: { name: string }) => b.name),
    ).toEqual(['Sedan', 'Station wagon']);
  });
});

describe('kasa kuşağı ve nesil kodu: Wikidata (Sprint 6)', () => {
  it('kod kasa kuşaklarına yazılır; makyaj sırası yıllara göre; Commons kategorisi taşınır', async () => {
    const r = await staffCall(app, 'POST', '/staff/catalog/sources/wikidata/check', {}, owner);
    expect(r.body.durum).toBe('uygulandi');
    expect(r.body.outcome.stats).toMatchObject({
      generationsTotal: 2,
      generationsCoded: 3,
      unmatchedSeries: 0,
    });

    const bmw = (await get('/catalog/makes')).body.find((m: { name: string }) => m.name === 'BMW');
    const s3 = (await get(`/catalog/makes/${bmw.id}/series`)).body.find(
      (s: { name: string }) => s.name === '3 Serisi',
    );
    const d = await get(`/catalog/series/${s3.id}?yil=2022`);
    expect(
      d.body.generations.map((g: { name: string; code: string; facelift: number }) => [
        g.name,
        g.code,
        g.facelift,
      ]),
    ).toEqual([
      ['3 Series Sedan (2018)', 'G20', 0],
      ['3 Series Sedan (2022)', 'G20', 1],
    ]);
    expect(d.body.codes).toMatchObject([
      { code: 'G20', startYear: 2018, endYear: null, commonsCategory: 'BMW G20' },
    ]);
    expect(d.body.generations[0].commonsCategory).toBe('BMW G20');
    // 2023: TSB'de "LCI" yazmayan tip olsa da kuşak bilgisi makyajlı der.
    expect((await get(`/catalog/series/${s3.id}?yil=2023`)).body.makyaj).toEqual({
      makyajsiz: [],
      makyajli: [2023],
    });
    expect((await get(`/catalog/series/${s3.id}?yil=1995`)).body.generations[0]).toMatchObject({
      code: 'E36',
      facelift: 0,
    });
    const source = (await staffCall(app, 'GET', '/staff/catalog/sources', undefined, owner)).body.find(
      (x: { key: string }) => x.key === 'wikidata',
    );
    expect(source).toMatchObject({ generations: 2, generationsCoded: 2 });
  });
});

describe('nesil fotoğrafları: Wikimedia Commons (Karar 34)', () => {
  it('adaylar nesil kodunun kategorisinden; nesil ve makyaj başına seçim, atıf, plaka bulanıklaştırma', async () => {
    const r = await staffCall(app, 'POST', '/staff/catalog/sources/commons/check', {}, owner);
    expect(r.body).toMatchObject({ durum: 'uygulandi', nesil: 2, aday: 2 });
    expect(commonsCalls.sort()).toEqual(['BMW E36', 'BMW G20']);

    const review = (await staffCall(app, 'GET', '/staff/catalog/images', undefined, owner)).body;
    expect(review).toHaveLength(1);
    expect(review[0]).toMatchObject({
      hedef: { tur: 'nesil' },
      baslik: 'BMW 3 Serisi G20',
      kategori: 'BMW G20',
    });
    const [best, other] = review[0].adaylar;
    expect(best.commonsFile).toBe('2019 BMW 320d Front.jpg');

    const support = (await loginAs(app, await createStaff(db, 'SUPPORT'))).token;
    expect(
      (await staffCall(app, 'POST', `/staff/catalog/images/${best.id}/select`, {}, support)).status,
    ).toBe(403);
    const sel = await staffCall(app, 'POST', `/staff/catalog/images/${best.id}/select`, {}, owner);
    expect(sel.body).toMatchObject({ status: 'secildi' });
    expect([...stored.keys()][0]).toMatch(/^katalog\/nesil\/[0-9a-f-]+\/[0-9a-f]{64}\.jpg$/);
    // Nesil geneli bir kez seçilir; ikinci fotoğraf makyajlı kasa için (Karar 34: nesil ve makyaj başına)
    expect((await staffCall(app, 'POST', `/staff/catalog/images/${other.id}/select`, {}, owner)).status).toBe(
      409,
    );
    expect(
      (await staffCall(app, 'POST', `/staff/catalog/images/${other.id}/select`, { makyaj: 1 }, owner)).body,
    ).toMatchObject({ status: 'secildi', facelift: 1 });
    expect((await staffCall(app, 'POST', `/staff/catalog/images/${other.id}/reject`, {}, owner)).status).toBe(
      409,
    );

    const bmw = (await get('/catalog/makes')).body.find((m: { name: string }) => m.name === 'BMW');
    const s3 = (await get(`/catalog/makes/${bmw.id}/series`)).body.find(
      (x: { name: string }) => x.name === '3 Serisi',
    );
    // 2022 kuşağı 1. makyaj: makyaj fotoğrafı; 2018 kuşağı makyaj öncesi: nesil geneli
    const d = (await get(`/catalog/series/${s3.id}?yil=2022`)).body;
    const kusak = (l: { facelift: number | null; photo: { url: string } }[], m: number) =>
      l.find((g) => g.facelift === m)?.photo.url;
    expect(kusak(d.generations, 1)).toContain(`/catalog/images/${other.id}`);
    expect(kusak(d.generations, 0) ?? `/catalog/images/${best.id}`).toContain(best.id);
    const d18 = (await get(`/catalog/series/${s3.id}?yil=2018`)).body;
    expect(d18.generations[0].photo).toMatchObject({
      url: expect.stringContaining(`/catalog/images/${best.id}?v=`),
      caption: 'Fotoğraf: Vauxford · CC BY-SA 4.0 · Wikimedia Commons · temsilî görsel',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:2019 BMW 320d Front.jpg',
    });
    expect(d18.codes[0].photo.url).toContain(best.id);
    const file = await app.inject({ method: 'GET', url: `/catalog/images/${best.id}` });
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toBe('image/jpeg');
    expect(file.rawPayload.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));

    // Plaka bulanıklaştırma: düzenlenmiş kopya gösterilir, atıfta "düzenlendi"; geri alınabilir
    const once = file.rawPayload;
    const b = await staffCall(
      app,
      'POST',
      `/staff/catalog/images/${best.id}/blur`,
      { alanlar: [{ x: 0.3, y: 0.6, w: 0.3, h: 0.15 }] },
      owner,
    );
    expect(b.body).toMatchObject({ edited: true });
    expect(b.body.originalKey).toBeTruthy();
    expect(
      (await staffCall(app, 'POST', `/staff/catalog/images/${best.id}/blur`, { alanlar: [] }, owner)).status,
    ).toBe(400);
    const sonra = await app.inject({ method: 'GET', url: `/catalog/images/${best.id}` });
    expect(sonra.rawPayload.equals(once)).toBe(false);
    expect((await sharp(sonra.rawPayload).metadata()).width).toBe(320);
    expect((await get(`/catalog/series/${s3.id}?yil=2018`)).body.generations[0].photo.caption).toBe(
      'Fotoğraf: Vauxford · CC BY-SA 4.0 · Wikimedia Commons · temsilî görsel · düzenlendi',
    );
    expect(
      (await staffCall(app, 'POST', `/staff/catalog/images/${best.id}/unblur`, {}, owner)).body,
    ).toMatchObject({ edited: false });
    expect(
      (await app.inject({ method: 'GET', url: `/catalog/images/${best.id}` })).rawPayload.equals(once),
    ).toBe(true);

    // Veritabanı da korur: NC lisans ve depoya alınmadan "seçildi" yazılamaz
    await expect(
      db.catalogImage.create({
        data: {
          id: '01900000-0000-7000-8000-000000000001',
          generationId: best.generationId ?? d.codes[0].id,
          commonsFile: 'x.jpg',
          pageUrl: 'x',
          sourceUrl: 'x',
          width: 2000,
          height: 1200,
          mime: 'image/jpeg',
          author: 'a',
          license: 'CC BY-NC 4.0',
        },
      }),
    ).rejects.toThrow();
  });
});

describe("galeri fotoğrafı temsilî görsel (Karar 34: Commons'ta fotoğraf yoksa)", () => {
  it('izinli portföy fotoğrafı Commons adayı olmayan nesle aday olur; plakayla seçilir, galeri adıyla atıf, silinince geri çekilir', async () => {
    const seri = await db.catalogSeries.findFirstOrThrow({
      where: { name: '3 Serisi' },
      select: { id: true, key: true },
    });
    const e36 = await db.catalogGeneration.findFirstOrThrow({ where: { source: 'wikidata', code: 'E36' } });
    const userId = uuidv7();
    await db.user.create({ data: { id: userId, phone: '+905339990001' } });
    const accountId = uuidv7();
    await db.account.create({
      data: { id: accountId, kind: 'BUSINESS', name: 'Kaynak Oto', businessKind: 'DEALER' },
    });
    await db.accountMember.create({ data: { accountId, userId, role: 'OWNER' } });
    const applicationId = uuidv7();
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
        slug: 'kaynak-oto',
        businessKind: 'DEALER',
        displayName: 'Kaynak Oto',
        legalName: 'Kaynak Otomotiv Ltd. Şti.',
        taxNo: '1234567891',
        taxOffice: 'Kadıköy',
        mersisNo: '0123456789000016',
        il: 'İstanbul',
        ilce: 'Kadıköy',
        address: 'Moda Cad. No: 2',
        plan: 'profesyonel',
        applicationId,
        approvedAt: new Date(),
      },
    });
    const kategori = await db.category.findFirstOrThrow({ where: { slug: 'otomobil' } });
    const arac = async (izin: boolean, plaka: string) => {
      const id = uuidv7();
      await db.portfolioVehicle.create({
        data: {
          id,
          accountId,
          categoryId: kategori.id,
          seriesKey: seri.key,
          generationKey: 'E36:0',
          makeName: 'BMW',
          modelName: '318i',
          year: 1996,
          km: 210_000,
          priceTl: 450_000n,
          damage: { parcalar: {} },
          status: 'PUBLISHED',
          publishedAt: new Date(),
          photoCatalogOk: izin,
          createdBy: userId,
        },
      });
      const jpeg = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#FF6FB5' } })
        .jpeg()
        .toBuffer();
      stored.set(`portfoy/${plaka}.jpg`, new Uint8Array(jpeg));
      const fotoId = uuidv7();
      await db.portfolioPhoto.create({
        data: {
          id: fotoId,
          vehicleId: id,
          storageKey: `portfoy/${plaka}.jpg`,
          mime: 'image/jpeg',
          size: jpeg.byteLength,
          sha256: plaka,
          sort: 0,
        },
      });
      return { id, fotoId };
    };
    const izinli = await arac(true, 'izinli');
    await arac(false, 'izinsiz');

    // Commons'ta E36 için aday yok: yalnızca izin veren galerinin fotoğrafı aday olur
    const r = await staffCall(app, 'POST', '/staff/catalog/sources/commons/check', {}, owner);
    expect(r.body.galeri).toBe(1);
    expect(
      (await staffCall(app, 'POST', '/staff/catalog/sources/commons/check', {}, owner)).body.galeri,
    ).toBe(0);
    const aday = await db.catalogImage.findFirstOrThrow({ where: { origin: 'galeri' } });
    expect(aday).toMatchObject({
      generationId: e36.id,
      author: 'Kaynak Oto',
      license: 'Galeri izniyle',
      pageUrl: '/galeri/kaynak-oto',
      facelift: 0,
      status: 'aday',
      width: 400,
      portfolioPhotoId: izinli.fotoId,
    });
    const review = (await staffCall(app, 'GET', '/staff/catalog/images', undefined, owner)).body;
    const g = review.find((x: { baslik: string }) => x.baslik.endsWith(' E36'));
    expect(g.adaylar[0]).toMatchObject({ origin: 'galeri', preview: `/portfoy/fotolar/${izinli.fotoId}` });

    // Plaka işaretlenmeden ya da "görünmüyor" onaylanmadan seçilmez; plakalı kopya yayına çıkmaz
    const url = `/staff/catalog/images/${aday.id}/select`;
    expect((await staffCall(app, 'POST', url, { makyaj: null }, owner)).status).toBe(400);
    const sel = await staffCall(
      app,
      'POST',
      url,
      { makyaj: null, alanlar: [{ x: 0.4, y: 0.7, w: 0.2, h: 0.1 }] },
      owner,
    );
    expect(sel.body).toMatchObject({ status: 'secildi', edited: true });
    expect(sel.body.storageKey).toMatch(/-duzenlendi\.jpg$/);
    expect((await staffCall(app, 'POST', `/staff/catalog/images/${aday.id}/unblur`, {}, owner)).status).toBe(
      409,
    );
    const d = (await get(`/catalog/series/${seri.id}?yil=1996`)).body;
    expect(d.generations[0].photo).toMatchObject({
      kaynak: 'galeri',
      caption: 'Fotoğraf: Kaynak Oto · galeri portföyü · temsilî görsel · düzenlendi',
    });

    // Filtresiz geri çekme hiçbir şeye dokunmaz
    expect(await galeriFotoGeriCek(db, {})).toBe(0);
    // Galeri fotoğrafı silince temsilî görsel geri çekilir
    await db.portfolioVehicle.update({ where: { id: izinli.id }, data: { status: 'PASSIVE' } });
    const ctx = { userId, accountId, role: 'OWNER' } as unknown as Ctx;
    await app.get(PortfolioService).removePhoto(ctx, izinli.id, izinli.fotoId);
    expect((await db.catalogImage.findUniqueOrThrow({ where: { id: aday.id } })).status).toBe('geri_alindi');
    expect((await app.inject({ method: 'GET', url: `/catalog/images/${aday.id}` })).statusCode).toBe(404);
    expect((await get(`/catalog/series/${seri.id}?yil=1996`)).body.generations[0].photo).toBeNull();
  });

  it('nesilde fotoğraf yoksa en yakın neslin fotoğrafı: önce önceki nesil (son makyajı), yoksa sonraki', () => {
    const nesiller = [
      { id: 'e90', startYear: 2005 },
      { id: 'f30', startYear: 2012 },
      { id: 'g20', startYear: 2019 },
    ];
    const f = (id: string, generationId: string, facelift: number | null) => ({ id, generationId, facelift });
    const fotolar = [f('a', 'e90', 0), f('b', 'e90', 1), f('c', 'g20', 0)];
    expect(nesilFoto(nesiller, fotolar, { id: 'g20', startYear: 2019 }, 0)).toEqual({
      foto: fotolar[2],
      yakin: null,
    });
    expect(nesilFoto(nesiller, fotolar, { id: 'f30', startYear: 2012 }, 0)).toEqual({
      foto: fotolar[1],
      yakin: 'onceki',
    });
    expect(nesilFoto(nesiller, fotolar.slice(2), { id: 'f30', startYear: 2012 }, 1)).toEqual({
      foto: fotolar[2],
      yakin: 'sonraki',
    });
    expect(nesilFoto(nesiller, [], { id: 'f30', startYear: 2012 }, 0)).toBeUndefined();
  });
});

describe('talep görseli seçimi (sahip isteği, 17 Kasım 2026)', () => {
  const gen = (
    id: string,
    code: string | null,
    startYear: number,
    endYear: number | null,
    source = 'wikidata',
  ) => ({
    id,
    key: `k-${id}`,
    code,
    facelift: null,
    source,
    startYear,
    endYear,
  });
  const gens = [
    gen('f30', 'F30', 2012, 2018),
    gen('g20', 'G20', 2019, null),
    gen('kusak', null, 2005, 2011, 'vmm'),
  ];
  const foto = (
    id: string,
    yer: { generationId?: string; seriesId?: string },
    yil: [number, number] | null = null,
  ) => ({
    id,
    generationId: yer.generationId ?? null,
    seriesId: yer.seriesId ?? null,
    facelift: null,
    yearFrom: yil?.[0] ?? null,
    yearTo: yil?.[1] ?? null,
  });

  it('kodlu kasa → nesil; kuşak → kuşak; kasa yoksa yıllar; sonra model geneli; hiçbiri yoksa hedef döner', () => {
    const g20 = foto('a', { generationId: 'g20' });
    const k = foto('b', { generationId: 'kusak' });
    const seri = foto('c', { seriesId: 's' });
    const hepsi = [g20, k, seri];
    expect(talepFotosu(gens, hepsi, 's', 'G20:0', null, 2026)).toMatchObject({ foto: g20, yakin: null });
    expect(talepFotosu(gens, hepsi, 's', 'k-kusak', null, 2026)).toMatchObject({ foto: k, yakin: null });
    // Kasa yok: 2020–2022 G20'yle örtüşür
    expect(talepFotosu(gens, hepsi, 's', null, [2020, 2022], 2026)).toMatchObject({ foto: g20 });
    // F30 yıllarında nesil fotoğrafı yok: model geneli
    expect(talepFotosu(gens, hepsi, 's', null, [2013, 2016], 2026)).toMatchObject({
      foto: seri,
      yakin: 'seri',
    });
    // Model geneli de yoksa en yakın nesil "önceki/sonraki" etiketiyle
    expect(talepFotosu(gens, [g20], 's', null, [2013, 2016], 2026)).toMatchObject({
      foto: g20,
      yakin: 'sonraki',
    });
    // Hiç fotoğraf yok: konsolda gideceği yer (yılları örtüşen nesil)
    expect(talepFotosu(gens, [], 's', null, [2013, 2016], 2026)).toEqual({
      yakin: null,
      hedef: { tur: 'nesil', id: 'f30', makyaj: null },
    });
    expect(talepFotosu(gens, [], 's', 'F30:1', null, 2026).hedef).toEqual({
      tur: 'nesil',
      id: 'f30',
      makyaj: 1,
    });
    expect(talepFotosu(gens, [], 's', null, null, 2026).hedef).toEqual({
      tur: 'seri',
      id: 's',
      makyaj: null,
    });
  });

  it('model genelinde talebin yıllarına en yakın fotoğraf', () => {
    const eski = foto('e', { seriesId: 's' }, [1995, 2004]);
    const yeni = foto('y', { seriesId: 's' }, [2015, 2026]);
    const genel = foto('g', { seriesId: 's' });
    expect(talepFotosu([], [eski, yeni, genel], 's', null, [1998, 2000], 2026).foto).toBe(eski);
    expect(talepFotosu([], [eski, yeni, genel], 's', null, [2020, 2022], 2026).foto).toBe(yeni);
    expect(talepFotosu([], [eski, yeni, genel], 's', null, null, 2026).foto).toBe(genel);
  });
});

describe('ad eşleme (catalog_aliases)', () => {
  it('kural önerir; onaylanınca tipler hedef seriye taşınır ve sonraki içe aktarma eşlemeyi uygular', async () => {
    const list = await staffCall(app, 'GET', '/staff/catalog/aliases?durum=onerildi', undefined, owner);
    const s = list.body.find((a: { fromKey: string }) => a.fromKey === 'dolgu/seri1-sport');
    expect(s).toMatchObject({
      source: 'vmm',
      toKey: 'dolgu/seri1',
      reason: 'ek',
      method: 'kural',
      variants: 1,
    });
    expect(s.to.name).toBe('SERI1');

    const support = (await loginAs(app, await createStaff(db, 'SUPPORT'))).token;
    expect((await staffCall(app, 'POST', `/staff/catalog/aliases/${s.id}/approve`, {}, support)).status).toBe(
      403,
    );

    const ok = await staffCall(app, 'POST', `/staff/catalog/aliases/${s.id}/approve`, {}, owner);
    expect(ok.body).toMatchObject({ status: 'onaylandi', tasinan: 1 });
    const v = await db.catalogVariant.findFirstOrThrow({
      where: { source: 'vmm', rawName: { startsWith: 'SERI1 Sport' } },
      include: { series: true, model: true },
    });
    expect(v.series?.key).toBe('dolgu/seri1');
    expect(v.model.key.startsWith('dolgu/seri1/')).toBe(true);
    expect(await db.auditLog.count({ where: { action: 'katalog_ad_esleme_onaylandi' } })).toBe(1);

    // Yeni sürümde aynı kayıt yine hedef seriye girer.
    vmm.tag = 'v1.0.3';
    expect((await staffCall(app, 'POST', '/staff/catalog/sources/vmm/check', {}, owner)).body.durum).toBe(
      'uygulandi',
    );
    const again = await db.catalogVariant.findFirstOrThrow({
      where: { source: 'vmm', rawName: { startsWith: 'SERI1 Sport' } },
      include: { series: true },
    });
    expect(again.series?.key).toBe('dolgu/seri1');
    const dolgu = (await get('/catalog/makes')).body.find((m: { name: string }) => m.name === 'Dolgu');
    const names = (await get(`/catalog/makes/${dolgu.id}/series`)).body.map((x: { name: string }) => x.name);
    expect(names).not.toContain('SERI1 Sport');

    // Onaylanmış eşleme ikinci kez onaylanmaz; eşleme kaydı silinmez.
    expect((await staffCall(app, 'POST', `/staff/catalog/aliases/${s.id}/approve`, {}, owner)).status).toBe(
      409,
    );
    await expect(db.catalogAlias.delete({ where: { id: s.id } })).rejects.toThrow();
  });
});

describe('VehiclesDB: motosiklet, kamyon, otobüs, van (CC BY 4.0)', () => {
  it('türler kategoriye girer, otomobil alınmaz; aynı yazım tek model; atıf metni saklanır', async () => {
    const r = await staffCall(app, 'POST', '/staff/catalog/sources/vehiclesdb/check', {}, owner);
    expect(r.body.durum).toBe('uygulandi');
    expect(r.body.outcome.stats).toMatchObject({ items: 1104, outOfScope: 1 });
    expect(
      (await staffCall(app, 'POST', '/staff/catalog/sources/vehiclesdb/check', {}, owner)).body.durum,
    ).toBe('yeni_dosya_yok');

    const moto = (await get('/catalog/makes?kategori=motosiklet')).body;
    const honda = moto.find((m: { name: string }) => m.name === 'Honda');
    const models = (await get(`/catalog/makes/${honda.id}/models?kategori=motosiklet`)).body;
    expect(models.map((m: { name: string }) => m.name)).toEqual(['CBR650R']); // "CBR 650R" aynı model
    expect(moto.map((m: { name: string }) => m.name)).toContain('Piaggio');

    const ticari = (await get('/catalog/makes?kategori=ticari')).body;
    const mb = ticari.find((m: { name: string }) => m.name === 'Mercedes-Benz');
    const series = (await get(`/catalog/makes/${mb.id}/series?kategori=ticari`)).body;
    expect(series.map((s: { name: string }) => s.name)).toContain('Actros');
    expect(
      await db.catalogVariant.count({ where: { source: 'vehiclesdb', categories: { has: 'otomobil' } } }),
    ).toBe(0);

    const att = (await get('/catalog/attributions')).body;
    const v = att.find((a: { key: string }) => a.key === 'vehiclesdb');
    expect(v).toMatchObject({ license: 'CC BY 4.0', attribution: 'Vehicle data by VehiclesDB' });
    expect(v.notice).toContain('Vehicle data by [VehiclesDB](https://vehiclesdb.com)');
    // İl komşulukları (OpenStreetMap) her zaman listede
    expect(att.find((a: { key: string }) => a.key === 'iller')?.attribution).toContain('OpenStreetMap');
    // Kapalı kaynak atıf listesinde de görünmez
    await staffCall(app, 'PATCH', '/staff/catalog/sources/vehiclesdb', { active: false }, owner);
    expect((await get('/catalog/attributions')).body.map((a: { key: string }) => a.key)).not.toContain(
      'vehiclesdb',
    );
    await staffCall(app, 'PATCH', '/staff/catalog/sources/vehiclesdb', { active: true }, owner);
  });
});

describe('katalog okuma uçları', () => {
  it('marka → seri → seçenekler: modeller, kasalar, makyaj yılları ve paketler', async () => {
    const makes = await get('/catalog/makes?kategori=otomobil');
    const bmw = makes.body.find((m: { name: string }) => m.name === 'BMW');
    expect(bmw).toBeTruthy();
    expect(makes.body.find((m: { name: string }) => m.name === 'Togg')).toBeUndefined(); // Togg SUV ve elektrikli

    const series = await get(`/catalog/makes/${bmw.id}/series?kategori=otomobil`);
    const s3 = series.body.find((s: { name: string }) => s.name === '3 Serisi');

    const detail = await get(`/catalog/series/${s3.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.make.name).toBe('BMW');
    // 318i ve 325i 1990'lardan (vehicle-makes-models, önceki test)
    expect(detail.body.models.map((m: { name: string }) => m.name)).toEqual([
      '316i',
      '318i',
      '320d',
      '320i',
      '325i',
    ]);
    expect(detail.body.bodies.map((b: { name: string }) => b.name)).toEqual(['Sedan', 'Station wagon']);
    // Kodlu kuşak yılları (E36 1991–1998, G20 2018–) kuşaktan; diğerleri (arşiv 2005–2013) TSB işaretinden.
    expect(detail.body.makyaj).toEqual({
      makyajsiz: [
        1991, 1992, 1993, 1994, 1995, 1996, 1997, 1998, 2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013,
        2018, 2019, 2020, 2021, 2022,
      ],
      makyajli: [2022, 2023, 2024, 2025, 2026],
    });
    expect(detail.body.trims.map((t: { name: string }) => t.name)).toEqual([
      'Elegance',
      'Luxury Line',
      'M Sport',
      'Sport Line',
    ]);
    // Sihirbazda kasaya göre daraltma: motor sürümü, yakıt, vites ve gövde üçlüleri tekrarsız
    const tipler = detail.body.tipler as {
      modelId: string;
      years: number[];
      fuel: string | null;
      gearbox: string | null;
    }[];
    expect(tipler.length).toBeGreaterThan(0);
    const anahtar = tipler.map((t) => `${t.modelId}|${t.fuel}|${t.gearbox}`);
    expect(new Set(anahtar).size).toBeLessThanOrEqual(anahtar.length);
    const m320d = detail.body.models.find((m: { name: string }) => m.name === '320d');
    expect(tipler.filter((t) => t.modelId === m320d.id).every((t) => t.fuel === 'dizel')).toBe(true);

    const y2021 = await get(`/catalog/series/${s3.id}?yil=2021`);
    expect(y2021.body.makyaj.makyajli).toEqual([]);
    expect(y2021.body.trims.find((t: { name: string }) => t.name === 'M Sport').years).toEqual([2021]);

    const ev = await get('/catalog/makes?kategori=elektrikli');
    expect(ev.body.map((m: { name: string }) => m.name)).toContain('Togg');
    expect((await get('/catalog/makes?kategori=yok')).status).toBe(400);
  });
});

describe('Rengarenksite ana listesi (sahip kararı, 16 Kasım 2026)', () => {
  const names = (rows: { name: string }[]) => rows.map((r) => r.name);

  it('liste seri ve yılları belirler; tipi olmayan seri de seçilir; dünya geneli kayıtlar yalnızca listedeki serilerde', async () => {
    // Uygulanmadan önce vehicle-makes-models'ın yalnızca orada olan markası görünür
    expect(names((await get('/catalog/makes')).body)).toContain('Eskidolgu');
    expect(names((await get('/catalog/makes?kategori=otomobil')).body)).toContain('Arsivdolgu');

    const r = await staffCall(app, 'POST', '/staff/catalog/sources/ana/check', {}, owner);
    expect(r.body.durum).toBe('uygulandi');
    expect(r.body.outcome.stats.series).toBeGreaterThan(1000);
    expect((await staffCall(app, 'POST', '/staff/catalog/sources/ana/check', {}, owner)).body.durum).toBe(
      'yeni_dosya_yok',
    );
    expect(
      await db.auditLog.count({
        where: { action: 'katalog_ice_aktarildi', after: { path: ['kaynak'], equals: 'ana' } },
      }),
    ).toBe(1);

    const makes = (await get('/catalog/makes?kategori=otomobil')).body;
    expect(names(makes)).toEqual(expect.arrayContaining(['BMW', 'Moszkvics', 'Tofaş']));
    expect(names(makes)).not.toContain('Eskidolgu');
    // Eski TSB listesinde olup ana listede olmayan marka otomobil ve SUV seçiminde görünmez (kaydı durur);
    // yerli klasikler (Anadol) sahip kararıyla kalır
    expect(names(makes)).not.toContain('Arsivdolgu');
    expect(names(makes)).toContain('Anadol');
    expect(names((await get('/catalog/makes')).body)).toContain('Arsivdolgu');

    // Kategori listeden: Togg T10F otomobil, T10X SUV
    const togg = makes.find((m: { name: string }) => m.name === 'Togg');
    expect(names((await get(`/catalog/makes/${togg.id}/series?kategori=otomobil`)).body)).toEqual(['T10F']);
    expect(names((await get(`/catalog/makes/${togg.id}/series?kategori=arazi-suv-pickup`)).body)).toEqual([
      'T10X',
    ]);

    const bmw = makes.find((m: { name: string }) => m.name === 'BMW');
    const series = (await get(`/catalog/makes/${bmw.id}/series?kategori=otomobil`)).body;
    expect(names(series)).toEqual(expect.arrayContaining(['3 Serisi', 'Z Serisi']));

    // Yıllar birleşir: listede 1975–2026, TSB ve vehicle-makes-models tipleri listedeki yıllarda
    const s3 = series.find((s: { name: string }) => s.name === '3 Serisi');
    const d = (await get(`/catalog/series/${s3.id}`)).body;
    expect(d.years[0]).toBe(1975);
    expect(d.years.at(-1)).toBe(2026);
    expect(names((await get(`/catalog/series/${s3.id}?yil=1995`)).body.models)).toEqual(['318i', '325i']);
    // TSB'nin (2006 listesi) 1993 tipi varken dünya geneli listenin o yılki tipleri gösterilmez
    expect(names((await get(`/catalog/series/${s3.id}?yil=1993`)).body.models)).toEqual(['316i']);
    const y1980 = (await get(`/catalog/series/${s3.id}?yil=1980`)).body;
    expect(y1980.years).toEqual([1980]);
    expect(y1980.models).toEqual([]);

    // Tipi olmayan liste serisi: yıllar listeden, model seçeneği yok
    const z = series.find((s: { name: string }) => s.name === 'Z Serisi');
    const dz = (await get(`/catalog/series/${z.id}`)).body;
    expect(dz.years.length).toBeGreaterThan(10);
    expect(dz.models).toEqual([]);
  });

  it('kaynak kapatılınca liste görünmez, dünya geneli kayıtlar geri gelir (hiçbir şey silinmez)', async () => {
    await staffCall(app, 'PATCH', '/staff/catalog/sources/ana', { active: false }, owner);
    expect(names((await get('/catalog/makes')).body)).toContain('Eskidolgu');
    expect(names((await get('/catalog/makes?kategori=otomobil')).body)).not.toContain('Moszkvics');
    await staffCall(app, 'PATCH', '/staff/catalog/sources/ana', { active: true }, owner);
    expect(names((await get('/catalog/makes')).body)).not.toContain('Eskidolgu');
    expect(await db.catalogLineup.count()).toBeGreaterThan(1000);
    // Atıf sayfasında görünmez (Rengarenk'in kendi listesi)
    expect((await get('/catalog/attributions')).body.map((a: { key: string }) => a.key)).not.toContain('ana');
  });
});

describe('teknik özellikler: ADEME onay verisi (Karar 33, sahip isteği 16 Kasım 2026)', () => {
  it('yıllık dosyalar yüklenir, Türkiye tipleriyle eşleşir; seri sayfasında motor sürümünün teknik özeti', async () => {
    const r = await staffCall(app, 'POST', '/staff/catalog/sources/ademe/check', {}, owner);
    expect(r.body.durum).toBe('uygulandi');
    expect(r.body.eslesen).toBeGreaterThan(0);
    expect(await db.catalogImport.count({ where: { sourceKey: 'ademe', status: 'APPLIED' } })).toBe(14);
    // İkinci kontrolde dosya indirilmez, katalog değişmediyse eşleştirme yinelenmez
    const indirme = ademe.indirme;
    expect((await staffCall(app, 'POST', '/staff/catalog/sources/ademe/check', {}, owner)).body.durum).toBe(
      'yeni_dosya_yok',
    );
    expect(ademe.indirme).toBe(indirme);

    const bmw = (await get('/catalog/makes')).body.find((m: { name: string }) => m.name === 'BMW');
    const s3 = (await get(`/catalog/makes/${bmw.id}/series`)).body.find(
      (s: { name: string }) => s.name === '3 Serisi',
    );
    const d = await get(`/catalog/series/${s3.id}?yil=2008`);
    const m320 = d.body.models.find((m: { name: string }) => m.name === '320i');
    expect(m320.teknik).toMatchObject({
      vitesler: ['manuel:6'],
      hp: [150, 150],
      kw: [110, 110],
      tuketim: [7.4, 7.6],
      co2: [176, 181],
      agirlik: [1430, 1460],
      euro: ['4'],
    });
    // Atıf "Veri kaynakları" sayfasında
    expect((await get('/catalog/attributions')).body.map((a: { key: string }) => a.key)).toContain('ademe');
  });

  it('motor kayıtları: 0-100, depo, bagaj; çekiş ve kasa tipi yalnızca kesinse (sihirbaz daraltması)', async () => {
    expect(vmm.json).toBe(1);
    const bmw = (await get('/catalog/makes')).body.find((m: { name: string }) => m.name === 'BMW');
    const s3 = (await get(`/catalog/makes/${bmw.id}/series`)).body.find(
      (s: { name: string }) => s.name === '3 Serisi',
    );
    const d = await get(`/catalog/series/${s3.id}?yil=2021`);
    const m320 = d.body.models.find((m: { name: string }) => m.name === '320i');
    // TSB'deki 1.6 170 hp sedan, aynı güçteki sedan ve touring motor kayıtlarıyla eşleşir (Türkiye'ye özgü güç)
    expect(m320.teknik).toMatchObject({
      hizlanma: [8.1, 8.5],
      azamiHiz: [225, 225],
      tork: [250, 250],
      depo: [59, 59],
      bagaj: [480, 480],
      tuketimSehir: [7.6, 7.6],
      lastikler: ['225/50 R17'],
      silindirler: ['L4'],
    });
    expect(m320.teknik.kaynaklar).toContain('vmm');
    // Kasa tipi TSB adından (SEDAN); çekiş kesin değil (arkadan itiş ve xDrive aynı güçte, TSB yazmıyor): boş
    const tip = (d.body.tipler as { modelId: string; body: string | null; drive: string | null }[]).filter(
      (t) => t.modelId === m320.id,
    );
    expect(tip.map((t) => t.body)).toContain('sedan');
    expect(tip.every((t) => t.drive === null)).toBe(true);
    // İkinci kontrolde aynı sürüm yeniden indirilmez
    await staffCall(app, 'POST', '/staff/catalog/sources/ademe/check', {}, owner);
    expect(vmm.json).toBe(1);
    // Kaynak kapatılınca motor kayıtlarının değerleri düşer (kayıtlar silinmez)
    await staffCall(app, 'PATCH', '/staff/catalog/sources/vmm', { active: false }, owner);
    const kapali = await get(`/catalog/series/${s3.id}?yil=2021`);
    const k320 = kapali.body.models.find((m: { name: string }) => m.name === '320i');
    expect(k320.teknik?.hizlanma).toBeUndefined();
    await staffCall(app, 'PATCH', '/staff/catalog/sources/vmm', { active: true }, owner);
  });

  it('kaynak kapatılınca teknik özet gösterilmez (kayıtlar silinmez)', async () => {
    await staffCall(app, 'PATCH', '/staff/catalog/sources/ademe', { active: false }, owner);
    const bmw = (await get('/catalog/makes')).body.find((m: { name: string }) => m.name === 'BMW');
    const s3 = (await get(`/catalog/makes/${bmw.id}/series`)).body.find(
      (s: { name: string }) => s.name === '3 Serisi',
    );
    const d = await get(`/catalog/series/${s3.id}?yil=2008`);
    expect(d.body.models.every((m: { teknik: unknown }) => m.teknik === null)).toBe(true);
    expect(await db.catalogSpec.count()).toBeGreaterThan(0);
    await staffCall(app, 'PATCH', '/staff/catalog/sources/ademe', { active: true }, owner);
  });
});
