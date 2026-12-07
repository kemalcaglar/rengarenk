'use client';

import { type MouseEvent, useEffect, useRef, useState } from 'react';
import { cx } from '../lib/cx';
import stil from './gorsel-buyut.module.css';

/**
 * Fotoğrafı tam ekranda gösterir (sahip isteği, 17 Kasım 2026): fotoğraf ekrana kırpılmadan sığar; üzerine tıklayınca
 * iki kat yakınlaşır (fare nereyi gösteriyorsa orası), yeniden tıklayınca geri döner. Esc, kapat düğmesi ya da
 * karanlık alana tıklama kapatır. Sayfa arkada kaymaz.
 */
export function GorselBuyut({
  src,
  alt,
  altyazi,
  kapat,
  onceki,
  sonraki,
  sayac,
}: {
  src: string;
  alt: string;
  altyazi?: string | null;
  kapat: () => void;
  /** Birden çok fotoğrafta gezinme (garaj aracı); verilmezse oklar görünmez */
  onceki?: () => void;
  sonraki?: () => void;
  /** "3 / 8" */
  sayac?: string;
}) {
  const [yakin, setYakin] = useState(false);
  const [odak, setOdak] = useState('50% 50%');
  const dugme = useRef<HTMLButtonElement>(null);
  const gez = useRef({ onceki, sonraki });
  gez.current = { onceki, sonraki };

  // Başka fotoğrafa geçince yakınlaştırma sıfırlanır
  // biome-ignore lint/correctness/useExhaustiveDependencies: yalnızca fotoğraf değişince
  useEffect(() => {
    setYakin(false);
  }, [src]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') kapat();
      if (e.key === 'ArrowLeft') gez.current.onceki?.();
      if (e.key === 'ArrowRight') gez.current.sonraki?.();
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

  const konum = (e: MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOdak(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={alt} className={stil.kutu1}>
      {/* Karanlık alana tıklama kapatır (klavyede Esc ve kapat düğmesi) */}
      <button type="button" aria-label="Kapat" tabIndex={-1} onClick={kapat} className={stil.dugme1} />
      <button ref={dugme} type="button" onClick={kapat} aria-label="Kapat" className={stil.dugme2}>
        ×
      </button>
      <button
        type="button"
        aria-label={yakin ? 'Uzaklaştır' : 'Yakınlaştır'}
        onClick={(e) => {
          konum(e);
          setYakin((v) => !v);
        }}
        onMouseMove={(e) => {
          if (yakin) konum(e);
        }}
        className={cx(stil.dugme3, yakin ? stil.dugme4 : stil.dugme5)}
      >
        {/* biome-ignore lint/performance/noImgElement: katalog görseli API'den akar */}
        <img
          src={src}
          alt={alt}
          className={stil.gorsel1}
          style={{ transform: yakin ? 'scale(2)' : 'none', transformOrigin: odak }}
        />
      </button>
      {onceki ? (
        <button
          type="button"
          aria-label="Önceki fotoğraf"
          onClick={onceki}
          className={cx(stil.ok, stil.okSol)}
        >
          ‹
        </button>
      ) : null}
      {sonraki ? (
        <button
          type="button"
          aria-label="Sonraki fotoğraf"
          onClick={sonraki}
          className={cx(stil.ok, stil.okSag)}
        >
          ›
        </button>
      ) : null}
      {sayac ? <span className={stil.sayac}>{sayac}</span> : null}
      {altyazi ? <p className={stil.metin1}>{altyazi}</p> : null}
    </div>
  );
}
