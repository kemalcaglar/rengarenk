'use client';

import {
  ACTION_REASONS,
  DEMAND_ACTIONS,
  GARAGE_ACTIONS,
  LISTING_ACTION_PERMISSION,
  LISTING_TABS,
  type ListingDetail,
  type ListingRow,
  type ListingTab,
  type PublicCategory,
  VEHICLE_ACTIONS,
} from '@rengarenk/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cx } from '../../../lib/cx';
import { yonetim } from '../../../lib/istemci';
import { useKonsol } from '../kabuk';
import stil from './page.module.css';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const WEB = process.env.NEXT_PUBLIC_WEB_URL ?? 'http://localhost:3000';

const TON: Record<ListingRow['ton'], { bg: string; fg: string }> = {
  yesil: { bg: '#E7FAF0', fg: '#11683F' },
  sari: { bg: '#FFF6DF', fg: '#7A5300' },
  kirmizi: { bg: '#FDECEC', fg: '#A3271F' },
  mavi: { bg: '#EEF3FF', fg: '#2450C8' },
  gri: { bg: '#F3F5FA', fg: '#5A6073' },
};

/** İşlemin altındaki açıklama */
const ACIKLAMA: Record<string, string> = {
  kaldir:
    'Ceza değildir: itiraz yolu yoktur, moderasyon geçmişine yazılmaz. Sahibi kendisi yeniden yayına alamaz; buradan geri alınır.',
  yayinla:
    'Yönetimin kaldırdığı ya da moderasyonla gizlenen kayıt geri gelir. Süresi dolmuş talep "süresi doldu" olarak kalır.',
  gizle: 'Moderasyon kararı olarak kaydedilir; sahibi itiraz edebilir.',
  sure: 'Ücretsizdir, sahibinin uzatma hakkından düşmez. Süresi dolmuş talep yeni tarihle yeniden yayına girer.',
};

const yarin = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

/**
 * Pazar › Talepler ve portföy (YonetimPazar.dc.html › talep; Karar 53). Talepler, portföy araçları ve garaj araçları;
 * seçip toplu işlem. Moderasyon işlemleri (gizle, düzeltme iste, kategori, belge, galeriye bildir) şikâyet yetkisiyle;
 * yayından kaldırma, yeniden yayına alma, düzeltme ve fotoğraf kaldırma ilan yönetimi yetkisiyle; süre değiştirme süre
 * yetkisiyle (sahip kararı, 7 Aralık 2026). Satıra tıklayınca ayrıntı açılır; taslaklar salt okunur.
 */
export default function TaleplerVePortfoy() {
  const { me } = useKonsol();
  const izinli = (p: string) => (me.permissions as Record<string, string | undefined>)[p] === 'tam';
  const [tur, setTur] = useState<ListingTab>('talep');
  const [taslak, setTaslak] = useState(false);
  const [satirlar, setSatirlar] = useState<ListingRow[] | null>(null);
  const [secim, setSecim] = useState<Record<string, boolean>>({});
  const [ara, setAra] = useState('');
  const [aranan, setAranan] = useState('');
  const [islem, setIslem] = useState<string | null>(null);
  const [gerekce, setGerekce] = useState('');
  const [bildir, setBildir] = useState(true);
  const [bitis, setBitis] = useState('');
  const [kategori, setKategori] = useState('');
  const [kategoriler, setKategoriler] = useState<{ slug: string; ad: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [acik, setAcik] = useState<string | null>(null);
  const islemCubugu = useRef<HTMLDivElement | null>(null);

  const yukle = useCallback(() => {
    setSatirlar(null);
    const q = new URLSearchParams();
    if (aranan) q.set('q', aranan);
    if (taslak) q.set('taslak', '1');
    yonetim<ListingRow[]>(`listings/${tur}?${q}`)
      .then(setSatirlar)
      .catch((e: Error) => setHata(e.message));
  }, [tur, aranan, taslak]);
  useEffect(yukle, [yukle]);
  useEffect(() => {
    fetch(`${API}/categories`)
      .then((r) => (r.ok ? (r.json() as Promise<PublicCategory[]>) : []))
      .then((l) =>
        setKategoriler(
          l.flatMap((c) => [
            { slug: c.slug, ad: c.name },
            ...c.children.map((x) => ({ slug: x.slug, ad: `${c.name} › ${x.name}` })),
          ]),
        ),
      )
      .catch(() => undefined);
  }, []);

  const islemler: Record<string, string> = Object.fromEntries([
    ...Object.entries(
      tur === 'talep' ? DEMAND_ACTIONS : tur === 'arac' ? VEHICLE_ACTIONS : GARAGE_ACTIONS,
    ).filter(([k]) => izinli(LISTING_ACTION_PERMISSION[k] ?? '')),
    ...(tur === 'talep' && izinli('ilan.sure') ? [['sure', 'Süreyi değiştir']] : []),
  ]);
  const secili = useMemo(() => (satirlar ?? []).filter((r) => secim[r.id]), [satirlar, secim]);
  const sablonlar = islem ? ((ACTION_REASONS as Record<string, string[]>)[`${tur}.${islem}`] ?? []) : [];
  const basliklar =
    tur === 'talep'
      ? { a: 'Talep', b: 'Kategori', c: 'İlk mesaj' }
      : tur === 'arac'
        ? { a: 'Araç', b: 'Doğrulama', c: 'Fiyat' }
        : { a: 'Garaj aracı', b: 'e-Devlet', c: 'Beklenen fiyat' };

  function sekme(k: ListingTab) {
    setTur(k);
    setTaslak(false);
    setSecim({});
    setIslem(null);
    setBilgi(null);
    setAcik(null);
  }

  function sec(k: string) {
    setIslem(k);
    setGerekce((ACTION_REASONS as Record<string, string[]>)[`${tur}.${k}`]?.[0] ?? '');
    setKategori('');
    setBildir(true);
    setBitis(k === 'sure' ? yarin() : '');
    setHata(null);
  }

  async function uygula() {
    if (!islem) return;
    setBusy(true);
    setHata(null);
    setBilgi(null);
    try {
      const ids = secili.map((s) => s.id);
      const r = await yonetim<{ yapilan: number; atlanan: string[]; notlar: string[] }>(
        islem === 'sure' ? 'listings/talep/sure' : `listings/${tur}/islem`,
        {
          method: 'POST',
          body:
            islem === 'sure'
              ? { ids, bitis, gerekce }
              : {
                  ids,
                  islem,
                  gerekce,
                  ...(islem === 'kategori' ? { kategori } : {}),
                  ...(islem === 'kaldir' || islem === 'yayinla' ? { bildir } : {}),
                },
        },
      );
      setBilgi(
        `${r.yapilan} kayıt için “${islemler[islem]}” uygulandı.${
          r.atlanan.length ? ` Uygun durumda olmadığı için atlananlar: ${r.atlanan.join(', ')}.` : ''
        }${r.notlar.length ? ` ${r.notlar.join(' · ')}` : ''}`,
      );
      setSecim({});
      setIslem(null);
      yukle();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className={stil.kutu1}>
        <h1 className="k-h1">Talepler ve portföy</h1>
        <p className="k-sub">
          Seçip toplu işlem yapabilirsin; satıra tıklayınca ayrıntı, düzeltme ve fotoğraflar açılır.
        </p>
      </div>
      <div role="tablist" aria-label="Tür" className={stil.kutu2}>
        {(Object.entries(LISTING_TABS) as [ListingTab, string][]).map(([k, ad]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tur === k}
            onClick={() => sekme(k)}
            className={cx(stil.dugme1, tur === k ? stil.dugme2 : stil.dugme3)}
            style={{ border: 0, borderBottom: `3px solid ${tur === k ? '#5B8CFF' : 'transparent'}` }}
          >
            {ad}
          </button>
        ))}
        {/* Tasarıma ek: numara ya da metinle arama, taslaklar (salt okunur) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAranan(ara.trim());
          }}
          className={stil.kutu3}
        >
          {tur !== 'garaj' ? (
            <label className={stil.etiket2}>
              <input
                type="checkbox"
                checked={taslak}
                onChange={(e) => {
                  setTaslak(e.target.checked);
                  setSecim({});
                  setIslem(null);
                  setAcik(null);
                }}
              />{' '}
              Taslaklar
            </label>
          ) : null}
          <label className="sr-only" htmlFor="ara">
            Ara
          </label>
          <input
            id="ara"
            value={ara}
            onChange={(e) => setAra(e.target.value)}
            placeholder={
              tur === 'talep'
                ? 'Talep no ya da başlık'
                : tur === 'arac'
                  ? 'Araç no ya da galeri'
                  : 'Marka, model ya da sahibi'
            }
            className={stil.girdi1}
          />
          <button type="submit" className={`k-btn-line ${stil.dugme4}`}>
            Ara
          </button>
        </form>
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
      {taslak ? (
        <p className="k-sub">Taslaklar yalnızca görüntülenir; işlem yapılmaz ve düzeltilmez.</p>
      ) : null}

      {secili.length && !taslak ? (
        <div className={stil.kutu4} ref={islemCubugu}>
          <div className={stil.kutu5}>
            <span className={stil.metin1}>{secili.length} seçili</span>
            {Object.entries(islemler).map(([k, ad]) => (
              <button
                key={k}
                type="button"
                aria-pressed={islem === k}
                onClick={() => sec(k)}
                className={cx(stil.dugme5, islem === k ? stil.dugme6 : stil.dugme7)}
                style={{ border: `1px solid ${islem === k ? '#FFFFFF' : '#5A6073'}` }}
              >
                {ad}
              </button>
            ))}
            {!Object.keys(islemler).length ? (
              <span className={stil.metin2}>Bu sekmede işlem yetkin yok.</span>
            ) : null}
          </div>
          {islem ? (
            <div className={stil.kutu6}>
              {islem === 'kategori' ? (
                <label className={stil.etiket1}>
                  Önerilen kategori
                  <select
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value)}
                    className={stil.girdi2}
                  >
                    <option value="">Seç</option>
                    {kategoriler.map((k) => (
                      <option key={k.slug} value={k.slug}>
                        {k.ad}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {islem === 'sure' ? (
                <label className={stil.etiket1}>
                  Yeni bitiş tarihi
                  <input
                    type="date"
                    value={bitis}
                    min={yarin()}
                    onChange={(e) => setBitis(e.target.value)}
                    className={stil.girdi2}
                  />
                </label>
              ) : null}
              {sablonlar.length > 1 ? (
                <label className={stil.etiket1}>
                  Gerekçe şablonu
                  <select
                    value={sablonlar.includes(gerekce) ? gerekce : ''}
                    onChange={(e) => e.target.value && setGerekce(e.target.value)}
                    className={stil.girdi3}
                  >
                    <option value="">Kendim yazacağım</option>
                    {sablonlar.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className={stil.etiket1}>
                {islem === 'kaldir' || islem === 'yayinla' ? 'Gerekçe' : 'Sahibine giden gerekçe'}
                <textarea
                  value={gerekce}
                  onChange={(e) => setGerekce(e.target.value)}
                  rows={2}
                  maxLength={500}
                  className={stil.girdi4}
                />
              </label>
              {islem === 'kaldir' || islem === 'yayinla' ? (
                <label className={stil.etiket2}>
                  <input type="checkbox" checked={bildir} onChange={(e) => setBildir(e.target.checked)} />{' '}
                  Sahibine gerekçeyle bildir
                </label>
              ) : null}
              <div className={stil.kutu7}>
                <button
                  type="button"
                  className="k-btn-ok"
                  disabled={
                    busy ||
                    gerekce.trim().length < 10 ||
                    (islem === 'kategori' && !kategori) ||
                    (islem === 'sure' && !bitis)
                  }
                  onClick={() => void uygula()}
                >
                  {busy ? 'Uygulanıyor…' : `${secili.length} kayda uygula`}
                </button>
                <button type="button" onClick={() => setIslem(null)} className={stil.dugme8}>
                  Vazgeç
                </button>
                {ACIKLAMA[islem] ? <span className={stil.metin2}>{ACIKLAMA[islem]}</span> : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <section className={`k-panel ${stil.kutu8}`}>
        <div className={stil.kutu9}>
          <span />
          <span>{basliklar.a}</span>
          <span>{basliklar.b}</span>
          <span>{basliklar.c}</span>
          <span>Durum</span>
        </div>
        {satirlar === null ? <div className="k-empty">Yükleniyor…</div> : null}
        {satirlar?.length === 0 ? <div className="k-empty">Kayıt yok.</div> : null}
        {satirlar?.map((t) => {
          const on = Boolean(secim[t.id]);
          const ton = TON[t.ton];
          return (
            <div key={t.id}>
              <div className={cx(stil.kutu10, on ? stil.kutu11 : stil.kutu12)}>
                {taslak ? (
                  <span />
                ) : (
                  // biome-ignore lint/a11y/useSemanticElements: tasarımdaki düğme biçimli seçim kutusu (YonetimPazar)
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-label={`Seç: ${t.ad}`}
                    onClick={() => setSecim((s) => ({ ...s, [t.id]: !s[t.id] }))}
                    className={cx(stil.dugme9, on ? stil.dugme10 : stil.kutu12)}
                    style={{ border: `2px solid ${on ? '#5B8CFF' : '#AEB5C4'}` }}
                  >
                    {on ? '✓' : ''}
                  </button>
                )}
                <span className={stil.metin3}>
                  <button
                    type="button"
                    aria-expanded={acik === t.id}
                    onClick={() => setAcik((a) => (a === t.id ? null : t.id))}
                    className={cx(stil.bag1, stil.dugme12)}
                  >
                    {t.ad}
                  </button>
                  <span className={stil.metin4}>
                    {t.alt}
                    {t.url ? (
                      <>
                        {' · '}
                        <a href={`${WEB}${t.url}`} target="_blank" rel="noreferrer">
                          sitede aç ↗
                        </a>
                      </>
                    ) : null}
                  </span>
                </span>
                <span className={stil.metin5}>{t.b}</span>
                <span className={stil.metin5}>{t.c}</span>
                <span>
                  <span className={stil.metin6} style={{ background: ton.bg, color: ton.fg }}>
                    {t.durum}
                  </span>
                </span>
              </div>
              {acik === t.id ? (
                <Ayrinti
                  tur={tur}
                  id={t.id}
                  duzenleyebilir={izinli('ilan.yonet')}
                  islemler={islemler}
                  islemSec={(k) => {
                    // Tek ilan için işlem (sahip bildirimi, 7 Aralık 2026: kaldırma düğmesi bulunamıyordu): yalnızca bu
                    // satır seçilir ve işlem çubuğu açılır
                    setSecim({ [t.id]: true });
                    setIslem(k);
                    requestAnimationFrame(() =>
                      islemCubugu.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                    );
                  }}
                  degisti={(m) => {
                    setBilgi(m);
                    yukle();
                  }}
                />
              ) : null}
            </div>
          );
        })}
      </section>
    </>
  );
}

/** Satırın ayrıntısı: bilgiler, açıklama, fotoğraflar; yetkiliye başlık/açıklama düzeltme ve fotoğraf kaldırma */
function Ayrinti({
  tur,
  id,
  duzenleyebilir,
  islemler,
  islemSec,
  degisti,
}: {
  tur: ListingTab;
  id: string;
  duzenleyebilir: boolean;
  /** Yetkinin izin verdiği işlemler (kaldır, yayına al, süre…); düğmeye basınca yalnızca bu ilan seçilir */
  islemler: Record<string, string>;
  islemSec: (islem: string) => void;
  degisti: (mesaj: string) => void;
}) {
  const [d, setD] = useState<ListingDetail | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [baslik, setBaslik] = useState('');
  const [aciklama, setAciklama] = useState('');
  const [gerekce, setGerekce] = useState('');
  const [fotoGerekce, setFotoGerekce] = useState('');
  const [fotoBildir, setFotoBildir] = useState(true);
  const [busy, setBusy] = useState(false);

  const doldur = useCallback((x: ListingDetail) => {
    setD(x);
    setBaslik(x.baslik);
    setAciklama(x.aciklama);
  }, []);
  useEffect(() => {
    yonetim<ListingDetail>(`listings/${tur}/${id}/detay`)
      .then(doldur)
      .catch((e: Error) => setHata(e.message));
  }, [tur, id, doldur]);

  async function kaydet() {
    if (!d) return;
    setBusy(true);
    setHata(null);
    try {
      const body: Record<string, string> = { gerekce };
      if (tur === 'talep' && baslik !== d.baslik) body.baslik = baslik;
      if (aciklama !== d.aciklama) body.aciklama = aciklama;
      if (!('baslik' in body) && !('aciklama' in body))
        throw new Error('Başlık ya da açıklamada değişiklik yok');
      doldur(await yonetim<ListingDetail>(`listings/${tur}/${id}/duzenle`, { method: 'POST', body }));
      setGerekce('');
      degisti('Düzeltme kaydedildi; sahibine bildirildi.');
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function fotoKaldir(fotoId: string) {
    if (!window.confirm('Bu fotoğraf kaldırılsın mı?')) return;
    setBusy(true);
    setHata(null);
    try {
      doldur(
        await yonetim<ListingDetail>(`listings/${tur}/foto/${fotoId}/kaldir`, {
          method: 'POST',
          body: { gerekce: fotoGerekce, bildir: fotoBildir },
        }),
      );
      degisti(fotoBildir ? 'Fotoğraf kaldırıldı; sahibine bildirildi.' : 'Fotoğraf kaldırıldı.');
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!d) return <div className={stil.kutu13}>{hata ?? 'Yükleniyor…'}</div>;
  const taslak = d.durum === 'Taslak';
  const duzelt = duzenleyebilir && d.duzenlenebilir;
  return (
    <div className={stil.kutu13}>
      <p className={stil.metin7}>
        <strong>{d.baslik || '(başlık yok)'}</strong> · {d.sahibi}
        {d.no ? ` · No ${d.no}` : ''}
        {taslak ? ' · taslak, salt okunur' : ''}
      </p>
      {d.kaldirmaNotu ? <p className={stil.metin8}>Kaldırma gerekçesi: {d.kaldirmaNotu}</p> : null}
      {!taslak && Object.keys(islemler).length ? (
        <div className={stil.kutu16}>
          {Object.entries(islemler).map(([k, ad]) => (
            <button
              key={k}
              type="button"
              className={k === 'kaldir' ? 'k-btn' : 'k-btn-line'}
              onClick={() => islemSec(k)}
            >
              {ad}
            </button>
          ))}
        </div>
      ) : null}
      <dl className={stil.liste1}>
        {d.bilgiler.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {d.fotolar.length ? (
        <>
          <div className={stil.kutu14}>
            {d.fotolar.map((f) => (
              <figure key={f.id} className={stil.kutu15}>
                {/* biome-ignore lint/performance/noImgElement: konsol köprüsünden gelen korumalı fotoğraf */}
                <img src={`/api/yonetim/${f.url}`} alt="" className={stil.gorsel1} />
                {duzelt ? (
                  <button
                    type="button"
                    disabled={busy || fotoGerekce.trim().length < 10}
                    title={fotoGerekce.trim().length < 10 ? 'Önce kaldırma gerekçesini yaz' : undefined}
                    onClick={() => void fotoKaldir(f.id)}
                    className={stil.dugme11}
                  >
                    Kaldır
                  </button>
                ) : null}
              </figure>
            ))}
          </div>
          {duzelt ? (
            <div className={stil.kutu7}>
              <input
                value={fotoGerekce}
                onChange={(e) => setFotoGerekce(e.target.value)}
                maxLength={500}
                placeholder="Fotoğraf kaldırma gerekçesi (ör. Fotoğrafta plaka okunuyor)"
                aria-label="Fotoğraf kaldırma gerekçesi"
                className={stil.girdi4}
              />
              <label className={stil.etiket2}>
                <input
                  type="checkbox"
                  checked={fotoBildir}
                  onChange={(e) => setFotoBildir(e.target.checked)}
                />{' '}
                Sahibine bildir
              </label>
            </div>
          ) : null}
        </>
      ) : null}
      {duzelt ? (
        <div className={stil.kutu6}>
          {tur === 'talep' ? (
            <label className={stil.etiket1}>
              Başlık
              <input
                value={baslik}
                maxLength={120}
                onChange={(e) => setBaslik(e.target.value)}
                className={stil.girdi4}
              />
            </label>
          ) : null}
          <label className={stil.etiket1}>
            Açıklama
            <textarea
              value={aciklama}
              rows={4}
              maxLength={4000}
              onChange={(e) => setAciklama(e.target.value)}
              className={stil.girdi4}
            />
          </label>
          <label className={stil.etiket1}>
            Sahibine giden gerekçe
            <input
              value={gerekce}
              maxLength={500}
              onChange={(e) => setGerekce(e.target.value)}
              placeholder="Ör. Açıklamadaki telefon numarasını kaldırdık"
              className={stil.girdi4}
            />
          </label>
          <div className={stil.kutu7}>
            <button
              type="button"
              className="k-btn-ok"
              disabled={busy || gerekce.trim().length < 10}
              onClick={() => void kaydet()}
            >
              Düzeltmeyi kaydet ve bildir
            </button>
          </div>
        </div>
      ) : (
        <p className={stil.metin9}>{d.aciklama || 'Açıklama yok.'}</p>
      )}
      {hata ? (
        <p className="k-error" role="alert">
          {hata}
        </p>
      ) : null}
    </div>
  );
}
