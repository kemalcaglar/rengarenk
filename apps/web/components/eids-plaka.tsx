'use client';

import { type EidsOnSorgu, eidsDoldur, type KatalogSecimi } from '@rengarenk/shared';
import { useState } from 'react';
import { ApiHatasi, istek } from '../lib/istemci';
import { EidsKimlikKutusu, useEidsKimlik } from './eids-kimlik';
import stil from './eids-plaka.module.css';

/** Ön sorgunun sonucu ve sorulan plaka (araç kaydedilince doğrulama bu plakayla yapılır) */
export interface PlakaSonucu {
  plaka: string;
  r: EidsOnSorgu;
}

/**
 * Seçicide bir sütun seçilince (çoğu kez yakıt: benzin ya da LPG): e-Devlet'ten gelen ticari ada uyan adaylardan
 * sonraki sütunlar tekse doldurulur. Kişi önerilen marka ve modelden ayrıldıysa dokunulmaz.
 */
export function eidsTamamla(o: PlakaSonucu | null, s: KatalogSecimi): KatalogSecimi {
  const r = o?.r;
  if (r?.durum !== 'yetkili' || !r.adaylar || s.marka !== r.secim?.marka || s.model !== r.secim?.model)
    return s;
  return { ...s, ...eidsDoldur(r.adaylar, s) };
}

/** "RENAULT" → "Renault": katalogu olmayan kategoride elle yazılan marka için */
export function adYaz(s: string) {
  return s
    .toLocaleLowerCase('tr')
    .split(/(\s+|-)/)
    .map((p) => p.charAt(0).toLocaleUpperCase('tr') + p.slice(1))
    .join('');
}

/**
 * Plakayla e-Devlet'ten getir (sahip isteği, 31 Aralık 2026; Karar 17, 60). Araç eklemenin ilk adımında: kişi (galeride
 * galerinin kaydı) e-Devlet ile doğrulandıysa plakayı yazar, Ticaret Bakanlığı marka, ticari ad ve model yılını verir;
 * form katalogdan dolar ve model yılı kilitlenir. e-Devlet bağlantısı kapalıysa kutu görünmez (eski akış).
 */
export function EidsPlakaSorgu({
  yol,
  kategori,
  hesap,
  hedef,
  sonuc,
  onSonuc,
}: {
  /** `/garaj/eids-sorgu` ya da `/gallery/:hesap/portfolio/eids-sorgu` */
  yol: string;
  kategori: string;
  hesap?: string | null;
  /** e-Devlet dönüşünde gelinecek sayfa */
  hedef: string;
  sonuc: PlakaSonucu | null;
  onSonuc: (s: PlakaSonucu | null) => void;
}) {
  const kimlik = useEidsKimlik(hesap ?? null);
  const [plaka, setPlaka] = useState('');
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [yetkisiz, setYetkisiz] = useState<string | null>(null);
  if (!kimlik.durum?.acik) return null;

  if (sonuc?.r.durum === 'yetkili' && sonuc.r.bakanlik) {
    const b = sonuc.r.bakanlik;
    return (
      <div className={stil.gelen}>
        <div className={stil.gelenUst}>
          <span className={stil.tik} aria-hidden="true">
            ✓
          </span>
          <strong>e-Devlet kaydı geldi</strong>
          <span className={stil.plaka}>{sonuc.plaka}</span>
        </div>
        <dl className={stil.satirlar}>
          <div>
            <dt>Marka</dt>
            <dd>{b.marka}</dd>
          </div>
          <div>
            <dt>Ticari ad</dt>
            <dd>{b.ticariAd}</dd>
          </div>
          <div>
            <dt>Model yılı</dt>
            <dd>{b.modelYili}</dd>
          </div>
        </dl>
        <p className={stil.not}>
          Model yılı bu kayıttan gelir, değiştirilemez. Katalogda tek karşılığı olan bilgiler seçildi;
          kalanları aşağıdan seçebilirsiniz. Kilometre, renk ve hasar e-Devlet'te yok, onları siz yazarsınız.
        </p>
        <button
          type="button"
          className={stil.metinDugme}
          onClick={() => {
            setPlaka('');
            onSonuc(null);
          }}
        >
          Başka plaka gir
        </button>
      </div>
    );
  }

  async function getir() {
    setMesgul(true);
    setHata(null);
    setYetkisiz(null);
    try {
      const r = await istek<EidsOnSorgu>(yol, { method: 'POST', body: { plaka, kategori } });
      if (r.durum === 'yetkili') onSonuc({ plaka, r });
      else setYetkisiz(r.mesaj ?? "Bu araç için e-Devlet'te ilan yetkisi bulunamadı.");
    } catch (e) {
      // e-Devlet kaydı bitmiş ya da Bakanlık reddetmiş: kutu yeniden "doğrula"yı gösterir
      if (e instanceof ApiHatasi && e.body.code === 'eids_kimlik') await kimlik.yenile();
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  }

  return (
    <div className={stil.kutu}>
      <strong className={stil.baslik}>Plakayla e-Devlet'ten getir</strong>
      <p className={stil.metin}>
        Plakayı yazınca marka, model ve model yılı Ticaret Bakanlığı'ndan gelir; aracınız da e-Devlet ile
        doğrulanır.
      </p>
      {kimlik.durum.gecerli ? (
        <form
          className={stil.satir}
          onSubmit={(e) => {
            e.preventDefault();
            if (plaka.trim()) getir();
          }}
        >
          <label htmlFor="eids-plaka" className={stil.gizli}>
            Plaka
          </label>
          <input
            id="eids-plaka"
            placeholder="34 ABC 123"
            value={plaka}
            autoComplete="off"
            onChange={(x) => setPlaka(x.target.value.toLocaleUpperCase('tr-TR'))}
            className={stil.girdi}
          />
          <button type="submit" disabled={mesgul || !plaka.trim()} className={stil.dugme}>
            {mesgul ? 'Sorgulanıyor…' : "e-Devlet'ten getir"}
          </button>
        </form>
      ) : (
        <EidsKimlikKutusu durum={kimlik.durum} hesap={hesap ?? null} hedef={hedef} />
      )}
      {yetkisiz ? <p className={stil.hata}>{yetkisiz}</p> : null}
      {hata ? <p className={stil.hata}>{hata}</p> : null}
      <p className={stil.alt}>
        İsterseniz plakasız devam edebilirsiniz; aracı katalogdan seçer, doğrulamayı sonra yaparsınız.
      </p>
    </div>
  );
}
