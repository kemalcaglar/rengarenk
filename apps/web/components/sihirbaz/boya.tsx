'use client';

import { boyaKabulMetni, PAINT_PARTS, PAINT_STATES, sonrakiBoya } from '@rengarenk/shared';
import { cx } from '../../lib/cx';
import { AracSemasiGorunum } from '../arac-semasi';
import stil from './boya.module.css';

/** `limit`: yalnızca eski taleplerde ("en fazla kaç parça" sorusu 14 Aralık 2026'da kaldırıldı, sahip isteği) */
export type BoyaDegeri = { limit?: number; parts: Partial<Record<string, string>> };
type Durum = (typeof PAINT_STATES)[number]['key'];

/**
 * Boya ve değişen tercihi (Sihirbaz.dc.html 4. adım): şema (ortak `AracSemasiGorunum`) seçimlere göre renklenir, parçaya
 * tıklanınca durum sırayla değişir. Portföy aracında (`beyan`) her
 * parçanın gerçek durumu girilir. "Toplamda en fazla kaç parça" sorusu yoktur (sahip isteği, 14 Aralık 2026); eşleşmede
 * yalnızca parça başına kabul bakılır.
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
  // Eski taslaktaki parça sınırı yeni seçimde atılır
  const v: BoyaDegeri = { parts: value?.parts ?? {} };
  const hepsi = (k: Durum) => onChange({ parts: Object.fromEntries(PAINT_PARTS.map((p) => [p.key, k])) });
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
            genislik={300}
            lejant
            etiket={
              beyan
                ? 'Üstten araç şeması: parçaya dokununca durumu değişir'
                : 'Seçimlerinize göre renklenen üstten araç şeması: parçaya dokununca kabul ettiğiniz durum değişir'
            }
            onParca={(k) => onChange({ parts: { ...v.parts, [k]: sonrakiBoya(v.parts[k]) } })}
          />
          <span className={stil.ipucu}>Parçaya tıklayarak da değiştirebilirsiniz.</span>
        </div>
        <div className={stil.kutu5}>
          <div className={stil.kutu6}>
            {PAINT_PARTS.map((p) => (
              <div key={p.key} className={stil.kutu7}>
                <span className={stil.metin3}>{p.ad}</span>
                <fieldset className={stil.kutu8} aria-label={p.ad}>
                  {PAINT_STATES.map((s) => {
                    const on = (v.parts[p.key] ?? 'orijinal') === s.key;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange({ parts: { ...v.parts, [p.key]: s.key } })}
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
        </div>
      </div>
    </>
  );
}

/** "3 parçada boya kabul; değişen kabul edilmiyor" (eski talepte parça sınırı da yazar) */
export function boyaOzeti(v?: BoyaDegeri) {
  if (!v) return 'Belirtilmedi';
  return boyaKabulMetni(v);
}
