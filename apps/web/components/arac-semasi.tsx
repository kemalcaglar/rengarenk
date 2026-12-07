'use client';

import {
  BOYA_AYNA,
  BOYA_SEMA_GENISLIK,
  BOYA_SEMA_GOVDE,
  BOYA_SEMA_PARCALARI,
  BOYA_SEMA_RENK,
  BOYA_SEMA_SUSLER,
  BOYA_SEMA_TEKERLER,
  BOYA_SEMA_YUKSEKLIK,
  boyaEtiketYeri,
  boyaGorunum,
  boyaLejanti,
  PAINT_PARTS,
  PAINT_STATES,
} from '@rengarenk/shared';
import { cx } from '../lib/cx';
import stil from './arac-semasi.module.css';

/**
 * Üstten açılmış araç şeması (ortak çizim `boya-semasi.ts`; sahibin şeması, 7 Aralık 2026): parçalar durum rengine
 * boyanır, boyalıda B, lokal boyalıda LB, değişende D yazar. `onParca` verilirse parçaya tıklanınca durumu değişir.
 * Değeri olmayan parça orijinaldir. Lejant şemanın üstündedir.
 */
export function AracSemasiGorunum({
  parts,
  etiket,
  genislik = 300,
  lejant = false,
  onParca,
}: {
  parts: Record<string, string | undefined>;
  etiket: string;
  genislik?: number;
  /** Şemanın üstünde renk açıklaması */
  lejant?: boolean;
  onParca?: (key: string) => void;
}) {
  const ad = (k: string) => PAINT_PARTS.find((p) => p.key === k)?.ad ?? k;
  const durumAd = (k: string) =>
    PAINT_STATES.find((s) => s.key === (parts[k] ?? 'orijinal'))?.ad ?? 'Orijinal';
  const parca = (p: (typeof BOYA_SEMA_PARCALARI)[number]) => {
    const g = boyaGorunum(parts[p.key]);
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: fareyle kısayol; klavye ve ekran okuyucu için aynı seçim şemanın yanındaki parça düğmelerinde
      <path
        key={p.key}
        d={p.d}
        style={{ fill: g.dolgu }}
        stroke="#FFFFFF"
        strokeWidth={2}
        className={onParca ? stil.tiklanir : undefined}
        onClick={onParca ? () => onParca(p.key) : undefined}
      >
        <title>{`${ad(p.key)}: ${durumAd(p.key)}`}</title>
      </path>
    );
  };
  const sus = (s: { d: string }, renk: string) => <path key={s.d} d={s.d} style={{ fill: renk }} />;
  return (
    <div className={stil.kutu}>
      {lejant ? <BoyaLejanti /> : null}
      <svg
        width={genislik}
        height={Math.round((genislik * BOYA_SEMA_YUKSEKLIK) / BOYA_SEMA_GENISLIK)}
        viewBox={`0 0 ${BOYA_SEMA_GENISLIK} ${BOYA_SEMA_YUKSEKLIK}`}
        role="img"
        aria-label={etiket}
        className={stil.gorsel1}
      >
        <g pointerEvents="none">
          {BOYA_SEMA_GOVDE.filter((s) => !s.ayna).map((s) => sus(s, BOYA_SEMA_RENK.govde))}
          <g transform={BOYA_AYNA}>
            {BOYA_SEMA_GOVDE.filter((s) => s.ayna).map((s) => sus(s, BOYA_SEMA_RENK.govde))}
          </g>
        </g>
        {BOYA_SEMA_PARCALARI.filter((p) => !p.ayna).map(parca)}
        <g transform={BOYA_AYNA}>{BOYA_SEMA_PARCALARI.filter((p) => p.ayna).map(parca)}</g>
        <g pointerEvents="none">
          {BOYA_SEMA_SUSLER.filter((s) => !s.ayna).map((s) => sus(s, BOYA_SEMA_RENK.cam))}
          <g transform={BOYA_AYNA}>
            {BOYA_SEMA_SUSLER.filter((s) => s.ayna).map((s) => sus(s, BOYA_SEMA_RENK.cam))}
          </g>
          {BOYA_SEMA_TEKERLER.map((t) => (
            <circle
              key={`${t.cx}-${t.cy}-${t.ayna ? 'sag' : 'sol'}`}
              cx={t.ayna ? BOYA_SEMA_GENISLIK - t.cx : t.cx}
              cy={t.cy}
              r={t.r}
              style={{ fill: BOYA_SEMA_RENK.teker }}
              stroke="#FFFFFF"
              strokeWidth="3"
            />
          ))}
          {BOYA_SEMA_PARCALARI.map((p) => {
            const harf = boyaGorunum(parts[p.key]).harf;
            if (!harf) return null;
            const [x, y] = boyaEtiketYeri(p);
            const boy = p.kucuk ? 12 : 15;
            return (
              <text
                key={p.key}
                x={x}
                y={y + boy * 0.36}
                textAnchor="middle"
                fontSize={boy}
                fontWeight="800"
                style={{ fill: '#FFFFFF' }}
              >
                {harf}
              </text>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

/** Şemanın renk açıklaması (sahibin şeması): Orijinal, Lokal Boyalı, Boyalı, Değişen */
export function BoyaLejanti({ className }: { className?: string }) {
  return (
    <ul className={cx(stil.lejant, className)} aria-label="Renklerin anlamı">
      {boyaLejanti().map((s) => (
        <li key={s.key} className={stil.lejantOge} style={{ color: s.renk }}>
          <span aria-hidden="true" className={stil.nokta} style={{ background: s.renk }} />
          {s.ad}
        </li>
      ))}
    </ul>
  );
}
