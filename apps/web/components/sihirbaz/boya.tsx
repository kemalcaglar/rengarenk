'use client';

import { PAINT_PARTS, PAINT_STATES, sonrakiBoya } from '@rengarenk/shared';
import { cx } from '../../lib/cx';
import { AracSemasiGorunum } from '../arac-semasi';
import stil from './boya.module.css';

export type BoyaDegeri = { limit: number; parts: Partial<Record<string, string>> };
type Durum = (typeof PAINT_STATES)[number]['key'];

/**
 * Boya ve değişen tercihi (Sihirbaz.dc.html 4. adım): şema (ortak `AracSemasiGorunum`) seçimlere göre renklenir, parçaya
 * tıklanınca durum sırayla değişir. Portföy aracında (`beyan`) her
 * parçanın gerçek durumu girilir; "en fazla kaç parça" sorusu yoktur.
 */
export function BoyaSemasi({
  value,
  onChange,
  beyan,
}: {
  value?: BoyaDegeri;
  onChange: (v: BoyaDegeri) => void;
  beyan?: boolean;
}) {
  const v: BoyaDegeri = value ?? { limit: 0, parts: {} };
  // Beyanda değeri girilmemiş parça "belirtilmemiş" (gri); alıcı tercihinde orijinal sayılır
  const bos = beyan ? 'belirtilmemis' : 'orijinal';
  const hepsi = (k: Durum) =>
    onChange({ ...v, parts: Object.fromEntries(PAINT_PARTS.map((p) => [p.key, k])) });
  return (
    <>
      <div className={stil.kutu1}>
        <button type="button" onClick={() => hepsi('orijinal')} className={stil.dugme1}>
          {beyan ? 'Tümü orijinal' : 'Tümü orijinal olsun'}
        </button>
        {beyan ? null : (
          <>
            <button type="button" onClick={() => hepsi('lokal')} className={stil.dugme1}>
              Tümünde lokal boya kabul
            </button>
            <button type="button" onClick={() => hepsi('boya')} className={stil.dugme1}>
              Tümünde boya kabul
            </button>
          </>
        )}
      </div>
      <div className={stil.kutu2}>
        <div className={stil.kutu3}>
          <AracSemasiGorunum
            parts={v.parts}
            bos={bos}
            genislik={300}
            lejant
            etiket={
              beyan
                ? 'Üstten araç şeması: parçaya dokununca durumu değişir'
                : 'Seçimlerine göre renklenen üstten araç şeması: parçaya dokununca kabul ettiğin durum değişir'
            }
            onParca={(k) => onChange({ ...v, parts: { ...v.parts, [k]: sonrakiBoya(v.parts[k], bos) } })}
          />
          <span className={stil.ipucu}>Parçaya tıklayarak da değiştirebilirsin.</span>
        </div>
        <div className={stil.kutu5}>
          <div className={stil.kutu6}>
            {PAINT_PARTS.map((p) => (
              <div key={p.key} className={stil.kutu7}>
                <span className={stil.metin3}>{p.ad}</span>
                <fieldset className={stil.kutu8} aria-label={p.ad}>
                  {PAINT_STATES.map((s) => {
                    const on = (v.parts[p.key] ?? bos) === s.key;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange({ ...v, parts: { ...v.parts, [p.key]: s.key } })}
                        className={cx(stil.dugme2, on ? stil.dugme3 : stil.dugme4)}
                        style={
                          on
                            ? { background: s.renk, color: s.yazi }
                            : { background: 'var(--rr-kart, #FFFFFF)' }
                        }
                      >
                        {s.ad}
                      </button>
                    );
                  })}
                </fieldset>
              </div>
            ))}
          </div>
          {beyan ? null : (
            <div className={stil.kutu9}>
              <span className={stil.metin3}>Toplamda en fazla kaç parça işlem görmüş olabilir?</span>
              <span className={stil.metin4}>
                <button
                  type="button"
                  aria-label="Azalt"
                  onClick={() => onChange({ ...v, limit: Math.max(0, v.limit - 1) })}
                  className={stil.dugme5}
                >
                  −
                </button>
                <span className={stil.metin5}>{v.limit}</span>
                <button
                  type="button"
                  aria-label="Artır"
                  onClick={() => onChange({ ...v, limit: Math.min(PAINT_PARTS.length, v.limit + 1) })}
                  className={stil.dugme5}
                >
                  +
                </button>
              </span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** "En fazla 2 parçada işlem; değişen kabul edilmiyor" */
export function boyaOzeti(v?: BoyaDegeri) {
  if (!v) return 'Belirtilmedi';
  const degisen = Object.values(v.parts).some((x) => x === 'degisen');
  return `En fazla ${v.limit} parçada işlem; ${degisen ? 'bazı parçalarda değişen kabul' : 'değişen kabul edilmiyor'}`;
}
