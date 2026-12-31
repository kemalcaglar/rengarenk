import { describe, expect, it } from 'vitest';
import {
  type EidsAracSatiri,
  eidsAdAyni,
  eidsAdaylari,
  eidsArdisik,
  eidsDoldur,
  eidsIcinde,
  eidsParcalari,
  eidsSutunlari,
  tekEnIyi,
} from './eids-katalog.js';

const satir = (s: Partial<EidsAracSatiri>): EidsAracSatiri => ({
  yakit: 'benzin',
  kasa: 'Hatchback 5 kapı',
  motor: null,
  motorAd: null,
  versiyon: null,
  versiyonAd: null,
  ...s,
});

describe('EİDS ticari adı ve katalog', () => {
  it('parçalar ve ad karşılaştırması', () => {
    // Bakanlığın gerçek yanıtı (31 Aralık 2026): Türkçe büyük İ, motor nokta ile
    expect(eidsParcalari('Y SANDERO AMBİANCE 1.2 16V')).toEqual(['Y', 'SANDERO', 'AMBIANCE', '1.2', '16V']);
    expect(eidsParcalari('Şahin 1.6 i.e.')).toEqual(['SAHIN', '1.6', 'I.E']);
    expect(eidsAdAyni('MERCEDES-BENZ', 'Mercedes Benz')).toBe(true);
    expect(eidsAdAyni('DACIA', 'Dacia')).toBe(true);
    expect(eidsAdAyni('DACIA', 'Daewoo')).toBe(false);
    expect(eidsAdAyni('', '')).toBe(false);
  });

  it('seri art arda, motor ve paket sırası önemsiz; tek en iyi aday', () => {
    const m = eidsParcalari('Y SANDERO STEPWAY 0.9 TCE');
    expect(eidsArdisik('Sandero', m)).toBe(1);
    expect(eidsArdisik('Sandero Stepway', m)).toBe(2);
    expect(eidsArdisik('Logan', m)).toBe(0);
    // "3" BMW "320I" içinde aranmaz: parça bütün olarak geçmeli
    expect(eidsArdisik('3', eidsParcalari('320I'))).toBe(0);
    expect(eidsIcinde('0.9 TCe', m)).toBe(2);
    expect(eidsIcinde('1.0 TCe', m)).toBe(0);
    const seriler = ['Sandero', 'Sandero Stepway', 'Logan'];
    expect(tekEnIyi(seriler, (s) => eidsArdisik(s, m))).toBe('Sandero Stepway');
    // Eşit puanlı iki aday: seçilmez
    expect(tekEnIyi(['A B', 'B C'], (s) => eidsIcinde(s, ['A', 'B', 'C']))).toBeNull();
    expect(tekEnIyi(['X'], () => 0)).toBeNull();
  });

  it('sütunlar: motor ve paket adı daraltır, ilk belirsiz sütunda durulur', () => {
    const satirlar = [
      satir({ motor: 'm12', motorAd: '1.2 16V', versiyon: 't1', versiyonAd: 'Ambiance' }),
      satir({ motor: 'm12', motorAd: '1.2 16V', versiyon: 't2', versiyonAd: 'Laureate' }),
      satir({ yakit: 'dizel', motor: 'm15', motorAd: '1.5 dCi', versiyon: 't1', versiyonAd: 'Ambiance' }),
    ];
    expect(eidsSutunlari(satirlar, 'Y SANDERO AMBİANCE 1.2 16V')).toEqual({
      yakit: 'benzin',
      kasa: 'Hatchback 5 kapı',
      motor: 'm12',
      versiyon: 't1',
    });
    // Paket adı geçmiyor: motor seçilir, paket sorulur
    expect(eidsSutunlari(satirlar, 'SANDERO 1.2 16V')).toEqual({
      yakit: 'benzin',
      kasa: 'Hatchback 5 kapı',
      motor: 'm12',
    });
    // Motor adı geçmiyor: yakıt bile belirsiz, hiçbir şey seçilmez
    expect(eidsSutunlari(satirlar, 'SANDERO')).toEqual({});
    // Kasa belirsizse motor tek olsa da seçilmez (seçicinin sırası)
    expect(
      eidsSutunlari(
        [
          satir({ kasa: 'Sedan', motor: 'm1', motorAd: '1.6' }),
          satir({ kasa: 'Hatchback', motor: 'm1', motorAd: '1.6' }),
        ],
        'X 1.6',
      ),
    ).toEqual({ yakit: 'benzin' });
    expect(eidsSutunlari([], 'X')).toEqual({});
  });

  it('yakıt belirsizse (benzin ya da LPG) kişi yakıtı seçince sonrakiler dolar', () => {
    // Sahibin katalogundaki gibi: aynı araç benzin ve LPG'li benzin satırıyla (2013 Sandero)
    const satirlar = ['benzin', 'lpg_benzin'].flatMap((yakit) => [
      satir({
        yakit,
        kasa: 'Hatchback/5',
        motor: 'm12',
        motorAd: '1.2',
        versiyon: 'amb',
        versiyonAd: 'Ambiance',
      }),
      satir({
        yakit,
        kasa: 'Hatchback/5',
        motor: 'm12l',
        motorAd: '1.2 LPG',
        versiyon: 'amb',
        versiyonAd: 'Ambiance',
      }),
      satir({
        yakit,
        kasa: 'Hatchback/5',
        motor: 'm09',
        motorAd: '0.9 Tce',
        versiyon: 'stp',
        versiyonAd: 'Stepway',
      }),
    ]);
    const ticari = 'Y SANDERO AMBİANCE 1.2 16V';
    const adaylar = eidsAdaylari(satirlar, ticari);
    expect(adaylar).toEqual([
      { yakit: 'benzin', kasa: 'Hatchback/5', motor: 'm12', versiyon: 'amb' },
      { yakit: 'lpg_benzin', kasa: 'Hatchback/5', motor: 'm12', versiyon: 'amb' },
    ]);
    expect(eidsSutunlari(satirlar, ticari)).toEqual({});
    expect(eidsDoldur(adaylar, { yakit: 'lpg_benzin' })).toEqual({
      kasa: 'Hatchback/5',
      motor: 'm12',
      versiyon: 'amb',
    });
    // Kasa "Fark etmez" dendiyse durulur; adaylara uymayan seçimde hiçbir şey eklenmez
    expect(eidsDoldur(adaylar, { yakit: 'benzin', farketmez: ['kasa'] })).toEqual({});
    expect(eidsDoldur(adaylar, { yakit: 'dizel' })).toEqual({});
  });
});
