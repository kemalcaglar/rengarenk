import { describe, expect, it } from 'vitest';
import { eksikAracKararSchema, eksikAracSchema } from './eksik-arac.js';

describe('eksikAracSchema', () => {
  it('marka ve modeli kırpar, yıl ve not isteğe bağlı', () => {
    expect(eksikAracSchema.parse({ kategori: 'otomobil', marka: ' Togg ', model: 'T10F' })).toEqual({
      kategori: 'otomobil',
      marka: 'Togg',
      model: 'T10F',
    });
    expect(
      eksikAracSchema.parse({ kategori: 'otomobil', marka: 'Togg', model: 'T10X', yil: 2025, not: 'V2 RWD' }),
    ).toMatchObject({ yil: 2025, not: 'V2 RWD' });
  });

  it('boş marka ya da model, aralık dışı yıl, uzun not ve bilinmeyen alan reddedilir', () => {
    const ok = { kategori: 'otomobil', marka: 'Togg', model: 'T10X' };
    expect(eksikAracSchema.safeParse({ ...ok, marka: '   ' }).success).toBe(false);
    expect(eksikAracSchema.safeParse({ ...ok, model: '' }).success).toBe(false);
    expect(eksikAracSchema.safeParse({ ...ok, marka: 'x'.repeat(81) }).success).toBe(false);
    expect(eksikAracSchema.safeParse({ ...ok, yil: 1899 }).success).toBe(false);
    expect(eksikAracSchema.safeParse({ ...ok, yil: 2020.5 }).success).toBe(false);
    expect(eksikAracSchema.safeParse({ ...ok, not: 'x'.repeat(501) }).success).toBe(false);
    expect(eksikAracSchema.safeParse({ ...ok, kategori: 'Otomobil!' }).success).toBe(false);
    expect(eksikAracSchema.safeParse({ ...ok, telefon: '0555' }).success).toBe(false);
  });
});

describe('eksikAracKararSchema', () => {
  it('yalnızca eklendi ya da reddedildi', () => {
    expect(eksikAracKararSchema.safeParse({ durum: 'eklendi' }).success).toBe(true);
    expect(eksikAracKararSchema.safeParse({ durum: 'reddedildi', not: 'Katalogda var' }).success).toBe(true);
    expect(eksikAracKararSchema.safeParse({ durum: 'yeni' }).success).toBe(false);
  });
});
