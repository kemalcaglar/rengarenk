import { PAINT_STATES } from './category-schema.js';

/**
 * Boya ve değişen şeması (sahip isteği, 7 Aralık 2026: "parçalar belli olmuyor"): üstten açılmış araç. Ortada motor
 * kaputu, tavan ve bagaj kapağı (camlar arada süs), üstte ön tampon, altta arka tampon; iki yanda çamurluk ve kapılar
 * yana açılmış ayrı parçalar. Web (`components/boya-semasi.tsx`) ve mobil (`components/talep/ortak.tsx`) aynı yolları
 * çizer. Sağ yan, sol yanın aynası olarak çizilir (`BOYA_AYNA`).
 */
export const BOYA_SEMA_GENISLIK = 360;
export const BOYA_SEMA_YUKSEKLIK = 400;
/** Sağ yan parçaları bu dönüşümle sol yolların aynası olarak çizilir */
export const BOYA_AYNA = `translate(${BOYA_SEMA_GENISLIK} 0) scale(-1 1)`;

export interface BoyaSemaParcasi {
  key: string;
  d: string;
  /** Sağ yan: yol sol yanınkidir, `BOYA_AYNA` ile çizilir */
  ayna?: boolean;
}

const SOL_ON_CAMURLUK = 'M42 52H92C97 52 100 56 100 62V126H22V118A22 22 0 0 0 22 74V70C22 59 30 52 42 52Z';
const SOL_ON_KAPI = 'M22 130H100V212H22Z';
const SOL_ARKA_KAPI = 'M22 216H100V290H22Z';
const SOL_ARKA_CAMURLUK =
  'M22 294H100V340C100 347 96 352 88 352H38C29 352 22 346 22 340V338A20 20 0 0 0 22 298Z';

export const BOYA_SEMA_PARCALARI: BoyaSemaParcasi[] = [
  {
    key: 'onTampon',
    d: 'M116 34C116 18 132 8 152 8H208C228 8 244 18 244 34V40H116Z',
  },
  {
    key: 'motorKaputu',
    d: 'M126 70C126 58 150 52 180 52C210 52 234 58 234 70L230 126C214 120 198 118 180 118C162 118 146 120 130 126Z',
  },
  {
    key: 'tavan',
    d: 'M140 172C152 169 166 168 180 168C194 168 208 169 220 172V256C208 259 194 260 180 260C166 260 152 259 140 256Z',
  },
  {
    key: 'arkaKaput',
    d: 'M130 302C146 306 162 308 180 308C198 308 214 306 230 302L234 340C234 348 212 352 180 352C148 352 126 348 126 340Z',
  },
  {
    key: 'arkaTampon',
    d: 'M116 360H244V366C244 382 228 392 208 392H152C132 392 116 382 116 366Z',
  },
  { key: 'solOnCamurluk', d: SOL_ON_CAMURLUK },
  { key: 'solOnKapi', d: SOL_ON_KAPI },
  { key: 'solArkaKapi', d: SOL_ARKA_KAPI },
  { key: 'solArkaCamurluk', d: SOL_ARKA_CAMURLUK },
  { key: 'sagOnCamurluk', d: SOL_ON_CAMURLUK, ayna: true },
  { key: 'sagOnKapi', d: SOL_ON_KAPI, ayna: true },
  { key: 'sagArkaKapi', d: SOL_ARKA_KAPI, ayna: true },
  { key: 'sagArkaCamurluk', d: SOL_ARKA_CAMURLUK, ayna: true },
];

/** Tıklanmayan süsler: camlar, farlar, stoplar ve kapı camları (beyaz) */
export const BOYA_SEMA_SUSLER: { d: string; ayna?: boolean }[] = [
  // Ön ve arka cam
  {
    d: 'M132 132C148 126 164 124 180 124C196 124 212 126 228 132L218 164C206 162 194 161 180 161C166 161 154 162 142 164Z',
  },
  {
    d: 'M142 264C154 266 166 267 180 267C194 267 206 266 218 264L226 296C212 299 196 300 180 300C164 300 148 299 134 296Z',
  },
  // Ön tamponda farlar, arka tamponda stoplar
  { d: 'M128 26C128 21 132 18 138 18H156C160 18 162 21 160 25L157 31H131C129 31 128 29 128 26Z' },
  { d: 'M232 26C232 21 228 18 222 18H204C200 18 198 21 200 25L203 31H229C231 31 232 29 232 26Z' },
  { d: 'M128 370H158L156 378H134C131 378 128 375 128 372Z' },
  { d: 'M232 370H202L204 378H226C229 378 232 375 232 372Z' },
  // Kapı camları (iç kenarda); sağda aynası
  ...(['M66 138H94V204H66Z', 'M66 222H94V266C94 274 89 280 82 280H66Z'] as const).flatMap((d) => [
    { d },
    { d, ayna: true },
  ]),
];

/** Değer girilmemiş parça (garaj ve portföy beyanında) */
export const BOYA_BELIRTILMEMIS = {
  key: 'belirtilmemis',
  ad: 'Belirtilmemiş',
  renk: '#E3E6EC',
  yazi: '#1E2333',
};

/** Parçanın şemadaki rengi; `bos` değeri olmayan parçanın nasıl gösterileceği (alıcı tercihinde orijinal) */
export function boyaRengi(durum: string | undefined, bos: 'orijinal' | 'belirtilmemis' = 'orijinal'): string {
  const k = durum ?? bos;
  return PAINT_STATES.find((s) => s.key === k)?.renk ?? BOYA_BELIRTILMEMIS.renk;
}

/** Şemanın altındaki lejant (39.png sırası: belirtilmemiş, değişen, orijinal, boyalı, lokal boyalı) */
export function boyaLejanti(bos: 'orijinal' | 'belirtilmemis' = 'orijinal') {
  const sira = ['degisen', 'orijinal', 'boya', 'lokal'];
  const durumlar = sira.map((k) => PAINT_STATES.find((s) => s.key === k)).filter((s) => s !== undefined);
  return [...(bos === 'belirtilmemis' ? [BOYA_BELIRTILMEMIS] : []), ...durumlar].map((s) => ({
    key: s.key,
    ad: s.key === 'boya' ? 'Boyalı' : s.key === 'lokal' ? 'Lokal boyalı' : s.ad,
    renk: s.renk,
    /** Lokal boya şemada kesikli çizgiyle de ayrılır */
    kesikli: s.key === 'lokal',
  }));
}

/** Parçaya dokununca sıradaki durum (orijinal → lokal → boya → değişen → orijinal) */
export function sonrakiBoya(
  durum: string | undefined,
  bos: 'orijinal' | 'belirtilmemis' = 'orijinal',
): string {
  const keys = PAINT_STATES.map((s) => s.key) as string[];
  if (durum === undefined && bos === 'belirtilmemis') return 'orijinal';
  const i = keys.indexOf(durum ?? 'orijinal');
  return keys[(i + 1) % keys.length] as string;
}
