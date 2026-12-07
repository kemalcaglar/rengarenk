'use client';

import {
  BOYA_AYNA,
  BOYA_SEMA_GENISLIK,
  BOYA_SEMA_PARCALARI,
  BOYA_SEMA_SUSLER,
  BOYA_SEMA_YUKSEKLIK,
  boyaLejanti,
  boyaRengi,
  PAINT_PARTS,
  PAINT_STATES,
} from '@rengarenk/shared';
import { cx } from '../lib/cx';
import stil from './arac-semasi.module.css';

type Bos = 'orijinal' | 'belirtilmemis';

/**
 * Üstten açılmış araç şeması (ortak çizim `boya-semasi.ts`; sahip isteği, 7 Aralık 2026): parçalar durum rengine
 * boyanır, lokal boya kesikli çizgiyle de ayrılır. `onParca` verilirse parçaya tıklanınca durumu değişir. `bos`:
 * değeri olmayan parça alıcı tercihinde orijinal, garaj ve portföy beyanında "belirtilmemiş" (gri).
 */
export function AracSemasiGorunum({
  parts,
  etiket,
  bos = 'orijinal',
  genislik = 300,
  lejant = false,
  onParca,
}: {
  parts: Record<string, string | undefined>;
  etiket: string;
  bos?: Bos;
  genislik?: number;
  /** Şemanın altında renk açıklaması */
  lejant?: boolean;
  onParca?: (key: string) => void;
}) {
  const ad = (k: string) => PAINT_PARTS.find((p) => p.key === k)?.ad ?? k;
  const durumAd = (k: string) => PAINT_STATES.find((s) => s.key === (parts[k] ?? bos))?.ad ?? 'Belirtilmemiş';
  const parca = (p: (typeof BOYA_SEMA_PARCALARI)[number]) => {
    const lokal = (parts[p.key] ?? bos) === 'lokal';
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: fareyle kısayol; klavye ve ekran okuyucu için aynı seçim şemanın yanındaki parça düğmelerinde
      <path
        key={p.key}
        d={p.d}
        style={{ fill: boyaRengi(parts[p.key], bos) }}
        stroke={lokal ? '#C9A400' : '#B9C0CD'}
        strokeWidth={lokal ? 1.6 : 1.2}
        strokeDasharray={lokal ? '5 3' : undefined}
        className={onParca ? stil.tiklanir : undefined}
        onClick={onParca ? () => onParca(p.key) : undefined}
      >
        <title>{`${ad(p.key)}: ${durumAd(p.key)}`}</title>
      </path>
    );
  };
  return (
    <div className={stil.kutu}>
      <svg
        width={genislik}
        height={Math.round((genislik * BOYA_SEMA_YUKSEKLIK) / BOYA_SEMA_GENISLIK)}
        viewBox={`0 0 ${BOYA_SEMA_GENISLIK} ${BOYA_SEMA_YUKSEKLIK}`}
        role="img"
        aria-label={etiket}
        className={stil.gorsel1}
      >
        {BOYA_SEMA_PARCALARI.filter((p) => !p.ayna).map(parca)}
        <g transform={BOYA_AYNA}>{BOYA_SEMA_PARCALARI.filter((p) => p.ayna).map(parca)}</g>
        <g pointerEvents="none">
          {BOYA_SEMA_SUSLER.filter((s) => !s.ayna).map((s) => (
            <path key={s.d} d={s.d} fill="#FFFFFF" stroke="#B9C0CD" strokeWidth="1" />
          ))}
          <g transform={BOYA_AYNA}>
            {BOYA_SEMA_SUSLER.filter((s) => s.ayna).map((s) => (
              <path key={s.d} d={s.d} fill="#FFFFFF" stroke="#B9C0CD" strokeWidth="1" />
            ))}
          </g>
        </g>
      </svg>
      {lejant ? <BoyaLejanti bos={bos} /> : null}
    </div>
  );
}

/** Şemanın renk açıklaması: Belirtilmemiş, Değişen, Orijinal, Boyalı, Lokal boyalı */
export function BoyaLejanti({ bos = 'orijinal', className }: { bos?: Bos; className?: string }) {
  return (
    <ul className={cx(stil.lejant, className)} aria-label="Renklerin anlamı">
      {boyaLejanti(bos).map((s) => (
        <li key={s.key} className={stil.lejantOge}>
          <span
            aria-hidden="true"
            className={cx(stil.nokta, s.kesikli ? stil.kesikli : undefined)}
            style={{ background: s.renk }}
          />
          {s.ad}
        </li>
      ))}
    </ul>
  );
}
