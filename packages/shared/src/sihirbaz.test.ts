import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from './category-defaults.js';
import { effectiveFields } from './category-schema.js';
import {
  acikSoruSayisi,
  elleYaz,
  gecilenEkle,
  kasaTipiOf,
  kriterSirasi,
  sihirbazAltSil,
} from './sihirbaz.js';

const otomobil = DEFAULT_CATEGORIES.find((c) => c.slug === 'otomobil')?.definition;
if (!otomobil) throw new Error('otomobil yok');
const kriterler = effectiveFields(otomobil).filter((f) => f.step === 'kriterler');

describe('sihirbaz 3. adım (sahip isteği, 17 Kasım 2026)', () => {
  it('sıra: kasa, paket, yıl, diğerleri; bütçe bu adımda değil (konum ve iletişimde); hasar kaydı, motor hacmi ve gücü sorulmaz', () => {
    const s = kriterSirasi(kriterler).map((f) => f.key);
    expect(s.slice(0, 3)).toEqual(['kasa', 'paket', 'yil']);
    expect(s).not.toContain('butce');
    expect(s).not.toContain('hasar');
    expect(s).not.toContain('motorHacmi');
    expect(s).not.toContain('motorGucu');
    // Çekiş seçilen araçtan gelir (sahip isteği, 14 Aralık 2026)
    expect(s).not.toContain('cekis');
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

  it('yardımcı: kasa tipi adı', () => {
    expect(kasaTipiOf('Hatchback 5 kapı')).toBe('hatchback');
    expect(kasaTipiOf('Cabrio')).toBe('cabrio');
    expect(kasaTipiOf(null)).toBeNull();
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
