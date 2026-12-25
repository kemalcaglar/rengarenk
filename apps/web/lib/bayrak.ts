'use client';

import type { ClientFlags, FeatureFlagKey, MaintenanceArea } from '@rengarenk/shared';
import { useEffect, useState } from 'react';
import { istek } from './istemci';

/** Özellik anahtarları (T13) sayfa başına bir kez okunur; okunamazsa kapalı sayılır */
let bekleyen: Promise<ClientFlags | null> | null = null;
export function bayraklar(): Promise<ClientFlags | null> {
  bekleyen ??= istek<ClientFlags>('/flags').catch(() => {
    bekleyen = null;
    return null;
  });
  return bekleyen;
}

/** Anahtar bu kişi için açık mı? Bakılırken `false` */
export function useBayrak(key: FeatureFlagKey): boolean {
  const [acik, setAcik] = useState(false);
  useEffect(() => {
    let canli = true;
    bayraklar().then((f) => canli && setAcik(Boolean(f?.flags[key])));
    return () => {
      canli = false;
    };
  }, [key]);
  return acik;
}

/** Bakım alanı açık mı (ör. `uyelik`)? Bakılırken ve okunamazsa `false` */
export function useBakim(alan: MaintenanceArea): boolean {
  const [acik, setAcik] = useState(false);
  useEffect(() => {
    let canli = true;
    bayraklar().then((f) => canli && setAcik(Boolean(f?.bakim[alan])));
    return () => {
      canli = false;
    };
  }, [alan]);
  return acik;
}
