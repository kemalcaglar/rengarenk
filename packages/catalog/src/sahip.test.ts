import { describe, expect, it } from 'vitest';
import { SahipDosyaHatasi, sahipDosyasiOku, uretimYillari } from './sahip.js';

const BASLIK =
  'Kategori;Yıl;Yakıt;Marka;Model;Kasa;Motor;Versiyon;Araç;Üretim Yılları;Vites;Kasa Tipi;Motor Gücü;Motor Hacmi;Detay';
const satir = (yil: number, yakit = 'Dizel', guc = '54hp') =>
  `Otomobil;${yil};${yakit};Opel;Kadett;Hatchback/3;1.6 D;Kadett 1.6 D;Kadett 1.6 D Manuel;1979 - 1985;Düz;Hatchback/3;${guc};1598cc;1979 - 1985 • Düz • Hatchback/3 • ${guc}, 1598cc`;

describe('sahibin katalog dosyası', () => {
  it('aynı aracın yıllarını tek tipte birleştirir, değerleri olduğu gibi alır', () => {
    const o = sahipDosyasiOku(`﻿${BASLIK}\n${satir(1982)}\n${satir(1981)}\n${satir(1982)}\n`);
    expect(o.kategoriler).toEqual(['otomobil']);
    expect(o.tipler[0]?.kategoriler).toEqual(['otomobil']);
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

  it('eksik sütunda durur; bilinmeyen kategoriyi hatalarda gösterir; dosyadaki adı adrese çevirir', () => {
    expect(() => sahipDosyasiOku('Kategori;Yıl\nOtomobil;2020')).toThrow(SahipDosyaHatasi);
    const o = sahipDosyasiOku(
      `${BASLIK}\n${satir(1982)}\n${satir(1982).replace('Otomobil', 'Arazi, SUV, Pick-up')}\n${satir(1982).replace('Otomobil', 'Deniz Araçları')}`,
    );
    expect(o.kategoriler).toEqual(['otomobil', 'arazi-suv-pickup']);
    expect(o.hatalar).toEqual([{ satir: 4, neden: 'Bilinmeyen kategori: Deniz Araçları' }]);
  });

  it('seviyeli dosya: alt kategori, marka, model, motor; yıl yok; Minivan düz sütunları seviyelerde taşır', () => {
    const SEVIYE =
      'Kategori;Seviye 2;Seviye 3;Seviye 4;Seviye 5;Seviye 6;Seviye 7;Seviye 8;Araç;Üretim Yılları;Vites;Kasa Tipi;Motor Gücü;Motor Hacmi;Detay';
    const o = sahipDosyasiOku(
      [
        SEVIYE,
        'Motosiklet;Honda;CBR 650R;;;;;;;;;;;;',
        'Ticari Araçlar;Kamyon & Kamyonet;Ford;Cargo;1838;;;;;;;;;;',
        'Elektrikli Araçlar;Elektrikli Kickscooter;TNE;;;;;;;;;;;;',
        'Ticari Araçlar;Uzay Gemisi;X;Y;;;;;;;;;;;',
        'Hasarlı Araçlar;Otomobil;Fiat;Egea;;;;;;;;;;;',
        'Karavan;Motokaravan;;;;;;;;;;;;;',
        'Minivan & Panelvan;2014;Dizel;Ford;Transit Connect;Minivan;1.8 TDCI;GLX;Transit Connect 1.8 TDCI GLX Manuel;2013 - 2014;Düz;Minivan;110hp;1753cc;2013 - 2014',
        'Tarım & İş Makineleri;İş Makineleri;Silindir;Çukurova Makina;;;;;;;;;;;',
      ].join('\n'),
    );
    expect(o.kategoriler).toEqual([
      'motosiklet',
      'kamyon-kamyonet',
      'elektrikli-kickscooter',
      'hasarli-otomobil',
      'minivan-panelvan',
      'is-makineleri',
    ]);
    expect(o.atlanan).toEqual({ karavan: 1 });
    expect(o.hatalar).toEqual([{ satir: 5, neden: 'Bilinmeyen alt kategori: Ticari Araçlar › Uzay Gemisi' }]);
    const t = (k: string) => o.tipler.find((x) => x.kategori === k);
    expect(t('motosiklet')).toMatchObject({ marka: 'Honda', model: 'CBR 650R', motor: null, yillar: [] });
    expect(t('kamyon-kamyonet')).toMatchObject({
      kategoriler: ['kamyon-kamyonet', 'ticari'],
      marka: 'Ford',
      model: 'Cargo',
      motor: '1838',
    });
    expect(t('elektrikli-kickscooter')).toMatchObject({ marka: 'TNE', model: null });
    expect(t('minivan-panelvan')).toMatchObject({
      marka: 'Ford',
      model: 'Transit Connect',
      kasa: 'Minivan',
      motor: '1.8 TDCI',
      versiyon: 'GLX',
      yakit: 'dizel',
      gucHp: 110,
      yillar: [2014],
    });
    expect(t('is-makineleri')).toMatchObject({ marka: 'Silindir', model: 'Çukurova Makina' });
    expect(t('hasarli-otomobil')).toMatchObject({
      kategoriler: ['hasarli-otomobil', 'hasarli'],
      marka: 'Fiat',
      model: 'Egea',
    });
  });

  it('üretim yıllarını okur', () => {
    expect(uretimYillari('1979 - 1985')).toEqual({ bas: 1979, son: 1985 });
    expect(uretimYillari('2011 - ')).toEqual({ bas: 2011, son: null });
    expect(uretimYillari('2011')).toEqual({ bas: 2011, son: 2011 });
    expect(uretimYillari('')).toBeNull();
  });
});
