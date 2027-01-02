'use client';

import { useCallback, useEffect, useState } from 'react';
import { tarih, yonetim } from '../../../../lib/istemci';
import stil from './page.module.css';
import { type Alan, PlakaDuzenle } from './plaka';

/**
 * Araç görselleri (Karar 34; sahip kararı, 14 Aralık 2026): fotoğraflar elle yüklenir ve modele (isteğe bağlı yıl
 * aralığı ve kasa) bağlanır. Yüklemede plaka otomatik kapatılır; plaka bulunamazsa ya da yanlış bulunursa buradan
 * işaretlenir. Stüdyo görünümü (sahip isteği, 2 Ocak 2027): arka plan kaldırılır, araç logolu zemine ortalanır; işçi
 * bitirene kadar fotoğraf "işleniyor" görünür ve sayfa kendini yeniler. Talep, kasası ve yılları en iyi uyan
 * fotoğrafı gösterir.
 */

interface Bekleyen {
  seriesId: string;
  ad: string;
  talepler: { no: number; kasa: string | null; yillar: [number, number] | null }[];
}

interface Foto {
  id: string;
  yillar: [number | null, number | null];
  kasa: string | null;
  width: number;
  height: number;
  sha: string;
  plaka: 'bulundu' | 'bulunamadi' | 'kapali' | string;
  alanlar: Alan[];
  durum: 'aktif' | 'isleniyor' | 'kaldirildi' | string;
  arkaPlan: 'yok' | 'bekliyor' | 'kaldirildi' | 'hata' | string;
  zaman: string;
}

interface Seri {
  id: string;
  ad: string;
  yillar: [number, number] | null;
  kasalar: { ad: string; yillar: [number, number] }[];
  arkaPlanAcik: boolean;
  fotolar: Foto[];
}

const PLAKA_ADI: Record<string, string> = {
  bulundu: 'Plaka otomatik bulanıklaştırıldı',
  bulunamadi: 'Plaka bulunamadı',
  kapali: 'Otomatik plaka bulma kapalı',
};

const yilMetni = (y: [number | null, number | null] | [number, number] | null) =>
  !y || (!y[0] && !y[1]) ? 'Bütün yıllar' : y[0] === y[1] ? String(y[0]) : `${y[0] ?? '…'}–${y[1] ?? '…'}`;

export default function AracGorselleri() {
  const [bekleyenler, setBekleyenler] = useState<Bekleyen[] | null>(null);
  const [markalar, setMarkalar] = useState<{ id: string; ad: string }[]>([]);
  const [marka, setMarka] = useState('');
  const [modeller, setModeller] = useState<{ id: string; ad: string; yillar: [number, number] | null }[]>([]);
  const [seriId, setSeriId] = useState<string | null>(null);
  const [seri, setSeri] = useState<Seri | null>(null);
  const [hata, setHata] = useState<string | null>(null);

  const bekleyenleriYukle = useCallback(() => {
    yonetim<Bekleyen[]>('catalog/foto/bekleyenler')
      .then(setBekleyenler)
      .catch((e: Error) => setHata(e.message));
  }, []);
  useEffect(() => {
    bekleyenleriYukle();
    yonetim<{ id: string; ad: string }[]>('catalog/teknik/markalar')
      .then(setMarkalar)
      .catch((e: Error) => setHata(e.message));
  }, [bekleyenleriYukle]);

  useEffect(() => {
    setModeller([]);
    if (!marka) return;
    yonetim<typeof modeller>(`catalog/teknik/marka/${marka}`)
      .then(setModeller)
      .catch((e: Error) => setHata(e.message));
  }, [marka]);

  const seriYukle = useCallback((id: string) => {
    yonetim<Seri>(`catalog/foto/seri/${id}`)
      .then(setSeri)
      .catch((e: Error) => setHata(e.message));
  }, []);
  useEffect(() => {
    setSeri(null);
    if (seriId) seriYukle(seriId);
  }, [seriId, seriYukle]);

  // Arka planı kaldırılan fotoğraf varken işçinin sonucu birkaç saniyede bir okunur
  const isleniyor = !!seri?.fotolar.some((f) => f.arkaPlan === 'bekliyor');
  useEffect(() => {
    if (!isleniyor || !seriId) return;
    const t = setInterval(() => seriYukle(seriId), 4000);
    return () => clearInterval(t);
  }, [isleniyor, seriId, seriYukle]);

  const degisti = () => {
    if (seriId) seriYukle(seriId);
    bekleyenleriYukle();
  };

  return (
    <div>
      <h1 className={stil.baslik}>Araç görselleri</h1>
      <p className={stil.aciklama}>
        Fotoğrafı modele yükle; istersen yıl aralığı ve kasa seç. Plaka otomatik bulanıklaşır, arka plan
        kaldırılır ve araç renkli, logolu zemine ortalanır (fotoğraf başına yaklaşık yarım dakika; bitene
        kadar sitede görünmez). Plaka bulunamazsa ya da yanlış yer bulanıklaşırsa “Plakayı düzenle” ile
        işaretle. Talep, kasası ve yılları en iyi uyan fotoğrafı gösterir; uyan yoksa marka ve model kapağı
        görünür.
      </p>
      {hata ? <p className={stil.hata}>{hata}</p> : null}

      <section className={stil.kutu}>
        <h2 className={stil.altBaslik}>
          Görsel bekleyen talepler
          {bekleyenler ? (
            <span className={stil.sayac}>{bekleyenler.reduce((n, b) => n + b.talepler.length, 0)}</span>
          ) : null}
        </h2>
        {!bekleyenler ? (
          <p className={stil.soluk}>Yükleniyor…</p>
        ) : bekleyenler.length === 0 ? (
          <p className={stil.soluk}>Yayındaki her talebin görseli var.</p>
        ) : (
          <ul className={stil.bekleyenler}>
            {bekleyenler.map((b) => (
              <li key={b.seriesId}>
                <button
                  type="button"
                  className={b.seriesId === seriId ? stil.bekleyenSecili : stil.bekleyen}
                  onClick={() => setSeriId(b.seriesId)}
                >
                  <strong>{b.ad}</strong>
                  <span>
                    {b.talepler.length} talep ·{' '}
                    {b.talepler
                      .slice(0, 4)
                      .map((t) => `#${t.no}${t.kasa ? ` ${t.kasa}` : ''} ${yilMetni(t.yillar)}`)
                      .join(', ')}
                    {b.talepler.length > 4 ? '…' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={stil.kutu}>
        <h2 className={stil.altBaslik}>Model seç</h2>
        <div className={stil.satir}>
          <label className={stil.etiket}>
            Marka
            <select
              className={stil.girdi}
              value={marka}
              onChange={(e) => {
                setMarka(e.target.value);
                setSeriId(null);
              }}
            >
              <option value="">Seç</option>
              {markalar.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.ad}
                </option>
              ))}
            </select>
          </label>
          <label className={stil.etiket}>
            Model
            <select
              className={stil.girdi}
              value={modeller.some((m) => m.id === seriId) ? (seriId ?? '') : ''}
              disabled={!marka}
              onChange={(e) => setSeriId(e.target.value || null)}
            >
              <option value="">Seç</option>
              {modeller.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.ad}
                  {m.yillar ? ` (${yilMetni(m.yillar)})` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {seri ? <SeriPaneli seri={seri} degisti={degisti} /> : null}
    </div>
  );
}

function SeriPaneli({ seri, degisti }: { seri: Seri; degisti: () => void }) {
  const [dosya, setDosya] = useState<File | null>(null);
  const [adres, setAdres] = useState('');
  const [yilMin, setYilMin] = useState('');
  const [yilMax, setYilMax] = useState('');
  const [kasa, setKasa] = useState('');
  const [busy, setBusy] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [plaka, setPlaka] = useState<Foto | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [kaldirilanlar, setKaldirilanlar] = useState(false);

  const bitti = () => {
    setDosya(null);
    setAdres('');
    setInputKey((k) => k + 1);
    degisti();
  };

  const yukle = async () => {
    if (!dosya && adres.trim()) return baglantidanYukle();
    if (!dosya) return;
    setBusy(true);
    setHata(null);
    try {
      const q = new URLSearchParams({ seri: seri.id });
      if (yilMin) q.set('yilMin', yilMin);
      if (yilMax) q.set('yilMax', yilMax);
      if (kasa) q.set('kasa', kasa);
      const res = await fetch(`/api/yonetim/catalog/foto?${q}`, {
        method: 'POST',
        headers: { 'x-rr-istek': '1', 'content-type': dosya.type || 'image/jpeg' },
        body: dosya,
      });
      window.dispatchEvent(new Event('rr-etkinlik'));
      const data = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
      if (!res.ok) {
        const m = Array.isArray(data?.message) ? data?.message[0] : data?.message;
        throw new Error(m ?? 'Fotoğraf yüklenemedi');
      }
      bitti();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const baglantidanYukle = async () => {
    setBusy(true);
    setHata(null);
    try {
      await yonetim('catalog/foto/baglanti', {
        method: 'POST',
        body: {
          seri: seri.id,
          adres: adres.trim(),
          ...(yilMin ? { yilMin: Number(yilMin) } : {}),
          ...(yilMax ? { yilMax: Number(yilMax) } : {}),
          ...(kasa ? { kasa } : {}),
        },
      });
      bitti();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const yenidenIsle = async (f: Foto) => {
    try {
      await yonetim(`catalog/foto/${f.id}/yeniden-isle`, { method: 'POST' });
      degisti();
    } catch (e) {
      setHata((e as Error).message);
    }
  };

  const kaldir = async (f: Foto) => {
    if (!window.confirm('Bu fotoğraf kaldırılsın mı? Talepler başka bir fotoğrafa ya da kapağa döner.'))
      return;
    try {
      await yonetim(`catalog/foto/${f.id}/kaldir`, { method: 'POST' });
      degisti();
    } catch (e) {
      setHata((e as Error).message);
    }
  };

  const kasaYillari = seri.kasalar.find((k) => k.ad === kasa)?.yillar ?? seri.yillar;
  const aktif = seri.fotolar.filter((f) => f.durum !== 'kaldirildi');
  const kaldirilmis = seri.fotolar.filter((f) => f.durum === 'kaldirildi');

  return (
    <section className={stil.kutu}>
      <h2 className={stil.altBaslik}>
        {seri.ad}
        <span className={stil.soluk}> · {yilMetni(seri.yillar)}</span>
      </h2>

      <div className={stil.yukleme}>
        <div className={stil.satir}>
          <label className={stil.etiket}>
            Fotoğraf
            <input
              key={inputKey}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className={stil.girdi}
              onChange={(e) => {
                setDosya(e.target.files?.[0] ?? null);
                if (e.target.files?.[0]) setAdres('');
              }}
            />
          </label>
          <label className={stil.etiket}>
            ya da görsel bağlantısı
            <input
              type="url"
              className={stil.girdi}
              placeholder="https://…/arac.jpg"
              value={adres}
              onChange={(e) => {
                setAdres(e.target.value);
                if (e.target.value && dosya) {
                  setDosya(null);
                  setInputKey((k) => k + 1);
                }
              }}
            />
          </label>
          <label className={stil.etiket}>
            Kasa
            <select className={stil.girdi} value={kasa} onChange={(e) => setKasa(e.target.value)}>
              <option value="">Bütün kasalar</option>
              {seri.kasalar.map((k) => (
                <option key={k.ad} value={k.ad}>
                  {k.ad} ({yilMetni(k.yillar)})
                </option>
              ))}
            </select>
          </label>
          <label className={stil.etiketKisa}>
            İlk yıl
            <input
              className={stil.girdi}
              inputMode="numeric"
              placeholder={kasaYillari ? String(kasaYillari[0]) : ''}
              value={yilMin}
              onChange={(e) => setYilMin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </label>
          <label className={stil.etiketKisa}>
            Son yıl
            <input
              className={stil.girdi}
              inputMode="numeric"
              placeholder={kasaYillari ? String(kasaYillari[1]) : ''}
              value={yilMax}
              onChange={(e) => setYilMax(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </label>
          <button
            type="button"
            className="k-btn-ok"
            disabled={(!dosya && !adres.trim()) || busy}
            onClick={yukle}
          >
            {busy ? 'İşleniyor…' : 'Yükle'}
          </button>
        </div>
        <p className={stil.not}>
          Yıl boş kalırsa fotoğraf modelin bütün yıllarına, kasa boş kalırsa bütün kasalarına uyar. JPEG, PNG
          ya da WEBP; en az 640 piksel genişlik, en çok 10 MB. Bağlantı verilirse görsel oradan indirilir ve
          aynı işlemden geçer; sayfanın değil, görselin kendi bağlantısı gerekir (görsele sağ tık › “Resim
          adresini kopyala”). Bazı siteler indirmeye izin vermez; o zaman görseli bilgisayara indirip dosya
          olarak yükle.
        </p>
        {hata ? <p className={stil.hata}>{hata}</p> : null}
      </div>

      {aktif.length === 0 ? (
        <p className={stil.soluk}>Bu modelin fotoğrafı yok.</p>
      ) : (
        <div className={stil.izgara}>
          {aktif.map((f) => (
            <FotoKarti
              key={f.id}
              f={f}
              plaka={f.arkaPlan === 'bekliyor' ? undefined : () => setPlaka(f)}
              kaldir={() => kaldir(f)}
              yenidenIsle={
                seri.arkaPlanAcik && (f.arkaPlan === 'yok' || f.arkaPlan === 'hata')
                  ? () => yenidenIsle(f)
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {kaldirilmis.length ? (
        <div className={stil.kaldirilanlar}>
          <button type="button" className="k-btn-line" onClick={() => setKaldirilanlar((v) => !v)}>
            Kaldırılan fotoğraflar ({kaldirilmis.length})
          </button>
          {kaldirilanlar ? (
            <div className={stil.izgara}>
              {kaldirilmis.map((f) => (
                <FotoKarti key={f.id} f={f} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {plaka ? (
        <PlakaDuzenle
          src={`/api/yonetim/catalog/foto/${plaka.id}/ozgun`}
          baslik={`${seri.ad} · ${plaka.kasa ?? 'bütün kasalar'} · ${yilMetni(plaka.yillar)}`}
          ilk={plaka.alanlar}
          kapat={() => setPlaka(null)}
          kaydet={async (alanlar) => {
            try {
              await yonetim(`catalog/foto/${plaka.id}/plaka`, { method: 'POST', body: { alanlar } });
              setPlaka(null);
              degisti();
            } catch (e) {
              setHata((e as Error).message);
              setPlaka(null);
            }
          }}
        />
      ) : null}
    </section>
  );
}

const ARKA_PLAN_ADI: Record<string, string> = {
  bekliyor: 'Arka plan kaldırılıyor… (sitede henüz görünmez)',
  kaldirildi: 'Stüdyo görünümü',
  hata: 'Arka plan kaldırılamadı (sitede görünmez)',
};

function FotoKarti({
  f,
  plaka,
  kaldir,
  yenidenIsle,
}: {
  f: Foto;
  plaka?: () => void;
  kaldir?: () => void;
  yenidenIsle?: () => void;
}) {
  return (
    <figure className={stil.foto}>
      {/* biome-ignore lint/performance/noImgElement: konsol önizlemesi, depodaki kopya */}
      <img src={`/api/yonetim/catalog/foto/${f.id}/onizleme?v=${f.sha}`} alt="" className={stil.gorsel} />
      <figcaption>
        <strong>
          {f.kasa ?? 'Bütün kasalar'} · {yilMetni(f.yillar)}
        </strong>
        <span className={f.plaka === 'bulundu' || f.alanlar.length ? stil.iyi : stil.uyari}>
          {f.alanlar.length ? `${f.alanlar.length} alan bulanık` : (PLAKA_ADI[f.plaka] ?? f.plaka)}
        </span>
        {ARKA_PLAN_ADI[f.arkaPlan] ? (
          <span className={f.arkaPlan === 'kaldirildi' ? stil.iyi : stil.uyari}>
            {ARKA_PLAN_ADI[f.arkaPlan]}
          </span>
        ) : null}
        <span className={stil.soluk}>{tarih(f.zaman)}</span>
        {plaka || kaldir || yenidenIsle ? (
          <span className={stil.dugmeler}>
            {yenidenIsle ? (
              <button type="button" className="k-btn-line" onClick={yenidenIsle}>
                {f.arkaPlan === 'hata' ? 'Yeniden dene' : 'Arka planı kaldır'}
              </button>
            ) : null}
            {plaka ? (
              <button type="button" className="k-btn-line" onClick={plaka}>
                Plakayı düzenle
              </button>
            ) : null}
            {kaldir ? (
              <button type="button" className="k-btn-line" onClick={kaldir}>
                Kaldır
              </button>
            ) : null}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
