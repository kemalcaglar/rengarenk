'use client';

import { type PointerEvent, useRef, useState } from 'react';
import stil from './plaka.module.css';

export interface Alan {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Bir fotoğrafta en çok işaretlenecek alan (API ile aynı) */
const EN_COK = 10;

/**
 * Plaka işaretleme (Karar 34): özgün fotoğrafın üzerinde sürükleyerek plakanın çevresine kutu çizilir. Otomatik bulunan
 * alanlar baştan gelir; yanlışsa silinir, eksikse eklenir. Kaydedince API özgün kopyadan bütün kutuları
 * bulanıklaştırır ve gösterilen kopyayı yeniden üretir.
 */
export function PlakaDuzenle({
  src,
  baslik,
  ilk,
  kaydet,
  kapat,
}: {
  src: string;
  baslik: string;
  ilk: Alan[];
  kaydet: (alanlar: Alan[]) => Promise<void>;
  kapat: () => void;
}) {
  const [alanlar, setAlanlar] = useState<Alan[]>(ilk);
  const [cizim, setCizim] = useState<Alan | null>(null);
  const [busy, setBusy] = useState(false);
  const bas = useRef<{ x: number; y: number } | null>(null);
  const kutu = useRef<HTMLDivElement>(null);

  const oran = (e: PointerEvent) => {
    const r = kutu.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  };
  const yuzde = (n: number) => `${(n * 100).toFixed(2)}%`;
  const ciz = (a: Alan, i: number | null) => (
    <span
      key={i ?? 'yeni'}
      className={stil.metin1}
      style={{ left: yuzde(a.x), top: yuzde(a.y), width: yuzde(a.w), height: yuzde(a.h) }}
    >
      {i !== null ? (
        <button
          type="button"
          aria-label={`${i + 1}. alanı kaldır`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setAlanlar((l) => l.filter((_, j) => j !== i))}
          className={stil.dugme1}
        >
          ×
        </button>
      ) : null}
    </span>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Plakayı bulanıklaştır · ${baslik}`}
      className={stil.kutu1}
    >
      <div className={`k-panel ${stil.kutu2}`}>
        <h2 className={stil.baslik1}>Plakayı bulanıklaştır</h2>
        <p className={`k-sub ${stil.metin2}`}>
          {baslik}. Plakanın çevresine sürükleyerek kutu çiz; okunan her plaka ve yüz için ayrı kutu. Yanlış
          kutuyu × ile sil. Kaydedince kutular (biraz genişletilerek) bulanıklaşır ve görsel yeniden
          hazırlanır; özgün kopya saklanır.
        </p>
        <div
          ref={kutu}
          onPointerDown={(e) => {
            if (alanlar.length >= EN_COK) return;
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            bas.current = oran(e);
            setCizim({ ...bas.current, w: 0, h: 0 });
          }}
          onPointerMove={(e) => {
            if (!bas.current) return;
            const p = oran(e);
            setCizim({
              x: Math.min(p.x, bas.current.x),
              y: Math.min(p.y, bas.current.y),
              w: Math.abs(p.x - bas.current.x),
              h: Math.abs(p.y - bas.current.y),
            });
          }}
          onPointerUp={() => {
            if (cizim && cizim.w > 0.01 && cizim.h > 0.01) setAlanlar((l) => [...l, cizim]);
            bas.current = null;
            setCizim(null);
          }}
          className={stil.kutu3}
        >
          {/* biome-ignore lint/performance/noImgElement: depodaki kopya, işaretleme için özgün oran gerekir */}
          <img src={src} alt={baslik} draggable={false} className={stil.gorsel1} />
          {alanlar.map((a, i) => ciz(a, i))}
          {cizim ? ciz(cizim, null) : null}
        </div>
        <div className={stil.kutu4}>
          <span className={stil.metin3}>
            {alanlar.length} alan işaretli{alanlar.length >= EN_COK ? ` (en çok ${EN_COK})` : ''}
          </span>
          <button type="button" className="k-btn-line" onClick={kapat} disabled={busy}>
            Vazgeç
          </button>
          <button
            type="button"
            className="k-btn-ok"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await kaydet(alanlar);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'İşleniyor…' : alanlar.length ? 'Bulanıklaştır ve kaydet' : 'Bulanık alan olmadan kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
}
