import {
  ASSISTANT_TEXT_MAX,
  adimHatalari,
  alternatiftenSecim,
  BIREYSEL_FIYATLAR,
  boyaKabulMetni,
  butonOran,
  type CategoryField,
  type CategoryRules,
  colors,
  DOTS,
  fiyatYaz,
  gecilenEkle,
  type KatalogSecimi,
  kartOran,
  kasaDegerleri,
  katalogGecilenYaz,
  kriterSirasi,
  MAX_ALTERNATIVES,
  ONE_CIKARMA,
  PAINT_PARTS,
  radii,
  type SihirbazDurumu,
  secimiAlternatifeYaz,
  sihirbazAltSil,
  TAM_KATALOGLAR,
  YILSIZ_KATALOGLAR,
} from '@rengarenk/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BOS_TAKAS,
  type TakasSecim,
  TakasSecimi,
  takasToplami,
  useGarajAcik,
  useTakasAdaylari,
} from '../components/garaj';
import { Ikon } from '../components/ikon';
import { KatalogSecici, type SecimEki, useKatalogKesin } from '../components/katalog-secici';
import { T, TInput } from '../components/t';
import { AciklamaEditoru } from '../components/talep/aciklama-editoru';
import {
  Alan,
  Anahtar,
  binlik,
  Cip,
  girdiStil,
  Konum,
  kartStil,
  ParcaSecimi,
} from '../components/talep/ortak';
import { SihirbazTanitimi } from '../components/talep/tanitim';
import { type KatalogDegeri, katalogKategorisi, useKatalogAdlari, useKatalogVar } from '../lib/katalog';
import { useKategoriler } from '../lib/kategoriler';
import { IstekHatasi, useOturum } from '../lib/oturum';

const TINTS = ['#EEF3FF', '#FFEEF6', '#FFF6DF', '#E7FAF0', '#F3EFFF', '#FFF0EA'];
/** Kategori kartları (SihirbazMobilAkis: KAT): sahibin 14 kategorisi (25 Aralık 2026); alt kategorisi olan seçilince altları */
const ALIM: { ad: string; alt: string; slug: string[] }[] = [
  { ad: 'Otomobil', alt: 'Sedan, hatchback, station', slug: ['otomobil'] },
  { ad: 'Arazi, SUV & Pick-up', alt: '4x4, crossover, pikap', slug: ['arazi-suv-pickup'] },
  { ad: 'Motosiklet', alt: 'Scooter, naked, touring', slug: ['motosiklet'] },
  { ad: 'Minivan & Panelvan', alt: 'Minivan, panelvan, kombi', slug: ['minivan-panelvan'] },
  { ad: 'Ticari', alt: 'Kamyon, çekici, otobüs, dorse', slug: ['ticari'] },
  { ad: 'Elektrikli', alt: 'Motosiklet, scooter, hizmet', slug: ['elektrikli'] },
  { ad: 'Hasarlı', alt: 'Kazalı, hasar kayıtlı', slug: ['hasarli'] },
  { ad: 'Klasik', alt: 'Klasik otomobil ve motosiklet', slug: ['klasik'] },
  { ad: 'Engelli Araçları', alt: 'Engelliye uygun araçlar', slug: ['engelli'] },
  { ad: 'ATV & UTV', alt: 'Arazi araçları', slug: ['atv-utv'] },
  { ad: 'Karavan', alt: 'Çekme ve motokaravan', slug: ['karavan'] },
  { ad: 'Traktör', alt: 'Tarla, bahçe, bağ', slug: ['traktor'] },
  { ad: 'Tarım & İş Makineleri', alt: 'Tarım, iş makinesi, sanayi', slug: ['tarim-is-makineleri'] },
  { ad: 'Yedek Parça', alt: 'Parça, aksesuar, tuning', slug: ['yedek-parca'] },
];
/** Kiralama (KATK): hepsi Kiralık Araçlar kategorisine, uygun olanlarda segment önceden seçilir */
const KIRALAMA: { ad: string; alt: string; segment?: string }[] = [
  { ad: 'Otomobil', alt: 'Sedan, hatchback, station' },
  { ad: 'Arazi, SUV & Pickup', alt: '4x4, crossover, pikap', segment: 'suv' },
  { ad: 'Elektrikli', alt: 'Tam elektrikli araçlar' },
  { ad: 'Ticari', alt: 'Panelvan, minibüs', segment: 'minivan' },
];
const ADIMLAR = [
  ['kategori', 'Kategori', 'Ne arıyorsunuz?', 'Önce ne tür bir araç aradığınızı seçin.'],
  ['ana_arac', 'Araç', 'Hangi aracı arıyorsunuz?', 'Tek tek soruyoruz. Marka, model ve yıl yeterli.'],
  ['kriterler', 'Tercihler', 'Birkaç tercih daha', 'Hepsi isteğe bağlı; boş bırakılan “Fark etmez” sayılır.'],
  [
    'boya_hasar',
    'Boya ve hasar',
    'Boya, değişen ve hasar',
    'Hazır bir seçimle başlayabilir ya da parça parça belirleyebilirsiniz.',
  ],
  [
    'konum_iletisim',
    'Konum ve bütçe',
    'Konum, bütçe ve iletişim',
    'Konumunuzu, bütçenizi ve satıcıların size nasıl ulaşacağını seçin.',
  ],
  ['onizleme', 'Önizleme', 'Kontrol et ve yayınla', 'Her şey doğruysa yayınlayın; satıcılar size yazsın.'],
] as const;
type AdimKey = (typeof ADIMLAR)[number][0];

type Values = Record<string, unknown>;
interface Veri {
  alanlar: Values;
  alternatifler: Values[];
  /** "Fark etmez" denen sorular ve elle yıl seçimi: taslakla kaydedilir, dönünce aynen gelir */
  sihirbaz?: SihirbazDurumu;
}
interface Iletisim {
  phoneVisible: boolean;
  whatsappVisible: boolean;
  nameMode: 'tam' | 'kisa';
}
interface Taslak {
  id: string;
  status: string;
  step: number;
  category: { slug: string; name: string };
  data: Veri;
  contact: Iletisim;
  headline: string | null;
  schema: { fields: CategoryField[]; rules: CategoryRules } | null;
  hesap: { id: string; ad: string } | null;
  /** Talep asistanı bu kişi için açık mı (Karar 42) */
  asistan?: boolean;
  /** Garajdan takasa konan araç (Karar 62) */
  takas?: { aracId: string; nakit: number | null } | null;
}
interface Haklar {
  ucretsizTalep: boolean;
  talep: number;
  telefonMaske: string | null;
  /** Galeri adına talepte galerinin adı (paketin talep hakkı) */
  galeri: string | null;
}

/** Hazır boya ve hasar seçimleri (SihirbazMobilAkis, 4. adım) */
const HAZIR = [
  {
    key: 'orijinal',
    ad: 'Boyasız ve değişensiz olsun',
    alt: 'Tüm parçalar orijinal; tramer kaydı en fazla 25.000 TL.',
  },
  { key: 'lokal', ad: 'Lokal boya olabilir, değişen olmasın', alt: 'En yaygın seçim.' },
  {
    key: 'farketmez',
    ad: 'Farketmez, ekspertizde bakarım',
    alt: 'Ağır hasar kaydı ve şasi işlemi yine kabul edilmez.',
  },
] as const;

const TRAMER_SINIRI = 25_000;
/**
 * Hazır seçim. Tramer alanı kategorinin yayındaki şemasına göre talepte ya da her alternatifte durur (eski şemalarda
 * alternatif alanı); değer alanın kapsamına yazılır, daha düşük bir tutar girildiyse o kalır.
 */
/** Tek elemanlı seçim dizisinin değeri */
const tekDeger = (x: unknown) => (Array.isArray(x) && x.length === 1 ? String(x[0]) : undefined);

function hazirUygula(k: string, veri: Veri, f: CategoryField[]): Veri {
  const a = { ...veri.alanlar };
  let alternatifler = veri.alternatifler;
  const tum = (s: string) => Object.fromEntries(PAINT_PARTS.map((p) => [p.key, s]));
  if (k === 'orijinal') {
    a.boya = { parts: tum('orijinal') };
    delete a.islemKabul;
    const tramer = f.find((x) => x.key === 'tramer');
    const sinirla = (v: unknown) => Math.min(typeof v === 'number' ? v : TRAMER_SINIRI, TRAMER_SINIRI);
    if (tramer?.scope === 'talep') a.tramer = sinirla(a.tramer);
    else if (tramer) alternatifler = alternatifler.map((x) => ({ ...x, tramer: sinirla(x.tramer) }));
  } else if (k === 'lokal') {
    a.boya = { parts: tum('lokal') };
    delete a.islemKabul;
  } else {
    a.boya = { parts: tum('degisen') };
    a.islemKabul = ['podye', 'airbag'];
  }
  return { alanlar: a, alternatifler };
}

/**
 * Değerleri şemadaki kapsamına göre süzer: talep alanı yalnızca `alanlar`da, alternatif alanı yalnızca alternatiflerde
 * kalır (sunucu başka yerdeki anahtarı reddeder). Eski sürümün yanlış yere yazdığı taslaklar böylece yayınlanabilir.
 */
function kapsamaUyar(veri: Veri, f: CategoryField[]): Veri {
  if (!f.length) return veri;
  const kapsam = new Map(f.map((x) => [x.key, x.scope]));
  const suz = (v: Values, s: string) =>
    Object.fromEntries(Object.entries(v).filter(([k]) => kapsam.get(k) === s));
  return {
    alanlar: suz(veri.alanlar, 'talep'),
    alternatifler: veri.alternatifler.map((x) => suz(x, 'alternatif')),
    ...(veri.sihirbaz ? { sihirbaz: veri.sihirbaz } : {}),
  };
}
function hazirOf(alanlar: Values) {
  const b = alanlar.boya as { parts: Record<string, string> } | undefined;
  if (!b) return null;
  const v = new Set(Object.values(b.parts));
  if (v.size !== 1) return null;
  const tek = [...v][0];
  if (tek === 'orijinal') return 'orijinal';
  if (tek === 'lokal' && !alanlar.islemKabul) return 'lokal';
  if (tek === 'degisen') return 'farketmez';
  return null;
}

/**
 * Talep oluşturma sihirbazı (tasarım: SihirbazMobilAkis, SihirbazMobil; Karar 04, 05, 21). Alanlar kategorinin
 * şemasından gelir; her değişiklik taslağa kaydedilir. Alternatifler web'deki gibi aynı aracın farklı kriterleridir
 * (Karar 05). Yayındaki talep "Düzenle" ile aynı ekranda açılır.
 */
export default function TalepOlustur() {
  const { durum, istek } = useOturum();
  const params = useLocalSearchParams<{ id?: string; hesap?: string }>();
  const kategoriler = useKategoriler();
  const [taslak, setTaslak] = useState<Taslak | null>(null);
  const [veri, setVeri] = useState<Veri>({ alanlar: {}, alternatifler: [{}] });
  const [iletisim, setIletisim] = useState<Iletisim>({
    phoneVisible: false,
    whatsappVisible: false,
    nameMode: 'tam',
  });
  const [baslik, setBaslik] = useState('');
  const [adim, setAdim] = useState<AdimKey>('kategori');
  const [islem, setIslem] = useState<'al' | 'kirala'>('al');
  const [grup, setGrup] = useState<string | null>(null);
  const [alt, setAlt] = useState(0);
  const [parca, setParca] = useState(false);
  const [uyari, setUyari] = useState<string | null>(null);
  const [hatalar, setHatalar] = useState<{ path: string; message: string }[]>([]);
  const [haklar, setHaklar] = useState<Haklar | null>(null);
  // Galeri adına talep (Karar 12.2, 20): sahip ya da yönetici olduğu galeriler
  const [galeriler, setGaleriler] = useState<{ accountId: string; ad: string }[]>([]);
  const [hesap, setHesap] = useState<string | null>(params.hesap ?? null);
  const [busy, setBusy] = useState(false);
  // Takaslı talep (Karar 62): garajdan doğrulanmış araç ve üstüne nakit; anahtar kapalıysa eski "Takas" alanı
  const garajAcik = useGarajAcik();
  const [takasArac, setTakasArac] = useState<TakasSecim>(BOS_TAKAS);
  const takasIlk = useRef<string | null>(null);
  const takasAdaylari = useTakasAdaylari(garajAcik);
  const kirli = useRef(false);
  const kaydirma = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (durum === 'misafir') router.replace('/giris');
  }, [durum]);

  const yukle = useCallback(
    async (id: string) => {
      const t = await istek<Taslak>(`/demands/${id}`);
      if (!['DRAFT', 'PUBLISHED', 'PASSIVE'].includes(t.status))
        return router.replace('/(sekmeler)/taleplerim');
      setTaslak(t);
      setTakasArac(
        t.takas ? { garaj: true, aracId: t.takas.aracId, nakit: t.takas.nakit, fiyat: null } : BOS_TAKAS,
      );
      takasIlk.current = t.takas?.aracId ?? null;
      const ilk = {
        alanlar: t.data?.alanlar ?? {},
        alternatifler: t.data?.alternatifler?.length ? t.data.alternatifler : [{}],
        ...(t.data?.sihirbaz ? { sihirbaz: t.data.sihirbaz } : {}),
      };
      const uyan = kapsamaUyar(ilk, t.schema?.fields ?? []);
      // Yanlış yerde kalmış değer temizlendiyse taslak düzeltilmiş haliyle yeniden kaydedilir
      if (t.status === 'DRAFT' && JSON.stringify(uyan) !== JSON.stringify(ilk)) kirli.current = true;
      setVeri(uyan);
      setIletisim(t.contact);
      setBaslik(t.headline ?? '');
      setIslem(t.category.slug === 'kiralik' ? 'kirala' : 'al');
      setAdim(
        t.status === 'DRAFT'
          ? (ADIMLAR[Math.max(1, Math.min(5, t.step - 1))]?.[0] ?? 'ana_arac')
          : 'ana_arac',
      );
    },
    [istek],
  );

  useEffect(() => {
    if (durum !== 'uye') return;
    istek<{ accountId: string; ad: string; rol: string; durum: string }[]>('/gallery/mine')
      .then((g) => setGaleriler(g.filter((x) => x.rol !== 'SALES' && x.durum === 'ACTIVE')))
      .catch(() => undefined);
    if (params.id) yukle(params.id).catch((e: Error) => setUyari(e.message));
  }, [durum, istek, params.id, yukle]);

  // Haklar seçili hesaba göre: taslak açıldıysa taslağın hesabı, değilse "Kimin adına" seçimi
  const etkinHesap = taslak ? (taslak.hesap?.id ?? null) : hesap;
  useEffect(() => {
    if (durum !== 'uye') return;
    istek<Haklar>(`/demands/rights${etkinHesap ? `?hesap=${etkinHesap}` : ''}`)
      .then(setHaklar)
      .catch(() => setHaklar(null));
  }, [durum, istek, etkinHesap]);

  const duzenle = Boolean(taslak && taslak.status !== 'DRAFT');
  const alanlar = taslak?.schema?.fields ?? [];
  const adimAlanlari = (k: AdimKey) => alanlar.filter((f) => f.step === k);
  const gorunen = ADIMLAR.filter(
    ([k]) =>
      !taslak?.schema ||
      ['kategori', 'kriterler', 'konum_iletisim', 'onizleme'].includes(k) ||
      adimAlanlari(k).length > 0,
  );
  const sira = Math.max(
    0,
    gorunen.findIndex(([k]) => k === adim),
  );
  const tanim = ADIMLAR.find(([k]) => k === adim) ?? ADIMLAR[0];

  // Taslak her değişiklikten 700 ms sonra kaydedilir (Karar 21); yayındaki talep yalnızca "Kaydet"le
  useEffect(() => {
    if (!taslak || !kirli.current || duzenle) return;
    const t = setTimeout(() => {
      kirli.current = false;
      istek(`/demands/${taslak.id}`, {
        method: 'PATCH',
        body: {
          data: veri,
          contact: iletisim,
          headline: baslik.trim().length >= 5 ? baslik.trim() : null,
          step: ADIMLAR.findIndex(([k]) => k === adim) + 1,
        },
      }).catch(() => undefined);
    }, 700);
    return () => clearTimeout(t);
  }, [taslak, veri, iletisim, baslik, adim, duzenle, istek]);

  const degistir = (fn: (v: Veri) => Veri) => {
    kirli.current = true;
    setVeri((v) => fn(v));
  };
  const yaz = (f: CategoryField) => (v: unknown) =>
    degistir((d) => {
      if (f.scope === 'talep') {
        const a = { ...d.alanlar };
        if (v === undefined) delete a[f.key];
        else a[f.key] = v;
        return { ...d, alanlar: a };
      }
      return {
        ...d,
        alternatifler: d.alternatifler.map((x, n) => {
          if (n !== alt) return x;
          const y = { ...x };
          if (v === undefined) delete y[f.key];
          else y[f.key] = v;
          return y;
        }),
      };
    });
  /**
   * Yeni alternatif bir öncekinin kopyasıyla başlar; değişeni düzeltmek yeterli. Katalogdan seçilen araç (yıl, yakıt,
   * kasa, motor, versiyon, araç) boş gelir: alternatifin farkı genellikle odur (web ile aynı).
   */
  const alternatifEkle = () => {
    degistir((d) => {
      const kopya = { ...(d.alternatifler[alt] ?? {}) };
      for (const x of ['yil', 'yakit', 'kasa', 'motor', 'paket', 'arac', 'vites', 'kasaTipi'])
        delete kopya[x];
      return { ...d, alternatifler: [...d.alternatifler, kopya] };
    });
    setAlt(veri.alternatifler.length);
  };
  /**
   * Katalog seçicisinin yazdığı: marka ve model talebin katalog alanına, diğer sütunlar alternatife; "Fark etmez"
   * denenler sihirbaz durumuna. Marka ya da model değişince diğer alternatiflerin araç seçimi silinir.
   */
  const katalogAlani = alanlar.find((f) => f.type === 'catalog');
  const secimYaz = (i: number, s: KatalogSecimi, ek: SecimEki) =>
    degistir((d) => {
      if (!katalogAlani) return d;
      const once = d.alanlar[katalogAlani.key] as KatalogDegeri | undefined;
      const yeni: KatalogDegeri | undefined = s.marka
        ? { make: s.marka, ...(s.model ? { series: s.model } : {}) }
        : undefined;
      const aracDegisti = once?.make !== yeni?.make || once?.series !== yeni?.series;
      const alanlarY = { ...d.alanlar };
      if (yeni) alanlarY[katalogAlani.key] = yeni;
      else delete alanlarY[katalogAlani.key];
      let sihirbaz = d.sihirbaz;
      const alternatifler = d.alternatifler.map((x, n) => {
        if (n === i) {
          const r = secimiAlternatifeYaz(x, s, ek);
          sihirbaz = katalogGecilenYaz(sihirbaz, n, r.gecilen);
          return r.alternatif;
        }
        if (!aracDegisti) return x;
        sihirbaz = katalogGecilenYaz(sihirbaz, n, []);
        return secimiAlternatifeYaz(x, {}).alternatif;
      });
      return { ...d, alanlar: alanlarY, alternatifler, ...(sihirbaz ? { sihirbaz } : {}) };
    });
  const deger = (f: CategoryField) =>
    f.scope === 'talep' ? veri.alanlar[f.key] : veri.alternatifler[alt]?.[f.key];
  const gorunur = (f: CategoryField) => {
    if (!f.when) return true;
    const v = { ...veri.alanlar, ...(veri.alternatifler[alt] ?? {}) }[f.when.field];
    if (Array.isArray(v)) return v.some((x) => f.when?.in.includes(String(x)));
    if (typeof v === 'boolean') return f.when.in.includes(v ? 'evet' : 'hayir');
    return v !== undefined && f.when.in.includes(String(v));
  };
  const hataOf = (f: CategoryField) =>
    hatalar.find(
      (h) => h.path.startsWith(`alanlar.${f.key}`) || h.path.startsWith(`alternatifler.${alt}.${f.key}`),
    )?.message;

  function git(k: AdimKey) {
    if (k !== 'kategori' && !taslak) return;
    kirli.current = true;
    setAdim(k);
    kaydirma.current?.scrollTo({ y: 0, animated: false });
  }

  /** Bir adımın eksikleri: şemanın zorunlu alanları ve garajdan takasta araç ile fiyat (web ile aynı) */
  function adimEksikleri(k: AdimKey): { path: string; message: string }[] {
    if (!taslak?.schema) return [];
    let h = adimHatalari(taslak.schema, veri, k, katalogVar !== false);
    if (k === 'konum_iletisim' && garajModu) {
      h = h.filter((x) => !/^alternatifler\.\d+\.butce/.test(x.path));
      if (!takasToplami(takasArac, takasAdaylari))
        h.push({
          path: 'alternatifler.0.butce',
          message: !takasAdaylari?.some((a) => a.dogrulandi)
            ? 'Garajınızda takasa verebileceğiniz doğrulanmış araç yok. Garajınıza araç ekleyebilir ya da başka bir takas seçeneği seçebilirsiniz.'
            : takasArac.aracId
              ? 'Takas aracınız için beklediğiniz fiyatı yazın'
              : 'Garajınızdan takasa vereceğiniz aracı seçin',
        });
    }
    return h;
  }

  /**
   * İleri gitmeden önce aradaki adımların eksikleri denetlenir (sahip kuralı, 15 Aralık 2026: zorunlu bilgi eksikken
   * sonraki adıma geçilmez). Eksik varsa o adımda kalınır, alanların altında yazılır. Geri gitmek serbest.
   */
  function ilerle(hedef: AdimKey) {
    const i = gorunen.findIndex(([k]) => k === adim);
    const j = gorunen.findIndex(([k]) => k === hedef);
    if (taslak && i >= 0 && j > i) {
      for (const [k] of gorunen.slice(i, j)) {
        const h = adimEksikleri(k);
        if (!h.length) continue;
        setHatalar(h);
        setUyari('Devam etmek için işaretli bilgileri tamamlayın.');
        adimDenetimi.current = true;
        const ilk = h[0]?.path.split('.') ?? [];
        if (ilk[0] === 'alternatifler') setAlt(Number(ilk[1]) || 0);
        if (k !== adim) setAdim(k);
        kaydirma.current?.scrollTo({ y: 0, animated: true });
        return;
      }
    }
    adimDenetimi.current = false;
    setHatalar([]);
    setUyari(null);
    git(hedef);
  }

  // Eksikler yazıldıktan sonra kullanıcı doldurdukça liste güncellenir; hepsi tamamlanınca uyarı kalkar
  const adimDenetimi = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: adimEksikleri her çizimde yeniden kurulur; tetikleyen veri burada
  useEffect(() => {
    if (!adimDenetimi.current) return;
    const h = adimEksikleri(adim);
    setHatalar(h);
    if (!h.length) {
      adimDenetimi.current = false;
      setUyari(null);
    }
  }, [veri, takasArac, takasAdaylari, adim]);

  async function kategoriSec(slug: string, segment?: string) {
    setUyari(null);
    if (duzenle) return setUyari('Yayındaki talebin kategorisi değiştirilemez.');
    if (taslak?.category.slug === slug) return git('ana_arac');
    setBusy(true);
    try {
      const t = taslak
        ? await istek<{ id: string }>(`/demands/${taslak.id}`, {
            method: 'PATCH',
            body: { kategori: slug, step: 2 },
          })
        : await istek<{ id: string }>('/demands', {
            method: 'POST',
            body: { kategori: slug, ...(hesap ? { hesap } : {}) },
          });
      router.setParams({ id: t.id });
      await yukle(t.id);
      if (segment) {
        kirli.current = true;
        setVeri((d) => ({
          ...d,
          alternatifler: d.alternatifler.map((x, i) => (i === 0 ? { ...x, segment: [segment] } : x)),
        }));
      }
      setAdim('ana_arac');
    } catch (e) {
      setUyari((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function bitir(cik = false) {
    if (!taslak) return router.back();
    setUyari(null);
    setHatalar([]);
    // Garajdan takasta bütçe sorulmaz: araç seçilmeli ve beklenen fiyatı bilinmeli (iç bütçe = fiyat + nakit)
    if (!cik && garajModu && !takasToplami(takasArac, takasAdaylari)) {
      setHatalar([
        {
          path: 'alternatifler.0.butce',
          message: takasArac.aracId
            ? 'Takas aracınız için beklediğiniz fiyatı yazın'
            : 'Garajınızdan takasa vereceğiniz aracı seçin',
        },
      ]);
      setAdim('konum_iletisim');
      return;
    }
    setBusy(true);
    try {
      await istek(`/demands/${taslak.id}`, {
        method: 'PATCH',
        body: {
          data: veri,
          contact: iletisim,
          headline: baslik.trim().length >= 5 ? baslik.trim() : null,
          step: ADIMLAR.findIndex(([k]) => k === adim) + 1,
        },
      });
      // Takas aracı yayından önce talebe konur (arama dizini yayında onu da yazar)
      const takasId = garajModu ? takasArac.aracId : null;
      if (garajAcik && !taslak.hesap && (takasId || takasIlk.current)) {
        await istek(`/garaj/takas/${taslak.id}`, {
          method: 'PUT',
          body: {
            aracId: takasId,
            nakit: takasId ? takasArac.nakit : null,
            fiyat: takasId ? takasArac.fiyat : null,
          },
        });
        takasIlk.current = takasId;
      }
      kirli.current = false;
      if (cik || duzenle) return router.replace('/(sekmeler)/taleplerim');
      await istek(`/demands/${taslak.id}/publish`, { method: 'POST' });
      router.replace('/(sekmeler)/taleplerim');
    } catch (e) {
      const h = e as IstekHatasi;
      if (h.body?.issues?.length) {
        setHatalar(h.body.issues);
        const p = h.body.issues[0]?.path.split('.') ?? [];
        const key = p[0] === 'alanlar' ? p[1] : p[2];
        if (p[0] === 'alternatifler') setAlt(Number(p[1]) || 0);
        const f = alanlar.find((x) => x.key === key);
        if (f) setAdim(f.step);
      }
      setUyari(h.message);
    } finally {
      setBusy(false);
    }
  }

  const katUst =
    kategoriler.find((c) => c.children.some((x) => x.slug === taslak?.category.slug))?.slug ?? null;
  const katalogKat = taslak
    ? katalogKategorisi(taslak.category.slug, katUst, veri.alanlar.aracTuru)
    : undefined;
  const aciklamaAlani = alanlar.find((f) => f.key === 'aciklama');
  const katalogVar = useKatalogVar(katalogAlani ? katalogKat : undefined);
  const katalogDeg = katalogAlani ? (veri.alanlar[katalogAlani.key] as KatalogDegeri | undefined) : undefined;
  const anaHata =
    (katalogAlani && hataOf(katalogAlani)) ||
    hatalar.find((h) => h.path.startsWith('alternatifler.0.yil'))?.message;
  const acik = new Set(kategoriler.flatMap((c) => [c.slug, ...c.children.map((x) => x.slug)]));

  // Konum ve iletişim adımında açıklamanın altında önce takas, sonra bütçe (sahip kuralı, 7 Aralık 2026; Takas.dc.html).
  // "Garajımdan araç vereceğim"de bütçe sorulmaz: iç bütçe aracın beklenen fiyatı + nakit. Garaj anahtarı kapalıyken ya
  // da galeri adına talepte şemadaki "Takas" (evet/hayır) alanı ve bütçe.
  const takasAlani = alanlar.find((f) => f.key === 'takas');
  const butceAlani = alanlar.find((f) => f.key === 'butce');
  const takasGarajli = Boolean(garajAcik && taslak && !taslak.hesap && takasAlani);
  const garajModu = takasGarajli && takasArac.garaj;
  const butceHatasi = hatalar.find((h) => /^alternatifler\.\d+\.butce/.test(h.path))?.message;
  /** Bütün alternatiflere aynı bütçe (bütçe bir kez sorulur) */
  const butceYaz = (v: unknown) =>
    degistir((d) => ({
      ...d,
      alternatifler: d.alternatifler.map((x) => {
        const y = { ...x };
        if (v === undefined) delete y.butce;
        else y.butce = v;
        return y;
      }),
    }));
  const odemeBolumu = (
    <>
      {takasGarajli && takasAlani && gorunur(takasAlani) ? (
        <TakasSecimi
          deger={deger(takasAlani) as boolean | undefined}
          secim={takasArac}
          adaylar={takasAdaylari}
          hata={garajModu ? butceHatasi : undefined}
          onDegis={(v, sc) => {
            yaz(takasAlani)(v);
            kirli.current = true;
            setTakasArac(sc);
            const toplam = takasToplami(sc, takasAdaylari);
            if (sc.garaj && toplam) butceYaz({ max: toplam });
          }}
        />
      ) : null}
      {butceAlani && !garajModu ? (
        <View style={takasGarajli ? { marginTop: 16 } : undefined}>
          <Alan f={butceAlani} value={veri.alternatifler[0]?.butce} onChange={butceYaz} hata={butceHatasi} />
        </View>
      ) : null}
    </>
  );
  const kart = (children: ReactNode, key?: string) => (
    <View key={key} style={{ ...kartStil, marginBottom: 10 }}>
      {children}
    </View>
  );
  const ileri = adim === 'onizleme';
  const yayinlanamaz = ileri && !duzenle && (!haklar || haklar.talep < 1);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={['top', 'bottom']}>
      <SihirbazTanitimi
        adim={adim}
        sira={sira + 1}
        toplam={gorunen.length}
        acik={adim === 'kategori' || Boolean(taslak)}
      />
      <View
        style={{
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          paddingTop: 10,
          paddingHorizontal: 12,
          paddingBottom: 14,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Geri"
            onPress={() => (sira > 0 ? git(gorunen[sira - 1]?.[0] ?? 'kategori') : router.back())}
            style={{
              width: 44,
              height: 44,
              borderRadius: butonOran(12),
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ikon d="geri" />
          </Pressable>
          <T style={{ fontSize: 14, fontWeight: '600' }}>{duzenle ? 'Talebi düzenle' : 'Talep oluştur'}</T>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => bitir(true)}
            style={{ paddingVertical: 12, paddingHorizontal: 6 }}
          >
            <T style={{ color: colors.link, fontWeight: '500', fontSize: 13 }}>Kaydet</T>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 4, marginTop: 6 }}>
          {gorunen.map(([key], i) => (
            <View
              key={key}
              style={{
                flex: 1,
                height: 5,
                borderRadius: Math.min(radii.etiket, 3),
                backgroundColor: i <= sira ? colors.blue : colors.line,
              }}
            />
          ))}
        </View>
      </View>

      <ScrollView
        ref={kaydirma}
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ padding: 16, paddingTop: 18, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <T style={{ fontSize: 12, fontWeight: '500', color: colors.link }}>
          Adım {sira + 1} / {gorunen.length} ·{' '}
          {adim === 'kriterler' || adim === 'boya_hasar'
            ? `${tanim[1]}${veri.alternatifler.length > 1 && adim === 'kriterler' ? ` · Alternatif ${alt + 1}` : ''}`
            : tanim[1]}
        </T>
        <T
          accessibilityRole="header"
          style={{ marginTop: 4, marginBottom: 6, fontSize: 18, fontWeight: '700', lineHeight: 22 }}
        >
          {tanim[2]}
        </T>
        <T style={{ marginBottom: 16, fontSize: 12.5, color: colors.muted }}>{tanim[3]}</T>

        {uyari ? (
          <View
            accessibilityRole="alert"
            style={{
              marginBottom: 14,
              backgroundColor: '#FDECEC',
              borderRadius: butonOran(12),
              padding: 12,
            }}
          >
            <T style={{ color: '#A3271F', fontWeight: '500', fontSize: 12.5 }}>{uyari}</T>
            {hatalar.slice(0, 5).map((h) => (
              <T key={h.path} style={{ color: '#A3271F', fontSize: 12, marginTop: 2 }}>
                • {h.message}
              </T>
            ))}
          </View>
        ) : null}

        {adim === 'kategori' ? (
          <>
            {galeriler.length && (!taslak || taslak.hesap) ? (
              <View style={{ marginBottom: 14 }}>
                <T style={{ fontSize: 13, fontWeight: '500', marginBottom: 8 }}>Kimin adına?</T>
                <View
                  accessibilityRole="radiogroup"
                  style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
                >
                  {[{ accountId: null as string | null, ad: 'Kendi adıma' }, ...galeriler].map((g) => {
                    const on = etkinHesap === g.accountId;
                    return (
                      <Pressable
                        key={g.accountId ?? 'ben'}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on, disabled: !!taslak }}
                        disabled={!!taslak}
                        onPress={() => setHesap(g.accountId)}
                        style={{
                          borderWidth: on ? 2 : 1,
                          borderColor: on ? colors.blue : colors.line,
                          backgroundColor: on ? '#EEF3FF' : colors.surface,
                          borderRadius: radii.etiket,
                          paddingVertical: on ? 8 : 9,
                          paddingHorizontal: on ? 13 : 14,
                        }}
                      >
                        <T style={{ fontSize: 13, fontWeight: '500' }}>
                          {g.accountId ? `${g.ad} adına` : g.ad}
                        </T>
                      </Pressable>
                    );
                  })}
                </View>
                <T style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>
                  {taslak
                    ? 'Taslak açıldıktan sonra hesap değişmez.'
                    : 'Galeri adına talepte galeri paketinin talep hakkı kullanılır, alıcı olarak galerinin adı görünür.'}
                </T>
              </View>
            ) : null}
            {acik.has('kiralik') ? (
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="İşlem"
                style={{
                  flexDirection: 'row',
                  gap: 6,
                  backgroundColor: '#E9ECF4',
                  borderRadius: radii.buton,
                  padding: 4,
                }}
              >
                {(
                  [
                    ['al', 'Satın almak'],
                    ['kirala', 'Kiralamak'],
                  ] as const
                ).map(([key, ad]) => (
                  <Pressable
                    key={key}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: islem === key }}
                    onPress={() => {
                      setIslem(key);
                      setGrup(null);
                    }}
                    style={{
                      flex: 1,
                      borderRadius: butonOran(11),
                      paddingVertical: 11,
                      alignItems: 'center',
                      backgroundColor: islem === key ? colors.surface : 'transparent',
                    }}
                  >
                    <T style={{ fontSize: 13, fontWeight: '500' }}>{ad}</T>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              {(islem === 'al'
                ? ALIM.filter((x) => x.slug.some((s) => acik.has(s)))
                : acik.has('kiralik')
                  ? KIRALAMA
                  : []
              ).map((x, i) => {
                const slugs = 'slug' in x ? (x.slug as string[]) : ['kiralik'];
                const on =
                  grup === x.ad ||
                  (!grup &&
                    taslak !== null &&
                    slugs.includes(taslak.category.slug) &&
                    (islem === 'al' || i === 0));
                return (
                  <Pressable
                    key={x.ad}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    disabled={busy}
                    onPress={() => {
                      if (islem === 'kirala')
                        return kategoriSec('kiralik', (x as { segment?: string }).segment);
                      const liste = slugs.flatMap((s) => {
                        const c = kategoriler.find((y) => y.slug === s);
                        return c?.children.length ? c.children.map((y) => y.slug) : [s];
                      });
                      if (liste.length > 1) setGrup(x.ad);
                      else if (liste[0]) kategoriSec(liste[0]);
                    }}
                    style={{
                      width: '48.8%',
                      borderWidth: on ? 2 : 1,
                      borderColor: on ? colors.blue : colors.line,
                      backgroundColor: on ? '#F5F8FF' : colors.surface,
                      borderRadius: kartOran(16),
                      paddingVertical: on ? 13 : 14,
                      paddingHorizontal: on ? 11 : 12,
                    }}
                  >
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: butonOran(11),
                        backgroundColor: TINTS[i % TINTS.length],
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <View
                        style={{
                          width: 13,
                          height: 13,
                          borderRadius: 7,
                          backgroundColor: DOTS[i % DOTS.length],
                        }}
                      />
                    </View>
                    <T style={{ fontSize: 13.5, fontWeight: '500', marginTop: 10 }}>{x.ad}</T>
                    <T style={{ fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 16 }}>{x.alt}</T>
                  </Pressable>
                );
              })}
            </View>
            {grup ? (
              <View style={{ ...kartStil, marginTop: 14 }}>
                <T style={{ fontSize: 13, fontWeight: '500', marginBottom: 8 }}>{grup} · alt kategori</T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(ALIM.find((x) => x.ad === grup)?.slug ?? [])
                    .flatMap((s) => {
                      const c = kategoriler.find((y) => y.slug === s);
                      return c ? (c.children.length ? c.children : [c]) : [];
                    })
                    .map((c) => (
                      <Cip
                        key={c.slug}
                        tur="tek"
                        on={taslak?.category.slug === c.slug}
                        onPress={() => kategoriSec(c.slug)}
                      >
                        {c.name}
                      </Cip>
                    ))}
                </View>
              </View>
            ) : null}
          </>
        ) : null}

        {adim === 'ana_arac' && taslak ? (
          <>
            {taslak.asistan && !duzenle ? (
              <Asistan
                doldur={async (metin) => {
                  const r = await istek<AsistanSonucu>(`/demands/${taslak.id}/asistan`, {
                    method: 'POST',
                    body: { metin },
                  });
                  kirli.current = false;
                  await yukle(taslak.id);
                  return r;
                }}
              />
            ) : null}
            {adimAlanlari('ana_arac')
              .filter((f) => f.type !== 'catalog' && f.source !== 'katalog' && gorunur(f))
              .map((f) => kart(<Alan f={f} value={deger(f)} onChange={yaz(f)} hata={hataOf(f)} />, f.key))}
            {katalogAlani && katalogKat
              ? kart(
                  <>
                    {katalogVar === null ? (
                      <T style={{ fontSize: 12.5, color: colors.muted }}>Yükleniyor…</T>
                    ) : katalogVar ? (
                      <KatalogSecici
                        kategori={katalogKat}
                        secim={alternatiftenSecim(
                          katalogDeg,
                          veri.alternatifler[0] ?? {},
                          veri.sihirbaz?.gecilen?.[0],
                        )}
                        onChange={(s, ek) => secimYaz(0, s, ek)}
                      />
                    ) : (
                      <ElleMarkaModel v={katalogDeg} set={yaz(katalogAlani)} />
                    )}
                    {anaHata ? (
                      <T style={{ color: '#A3271F', fontWeight: '500', fontSize: 12, marginTop: 6 }}>
                        {anaHata}
                      </T>
                    ) : null}
                    {katalogVar ? (
                      <T style={{ fontSize: 12, color: colors.muted, marginTop: 10, lineHeight: 16.5 }}>
                        Marka, model ve yıl zorunlu; diğerlerinde "Fark etmez" diyebilirsiniz. Başka yıl,
                        motor ya da versiyon da olur diyorsanız sonraki adımda alternatif ekleyebilirsiniz.
                      </T>
                    ) : null}
                  </>,
                  'katalog',
                )
              : null}
          </>
        ) : null}

        {adim === 'kriterler' && taslak ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginBottom: 12 }}
              contentContainerStyle={{ gap: 6 }}
            >
              {veri.alternatifler.map((_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: alternatiflerin kimliği sırasıdır
                <Cip key={i} on={alt === i} onPress={() => setAlt(i)}>
                  {`Alternatif ${i + 1}`}
                </Cip>
              ))}
              {veri.alternatifler.length < MAX_ALTERNATIVES ? (
                <Cip on={false} onPress={alternatifEkle}>
                  + Alternatif ekle
                </Cip>
              ) : null}
              {alt > 0 ? (
                <Cip
                  on={false}
                  onPress={() => {
                    degistir((d) => ({
                      ...d,
                      alternatifler: d.alternatifler.filter((_, n) => n !== alt),
                      sihirbaz: sihirbazAltSil(d.sihirbaz, alt),
                    }));
                    setAlt(alt - 1);
                  }}
                >
                  Bu alternatifi kaldır
                </Cip>
              ) : null}
            </ScrollView>
            <Kriterler
              key={alt}
              alanlar={adimAlanlari('kriterler')}
              a={veri.alternatifler[alt] ?? {}}
              alt={alt}
              durum={veri.sihirbaz}
              durumYaz={(fn) => degistir((d) => ({ ...d, sihirbaz: fn(d.sihirbaz) }))}
              kategori={katalogKat}
              katalogVar={katalogVar}
              v={katalogDeg}
              secimYaz={secimYaz}
              deger={deger}
              yaz={yaz}
              gorunur={gorunur}
              hataOf={hataOf}
            />
          </>
        ) : null}

        {adim === 'boya_hasar' && taslak ? (
          <>
            {alanlar.some((f) => f.type === 'paint') ? (
              <>
                <View style={{ gap: 8 }}>
                  {HAZIR.map((h) => {
                    const on = hazirOf(veri.alanlar) === h.key;
                    return (
                      <Pressable
                        key={h.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => degistir((d) => hazirUygula(h.key, d, alanlar))}
                        style={{
                          borderWidth: on ? 2 : 1,
                          borderColor: on ? colors.blue : colors.line,
                          backgroundColor: on ? '#F5F8FF' : colors.surface,
                          borderRadius: kartOran(16),
                          padding: on ? 13 : 14,
                        }}
                      >
                        <T style={{ fontSize: 14, fontWeight: '600' }}>{h.ad}</T>
                        <T style={{ fontSize: 12, color: colors.muted, marginTop: 3 }}>{h.alt}</T>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setParca(!parca)}
                  style={{
                    ...kartStil,
                    marginTop: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 14, fontWeight: '600' }}>Parça parça belirle</T>
                    <T style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>
                      13 parçalı boya ve değişen şeması
                    </T>
                  </View>
                  <T style={{ fontSize: 16, color: colors.muted }}>{parca ? '▴' : '▸'}</T>
                </Pressable>
                {parca ? (
                  <View style={{ marginTop: 12 }}>
                    <ParcaSecimi
                      value={
                        veri.alanlar.boya as { limit?: number; parts: Record<string, string> } | undefined
                      }
                      onChange={(v) => yaz(alanlar.find((f) => f.type === 'paint') as CategoryField)(v)}
                    />
                  </View>
                ) : null}
              </>
            ) : null}
            {adimAlanlari('boya_hasar')
              .filter((f) => f.type !== 'paint' && gorunur(f))
              .map((f) => (
                <View key={f.key} style={{ marginTop: 12 }}>
                  {f.key === 'islemKabul'
                    ? kart(
                        <>
                          <T style={{ fontSize: 13, fontWeight: '500', marginBottom: 8 }}>
                            Hasar geçmişi · kabul ettikleriniz
                          </T>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                            {(f.options ?? []).map((o) => {
                              const kabul = (veri.alanlar.islemKabul as string[] | undefined) ?? [];
                              return (
                                <Cip
                                  key={o.value}
                                  tur="coklu"
                                  on={kabul.includes(o.value)}
                                  onPress={() => {
                                    const next = kabul.includes(o.value)
                                      ? kabul.filter((x) => x !== o.value)
                                      : [...kabul, o.value];
                                    yaz(f)(next.length ? next : undefined);
                                  }}
                                >
                                  {o.label}
                                </Cip>
                              );
                            })}
                          </View>
                          <T style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>
                            Seçmedikleriniz kabul edilmez.
                          </T>
                        </>,
                      )
                    : kart(<Alan f={f} value={deger(f)} onChange={yaz(f)} hata={hataOf(f)} />)}
                </View>
              ))}
          </>
        ) : null}

        {adim === 'konum_iletisim' && taslak ? (
          <>
            {kart(
              <>
                <Konum
                  value={veri.alanlar.konum}
                  onChange={yaz(alanlar.find((f) => f.key === 'konum') as CategoryField)}
                />
                {hataOf(alanlar.find((f) => f.key === 'konum') as CategoryField) ? (
                  <T style={{ color: '#A3271F', fontWeight: '500', fontSize: 12, marginTop: 6 }}>
                    {hataOf(alanlar.find((f) => f.key === 'konum') as CategoryField)}
                  </T>
                ) : null}
                <T style={{ fontSize: 12.5, fontWeight: '500', marginTop: 14, marginBottom: 6 }}>
                  Talep başlığı
                </T>
                <TInput
                  accessibilityLabel="Talep başlığı"
                  maxLength={120}
                  value={baslik}
                  placeholder={taslak.category.name}
                  onChangeText={(s) => {
                    kirli.current = true;
                    setBaslik(s);
                  }}
                  style={girdiStil}
                />
                {/* Biçimli açıklama (sahip isteği, 17 Kasım 2026): araç çubuğu ve talep sayfası önizlemesi */}
                {aciklamaAlani ? (
                  <View style={{ marginTop: 14 }}>
                    <AciklamaEditoru
                      etiket={aciklamaAlani.label}
                      value={veri.alanlar.aciklama as string | undefined}
                      onChange={yaz(aciklamaAlani)}
                      hata={hataOf(aciklamaAlani)}
                    />
                  </View>
                ) : null}
              </>,
              'konum',
            )}
            {butceAlani || takasGarajli ? kart(odemeBolumu, 'odeme') : null}
            {alanlar
              .filter(
                (f) =>
                  f.step === 'konum_iletisim' &&
                  !['konum', 'aciklama', 'butce'].includes(f.key) &&
                  !(f.key === 'takas' && takasGarajli) &&
                  gorunur(f),
              )
              .map((f) => kart(<Alan f={f} value={deger(f)} onChange={yaz(f)} hata={hataOf(f)} />, f.key))}
            <T style={{ fontSize: 14, fontWeight: '600', marginTop: 10, marginBottom: 8 }}>
              Satıcılar size nasıl ulaşsın?
            </T>
            <View style={{ ...kartStil, padding: 0 }}>
              {[
                {
                  ad: 'Uygulama içi mesaj',
                  alt: 'Her talepte açık; satıcılar tek ilk mesaj atabilir.',
                  sag: (
                    <T
                      style={{
                        fontSize: 12,
                        fontWeight: '500',
                        color: '#11683F',
                        backgroundColor: '#E7FAF0',
                        paddingVertical: 4,
                        paddingHorizontal: 9,
                        borderRadius: radii.etiket,
                      }}
                    >
                      Her zaman açık
                    </T>
                  ),
                },
                {
                  ad: 'Telefon numaramı göster',
                  alt: `${haklar?.telefonMaske ?? 'Numaranız'} · talep sayfasında giriş yapmış kullanıcılara görünür.`,
                  sag: (
                    <Anahtar
                      label="Telefon numaramı göster"
                      on={iletisim.phoneVisible}
                      onPress={() => {
                        kirli.current = true;
                        setIletisim((c) => ({
                          ...c,
                          phoneVisible: !c.phoneVisible,
                          whatsappVisible: c.phoneVisible ? false : c.whatsappVisible,
                        }));
                      }}
                    />
                  ),
                },
                {
                  ad: 'WhatsApp’tan yazılabilsin',
                  alt: iletisim.phoneVisible
                    ? 'Numaranız açık olduğu için kullanılabilir.'
                    : 'Önce telefon numaranızı göstermeniz gerekiyor.',
                  sag: (
                    <Anahtar
                      label="WhatsApp’tan yazılabilsin"
                      on={iletisim.whatsappVisible}
                      disabled={!iletisim.phoneVisible}
                      onPress={() => {
                        kirli.current = true;
                        setIletisim((c) => ({ ...c, whatsappVisible: c.phoneVisible && !c.whatsappVisible }));
                      }}
                    />
                  ),
                },
                {
                  ad: 'Adım kısaltılsın',
                  alt: 'Soyadınızın yalnızca baş harfi görünür (ör. Ayşe Y.).',
                  sag: (
                    <Anahtar
                      label="Adım kısaltılsın"
                      on={iletisim.nameMode === 'kisa'}
                      onPress={() => {
                        kirli.current = true;
                        setIletisim((c) => ({ ...c, nameMode: c.nameMode === 'kisa' ? 'tam' : 'kisa' }));
                      }}
                    />
                  ),
                },
              ].map((s, i) => (
                <View
                  key={s.ad}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: 14,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: '#EEF0F5',
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 13.5, fontWeight: '500' }}>{s.ad}</T>
                    <T style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{s.alt}</T>
                  </View>
                  {s.sag}
                </View>
              ))}
            </View>
          </>
        ) : null}

        {adim === 'onizleme' && taslak ? (
          <Onizleme
            taslak={taslak}
            veri={veri}
            baslik={baslik}
            iletisim={iletisim}
            haklar={duzenle ? null : haklar}
            duzenle={duzenle}
            katalogDeg={katalogDeg}
          />
        ) : null}
      </ScrollView>

      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          paddingTop: 12,
          paddingHorizontal: 16,
          paddingBottom: 12,
        }}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => (sira > 0 ? git(gorunen[sira - 1]?.[0] ?? 'kategori') : router.back())}
          style={{
            flex: 1,
            borderWidth: 1,
            borderColor: '#D5DAE5',
            borderRadius: radii.buton,
            paddingVertical: 14,
            alignItems: 'center',
          }}
        >
          <T style={{ fontSize: 14, fontWeight: '600' }}>Geri</T>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy || !taslak || yayinlanamaz}
          onPress={() => (ileri ? bitir() : ilerle(gorunen[sira + 1]?.[0] ?? 'onizleme'))}
          style={{
            flex: 2,
            backgroundColor: colors.blue,
            borderRadius: radii.buton,
            paddingVertical: 15,
            alignItems: 'center',
            opacity: busy || !taslak || yayinlanamaz ? 0.55 : 1,
          }}
        >
          <T style={{ color: colors.onBlue, fontSize: 14.5, fontWeight: '600' }}>
            {busy
              ? 'Kaydediliyor…'
              : !ileri
                ? 'Devam et'
                : duzenle
                  ? 'Değişiklikleri kaydet'
                  : haklar?.ucretsizTalep && !haklar.galeri
                    ? 'Ücretsiz yayınla'
                    : 'Yayınla'}
          </T>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** Kategorinin katalog dosyası yoksa marka ve model elle yazılır (sahip kararı, 14 Aralık 2026) */
function ElleMarkaModel({
  v,
  set,
}: {
  v: KatalogDegeri | undefined;
  set: (v: KatalogDegeri | undefined) => void;
}) {
  const yazilan = v?.elle ? v : undefined;
  const degis = (make: string, series: string) =>
    set(make.trim() ? { make, ...(series.trim() ? { series } : {}), elle: true } : undefined);
  const etiket = { fontSize: 13, fontWeight: '500', marginBottom: 6 } as const;
  return (
    <View style={{ gap: 12 }}>
      <View>
        <T style={etiket}>Marka</T>
        <TInput
          maxLength={60}
          value={yazilan?.make ?? ''}
          onChangeText={(x) => degis(x, yazilan?.series ?? '')}
          accessibilityLabel="Marka"
          style={girdiStil}
        />
      </View>
      <View>
        <T style={etiket}>Model</T>
        <TInput
          maxLength={80}
          value={yazilan?.series ?? ''}
          editable={Boolean(yazilan?.make)}
          onChangeText={(x) => degis(yazilan?.make ?? '', x)}
          accessibilityLabel="Model"
          style={{ ...girdiStil, opacity: yazilan?.make ? 1 : 0.5 }}
        />
      </View>
    </View>
  );
}

/**
 * 3. adım: alternatif başına kriterler, yukarıdan aşağı adım adım (sahip isteği, 17 Kasım 2026; web `Kriterler` ile
 * aynı kurallar). Katalogdan seçilen araç (yıl, yakıt, kasa, motor, versiyon, araç) seçiciyle; ilk alternatifinki
 * 2. adımda seçildi. Seçicinin belirlediği sorular (yıl, yakıt; araç seçildiyse vites, kasa seçildiyse kasa tipi)
 * burada tekrar sorulmaz; katalog kaynaklı alanlar hiç sorulmaz.
 */
function Kriterler({
  alanlar,
  a,
  alt,
  kategori,
  katalogVar,
  v,
  secimYaz,
  deger,
  yaz,
  gorunur,
  hataOf,
  durum,
  durumYaz,
}: {
  /** Taslaktaki sihirbaz durumu ("Fark etmez") */
  durum: SihirbazDurumu | undefined;
  durumYaz: (fn: (d: SihirbazDurumu | undefined) => SihirbazDurumu | undefined) => void;
  alanlar: CategoryField[];
  /** Seçili alternatifin değerleri */
  a: Values;
  alt: number;
  kategori: string | undefined;
  katalogVar: boolean | null;
  /** Talebin katalog değeri (marka ve model) */
  v: KatalogDegeri | undefined;
  secimYaz: (i: number, s: KatalogSecimi, ek: SecimEki) => void;
  deger: (f: CategoryField) => unknown;
  yaz: (f: CategoryField) => (v: unknown) => void;
  gorunur: (f: CategoryField) => boolean;
  hataOf: (f: CategoryField) => string | undefined;
}) {
  const gecilen = durum?.gecilen?.[alt] ?? [];
  const secim = alternatiftenSecim(v, a, gecilen);
  const secicili = Boolean(katalogVar && v && !v.elle && kategori);
  // Yılsız katalogda (yedek parça) seçim yılla değil markayla başlar
  const secimVar =
    kategori && YILSIZ_KATALOGLAR.includes(kategori) ? Boolean(secim.marka) : Boolean(secim.yil);
  const [secici, setSecici] = useState(!secimVar);
  const adlar = useKatalogAdlari(v, { motor: secim.motor, versiyon: secim.versiyon });
  const gec = (key: string) => durumYaz((d) => gecilenEkle(d, alt, key));
  const yilAlani = alanlar.find((f) => f.key === 'yil');

  // Seçimden kesin çıkan vites ve kasa tipi yeniden sorulmaz (sahip bildirimi, 14 Aralık 2026); alternatife yazılır
  const kesin = useKatalogKesin(secicili ? kategori : undefined, secim);
  const vitesAlani = alanlar.find((f) => f.key === 'vites');
  const kasaTipiAlani = alanlar.find((f) => f.key === 'kasaTipi');
  useEffect(() => {
    if (!kesin) return;
    if (kesin.vites && vitesAlani && tekDeger(a.vites) !== kesin.vites) yaz(vitesAlani)([kesin.vites]);
    if (kesin.tip && kasaTipiAlani && tekDeger(a.kasaTipi) !== kesin.tip) yaz(kasaTipiAlani)([kesin.tip]);
  }, [kesin, a.vites, a.kasaTipi, vitesAlani, kasaTipiAlani, yaz]);

  const tam = Boolean(kategori && TAM_KATALOGLAR.includes(kategori));
  const sorular = kriterSirasi(alanlar, kategori)
    .filter(gorunur)
    .filter((f) => {
      if (f.source === 'katalog') return false;
      if (secicili) {
        // Yıl seçicide; tam katalogda yakıt da seçicide, kasa tipi seçicinin kasa sütununda (dosyadaki kasa zaten kasa
        // tipidir). Seviyeli katalogda (motosiklet, klasik…) yakıt ve kasa tipi burada sorulur.
        if (f.key === 'yil' && kategori && !YILSIZ_KATALOGLAR.includes(kategori)) return false;
        if (tam && (f.key === 'yakit' || f.key === 'kasaTipi')) return false;
        // Vites: araçtan ya da seçime uyan bütün araçların vitesi tekse kesin (yüklenirken de gösterilmez)
        if (f.key === 'vites' && (kesin === null || kesin.vites)) return false;
      }
      return true;
    });
  const kart = (children: ReactNode, key: string) => (
    <View key={key} style={{ ...kartStil, marginBottom: 10 }}>
      {children}
    </View>
  );

  const etiket = (f: CategoryField | undefined, x: unknown) => {
    const d = typeof x === 'string' ? x : tekDeger(x);
    return d ? (f?.options?.find((o) => o.value === d)?.label ?? d) : null;
  };
  const aracAdi = [adlar.marka, adlar.model].filter(Boolean).join(' ');
  // Seçimden bilinenler: Tercihler adımının başında kilitli gösterilir, tekrar sorulmaz (sahip onayı, 14 Aralık 2026)
  const bilinen = [
    { k: 'Araç', v: aracAdi },
    {
      k: 'Yıl',
      v: secim.yil
        ? secim.yil.min === secim.yil.max
          ? `${secim.yil.min}`
          : `${secim.yil.min}–${secim.yil.max}`
        : null,
    },
    {
      k: 'Yakıt',
      v: etiket(
        alanlar.find((f) => f.key === 'yakit'),
        secim.yakit,
      ),
    },
    { k: 'Kasa', v: secim.kasa },
    { k: 'Kasa tipi', v: etiket(kasaTipiAlani, a.kasaTipi) },
    { k: 'Motor', v: adlar.motor },
    { k: 'Paket', v: adlar.versiyon },
    { k: 'Vites', v: etiket(vitesAlani, a.vites) },
  ].filter((x): x is { k: string; v: string } => Boolean(x.v));
  const yilHatasi = yilAlani ? hataOf(yilAlani) : undefined;

  return (
    <>
      {secicili && kategori ? (
        secici || !secimVar ? (
          kart(
            <KatalogSecici
              kategori={kategori}
              secim={secim}
              sutunlar={['yil', 'yakit', 'kasa', 'motor', 'versiyon', 'arac']}
              kilitli={aracAdi}
              onChange={(s, ek) => secimYaz(alt, s, ek)}
            />,
            'katalog',
          )
        ) : (
          <View
            key="bilinen"
            style={{
              backgroundColor: '#E7FAF0',
              borderRadius: kartOran(16),
              padding: 14,
              gap: 10,
              marginBottom: 10,
            }}
          >
            <T style={{ fontSize: 12.5, fontWeight: '500', color: '#11683F' }}>
              Seçiminizden bildiklerimiz · tekrar sormuyoruz
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {bilinen.map((x) => (
                <View
                  key={x.k}
                  style={{
                    flexDirection: 'row',
                    gap: 5,
                    backgroundColor: colors.surface,
                    borderRadius: Math.min(radii.etiket, 999),
                    paddingVertical: 5,
                    paddingHorizontal: 10,
                  }}
                >
                  <T style={{ fontSize: 12, color: colors.muted }}>{x.k}</T>
                  <T style={{ fontSize: 12, fontWeight: '500' }}>{x.v}</T>
                </View>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSecici(true)}
              style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
            >
              <T style={{ fontSize: 12.5, fontWeight: '500', color: colors.link }}>Araç seçimini değiştir</T>
            </Pressable>
          </View>
        )
      ) : null}
      {yilHatasi ? (
        <T style={{ color: '#A3271F', fontWeight: '500', fontSize: 12, marginBottom: 8 }}>{yilHatasi}</T>
      ) : null}
      {sorular.map((f) =>
        kart(
          <>
            <Alan
              f={f}
              value={deger(f)}
              onChange={yaz(f)}
              hata={hataOf(f)}
              farkEtmez={f.required ? undefined : () => gec(f.key)}
              gecildi
            />
            {!f.required && (f.type === 'number' || f.type === 'range') && deger(f) === undefined ? (
              <T style={{ fontSize: 12, color: colors.muted, marginTop: 8 }}>
                Boş bırakırsanız “Fark etmez” sayılır.
              </T>
            ) : null}
          </>,
          f.key,
        ),
      )}
    </>
  );
}

function Onizleme({
  taslak,
  veri,
  baslik,
  iletisim,
  haklar,
  duzenle,
  katalogDeg,
}: {
  taslak: Taslak;
  veri: Veri;
  baslik: string;
  iletisim: Iletisim;
  haklar: Haklar | null;
  duzenle: boolean;
  katalogDeg: KatalogDegeri | undefined;
}) {
  const konum = veri.alanlar.konum as { il?: string; ilce?: string } | undefined;
  const a0 = veri.alternatifler[0] ?? {};
  const adlar = useKatalogAdlari(katalogDeg, {
    motor: typeof a0.motor === 'string' ? a0.motor : undefined,
    versiyon: ((a0.paket as string[] | undefined) ?? [])[0],
  });
  const y = a0.yil as { min?: number; max?: number } | undefined;
  const butce = veri.alternatifler
    .map((a) => a.butce as { min?: number; max?: number } | undefined)
    .filter(Boolean) as { min?: number; max?: number }[];
  const bmin = Math.min(...butce.map((b) => b.min ?? b.max ?? 0));
  const bmax = Math.max(...butce.map((b) => b.max ?? b.min ?? 0));
  const yakit = taslak.schema?.fields.find((f) => f.key === 'yakit');
  const vites = taslak.schema?.fields.find((f) => f.key === 'vites');
  const ad = (f: CategoryField | undefined, v: unknown) =>
    ((v as string[] | undefined) ?? [])
      .map((x) => f?.options?.find((o) => o.value === x)?.label ?? x)
      .join(', ');
  const boya = veri.alanlar.boya as { limit?: number; parts: Record<string, string> } | undefined;
  const satirlar = [
    katalogDeg
      ? {
          k: 'Araç',
          v:
            [
              [adlar.marka, adlar.model].filter(Boolean).join(' '),
              kasaDegerleri(a0)[0],
              adlar.motor,
              adlar.versiyon,
              typeof a0.arac === 'string' ? a0.arac : null,
            ]
              .filter(Boolean)
              .join(' · ') || '—',
        }
      : null,
    {
      k: 'Yıl ve km',
      v:
        [
          y?.min || y?.max ? `${y?.min ?? ''} – ${y?.max ?? ''}` : null,
          a0.km ? `≤${binlik(a0.km as number)} km` : null,
        ]
          .filter(Boolean)
          .join(' · ') || '—',
    },
    yakit || vites
      ? {
          k: 'Yakıt / vites',
          v: `${ad(yakit, a0.yakit) || 'Farketmez'} · ${ad(vites, a0.vites) || 'farketmez'}`,
        }
      : null,
    boya ? { k: 'Boya / hasar', v: boyaKabulMetni(boya) } : null,
    {
      k: 'İletişim',
      v: iletisim.phoneVisible
        ? iletisim.whatsappVisible
          ? 'Mesaj, telefon, WhatsApp'
          : 'Mesaj ve telefon'
        : 'Yalnızca mesaj',
    },
  ].filter((x): x is { k: string; v: string } => x !== null);
  const rules = taslak.schema?.rules;
  return (
    <>
      <View style={{ ...kartStil, padding: 0, overflow: 'hidden', borderRadius: radii.kart }}>
        <View style={{ height: 168, backgroundColor: '#DCE3F0' }} />
        <View style={{ padding: 14 }}>
          <T style={{ fontSize: 14.5, fontWeight: '600', lineHeight: 19.5 }}>
            {baslik.trim() || taslak.category.name}
          </T>
          <T style={{ fontSize: 12.5, color: '#3A4052', marginTop: 4 }}>
            {[
              `${veri.alternatifler.length} alternatif`,
              [konum?.il, konum?.ilce].filter(Boolean).join(', '),
              // Bütçe tek rakam (sahip isteği, 17 Kasım 2026); alternatiflerin bütçeleri farklıysa aralık
              butce.length
                ? bmin === bmax
                  ? `${binlik(bmax)} TL`
                  : `${binlik(bmin)} – ${binlik(bmax)} TL`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </T>
        </View>
        {satirlar.map((s) => (
          <View
            key={s.k}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              gap: 12,
              paddingVertical: 11,
              paddingHorizontal: 14,
              borderTopWidth: 1,
              borderTopColor: '#EEF0F5',
            }}
          >
            <T style={{ fontSize: 12.5, color: colors.muted }}>{s.k}</T>
            <T style={{ fontSize: 12.5, fontWeight: '500', textAlign: 'right', flex: 1 }}>{s.v}</T>
          </View>
        ))}
      </View>
      {rules?.legalNotice ? (
        <View style={{ marginTop: 12, backgroundColor: '#FFF6DF', borderRadius: butonOran(12), padding: 12 }}>
          <T style={{ fontSize: 12.5, color: '#7A5300', lineHeight: 17.5 }}>{rules.legalNotice}</T>
        </View>
      ) : null}
      {duzenle ? null : (
        <>
          <T style={{ fontSize: 14, fontWeight: '600', marginTop: 20, marginBottom: 8 }}>
            Öne çıkar (isteğe bağlı)
          </T>
          <View style={{ gap: 8 }}>
            {ONE_CIKARMA.map((b) => (
              <View
                key={b.key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  borderWidth: 1,
                  borderColor: colors.line,
                  backgroundColor: colors.surface,
                  borderRadius: radii.buton,
                  padding: 14,
                  opacity: 0.7,
                }}
              >
                <View style={{ flex: 1 }}>
                  <T style={{ fontSize: 13.5, fontWeight: '500' }}>{b.ad} · 7 gün</T>
                  <T style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{b.aciklama}</T>
                </View>
                {haklar?.galeri ? null : (
                  <T style={{ fontSize: 12.5, fontWeight: '500', color: colors.muted }}>
                    ₺{fiyatYaz(b.mobil)}
                  </T>
                )}
              </View>
            ))}
          </View>
          <T style={{ fontSize: 12, color: colors.muted, marginTop: 8 }}>
            {haklar?.galeri
              ? `Talep ${haklar.galeri} adına yayınlanır. Paketinizdeki öne çıkarma hakkını yayından sonra Taleplerim'den kullanabilirsiniz.`
              : 'Öne çıkarmayı talebiniz yayındayken Hesabım › Haklarım ve ödemeler’den alabilirsiniz.'}
          </T>
        </>
      )}
      {haklar ? (
        haklar.talep > 0 ? (
          <View
            style={{
              marginTop: 14,
              flexDirection: 'row',
              gap: 10,
              backgroundColor: '#E7FAF0',
              borderRadius: radii.buton,
              padding: 13,
            }}
          >
            <Ikon d="onay" size={20} color="#11683F" />
            <T style={{ flex: 1, fontSize: 12.5, color: '#11683F', fontWeight: '500', lineHeight: 17.5 }}>
              {haklar.galeri
                ? `${haklar.galeri} galerisinin ${haklar.talep} talep hakkı var.`
                : haklar.ucretsizTalep
                  ? 'İlk talebiniz ücretsiz.'
                  : `${haklar.talep} talep hakkınız var.`}{' '}
              {rules?.listingNote ?? `${rules?.listingDays ?? 30} gün yayında kalır`}; 7, 3 ve 1 gün önce
              hatırlatırız.
            </T>
          </View>
        ) : (
          <View style={{ marginTop: 14, backgroundColor: '#FFF6DF', borderRadius: radii.buton, padding: 13 }}>
            <T style={{ fontSize: 12.5, color: '#7A5300', fontWeight: '500', lineHeight: 17.5 }}>
              {/* Karar 38: galeri hesabında uygulamada satın alma yönlendirmesi yok */}
              {haklar.galeri
                ? `${haklar.galeri} galerisinin bu ayki talep hakkı bitti. Talebiniz taslak olarak saklanıyor.`
                : `Ücretsiz talep hakkınızı kullandınız. Ek talep ₺${fiyatYaz(BIREYSEL_FIYATLAR.ekTalep.mobil)}; Hesabım › Haklarım ve ödemeler'den alabilirsiniz. Talebiniz taslak olarak saklanıyor.`}
            </T>
          </View>
        )
      ) : null}
    </>
  );
}

interface AsistanSonucu {
  doldurulan: { alan: string; deger: string }[];
  eksik: string[];
}

/**
 * Talep asistanı (Karar 42; özellik anahtarı `talep_asistani`): alıcı aradığı aracı kendi cümleleriyle yazar, asistan
 * formu doldurur; alıcı adımları kontrol edip kendisi yayınlar. Web ile aynı metinler.
 */
function Asistan({ doldur }: { doldur: (metin: string) => Promise<AsistanSonucu> }) {
  const [metin, setMetin] = useState('');
  const [busy, setBusy] = useState(false);
  const [sonuc, setSonuc] = useState<AsistanSonucu | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const hazir = metin.trim().length >= 5;
  return (
    <View
      style={{
        borderWidth: 1.5,
        borderColor: '#C9B8FF',
        backgroundColor: '#FAF7FF',
        borderRadius: kartOran(16),
        padding: 14,
        marginBottom: 12,
      }}
    >
      <T style={{ fontSize: 14, fontWeight: '600', color: '#4B2FA6' }}>
        ✦ Aradığınız aracı kendi cümlelerinizle yazın
      </T>
      <T style={{ fontSize: 12, color: '#5A6073', marginTop: 3, marginBottom: 8, lineHeight: 16.5 }}>
        Asistan formu doldurur; adımları kontrol edip talebinizi siz yayınlarsınız.
      </T>
      <TInput
        accessibilityLabel="Aradığınız araç"
        multiline
        numberOfLines={3}
        maxLength={ASSISTANT_TEXT_MAX}
        value={metin}
        placeholder="Ör. 2019 sonrası otomatik, dizel, 1,5 milyon bütçe, İstanbul"
        onChangeText={setMetin}
        style={{
          borderWidth: 1,
          borderColor: '#D5DAE5',
          borderRadius: radii.buton,
          padding: 12,
          fontSize: 13.5,
          minHeight: 72,
          textAlignVertical: 'top',
          backgroundColor: '#FFFFFF',
        }}
      />
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}
      >
        <Pressable
          accessibilityRole="button"
          disabled={busy || !hazir}
          onPress={async () => {
            setBusy(true);
            setHata(null);
            try {
              setSonuc(await doldur(metin.trim()));
            } catch (e) {
              setHata((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
          style={{ paddingVertical: 6, opacity: hazir ? 1 : 0.55 }}
        >
          <T style={{ fontSize: 12.5, fontWeight: '500', color: '#2450C8' }}>
            {busy ? 'Dolduruluyor…' : '✦ Formu doldur'}
          </T>
        </Pressable>
        <T style={{ fontSize: 12, color: '#5A6073' }}>
          {metin.length} / {ASSISTANT_TEXT_MAX}
        </T>
      </View>
      {hata ? (
        <T style={{ marginTop: 6, fontSize: 12.5, fontWeight: '500', color: '#A3271F' }}>{hata}</T>
      ) : null}
      {sonuc ? (
        <T style={{ marginTop: 8, fontSize: 12.5, lineHeight: 17.5 }}>
          {sonuc.doldurulan.length
            ? `Asistan doldurdu: ${sonuc.doldurulan.map((d) => `${d.alan}: ${d.deger}`).join(' · ')}`
            : 'Metinden bir bilgi çıkarılamadı; marka, model, yıl ya da bütçe yazmayı deneyebilirsiniz.'}
          {sonuc.eksik.length
            ? `
Sizin doldurmanız gerekenler: ${sonuc.eksik.join(', ')}`
            : ''}
        </T>
      ) : null}
    </View>
  );
}
