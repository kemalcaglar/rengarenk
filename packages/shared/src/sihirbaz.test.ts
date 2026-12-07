import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from './category-defaults.js';
import { effectiveFields } from './category-schema.js';
import { kasaGovdesi, kasaKusaklari } from './kasa.js';
import {
  acikSoruSayisi,
  elleYaz,
  gecilenEkle,
  kasadanKasaTipi,
  kasaTipiOf,
  kesinSecenekler,
  kriterSirasi,
  secimiDaralt,
  sihirbazAltSil,
  tipSecimeUyar,
  uygunSecenekler,
} from './sihirbaz.js';

const otomobil = DEFAULT_CATEGORIES.find((c) => c.slug === 'otomobil')?.definition;
if (!otomobil) throw new Error('otomobil yok');
const kriterler = effectiveFields(otomobil).filter((f) => f.step === 'kriterler');
const alan = (k: string) => {
  const f = kriterler.find((x) => x.key === k);
  if (!f) throw new Error(`${k} yok`);
  return f;
};

describe('sihirbaz 3. adım (sahip isteği, 17 Kasım 2026)', () => {
  it('sıra: kasa, paket, yıl, diğerleri; bütçe bu adımda değil (konum ve iletişimde); hasar kaydı, motor hacmi ve gücü sorulmaz', () => {
    const s = kriterSirasi(kriterler).map((f) => f.key);
    expect(s.slice(0, 3)).toEqual(['kasa', 'paket', 'yil']);
    expect(s).not.toContain('butce');
    expect(s).not.toContain('hasar');
    expect(s).not.toContain('motorHacmi');
    expect(s).not.toContain('motorGucu');
  });

  it('adım adım açılır: yanıtlanan sorunun bir sonrasına kadar; "Fark etmez" de yanıttır', () => {
    const s = kriterSirasi(kriterler);
    const v: Record<string, unknown> = {};
    const yanitli = (f: { key: string }) => v[f.key] !== undefined;
    expect(acikSoruSayisi(s, yanitli, new Set())).toBe(1);
    v.kasa = ['F30:0'];
    expect(acikSoruSayisi(s, yanitli, new Set())).toBe(2);
    expect(acikSoruSayisi(s, yanitli, new Set(['paket']))).toBe(3);
    // Yeniden açılan taslakta sonraki yanıtlı soru öncekileri de açık tutar
    expect(acikSoruSayisi(s, (f) => f.key === 'km', new Set())).toBe(s.findIndex((f) => f.key === 'km') + 2);
  });

  it('kasaya göre yakıt, vites ve kasa tipi daralır; katalog bilgi vermiyorsa daraltılmaz', () => {
    const tipler = [
      { years: [2009, 2010], fuel: 'benzin', gearbox: 'otomatik', body: null },
      { years: [2010, 2011], fuel: 'dizel', gearbox: 'manuel', body: null },
      { years: [2015], fuel: 'elektrik', gearbox: 'otomatik', body: null },
    ];
    const y = { min: 2009, max: 2011 };
    // Benzinliye LPG takılabilir
    expect(uygunSecenekler(alan('yakit'), tipler, y).map((o) => o.value)).toEqual([
      'benzin',
      'dizel',
      'lpg_benzin',
    ]);
    expect(uygunSecenekler(alan('vites'), tipler, y).map((o) => o.value)).toEqual(['manuel', 'otomatik']);
    expect(
      uygunSecenekler(alan('kasaTipi'), tipler, y, ['Sedan', 'Station wagon']).map((o) => o.value),
    ).toEqual(['sedan', 'station_wagon']);
    // Gövde bilinmiyor: bütün kasa tipleri
    expect(uygunSecenekler(alan('kasaTipi'), tipler, y)).toHaveLength(alan('kasaTipi').options?.length ?? 0);
    // Vitesi bilinmeyen tip çoksa vites daraltılmaz
    const bilinmez = tipler.map((t) => ({ ...t, gearbox: null }));
    expect(uygunSecenekler(alan('vites'), bilinmez, y)).toHaveLength(3);
    // Kasa seçilmediyse (yıl elle) daraltılmaz
    expect(uygunSecenekler(alan('yakit'), tipler, null)).toHaveLength(5);
  });

  it('kasa tipi ve çekiş: hepsi kesin ve en az iki farklı değer varsa sorulur, yalnızca var olanlarla', () => {
    const t = (body: string | null, drive: string | null, trimId = 'p1', years = [2020]) => ({
      years,
      fuel: 'benzin',
      gearbox: 'otomatik',
      body,
      drive,
      trimId,
    });
    const secim = { yillar: { min: 2019, max: 2022 } };
    // Hatchback ve coupe var: sedan seçeneği yok
    expect(
      kesinSecenekler(alan('kasaTipi'), [t('hatchback', 'onden'), t('coupe', 'onden')], secim)?.map(
        (o) => o.value,
      ),
    ).toEqual(['hatchback', 'coupe']);
    // Tek kasa tipi ya da tek çekiş: sorulmaz
    expect(
      kesinSecenekler(alan('kasaTipi'), [t('hatchback', 'onden'), t('hatchback', 'onden')], secim),
    ).toBeNull();
    expect(kesinSecenekler(alan('cekis'), [t('hatchback', 'onden'), t('coupe', 'onden')], secim)).toBeNull();
    // Bir tipte bilinmiyor: sorulmaz (tahmin yok)
    expect(kesinSecenekler(alan('cekis'), [t('sedan', 'onden'), t('sedan', null)], secim)).toBeNull();
    // Önden ve 4x4: otomobilde "4x4 / AWD" seçeneği
    expect(
      kesinSecenekler(alan('cekis'), [t('sedan', 'onden'), t('sedan', '4x4')], secim)?.map((o) => o.value),
    ).toEqual(['onden', 'dort']);
    // Paket seçildiyse yalnızca o paketin tipleri: p2 yalnızca 4x4 → sorulmaz
    expect(
      kesinSecenekler(alan('cekis'), [t('sedan', 'onden', 'p1'), t('sedan', '4x4', 'p2')], {
        ...secim,
        paketler: ['p2'],
      }),
    ).toBeNull();
    // Kasanın yıllarında tip yok ya da yıl seçilmedi: sorulmaz
    expect(kesinSecenekler(alan('cekis'), [t('sedan', 'onden', 'p1', [2010])], secim)).toBeNull();
    expect(kesinSecenekler(alan('cekis'), [t('sedan', 'onden')], { yillar: null })).toBeNull();
  });

  it('seçilen kasa kasa tipini belirler (sahip bildirimi, 7 Aralık 2026: sedan kasada hatchback çıkıyordu)', () => {
    const t = (body: string | null, drive: string | null, fuel = 'benzin') => ({
      years: [2018],
      fuel,
      gearbox: 'otomatik',
      body,
      drive,
      trimId: 'p1',
    });
    // Megane 1.3 TCe: aynı yıllarda hatchback ve sedan tipi var
    const tipler = [t('hatchback', 'onden'), t('sedan', 'onden'), t('hatchback', '4x4', 'dizel')];
    const yillar = { min: 2016, max: 2020 };
    // Kasa seçilmeden (yıl elle): iki kasa tipi sorulur
    expect(kesinSecenekler(alan('kasaTipi'), tipler, { yillar })?.map((o) => o.value)).toEqual([
      'sedan',
      'hatchback',
    ]);
    // Sedan kasa: kasa tipi sorulmaz, kasadan gelir
    const sedan = { yillar, govdeler: ['Sedan'] };
    expect(kesinSecenekler(alan('kasaTipi'), tipler, sedan)).toBeNull();
    expect(kasadanKasaTipi(alan('kasaTipi'), sedan.govdeler)).toEqual(['sedan']);
    // Çekiş ve yakıt da yalnızca sedan tiplerinden: 4x4 dizel hatchback düşer
    expect(kesinSecenekler(alan('cekis'), tipler, sedan)).toBeNull();
    expect(uygunSecenekler(alan('yakit'), tipler, yillar, sedan.govdeler).map((o) => o.value)).toEqual([
      'benzin',
      'lpg_benzin',
    ]);
    // Birden çok gövdeli kasa: yalnızca kasanın gövdeleri arasından sorulur
    expect(
      kesinSecenekler(alan('kasaTipi'), [...tipler, t('station_wagon', 'onden')], {
        yillar,
        govdeler: ['Hatchback 5 kapı', 'Sedan'],
      })?.map((o) => o.value),
    ).toEqual(['sedan', 'hatchback']);
    expect(kasadanKasaTipi(alan('kasaTipi'), ['Hatchback 5 kapı', 'Sedan'])).toBeUndefined();
    // Gövdesi bilinmeyen kasa: eski davranış (tahmin yok)
    expect(kasadanKasaTipi(alan('kasaTipi'), [null])).toBeUndefined();
    expect(kesinSecenekler(alan('kasaTipi'), tipler, { yillar, govdeler: [null] })?.length).toBe(2);
  });

  it('yardımcılar: kasa tipi adı, seçimden düşen, tek rakam bütçe', () => {
    expect(kasaTipiOf('Hatchback 5 kapı')).toBe('hatchback');
    expect(kasaTipiOf('Cabrio')).toBe('cabrio');
    expect(kasaTipiOf(null)).toBeNull();
    expect(secimiDaralt(['dizel', 'elektrik'], [{ value: 'dizel', label: 'Dizel' }])).toEqual(['dizel']);
    expect(secimiDaralt(['elektrik'], [{ value: 'dizel', label: 'Dizel' }])).toBeUndefined();
  });
});

describe('tipSecimeUyar', () => {
  const tip = (fuel: string | null, gearbox: string | null) => ({
    fuel,
    gearbox,
    body: 'Hatchback 5 kapı',
    drive: 'onden',
  });
  it('talepteki yakıt ve vitese uymayan tip elenir, bilinmeyen değer elenmez', () => {
    const secim = { yakit: ['benzin'], vites: ['otomatik'] };
    expect(tipSecimeUyar(tip('benzin', 'otomatik'), secim)).toBe(true);
    expect(tipSecimeUyar(tip('benzin', 'manuel'), secim)).toBe(false);
    expect(tipSecimeUyar(tip('dizel', 'otomatik'), secim)).toBe(false);
    expect(tipSecimeUyar(tip('benzin', null), secim)).toBe(true);
    expect(tipSecimeUyar(tip('lpg', 'otomatik'), { yakit: ['lpg_benzin'] })).toBe(true);
    expect(tipSecimeUyar(tip('benzin', 'manuel'), {})).toBe(true);
    expect(tipSecimeUyar(tip('benzin', 'manuel'), { kasaTipi: ['sedan'] })).toBe(false);
    expect(tipSecimeUyar(tip('benzin', 'manuel'), { cekis: ['dort'] })).toBe(false);
  });
});

describe('taslakta sihirbaz durumu (sahip bildirimi, 7 Aralık 2026)', () => {
  it('"Fark etmez" ve elle yıl alternatif başına yazılır; alternatif silinince kayar', () => {
    let d = gecilenEkle(undefined, 1, 'km');
    expect(d).toEqual({ gecilen: [[], ['km']] });
    d = gecilenEkle(d, 1, 'km');
    d = gecilenEkle(d, 0, 'renk');
    expect(d.gecilen).toEqual([['renk'], ['km']]);
    d = elleYaz(d, 1, true);
    expect(d.elle).toEqual([false, true]);
    expect(sihirbazAltSil(d, 0)).toEqual({ gecilen: [['km']], elle: [true] });
    expect(sihirbazAltSil(undefined, 0)).toBeUndefined();
  });
});

describe('kasa kuşakları (sihirbaz ve konsol aynı listeyi kullanır; 8 Aralık 2026)', () => {
  it('kodlu kuşaklar makyaja göre birleşir, kodsuz kuşak kasa tipiyle adlanır; motorun yıllarıyla örtüşenler gelir', () => {
    const k = kasaKusaklari(
      [
        { key: 'a', code: null, body: 'Sedan', facelift: null, startYear: 2016, endYear: 2020 },
        { key: 'b', code: null, body: 'Hatchback 5 kapı', facelift: null, startYear: 2008, endYear: 2014 },
        { key: 'c', code: 'G20', body: 'Sedan', facelift: 0, startYear: 2019, endYear: 2022 },
        { key: 'd', code: 'G20', body: 'Station wagon', facelift: 0, startYear: 2019, endYear: 2022 },
        { key: 'e', code: null, body: 'Sedan', facelift: null, startYear: 2020, endYear: null },
      ],
      [2019, 2020, 2021],
      2026,
    );
    expect(k.map((x) => [x.label, x.alt])).toEqual([
      ['Sedan', '2016–2020'],
      ['G20 · makyajsız', '2019–2022'],
      ['Sedan', '2020 ve sonrası'],
    ]);
    expect(kasaGovdesi(k[0]?.govdeler)).toBe('sedan');
    expect(kasaGovdesi(k[1]?.govdeler)).toBeNull();
  });
});
