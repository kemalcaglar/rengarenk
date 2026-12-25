import { describe, expect, it } from 'vitest';
import {
  alternatiftenSecim,
  kalanlariGec,
  kasaDegerleri,
  katalogKesin,
  katalogSutunlari,
  paketDegerleri,
  secimiAlternatifeYaz,
} from './katalog.js';

describe('kasaDegerleri', () => {
  it('eski katalogun kasa anahtarlarını göstermez (sahip bildirimi, 14 Aralık 2026)', () => {
    expect(kasaDegerleri({ kasa: ['renault/megane/nesil/vmm/megane-sedan-2016-2016'] })).toEqual([]);
    expect(kasaDegerleri({ kasa: ['Megane 4 Sedan', 'x/kusak/y'] })).toEqual(['Megane 4 Sedan']);
    expect(kasaDegerleri(undefined)).toEqual([]);
    expect(kasaDegerleri({ kasa: 'Sedan' })).toEqual([]);
  });
});

describe('katalogKesin', () => {
  const s = { marka: 'audi', model: 'a5', yil: 2024 } as never;
  it('seçilen araç vitesi ve kasa tipini verir', () => {
    const araclar = [
      { deger: 'a', ad: 'A', vites: 'otomatik' },
      { deger: 'b', ad: 'B', vites: 'manuel' },
    ];
    const kasalar = [{ deger: 'Sedan', ad: 'Sedan', tip: 'sedan' }];
    expect(katalogKesin({ ...(s as object), arac: 'a' } as never, araclar, kasalar)).toEqual({
      vites: 'otomatik',
      tip: 'sedan',
    });
  });
  it('seçilmemişse yalnızca bütün seçeneklerde tek olan değeri verir', () => {
    const araclar = [
      { deger: 'a', ad: 'A', vites: 'otomatik' },
      { deger: 'b', ad: 'B', vites: 'otomatik' },
    ];
    const kasalar = [
      { deger: 'Sedan', ad: 'Sedan', tip: 'sedan' },
      { deger: 'HB', ad: 'HB', tip: 'hatchback' },
    ];
    expect(katalogKesin(s, araclar, kasalar)).toEqual({ vites: 'otomatik' });
  });
  it('vitesi bilinmeyen araç varsa vites kesin sayılmaz', () => {
    const araclar = [
      { deger: 'a', ad: 'A', vites: 'otomatik' },
      { deger: 'b', ad: 'B' },
    ];
    expect(katalogKesin(s, araclar, null)).toEqual({});
  });
});

describe('paketDegerleri', () => {
  it('eski katalogun paket anahtarlarını atar, yenisini tutar', () => {
    expect(paketDegerleri({ paket: ['renault/megane/paket/touch', 'renault/megane/1.3-tce/touch'] })).toEqual(
      ['renault/megane/1.3-tce/touch'],
    );
    expect(paketDegerleri({})).toEqual([]);
  });
});

describe('kalanlariGec', () => {
  it('seçilmemiş isteğe bağlı sütunlar "Fark etmez" olur, zorunlular ve seçilenler kalır', () => {
    const s = kalanlariGec(
      { marka: 'renault', model: 'renault/megane', yil: { min: 2021, max: 2021 }, kasa: 'Sedan' },
      ['marka', 'model', 'yil', 'yakit', 'kasa', 'motor'],
    );
    expect(s.farketmez).toEqual(['yakit', 'motor']);
    expect(s.kasa).toBe('Sedan');
  });
});

describe('kategoriye göre seçici sütunları (25 Aralık 2026)', () => {
  it('tam katalog bütün sütunları, seviyeli katalog yakıt ve kasasız, yedek parça yılsız sorar', () => {
    expect(katalogSutunlari('otomobil')).toEqual([
      'marka',
      'model',
      'yil',
      'yakit',
      'kasa',
      'motor',
      'versiyon',
      'arac',
    ]);
    expect(katalogSutunlari('motosiklet')).toEqual(['marka', 'model', 'yil', 'motor', 'versiyon', 'arac']);
    expect(katalogSutunlari('otomotiv-ekipmanlari')).toEqual(['marka', 'model', 'motor', 'versiyon', 'arac']);
  });
});

describe('modelsiz marka', () => {
  it('kendiliğinden geçilen model sütunu "Fark etmez" olarak kalır (seçici model sorusunda takılmaz)', () => {
    const { alternatif, gecilen } = secimiAlternatifeYaz(
      {},
      { marka: 'bmw', farketmez: ['model'], yil: { min: 2024, max: 2024 } },
    );
    expect(gecilen).toContain('seri');
    const s = alternatiftenSecim({ make: 'bmw' }, alternatif, gecilen);
    expect(s.farketmez).toContain('model');
    expect(s.yil).toEqual({ min: 2024, max: 2024 });
  });
});
