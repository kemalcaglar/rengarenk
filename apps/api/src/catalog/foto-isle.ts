import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import type { Alan } from './plaka.js';

/**
 * Katalog fotoğrafının işlenmesi (Karar 34; sahip kararı, 14 Aralık 2026): özgün kopya (yönü düzeltilmiş, konum gibi
 * meta veriler atılmış) saklanır; gösterilen kopyada plaka alanları bulanık ve sağ altta Rengarenksite logosu vardır.
 * Alanlar değişince gösterilen kopya özgünden yeniden üretilir.
 */

export const FOTO_EN_AZ_GENISLIK = 640;
/** Özgün kopyanın uzun kenarı en çok (telefon fotoğrafları küçültülür) */
const OZGUN_EN_COK = 2400;
/** Gösterilen kopyanın genişliği en çok */
const GOSTERIM_EN_COK = 1600;

const LOGO = readFileSync(fileURLToPath(new URL('../../assets/logo/filigran.png', import.meta.url)));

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

/** Alanları pikselleştirip bulanıklaştırır: plaka geri okunamaz */
async function bulaniklastir(
  taban: Buffer,
  W: number,
  H: number,
  alanlar: Alan[],
): Promise<sharp.OverlayOptions[]> {
  const parcalar: sharp.OverlayOptions[] = [];
  for (const a of alanlar) {
    const left = Math.max(0, Math.min(W - 1, Math.round(a.x * W)));
    const top = Math.max(0, Math.min(H - 1, Math.round(a.y * H)));
    const width = Math.max(4, Math.min(W - left, Math.round(a.w * W)));
    const height = Math.max(4, Math.min(H - top, Math.round(a.h * H)));
    const kucuk = await sharp(taban)
      .extract({ left, top, width, height })
      .resize(Math.max(1, Math.round(width / Math.max(6, width / 10))), undefined, { kernel: 'nearest' })
      .toBuffer();
    const parca = await sharp(kucuk)
      .resize(width, height, { kernel: 'nearest', fit: 'fill' })
      .blur(Math.max(2, Math.round(Math.min(width, height) / 8)))
      .toBuffer();
    parcalar.push({ input: parca, left, top });
  }
  return parcalar;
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

/** Gösterilen kopya: özgünden, alanlar bulanık, logo basılı */
export async function gosterimUret(
  ozgun: Buffer,
  alanlar: Alan[],
): Promise<{ govde: Buffer; width: number; height: number }> {
  const taban = await sharp(ozgun)
    .resize({ width: GOSTERIM_EN_COK, withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = taban.info;
  const katmanlar = [...(await bulaniklastir(taban.data, W, H, alanlar)), await logoKatmani(W, H)];
  const govde = await sharp(taban.data).composite(katmanlar).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  return { govde, width: W, height: H };
}

/** Depodaki dosyayı belleğe okur */
export async function akisOku(akis: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const parca: Buffer[] = [];
  for await (const p of akis) parca.push(Buffer.from(p));
  return Buffer.concat(parca);
}
