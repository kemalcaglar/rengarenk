import { type KasaKusagi, type KatalogTipi, kasaKusaklari, type TeknikOzet } from '@rengarenk/shared';
import { useEffect, useState } from 'react';
import { API } from './api';

export interface KatalogDegeri {
  make: string;
  series?: string;
  model?: string;
}
interface Satir {
  id: string;
  key: string;
  name: string;
}
interface SeriDetay {
  id: string;
  key: string;
  name: string;
  make: Satir;
  /** Motor sürümleri; `teknik`: Türkiye'de satılan tiplerin Avrupa onay değerleri (yoksa null) */
  models: (Satir & { years: number[]; teknik?: TeknikOzet | null })[];
  generations: {
    key: string;
    name: string;
    code: string | null;
    body: string | null;
    facelift: number | null;
    startYear: number;
    endYear: number | null;
  }[];
  trims: (Satir & { years: number[]; modelIds: string[] })[];
  /**
   * Tip başına motor sürümü, paket (`trimId`), yakıt, vites, çekiş (`drive`) ve kasa tipi (`body`: talep şemasındaki
   * değer, sedan, station_wagon …); çekiş ve kasa tipi yalnızca kesinse dolu (kasa ve pakete göre seçenek daraltma)
   */
  tipler?: (KatalogTipi & { modelId: string; trimId: string | null; drive: string | null })[];
}

/** Kasa kuşağı grubu: "G20 · makyajlı", 2022 ve sonrası (ortak `kasaKusaklari`) */
export type Kusak = KasaKusagi;

const al = async <T>(path: string): Promise<T> => {
  const r = await fetch(`${API}${path}`);
  if (!r.ok) throw new Error('Katalog okunamadı');
  return (await r.json()) as T;
};

/**
 * Talep kategorisinin katalog kategorisi. Ticari alt kategoriler ticari kataloğu, hasarlı talep seçilen araç
 * türünün kataloğunu kullanır; katalogda kayıt yoksa bütün markalar gösterilir.
 */
export function katalogKategorisi(slug: string, ust: string | null, aracTuru?: unknown): string | undefined {
  if (ust === 'ticari') return 'ticari';
  if (slug === 'hasarli') {
    const m: Record<string, string> = {
      otomobil: 'otomobil',
      arazi: 'arazi-suv-pickup',
      elektrikli: 'elektrikli',
      motosiklet: 'motosiklet',
      minivan: 'minivan-panelvan',
      ticari: 'ticari',
    };
    return typeof aracTuru === 'string' ? m[aracTuru] : undefined;
  }
  if (slug === 'kiralik') return 'otomobil';
  return slug;
}

const yil = new Date().getFullYear();

/** Katalog seçimini adım adım yükler; seçilen anahtarların adlarını da verir. */
export function useKatalog(kategori: string | undefined, v: KatalogDegeri | undefined) {
  const [makes, setMakes] = useState<Satir[] | null>(null);
  const [series, setSeries] = useState<Satir[] | null>(null);
  const [models, setModels] = useState<(Satir & { years?: number[] })[] | null>(null);
  const [detail, setDetail] = useState<SeriDetay | null>(null);

  useEffect(() => {
    let alive = true;
    setMakes(null);
    (async () => {
      let m = kategori ? await al<Satir[]>(`/catalog/makes?kategori=${kategori}`).catch(() => []) : [];
      if (m.length === 0) m = await al<Satir[]>('/catalog/makes');
      if (alive) setMakes(m);
    })().catch(() => alive && setMakes([]));
    return () => {
      alive = false;
    };
  }, [kategori]);

  const make = makes?.find((m) => m.key === v?.make);
  useEffect(() => {
    let alive = true;
    setSeries(null);
    setModels(null);
    if (!make) return;
    const q = kategori ? `?kategori=${kategori}` : '';
    (async () => {
      const s = await al<Satir[]>(`/catalog/makes/${make.id}/series${q}`);
      if (!alive) return;
      setSeries(s);
      // Seri katmanı olmayan kategoriler (motosiklet, ATV): markanın modelleri
      if (s.length === 0) setModels(await al<Satir[]>(`/catalog/makes/${make.id}/models${q}`));
    })().catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [make, kategori]);

  const seri = series?.find((s) => s.key === v?.series);
  useEffect(() => {
    let alive = true;
    setDetail(null);
    if (!seri) return;
    al<SeriDetay>(`/catalog/series/${seri.id}`)
      .then((d) => {
        if (!alive) return;
        setDetail(d);
        setModels(d.models);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [seri]);

  const model = models?.find((m) => m.key === v?.model);
  const modelYillari = (model as { years?: number[] } | undefined)?.years;

  // Kasa kuşakları: nesil kodu ve makyaj sırasına göre gruplanır (gövde tipleri tek seçenekte)
  const kusaklar = kasaKusaklari(detail?.generations ?? [], modelYillari, yil);

  return {
    makes,
    series,
    models,
    detail,
    kusaklar,
    /** Seçilen modelin (ya da serinin) paketleri */
    paketler: (detail?.trims ?? []).filter((t) => !model || t.modelIds.includes(model.id)),
    adlar: { make: make?.name, series: seri?.name, model: model?.name },
    /** Seçilen motor sürümünün (yoksa serinin) tipleri: paket, yakıt, vites, çekiş, kasa tipi ve yılları */
    tipler: (detail?.tipler ?? []).filter((t) => !model || t.modelId === model.id),
    /** Seçilen motor sürümünün teknik özeti */
    teknik: (model as { teknik?: TeknikOzet | null } | undefined)?.teknik ?? null,
    hazir: makes !== null,
  };
}
