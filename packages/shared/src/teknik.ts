/**
 * Bir motor sürümünün teknik özeti (talep sayfası `teknik`). Taban, katalog dosyasındaki değerlerdir (vites, güç, motor
 * hacmi, kasa tipi, üretim yılları; `dosyaOzeti`); geri kalanını sahip konsoldan elle girer (`duzeltmeUygula`).
 * Değerler tipler arasında farklıysa aralık ya da seçenek olarak gelir; bilinmeyen alan tahmin edilmez.
 */
export type Aralik = [number, number] | null;

export interface TeknikOzet {
  /** "manuel:6", "otomatik:7", "otomatik:" (vites sayısı bilinmiyor) */
  vitesler: string[];
  kw: Aralik;
  hp: Aralik;
  /** Karma tüketim, l/100 km */
  tuketim: Aralik;
  co2: Aralik;
  /** Boş ağırlık, kg */
  agirlik: Aralik;
  euro: string[];
  /** Eşleşen kayıt sayısı */
  surum: number;

  tuketimSehir?: Aralik;
  tuketimSehirDisi?: Aralik;
  /** Çekiş: "onden", "arkadan", "4x4"; tip başına kesinse tek değer */
  cekisler?: string[];
  /** Kasa tipi (talep şemasındaki değerler: sedan, hatchback, station_wagon …); tip başına kesinse tek değer */
  govdeler?: string[];
  /** "L4", "V8", "H4" */
  silindirler?: string[];
  /** Motor hacmi, cm³ */
  hacimCc?: Aralik;
  /** Tork, Nm */
  tork?: Aralik;
  /** 0-100 km/s, saniye */
  hizlanma?: Aralik;
  /** Azami hız, km/s */
  azamiHiz?: Aralik;
  yakitSistemleri?: string[];
  /** Yakıt deposu, litre */
  depo?: Aralik;
  uzunluk?: Aralik;
  genislik?: Aralik;
  yukseklik?: Aralik;
  dingil?: Aralik;
  /** Yerden yükseklik, mm */
  yerden?: Aralik;
  /** Bagaj hacmi, litre */
  bagaj?: Aralik;
  /** Azami yüklü ağırlık, kg */
  azamiAgirlik?: Aralik;
  /** Dönüş çapı, metre */
  donme?: Aralik;
  /** Sürtünme katsayısı (Cd) */
  cd?: Aralik;
  lastikler?: string[];
  frenOn?: string[];
  frenArka?: string[];
  /** Elektrikli: menzil (km) ve batarya (kWh) */
  menzil?: Aralik;
  batarya?: Aralik;
  /** Konsoldan elle girilen (sahip isteği, 18 Kasım 2026): segment ("B", "C-SUV"), kapı ve koltuk sayısı, azami gücün ve
   * torkun devri (d/d), şanzımanın adı ("X-Tronic", "EDC") */
  segmentler?: string[];
  kapilar?: Aralik;
  koltuklar?: Aralik;
  gucDevir?: Aralik;
  torkDevir?: Aralik;
  sanzimanlar?: string[];
  /** Sahip isteği (7 Aralık 2026): motor tipi ("Turbo benzinli", "Dizel", "Tam hibrit") ve süspansiyonlar */
  motorTipleri?: string[];
  onSuspansiyon?: string[];
  arkaSuspansiyon?: string[];
  /** Üretim yılları, katalog dosyasındaki yazımla ("1979 - 1985") */
  uretimler?: string[];
  /** Kaynaklar: "dosya" (katalog dosyası), "manuel" (konsoldan elle) */
  kaynaklar?: string[];
  /** Konsolda bu araç için gizlenen satırlar (satır anahtarı: `TEKNIK_SATIRLAR`; sahip isteği, 18 Kasım 2026) */
  gizli?: string[];
  /** Konsolda bu araca eklenen serbest satırlar (bölümün sonuna ya da yeni bölüme) */
  ekSatirlar?: EkSatir[];
}

/** Konsoldan eklenen serbest teknik satır: "Boyutlar" › "Bagaj (koltuklar yatık)" = "1.146 l" */
export interface EkSatir {
  bolum: string;
  etiket: string;
  deger: string;
}

/** Donanım grubu (sahip isteği, 18 Kasım 2026): "Güvenlik" → ["ABS", "Isofix"]; konsoldan elle girilir */
export interface DonanimGrubu {
  ad: string;
  ogeler: string[];
}

const VITES: Record<string, string> = {
  manuel: 'manuel',
  otomatik: 'otomatik',
  yari_otomatik: 'yarı otomatik',
};
const CEKIS: Record<string, string> = { onden: 'Önden çekiş', arkadan: 'Arkadan itiş', '4x4': '4x4 / AWD' };
const GOVDE: Record<string, string> = {
  sedan: 'Sedan',
  hatchback: 'Hatchback',
  station_wagon: 'Station wagon',
  coupe: 'Coupe',
  cabrio: 'Cabrio',
  mpv: 'MPV',
  suv: 'SUV',
  crossover: 'Crossover',
  pickup: 'Pickup',
  arazi: 'Arazi',
};

const sayi = (n: number, basamak = 0) =>
  n.toLocaleString('tr-TR', { minimumFractionDigits: basamak, maximumFractionDigits: basamak });

const aralik = (a: [number, number], basamak = 0) =>
  a[0] === a[1] ? sayi(a[0], basamak) : `${sayi(a[0], basamak)}–${sayi(a[1], basamak)}`;

/**
 * "7 ileri otomatik", "Otomatik", "Manuel". Manuelde ileri sayısı yazılmaz (sahip isteği, 8 Aralık 2026: "manuelse
 * manuel bu kadarı yeter"); kaynaktaki sayı veride durur.
 */
export function vitesYaz(v: string): string {
  const [tur = '', adet = ''] = v.split(':');
  const ad = VITES[tur] ?? tur;
  return adet && tur !== 'manuel'
    ? `${adet} ileri ${ad}`
    : ad.charAt(0).toLocaleUpperCase('tr-TR') + ad.slice(1);
}

/** Konsoldaki vites kutusunun metni: "manuel", "otomatik", "otomatik:7" (manuelde sayı yok, boş sayıda ":" yok) */
export function vitesKutuMetni(v: string): string {
  const [tur = '', adet = ''] = v.split(':');
  return tur === 'manuel' || !adet ? tur : `${tur}:${adet}`;
}

/** Konsoldaki kutuya yazılan vites → saklanan biçim ("manuel" ve "manuel:6" → "manuel:", "otomatik" → "otomatik:") */
export function vitesKutuOku(x: string): string {
  const [tur = '', adet = ''] = x
    .trim()
    .toLocaleLowerCase('tr-TR')
    .split(/\s*:\s*/);
  return tur === 'manuel' ? 'manuel:' : `${tur}:${adet}`;
}

/** "L4" → "4 silindir, sıralı" */
export function silindirYaz(s: string): string {
  const m = /^([LVHW])?(\d{1,2})$/i.exec(s.trim());
  if (!m) return s;
  const duzen: Record<string, string> = { L: 'sıralı', V: 'V', H: 'boxer', W: 'W' };
  const d = m[1] ? duzen[m[1].toUpperCase()] : undefined;
  return `${m[2]} silindir${d ? `, ${d}` : ''}`;
}

const CEVIRI: [RegExp, string][] = [
  [/turbocharged/gi, 'Turbo'],
  [/supercharged/gi, 'Kompresör'],
  [/naturally aspirated/gi, 'Atmosferik'],
  [/(indirect|port) (fuel )?injection/gi, 'Dolaylı enjeksiyon'],
  [/\bdirect (fuel )?injection/gi, 'Direkt enjeksiyon'],
  [/multi-?point (fuel )?injection/gi, 'Çok noktalı enjeksiyon'],
  [/fuel injection/gi, 'Enjeksiyon'],
  [/single-?point injection/gi, 'Tek noktalı enjeksiyon'],
  [/common rail/gi, 'Common rail'],
  [/carburetor|carburettor/gi, 'Karbüratör'],
  [/ventilated discs?/gi, 'Havalandırmalı disk'],
  [/\bdiscs?\b/gi, 'Disk'],
  [/\bdrums?\b/gi, 'Kampana'],
  [/ceramic/gi, 'Seramik'],
];
/** Kaynağın İngilizce kısa terimleri Türkçeye ("Turbocharged Direct Injection" → "Turbo Direkt enjeksiyon") */
export function teknikCevir(s: string): string {
  let t = s.replace(/\s+/g, ' ').trim();
  for (const [re, tr] of CEVIRI) t = t.replace(re, tr);
  return t;
}

type Satir = [string, string];

/** Kısa özet satırları (sihirbazda model seçilince): [etiket, değer] */
export function teknikSatirlari(o: TeknikOzet): Satir[] {
  const g = new Set(o.gizli ?? []);
  const out: Satir[] = [];
  if (o.vitesler.length && !g.has('vitesler')) out.push(['Vites', o.vitesler.map(vitesYaz).join(' ya da ')]);
  if (o.hp && !g.has('hp')) out.push(['Güç', `${aralik(o.hp)} hp${o.kw ? ` (${aralik(o.kw)} kW)` : ''}`]);
  if (o.hizlanma && !g.has('hizlanma')) out.push(['0-100 km/s', `${aralik(o.hizlanma, 1)} sn`]);
  if (o.tuketim && !g.has('tuketim')) out.push(['Karma tüketim', `${aralik(o.tuketim, 1)} l/100 km`]);
  if (o.co2 && !g.has('co2')) out.push(['CO₂', `${aralik(o.co2)} g/km`]);
  if (o.agirlik && !g.has('agirlik')) out.push(['Boş ağırlık', `${aralik(o.agirlik)} kg`]);
  if (o.euro.length && !g.has('euro')) out.push(['Emisyon', o.euro.map((e) => `Euro ${e}`).join(', ')]);
  return out;
}

export interface TeknikBolum {
  baslik: string;
  satirlar: Satir[];
}

/**
 * Bölümlerin sırası (sahip isteği, 7 Aralık 2026; ek satırda yeni bölüm adı da yazılabilir, yeni bölümler sona eklenir).
 * Marka, model, paket ve model yılı talebin kendisinde yazdığı için tabloda tekrar edilmez.
 */
export const TEKNIK_BOLUMLER = [
  'Genel Bilgiler',
  'Motor',
  'Şanzıman ve Çekiş',
  'Performans',
  'Yakıt Tüketimi',
  'Boyutlar',
  'Ağırlık ve Kapasite',
  'Fren ve Süspansiyon',
  'Emisyon',
] as const;

/** Eski bölüm adları (önceki ek satırlar) → bugünkü bölüm */
const ESKI_BOLUM: Record<string, (typeof TEKNIK_BOLUMLER)[number]> = {
  genel: 'Genel Bilgiler',
  'şanzıman ve çekiş': 'Şanzıman ve Çekiş',
  'yakıt tüketimi ve emisyon': 'Yakıt Tüketimi',
  'ölçüler ve ağırlık': 'Boyutlar',
  'lastik ve fren': 'Fren ve Süspansiyon',
};
/** Ek satırın bölümü: eski adlar bugünkü bölüme, bilinen bölüm adları büyük/küçük harf farkı olmadan eşleşir */
export function teknikBolumu(ad: string): string {
  const k = ad.trim().toLocaleLowerCase('tr-TR');
  return (
    ESKI_BOLUM[k] ?? TEKNIK_BOLUMLER.find((b) => b.toLocaleLowerCase('tr-TR') === k) ?? (ad.trim() || 'Diğer')
  );
}

type SatirTanimi = {
  /** Satırın anahtarı (gizlemede kullanılır): değerin ana alanı */
  key: string;
  bolum: (typeof TEKNIK_BOLUMLER)[number];
  etiket: string;
  deger: (o: TeknikOzet) => string | null;
};

const ar = (a: Aralik | undefined, birim: string, basamak = 0): string | null =>
  a ? `${aralik(a, basamak)} ${birim}` : null;
const liste = (xs: string[] | undefined, f: (x: string) => string = (x) => x) =>
  xs?.length ? [...new Set(xs.map(f))].join(' ya da ') : null;

/** Vites türleri ("Otomatik"), şanzıman adı biliniyorsa yanında ("Otomatik (EDC)") */
function sanzimanTipi(o: TeknikOzet): string | null {
  const turler = [...new Set(o.vitesler.map((v) => vitesYaz(v.split(':')[0] ?? '')))];
  // Yalnızca vites türünü söyleyen ad ("manuel") tekrar yazılmaz: "Manuel (manuel)" olmasın
  const adlar = [...new Set(o.sanzimanlar ?? [])].filter(
    (a) =>
      !/^(manuel|otomatik|düz|yarı otomatik)( vites| şanzıman)?$/.test(a.trim().toLocaleLowerCase('tr-TR')),
  );
  if (!turler.length) return adlar.length ? adlar.join(' ya da ') : null;
  return `${turler.join(' ya da ')}${adlar.length ? ` (${adlar.join(', ')})` : ''}`;
}
/** Vites sayıları ("6 ya da 7"); bilinmiyorsa null. Manuelin sayısı yazılmaz (sahip isteği, 8 Aralık 2026) */
function vitesSayisi(o: TeknikOzet): string | null {
  const s = [
    ...new Set(
      o.vitesler
        .filter((v) => !v.startsWith('manuel:'))
        .map((v) => v.split(':')[1])
        .filter((x): x is string => !!x),
    ),
  ];
  return s.length ? s.join(' ya da ') : null;
}

/**
 * Talep sayfasındaki ayrıntılı tablonun satırları, bölüm sırasıyla (sahip isteği, 7 Aralık 2026: yalnızca bu alanlar;
 * konsolda gizlenebilir). Yerden yükseklik, dönüş çapı, Cd, lastik ölçüsü, kW ve devirler veride durur, gösterilmez.
 */
export const TEKNIK_SATIRLAR: readonly SatirTanimi[] = [
  {
    key: 'uretimler',
    bolum: 'Genel Bilgiler',
    etiket: 'Üretim yılları',
    deger: (o) => liste(o.uretimler, (u) => u.replace(/\s*-\s*/, '–')),
  },
  {
    key: 'govdeler',
    bolum: 'Genel Bilgiler',
    etiket: 'Kasa tipi',
    deger: (o) => liste(o.govdeler, (g) => GOVDE[g] ?? g),
  },
  { key: 'segmentler', bolum: 'Genel Bilgiler', etiket: 'Araç sınıfı', deger: (o) => liste(o.segmentler) },
  { key: 'motorTipleri', bolum: 'Motor', etiket: 'Motor tipi', deger: (o) => liste(o.motorTipleri) },
  { key: 'hacimCc', bolum: 'Motor', etiket: 'Motor hacmi', deger: (o) => ar(o.hacimCc, 'cc') },
  {
    key: 'silindirler',
    bolum: 'Motor',
    etiket: 'Silindir sayısı',
    deger: (o) => liste(o.silindirler, silindirYaz),
  },
  { key: 'hp', bolum: 'Motor', etiket: 'Motor gücü', deger: (o) => ar(o.hp, 'hp') },
  { key: 'tork', bolum: 'Motor', etiket: 'Tork', deger: (o) => ar(o.tork, 'Nm') },
  {
    key: 'yakitSistemleri',
    bolum: 'Motor',
    etiket: 'Yakıt sistemi',
    deger: (o) => liste(o.yakitSistemleri, teknikCevir),
  },
  { key: 'sanzimanlar', bolum: 'Şanzıman ve Çekiş', etiket: 'Şanzıman tipi', deger: sanzimanTipi },
  { key: 'vitesler', bolum: 'Şanzıman ve Çekiş', etiket: 'Vites sayısı', deger: vitesSayisi },
  {
    key: 'cekisler',
    bolum: 'Şanzıman ve Çekiş',
    etiket: 'Çekiş sistemi',
    deger: (o) => liste(o.cekisler, (c) => CEKIS[c] ?? c),
  },
  { key: 'hizlanma', bolum: 'Performans', etiket: '0-100 km/s', deger: (o) => ar(o.hizlanma, 'sn', 1) },
  { key: 'azamiHiz', bolum: 'Performans', etiket: 'Maksimum hız', deger: (o) => ar(o.azamiHiz, 'km/s') },
  {
    key: 'tuketimSehir',
    bolum: 'Yakıt Tüketimi',
    etiket: 'Şehir içi',
    deger: (o) => ar(o.tuketimSehir, 'l/100 km', 1),
  },
  {
    key: 'tuketimSehirDisi',
    bolum: 'Yakıt Tüketimi',
    etiket: 'Şehir dışı',
    deger: (o) => ar(o.tuketimSehirDisi, 'l/100 km', 1),
  },
  {
    key: 'tuketim',
    bolum: 'Yakıt Tüketimi',
    etiket: 'Ortalama tüketim',
    deger: (o) => ar(o.tuketim, 'l/100 km', 1),
  },
  { key: 'depo', bolum: 'Yakıt Tüketimi', etiket: 'Yakıt deposu', deger: (o) => ar(o.depo, 'l') },
  // Elektrikli ve hibritte deponun yerini tutar (yalnızca değeri varsa görünür)
  { key: 'menzil', bolum: 'Yakıt Tüketimi', etiket: 'Menzil', deger: (o) => ar(o.menzil, 'km') },
  { key: 'batarya', bolum: 'Yakıt Tüketimi', etiket: 'Batarya', deger: (o) => ar(o.batarya, 'kWh', 1) },
  { key: 'uzunluk', bolum: 'Boyutlar', etiket: 'Uzunluk', deger: (o) => ar(o.uzunluk, 'mm') },
  { key: 'genislik', bolum: 'Boyutlar', etiket: 'Genişlik', deger: (o) => ar(o.genislik, 'mm') },
  { key: 'yukseklik', bolum: 'Boyutlar', etiket: 'Yükseklik', deger: (o) => ar(o.yukseklik, 'mm') },
  { key: 'dingil', bolum: 'Boyutlar', etiket: 'Dingil mesafesi', deger: (o) => ar(o.dingil, 'mm') },
  { key: 'bagaj', bolum: 'Boyutlar', etiket: 'Bagaj hacmi', deger: (o) => ar(o.bagaj, 'l') },
  { key: 'agirlik', bolum: 'Ağırlık ve Kapasite', etiket: 'Boş ağırlık', deger: (o) => ar(o.agirlik, 'kg') },
  {
    key: 'azamiAgirlik',
    bolum: 'Ağırlık ve Kapasite',
    etiket: 'Azami yüklü ağırlık',
    deger: (o) => ar(o.azamiAgirlik, 'kg'),
  },
  {
    key: 'koltuklar',
    bolum: 'Ağırlık ve Kapasite',
    etiket: 'Koltuk sayısı',
    deger: (o) => (o.koltuklar ? aralik(o.koltuklar) : null),
  },
  {
    key: 'kapilar',
    bolum: 'Ağırlık ve Kapasite',
    etiket: 'Kapı sayısı',
    deger: (o) => (o.kapilar ? aralik(o.kapilar) : null),
  },
  {
    key: 'frenOn',
    bolum: 'Fren ve Süspansiyon',
    etiket: 'Ön fren',
    deger: (o) => liste(o.frenOn, teknikCevir),
  },
  {
    key: 'frenArka',
    bolum: 'Fren ve Süspansiyon',
    etiket: 'Arka fren',
    deger: (o) => liste(o.frenArka, teknikCevir),
  },
  {
    key: 'onSuspansiyon',
    bolum: 'Fren ve Süspansiyon',
    etiket: 'Ön süspansiyon',
    deger: (o) => liste(o.onSuspansiyon),
  },
  {
    key: 'arkaSuspansiyon',
    bolum: 'Fren ve Süspansiyon',
    etiket: 'Arka süspansiyon',
    deger: (o) => liste(o.arkaSuspansiyon),
  },
  { key: 'co2', bolum: 'Emisyon', etiket: 'CO₂ emisyonu', deger: (o) => ar(o.co2, 'g/km') },
  {
    key: 'euro',
    bolum: 'Emisyon',
    etiket: 'Emisyon standardı',
    deger: (o) => (o.euro.length ? o.euro.map((e) => `Euro ${e}`).join(', ') : null),
  },
];

/**
 * Talep sayfasındaki ayrıntılı tablo: bölüm bölüm (boş bölüm gelmez). Konsolda gizlenen satırlar çıkar, eklenen
 * serbest satırlar bölümünün sonuna (aynı etiket varsa onun yerine) ya da yeni bölüm olarak sona eklenir.
 */
export function teknikBolumleri(o: TeknikOzet): TeknikBolum[] {
  const gizli = new Set(o.gizli ?? []);
  const bolumler = new Map<string, Satir[]>(TEKNIK_BOLUMLER.map((b) => [b, []]));
  for (const t of TEKNIK_SATIRLAR) {
    if (gizli.has(t.key)) continue;
    const d = t.deger(o);
    if (d) bolumler.get(t.bolum)?.push([t.etiket, d]);
  }
  for (const e of o.ekSatirlar ?? []) {
    const bolum = teknikBolumu(e.bolum);
    const satirlar = bolumler.get(bolum) ?? bolumler.set(bolum, []).get(bolum) ?? [];
    const i = satirlar.findIndex(
      ([et]) => et.toLocaleLowerCase('tr-TR') === e.etiket.toLocaleLowerCase('tr-TR'),
    );
    if (i >= 0) satirlar[i] = [e.etiket, e.deger];
    else satirlar.push([e.etiket, e.deger]);
  }
  return [...bolumler]
    .filter(([, satirlar]) => satirlar.length > 0)
    .map(([baslik, satirlar]) => ({ baslik, satirlar }));
}

/** Öne çıkan dört değer (talep sayfasının üstündeki renkli kutular): gizlenmeyen ve bilinenler */
export function teknikOneCikanlar(o: TeknikOzet): { etiket: string; deger: string; birim: string }[] {
  const gizli = new Set(o.gizli ?? []);
  const out: { etiket: string; deger: string; birim: string }[] = [];
  const ekle = (key: string, etiket: string, a: Aralik | undefined, birim: string, basamak = 0) => {
    if (a && !gizli.has(key)) out.push({ etiket, deger: aralik(a, basamak), birim });
  };
  ekle('hp', 'Güç', o.hp, 'hp');
  ekle('tork', 'Tork', o.tork, 'Nm');
  ekle('hizlanma', '0-100 km/s', o.hizlanma, 'sn', 1);
  if (o.tuketim) ekle('tuketim', 'Karma tüketim', o.tuketim, 'l/100 km', 1);
  else if (o.menzil) ekle('menzil', 'Menzil', o.menzil, 'km');
  else ekle('azamiHiz', 'Azami hız', o.azamiHiz, 'km/s');
  return out;
}

/** Teknik değerlerin kaynağı (kullanıcıya gösterilen not) */
export const TEKNIK_KAYNAK = 'Rengarenksite katalog dosyası ve ekibimizin girdiği bilgiler';

const aralikBirlestir = (xs: (number | null)[]): [number, number] | null => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? [Math.min(...v), Math.max(...v)] : null;
};

/**
 * Birden çok tipin özeti tek özete: sayı aralıkları genişler, listeler birleşir (bir motor sürümünün manuel ve
 * otomatik tipleri, farklı güçteki tipler).
 */
export function ozetBirlestir(xs: readonly TeknikOzet[]): TeknikOzet | null {
  if (!xs.length) return null;
  const ar = (sec: (o: TeknikOzet) => [number, number] | null) =>
    aralikBirlestir(xs.flatMap((o) => sec(o) ?? []));
  const out: TeknikOzet = {
    vitesler: [...new Set(xs.flatMap((o) => o.vitesler))].sort(),
    kw: ar((o) => o.kw),
    hp: ar((o) => o.hp),
    tuketim: ar((o) => o.tuketim),
    co2: ar((o) => o.co2),
    agirlik: ar((o) => o.agirlik),
    euro: [...new Set(xs.flatMap((o) => o.euro))].sort(),
    surum: xs.reduce((n, o) => n + o.surum, 0),
  };
  const ek = out as unknown as Record<string, unknown>;
  const anahtarlar = new Set(xs.flatMap((o) => Object.keys(o)));
  for (const k of anahtarlar) {
    if (k in ek) continue;
    const degerler = xs
      .map((o) => (o as unknown as Record<string, unknown>)[k])
      .filter((v) => v !== undefined && v !== null);
    if (!degerler.length) continue;
    if (degerler.every((v) => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number')))
      ek[k] = aralikBirlestir((degerler as [number, number][]).flat());
    else ek[k] = [...new Set((degerler as unknown[][]).flat().map(String))].sort();
  }
  return out;
}

/** Katalog dosyasındaki tipin değerleri (sahip kararı, 14 Aralık 2026): vites, güç, hacim, kasa tipi, üretim yılları */
export interface DosyaTipi {
  gearbox: string | null;
  powerHp: number | null;
  engineCc: number | null;
  bodyName: string | null;
  production: string | null;
}

/** Dosyadaki değerlerden teknik özet; bilinmeyen alan boş kalır (tahmin edilmez) */
export function dosyaOzeti(t: DosyaTipi): TeknikOzet {
  return {
    vitesler: t.gearbox ? [`${t.gearbox}:`] : [],
    kw: null,
    hp: t.powerHp ? [t.powerHp, t.powerHp] : null,
    tuketim: null,
    co2: null,
    agirlik: null,
    euro: [],
    surum: 1,
    ...(t.engineCc ? { hacimCc: [t.engineCc, t.engineCc] as [number, number] } : {}),
    ...(t.bodyName ? { govdeler: [t.bodyName] } : {}),
    ...(t.production ? { uretimler: [t.production] } : {}),
    kaynaklar: ['dosya'],
  };
}

// ── Elle düzeltme (sahip isteği, 17 Kasım 2026) ───────────────────────────────

/** Boş özet: kaynaklarda bilgisi olmayan sürüme elle değer eklenirken taban */
export const bosOzet = (): TeknikOzet => ({
  vitesler: [],
  kw: null,
  hp: null,
  tuketim: null,
  co2: null,
  agirlik: null,
  euro: [],
  surum: 0,
});

type AralikAlani = {
  [K in keyof TeknikOzet]-?: NonNullable<TeknikOzet[K]> extends [number, number] ? K : never;
}[keyof TeknikOzet];
type ListeAlani = {
  [K in keyof TeknikOzet]-?: NonNullable<TeknikOzet[K]> extends string[] ? K : never;
}[keyof TeknikOzet];

export interface TeknikAlan {
  key: AralikAlani | ListeAlani;
  ad: string;
  /** aralik: "150" ya da "150–170"; liste: virgülle ayrılmış değerler; secim: listeden */
  tur: 'aralik' | 'liste' | 'secim';
  birim?: string;
  basamak?: number;
  secenekler?: readonly (readonly [string, string])[];
  ipucu?: string;
  /** Talep sayfasında gösterilmeyen eski alan (sahip isteği, 7 Aralık 2026): konsolda ve ajanda yok, veride durur */
  eski?: true;
}

/** Konsolda elle düzeltilebilen alanlar, talep sayfasındaki bölüm sırasıyla */
export const TEKNIK_ALANLARI: readonly TeknikAlan[] = [
  {
    key: 'govdeler',
    ad: 'Kasa tipi',
    tur: 'secim',
    secenekler: Object.entries(GOVDE) as [string, string][],
  },
  { key: 'segmentler', ad: 'Araç sınıfı', tur: 'liste', ipucu: 'B, C-SUV' },
  { key: 'motorTipleri', ad: 'Motor tipi', tur: 'liste', ipucu: 'Turbo benzinli, Dizel, Tam hibrit' },
  { key: 'hacimCc', ad: 'Motor hacmi', tur: 'aralik', birim: 'cc' },
  { key: 'silindirler', ad: 'Silindir sayısı', tur: 'liste', ipucu: 'L4, V6, H4' },
  { key: 'hp', ad: 'Motor gücü', tur: 'aralik', birim: 'hp' },
  { key: 'kw', ad: 'Güç (kW)', tur: 'aralik', eski: true },
  { key: 'gucDevir', ad: 'Azami güç devri', tur: 'aralik', birim: 'd/d', eski: true },
  { key: 'tork', ad: 'Tork', tur: 'aralik', birim: 'Nm' },
  { key: 'torkDevir', ad: 'Azami tork devri', tur: 'aralik', birim: 'd/d', eski: true },
  { key: 'yakitSistemleri', ad: 'Yakıt sistemi', tur: 'liste', ipucu: 'Turbo direkt enjeksiyon' },
  { key: 'sanzimanlar', ad: 'Şanzıman tipi', tur: 'liste', ipucu: 'X-Tronic, EDC, DSG' },
  {
    key: 'vitesler',
    ad: 'Vites (tür ve sayı)',
    tur: 'liste',
    ipucu: 'manuel, otomatik:7, yari_otomatik:6 (manuelde sayı yazılmaz)',
  },
  {
    key: 'cekisler',
    ad: 'Çekiş sistemi',
    tur: 'secim',
    secenekler: Object.entries(CEKIS) as [string, string][],
  },
  { key: 'hizlanma', ad: '0-100 km/s', tur: 'aralik', birim: 'sn', basamak: 1 },
  { key: 'azamiHiz', ad: 'Maksimum hız', tur: 'aralik', birim: 'km/s' },
  { key: 'tuketimSehir', ad: 'Şehir içi tüketim', tur: 'aralik', birim: 'l/100 km', basamak: 1 },
  { key: 'tuketimSehirDisi', ad: 'Şehir dışı tüketim', tur: 'aralik', birim: 'l/100 km', basamak: 1 },
  { key: 'tuketim', ad: 'Ortalama tüketim', tur: 'aralik', birim: 'l/100 km', basamak: 1 },
  { key: 'depo', ad: 'Yakıt deposu', tur: 'aralik', birim: 'l' },
  { key: 'menzil', ad: 'Menzil (elektrikli)', tur: 'aralik', birim: 'km' },
  { key: 'batarya', ad: 'Batarya (elektrikli)', tur: 'aralik', birim: 'kWh', basamak: 1 },
  { key: 'uzunluk', ad: 'Uzunluk', tur: 'aralik', birim: 'mm' },
  { key: 'genislik', ad: 'Genişlik', tur: 'aralik', birim: 'mm' },
  { key: 'yukseklik', ad: 'Yükseklik', tur: 'aralik', birim: 'mm' },
  { key: 'dingil', ad: 'Dingil mesafesi', tur: 'aralik', birim: 'mm' },
  { key: 'bagaj', ad: 'Bagaj hacmi', tur: 'aralik', birim: 'l' },
  { key: 'agirlik', ad: 'Boş ağırlık', tur: 'aralik', birim: 'kg' },
  { key: 'azamiAgirlik', ad: 'Azami yüklü ağırlık', tur: 'aralik', birim: 'kg' },
  { key: 'koltuklar', ad: 'Koltuk sayısı', tur: 'aralik' },
  { key: 'kapilar', ad: 'Kapı sayısı', tur: 'aralik' },
  { key: 'frenOn', ad: 'Ön fren', tur: 'liste', ipucu: 'Havalandırmalı disk' },
  { key: 'frenArka', ad: 'Arka fren', tur: 'liste', ipucu: 'Disk, Kampana' },
  { key: 'onSuspansiyon', ad: 'Ön süspansiyon', tur: 'liste', ipucu: 'MacPherson' },
  { key: 'arkaSuspansiyon', ad: 'Arka süspansiyon', tur: 'liste', ipucu: 'Torsiyon çubuğu' },
  { key: 'co2', ad: 'CO₂ emisyonu', tur: 'aralik', birim: 'g/km' },
  { key: 'euro', ad: 'Emisyon standardı', tur: 'liste', ipucu: '6d, 6' },
  { key: 'yerden', ad: 'Yerden yükseklik', tur: 'aralik', birim: 'mm', eski: true },
  { key: 'donme', ad: 'Dönüş çapı', tur: 'aralik', birim: 'm', basamak: 1, eski: true },
  { key: 'cd', ad: 'Sürtünme katsayısı (Cd)', tur: 'aralik', basamak: 2, eski: true },
  { key: 'lastikler', ad: 'Lastik ölçüsü', tur: 'liste', ipucu: '205/55 R16', eski: true },
];

/** Konsolda girilen ve ajanın araştırdığı alanlar (talep sayfasında gösterilenler) */
export const TEKNIK_GUNCEL_ALANLAR: readonly TeknikAlan[] = TEKNIK_ALANLARI.filter((a) => !a.eski);

/** Elle düzeltme değerleri: alan → aralık ya da liste (yazılmayan alan kaynaklardan gelir) */
export type TeknikDuzeltme = Partial<Record<TeknikAlan['key'], [number, number] | string[]>>;

/** Bir kaydın satır düzeni: gizlenen satırlar ve eklenen serbest satırlar (sahip isteği, 18 Kasım 2026) */
export interface TeknikDuzen {
  gizli?: string[];
  ekSatirlar?: EkSatir[];
}

/** Gizlenebilen satır anahtarları */
export const TEKNIK_SATIR_ANAHTARLARI: ReadonlySet<string> = new Set(TEKNIK_SATIRLAR.map((t) => t.key));

/** "150", "1,5–1,7", "150-170" → [a, b]; okunamazsa null */
export function aralikOku(metin: string): [number, number] | null {
  const sayi = (s: string) => {
    const t = s.trim().replace(/\s/g, '');
    // Binlik nokta ("1.598") ve ondalık virgül ("1,5")
    const n = Number(/^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t.replace(',', '.'));
    return Number.isFinite(n) && t !== '' ? n : null;
  };
  const p = metin.split(/\s*[–—-]\s*/).filter((x) => x.trim() !== '');
  if (p.length < 1 || p.length > 2) return null;
  const a = sayi(p[0] as string);
  const b = p.length === 2 ? sayi(p[1] as string) : a;
  if (a === null || b === null || a < 0 || b < a) return null;
  return [a, b];
}

/** Konsoldaki kutuda gösterilen değer: [150, 170] → "150–170" */
export function aralikMetni(a: [number, number] | null | undefined, basamak = 0): string {
  if (!a) return '';
  const f = (n: number) => sayi(n, basamak).replace(/\./g, '');
  return a[0] === a[1] ? f(a[0]) : `${f(a[0])}–${f(a[1])}`;
}

/**
 * Elle düzeltmeyi özete uygular: yazılan alan kaynaklardaki değerin yerine geçer, kaynaklara "manuel" eklenir.
 * Birden çok düzeltme sırayla uygulanır (sonraki önce gelenin üstüne yazar).
 */
export function duzeltmeUygula(
  o: TeknikOzet | null | undefined,
  duzeltmeler: readonly TeknikDuzeltme[],
  duzenler: readonly TeknikDuzen[] = [],
): TeknikOzet | null {
  const duzenli = duzenler.filter((d) => d.gizli?.length || d.ekSatirlar?.length);
  if (!duzeltmeler.length && !duzenli.length) return o ?? null;
  const out: TeknikOzet = { ...(o ?? bosOzet()) };
  const yaz = out as unknown as Record<string, unknown>;
  for (const d of duzeltmeler) for (const [k, v] of Object.entries(d)) if (v !== undefined) yaz[k] = v;
  // Gizlenenler birleşir; aynı bölüm ve etiketli ek satırda sonraki (daha özel ya da yeni kayıt) geçerlidir
  const gizli = new Set(out.gizli ?? []);
  const ek = new Map((out.ekSatirlar ?? []).map((e) => [ekAnahtari(e), e]));
  for (const d of duzenli) {
    for (const g of d.gizli ?? []) gizli.add(g);
    for (const e of d.ekSatirlar ?? []) ek.set(ekAnahtari(e), e);
  }
  if (gizli.size) out.gizli = [...gizli];
  if (ek.size) out.ekSatirlar = [...ek.values()];
  if (duzeltmeler.length || ek.size) out.kaynaklar = [...new Set([...(out.kaynaklar ?? []), 'manuel'])];
  return out;
}

const ekAnahtari = (e: EkSatir) =>
  `${e.bolum.trim().toLocaleLowerCase('tr-TR')}|${e.etiket.trim().toLocaleLowerCase('tr-TR')}`;

/**
 * Bilgisi eksik sayılan alanlar (sahip isteği, 18 Kasım 2026: konsolda "Bilgisi eksik araçlar"): özette yoksa eksiktir.
 * Tüketimde karma ya da şehir içi değerden biri yeter.
 */
const EKSIK_KONTROL: readonly (readonly [string, string, (o: TeknikOzet) => boolean])[] = [
  ['Vites', 'vitesler', (o) => o.vitesler.length > 0],
  ['Motor gücü', 'hp', (o) => !!o.hp],
  ['Tork', 'tork', (o) => !!o.tork],
  ['0-100 km/s', 'hizlanma', (o) => !!o.hizlanma],
  ['Maksimum hız', 'azamiHiz', (o) => !!o.azamiHiz],
  ['Yakıt tüketimi', 'tuketim', (o) => !!(o.tuketim || o.tuketimSehir)],
  ['Yakıt deposu', 'depo', (o) => !!(o.depo || o.batarya)],
  ['Ölçüler', 'uzunluk', (o) => !!o.uzunluk],
  ['Bagaj hacmi', 'bagaj', (o) => !!o.bagaj],
  ['Boş ağırlık', 'agirlik', (o) => !!o.agirlik],
];

/** Özette eksik olan temel alanların adları (özet yoksa hepsi); konsolda gizlenen satır eksik sayılmaz */
export function teknikEksikleri(o: TeknikOzet | null | undefined): string[] {
  const gizli = new Set(o?.gizli ?? []);
  return EKSIK_KONTROL.filter(([, key, var_]) => !gizli.has(key) && (!o || !var_(o))).map(([ad]) => ad);
}

/**
 * Talep sayfasındaki "Motor gücü" satırı (sahip isteği, 15 Aralık 2026): alıcı güç aralığı yazdıysa o, yoksa seçime uyan
 * motorların katalogdaki gücü ("150 hp", "131–150 hp"). Veri yoksa null (satır gösterilmez).
 */
export function motorGucuYaz(
  olcut: unknown,
  motorlar: readonly { ozet: Pick<TeknikOzet, 'hp'> }[] | null | undefined,
): string | null {
  const o = olcut as { min?: number | null; max?: number | null } | null | undefined;
  const f = (n: number) => sayi(n, 0);
  if (o && (o.min || o.max)) {
    if (o.min && o.max) return o.min === o.max ? `${f(o.min)} hp` : `${f(o.min)}–${f(o.max)} hp`;
    return o.min ? `En az ${f(o.min)} hp` : `En çok ${f(o.max as number)} hp`;
  }
  const hp = (motorlar ?? []).flatMap((m) => m.ozet.hp ?? []);
  if (!hp.length) return null;
  const [lo, hi] = [Math.min(...hp), Math.max(...hp)];
  return lo === hi ? `${f(lo)} hp` : `${f(lo)}–${f(hi)} hp`;
}
