import { kasaninTipleri } from './sihirbaz.js';

/**
 * Kasa kuşakları (sihirbazın 3. adımı ve konsol › Teknik özellikler; sahip isteği, 8 Aralık 2026: ikisi aynı kasaları
 * göstermeli). Seri ayrıntısındaki kuşaklar nesil kodu ve makyaj sırasına göre gruplanır (gövde tipleri tek seçenekte);
 * kodu olmayan kuşak kendi başına bir kasadır ve adı kasa tipidir.
 */
export interface KasaKusagi {
  value: string;
  /** Son 15 yılda satışta olan kasa (varsayılan olarak gösterilir) */
  yeni?: boolean;
  label: string;
  /** "2016–2020" ya da "2020 ve sonrası" */
  alt: string;
  min: number;
  max: number;
  /** Kuşağın gövdeleri (açık kaynak; bilinmiyorsa null): kasa tipi seçeneklerini daraltır */
  govdeler: (string | null)[];
}

export interface KusakSatiri {
  key: string;
  code: string | null;
  body: string | null;
  facelift: number | null;
  startYear: number;
  endYear: number | null;
}

/** Seri ayrıntısının kuşaklarından kasalar; motor sürümünün yılları verilirse yalnızca o yıllarla örtüşenler */
export function kasaKusaklari(
  generations: readonly KusakSatiri[],
  modelYillari: readonly number[] | undefined,
  buYil: number,
): KasaKusagi[] {
  const gruplar = new Map<string, KasaKusagi>();
  for (const g of generations) {
    const bitis = g.endYear ?? buYil;
    if (modelYillari?.length && !modelYillari.some((y) => y >= g.startYear && y <= bitis)) continue;
    const value = g.code ? `${g.code}:${g.facelift ?? 0}` : g.key;
    // Kodu olmayan kuşakta kaynaktaki İngilizce ad yerine kasa tipi yazılır (yıllar ikinci satırda)
    const label = g.code
      ? `${g.code} · ${g.facelift ? (g.facelift > 1 ? `${g.facelift}. makyaj` : 'makyajlı') : 'makyajsız'}`
      : (g.body ?? 'Kasa');
    const eski = gruplar.get(value);
    const min = Math.min(eski?.min ?? g.startYear, g.startYear);
    const max = Math.max(eski?.max ?? bitis, bitis);
    gruplar.set(value, {
      value,
      govdeler: [...(eski?.govdeler ?? []), g.body],
      label,
      yeni: max >= buYil - 15,
      min,
      max,
      alt: max >= buYil ? `${min} ve sonrası` : `${min}–${max}`,
    });
  }
  return [...gruplar.values()].sort((a, b) => a.min - b.min || a.label.localeCompare(b.label, 'tr'));
}

/** Kasanın tek kasa tipi ("sedan"); gövdesi bilinmiyorsa ya da birden çok tipteyse null */
export function kasaGovdesi(govdeler: readonly (string | null)[] | undefined): string | null {
  const t = kasaninTipleri(govdeler);
  return t?.size === 1 ? ([...t][0] as string) : null;
}
