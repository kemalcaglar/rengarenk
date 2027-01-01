'use client';

import { takasButcesi } from '@rengarenk/shared';
import Link from 'next/link';
import { useState } from 'react';
import { cx } from '../../lib/cx';
import { binlik, sayiOku } from '../../lib/istemci';
import { AracCizimi } from '../garaj';
import { KucukFoto } from '../garaj-foto';
import { TutarYaDaYok } from './alan';
import stil from './takas.module.css';

/**
 * Talebe garajdan konan takas aracı (Karar 62); `garaj` "Garajımdan araç vereceğim" seçili mi, `aracId` boşsa araç
 * seçilmedi. `fiyat`: aracın beklenen fiyatı garajda yoksa burada yazılan (yalnızca sahibine görünür).
 */
export interface TakasSecim {
  garaj: boolean;
  aracId: string | null;
  nakit: number | null;
  fiyat: number | null;
}

export interface TakasAday {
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
  { k: 'garaj', ad: 'Garajımdan araç vereceğim', alt: 'Doğrulanmış aracınız ve üstüne nakit' },
  { k: 'evet', ad: 'Takas olabilir', alt: 'Aracım garajımda değil; satıcıyla konuşurum' },
];

/** Garajdan takasta iç bütçe: aracın beklenen fiyatı + nakit (eşleşme için; herkese "Takas aracı + nakit" görünür) */
export function takasToplami(secim: TakasSecim, adaylar: TakasAday[] | null): number | null {
  if (!secim.garaj || !secim.aracId) return null;
  const a = adaylar?.find((x) => x.id === secim.aracId);
  const fiyat = a?.beklenenFiyat ?? secim.fiyat;
  return fiyat ? fiyat + (secim.nakit ?? 0) : null;
}

/**
 * Sihirbazdaki "Takas" bölümü (Takas.dc.html), Konum ve iletişim adımında açıklamanın altında (sahip kuralı, 7 Aralık
 * 2026): önce üç seçenekten biri seçilir. "Takas yok" ve "Takas olabilir"de altında bütçe sorulur (bütçeyi çağıran
 * çizer); "Garajımdan araç vereceğim"de bütçe sorulmaz: yalnızca e-Devlet ile doğrulanmış etkin garaj aracı seçilir ve
 * üstüne nakit yazılır. Şemadaki `takas` (evet/hayır) alanını yazar; garaj seçimi yayında `PUT /garaj/takas/:talepId`.
 */
export function TakasSecimi({
  deger,
  secim,
  degis,
  adaylar,
  hata,
}: {
  deger: boolean | undefined;
  secim: TakasSecim;
  degis: (deger: boolean | undefined, secim: TakasSecim) => void;
  adaylar: TakasAday[] | null;
  /** Garaj seçiliyken bütçe hatası (araç ya da fiyat eksik) */
  hata?: string;
}) {
  const mod: Mod | null = secim.garaj ? 'garaj' : deger === true ? 'evet' : deger === false ? 'hayir' : null;
  const [fiyatYazi, setFiyatYazi] = useState(secim.fiyat ? binlik(secim.fiyat) : '');

  function sec(k: Mod) {
    if (k === 'hayir') degis(false, { ...secim, garaj: false, aracId: null });
    else if (k === 'evet') degis(true, { ...secim, garaj: false, aracId: null });
    else {
      const ilk = secim.aracId ?? adaylar?.find((a) => a.dogrulandi)?.id ?? null;
      degis(true, { ...secim, garaj: true, aracId: ilk });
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
          <span className={stil.etiket}>Garajınızdan takas aracı</span>
          {adaylar === null ? (
            <p className={stil.not}>Yükleniyor…</p>
          ) : adaylar.length === 0 ? (
            <p role="alert" className={stil.bos}>
              <span className={stil.bosBaslik}>Garajınızda araç yok</span>
              Bu seçenekle devam etmek için önce{' '}
              <Link href="/garajim/ekle" target="_blank" className={stil.bag}>
                garajınıza araç ekleyip
              </Link>{' '}
              e-Devlet ile doğrulamanız gerekiyor ya da yukarıdan başka bir takas seçeneği seçebilirsiniz.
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
                    onClick={() => degis(true, { ...secim, aracId: a.id })}
                    className={cx(stil.arac, on ? stil.aracAcik : undefined)}
                  >
                    <span className={cx(stil.aracGorsel, a.dogrulandi ? undefined : stil.aracGorselSari)}>
                      {a.foto ? (
                        <KucukFoto src={a.foto} alt="" />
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
          {adaylar?.length && !adaylar.some((a) => a.dogrulandi) ? (
            <p role="alert" className={stil.bos}>
              <span className={stil.bosBaslik}>Doğrulanmış aracınız yok</span>
              Takasa yalnızca e-Devlet ile doğrulanmış araç konabilir. Aracınızı{' '}
              <Link href="/garajim" target="_blank" className={stil.bag}>
                Garajım
              </Link>
              {"'dan doğrulayabilir ya da başka bir takas seçeneği seçebilirsiniz."}
            </p>
          ) : adaylar?.some((a) => !a.dogrulandi) ? (
            <p className={stil.not}>
              Doğrulanmamış aracı{' '}
              <Link href="/garajim" target="_blank" className={stil.bag}>
                Garajım
              </Link>
              {"'dan doğrulayabilirsiniz."}
            </p>
          ) : null}
          {/* "Üstüne nakit vermeyeceğim" işaretliyken tutar girilmez (sahip isteği, 14 Aralık 2026) */}
          <div className={stil.nakitSatirGenis}>
            <TutarYaDaYok
              id="takas-nakit"
              etiket="Üstüne nakit"
              value={secim.nakit}
              onChange={(n) => degis(true, { ...secim, nakit: n ?? null })}
              yokAd="Üstüne nakit vermeyeceğim"
              yokYazi="Nakit yok, yalnızca araç"
              placeholder="Ör. 250.000"
            />
          </div>
          {secili && !secili.beklenenFiyat ? (
            <div className={stil.nakitSatir}>
              <label htmlFor="takas-fiyat" className={stil.etiketKucuk}>
                {secili.kisaAd} için beklediğiniz fiyat
              </label>
              <div className={stil.nakit}>
                <input
                  id="takas-fiyat"
                  inputMode="numeric"
                  value={fiyatYazi}
                  placeholder="Ör. 1.450.000"
                  onChange={(e) => {
                    const n = sayiOku(e.target.value);
                    setFiyatYazi(n === undefined ? '' : binlik(n));
                    degis(true, { ...secim, fiyat: n ?? null });
                  }}
                  className={stil.nakitGirdi}
                />
                <span className={stil.tl}>TL</span>
              </div>
              <span className={stil.toplamAlt}>
                Yalnızca siz görürsünüz; garajınızdaki araca da kaydedilir ve uygun satıcıları bulmakta
                kullanılır.
              </span>
            </div>
          ) : null}
          {secili ? (
            <div className={stil.toplam}>
              <span className={stil.etiketKucuk}>Toplam bütçe</span>
              <strong className={stil.toplamDeger}>{takasButcesi(secim.nakit, secili.kisaAd)}</strong>
              {secili.beklenenFiyat ? (
                <span className={stil.toplamAlt}>
                  {secili.kisaAd} için beklediğiniz: {binlik(secili.beklenenFiyat)} TL · yalnızca size görünür
                </span>
              ) : null}
            </div>
          ) : null}
          {hata ? (
            <p role="alert" className={stil.hata}>
              {hata}
            </p>
          ) : null}
          <p className={stil.not}>
            Takas aracınızın fotoğrafları ve ekspertizi talep sayfasında görünür; plaka numaranız paylaşılmaz.
            Pazarlık ve anlaşma sizinle satıcı arasındadır.
          </p>
        </>
      ) : null}
    </div>
  );
}
