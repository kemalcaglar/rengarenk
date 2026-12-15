'use client';

import { EKSIK_ARAC_DURUM_AD, type EksikAracDurumu, VEHICLE_CATEGORIES } from '@rengarenk/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { tarih, yonetim } from '../../../../lib/istemci';
import { useKonsol } from '../../kabuk';
import stil from './page.module.css';

interface Bildirim {
  id: string;
  kategori: string;
  marka: string;
  model: string;
  yil: number | null;
  not: string | null;
  durum: EksikAracDurumu;
  calisanNotu: string | null;
  userId: string | null;
  kullanici: string;
  zaman: string;
  karar: string | null;
}

type Sekme = EksikAracDurumu | 'hepsi';
const SEKMELER: [Sekme, string][] = [
  ['yeni', 'Yeni'],
  ['eklendi', 'Eklendi'],
  ['reddedildi', 'Reddedildi'],
  ['hepsi', 'Hepsi'],
];
const kategoriAdi = (slug: string) => VEHICLE_CATEGORIES.find((c) => c.slug === slug)?.name ?? slug;

/**
 * Eksik araç bildirimleri (sahip isteği, 15 Aralık 2026): talep oluştururken katalog seçicide aradığı aracı bulamayan
 * kullanıcılar "Aradığım araç burada yok" ile bildirir. Araç katalog dosyasına eklenince "Eklendi", eklenmeyecekse
 * "Reddet" ile kapatılır; not isteğe bağlıdır ve kullanıcıya gösterilmez. Bildirimler silinmez.
 */
export default function EksikAraclar() {
  const { me, refresh } = useKonsol();
  const [sekme, setSekme] = useState<Sekme>('yeni');
  const [liste, setListe] = useState<Bildirim[] | null>(null);
  const [notlar, setNotlar] = useState<Record<string, string>>({});
  const [mesgul, setMesgul] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  const yukle = useCallback(() => {
    setListe(null);
    yonetim<Bildirim[]>(`catalog/eksik-arac${sekme === 'hepsi' ? '' : `?durum=${sekme}`}`)
      .then(setListe)
      .catch((e: Error) => setHata(e.message));
  }, [sekme]);
  useEffect(yukle, [yukle]);

  async function karar(b: Bildirim, durum: 'eklendi' | 'reddedildi') {
    setHata(null);
    setBilgi(null);
    setMesgul(b.id);
    try {
      const not = notlar[b.id]?.trim();
      await yonetim(`catalog/eksik-arac/${b.id}`, {
        method: 'POST',
        body: { durum, ...(not ? { not } : {}) },
      });
      setBilgi(
        durum === 'eklendi'
          ? `${b.marka} ${b.model} eklendi olarak kapatıldı.`
          : `${b.marka} ${b.model} bildirimi reddedildi.`,
      );
      yukle();
      refresh();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(null);
    }
  }

  const kisiAcik = Boolean(me.permissions['kisisel_veri.gor']);

  return (
    <>
      <div className={stil.kutu1}>
        <h1 className="k-h1">Eksik araç bildirimleri</h1>
        <p className="k-sub">
          Talep oluştururken aradığı aracı katalogda bulamayan kullanıcıların bildirimleri. Aracı katalog
          dosyasına ekledikten sonra "Eklendi" ile, eklenmeyecekse "Reddet" ile kapat. Not isteğe bağlıdır ve
          kullanıcıya gösterilmez.
        </p>
      </div>
      {hata ? (
        <p className="k-error" role="alert">
          {hata}
        </p>
      ) : null}
      {bilgi ? (
        <p className="k-ok" role="status">
          {bilgi}
        </p>
      ) : null}
      <fieldset className="k-chips">
        <legend className="sr-only">Durum</legend>
        {SEKMELER.map(([k, ad]) => (
          <button
            key={k}
            type="button"
            className="k-chip"
            aria-pressed={sekme === k}
            onClick={() => setSekme(k)}
          >
            {ad}
          </button>
        ))}
      </fieldset>

      {liste === null ? (
        <div className="k-panel k-empty">Yükleniyor…</div>
      ) : liste.length === 0 ? (
        <div className="k-panel k-empty">
          {sekme === 'yeni' ? 'Bakılmamış bildirim yok.' : 'Bu durumda bildirim yok.'}
        </div>
      ) : (
        liste.map((b) => (
          <section key={b.id} className={`k-panel ${stil.kutu2}`} aria-label={`${b.marka} ${b.model}`}>
            <div className={stil.kutu3}>
              <div className={stil.kutu4}>
                <strong className={stil.metin1}>
                  {b.marka} {b.model}
                  {b.yil ? ` · ${b.yil}` : ''}
                </strong>
                <span className={`k-pill ${stil.etiket}`}>{kategoriAdi(b.kategori)}</span>
                {sekme === 'hepsi' || b.durum !== 'yeni' ? (
                  <span className={`k-pill ${b.durum === 'eklendi' ? stil.eklendi : stil.reddedildi}`}>
                    {EKSIK_ARAC_DURUM_AD[b.durum]}
                  </span>
                ) : null}
                {b.not ? <p className={stil.metin2}>{b.not}</p> : null}
                <p className={stil.metin3}>
                  {tarih(b.zaman)} ·{' '}
                  {kisiAcik && b.userId ? (
                    <Link href={`/kullanicilar?kisi=${b.userId}`}>{b.kullanici}</Link>
                  ) : (
                    b.kullanici
                  )}
                  {b.durum !== 'yeni' && b.karar
                    ? ` · ${EKSIK_ARAC_DURUM_AD[b.durum]} (${tarih(b.karar)})`
                    : ''}
                </p>
                {b.calisanNotu ? <p className={stil.metin3}>Not: {b.calisanNotu}</p> : null}
              </div>
              {b.durum === 'yeni' ? (
                <div className={stil.kutu5}>
                  <label className={`k-field ${stil.not}`}>
                    Not (isteğe bağlı)
                    <input
                      value={notlar[b.id] ?? ''}
                      maxLength={500}
                      onChange={(e) => setNotlar((n) => ({ ...n, [b.id]: e.target.value }))}
                      placeholder="Ör. Dosyanın Aralık sürümüne eklendi"
                    />
                  </label>
                  <div className={stil.kutu6}>
                    <button
                      type="button"
                      className={`k-btn-ok ${stil.dugme}`}
                      disabled={mesgul === b.id}
                      onClick={() => karar(b, 'eklendi')}
                    >
                      Eklendi
                    </button>
                    <button
                      type="button"
                      className={`k-btn-line ${stil.dugme}`}
                      disabled={mesgul === b.id}
                      onClick={() => karar(b, 'reddedildi')}
                    >
                      Reddet
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        ))
      )}
    </>
  );
}
