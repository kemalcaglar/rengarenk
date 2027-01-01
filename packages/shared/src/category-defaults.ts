import type { CategoryDefinition, CategoryField, CategoryRules, FieldOption } from './category-schema.js';

/**
 * Kategori ağacının ve şemalarının ilk hali (Karar 19, 23, 45; docs/kapsam/04-kategori-semalari.md).
 * Veritabanında kategori yoksa bu tanımlar 1. sürüm olarak yayına girer; sonraki her değişiklik konsoldan,
 * taslak ve dört göz onayıyla yapılır. Buradaki değişiklik var olan kategorileri etkilemez.
 */

type FieldInput = Partial<CategoryField> & Pick<CategoryField, 'key' | 'label' | 'type'>;

const field = (f: FieldInput): CategoryField => ({
  required: false,
  filter: true,
  hard: 'no',
  weight: 0,
  source: 'alici',
  step: 'kriterler',
  scope: 'alternatif',
  ...f,
});

/** "benzin:Benzin" biçiminden seçenek listesi */
const opts = (...items: string[]): FieldOption[] =>
  items.map((s) => {
    const [value, label, hex] = s.split(':') as [string, string, string?];
    return hex ? { value, label, hex: `#${hex}` } : { value, label };
  });

const liste = (f: FieldInput) => field({ source: 'liste', ...f });

// ── Ortak alanlar ─────────────────────────────────────────────

const model = (label = 'Marka, seri, model', sourceNote?: string, required = true) =>
  field({
    key: 'model',
    label,
    type: 'catalog',
    required,
    weight: 30,
    source: 'katalog',
    sourceNote,
    step: 'ana_arac',
    scope: 'talep',
  });
const kasa = () =>
  field({
    key: 'kasa',
    label: 'Kasa ve makyaj',
    type: 'multiselect',
    filter: true,
    weight: 8,
    source: 'katalog',
  });
const paket = () =>
  field({ key: 'paket', label: 'Donanım paketi', type: 'multiselect', weight: 6, source: 'katalog' });
const yil = (label = 'Model yılı', weight = 15) =>
  field({ key: 'yil', label, type: 'range', required: true, weight, min: 1900, max: 2100 });
const km = (weight = 10, filter = true) =>
  field({
    key: 'km',
    label: 'Kilometre (en çok)',
    matchName: 'Kilometre',
    type: 'number',
    weight,
    filter,
    unit: 'km',
    min: 0,
    max: 3_000_000,
  });
const YAKIT = opts(
  'benzin:Benzin',
  'dizel:Dizel',
  'lpg_benzin:LPG & Benzin',
  'hibrit:Hibrit',
  'elektrik:Elektrik',
);
const yakit = (options = YAKIT, weight = 8) =>
  liste({ key: 'yakit', label: 'Yakıt', type: 'multiselect', weight, hard: 'strict', options });
const vites = (options = opts('manuel:Manuel', 'otomatik:Otomatik', 'yari_otomatik:Yarı otomatik')) =>
  liste({ key: 'vites', label: 'Vites', type: 'multiselect', hard: 'strict', options });
const hasar = (weight = 6) =>
  liste({
    key: 'hasar',
    label: 'Hasar kaydı',
    type: 'select',
    weight,
    options: opts('yok:Hasar kaydı olmasın', 'kucuk:Küçük hasar kaydı olabilir', 'fark_etmez:Fark etmez'),
  });
const RENK = opts(
  'beyaz:Beyaz:FFFFFF',
  'gri:Gri:A3A9B6',
  'siyah:Siyah:2B2F3A',
  'mavi:Mavi:5B8CFF',
  'kirmizi:Kırmızı:E5484D',
  'gumus:Gümüş:C9CED8',
  'lacivert:Lacivert:24315E',
  'yesil:Yeşil:3E8E5E',
  'kahverengi:Kahverengi:7A5236',
  'bej:Bej:D9C7A7',
  'sari:Sarı:FFC84A',
  'turuncu:Turuncu:FF8A5B',
  'bordo:Bordo:7A1F2B',
);
const renk = (weight = 3) =>
  liste({ key: 'renk', label: 'Renk', type: 'multiselect', weight, options: RENK });
const durum = () =>
  liste({
    key: 'durum',
    label: 'Durum',
    type: 'multiselect',
    options: opts('sifir:Sıfır', 'ikinci_el:İkinci el'),
  });
const kimden = () =>
  liste({
    key: 'kimden',
    label: 'Kimden',
    type: 'multiselect',
    scope: 'talep',
    options: opts('galeri:Galeriden', 'sahibinden:Sahibinden'),
  });
const takas = () =>
  field({
    key: 'takas',
    label: 'Takas teklifine açığım',
    type: 'boolean',
    scope: 'talep',
    step: 'konum_iletisim',
  });
const cekis = (options = opts('onden:Önden', 'arkadan:Arkadan', 'dort:4x4 / AWD'), weight = 0) =>
  liste({ key: 'cekis', label: 'Çekiş', type: 'multiselect', weight, options });
const motorGucu = () =>
  field({
    key: 'motorGucu',
    label: 'Motor gücü',
    type: 'range',
    filter: false,
    unit: 'hp',
    min: 0,
    max: 2000,
  });
const motorHacmi = () =>
  field({
    key: 'motorHacmi',
    label: 'Motor hacmi',
    type: 'range',
    filter: false,
    unit: 'cc',
    min: 0,
    max: 20_000,
  });
const tramer = () =>
  field({
    key: 'tramer',
    label: 'Tramer tutarı (en çok)',
    type: 'number',
    filter: false,
    // Sihirbaz tasarımında boya ve hasar adımında: "En fazla tramer tutarı (TL)"
    step: 'boya_hasar',
    scope: 'talep',
    unit: 'TL',
    min: 0,
    max: 100_000_000,
  });
const boya = () =>
  field({
    key: 'boya',
    label: 'Boya ve değişen',
    type: 'paint',
    filter: false,
    step: 'boya_hasar',
    scope: 'talep',
    help: 'Her parça için kabul ettiğiniz en fazla işlemi seçebilirsiniz.',
  });
const islemKabul = () =>
  liste({
    key: 'islemKabul',
    label: 'Kabul edilen işlemler',
    type: 'multiselect',
    filter: false,
    step: 'boya_hasar',
    scope: 'talep',
    options: opts('sasi:Şasi işlemi', 'podye:Podye işlemi', 'airbag:Airbag açılmış', 'agir:Ağır hasar kaydı'),
    help: 'Seçmediğiniz işlemlerden biri olan araçların sahipleri size yazamaz.',
  });

/** Binek uzantısı (04-kategori-semalari: Otomobil; Arazi, SUV & Pickup; Elektrikli; Minivan & Panelvan) */
const binek = (
  kasaTipleri: FieldOption[],
  extra: CategoryField[] = [],
  elektrikli = false,
): CategoryField[] => [
  model('Marka, seri, model'),
  kasa(),
  paket(),
  yil(),
  km(10, false),
  ...(elektrikli ? [] : [yakit()]),
  vites(),
  hasar(),
  renk(),
  liste({ key: 'kasaTipi', label: 'Kasa tipi', type: 'multiselect', options: kasaTipleri }),
  ...extra,
  ...(elektrikli ? [] : [motorHacmi()]),
  motorGucu(),
  tramer(),
  durum(),
  kimden(),
  takas(),
  boya(),
  islemKabul(),
];

// ── Kurallar ──────────────────────────────────────────────────

const rules = (r: Partial<CategoryRules> = {}): CategoryRules => ({
  listingDays: 30,
  tariff: 'genel',
  legalNotice: null,
  verifications: ['yetki_belgesi', 'vergi_levhasi', 'mersis'],
  catalog: 'tsb',
  freeFirstMessages: 5,
  matchThreshold: 80,
  ...r,
});

const def = (
  fields: CategoryField[],
  r: Partial<CategoryRules> = {},
  ek: Pick<CategoryDefinition, 'konumKapsami'> & { baseWeights?: CategoryDefinition['baseWeights'] } = {},
): CategoryDefinition => ({
  fields,
  rules: rules(r),
  baseWeights: { konum: 12, butce: 20 },
  ...ek,
});

// ── Kategori akışları (sahibin akış görselleri, 25 Aralık 2026) ──────────────
// Görseller satıcı formudur; alıcının talebinde fiyat bütçe, kilometre "en çok", sayısal teknik değerler aralık ya da
// "en az" olur. Plaka, ilan başlığı ve ilan süresi alıcıya sorulmaz (plaka galerinin EİDS doğrulamasında).

/** Görseldeki adlarla ortak alanlar (sahip: "görsellerle bire bir") */
const gYil = () => yil('Yıl');
const gKm = (weight = 6): CategoryField => ({
  ...km(weight),
  label: 'Kilometre',
  help: 'En çok kaç kilometre?',
});
const gVites = (options?: FieldOption[]): CategoryField => ({ ...vites(options), label: 'Vites tipi' });
const gYakit = (options?: FieldOption[], weight?: number): CategoryField => ({
  ...yakit(options, weight),
  label: 'Yakıt tipi',
});
const gMotorHacmi = (): CategoryField => ({ ...motorHacmi(), unit: 'cm³' });

const agirHasar = () =>
  liste({
    key: 'agirHasar',
    label: 'Ağır hasar kaydı',
    type: 'select',
    weight: 6,
    options: opts('yok:Ağır hasar kaydı olmasın', 'fark_etmez:Fark etmez'),
  });
const SOGUTMA = opts('hava:Hava', 'sivi:Sıvı', 'yag:Yağ');
const MOTOSIKLET_TIPLERI = opts(
  'scooter:Scooter',
  'naked:Naked',
  'sport:Sport',
  'touring:Touring',
  'enduro:Enduro',
  'cross:Cross',
  'chopper:Chopper / Cruiser',
  'adventure:Adventure',
  'moped:Moped',
  'sepetli:Sepetli',
);
const motosikletTipi = (weight = 10) =>
  liste({ key: 'tip', label: 'Motosiklet tipi', type: 'multiselect', weight, options: MOTOSIKLET_TIPLERI });
const BINEK_KASA = opts(
  'sedan:Sedan',
  'hatchback:Hatchback',
  'station_wagon:Station wagon',
  'coupe:Coupe',
  'cabrio:Cabrio',
  'suv:SUV',
  'pickup:Pickup',
  'mpv:MPV',
  'minivan:Minivan',
  'panelvan:Panelvan',
);

const ATV_UYARI =
  'Tescilsiz ATV ve UTV trafikte kullanılamaz. Motosiklet olarak tescilliyse A, traktör olarak tescilliyse en az F sınıfı ehliyet gerekir.';

/** ATV & UTV (görsel: atvUtv) */
const atvAlanlari = (): CategoryField[] => [
  model('Marka, model'),
  gYil(),
  liste({
    key: 'tip',
    label: 'Araç türü',
    type: 'multiselect',
    weight: 10,
    options: opts('atv:ATV', 'utv:UTV'),
  }),
  gKm(6),
  gVites(opts('manuel:Manuel', 'otomatik:Otomatik', 'yari_otomatik:Yarı otomatik')),
  gYakit(opts('benzin:Benzin', 'dizel:Dizel', 'elektrik:Elektrik'), 4),
  field({ key: 'hacim', label: 'Motor hacmi', type: 'range', weight: 8, unit: 'cm³', min: 0, max: 3000 }),
  cekis(opts('x42:4x2', 'x44:4x4'), 6),
  liste({ key: 'fren', label: 'Fren', type: 'multiselect', options: opts('disk:Disk', 'kampana:Kampana') }),
  liste({ key: 'sogutma', label: 'Soğutma sistemi', type: 'multiselect', filter: false, options: SOGUTMA }),
];

// ── Ağaç ──────────────────────────────────────────────────────

export interface DefaultCategory {
  slug: string;
  name: string;
  /** Üst kategori (ör. Ticari Araçlar'ın alt kategorileri) */
  parent?: string;
  /** Kapalı kategori menüde görünmez, talep açılamaz */
  enabled: boolean;
  definition: CategoryDefinition;
}

const ticariTaban = (): CategoryField[] => [model('Marka, model'), gYil()];

/** Otobüs, minibüs ve midibüs (görsel: ticariAraclar) */
const yolcuTasitiAlanlari = (): CategoryField[] => [
  model('Marka, model'),
  gYil(),
  gKm(),
  gVites(),
  field({ key: 'vitesSayisi', label: 'Vites sayısı', type: 'range', filter: false, min: 4, max: 24 }),
  field({
    key: 'yakitHacmi',
    label: 'Yakıt hacmi',
    type: 'number',
    filter: false,
    unit: 'L',
    min: 0,
    max: 2000,
  }),
  renk(0),
  field({ key: 'koltuk', label: 'Yolcu kapasitesi', type: 'range', weight: 10, min: 8, max: 120 }),
  liste({
    key: 'koltukDuzeni',
    label: 'Koltuk düzeni',
    type: 'multiselect',
    weight: 4,
    options: opts('k11:1+1', 'k21:2+1', 'k22:2+2'),
  }),
  field({ key: 'ekran', label: 'Koltuk arkası ekran', type: 'boolean', filter: false }),
  field({
    key: 'lastik',
    label: 'Lastik durumu',
    type: 'number',
    filter: false,
    unit: '%',
    min: 0,
    max: 100,
  }),
  agirHasar(),
];

/** Klasik araçlar (görsel: klasikAraclar) */
const klasikAlanlari = (): CategoryField[] => [
  model('Marka, model'),
  gYil(),
  gKm(4),
  gVites(),
  gYakit(),
  renk(),
  gMotorHacmi(),
  motorGucu(),
];

/** Elektrikli araçlar (görseller: elektrikli motosiklet, scooter, kickscooter, ATV, hizmet araçları) */
const elektrikliHafif = (
  tur: 'motosiklet' | 'scooter' | 'kickscooter' | 'atv' | 'hizmet',
): CategoryField[] =>
  tur === 'kickscooter'
    ? [model('Marka, model'), gYil()]
    : [
        model('Marka, model'),
        gYil(),
        gKm(4),
        field({ key: 'guc', label: 'Motor gücü', type: 'range', weight: 6, unit: 'kW', min: 0, max: 500 }),
        field({
          key: 'voltaj',
          label: 'Motor voltajı',
          type: 'range',
          filter: false,
          unit: 'V',
          min: 0,
          max: 1000,
        }),
        ...(tur === 'motosiklet' ? [motosikletTipi(8)] : []),
        field({
          key: 'menzil',
          label: 'Sürüş mesafesi',
          type: 'number',
          weight: 8,
          unit: 'km',
          min: 0,
          max: 1000,
        }),
        field({
          key: 'azamiHiz',
          label: 'Hız',
          type: 'number',
          weight: 4,
          unit: 'km/h',
          min: 0,
          max: 400,
        }),
        renk(),
        ...(tur === 'hizmet'
          ? [
              liste({
                key: 'aktarma',
                label: 'Aktarma',
                type: 'multiselect',
                filter: false,
                options: opts(
                  'dogrudan:Doğrudan (göbek motoru)',
                  'zincir:Zincir',
                  'kayis:Kayış',
                  'sanziman:Şanzıman',
                ),
              }),
              cekis(opts('onden:Önden', 'arkadan:Arkadan', 'dort:4x4'), 4),
              liste({
                key: 'garanti',
                label: 'Garanti durumu',
                type: 'select',
                weight: 4,
                options: opts('olsun:Garantisi devam etsin', 'fark_etmez:Fark etmez'),
              }),
            ]
          : []),
      ];

/** Engelli araçları (görsel: engelliAraclari) */
const engelliAlanlari = (): CategoryField[] => [
  model('Marka, model'),
  gYil(),
  gKm(10),
  gVites(),
  gYakit(),
  liste({ key: 'kasaTipi', label: 'Kasa tipi', type: 'multiselect', options: BINEK_KASA }),
  renk(),
  gMotorHacmi(),
  motorGucu(),
];

/** Traktör (görsel: traktor) */
const traktorAlanlari = (): CategoryField[] => [
  model('Marka, model'),
  gYil(),
  liste({
    key: 'tip',
    label: 'Traktör tipi',
    type: 'multiselect',
    weight: 10,
    options: opts('tarla:Tarla', 'bahce:Bahçe', 'bag:Bağ', 'paletli:Paletli'),
  }),
  field({ key: 'guc', label: 'Motor gücü', type: 'range', weight: 10, unit: 'hp', min: 0, max: 700 }),
  cekis(opts('x42:4x2', 'x44:4x4'), 8),
  vites(opts('mekanik:Mekanik', 'senkromec:Senkromeç', 'powershift:Powershift', 'hidrostatik:Hidrostatik')),
];

/** Tarım ve iş makineleri (görsel: tarimveismakineleri): katalogda önce makinenin türü, sonra marka */
const makineAlanlari = (): CategoryField[] => [model('Makine türü, marka'), gYil()];

/**
 * Yedek parça, aksesuar, donanım ve tuning (sahibin görseli yok; akışı biz kurduk, 25 Aralık 2026): katalogda ürün
 * grubu › tür › alt tür › ürün (model yılı yok). Ardından parçanın takılacağı araç ve numarası (satıcının doğru parçayı
 * bulması için), durum, orijinallik, adet, garanti, teslimat ve fatura. Parça kargoyla gittiği için konum kapsamı bütün
 * Türkiye (yakın il önde, `konumKapsami: 'turkiye'`).
 */
const parcaAlanlari = (): CategoryField[] => [
  model('Ürün'),
  field({
    key: 'uyumluArac',
    label: 'Takılacağı araç',
    type: 'text',
    filter: false,
    scope: 'talep',
    help: 'Marka, model, yıl ve motor (ör. Renault Clio 2018 1.5 dCi). Satıcı parçanın uyduğunu buna göre söyler.',
  }),
  field({
    key: 'parcaNo',
    label: 'Parça numarası (OEM)',
    type: 'text',
    filter: false,
    scope: 'talep',
    help: 'Biliyorsanız yazabilirsiniz; eski parçanın üstünde ya da faturada yazar.',
  }),
  liste({
    key: 'durum',
    label: 'Durum',
    type: 'multiselect',
    weight: 8,
    options: opts('sifir:Sıfır', 'ikinci_el:İkinci el (çıkma)', 'yenilenmis:Yenilenmiş (revizyonlu)'),
  }),
  liste({
    key: 'orijinallik',
    label: 'Orijinallik',
    type: 'multiselect',
    weight: 8,
    options: opts('orijinal:Orijinal (OEM)', 'esdeger:Eşdeğer (muadil)', 'yan_sanayi:Yan sanayi'),
  }),
  field({ key: 'adet', label: 'Adet', type: 'number', filter: false, scope: 'talep', min: 1, max: 1000 }),
  liste({
    key: 'garanti',
    label: 'Garanti',
    type: 'select',
    weight: 4,
    options: opts('olsun:Garantili olsun', 'fark_etmez:Fark etmez'),
  }),
  liste({
    key: 'teslimat',
    label: 'Teslimat',
    type: 'multiselect',
    scope: 'talep',
    options: opts('kargo:Kargoyla gönderilsin', 'elden:Elden teslim', 'montaj:Montajlı (takılı teslim)'),
  }),
  field({ key: 'faturali', label: 'Faturalı olsun', type: 'boolean', filter: false, scope: 'talep' }),
  kimden(),
];

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  {
    slug: 'otomobil',
    name: 'Otomobil',
    enabled: true,
    definition: def(
      binek(
        opts(
          'sedan:Sedan',
          'hatchback:Hatchback',
          'station_wagon:Station wagon',
          'coupe:Coupe',
          'cabrio:Cabrio',
          'mpv:MPV',
        ),
        [cekis()],
      ),
    ),
  },
  {
    slug: 'arazi-suv-pickup',
    name: 'Arazi, SUV & Pick-up',
    enabled: true,
    definition: def(
      binek(opts('arazi:Arazi', 'suv:SUV', 'crossover:Crossover', 'pickup:Pickup'), [
        liste({
          key: 'pickupKabin',
          label: 'Pickup kabini',
          type: 'multiselect',
          options: opts('tek:Tek', 'bucuk:Buçuk', 'cift:Çift'),
          when: { field: 'kasaTipi', in: ['pickup'] },
        }),
        field({
          key: 'yukKasasi',
          label: 'Yük kasası uzunluğu',
          type: 'range',
          filter: false,
          unit: 'cm',
          min: 0,
          max: 400,
          when: { field: 'kasaTipi', in: ['pickup'] },
        }),
        cekis(
          opts(
            'onden:Önden',
            'arkadan:Arkadan',
            'surekli:Sürekli 4x4',
            'sonradan:Sonradan devreye giren 4x4',
            'awd:AWD',
          ),
          6,
        ),
        field({ key: 'cekiDemiri', label: 'Çeki demiri', type: 'boolean' }),
      ]),
    ),
  },
  {
    slug: 'motosiklet',
    name: 'Motosiklet',
    enabled: true,
    // Görsel: motosiklet
    definition: def(
      [
        model('Marka, model'),
        gYil(),
        motosikletTipi(),
        gKm(8),
        gVites(opts('manuel:Manuel', 'otomatik:Otomatik', 'yari_otomatik:Yarı otomatik')),
        gYakit(opts('benzin:Benzin', 'elektrik:Elektrik', 'hibrit:Hibrit'), 4),
        field({
          key: 'hacim',
          label: 'Motor hacmi',
          type: 'range',
          weight: 10,
          unit: 'cm³',
          min: 0,
          max: 3000,
        }),
        field({ key: 'guc', label: 'Motor gücü', type: 'range', weight: 4, unit: 'hp', min: 0, max: 400 }),
        field({ key: 'silindir', label: 'Silindir sayısı', type: 'range', filter: false, min: 1, max: 8 }),
        renk(),
        liste({ key: 'sogutma', label: 'Soğutma', type: 'multiselect', filter: false, options: SOGUTMA }),
        liste({
          key: 'zaman',
          label: 'Zamanlama tipi',
          type: 'multiselect',
          filter: false,
          options: opts('iki:2 zamanlı', 'dort:4 zamanlı'),
        }),
        agirHasar(),
      ],
      { catalog: 'motosiklet' },
    ),
  },
  {
    slug: 'minivan-panelvan',
    name: 'Minivan & Panelvan',
    enabled: true,
    definition: def(
      binek(opts('minivan:Minivan', 'panelvan:Panelvan', 'kombi:Kombi', 'camli_van:Camlı van'), [
        liste({
          key: 'koltuk',
          label: 'Koltuk sayısı',
          type: 'multiselect',
          weight: 8,
          options: opts('k2:2', 'k3:3', 'k5:5', 'k7:7', 'k8:8+1'),
        }),
        liste({
          key: 'ruhsat',
          label: 'Ruhsat cinsi',
          type: 'multiselect',
          weight: 6,
          options: opts('otomobil:Otomobil', 'kamyonet:Kamyonet'),
        }),
        liste({
          key: 'tavan',
          label: 'Tavan',
          type: 'multiselect',
          filter: false,
          options: opts('normal:Normal', 'yuksek:Yüksek'),
        }),
        liste({
          key: 'sasi',
          label: 'Şasi',
          type: 'multiselect',
          filter: false,
          options: opts('kisa:Kısa', 'orta:Orta', 'uzun:Uzun'),
        }),
        field({ key: 'surguluKapi', label: 'Sürgülü kapı', type: 'boolean', filter: false }),
      ]),
    ),
  },
  {
    slug: 'ticari',
    name: 'Ticari Araçlar',
    enabled: true,
    // Talep alt kategoriden açılır; alanlar alt kategoride (04-kategori-semalari: alanlar alt kategoriye göre değişir)
    definition: def([], { catalog: 'ticari' }),
  },
  {
    slug: 'kamyon-kamyonet',
    name: 'Kamyon & Kamyonet',
    parent: 'ticari',
    enabled: true,
    definition: def(
      [
        ...ticariTaban(),
        gKm(),
        gYakit(
          opts('dizel:Dizel', 'benzin:Benzin', 'lpg_benzin:LPG & Benzin', 'lng:LNG', 'elektrik:Elektrik'),
        ),
        gVites(),
        liste({
          key: 'kasaTipi',
          label: 'Kasa tipi',
          type: 'multiselect',
          options: opts(
            'acik:Açık kasa',
            'kapali:Kapalı kasa',
            'tenteli:Tenteli',
            'frigorifik:Frigorifik',
            'damperli:Damperli',
            'sasi_kabin:Şasi kabin',
          ),
        }),
        field({
          key: 'azamiAgirlik',
          label: 'Azami yüklü ağırlık',
          type: 'range',
          weight: 8,
          unit: 'ton',
          min: 0,
          max: 100,
        }),
        liste({
          key: 'aks',
          label: 'Aks düzeni',
          type: 'multiselect',
          weight: 6,
          options: opts('x42:4x2', 'x44:4x4', 'x62:6x2', 'x64:6x4', 'x84:8x4'),
        }),
        agirHasar(),
        renk(0),
        takas(),
      ],
      { catalog: 'ticari' },
    ),
  },
  {
    slug: 'cekici',
    name: 'Çekici',
    parent: 'ticari',
    enabled: true,
    definition: def(
      [
        ...ticariTaban(),
        gKm(),
        gYakit(opts('dizel:Dizel', 'lng:LNG', 'elektrik:Elektrik')),
        field({
          key: 'azamiAgirlik',
          label: 'Azami yüklü ağırlık',
          type: 'range',
          weight: 8,
          unit: 'ton',
          min: 0,
          max: 100,
        }),
        field({
          key: 'kapasite',
          label: 'Taşıma kapasitesi',
          type: 'range',
          filter: false,
          unit: 'ton',
          min: 0,
          max: 100,
        }),
        liste({
          key: 'aks',
          label: 'Aks düzeni',
          type: 'multiselect',
          weight: 8,
          options: opts('x42:4x2', 'x62:6x2', 'x64:6x4', 'x84:8x4'),
        }),
        liste({
          key: 'kabin',
          label: 'Kabin',
          type: 'multiselect',
          options: opts('yatakli:Yataklı', 'gunluk:Günlük'),
        }),
        liste({
          key: 'euro',
          label: 'Euro normu',
          type: 'multiselect',
          options: opts('euro3:Euro 3', 'euro4:Euro 4', 'euro5:Euro 5', 'euro6:Euro 6'),
        }),
        field({ key: 'retarder', label: 'Retarder', type: 'boolean', filter: false }),
        field({ key: 'pto', label: 'PTO', type: 'boolean', filter: false }),
        agirHasar(),
        takas(),
      ],
      { catalog: 'ticari' },
    ),
  },
  {
    slug: 'otobus',
    name: 'Otobüs',
    parent: 'ticari',
    enabled: true,
    definition: def(yolcuTasitiAlanlari(), { catalog: 'ticari' }),
  },
  {
    slug: 'minibus-midibus',
    name: 'Minibüs & Midibüs',
    parent: 'ticari',
    enabled: true,
    definition: def(yolcuTasitiAlanlari(), { catalog: 'ticari' }),
  },
  {
    slug: 'dorse',
    name: 'Dorse',
    parent: 'ticari',
    enabled: true,
    definition: def(
      [
        liste({
          key: 'tip',
          label: 'Tip',
          type: 'multiselect',
          required: true,
          weight: 20,
          options: opts(
            'tenteli:Tenteli',
            'damperli:Damperli',
            'frigorifik:Frigorifik',
            'lowbed:Lowbed',
            'silobas:Silobas',
            'tanker:Tanker',
            'konteyner:Konteyner',
          ),
        }),
        model('Marka, model', 'kullanıcı girdileri', false),
        gYil(),
        liste({
          key: 'aks',
          label: 'Aks sayısı',
          type: 'multiselect',
          weight: 8,
          options: opts('a1:1', 'a2:2', 'a3:3', 'a4:4 ve üstü'),
        }),
        field({ key: 'uzunluk', label: 'Uzunluk', type: 'range', weight: 6, unit: 'm', min: 0, max: 30 }),
        field({ key: 'dingil', label: 'Dingil markası', type: 'text', filter: false }),
        takas(),
      ],
      { catalog: 'ticari' },
    ),
  },
  {
    slug: 'romork',
    name: 'Römork',
    parent: 'ticari',
    enabled: true,
    definition: def(
      [
        liste({
          key: 'tip',
          label: 'Tip',
          type: 'multiselect',
          required: true,
          weight: 20,
          options: opts(
            'acik:Açık kasa',
            'kapali:Kapalı kasa',
            'tenteli:Tenteli',
            'platform:Platform',
            'tekne:Tekne taşıma',
            'tarim:Tarım römorku',
          ),
        }),
        model('Marka, model', 'kullanıcı girdileri', false),
        gYil(),
        liste({
          key: 'aks',
          label: 'Aks sayısı',
          type: 'multiselect',
          weight: 8,
          options: opts('a1:1', 'a2:2', 'a3:3', 'a4:4 ve üstü'),
        }),
        field({ key: 'uzunluk', label: 'Uzunluk', type: 'range', weight: 6, unit: 'm', min: 0, max: 30 }),
        field({ key: 'dingil', label: 'Dingil markası', type: 'text', filter: false }),
        takas(),
      ],
      { catalog: 'ticari' },
    ),
  },
  {
    slug: 'karoser-ust-yapi',
    name: 'Karoser & Üst Yapı',
    parent: 'ticari',
    enabled: true,
    definition: def(
      [
        liste({
          key: 'ustYapi',
          label: 'Üst yapı tipi',
          type: 'multiselect',
          required: true,
          weight: 20,
          options: opts(
            'damper:Damper',
            'kapali:Kapalı kasa',
            'acik:Açık kasa',
            'frigorifik:Frigorifik kasa',
            'tanker:Tanker',
            'cop:Çöp kasası',
            'vidanjor:Vidanjör',
            'diger:Diğer',
          ),
        }),
        model('Marka, model', 'kullanıcı girdileri', false),
        gYil(),
        field({ key: 'olcu', label: 'Kasa ölçüleri', type: 'text', filter: false }),
      ],
      { catalog: 'ticari' },
    ),
  },
  {
    slug: 'oto-kurtarici-tasiyici',
    name: 'Oto Kurtarıcı & Taşıyıcı',
    parent: 'ticari',
    enabled: true,
    definition: def(
      [
        liste({
          key: 'tip',
          label: 'Tip',
          type: 'multiselect',
          required: true,
          weight: 15,
          options: opts(
            'kayar:Kayar kasa',
            'ahtapot:Ahtapot',
            'sabit:Sabit platform',
            'coklu:Çoklu taşıyıcı',
          ),
        }),
        ...ticariTaban(),
        field({
          key: 'platform',
          label: 'Platform kapasitesi (en az)',
          type: 'number',
          weight: 8,
          unit: 'ton',
          min: 0,
          max: 60,
        }),
        field({
          key: 'vinc',
          label: 'Vinç tonajı (en az)',
          type: 'number',
          filter: false,
          unit: 'ton',
          min: 0,
          max: 60,
        }),
        gKm(),
        takas(),
      ],
      { catalog: 'ticari' },
    ),
  },
  {
    slug: 'ticari-hat-plaka',
    name: 'Ticari Hat & Plaka',
    parent: 'ticari',
    // Karar 19: avukat görüşü alınana kadar kapalı
    enabled: false,
    definition: def(
      [
        liste({
          key: 'plaka',
          label: 'Plaka türü',
          type: 'multiselect',
          required: true,
          hard: 'yes',
          weight: 20,
          step: 'ana_arac',
          scope: 'talep',
          options: opts('taksi:Taksi', 'dolmus:Dolmuş', 'servis:Servis', 'minibus:Minibüs hattı'),
        }),
        field({ key: 'guzergah', label: 'Güzergâh', type: 'text', filter: false, scope: 'talep' }),
      ],
      { catalog: 'yok', legalNotice: 'Ticari plaka ve hat devri belediye ve UKOME kurallarına tabidir.' },
    ),
  },
  {
    slug: 'elektrikli',
    name: 'Elektrikli Araçlar',
    enabled: true,
    // Talep alt kategoriden açılır (motosiklet, scooter, kickscooter, ATV & UTV, hizmet araçları). Elektrikli
    // otomobil Otomobil kategorisinde, yakıtı Elektrik olarak aranır.
    definition: def([], { catalog: 'acik' }),
  },
  {
    slug: 'elektrikli-motosiklet',
    name: 'Elektrikli Motosiklet',
    parent: 'elektrikli',
    enabled: true,
    definition: def(elektrikliHafif('motosiklet'), { catalog: 'acik' }),
  },
  {
    slug: 'elektrikli-scooter',
    name: 'Elektrikli Scooter',
    parent: 'elektrikli',
    enabled: true,
    definition: def(elektrikliHafif('scooter'), { catalog: 'acik' }),
  },
  {
    slug: 'elektrikli-kickscooter',
    name: 'Elektrikli Kickscooter',
    parent: 'elektrikli',
    enabled: true,
    definition: def(elektrikliHafif('kickscooter'), { catalog: 'acik' }),
  },
  {
    slug: 'elektrikli-atv-utv',
    name: 'Elektrikli ATV & UTV',
    parent: 'elektrikli',
    enabled: true,
    definition: def(elektrikliHafif('atv'), { catalog: 'acik' }),
  },
  {
    slug: 'elektrikli-hizmet',
    name: 'Elektrikli Hizmet Araçları',
    parent: 'elektrikli',
    enabled: true,
    definition: def(elektrikliHafif('hizmet'), { catalog: 'acik' }),
  },
  {
    slug: 'hasarli',
    name: 'Hasarlı Araçlar',
    enabled: true,
    // Görsel: hasarliAraclar
    definition: def(
      [
        liste({
          key: 'aracTuru',
          label: 'Araç türü',
          type: 'select',
          required: true,
          hard: 'yes',
          step: 'ana_arac',
          scope: 'talep',
          options: opts(
            'otomobil:Otomobil',
            'arazi:Arazi, SUV & Pick-up',
            'minivan:Minivan & Panelvan',
            'motosiklet:Motosiklet',
            'ticari:Ticari Araç',
          ),
        }),
        model('Marka, seri, model', 'araç türünün kataloğu'),
        gYil(),
        gKm(6),
        gVites(),
        gYakit(),
        renk(0),
        liste({
          key: 'parkUcreti',
          label: 'Park ücreti',
          type: 'select',
          weight: 4,
          options: opts('yok:Birikmiş park ücreti olmasın', 'fark_etmez:Fark etmez'),
        }),
        liste({
          key: 'tescil',
          label: 'Tescil durumu',
          type: 'multiselect',
          weight: 8,
          options: opts('kayitli:Trafiğe kayıtlı', 'cekme:Trafikten çekilmiş', 'hurda:Hurda tescilli'),
        }),
        liste({
          key: 'satisDurumu',
          label: 'Satış durumu',
          type: 'multiselect',
          weight: 6,
          options: opts('noter:Noter satışı', 'sovtaj:Sigortadan (sovtaj)', 'hurda_belgeli:Hurda belgeli'),
        }),
        liste({
          key: 'hasarSebebi',
          label: 'Hasar sebebi',
          type: 'multiselect',
          weight: 6,
          options: opts(
            'kaza:Kaza',
            'sel:Sel',
            'yangin:Yangın',
            'dolu:Dolu',
            'deprem:Deprem',
            'mekanik:Mekanik arıza',
            'diger:Diğer',
          ),
        }),
        liste({
          key: 'kasaTipi',
          label: 'Kasa tipi',
          type: 'multiselect',
          options: BINEK_KASA,
          when: { field: 'aracTuru', in: ['otomobil', 'arazi', 'minivan'] },
        }),
      ],
      {
        catalog: 'ana',
        legalNotice:
          "Onarım bedeli piyasa değerinin %60'ını aşan araç ağır hasarlı sayılır; pert araç hurda tescillidir ve trafiğe çıkamaz. Satın almadan önce hasar kaydını ve tescil durumunu doğrulamanızı öneririz.",
      },
    ),
  },
  {
    slug: 'klasik',
    name: 'Klasik Araçlar',
    enabled: true,
    definition: def([], { catalog: 'klasik' }),
  },
  {
    slug: 'klasik-arabalar',
    name: 'Klasik Arabalar',
    parent: 'klasik',
    enabled: true,
    definition: def(klasikAlanlari(), { catalog: 'klasik' }),
  },
  {
    slug: 'klasik-arazi',
    name: 'Klasik Arazi Araçları',
    parent: 'klasik',
    enabled: true,
    definition: def(klasikAlanlari(), { catalog: 'klasik' }),
  },
  {
    slug: 'klasik-motosiklet',
    name: 'Klasik Motosikletler',
    parent: 'klasik',
    enabled: true,
    definition: def(klasikAlanlari(), { catalog: 'klasik' }),
  },
  {
    slug: 'klasik-ticari',
    name: 'Klasik Ticari Araçlar',
    parent: 'klasik',
    enabled: true,
    definition: def(klasikAlanlari(), { catalog: 'klasik' }),
  },
  {
    slug: 'klasik-van-minibus',
    name: 'Klasik Van / Minibüs',
    parent: 'klasik',
    enabled: true,
    definition: def(klasikAlanlari(), { catalog: 'klasik' }),
  },
  {
    slug: 'engelli',
    name: 'Engelli Araçları',
    enabled: true,
    definition: def(engelliAlanlari(), {}),
  },
  {
    slug: 'atv-utv',
    name: 'ATV & UTV',
    enabled: true,
    definition: def(atvAlanlari(), { catalog: 'motosiklet', legalNotice: ATV_UYARI }),
  },
  {
    slug: 'karavan',
    name: 'Karavan',
    enabled: true,
    // Görseller: karavanCekmeKaravan, karavanMotoKaravan
    definition: def(
      [
        liste({
          key: 'tip',
          label: 'Karavan türü',
          type: 'select',
          required: true,
          hard: 'yes',
          step: 'ana_arac',
          scope: 'talep',
          options: opts('cekme:Çekme karavan', 'motokaravan:Motokaravan'),
        }),
        gYil(),
        { ...gKm(6), when: { field: 'tip', in: ['motokaravan'] } },
        field({
          key: 'koltuk',
          label: 'Koltuk sayısı',
          type: 'number',
          weight: 6,
          min: 1,
          max: 12,
          when: { field: 'tip', in: ['motokaravan'] },
        }),
        // Karavan kataloğu yok; görseldeki gibi yalnızca marka (talep sahibi yazar)
        field({ key: 'marka', label: 'Marka', type: 'text', filter: false }),
        { ...gVites(), when: { field: 'tip', in: ['motokaravan'] } },
        liste({
          key: 'motoTip',
          label: 'Karavan tipi',
          type: 'multiselect',
          weight: 10,
          options: opts('alkov:Alkov', 'yari_entegre:Yarı entegre', 'entegre:Entegre', 'campervan:Campervan'),
          when: { field: 'tip', in: ['motokaravan'] },
        }),
        liste({
          key: 'cekmeTip',
          label: 'Karavan tipi',
          type: 'multiselect',
          weight: 10,
          options: opts(
            'standart:Standart',
            'offroad:Off-road',
            'cadir:Çadır karavan',
            'mini:Mini (teardrop)',
          ),
          when: { field: 'tip', in: ['cekme'] },
        }),
        field({
          key: 'yatak',
          label: 'Yatak kapasitesi',
          type: 'number',
          weight: 10,
          min: 1,
          max: 12,
          when: { field: 'tip', in: ['cekme'] },
        }),
      ],
      {
        catalog: 'kullanici',
        legalNotice:
          "Çekme karavanların tescili 1 Temmuz 2025'ten beri zorunludur; tescil noterde yapılır ve muayeneye tabidir.",
      },
    ),
  },
  {
    slug: 'traktor',
    name: 'Traktör',
    enabled: true,
    definition: def(traktorAlanlari(), { catalog: 'ticari' }),
  },
  {
    slug: 'tarim-is-makineleri',
    name: 'Tarım & İş Makineleri',
    enabled: true,
    definition: def([], { catalog: 'ticari' }),
  },
  {
    slug: 'tarim-makineleri',
    name: 'Tarım Makineleri',
    parent: 'tarim-is-makineleri',
    enabled: true,
    definition: def(makineAlanlari(), { catalog: 'ticari' }),
  },
  {
    slug: 'is-makineleri',
    name: 'İş Makineleri',
    parent: 'tarim-is-makineleri',
    enabled: true,
    definition: def(makineAlanlari(), { catalog: 'ticari' }),
  },
  {
    slug: 'sanayi',
    name: 'Sanayi',
    parent: 'tarim-is-makineleri',
    enabled: true,
    definition: def(makineAlanlari(), { catalog: 'ticari' }),
  },
  {
    slug: 'yedek-parca',
    name: 'Yedek Parça, Aksesuar, Donanım & Tuning',
    enabled: true,
    definition: def([], { catalog: 'ticari', verifications: ['vergi_levhasi', 'mersis'] }),
  },
  {
    slug: 'otomotiv-ekipmanlari',
    name: 'Otomotiv Ekipmanları',
    parent: 'yedek-parca',
    enabled: true,
    definition: def(
      parcaAlanlari(),
      { catalog: 'ticari', verifications: ['vergi_levhasi', 'mersis'] },
      {
        konumKapsami: 'turkiye',
        baseWeights: { konum: 4, butce: 24 },
      },
    ),
  },
  {
    slug: 'motosiklet-ekipmanlari',
    name: 'Motosiklet Ekipmanları',
    parent: 'yedek-parca',
    enabled: true,
    definition: def(
      parcaAlanlari(),
      { catalog: 'ticari', verifications: ['vergi_levhasi', 'mersis'] },
      {
        konumKapsami: 'turkiye',
        baseWeights: { konum: 4, butce: 24 },
      },
    ),
  },
];
