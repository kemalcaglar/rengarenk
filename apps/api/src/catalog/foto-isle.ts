import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import type { Alan } from './plaka.js';

/**
 * Katalog fotoğrafının işlenmesi (Karar 34; sahip kararı, 14 Aralık 2026; stüdyo görünümü sahip isteği, 2 Ocak 2027):
 * özgün kopya (yönü düzeltilmiş, konum gibi meta veriler atılmış) saklanır ve yalnızca konsolda görünür. Gösterilen
 * kopyada plaka güçlü bulanıklaştırılır; arka plan kaldırılabildiyse araç ortalanıp Rengarenksite logolu düz
 * renkli zeminin üzerine gölgesiyle konur (`vitrinUret`; renk fotoğraftan fotoğrafa değişir, logodaki renkler
 * kullanılmaz), kaldırılamadıysa fotoğraf arka planıyla, sağ altta logoyla gösterilir (`gosterimUret`). Alanlar değişince gösterilen kopya özgünden yeniden üretilir.
 */

export const FOTO_EN_AZ_GENISLIK = 640;
/** Özgün kopyanın uzun kenarı en çok (telefon fotoğrafları küçültülür) */
const OZGUN_EN_COK = 2400;
/** Gösterilen kopyanın genişliği en çok */
const GOSTERIM_EN_COK = 1600;

const LOGO = readFileSync(fileURLToPath(new URL('../../assets/logo/filigran.png', import.meta.url)));
/** Stüdyo görünümünün zemin logosu: yalnızca renkli işaret (yazısız), tam canlılıkta (sahip isteği, 2 Ocak 2027) */
const ZEMIN_ISARET = readFileSync(
  fileURLToPath(new URL('../../assets/logo/arka-plan-isaret.png', import.meta.url)),
);

/** Yüklenen dosyayı denetler ve özgün kopyayı (JPEG) üretir */
export async function ozgunHazirla(
  dosya: Uint8Array,
): Promise<{ govde: Buffer; width: number; height: number }> {
  let meta: sharp.Metadata;
  try {
    meta = await sharp(dosya).metadata();
  } catch {
    throw new BadRequestException('Dosya okunamadı: JPEG, PNG ya da WEBP fotoğraf yükle');
  }
  if (!['jpeg', 'png', 'webp'].includes(meta.format ?? ''))
    throw new BadRequestException('Yalnızca JPEG, PNG ya da WEBP fotoğraf');
  const genislik = meta.autoOrient?.width ?? meta.width ?? 0;
  if (genislik < FOTO_EN_AZ_GENISLIK)
    throw new BadRequestException(`Fotoğraf en az ${FOTO_EN_AZ_GENISLIK} piksel genişlikte olmalı`);
  const { data, info } = await sharp(dosya)
    .rotate()
    .resize({ width: OZGUN_EN_COK, height: OZGUN_EN_COK, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { govde: data, width: info.width, height: info.height };
}

/** Alan sınırları piksel olarak (fotoğrafın içinde kalır) */
function piksel(a: Alan, W: number, H: number) {
  const left = Math.max(0, Math.min(W - 1, Math.round(a.x * W)));
  const top = Math.max(0, Math.min(H - 1, Math.round(a.y * H)));
  const width = Math.max(4, Math.min(W - left, Math.round(a.w * W)));
  const height = Math.max(4, Math.min(H - top, Math.round(a.h * H)));
  return { left, top, width, height };
}

/**
 * Plaka alanlarını bulanıklaştırır (sahip isteği, 2 Ocak 2027: kutu bazen plakayı tam kapatmıyordu). Alan her yönde
 * biraz genişletilir, pikselleştirilip bulanıklaştırılır (plaka geri okunamaz) ve kenarı yumuşak geçişle fotoğrafa
 * karışır.
 */
async function plakaKatmanlari(taban: Buffer, W: number, H: number, alanlar: Alan[]) {
  const katmanlar: sharp.OverlayOptions[] = [];
  for (const a of alanlar) {
    const pay = 0.12;
    const { left, top, width, height } = piksel(
      { x: a.x - a.w * pay, y: a.y - a.h * pay * 1.5, w: a.w * (1 + 2 * pay), h: a.h * (1 + 3 * pay) },
      W,
      H,
    );
    const kisa = Math.min(width, height);
    const kucuk = await sharp(taban)
      .extract({ left, top, width, height })
      .resize(Math.max(2, Math.round(width / 14)), Math.max(2, Math.round(height / 14)), { fit: 'fill' })
      .toBuffer();
    const bulanik = await sharp(kucuk)
      .resize(width, height, { kernel: 'nearest', fit: 'fill' })
      .blur(Math.max(2, kisa / 5))
      .removeAlpha()
      .raw()
      .toBuffer();
    // Yumuşak kenar: içi tam, kenarlara doğru saydamlaşan yuvarlak dikdörtgen
    const kenar = Math.max(2, Math.round(kisa * 0.12));
    const maske = await sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#000"/><rect x="${kenar}" y="${kenar}" width="${Math.max(1, width - 2 * kenar)}" height="${Math.max(1, height - 2 * kenar)}" rx="${kenar}" fill="#fff"/></svg>`,
      ),
    )
      .blur(Math.max(0.5, kenar / 2))
      .extractChannel(0)
      .raw()
      .toBuffer();
    const parca = await sharp(bulanik, { raw: { width, height, channels: 3 } })
      .joinChannel(maske, { raw: { width, height, channels: 1 } })
      .png()
      .toBuffer();
    katmanlar.push({ input: parca, left, top });
  }
  return katmanlar;
}

/** Özgün kopyada plakaları bulanıklaştırır (arka plan ayırıcıya bu kopya gider: plaka hiçbir yere gitmez) */
export async function plakaKapat(ozgun: Buffer, alanlar: Alan[]): Promise<Buffer> {
  if (!alanlar.length) return ozgun;
  const { width: W = 0, height: H = 0 } = await sharp(ozgun).metadata();
  return sharp(ozgun)
    .composite(await plakaKatmanlari(ozgun, W, H, alanlar))
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();
}

/** Sağ altta logo: koyu yarı saydam zemin üzerinde renkli logo (açık ve koyu fotoğrafta okunur) */
async function logoKatmani(W: number, H: number): Promise<sharp.OverlayOptions> {
  const logoW = Math.max(120, Math.min(360, Math.round(W * 0.2)));
  const logo = await sharp(LOGO).resize({ width: logoW }).toBuffer({ resolveWithObject: true });
  const pad = Math.round(logo.info.height * 0.45);
  const zW = logo.info.width + pad * 2;
  const zH = logo.info.height + pad * 2;
  const zemin = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${zW}" height="${zH}"><rect width="${zW}" height="${zH}" rx="${Math.round(zH / 2)}" fill="rgb(16,20,36)" fill-opacity="0.55"/></svg>`,
  );
  const kat = await sharp(zemin)
    .composite([{ input: logo.data, left: pad, top: pad }])
    .png()
    .toBuffer();
  const kenar = Math.round(Math.min(W, H) * 0.03);
  return { input: kat, left: Math.max(0, W - zW - kenar), top: Math.max(0, H - zH - kenar) };
}

/** Arka planı kaldırılamayan fotoğrafın gösterilen kopyası: özgünden, plaka bulanık, sağ altta logo */
export async function gosterimUret(
  ozgun: Buffer,
  alanlar: Alan[],
): Promise<{ govde: Buffer; width: number; height: number }> {
  const taban = await sharp(ozgun)
    .resize({ width: GOSTERIM_EN_COK, withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = taban.info;
  const katmanlar = [...(await plakaKatmanlari(taban.data, W, H, alanlar)), await logoKatmani(W, H)];
  const govde = await sharp(taban.data).composite(katmanlar).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  return { govde, width: W, height: H };
}

/** Stüdyo görünümünün tuvali (talep sayfasındaki görsel alanı 4:3) */
const VITRIN_W = 1600;
const VITRIN_H = 1200;

/**
 * Maskeyi temizler: kenar biraz sıkılaştırılır (arka plandan kalan ince hale düşer) ve yalnızca büyük parçalar (araç) kalır;
 * fotoğrafın kenarındaki komşu aracın tekerleği gibi küçük ayrık parçalar düşer. Bileşenler küçültülmüş ızgarada
 * bulunur (hızlı); en büyüğünün beşte birinden küçük parça atılır.
 */
export function maskeTemizle(maske: Buffer, w: number, h: number): Buffer {
  const out = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++)
    out[i] = Math.round(Math.max(0, Math.min(1, ((maske[i] ?? 0) / 255 - 0.3) / 0.5)) * 255);
  const gw = Math.min(256, w);
  const gh = Math.max(1, Math.round((h * gw) / w));
  const izgara = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const px = Math.min(w - 1, Math.floor(((x + 0.5) * w) / gw));
      const py = Math.min(h - 1, Math.floor(((y + 0.5) * h) / gh));
      izgara[y * gw + x] = (out[py * w + px] ?? 0) > 127 ? 1 : 0;
    }
  const etiket = new Int32Array(gw * gh).fill(-1);
  const alanlar: number[] = [];
  const yigin: number[] = [];
  for (let i = 0; i < gw * gh; i++) {
    if (!izgara[i] || (etiket[i] ?? 0) >= 0) continue;
    const no = alanlar.length;
    let say = 0;
    etiket[i] = no;
    yigin.push(i);
    while (yigin.length) {
      const j = yigin.pop() as number;
      say++;
      const x = j % gw;
      const y = (j - x) / gw;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const k = ny * gw + nx;
        if (izgara[k] && (etiket[k] ?? 0) < 0) {
          etiket[k] = no;
          yigin.push(k);
        }
      }
    }
    alanlar.push(say);
  }
  if (!alanlar.length) return out;
  const enBuyuk = Math.max(...alanlar);
  const tut = new Uint8Array(gw * gh);
  // Tutulan parçalar bir hücre genişletilir: kenar yumuşaklığı ızgara yüzünden kesilmez
  for (let i = 0; i < gw * gh; i++) {
    const no = etiket[i] ?? -1;
    if (no < 0 || (alanlar[no] ?? 0) * 5 < enBuyuk) continue;
    const x = i % gw;
    const y = (i - x) / gw;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < gw && ny < gh) tut[ny * gw + nx] = 1;
      }
  }
  for (let y = 0; y < h; y++) {
    const gy = Math.min(gh - 1, Math.floor((y * gh) / h));
    for (let x = 0; x < w; x++) {
      if (!tut[gy * gw + Math.min(gw - 1, Math.floor((x * gw) / w))]) out[y * w + x] = 0;
    }
  }
  return out;
}

/**
 * Zemin renkleri (sahip isteği, 2 Ocak 2027: "her ilanda rastgele renk, logodaki renklerden olmasın"). Logonun mavi,
 * pembe, sarı ve yeşili kullanılmaz ki logo zeminde kaybolmasın; tonlar sade tutulur. Renk fotoğrafın kimliğinden
 * seçilir (aynı fotoğraf hep aynı renkte, yeniden işlenince de).
 */
export const ZEMIN_RENKLERI = [
  { ad: 'Açık gri', hex: '#eceef2' },
  { ad: 'Kum', hex: '#e7dccb' },
  { ad: 'Taş', hex: '#d3d0ca' },
  { ad: 'Kiremit', hex: '#b5684f' },
  { ad: 'Petrol', hex: '#1f4a55' },
  { ad: 'Füme', hex: '#3b404a' },
  { ad: 'Antrasit', hex: '#24272e' },
] as const;

export function zeminRengi(tohum: string) {
  let h = 2166136261;
  for (let i = 0; i < tohum.length; i++) h = Math.imul(h ^ tohum.charCodeAt(i), 16777619);
  return ZEMIN_RENKLERI[(h >>> 0) % ZEMIN_RENKLERI.length] ?? ZEMIN_RENKLERI[0];
}

const rgbOku = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const tonla = (hex: string, oran: number) =>
  `rgb(${rgbOku(hex)
    .map((v) => Math.round(oran > 0 ? v + (255 - v) * oran : v * (1 + oran)))
    .join(',')})`;
/** Algılanan parlaklık (0–1): koyu zeminde gölge daha koyu */
const parlaklik = (hex: string) => {
  const [r = 0, g = 0, b = 0] = rgbOku(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

/**
 * Kenar rengini düzeltir: yarı saydam kenar piksellerinde eski arka planın rengi kalır (yeni zeminde renkli hale
 * gibi görünür). Kenar rengi, yakındaki tam örtücü araç piksellerinin ortalamasına doğru çekilir.
 */
async function kenarRengi(rgb: Buffer, alfa: Buffer, w: number, h: number): Promise<Buffer> {
  const agirlik = Buffer.alloc(w * h);
  const carpim = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    if ((alfa[i] ?? 0) < 248) continue;
    agirlik[i] = 255;
    carpim[i * 3] = rgb[i * 3] ?? 0;
    carpim[i * 3 + 1] = rgb[i * 3 + 1] ?? 0;
    carpim[i * 3 + 2] = rgb[i * 3 + 2] ?? 0;
  }
  const bulanik = (b: Buffer, channels: 1 | 3) =>
    sharp(b, { raw: { width: w, height: h, channels } })
      .blur(6)
      .raw()
      .toBuffer();
  const [bA, bC] = await Promise.all([bulanik(agirlik, 1), bulanik(carpim, 3)]);
  const out = Buffer.from(rgb);
  for (let i = 0; i < w * h; i++) {
    const a = (alfa[i] ?? 0) / 255;
    const ag = bA[i] ?? 0;
    if (a >= 0.97 || a === 0 || ag < 3) continue;
    const t = Math.max(0, Math.min(1, (a - 0.5) / 0.47));
    for (let c = 0; c < 3; c++) {
      const tahmin = Math.min(255, ((bC[i * 3 + c] ?? 0) * 255) / ag);
      out[i * 3 + c] = Math.round((rgb[i * 3 + c] ?? 0) * t + tahmin * (1 - t));
    }
  }
  return out;
}

/**
 * Stüdyo görünümü: araç maskesiyle kesilir, kenar rengi düzeltilir, ortalanır ve gölgesiyle düz renkli zemine konur;
 * zeminin üst kısmında Rengarenksite'nin renkli işareti. Zemin rengi `tohum`dan (fotoğrafın kimliği). `kapali` plakası
 * kapatılmış kopyadır; araç bulunamazsa (maske boş) null döner.
 */
export async function vitrinUret(
  kapali: Buffer,
  maske: Buffer,
  tohum: string,
): Promise<{ govde: Buffer; width: number; height: number } | null> {
  const rgb = await sharp(kapali).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = rgb.info;
  if (maske.length !== w * h) throw new Error('Maske fotoğrafla aynı boyda değil');
  const alfa = maskeTemizle(maske, w, h);
  const renk = await kenarRengi(rgb.data, alfa, w, h);
  const rgba = Buffer.alloc(w * h * 4);
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let i = 0; i < w * h; i++) {
    const a = alfa[i] ?? 0;
    rgba[i * 4] = renk[i * 3] ?? 0;
    rgba[i * 4 + 1] = renk[i * 3 + 1] ?? 0;
    rgba[i * 4 + 2] = renk[i * 3 + 2] ?? 0;
    rgba[i * 4 + 3] = a;
    if (a > 25) {
      const x = i % w;
      const y = (i - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  // Araç fotoğrafın yüzde birinden küçükse ayırıcı aracı bulamamıştır
  if (x1 < 0 || (x1 - x0 + 1) * (y1 - y0 + 1) < w * h * 0.01) return null;
  const kw = x1 - x0 + 1;
  const kh = y1 - y0 + 1;
  const W = VITRIN_W;
  const H = VITRIN_H;
  // Küçük fotoğraf en çok 2,5 kat büyütülür (daha fazlası bulanıklaşır)
  const olcek = Math.min((W * 0.84) / kw, (H * 0.62) / kh, 2.5);
  const aw = Math.max(1, Math.round(kw * olcek));
  const ah = Math.max(1, Math.round(kh * olcek));
  const arac = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: x0, top: y0, width: kw, height: kh })
    .resize(aw, ah)
    .png()
    .toBuffer();
  // Araç logonun altında kalan alanın ortasında (logo üstte, tuvalin yüzde 7–19'u)
  const ust = Math.round(H * 0.6 - ah / 2);
  const alt = ust + ah;
  const zemin = zeminRengi(tohum);
  const koyu = parlaklik(zemin.hex) < 0.45;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="z" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tonla(zemin.hex, 0.07)}"/><stop offset="0.6" stop-color="${zemin.hex}"/><stop offset="1" stop-color="${tonla(zemin.hex, -0.12)}"/></linearGradient><radialGradient id="g" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#000" stop-opacity="${koyu ? 0.55 : 0.36}"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#z)"/><ellipse cx="${W / 2}" cy="${alt - ah * 0.02}" rx="${aw * 0.55}" ry="${Math.max(18, Math.round(ah * 0.07))}" fill="url(#g)"/></svg>`;
  const logoW = Math.round(W * 0.2);
  const isaret = await sharp(ZEMIN_ISARET).resize({ width: logoW }).png().toBuffer();
  const govde = await sharp(Buffer.from(svg))
    .composite([
      { input: isaret, left: Math.round((W - logoW) / 2), top: Math.round(H * 0.07) },
      { input: arac, left: Math.round((W - aw) / 2), top: ust },
    ])
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
  return { govde, width: W, height: H };
}

/** Depodaki dosyayı belleğe okur */
export async function akisOku(akis: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const parca: Buffer[] = [];
  for await (const p of akis) parca.push(Buffer.from(p));
  return Buffer.concat(parca);
}
