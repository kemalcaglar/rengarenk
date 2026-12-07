'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { cx } from '../lib/cx';
import { API } from '../lib/istemci';
import stil from './garaj-foto.module.css';
import { GorselBuyut } from './gorsel-buyut';

/** İmzalı garaj fotoğrafının tam adresi (API göreli yol döner) */
export const garajAdres = (url: string) => (/^https?:/.test(url) ? url : `${API}${url}`);

/**
 * Fotoğraf çerçevesi (sahip isteği, 7 Aralık 2026: bozulma ve taşma olmasın): fotoğraf kırpılmadan sığar, boş kalan
 * kenarlarda aynı fotoğrafın bulanık kopyası durur (talep sayfasındaki yöntem). Çerçevenin en-boy oranı sabittir.
 * `onClick` verilirse çerçeve büyütme düğmesi olur; `children` üstte durur (rozet, sayaç, oklar).
 */
export function FotoCerceve({
  src,
  alt,
  oran = '4 / 3',
  onClick,
  className,
  children,
}: {
  src: string;
  alt: string;
  oran?: string;
  onClick?: () => void;
  className?: string;
  children?: ReactNode;
}) {
  const adres = garajAdres(src);
  const ic = (
    <>
      {/* biome-ignore lint/performance/noImgElement: imzalı garaj fotoğrafı API'den akar */}
      <img src={adres} alt="" aria-hidden="true" className={stil.bulanik} />
      {/* biome-ignore lint/performance/noImgElement: imzalı garaj fotoğrafı API'den akar */}
      <img src={adres} alt={alt} className={stil.tam} />
    </>
  );
  return (
    <div className={cx(stil.cerceve, className)} style={{ aspectRatio: oran }}>
      {onClick ? (
        <button type="button" onClick={onClick} aria-label={`${alt} · büyüt`} className={stil.buyutDugme}>
          {ic}
        </button>
      ) : (
        ic
      )}
      {children}
    </div>
  );
}

/** Küçük resim: sabit oranlı, çerçeveyi doldurur (kırpar ama gerilmez) */
export function KucukFoto({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    // biome-ignore lint/performance/noImgElement: imzalı garaj fotoğrafı API'den akar
    <img src={garajAdres(src)} alt={alt} loading="lazy" className={cx(stil.kucuk, className)} />
  );
}

/** Aynı sayfada tam ekran fotoğraf; birden çok fotoğrafta oklar, sayı ve klavye okları */
export function FotoBuyutucu({
  fotolar,
  baslangic,
  ad,
  kapat,
}: {
  fotolar: string[];
  baslangic: number;
  ad: string;
  kapat: () => void;
}) {
  const [i, setI] = useState(baslangic);
  const n = fotolar.length;
  const src = fotolar[i];
  if (!src) return null;
  return (
    <GorselBuyut
      src={garajAdres(src)}
      alt={`${ad}, fotoğraf ${i + 1}`}
      kapat={kapat}
      onceki={n > 1 ? () => setI((x) => (x + n - 1) % n) : undefined}
      sonraki={n > 1 ? () => setI((x) => (x + 1) % n) : undefined}
      sayac={n > 1 ? `${i + 1} / ${n}` : undefined}
    />
  );
}

/**
 * Ekspertiz raporu aynı sayfada (yeni sekme açılmaz): PDF ya da fotoğraf tarayıcının kendi göstericisiyle pencerede.
 * Esc, kapat düğmesi ya da karanlık alan kapatır.
 */
export function EkspertizPenceresi({
  url,
  baslik = 'Ekspertiz raporu',
  kapat,
}: {
  url: string;
  baslik?: string;
  kapat: () => void;
}) {
  const dugme = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') kapat();
    };
    document.addEventListener('keydown', esc);
    const tasma = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dugme.current?.focus();
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = tasma;
    };
  }, [kapat]);
  return (
    <div role="dialog" aria-modal="true" aria-label={baslik} className={stil.perde}>
      <button type="button" aria-label="Kapat" tabIndex={-1} onClick={kapat} className={stil.perdeArka} />
      <div className={stil.rapor}>
        <div className={stil.raporUst}>
          <strong>{baslik}</strong>
          <button ref={dugme} type="button" onClick={kapat} aria-label="Kapat" className={stil.kapat}>
            ×
          </button>
        </div>
        <iframe title={baslik} src={garajAdres(url)} className={stil.raporCerceve} />
      </div>
    </div>
  );
}

/**
 * Büyük fotoğraf + küçük resim şeridi (garaj aracı sayfası): önceki/sonraki, sayı; büyük fotoğrafa tıklayınca aynı
 * sayfada tam ekran.
 */
export function FotoGaleri({
  fotolar,
  ad,
  ust,
  bos,
}: {
  fotolar: string[];
  ad: string;
  /** Çerçevenin üstündeki rozetler */
  ust?: ReactNode;
  /** Fotoğraf yoksa gösterilecek */
  bos?: ReactNode;
}) {
  const [i, setI] = useState(0);
  const [buyuk, setBuyuk] = useState(false);
  const n = fotolar.length;
  const git = (d: number) => setI((x) => (x + d + n) % n);
  const src = fotolar[Math.min(i, n - 1)];
  return (
    <section aria-label="Fotoğraflar" className={stil.galeri}>
      {src ? (
        <FotoCerceve src={src} alt={`${ad}, fotoğraf ${i + 1}`} onClick={() => setBuyuk(true)}>
          {ust ? <span className={stil.solUst}>{ust}</span> : null}
          {n > 1 ? (
            <>
              <button
                type="button"
                aria-label="Önceki fotoğraf"
                onClick={() => git(-1)}
                className={cx(stil.ok, stil.okSol)}
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Sonraki fotoğraf"
                onClick={() => git(1)}
                className={cx(stil.ok, stil.okSag)}
              >
                ›
              </button>
            </>
          ) : null}
          <span className={stil.sayac}>
            {i + 1} / {n}
          </span>
          <span className={stil.buyutEtiket} aria-hidden="true">
            Büyüt
          </span>
        </FotoCerceve>
      ) : (
        <div className={stil.bos}>
          {ust ? <span className={stil.solUst}>{ust}</span> : null}
          {bos}
        </div>
      )}
      {n > 1 ? (
        <div className={cx('rr-yatay-kay', stil.serit)}>
          {fotolar.map((f, j) => (
            <button
              key={f}
              type="button"
              aria-label={`Fotoğraf ${j + 1}`}
              aria-current={j === i ? 'true' : undefined}
              onClick={() => setI(j)}
              className={cx(stil.seritDugme, j === i ? stil.seritSecili : undefined)}
            >
              <KucukFoto src={f} alt="" />
            </button>
          ))}
        </div>
      ) : null}
      {buyuk ? <FotoBuyutucu fotolar={fotolar} baslangic={i} ad={ad} kapat={() => setBuyuk(false)} /> : null}
    </section>
  );
}
