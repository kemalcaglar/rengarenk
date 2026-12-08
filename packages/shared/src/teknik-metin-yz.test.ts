import { describe, expect, it } from 'vitest';
import { donanimDuzenle } from './donanim.js';
import { teknikMetniOku } from './teknik-metin.js';
import { teknikMetinTaslagi, teknikYzBirlestir } from './teknik-metin-yz.js';

/** Sahibin örnek metni (8 Aralık 2026, Renault Megane Sedan 1.3 TCe EDC): bölüm başlıkları çizgisiz */
const MEGANE = `Genel Bakış
Model Üretim Yılı (İlk / Son)\t2016 / Devam ediyor
Segmenti\tC Segment
Kasa Tipi / Kapı Sayısı\tSedan / 4 Kapı
Yakıt / Motor Tipi\tBenzin / 4 silindir
Yakıt Tüketimi (Şehir içi / Şehir dışı)\t6.8 lt / 4.7 lt
Motor Gücü\t140 hp
Şanzıman / Çekiş\tEDC / 7 Vites / Önden Çekiş
Hızlanma 0-100 km/saat\t9.2 sn
Azami Sürat\t205 km/saat
Yakıt Depo Hacmi\t50 lt
Motor ve Performans
Motor Hacmi\t1333 cc
Maksimum Güç\t140 hp (103 kw) / 5.000 rpm
Maksimum Tork\t240 Nm / 1.600 rpm
Hızlanma 0-100 km/saat\t9.2 sn
Azami Sürat\t205 km/saat
Boyutlar
Koltuk Sayısı\t5 Koltuk
Uzunluk\t4632 mm
Genişlik\t1814 mm
Yükseklik\t1443 mm
Net Ağırlık\t1390 kg
Bagaj Kapasitesi\t503 lt
Lastik Ölçüleri\t205/55 R16 91V

Güvenlik
ABS\t
Fren Yardım Sistemi (Brake Assist System)\t
Isofix\t
Lastik Basınç Kontrolü\t
Merkezi Kilit\t
Yolcu Hava Yastığı\t
Sürücü Hava Yastığı\t
Yokuşta Kalkış Desteği\t
İç Donanım
Klima\t
Start/Stop\t
Dış Donanım
Yan Aynalar - Isıtmalı\t
Konfor
Hız Sabitleme Sistemi`;

describe('çizgisiz başlıklı metin (sahip isteği, 8 Aralık 2026)', () => {
  it('bölüm başlıkları ve donanım grupları tanınır, vites sayısı ayrı yazılmışsa okunur', () => {
    const r = teknikMetniOku(MEGANE);
    expect(r.okunamayan).toEqual([]);
    expect(r.yillar).toEqual([2016, null]);
    expect(r.degerler.vitesler).toEqual(['otomatik:7']);
    expect(r.degerler.sanzimanlar).toEqual(['EDC / 7 Vites']);
    expect(r.degerler.govdeler).toEqual(['sedan']);
    expect(r.degerler.motorTipleri).toEqual(['Benzin']);
    expect(r.degerler.silindirler).toEqual(['4']);
    expect(r.degerler.hp).toEqual([140, 140]);
    expect(r.degerler.tork).toEqual([240, 240]);
    expect(r.donanim.map((g) => g.ad)).toEqual(['Güvenlik', 'İç Donanım', 'Dış Donanım', 'Konfor']);
    const d = donanimDuzenle(r.donanim);
    expect(d.liste.flatMap((g) => g.ogeler)).toContain('BAS (Acil Fren Desteği)');
    expect(d.liste.flatMap((g) => g.ogeler)).toContain('Hız Sabitleyici');
    // "Klima" (elle ayarlanan) donanım listesinde yok
    expect(d.disarida).toEqual(['Klima']);
  });

  it('donanımdan sonra gelen teknik başlık teknik bölüme döner', () => {
    const r = teknikMetniOku('Güvenlik\nABS\nBoyutlar\nUzunluk\t4632 mm');
    expect(r.donanim).toEqual([{ ad: 'Güvenlik', ogeler: ['ABS'] }]);
    expect(r.degerler.uzunluk).toEqual([4632, 4632]);
  });
});

describe('yapay zekâ okuması doğrulanır (Karar 41, 57)', () => {
  const kural = teknikMetniOku(MEGANE);

  it('metinde yazan değerler ve listedeki donanım alınır', () => {
    const yanit = JSON.stringify({
      yillar: [2016, null],
      degerler: {
        hp: 140,
        tork: [240, 240],
        motorTipleri: ['Benzin'],
        silindirler: ['4'],
        cekisler: ['onden'],
        vitesler: ['otomatik:7'],
      },
      donanim: [
        { metin: 'Fren Yardım Sistemi (Brake Assist System)', oge: 'BAS (Acil Fren Desteği)' },
        { metin: 'Merkezi Kilit', oge: 'Uzaktan Kumandalı Merkezi Kilit' },
        { metin: 'Klima', oge: null },
      ],
      ekSatirlar: [],
      okunamayan: [],
    });
    const r = teknikYzBirlestir(`Elbette:\n${yanit}`, MEGANE, kural);
    expect(r.kaynak).toBe('yz');
    expect(r.reddedilen).toEqual([]);
    expect(r.degerler.motorTipleri).toEqual(['Benzin']);
    expect(r.degerler.hp).toEqual([140, 140]);
    // Yapay zekânın yazmadığı alan kuraldan kalır
    expect(r.degerler.uzunluk).toEqual([4632, 4632]);
    const d = donanimDuzenle(r.donanim);
    expect(d.liste.find((g) => g.ad === 'Güvenlik')?.ogeler).toContain('BAS (Acil Fren Desteği)');
    expect(d.disarida).toEqual(['Klima']);
  });

  it('metinde olmayan sayı, listede olmayan seçenek, uydurma donanım ve metin alınmaz', () => {
    const yanit = JSON.stringify({
      yillar: [2015, null],
      degerler: {
        hp: 150,
        govdeler: ['coupe_sedan'],
        motorTipleri: ['Turbo benzinli'],
        vitesler: ['otomatik:8'],
        bilinmeyen: 3,
      },
      donanim: [
        { metin: 'Panoramik cam tavan', oge: 'Panoramik Cam Tavan' },
        { metin: 'ABS', oge: 'Uydurma Öğe' },
      ],
      ekSatirlar: [{ bolum: 'Boyutlar', etiket: 'Dingil', deger: '2700 mm' }],
      okunamayan: ['Bu satır metinde yok'],
    });
    const r = teknikYzBirlestir(yanit, MEGANE, kural);
    expect(r.degerler.hp).toEqual([140, 140]);
    expect(r.degerler.govdeler).toEqual(['sedan']);
    // "Turbo benzinli" metinde yok: kuralın okuduğu kalır
    expect(r.degerler.motorTipleri).toEqual(['Benzin']);
    expect(r.degerler.vitesler).toEqual(['otomatik:7']);
    expect(r.yillar).toEqual([2016, null]);
    expect(r.ekAdaylari).toEqual([]);
    expect(r.okunamayan).toEqual([]);
    expect(r.reddedilen).toHaveLength(7);
    // Listede olmayan öğe adı verilse de satır kuralla eşlenir
    const ogeler = donanimDuzenle(r.donanim).liste.flatMap((g) => g.ogeler);
    expect(ogeler).toContain('ABS');
    expect(ogeler).not.toContain('Panoramik Cam Tavan');
  });

  it('JSON olmayan yanıtta kural sonucu döner; taslak aynı biçimdedir', () => {
    expect(teknikYzBirlestir('anlamadım', MEGANE, kural)).toEqual({
      ...kural,
      kaynak: 'kural',
      reddedilen: [],
    });
    const t = JSON.parse(teknikMetinTaslagi(kural));
    expect(t.degerler.hp).toBe(140);
    expect(t.donanim).toContainEqual({ metin: 'ABS', oge: 'ABS' });
  });

  it("motor hacmi litreden cc'ye çevrilebilir, başka dönüşüm olmaz", () => {
    const metin = 'Motor Hacmi\t1.3 L\nAzami Sürat\t205 km/saat';
    const r = teknikYzBirlestir(
      JSON.stringify({ degerler: { hacimCc: 1300, azamiHiz: 2050 } }),
      metin,
      teknikMetniOku(metin),
    );
    expect(r.degerler.hacimCc).toEqual([1300, 1300]);
    expect(r.degerler.azamiHiz).toEqual([205, 205]);
    expect(r.reddedilen).toHaveLength(1);
  });

  it('gerçek model yanıtı (Nova 2 Lite, 8 Aralık 2026): bütün değerler alınır, "Klima" otomatik klima sayılmaz', () => {
    const yanit = ['```json', JSON.stringify(NOVA), '```'].join('\n');
    const r = teknikYzBirlestir(yanit, MEGANE, kural);
    expect(r.kaynak).toBe('yz');
    expect(r.reddedilen).toEqual(['Donanım: Klima → Otomatik Klima']);
    expect(r.degerler).toMatchObject({
      hp: [140, 140],
      tork: [240, 240],
      hacimCc: [1333, 1333],
      vitesler: ['otomatik:7'],
      sanzimanlar: ['EDC'],
      cekisler: ['onden'],
      motorTipleri: ['Benzin'],
      tuketimSehir: [6.8, 6.8],
      kapilar: [4, 4],
    });
    const d = donanimDuzenle(r.donanim);
    expect(d.liste.flatMap((g) => g.ogeler)).not.toContain('Otomatik Klima');
    expect(d.liste.flatMap((g) => g.ogeler)).toContain('BAS (Acil Fren Desteği)');
    expect(d.disarida).toEqual(['Klima']);
  });

  it('gerçek model yanıtı, manuel Megane (8 Aralık 2026): "benzinlik", uydurma vites sayısı ve "manuel" şanzıman alınmaz', () => {
    const metin = [
      'Yakıt / Motor Tipi\tBenzin / 4 silindir',
      'Şanzıman / Çekiş\tManuel / Önden Çekiş',
      'Motor Hacmi\t1332 cc',
      'Lastik Ölçüleri\t205/55 R16 91V',
    ].join('\n');
    const k = teknikMetniOku(metin);
    expect(k.degerler.vitesler).toEqual(['manuel:']);
    expect(k.degerler.sanzimanlar).toBeUndefined();
    const yanit = JSON.stringify({
      degerler: {
        motorTipleri: ['benzinlik'],
        hacimCc: 1332,
        sanzimanlar: ['manuel'],
        vitesler: ['manuel:5'],
        cekisler: ['onden'],
      },
    });
    const r = teknikYzBirlestir(yanit, metin, k);
    expect(r.degerler.motorTipleri).toEqual(['Benzin']);
    expect(r.degerler.vitesler).toEqual(['manuel:']);
    expect(r.degerler.sanzimanlar).toBeUndefined();
    expect(r.degerler.hacimCc).toEqual([1332, 1332]);
    expect(r.reddedilen).toEqual(['Motor tipi: ["benzinlik"]', 'Vites (tür ve sayı): ["manuel:5"]']);
  });
});

/** Bedrock'taki modelin sahibin örneğine verdiği yanıt (8 Aralık 2026, istem teknik-metin-v1) */
const NOVA = {
  yillar: [2016, null],
  degerler: {
    govdeler: ['sedan'],
    segmentler: ['C'],
    motorTipleri: ['Benzin'],
    hacimCc: 1333,
    silindirler: ['4'],
    hp: 140,
    tork: 240,
    yakitSistemleri: [],
    sanzimanlar: ['EDC'],
    vitesler: ['otomatik:7'],
    cekisler: ['onden'],
    hizlanma: 9.2,
    azamiHiz: 205,
    tuketimSehir: 6.8,
    tuketimSehirDisi: 4.7,
    tuketim: null,
    depo: 50,
    menzil: null,
    batarya: null,
    uzunluk: 4632,
    genislik: 1814,
    yukseklik: 1443,
    dingil: null,
    bagaj: 503,
    agirlik: 1390,
    azamiAgirlik: null,
    koltuklar: 5,
    kapilar: 4,
    frenOn: [],
    frenArka: [],
    onSuspansiyon: [],
    arkaSuspansiyon: [],
    co2: null,
    euro: [],
  },
  donanim: [
    { metin: 'ABS', oge: 'ABS' },
    { metin: 'Fren Yardım Sistemi (Brake Assist System)', oge: 'BAS (Acil Fren Desteği)' },
    { metin: 'Isofix', oge: 'ISOFIX' },
    { metin: 'Lastik Basınç Kontrolü', oge: 'Lastik Basınç Sensörü' },
    { metin: 'Merkezi Kilit', oge: 'Uzaktan Kumandalı Merkezi Kilit' },
    { metin: 'Yolcu Hava Yastığı', oge: 'Yolcu Hava Yastığı' },
    { metin: 'Sürücü Hava Yastığı', oge: 'Sürücü Hava Yastığı' },
    { metin: 'Yokuşta Kalkış Desteği', oge: 'Yokuş Kalkış Desteği' },
    { metin: 'Klima', oge: 'Otomatik Klima' },
    { metin: 'Start/Stop', oge: 'Start / Stop' },
    { metin: 'Yan Aynalar - Isıtmalı', oge: 'Isıtmalı Aynalar' },
    { metin: 'Hız Sabitleme Sistemi', oge: 'Hız Sabitleyici' },
  ],
  ekSatirlar: [],
  okunamayan: [],
};
