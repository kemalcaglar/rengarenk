/** Talep alternatifinin kasa kuşağı ve yıl aralığı: talep sayfasının teknik sekmesi ve ajanın teknik kontrolü aynı kuralı kullanır */

export interface KasaKusagi {
  key: string;
  code: string | null;
  facelift: number | null;
  startYear: number;
  endYear: number | null;
  source: string;
}

/** Alternatifteki kasa değerine ("KOD:makyaj" ya da kuşak anahtarı) uyan kuşaklar */
export function kasaGrubu<T extends KasaKusagi>(gens: readonly T[], v: string): T[] {
  const m = /^([^:/]+):(\d+)$/.exec(v);
  return m
    ? gens.filter((g) => g.source !== 'wikidata' && g.code === m[1] && (g.facelift ?? 0) === Number(m[2]))
    : gens.filter((g) => g.key === v);
}

/** Kuşakların yıl aralığı (sürenin sonu yoksa bu yıl) */
export function grupAraligi(grup: readonly KasaKusagi[], yil: number): [number, number] | null {
  if (!grup.length) return null;
  return [Math.min(...grup.map((g) => g.startYear)), Math.max(...grup.map((g) => g.endYear ?? yil))];
}

/**
 * Alternatifin teknik özellik aralığı: seçilen kasaların yılları, kasa yoksa talepteki yıl aralığı, o da yoksa null
 * (bütün yıllar).
 */
export function alternatifAraligi(
  gens: readonly KasaKusagi[],
  a: Record<string, unknown>,
  yil: number,
): [number, number] | null {
  const kasaYil = ((a.kasa as string[] | undefined) ?? [])
    .map((v) => grupAraligi(kasaGrubu(gens, v), yil))
    .filter((x): x is [number, number] => x !== null);
  if (kasaYil.length) return [Math.min(...kasaYil.map((x) => x[0])), Math.max(...kasaYil.map((x) => x[1]))];
  const y = a.yil as { min?: number; max?: number } | undefined;
  return y?.min || y?.max ? [y.min ?? y.max ?? yil, y.max ?? y.min ?? yil] : null;
}
