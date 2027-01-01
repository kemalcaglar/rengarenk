'use client';

import { useEffect, useState } from 'react';
import { istek, useGiris } from '../lib/istemci';
import stil from './eksik-arac.module.css';

const BUGUN_YIL = new Date().getFullYear();

/**
 * "Aradığım araç burada yok" (sahip isteği, 15 Aralık 2026): talep oluştururken katalog seçicide aracını bulamayan üye
 * marka, model, isteğe bağlı yıl ve kısa bir not yazar; bildirim konsolda Katalog › Eksik araç bildirimleri kuyruğuna
 * düşer. Alanlar seçicide o ana kadar seçilenlerle dolu açılır. Giriş yoksa giriş sayfasına gider ve geri döner.
 */
export function EksikAracDugmesi({
  kategori,
  marka,
  model,
  yil,
}: {
  kategori: string;
  marka?: string;
  model?: string;
  yil?: number;
}) {
  const giris = useGiris();
  const [acik, setAcik] = useState(false);

  function ac() {
    if (giris === false) {
      const burasi = `${window.location.pathname}${window.location.search}`;
      window.location.href = `/giris?sonra=${encodeURIComponent(burasi)}`;
      return;
    }
    setAcik(true);
  }

  return (
    <>
      <button type="button" className={stil.dugme} onClick={ac} disabled={giris === null}>
        Aradığım araç burada yok
      </button>
      {acik ? (
        <Pencere kategori={kategori} marka={marka} model={model} yil={yil} kapat={() => setAcik(false)} />
      ) : null}
    </>
  );
}

function Pencere({
  kategori,
  marka: m0,
  model: s0,
  yil: y0,
  kapat,
}: {
  kategori: string;
  marka?: string;
  model?: string;
  yil?: number;
  kapat: () => void;
}) {
  const [marka, setMarka] = useState(m0 ?? '');
  const [model, setModel] = useState(s0 ?? '');
  const [yil, setYil] = useState(y0 ? String(y0) : '');
  const [not, setNot] = useState('');
  const [durum, setDurum] = useState<'bos' | 'gonderiliyor' | 'tamam'>('bos');
  const [hata, setHata] = useState<string | null>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && kapat();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [kapat]);

  async function gonder(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    const y = yil.trim() ? Number(yil) : undefined;
    if (y !== undefined && (!Number.isInteger(y) || y < 1900 || y > 2100))
      return setHata('Yıl 1900 ile 2100 arasında olmalı');
    setDurum('gonderiliyor');
    try {
      await istek('/catalog/eksik-arac', {
        method: 'POST',
        body: {
          kategori,
          marka: marka.trim(),
          model: model.trim(),
          ...(y !== undefined ? { yil: y } : {}),
          ...(not.trim() ? { not: not.trim() } : {}),
        },
      });
      setDurum('tamam');
    } catch (err) {
      setHata((err as Error).message);
      setDurum('bos');
    }
  }

  return (
    <div className={stil.arka}>
      <section role="dialog" aria-modal="true" aria-labelledby="eksik-arac-baslik" className={stil.pencere}>
        {durum === 'tamam' ? (
          <>
            <h2 id="eksik-arac-baslik" className={stil.baslik}>
              Bildiriminiz alındı
            </h2>
            <p role="status" className={stil.aciklama}>
              Teşekkür ederiz, ekibimiz aracı kataloğa eklemek için inceleyecek.
            </p>
            <button type="button" onClick={kapat} className={stil.ana}>
              Tamam
            </button>
          </>
        ) : (
          <form onSubmit={gonder}>
            <h2 id="eksik-arac-baslik" className={stil.baslik}>
              Aradığınız araç katalogda yok mu?
            </h2>
            <p className={stil.aciklama}>
              Aracın bilgilerini yazmanız yeterli; ekibimiz inceleyip kataloğa ekler.
            </p>
            <div className={stil.ikili}>
              <label className={stil.etiket}>
                Marka
                <input
                  required
                  maxLength={80}
                  value={marka}
                  onChange={(e) => setMarka(e.target.value)}
                  className={stil.girdi}
                />
              </label>
              <label className={stil.etiket}>
                Model
                <input
                  required
                  maxLength={80}
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className={stil.girdi}
                />
              </label>
            </div>
            <label className={stil.etiket}>
              Yıl (isteğe bağlı)
              <input
                inputMode="numeric"
                maxLength={4}
                placeholder={String(BUGUN_YIL)}
                value={yil}
                onChange={(e) => setYil(e.target.value.replace(/\D/g, ''))}
                className={`${stil.girdi} ${stil.yil}`}
              />
            </label>
            <label className={stil.etiket}>
              Motor, paket ya da ek bilgi (isteğe bağlı)
              <textarea
                maxLength={500}
                rows={3}
                placeholder="Ör. 1.6 dizel, Comfort paketi"
                value={not}
                onChange={(e) => setNot(e.target.value)}
                className={`${stil.girdi} ${stil.metin}`}
              />
            </label>
            {hata ? (
              <p role="alert" className={stil.hata}>
                {hata}
              </p>
            ) : null}
            <div className={stil.eylemler}>
              <button type="button" onClick={kapat} className={stil.ikincil}>
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={durum === 'gonderiliyor' || !marka.trim() || !model.trim()}
                className={stil.ana}
              >
                {durum === 'gonderiliyor' ? 'Gönderiliyor…' : 'Gönder'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
