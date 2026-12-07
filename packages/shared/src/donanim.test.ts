import { describe, expect, it } from 'vitest';
import { DONANIM_LISTESI, donanimDuzenle, donanimEsle } from './donanim.js';

const ogeler = (metin: string) => donanimEsle(metin).map((x) => x.oge);

describe('donanım listesi (sahip isteği, 7 Aralık 2026)', () => {
  it('gruplar sahibin sırasıyla; tek araca bağlı seçenekler ve tekrarlar listede yok', () => {
    expect(DONANIM_LISTESI.map((g) => g.ad)).toEqual([
      'Güvenlik',
      'İç Donanım',
      'Konfor',
      'Multimedya ve Teknoloji',
      'Dış Donanım',
    ]);
    const hepsi = DONANIM_LISTESI.flatMap((g) => g.ogeler.map((o) => o.ad));
    for (const yok of ['Metalik Boya', 'Spor Jant', 'Spor Egzoz', 'Arka Spoiler', 'Arka Eğlence Ekranı'])
      expect(hepsi).not.toContain(yok);
    expect(new Set(hepsi).size).toBe(hepsi.length);
    // Her öğe kendi adıyla eşleşir ve yalnızca kendisiyle
    for (const ad of hepsi) expect(ogeler(ad)).toEqual([ad]);
  });

  it('eski serbest yazımlar listedeki öğeye eşlenir; benzer öğeler karışmaz', () => {
    expect(ogeler('Fren Yardım Sistemi (Brake Assist System)')).toEqual(['BAS (Acil Fren Desteği)']);
    expect(ogeler('Mobil Entegrasyon - Android Auto')).toEqual(['Android Auto']);
    expect(ogeler('Acil Fren Desteği')).toEqual(['BAS (Acil Fren Desteği)']);
    expect(ogeler('Otonom acil fren sistemi')).toEqual(['Çarpışma Önleme Sistemi']);
    expect(ogeler('Adaptif hız sabitleyici')).toEqual(['Adaptif Hız Sabitleyici']);
    expect(ogeler('Hız sabitleme sistemi')).toEqual(['Hız Sabitleyici']);
    expect(ogeler('Kablosuz Apple CarPlay')).toEqual(['Kablosuz Apple CarPlay']);
    expect(ogeler('Apple CarPlay')).toEqual(['Apple CarPlay']);
    expect(ogeler('Çift bölgeli otomatik klima')).toEqual(['Otomatik Klima', 'Çift Bölgeli Klima']);
    expect(ogeler('Dijital klima')).toEqual(['Otomatik Klima']);
    expect(ogeler('Ön ve arka park sensörü')).toEqual(['Ön Park Sensörü', 'Arka Park Sensörü']);
    expect(ogeler('Arka park sensörü')).toEqual(['Arka Park Sensörü']);
    expect(ogeler('Arka kol dayama')).toEqual(['Arka Kol Dayama']);
    expect(ogeler('Yarı deri koltuk')).toEqual(['Yarı Deri Koltuk']);
    expect(ogeler('Elektrikli sunroof')).toEqual(['Sunroof']);
    expect(ogeler('Panoramik cam tavan')).toEqual(['Panoramik Cam Tavan']);
    expect(ogeler('Full LED farlar')).toEqual(['LED Farlar']);
    expect(ogeler("Gündüz LED'leri")).toEqual(["Gündüz LED'leri"]);
    expect(ogeler('Geri görüş kamerası')).toEqual(['Geri Görüş Kamerası']);
    expect(ogeler('Metalik boya')).toEqual([]);
    expect(ogeler('17" spor jant')).toEqual([]);
  });

  it('kayıt listeye göre düzenlenir: sıra ve adlar listeden, karşılığı olmayan dışarıda', () => {
    const r = donanimDuzenle([
      { ad: 'Multimedya', ogeler: ['Bluetooth', 'Mobil Entegrasyon - Android Auto'] },
      { ad: 'Güvenlik', ogeler: ['Isofix', 'ABS', 'Uçan halı'] },
      { ad: 'Dış', ogeler: ['Metalik boya'] },
    ]);
    expect(r.liste).toEqual([
      { ad: 'Güvenlik', ogeler: ['ABS', 'ISOFIX'] },
      { ad: 'Multimedya ve Teknoloji', ogeler: ['Android Auto', 'Bluetooth'] },
    ]);
    expect(r.disarida).toEqual(['Uçan halı', 'Metalik boya']);
  });
});
