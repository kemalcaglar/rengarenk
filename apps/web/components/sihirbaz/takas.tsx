'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { cx } from '../../lib/cx';
import { binlik, istek, sayiOku } from '../../lib/istemci';
import { AracCizimi, garajGorsel } from '../garaj';
import stil from './takas.module.css';

/** Talebe garajdan konan takas aracı (Karar 62); `aracId` boşsa garajdan araç yok */
export interface TakasSecim {
  aracId: string | null;
  nakit: number | null;
}

interface Aday {
  id: string;
  ad: string;
  kisaAd: string;
  ozet: string;
  dogrulandi: boolean;
  beklenenFiyat: number | null;
  foto: string | null;
}

type Mod = 'hayir' | 'garaj' | 'evet';

const SECENEKLER: { k: Mod; ad: string; alt: string }[] = [
  { k: 'hayir', ad: 'Takas yok', alt: 'Yalnızca nakit' },
  { k: 'garaj', ad: 'Garajımdan araç vereceğim', alt: 'Doğrulanmış aracın ve üstüne nakit' },
  { k: 'evet', ad: 'Takas olabilir', alt: 'Aracım garajımda değil; satıcıyla konuşurum' },
];

/**
 * Sihirbazdaki "Takas" bölümü (Takas.dc.html). Şemadaki `takas` (evet/hayır) alanını yazar; "Garajımdan" seçilirse
 * yalnızca e-Devlet ile doğrulanmış etkin garaj aracı seçilebilir, üstüne nakit yazılır. Garaj seçimi yayında ya da
 * kayıtta `PUT /garaj/takas/:talepId` ile kaydedilir.
 */
export function TakasSecimi({
  deger,
  secim,
  degis,
}: {
  deger: boolean | undefined;
  secim: TakasSecim;
  degis: (deger: boolean | undefined, secim: TakasSecim) => void;
}) {
  const [mod, setMod] = useState<Mod | null>(
    secim.aracId ? 'garaj' : deger === true ? 'evet' : deger === false ? 'hayir' : null,
  );
  const [adaylar, setAdaylar] = useState<Aday[] | null>(null);
  const [nakitYazi, setNakitYazi] = useState(secim.nakit ? binlik(secim.nakit) : '');

  useEffect(() => {
    istek<Aday[]>('/garaj/takas-adaylari')
      .then(setAdaylar)
      .catch(() => setAdaylar([]));
  }, []);

  function sec(k: Mod) {
    setMod(k);
    if (k === 'hayir') degis(false, { aracId: null, nakit: null });
    else if (k === 'evet') degis(true, { aracId: null, nakit: null });
    else {
      const ilk = secim.aracId ?? adaylar?.find((a) => a.dogrulandi)?.id ?? null;
      degis(true, { aracId: ilk, nakit: secim.nakit });
    }
  }

  const secili = adaylar?.find((a) => a.id === secim.aracId);

  return (
    <div>
      <span className={stil.baslik}>Takas</span>
      <div role="radiogroup" aria-label="Takas" className={stil.secenekler}>
        {SECENEKLER.map((o) => (
          // biome-ignore lint/a11y/useSemanticElements: tasarımdaki iki satırlı seçim düğmesi (Takas.dc.html)
          <button
            key={o.k}
            type="button"
            role="radio"
            aria-checked={mod === o.k}
            onClick={() => sec(o.k)}
            className={cx(stil.secenek, mod === o.k ? stil.secenekAcik : undefined)}
          >
            <span className={stil.nokta} />
            <span>
              <span className={stil.secenekAd}>{o.ad}</span>
              <span className={stil.secenekAlt}>{o.alt}</span>
            </span>
          </button>
        ))}
      </div>

      {mod === 'garaj' ? (
        <>
          <span className={stil.etiket}>Garajından takas aracı</span>
          {adaylar === null ? (
            <p className={stil.not}>Yükleniyor…</p>
          ) : adaylar.length === 0 ? (
            <p className={stil.bos}>
              Garajında etkin araç yok.{' '}
              <Link href="/garajim/ekle" target="_blank" className={stil.bag}>
                Garajına araç ekle
              </Link>
              ; e-Devlet ile doğruladıktan sonra burada seçebilirsin.
            </p>
          ) : (
            <div className={stil.araclar}>
              {adaylar.map((a) => {
                const on = a.id === secim.aracId && a.dogrulandi;
                return (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={on}
                    disabled={!a.dogrulandi}
                    onClick={() => degis(true, { aracId: a.id, nakit: secim.nakit })}
                    className={cx(stil.arac, on ? stil.aracAcik : undefined)}
                  >
                    <span className={cx(stil.aracGorsel, a.dogrulandi ? undefined : stil.aracGorselSari)}>
                      {a.foto ? (
                        // biome-ignore lint/performance/noImgElement: imzalı API adresi
                        <img src={garajGorsel(a.foto)} alt="" className={stil.kapla} />
                      ) : (
                        <AracCizimi genislik={46} renk={a.dogrulandi ? '#5B8CFF' : '#FFC84A'} />
                      )}
                    </span>
                    <span className={stil.aracMetin}>
                      <span className={stil.aracAd}>{a.ad}</span>
                      <span className={a.dogrulandi ? stil.aracAltYesil : stil.aracAltSari}>
                        {a.dogrulandi
                          ? `${a.ozet} · e-Devlet ile doğrulandı`
                          : 'Doğrulanmadı · takasa konamaz'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {adaylar?.some((a) => !a.dogrulandi) ? (
            <p className={stil.not}>
              Doğrulanmamış aracı{' '}
              <Link href="/garajim" target="_blank" className={stil.bag}>
                Garajım
              </Link>
              {"'dan doğrulayabilirsin."}
            </p>
          ) : null}
          <div className={stil.izgara}>
            <div>
              <label htmlFor="takas-nakit" className={stil.etiketKucuk}>
                Üstüne nakit
              </label>
              <div className={stil.nakit}>
                <input
                  id="takas-nakit"
                  inputMode="numeric"
                  value={nakitYazi}
                  placeholder="0"
                  onChange={(e) => {
                    const n = sayiOku(e.target.value);
                    setNakitYazi(n === undefined ? '' : binlik(n));
                    degis(true, { aracId: secim.aracId, nakit: n ?? null });
                  }}
                  className={stil.nakitGirdi}
                />
                <span className={stil.tl}>TL</span>
              </div>
            </div>
            <div className={stil.toplam}>
              <span className={stil.toplamEtiket}>Toplam bütçe</span>
              <strong className={stil.toplamDeger}>
                {secili
                  ? `${secili.kisaAd}${secim.nakit ? ` + ${binlik(secim.nakit)} TL` : ''}`
                  : secim.nakit
                    ? `Takas aracı + ${binlik(secim.nakit)} TL`
                    : 'Takas aracı seç'}
              </strong>
              {secili?.beklenenFiyat ? (
                <span className={stil.toplamAlt}>
                  {secili.kisaAd} için beklediğin: {binlik(secili.beklenenFiyat)} TL
                </span>
              ) : null}
            </div>
          </div>
          <p className={stil.not}>
            Takas aracının fotoğrafları ve ekspertizi talep sayfasında görünür; plaka numaran paylaşılmaz.
            Pazarlık ve anlaşma senin ile satıcı arasındadır.
          </p>
        </>
      ) : null}
    </div>
  );
}
