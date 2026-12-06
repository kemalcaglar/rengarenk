import type { SecretBox } from '../staff/secret-box.js';

const GUN = 86_400_000;

/**
 * Garaj dosyalarının (fotoğraf, ekspertiz) bağlantısı (Karar 60, 61). Garaj herkese açık değildir: bağlantıyı yalnızca
 * aracı gören kişi (sahibi, aracın iletildiği alıcı, takaslı talebe bakan) alır. Bağlantı imzalı ve süreli olduğu için
 * kimliği tahmin eden biri dosyayı açamaz; sayfa her açıldığında yenisi üretilir.
 */
export function garajLinki(box: SecretBox, tur: 'foto' | 'ekspertiz', id: string, gun = 7): string {
  const e = Math.floor((Date.now() + gun * GUN) / 1000);
  const s = box.digest(`${tur}:${id}:${e}`).slice(0, 32);
  return `/garaj/${tur === 'foto' ? 'fotolar' : 'ekspertiz'}/${id}?e=${e}&s=${s}`;
}

export function garajImzasi(
  box: SecretBox,
  tur: 'foto' | 'ekspertiz',
  id: string,
  e: string,
  s: string,
): boolean {
  const n = Number(e);
  if (!Number.isInteger(n) || n * 1000 < Date.now() || !/^[0-9a-f]{32}$/.test(s)) return false;
  return box.digest(`${tur}:${id}:${n}`).slice(0, 32) === s;
}
