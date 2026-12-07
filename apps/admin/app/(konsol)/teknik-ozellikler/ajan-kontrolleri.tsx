'use client';

import { useCallback, useEffect, useState } from 'react';
import { tarih, yonetim } from '../../../lib/istemci';
import stil from './ajan-kontrolleri.module.css';
import { Duzenleyici } from './duzenleyici';

type Durum = 'bekliyor' | 'dogru' | 'duzeltildi' | 'bulunamadi' | 'yapilamadi' | 'geri_alindi';

interface Kontrol {
  id: string;
  arac: string;
  durum: Durum;
  not: string | null;
  degisiklikler: { alan: string; ad: string; once: unknown; sonra: unknown }[];
  kaynaklar: { url: string; alan: string | null }[];
  modelId: string;
  yillar: [number, number] | null;
  duzeltme: string | null;
  acildi: string;
  kontrolEdildi: string | null;
}

const DURUMLAR: [Durum | '', string][] = [
  ['', 'Tümü'],
  ['duzeltildi', 'Düzeltildi'],
  ['dogru', 'Doğru bulundu'],
  ['bulunamadi', 'Kaynak bulunamadı'],
  ['yapilamadi', 'Yapılamadı'],
  ['bekliyor', 'Sırada'],
  ['geri_alindi', 'Geri alındı'],
];
const DURUM_AD = Object.fromEntries(DURUMLAR) as Record<Durum, string>;
const DURUM_RENK: Record<Durum, string> = {
  duzeltildi: stil.duzeltildi as string,
  dogru: stil.dogru as string,
  bulunamadi: stil.soluk as string,
  yapilamadi: stil.hata as string,
  bekliyor: stil.soluk as string,
  geri_alindi: stil.soluk as string,
};

/** "5,6", "140–150", "Otomatik 7", "gizlendi", "—" */
function deger(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (v === 'gizlendi') return 'gizlendi';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) {
    if (v.length === 2 && v.every((x) => typeof x === 'number')) {
      const f = (n: number) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 }).format(n);
      return v[0] === v[1] ? f(v[0] as number) : `${f(v[0] as number)}–${f(v[1] as number)}`;
    }
    return v.map(String).join(', ');
  }
  return String(v);
}

/**
 * Ajanın kontrolleri (sahip kararı, 7 Aralık 2026): yayına giren taleplerin araçları bir kez web araştırmasıyla
 * kontrol edilir. Düzeltilen değerler, önceki ve yeni hâli ve kaynak bağlantılarıyla burada; düzeltme tek tıkla geri
 * alınır (kayıt silinmez) ya da düzenleyicide değiştirilir.
 */
export function AjanKontrolleri() {
  const [durum, setDurum] = useState<Durum | ''>('');
  const [veri, setVeri] = useState<{ sayim: Partial<Record<Durum, number>>; kontroller: Kontrol[] } | null>(
    null,
  );
  const [acik, setAcik] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    setVeri(null);
    yonetim<{ sayim: Partial<Record<Durum, number>>; kontroller: Kontrol[] }>(
      `catalog/teknik/ajan${durum ? `?durum=${durum}` : ''}`,
    )
      .then(setVeri)
      .catch((e: Error) => setError(e.message));
  }, [durum]);
  useEffect(load, [load]);

  async function islem(k: Kontrol, ne: 'geri-al' | 'yeniden') {
    setError(null);
    setNotice(null);
    try {
      await yonetim(`catalog/teknik/ajan/${k.id}/${ne}`, { method: 'POST', body: {} });
      setNotice(
        ne === 'geri-al'
          ? 'Ajanın düzeltmesi geri alındı.'
          : 'Ajan bu aracı yeniden araştıracak; sonuç birkaç dakika içinde burada görünür.',
      );
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const toplam = veri ? Object.values(veri.sayim).reduce((a, b) => a + (b ?? 0), 0) : 0;
  return (
    <>
      <p className={stil.aciklama}>
        Bir talep yayına girince ajan, talepteki aracı (motor, paket, vites ve yıllar) internetten bir kez
        araştırır; aynı araç ikinci kez kontrol edilmez. Kaynakta açıkça yazan ve sitedekinden farklı
        değerleri düzeltir, araçta olmayan satırları gizler. Kaynak bulamazsa ya da emin değilse hiçbir şey
        değiştirmez.
      </p>
      {error ? (
        <p className="k-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="k-ok" role="status">
          {notice}
        </p>
      ) : null}
      <fieldset className="k-chips">
        <legend className="sr-only">Durum</legend>
        {DURUMLAR.map(([k, ad]) => {
          const n = k ? veri?.sayim[k] : toplam;
          return (
            <button
              key={k}
              type="button"
              className="k-chip"
              aria-pressed={durum === k}
              onClick={() => setDurum(k)}
            >
              {ad}
              {n ? ` · ${n}` : ''}
            </button>
          );
        })}
      </fieldset>
      {veri === null ? (
        <div className="k-panel k-empty">Yükleniyor…</div>
      ) : veri.kontroller.length === 0 ? (
        <div className="k-panel k-empty">
          Henüz kontrol yok. Yeni talepler yayına girdikçe burada görünür.
        </div>
      ) : (
        veri.kontroller.map((k) => (
          <div key={k.id}>
            <section className={`k-panel ${stil.kart}`} aria-label={k.arac}>
              <div className={stil.ust}>
                <div className={stil.baslik}>
                  <strong>{k.arac}</strong>
                  <span className={stil.zaman}>
                    {tarih(k.kontrolEdildi ?? k.acildi)}
                    {k.kontrolEdildi ? '' : ' · sırada'}
                  </span>
                </div>
                <span className={`k-pill ${DURUM_RENK[k.durum]}`}>{DURUM_AD[k.durum]}</span>
              </div>
              {k.degisiklikler.length ? (
                <table className={stil.tablo}>
                  <thead>
                    <tr>
                      <th scope="col">Alan</th>
                      <th scope="col">Önce</th>
                      <th scope="col">Sonra</th>
                    </tr>
                  </thead>
                  <tbody>
                    {k.degisiklikler.map((d) => (
                      <tr key={d.alan}>
                        <td>{d.ad}</td>
                        <td className={stil.once}>{deger(d.once)}</td>
                        <td className={stil.sonra}>{deger(d.sonra)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              {k.not ? <p className={stil.not}>{k.not}</p> : null}
              {k.kaynaklar.length ? (
                <p className={stil.kaynaklar}>
                  Kaynaklar:{' '}
                  {k.kaynaklar.map((x, i) => (
                    <span key={x.url}>
                      {i ? ' · ' : ''}
                      <a href={x.url} target="_blank" rel="noreferrer">
                        {x.alan ?? x.url}
                      </a>
                    </span>
                  ))}
                </p>
              ) : null}
              <div className={stil.dugmeler}>
                {k.durum === 'duzeltildi' ? (
                  <button type="button" className="k-btn-line" onClick={() => islem(k, 'geri-al')}>
                    Geri al
                  </button>
                ) : null}
                {k.durum !== 'bekliyor' ? (
                  <button type="button" className="k-btn-line" onClick={() => islem(k, 'yeniden')}>
                    {k.durum === 'yapilamadi' || k.durum === 'bulunamadi'
                      ? 'Yeniden dene'
                      : 'Yeniden araştır'}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="k-btn-line"
                  onClick={() => setAcik((v) => (v === k.id ? null : k.id))}
                >
                  {acik === k.id ? 'Kapat' : 'Elle düzenle'}
                </button>
              </div>
            </section>
            {acik === k.id ? (
              <Duzenleyici
                modelId={k.modelId}
                yillar={k.yillar ?? undefined}
                bitti={(m) => {
                  setNotice(m);
                  load();
                }}
              />
            ) : null}
          </div>
        ))
      )}
    </>
  );
}
