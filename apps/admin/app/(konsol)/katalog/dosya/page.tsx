'use client';

import { katalogAdi } from '@rengarenk/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { tarih, yonetim } from '../../../../lib/istemci';
import stil from './page.module.css';

/**
 * Katalog dosyası (sahip kararı, 14 Aralık 2026; Karar 33): katalog yalnızca sahibin hazırladığı dosyadan gelir.
 * Dosya olduğu gibi yüklenir; aynı dosya ikinci kez işlenmez, dosyadan çıkan araç silinmez (eski taleplerde durur).
 */

const CSV_MIME = 'application/vnd.rengarenk.katalog+csv';

interface Ozet {
  satir: number;
  ayniSatir: number;
  hataliSatir: number;
  tip: number;
  marka: number;
  model: number;
  yeni: number;
  dosyadanDusen: number;
}

interface Sonuc {
  id: string;
  durum: 'APPLIED' | 'SKIPPED' | 'FAILED';
  kategoriler?: string[];
  ozet?: Ozet;
  hatalar?: { satir: number; neden: string }[];
  hata?: string;
}

interface Yukleme {
  id: string;
  version: string | null;
  fileName: string | null;
  trigger: string;
  status: 'APPLIED' | 'SKIPPED' | 'FAILED' | string;
  stats: (Partial<Ozet> & { kategori?: string; kategoriler?: string[] }) | null;
  quality: { hatalar?: { satir: number; neden: string }[] } | null;
  error: string | null;
  createdAt: string;
}

interface Durum {
  yuklemeler: Yukleme[];
  kategoriler: { kategori: string; tip: number; marka: number; model: number }[];
}

const DURUM_ADI: Record<string, string> = {
  APPLIED: 'Uygulandı',
  SKIPPED: 'Aynı dosya, atlandı',
  FAILED: 'Hata',
};

const sayi = (n: number | undefined) => (n ?? 0).toLocaleString('tr-TR');
/** Yüklemenin kategorileri: üçe kadar adıyla, fazlası sayıyla */
const kategoriMetni = (l: string[]) =>
  l.length <= 3 ? l.map(katalogAdi).join(', ') : `${l.length} kategori`;
const mb = (b: number) => `${(b / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;

export default function KatalogDosyasi() {
  const [durum, setDurum] = useState<Durum | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [dosya, setDosya] = useState<File | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [sonuc, setSonuc] = useState<Sonuc | null>(null);
  const girdi = useRef<HTMLInputElement>(null);

  const yenile = useCallback(() => {
    yonetim<Durum>('catalog/dosya')
      .then(setDurum)
      .catch((e: Error) => setHata(e.message));
  }, []);
  useEffect(() => {
    yenile();
  }, [yenile]);

  const yukle = async () => {
    if (!dosya) return;
    setYukleniyor(true);
    setHata(null);
    setSonuc(null);
    try {
      const res = await fetch('/api/yonetim/catalog/dosya', {
        method: 'POST',
        headers: {
          'x-rr-istek': '1',
          'content-type': CSV_MIME,
          'x-dosya-adi': encodeURIComponent(dosya.name),
          'x-dosya-boyut': String(dosya.size),
        },
        body: dosya,
      });
      window.dispatchEvent(new Event('rr-etkinlik'));
      const data = (await res.json().catch(() => null)) as (Sonuc & { message?: string | string[] }) | null;
      if (res.status === 401) {
        window.location.href = '/giris';
        return;
      }
      if (!res.ok || !data) {
        const m = Array.isArray(data?.message) ? data?.message[0] : data?.message;
        throw new Error(m ?? 'Dosya yüklenemedi');
      }
      setSonuc(data);
      setDosya(null);
      if (girdi.current) girdi.current.value = '';
      yenile();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setYukleniyor(false);
    }
  };

  return (
    <div>
      <div className={stil.ust}>
        <div>
          <h1 className={stil.baslik}>Katalog dosyası</h1>
          <p className={stil.aciklama}>
            Sihirbazdaki marka, model, yıl, yakıt, kasa, motor, versiyon ve araç seçenekleri yalnızca bu
            dosyadan gelir. Dosyayı olduğu gibi yükle; yeni dosya eskisinin yerine geçer. Dosyadan çıkan
            araçlar silinmez, yalnızca yeni taleplerde görünmez.
          </p>
        </div>
      </div>

      {durum && durum.kategoriler.length > 0 ? (
        <div className={stil.kartlar}>
          {durum.kategoriler.map((k) => (
            <div key={k.kategori} className={stil.kart}>
              <div className={stil.kartBaslik}>{katalogAdi(k.kategori)}</div>
              <div className={stil.kartSayi}>{sayi(k.tip)} araç</div>
              <div className={stil.kartAlt}>
                {sayi(k.marka)} marka · {sayi(k.model)} model
              </div>
            </div>
          ))}
        </div>
      ) : durum ? (
        <p className={stil.bos}>Henüz yüklenmiş katalog yok. Kategorilerde marka ve model elle yazılıyor.</p>
      ) : null}

      <section className={stil.yukleKutu}>
        <h2 className={stil.altBaslik}>Yeni dosya yükle</h2>
        <p className={stil.not}>
          Noktalı virgülle ayrılmış, UTF-8 CSV. Sütunlar: Kategori; Yıl; Yakıt; Marka; Model; Kasa; Motor;
          Versiyon; Araç; Üretim Yılları; Vites; Kasa Tipi; Motor Gücü; Motor Hacmi; Detay.
        </p>
        <div className={stil.satir}>
          <input
            ref={girdi}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              setDosya(e.target.files?.[0] ?? null);
              setSonuc(null);
              setHata(null);
            }}
          />
          <button type="button" className={stil.dugme} disabled={!dosya || yukleniyor} onClick={yukle}>
            {yukleniyor ? 'Yükleniyor…' : 'Yükle ve uygula'}
          </button>
        </div>
        {dosya ? (
          <p className={stil.not}>
            {dosya.name} · {mb(dosya.size)}
            {yukleniyor ? ' · büyük dosyalar bir iki dakika sürebilir, sayfayı kapatma' : ''}
          </p>
        ) : null}
        {hata ? <p className={stil.hata}>{hata}</p> : null}
        {sonuc ? <SonucKutusu sonuc={sonuc} /> : null}
      </section>

      <h2 className={stil.altBaslik}>Yükleme geçmişi</h2>
      {durum?.yuklemeler.length ? (
        <table className={stil.tablo}>
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Dosya</th>
              <th>Kategori</th>
              <th>Durum</th>
              <th>Araç</th>
              <th>Yeni</th>
              <th>Dosyadan çıkan</th>
              <th>Hatalı satır</th>
            </tr>
          </thead>
          <tbody>
            {durum.yuklemeler.map((y) => (
              <tr key={y.id}>
                <td>{tarih(y.createdAt)}</td>
                <td className={stil.dosyaAdi}>
                  {y.fileName ?? '—'}
                  {y.trigger === 'komut' ? <span className={stil.etiket}>komut</span> : null}
                </td>
                <td>
                  {y.stats?.kategoriler?.length
                    ? kategoriMetni(y.stats.kategoriler)
                    : y.stats?.kategori
                      ? katalogAdi(y.stats.kategori)
                      : '—'}
                </td>
                <td>
                  <span className={stil[`durum${y.status}`] ?? stil.durum}>
                    {DURUM_ADI[y.status] ?? y.status}
                  </span>
                  {y.error ? <div className={stil.hataKucuk}>{y.error}</div> : null}
                </td>
                <td>{y.status === 'APPLIED' ? sayi(y.stats?.tip) : '—'}</td>
                <td>{y.status === 'APPLIED' ? sayi(y.stats?.yeni) : '—'}</td>
                <td>{y.status === 'APPLIED' ? sayi(y.stats?.dosyadanDusen) : '—'}</td>
                <td>{y.status === 'APPLIED' ? sayi(y.stats?.hataliSatir) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={stil.bos}>{durum ? 'Henüz yükleme yok.' : 'Yükleniyor…'}</p>
      )}
    </div>
  );
}

function SonucKutusu({ sonuc }: { sonuc: Sonuc }) {
  if (sonuc.durum === 'FAILED') {
    return <p className={stil.hata}>Dosya uygulanmadı: {sonuc.hata ?? 'bilinmeyen hata'}</p>;
  }
  if (sonuc.durum === 'SKIPPED') {
    return <p className={stil.bilgi}>Bu dosya daha önce yüklenmiş; katalog değişmedi.</p>;
  }
  const o = sonuc.ozet;
  return (
    <div className={stil.basari}>
      <strong>
        {sonuc.kategoriler?.length === 1
          ? `${katalogAdi(sonuc.kategoriler[0] ?? '')} kataloğu güncellendi.`
          : sonuc.kategoriler?.length
            ? `${sonuc.kategoriler.length} kategorinin kataloğu güncellendi.`
            : 'Katalog güncellendi.'}
      </strong>
      {o ? (
        <ul>
          <li>
            {sayi(o.satir)} satır okundu; {sayi(o.tip)} araç, {sayi(o.marka)} marka, {sayi(o.model)} model
          </li>
          <li>
            {sayi(o.yeni)} yeni araç · {sayi(o.dosyadanDusen)} araç dosyadan çıktı (silinmedi, yeni taleplerde
            görünmez)
          </li>
          {o.ayniSatir > 0 ? <li>{sayi(o.ayniSatir)} satır tekrar ediyordu, bir kez alındı</li> : null}
          {o.hataliSatir > 0 ? <li>{sayi(o.hataliSatir)} satır okunamadı (aşağıda)</li> : null}
        </ul>
      ) : null}
      {sonuc.hatalar?.length ? (
        <details>
          <summary>Okunamayan satırlar ({sonuc.hatalar.length})</summary>
          <ul className={stil.hataListe}>
            {sonuc.hatalar.slice(0, 100).map((h) => (
              <li key={h.satir}>
                {h.satir}. satır: {h.neden}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
