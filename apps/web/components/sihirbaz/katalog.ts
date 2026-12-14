'use client';

import type { KatalogAlanDegeri } from '@rengarenk/shared';
import { useEffect, useState } from 'react';
import { API } from '../../lib/istemci';

export type KatalogDegeri = KatalogAlanDegeri;

/**
 * Talep kategorisinin katalog kategorisi. Ticari alt kategoriler ticari kataloğu, hasarlı talep seçilen araç
 * türünün kataloğunu kullanır.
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

const varOnbellek = new Map<string, Promise<boolean>>();

/**
 * Kategorinin katalog dosyası yüklendi mi (sahip kararı, 14 Aralık 2026). Yüklenmediyse marka ve model elle yazılır.
 * Yüklenirken null.
 */
export function useKatalogVar(kategori: string | undefined): boolean | null {
  const [v, setV] = useState<boolean | null>(null);
  useEffect(() => {
    if (!kategori) {
      setV(false);
      return;
    }
    let canli = true;
    setV(null);
    let p = varOnbellek.get(kategori);
    if (!p) {
      p = fetch(`${API}/catalog/var/${kategori}`)
        .then((r) => (r.ok ? r.json() : { katalog: false }))
        .then((r: { katalog: boolean }) => r.katalog)
        .catch(() => false);
      varOnbellek.set(kategori, p);
    }
    p.then((x) => canli && setV(x));
    return () => {
      canli = false;
    };
  }, [kategori]);
  return v;
}

export interface KatalogAdlari {
  marka: string | null;
  model: string | null;
  motor: string | null;
  versiyon: string | null;
}

const adOnbellek = new Map<string, Promise<KatalogAdlari>>();

/** Seçilen anahtarların adları (özet ve önizleme); elle yazılmış değerde adlar zaten değerin kendisi */
export function useKatalogAdlari(
  v: KatalogDegeri | undefined,
  ek: { motor?: string; versiyon?: string } = {},
): KatalogAdlari {
  const bos: KatalogAdlari = { marka: null, model: null, motor: null, versiyon: null };
  const q = new URLSearchParams();
  if (v && !v.elle) {
    q.set('marka', v.make);
    if (v.series) q.set('model', v.series);
    if (ek.motor) q.set('motor', ek.motor);
    if (ek.versiyon) q.set('versiyon', ek.versiyon);
  }
  const sorgu = q.toString();
  const [adlar, setAdlar] = useState<KatalogAdlari>(bos);
  useEffect(() => {
    if (!sorgu) return;
    let canli = true;
    let p = adOnbellek.get(sorgu);
    if (!p) {
      p = fetch(`${API}/catalog/adlar?${sorgu}`).then((r) => {
        if (!r.ok) throw new Error('Katalog okunamadı');
        return r.json() as Promise<KatalogAdlari>;
      });
      p.catch(() => adOnbellek.delete(sorgu));
      adOnbellek.set(sorgu, p);
    }
    p.then((x) => canli && setAdlar(x)).catch(() => undefined);
    return () => {
      canli = false;
    };
  }, [sorgu]);
  if (v?.elle) return { ...bos, marka: v.make, model: v.series ?? null };
  return sorgu ? adlar : bos;
}
