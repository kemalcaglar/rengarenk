import { PAINT_PARTS, PAINT_STATES } from './category-schema.js';

/**
 * Boya ve değişen şeması (sahibin gönderdiği şema, 7 Aralık 2026): üstten açılmış araç. Ortada ön tampon, motor kaputu,
 * ön cam, tavan, arka cam, bagaj kapağı ve arka tampon; iki yanda çamurluk ve kapılar yandan görünüşle açılmış, tekerler
 * gövdenin dış kenarında. Boyalı, lokal boyalı ve değişen parçanın üstünde B, LB, D yazar; orijinal parçada (değeri
 * olmayan parça da orijinaldir) "Orijinal" yazar (sahip isteği, 14 Aralık 2026; yanlarda dar olduğu için dik).
 * Web (`components/arac-semasi.tsx`) ve mobil (`components/talep/ortak.tsx`) aynı yolları çizer. Sağ yan, sol yanın
 * aynası olarak çizilir (`BOYA_AYNA`); yazılar aynalanmaz (`boyaEtiketYeri`).
 */
export const BOYA_SEMA_GENISLIK = 352;
export const BOYA_SEMA_YUKSEKLIK = 380;
/** Sağ yan parçaları bu dönüşümle sol yolların aynası olarak çizilir */
export const BOYA_AYNA = `translate(${BOYA_SEMA_GENISLIK} 0) scale(-1 1)`;

export interface BoyaSemaParcasi {
  key: string;
  d: string;
  /** Sağ yan: yol sol yanınkidir, `BOYA_AYNA` ile çizilir */
  ayna?: boolean;
  /** Harfin (B, LB, D) yeri, aynalanmamış koordinatla */
  etiket: [number, number];
  /** Dar parçada daha küçük harf */
  kucuk?: boolean;
  /** "Orijinal" yazısının yeri ve boyu (aynalanmamış koordinatla); dik: yanlarda yukarıdan aşağı okunur */
  orj?: { yer: [number, number]; boy: number; dik?: boolean };
}

const SOL_ON_CAMURLUK = 'M40 44H66L91 122H36V48C36 46 38 44 40 44Z';
const SOL_ON_KAPI = 'M36 126H92L118 204H36Z';
const SOL_ARKA_KAPI = 'M36 208H118V286H36Z';
const SOL_ARKA_CAMURLUK = 'M36 290H118L98 342H40C38 342 36 340 36 338Z';

const SOL_YAN: Omit<BoyaSemaParcasi, 'key'>[] = [
  { d: SOL_ON_CAMURLUK, etiket: [54, 62], orj: { yer: [72, 100], boy: 9.5, dik: true } },
  { d: SOL_ON_KAPI, etiket: [54, 170], orj: { yer: [54, 165], boy: 11, dik: true } },
  { d: SOL_ARKA_KAPI, etiket: [54, 240], orj: { yer: [54, 247], boy: 11, dik: true } },
  { d: SOL_ARKA_CAMURLUK, etiket: [72, 326], orj: { yer: [70, 324], boy: 10 } },
];

export const BOYA_SEMA_PARCALARI: BoyaSemaParcasi[] = [
  {
    key: 'onTampon',
    d: 'M126 6H226C229 6 230 8 230 10V30C230 33 229 34 226 34H126C123 34 122 33 122 30V10C122 8 123 6 126 6Z',
    etiket: [176, 20],
    kucuk: true,
  },
  {
    key: 'motorKaputu',
    d: 'M124 64C124 50 142 44 176 44C210 44 228 50 228 64L230 120C212 112 194 108 176 108C158 108 140 112 122 120Z',
    etiket: [176, 80],
  },
  {
    key: 'tavan',
    d: 'M144 200H208C211 200 212 201 212 204V258C212 261 211 262 208 262H144C141 262 140 261 140 258V204C140 201 141 200 144 200Z',
    etiket: [176, 231],
  },
  {
    key: 'arkaKaput',
    d: 'M122 312C140 305 158 302 176 302C194 302 212 305 230 312V328C230 336 212 340 176 340C140 340 122 336 122 328Z',
    etiket: [176, 324],
    kucuk: true,
  },
  {
    key: 'arkaTampon',
    d: 'M126 346H226C229 346 230 347 230 350V370C230 372 229 374 226 374H126C123 374 122 372 122 370V350C122 347 123 346 126 346Z',
    etiket: [176, 360],
    kucuk: true,
  },
  ...(['solOnCamurluk', 'solOnKapi', 'solArkaKapi', 'solArkaCamurluk'] as const).map((key, i) => ({
    key,
    ...(SOL_YAN[i] as Omit<BoyaSemaParcasi, 'key'>),
  })),
  ...(['sagOnCamurluk', 'sagOnKapi', 'sagArkaKapi', 'sagArkaCamurluk'] as const).map((key, i) => ({
    key,
    ...(SOL_YAN[i] as Omit<BoyaSemaParcasi, 'key'>),
    ayna: true,
  })),
];

/** Parçaların altındaki açık gri gövde (tıklanmaz) */
export const BOYA_SEMA_GOVDE: { d: string; ayna?: boolean }[] = [
  {
    d: 'M138 40H214C226 40 234 48 234 60V124C228 150 224 175 224 200V266C224 290 234 300 234 316V332C234 342 222 344 210 344H142C130 344 118 342 118 332V316C118 300 128 290 128 266V200C128 175 124 150 118 124V60C118 48 126 40 138 40Z',
  },
  ...['M40 40H68L94 120L122 204V292L100 346H40C36 346 32 342 32 338V48C32 44 36 40 40 40Z'].flatMap((d) => [
    { d },
    { d, ayna: true },
  ]),
];

/** Parçaların üstündeki camlar, farlar ve stoplar (beyaz, tıklanmaz) */
export const BOYA_SEMA_SUSLER: { d: string; ayna?: boolean }[] = [
  // Ön ve arka cam
  { d: 'M128 128C143 121 159 118 176 118C193 118 209 121 224 128L216 194H136Z' },
  { d: 'M136 268H216L224 300C209 296 193 295 176 295C159 295 143 296 128 300Z' },
  // Farlar ve stoplar
  {
    d: 'M132 16H150C152 16 153 17 153 19V21C153 23 152 24 150 24H132C130 24 129 23 129 21V19C129 17 130 16 132 16Z',
  },
  {
    d: 'M202 16H220C222 16 223 17 223 19V21C223 23 222 24 220 24H202C200 24 199 23 199 21V19C199 17 200 16 202 16Z',
  },
  {
    d: 'M132 356H150C152 356 153 357 153 359V361C153 363 152 364 150 364H132C130 364 129 363 129 361V359C129 357 130 356 132 356Z',
  },
  {
    d: 'M202 356H220C222 356 223 357 223 359V361C223 363 222 364 220 364H202C200 364 199 363 199 361V359C199 357 200 356 202 356Z',
  },
  // Kapı camları (iç kenarda); sağda aynası
  ...['M72 138H92L110 194H72Z', 'M72 216H112V258L98 278H72Z'].flatMap((d) => [{ d }, { d, ayna: true }]),
];

/** Tekerler: dış kenarda, parçaların üstünde (sağdakiler aynalanır) */
export const BOYA_SEMA_TEKERLER: { cx: number; cy: number; r: number; ayna?: boolean }[] = [
  { cx: 36, cy: 100, r: 22 },
  { cx: 36, cy: 288, r: 22 },
].flatMap((t) => [t, { ...t, ayna: true }]);

/** Şemadaki gövde, cam ve teker renkleri */
export const BOYA_SEMA_RENK = { govde: '#E9E9E9', cam: '#FFFFFF', teker: '#DCDCDC' } as const;

/** Orijinal parçanın şemadaki dolgusu: lejanttaki #999999'un açığı (sahibin şemasında orijinal parça açık gri) */
export const BOYA_ORIJINAL_SEMA = '#D1D1D1';

/** Parçanın üstündeki kısaltma; orijinalde "Orijinal" (`boyaYazisi`) */
export const BOYA_HARF: Record<string, string> = { lokal: 'LB', boya: 'B', degisen: 'D' };
/** Orijinal parçanın yazısı ve rengi (açık gri dolguda okunur koyu gri) */
export const BOYA_ORIJINAL_YAZI = 'Orijinal';
const BOYA_ORIJINAL_YAZI_RENK = '#4F4F4F';

/**
 * Parçanın şemadaki görünüşü. Değeri olmayan parça her yerde orijinaldir (sahip kararı, 7 Aralık 2026: parçalar
 * orijinal gelir, "belirtilmemiş" durumu yoktur).
 */
export function boyaGorunum(durum: string | undefined): { dolgu: string; harf: string | null } {
  const k = durum ?? 'orijinal';
  return { dolgu: k === 'orijinal' ? BOYA_ORIJINAL_SEMA : boyaRengi(k), harf: BOYA_HARF[k] ?? null };
}

/** Harfin çizileceği yer (sağ yanda aynalanmış x) */
export function boyaEtiketYeri(p: BoyaSemaParcasi): [number, number] {
  return p.ayna ? [BOYA_SEMA_GENISLIK - p.etiket[0], p.etiket[1]] : p.etiket;
}

/**
 * Parçanın üstündeki yazı (web ve mobil aynı yazıyı çizer): işlemli parçada B, LB, D (beyaz, kalın); orijinal parçada
 * "Orijinal" (koyu gri, küçük; yanlarda dik, sağ yanda da aşağıdan yukarı değil yukarıdan aşağı okunur). `y` yazının
 * ortasıdır; çizerken taban çizgisi `y + boy * 0.36`.
 */
export function boyaYazisi(
  p: BoyaSemaParcasi,
  durum: string | undefined,
): { yazi: string; x: number; y: number; boy: number; renk: string; dik: boolean; kalin: boolean } {
  const harf = BOYA_HARF[durum ?? 'orijinal'];
  if (harf) {
    const [x, y] = boyaEtiketYeri(p);
    return { yazi: harf, x, y, boy: p.kucuk ? 12 : 15, renk: '#FFFFFF', dik: false, kalin: true };
  }
  const o = p.orj ?? { yer: p.etiket, boy: p.kucuk ? 10 : 11 };
  const x = p.ayna ? BOYA_SEMA_GENISLIK - o.yer[0] : o.yer[0];
  return {
    yazi: BOYA_ORIJINAL_YAZI,
    x,
    y: o.yer[1],
    boy: o.boy,
    renk: BOYA_ORIJINAL_YAZI_RENK,
    dik: Boolean(o.dik),
    kalin: false,
  };
}

/** Durumun rengi (lejant ve düğmeler); değer yoksa orijinal */
export function boyaRengi(durum: string | undefined): string {
  const k = durum ?? 'orijinal';
  return (PAINT_STATES.find((s) => s.key === k) ?? PAINT_STATES[0]).renk;
}

/** Şemanın üstündeki lejant (sahibin şeması): Orijinal, Lokal Boyalı, Boyalı, Değişen; ad durumun renginde yazılır */
export function boyaLejanti() {
  const adlar: Record<string, string> = {
    orijinal: 'Orijinal',
    lokal: 'Lokal Boyalı',
    boya: 'Boyalı',
    degisen: 'Değişen',
  };
  return PAINT_STATES.map((s) => ({ key: s.key as string, ad: adlar[s.key] ?? s.ad, renk: s.renk }));
}

/** Parçaya dokununca sıradaki durum (orijinal → lokal → boya → değişen → orijinal) */
export function sonrakiBoya(durum: string | undefined): string {
  const keys = PAINT_STATES.map((s) => s.key) as string[];
  const i = keys.indexOf(durum ?? 'orijinal');
  return keys[(i + 1) % keys.length] as string;
}

/**
 * Talebin boya ve değişen kabulünün özeti (talep sayfası, önizleme): "3 parçada işlem kabul; değişen parça kabul
 * edilmez." Eski taleplerde parça sınırı da yazar (sahip isteği, 14 Aralık 2026: sınır artık sorulmaz).
 */
export function boyaKabulMetni(v: { limit?: number; parts: Partial<Record<string, string>> }): string {
  const islemli = PAINT_PARTS.filter((p) => (v.parts[p.key] ?? 'orijinal') !== 'orijinal').length;
  if (!islemli) return 'Bütün parçalar orijinal olmalı.';
  const degisen = Object.values(v.parts).includes('degisen');
  const sinir = v.limit !== undefined && v.limit < islemli ? ` (toplamda en fazla ${v.limit} parça)` : '';
  return `${islemli} parçada işlem kabul${sinir}; ${degisen ? 'bazı parçalarda değişen kabul.' : 'değişen parça kabul edilmez.'}`;
}
