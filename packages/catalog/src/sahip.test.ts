import { describe, expect, it } from 'vitest';
import { SahipDosyaHatasi, sahipDosyasiOku, uretimYillari } from './sahip.js';

const BASLIK =
  'Kategori;Yıl;Yakıt;Marka;Model;Kasa;Motor;Versiyon;Araç;Üretim Yılları;Vites;Kasa Tipi;Motor Gücü;Motor Hacmi;Detay';
const satir = (yil: number, yakit = 'Dizel', guc = '54hp') =>
  `Otomobil;${yil};${yakit};Opel;Kadett;Hatchback/3;1.6 D;Kadett 1.6 D;Kadett 1.6 D Manuel;1979 - 1985;Düz;Hatchback/3;${guc};1598cc;1979 - 1985 • Düz • Hatchback/3 • ${guc}, 1598cc`;

describe('sahibin katalog dosyası', () => {
  it('aynı aracın yıllarını tek tipte birleştirir, değerleri olduğu gibi alır', () => {
    const o = sahipDosyasiOku(`﻿${BASLIK}\n${satir(1982)}\n${satir(1981)}\n${satir(1982)}\n`);
    expect(o.kategori).toBe('otomobil');
    expect(o.ayniSatir).toBe(1);
    expect(o.tipler).toHaveLength(1);
    const t = o.tipler[0];
    expect(t?.yillar).toEqual([1981, 1982]);
    expect(t).toMatchObject({
      marka: 'Opel',
      model: 'Kadett',
      kasa: 'Hatchback/3',
      motor: '1.6 D',
      versiyon: 'Kadett 1.6 D',
      arac: 'Kadett 1.6 D Manuel',
      yakit: 'dizel',
      vites: 'manuel',
      kasaTipi: 'hatchback',
      gucHp: 54,
      hacimCc: 1598,
      uretimBas: 1979,
      uretimSon: 1985,
    });
  });

  it('yakıtı ya da gücü farklı olan satır ayrı tiptir', () => {
    const o = sahipDosyasiOku(
      `${BASLIK}\n${satir(1982)}\n${satir(1982, 'LPG ve Benzin')}\n${satir(1982, 'Dizel', '75hp')}`,
    );
    expect(o.tipler.map((t) => [t.yakit, t.gucHp])).toEqual([
      ['dizel', 54],
      ['lpg_benzin', 54],
      ['dizel', 75],
    ]);
  });

  it('yalnızca marka ve modeli olan satırı okur, eksik zorunlu alanı hatalarda gösterir', () => {
    const o = sahipDosyasiOku(
      `${BASLIK}\nOtomobil;1981;Benzin;DeLorean;DMC-12;;;;;;;;;;\nOtomobil;19x1;Benzin;A;B;;;;;;;;;;\nOtomobil;1981;Benzin;;B;;;;;;;;;;`,
    );
    expect(o.tipler).toHaveLength(1);
    expect(o.tipler[0]).toMatchObject({ motor: null, versiyon: null, arac: null, vites: null, gucHp: null });
    expect(o.hatalar.map((h) => h.satir)).toEqual([3, 4]);
  });

  it('eksik sütunda ve birden çok kategoride durur', () => {
    expect(() => sahipDosyasiOku('Kategori;Yıl\nOtomobil;2020')).toThrow(SahipDosyaHatasi);
    const o = sahipDosyasiOku(`${BASLIK}\n${satir(1982)}\n${satir(1982).replace('Otomobil', 'Motosiklet')}`);
    expect(o.hatalar).toEqual([{ satir: 3, neden: 'Dosyada birden çok kategori var' }]);
  });

  it('üretim yıllarını okur', () => {
    expect(uretimYillari('1979 - 1985')).toEqual({ bas: 1979, son: 1985 });
    expect(uretimYillari('2011 - ')).toEqual({ bas: 2011, son: null });
    expect(uretimYillari('2011')).toEqual({ bas: 2011, son: 2011 });
    expect(uretimYillari('')).toBeNull();
  });
});
