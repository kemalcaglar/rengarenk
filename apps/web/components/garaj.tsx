'use client';

import { MESSAGE_MAX } from '@rengarenk/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { cx } from '../lib/cx';
import { binlik, istek } from '../lib/istemci';
import stil from './garaj.module.css';
import { EkspertizPenceresi, FotoBuyutucu, FotoCerceve, KucukFoto } from './garaj-foto';

/** Garajım (Karar 60–64) web parçaları: ilet penceresi, garaj dolu penceresi, takas kartı, anahtar */

export const tl = (n: number | null | undefined) => (n ? `${binlik(n)} TL` : '');

/** Garaj aracının talebe uyumu: bütçe içinde "tam", pazarlık payı içinde "yakın" (GARAGE_PRICE_TOLERANCE) */
export type GarajUyum = 'tam' | 'yakin';

/**
 * Pazarlık payı yazısı (sahip isteği, 7 Aralık 2026). `fark` TL: artı = beklenen fiyat bütçenin üstünde, eksi = altında.
 */
export function uyumYazisi(uyum: GarajUyum | undefined, fark: number | undefined) {
  if (uyum !== 'yakin' || !fark) return null;
  return `${binlik(Math.abs(fark))} TL ${fark > 0 ? 'üstünde' : 'altında'} · pazarlıkla konuşabilirsiniz`;
}

/** "Tam uyuyor" ya da "Bütçesine yakın" etiketi ve fark yazısı */
export function UyumEtiketi({ uyum, fark }: { uyum?: GarajUyum; fark?: number }) {
  const yazi = uyumYazisi(uyum, fark);
  return (
    <span className={stil.uyum}>
      <span className={cx(stil.rozet, yazi ? stil.rozetSari : stil.rozetYesil)}>
        {yazi ? 'Bütçesine yakın' : 'Tam uyuyor'}
      </span>
      {yazi ? <span className={stil.uyumYazi}>{yazi}</span> : null}
    </span>
  );
}

/** Fotoğrafı olmayan araç için tasarımdaki araç çizimi */
export function AracCizimi({ renk = '#5B8CFF', genislik = 132 }: { renk?: string; genislik?: number }) {
  return (
    <svg width={genislik} height={(genislik * 46) / 112} viewBox="0 0 112 46" fill="none" aria-hidden="true">
      <path
        d="M8 34c0-6 4-9 10-10l14-10c4-3 8-4 13-4h22c6 0 10 2 14 6l8 8c8 1 15 3 15 10v4H8z"
        style={{ fill: renk }}
        opacity="0.85"
      />
      <circle cx="30" cy="38" r="7" fill="#1E2333" />
      <circle cx="84" cy="38" r="7" fill="#1E2333" />
      <circle cx="30" cy="38" r="3" fill="#FFFFFF" />
      <circle cx="84" cy="38" r="3" fill="#FFFFFF" />
    </svg>
  );
}

export function DogrulandiRozeti({ kucuk }: { kucuk?: boolean }) {
  return (
    <span className={cx(stil.rozet, stil.rozetYesil, kucuk ? stil.rozetKucuk : undefined)}>
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12l5 5 9-10" />
      </svg>
      e-Devlet ile doğrulandı
    </span>
  );
}

/** Tasarımdaki açma/kapama anahtarı (role="switch") */
export function Anahtar({
  acik,
  degis,
  baslik,
  alt,
}: {
  acik: boolean;
  degis: () => void;
  baslik: string;
  alt?: string;
}) {
  return (
    <button type="button" role="switch" aria-checked={acik} onClick={degis} className={stil.anahtar}>
      <span>
        <span className={stil.anahtarBaslik}>{baslik}</span>
        {alt ? <span className={stil.anahtarAlt}>{alt}</span> : null}
      </span>
      <span className={cx(stil.anahtarYol, acik ? stil.anahtarAcik : undefined)}>
        <span className={stil.anahtarTop} />
      </span>
    </button>
  );
}

function Pencere({ id, children, kapat }: { id: string; children: React.ReactNode; kapat: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && kapat();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [kapat]);
  return (
    <div className={stil.perde}>
      <div role="dialog" aria-modal="true" aria-labelledby={id} className={stil.pencere}>
        {children}
      </div>
    </div>
  );
}

/** "Garajın dolu" (Garaj.dc.html › yer): ek garaj yeri ürünü Haklarım'daki ödeme akışıyla alınır */
export function YerPenceresi({ fiyat, dolu, kapat }: { fiyat: number; dolu: boolean; kapat: () => void }) {
  const router = useRouter();
  return (
    <Pencere id="yer-baslik" kapat={kapat}>
      <h2 id="yer-baslik" className={stil.pencereBaslik}>
        {dolu ? 'Garajınız dolu' : 'Ek garaj yeri'}
      </h2>
      <p className={stil.pencereAlt}>
        {dolu
          ? 'Garajınızda aynı anda 1 araç ücretsiz durur. Yeni araç için ek garaj yeri alabilir ya da bir aracınızı garajdan çıkarabilirsiniz.'
          : 'Garajınızda aynı anda bir araç daha tutmak için ek garaj yeri alabilirsiniz.'}
      </p>
      <div className={stil.urun}>
        <div>
          <strong className={stil.urunAd}>Ek garaj yeri</strong>
          <span className={stil.urunNot}>Aynı anda 1 araç daha · 12 ay</span>
        </div>
        <strong className={stil.urunFiyat}>{tl(fiyat)}</strong>
      </div>
      <ul className={stil.liste}>
        <li>Otomatik yenilenmez; süre dolmadan 30 ve 7 gün önce haber veririz.</li>
        <li>Süre dolunca araç silinmez, beklemeye düşer. Hangi aracın etkin kalacağını siz seçersiniz.</li>
        <li>Ödeme kartla, faturanız e-postanıza gelir.</li>
      </ul>
      <div className={stil.dugmeler}>
        <button type="button" onClick={kapat} className={stil.ikincil}>
          Vazgeç
        </button>
        <button
          type="button"
          onClick={() => router.push('/haklarim?sepet=garaj_yeri')}
          className={cx(stil.birincil, stil.yesil)}
        >
          Ödemeye geç · {tl(fiyat)}
        </button>
      </div>
    </Pencere>
  );
}

export interface IletArac {
  id: string;
  ad: string;
  ozet: string;
  foto: string | null;
  beklenenFiyat: number | null;
}
interface MesajDurumu {
  kendi: boolean;
  yazildi: string | null;
  hesap?: string;
  hesaplar: { id: string; ad: string; galeri: boolean }[];
  gunluk: { toplam: number; kalan: number } | null;
  ek: number;
  engel: string | null;
}

/** Talebe ilk mesaj durumu, kişinin kendi (bireysel) hesabıyla: kalan hak ve daha önce yazıldı mı */
function useMesajDurumu(talepNo: number, acik = true) {
  const [d, setD] = useState<MesajDurumu | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  useEffect(() => {
    if (!acik) return;
    (async () => {
      let x = await istek<MesajDurumu>(`/talepler/${talepNo}/mesaj`);
      const bireysel = x.hesaplar.find((h) => !h.galeri);
      if (bireysel && x.hesap !== bireysel.id)
        x = await istek<MesajDurumu>(`/talepler/${talepNo}/mesaj?hesap=${bireysel.id}`);
      setD(x);
    })().catch((e: Error) => setHata(e.message));
  }, [talepNo, acik]);
  return { d, hata, hak: (d?.gunluk?.kalan ?? 0) + (d?.ek ?? 0) };
}

/**
 * Garajımdan ilet (Garaj.dc.html › dlg; Karar 61): araç talep sahibine kart olarak gider, ilk mesaj hakkından 1 düşer.
 * Her zaman kişinin kendi (bireysel) hesabından yazılır.
 */
export function IletPenceresi({
  arac,
  talep,
  kapat,
  iletildi,
}: {
  arac: IletArac;
  talep: { no: number; baslik: string };
  kapat: () => void;
  iletildi: (sohbetId: string) => void;
}) {
  const { d, hata: durumHata, hak } = useMesajDurumu(talep.no);
  const [metin, setMetin] = useState(
    `Merhaba, aradığınız araca uygun bir ${arac.ad.replace(/^\d{4} /, '')} aracım var. Fotoğraflar kartta. Görmek isterseniz yazın.`,
  );
  const [fiyatGoster, setFiyatGoster] = useState(Boolean(arac.beklenenFiyat));
  const [hata, setHata] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);

  async function gonder() {
    setHata(null);
    setMesgul(true);
    try {
      const r = await istek<{ id: string }>(`/garaj/${arac.id}/ilet`, {
        method: 'POST',
        body: { talepNo: talep.no, metin, fiyatGoster },
      });
      iletildi(r.id);
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  }
  const kapali = mesgul || !metin.trim() || !d || Boolean(d.engel) || Boolean(d.yazildi) || hak < 1;

  return (
    <Pencere id="ilet-baslik" kapat={kapat}>
      <h2 id="ilet-baslik" className={stil.pencereBaslik}>
        Garajımdan ilet
      </h2>
      <p className={stil.pencereAlt}>
        <strong className={stil.koyu}>{talep.baslik}</strong> talebinin sahibine aracınız kart olarak gider.
        Plakanız ve kimlik bilginiz görünmez.
      </p>
      <div className={stil.ozetKart}>
        <div className={stil.ozetGorsel}>
          {arac.foto ? <KucukFoto src={arac.foto} alt="" /> : <AracCizimi genislik={70} />}
        </div>
        <div className={stil.minSifir}>
          <DogrulandiRozeti kucuk />
          <strong className={stil.ozetAd}>{arac.ad}</strong>
          <span className={stil.ozetAlt}>
            {[arac.ozet, fiyatGoster && arac.beklenenFiyat ? tl(arac.beklenenFiyat) : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      </div>
      <label htmlFor="ilet-metin" className={stil.etiket}>
        Mesajın
      </label>
      <textarea
        id="ilet-metin"
        rows={3}
        maxLength={MESSAGE_MAX}
        value={metin}
        onChange={(e) => setMetin(e.target.value)}
        className={stil.girdi}
      />
      {arac.beklenenFiyat ? (
        <label className={stil.isaretSatir}>
          <input
            type="checkbox"
            className="rr-isaret"
            checked={fiyatGoster}
            onChange={(e) => setFiyatGoster(e.target.checked)}
          />
          <span>Beklediğim fiyatı ({tl(arac.beklenenFiyat)}) kartta göster</span>
        </label>
      ) : null}
      <p className={stil.not}>
        İlk mesaj hakkından 1 düşer · kalan <strong className={stil.koyu}>{d ? hak : '…'}</strong>. Kapora
        istemeyin ve vermeyin.
      </p>
      {d?.yazildi ? (
        <p className={stil.uyari}>
          Bu talebe zaten yazdınız.{' '}
          <Link href={`/mesajlarim?sohbet=${d.yazildi}`} className={stil.bag}>
            Sohbete git
          </Link>
        </p>
      ) : null}
      {d && !d.yazildi && hak < 1 ? (
        <p className={stil.uyari}>
          İlk mesaj hakkınız bitti.{' '}
          <Link href="/haklarim?sepet=mesaj_10" className={stil.bag}>
            Ek mesaj hakkı al
          </Link>
        </p>
      ) : null}
      {d?.engel || hata || durumHata ? (
        <p role="alert" className={stil.hata}>
          {hata ?? durumHata ?? d?.engel}
        </p>
      ) : null}
      <div className={stil.dugmeler}>
        <button type="button" onClick={kapat} className={stil.ikincil}>
          Vazgeç
        </button>
        <button type="button" disabled={kapali} onClick={gonder} className={stil.birincil}>
          {mesgul ? 'İletiliyor…' : 'Aracımı ilet'}
        </button>
      </div>
    </Pencere>
  );
}

export interface TakasKartVeri {
  aracId: string;
  ad: string;
  kisaAd: string;
  ozet: string;
  boya: string[];
  nakit: number | null;
  fotolar: string[];
  ekspertiz: string | null;
  beklenenFiyat: number | null;
}

/** Takaslı talebin bütçe ve araç kartı (Takas.dc.html › talep sayfası; Karar 62) */
export function TakasKarti({ k, sahibi }: { k: TakasKartVeri; sahibi?: boolean }) {
  const [sira, setSira] = useState(0);
  const [buyuk, setBuyuk] = useState(false);
  const [rapor, setRapor] = useState(false);
  const foto = k.fotolar[sira];
  return (
    <section className={stil.takas} aria-label="Takaslı talep">
      <div className={stil.takasUst}>
        <span className={stil.takasEtiket}>Bütçe</span>
        <span className={cx(stil.rozet, stil.rozetPembe)}>Takaslı</span>
      </div>
      <strong className={stil.takasButce}>Takas aracı{k.nakit ? ` + ${tl(k.nakit)}` : ''}</strong>
      <div className={stil.takasKart}>
        <div className={stil.takasGorsel}>
          {foto ? (
            <FotoCerceve
              src={foto}
              alt={`${k.ad} fotoğraf ${sira + 1}`}
              oran="16 / 10"
              onClick={() => setBuyuk(true)}
            />
          ) : (
            <AracCizimi />
          )}
          <span className={stil.solUst}>
            <DogrulandiRozeti kucuk />
          </span>
          {k.fotolar.length > 1 ? (
            <span className={stil.takasOklar}>
              <button
                type="button"
                aria-label="Önceki fotoğraf"
                onClick={() => setSira((x) => (x + k.fotolar.length - 1) % k.fotolar.length)}
                className={stil.ok}
              >
                ‹
              </button>
              <span className={stil.sayac}>
                {sira + 1} / {k.fotolar.length}
              </span>
              <button
                type="button"
                aria-label="Sonraki fotoğraf"
                onClick={() => setSira((x) => (x + 1) % k.fotolar.length)}
                className={stil.ok}
              >
                ›
              </button>
            </span>
          ) : null}
        </div>
        <div className={stil.takasIc}>
          <span className={stil.pembeEtiket}>Takasa verilecek araç</span>
          <strong className={stil.takasAd}>{k.ad}</strong>
          <span className={stil.ozetAlt}>
            {[k.ozet, ...k.boya, k.ekspertiz ? 'Ekspertizli' : null].filter(Boolean).join(' · ')}
          </span>
          {k.ekspertiz ? (
            <button type="button" onClick={() => setRapor(true)} className={stil.takasBag}>
              Ekspertiz raporu
            </button>
          ) : null}
          {sahibi && k.beklenenFiyat ? (
            <span className={stil.not}>
              Bu araç için beklediğiniz: {tl(k.beklenenFiyat)} · yalnızca size görünür
            </span>
          ) : null}
          <Link
            href={`/garaj-araci/${k.aracId}`}
            className={cx(stil.cerceveBag, stil.tamGenis, stil.sayfaBag)}
          >
            Aracın tüm bilgileri
          </Link>
        </div>
      </div>
      {buyuk ? (
        <FotoBuyutucu fotolar={k.fotolar} baslangic={sira} ad={k.ad} kapat={() => setBuyuk(false)} />
      ) : null}
      {rapor && k.ekspertiz ? (
        <EkspertizPenceresi
          url={k.ekspertiz}
          baslik={`${k.kisaAd} · ekspertiz raporu`}
          kapat={() => setRapor(false)}
        />
      ) : null}
    </section>
  );
}

export interface TalepGarajAraci {
  id: string;
  ad: string;
  ozet: string;
  foto: string | null;
  skor: number;
  uyum?: GarajUyum;
  /** TL; artı = beklenen fiyat bütçenin üstünde */
  fark?: number;
  dogrulandi: boolean;
  beklenenFiyat: number | null;
  iletildi: boolean;
}

/**
 * Talep sayfasının sağ sütunu (GarajIlet.dc.html; Karar 61): garajındaki doğrulanmış araç bu talebe uyuyorsa ilk mesajla
 * iletilir; doğrulanmamışsa doğrulamaya, garajı boşsa araç eklemeye çağırır.
 */
export function GarajIletKutusu({ talepNo, talepBaslik }: { talepNo: number; talepBaslik: string }) {
  const [r, setR] = useState<{ kendi: boolean; garajVar: boolean; uyan: TalepGarajAraci[] } | null>(null);
  const [secili, setSecili] = useState<string | null>(null);
  const [metin, setMetin] = useState('');
  const [fiyatGoster, setFiyatGoster] = useState(true);
  const [hata, setHata] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [sohbet, setSohbet] = useState<string | null>(null);

  useEffect(() => {
    istek<{ kendi: boolean; garajVar: boolean; uyan: TalepGarajAraci[] }>(`/garaj/talep/${talepNo}`)
      .then(setR)
      .catch(() => setR(null));
  }, [talepNo]);

  const dogru = (r?.uyan ?? []).filter((a) => a.dogrulandi);
  const arac = dogru.find((a) => a.id === secili) ?? dogru.find((a) => !a.iletildi) ?? dogru[0];
  const { d, hak } = useMesajDurumu(talepNo, Boolean(arac && !arac.iletildi));
  useEffect(() => {
    if (arac && !metin)
      setMetin(
        `Merhaba, aradığınız araca uygun bir ${arac.ad.replace(/^\d{4} /, '')} aracım var. Fotoğraflar kartta.`,
      );
  }, [arac, metin]);

  if (!r || r.kendi) return null;

  if (!r.garajVar)
    return (
      <section className={stil.kutuKesik}>
        <strong className={stil.kutuBaslik}>Aracınız bu talebe uyuyor mu?</strong>
        <p className={stil.kutuMetin}>
          Aracınızı garajınıza eklerseniz uyan taleplere tek dokunuşla iletebilirsiniz. Garaj yalnızca size
          görünür.
        </p>
        <Link href="/garajim/ekle" className={cx(stil.tamGenis, stil.yesilBag)}>
          Garajıma araç ekle
        </Link>
      </section>
    );

  if (!r.uyan.length) return null;

  if (!arac) {
    const a = r.uyan[0] as TalepGarajAraci;
    return (
      <section className={stil.kutuDuz}>
        <span className={cx(stil.rozet, stil.rozetSari)}>Garajınızdaki araç doğrulanmamış</span>
        <p className={stil.kutuMetin}>
          <strong className={stil.koyu}>{a.ad}</strong> bu talebe uyuyor. İletmek için önce e-Devlet ile
          doğrulamanız gerekiyor.
        </p>
        <Link href={`/garajim/ekle?id=${a.id}&adim=5`} className={cx(stil.tamGenis, stil.cerceveBag)}>
          e-Devlet ile doğrula
        </Link>
      </section>
    );
  }

  async function gonder() {
    if (!arac) return;
    setHata(null);
    setMesgul(true);
    try {
      const x = await istek<{ id: string }>(`/garaj/${arac.id}/ilet`, {
        method: 'POST',
        body: { talepNo, metin, fiyatGoster: fiyatGoster && Boolean(arac.beklenenFiyat) },
      });
      setSohbet(x.id);
      setR((o) => o && { ...o, uyan: o.uyan.map((u) => (u.id === arac.id ? { ...u, iletildi: true } : u)) });
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  }

  const gitti = arac.iletildi || Boolean(sohbet);
  const yazildi = !gitti && d?.yazildi;
  return (
    <section className={stil.kutuDuz} aria-label={`${talepBaslik} için garajdan ilet`}>
      <span className={cx(stil.rozet, arac.uyum === 'yakin' ? stil.rozetSari : stil.rozetYesil)}>
        {arac.uyum === 'yakin'
          ? 'Garajınızdaki aracınız bu talebin bütçesine yakın'
          : 'Garajınızdaki aracınız bu talebe uyuyor'}
      </span>
      {dogru.length > 1 ? (
        <select
          aria-label="İletilecek araç"
          value={arac.id}
          onChange={(e) => setSecili(e.target.value)}
          className={cx(stil.girdi, stil.secim)}
        >
          {dogru.map((a) => (
            <option key={a.id} value={a.id}>
              {a.ad}
              {a.uyum === 'yakin' ? ' (bütçesine yakın)' : ''}
              {a.iletildi ? ' (iletildi)' : ''}
            </option>
          ))}
        </select>
      ) : null}
      <div className={stil.aracSatir}>
        <Link
          href={`/garaj-araci/${arac.id}`}
          aria-label={`${arac.ad} · araç sayfası`}
          className={stil.aracGorsel}
        >
          {arac.foto ? <KucukFoto src={arac.foto} alt="" /> : <AracCizimi genislik={62} />}
        </Link>
        <div className={stil.minSifir}>
          <Link href={`/garaj-araci/${arac.id}`} className={cx(stil.aracAd, stil.adBag)}>
            {arac.ad}
          </Link>
          <span className={stil.aracAlt}>
            {arac.ozet} · %{arac.skor} uyum
          </span>
          <UyumEtiketi uyum={arac.uyum} fark={arac.fark} />
        </div>
      </div>
      {gitti ? (
        <div className={stil.basari}>
          <strong>Aracınızı ilettiniz.</strong> Yanıt gelince Mesajlarım'da görebilirsiniz.{' '}
          <Link href={sohbet ? `/mesajlarim?sohbet=${sohbet}` : '/mesajlarim'} className={stil.bag}>
            Sohbete git
          </Link>
        </div>
      ) : yazildi ? (
        <p className={stil.uyari}>
          Bu talebe zaten yazdınız; aracınızı sohbette paylaşabilirsiniz.{' '}
          <Link href={`/mesajlarim?sohbet=${yazildi}`} className={stil.bag}>
            Sohbete git
          </Link>
        </p>
      ) : (
        <>
          <label htmlFor="garaj-ilk" className={stil.etiketUst}>
            İlk mesajınız
          </label>
          <textarea
            id="garaj-ilk"
            rows={3}
            maxLength={MESSAGE_MAX}
            value={metin}
            onChange={(e) => setMetin(e.target.value)}
            className={stil.girdi}
          />
          {arac.beklenenFiyat ? (
            <label className={stil.isaretSatir}>
              <input
                type="checkbox"
                className="rr-isaret"
                checked={fiyatGoster}
                onChange={(e) => setFiyatGoster(e.target.checked)}
              />
              <span>Beklediğim fiyatı kartta göster ({tl(arac.beklenenFiyat)})</span>
            </label>
          ) : null}
          {hata || d?.engel ? (
            <p role="alert" className={stil.hata}>
              {hata ?? d?.engel}
            </p>
          ) : null}
          <button
            type="button"
            disabled={mesgul || !metin.trim() || !d || Boolean(d.engel) || hak < 1}
            onClick={gonder}
            className={cx(stil.birincil, stil.tamGenis, stil.ust14)}
          >
            {mesgul ? 'İletiliyor…' : 'Garajımdan ilet'}
          </button>
          <p className={stil.ortaNot}>
            {d && hak < 1 ? (
              <>
                İlk mesaj hakkınız bitti ·{' '}
                <Link href="/haklarim?sepet=mesaj_10" className={stil.bag}>
                  ek hak al
                </Link>
              </>
            ) : (
              `İlk mesaj hakkından 1 düşer · bugün kalan ${d ? hak : '…'}`
            )}
          </p>
        </>
      )}
      <Link href="/garajim" className={stil.garajaGit}>
        Garajıma git
      </Link>
    </section>
  );
}

/** Sohbetteki garaj aracı kartı (messages.service › garajKartlari) */
export interface GarajSohbetKartVeri {
  ad: string;
  ozet: string;
  fiyat: number | null;
  foto: string | null;
  satista: boolean;
  garaj: { id: string; dogrulandi: boolean; fotolar: string[]; ekspertiz: string | null; boya: string[] };
}

/**
 * Alıcının sohbetinde bireysel satıcının garaj aracı (GarajIlet.dc.html › garaj aracı kartı; Karar 61). Araç satıldı ya
 * da garajdan çıktıysa fotoğraf ve ekspertiz gösterilmez, "Bu araç artık satışta değil" yazar. Fotoğraf ve ekspertiz
 * aynı sayfada açılır (yeni sekme yok); bütün bilgiler aracın sayfasında (`/garaj-araci/:id`).
 */
export function GarajSohbetKarti({ k, className }: { k: GarajSohbetKartVeri; className?: string }) {
  const [sira, setSira] = useState(0);
  const [buyuk, setBuyuk] = useState(false);
  const [rapor, setRapor] = useState(false);
  const fotolar = k.garaj.fotolar;
  const foto = fotolar[sira] ?? k.foto;
  return (
    <div className={cx(stil.sohbetKart, className)}>
      <div className={stil.sohbetGorsel}>
        {foto ? (
          <FotoCerceve
            src={foto}
            alt={`${k.ad} fotoğraf ${sira + 1}`}
            oran="16 / 10"
            onClick={fotolar.length ? () => setBuyuk(true) : undefined}
          />
        ) : (
          <AracCizimi genislik={120} />
        )}
        {k.garaj.dogrulandi && k.satista ? (
          <span className={stil.solUst}>
            <DogrulandiRozeti kucuk />
          </span>
        ) : null}
        {fotolar.length > 1 ? (
          <span className={stil.takasOklar}>
            <button
              type="button"
              aria-label="Önceki fotoğraf"
              onClick={() => setSira((x) => (x + fotolar.length - 1) % fotolar.length)}
              className={stil.ok}
            >
              ‹
            </button>
            <span className={stil.sayac}>
              {sira + 1} / {fotolar.length}
            </span>
            <button
              type="button"
              aria-label="Sonraki fotoğraf"
              onClick={() => setSira((x) => (x + 1) % fotolar.length)}
              className={stil.ok}
            >
              ›
            </button>
          </span>
        ) : null}
        {!k.satista ? (
          <div className={stil.satistaDegil}>
            <span>Bu araç artık satışta değil</span>
          </div>
        ) : null}
      </div>
      <div className={stil.takasIc}>
        <span className={stil.pembeEtiket}>Bireysel satıcının aracı</span>
        <strong className={stil.sohbetAd}>{k.ad}</strong>
        <span className={stil.ozetAlt}>{k.ozet}</span>
        {k.garaj.ekspertiz || k.garaj.boya.length ? (
          <div className={stil.cipler}>
            {k.garaj.ekspertiz ? (
              <button type="button" onClick={() => setRapor(true)} className={cx(stil.cipGri, stil.cipDugme)}>
                Ekspertiz raporu
              </button>
            ) : null}
            {k.garaj.boya.map((b) => (
              <span key={b} className={b.includes('lokal') ? stil.cipSari : stil.cipMavi}>
                {b}
              </span>
            ))}
          </div>
        ) : null}
        {k.fiyat ? (
          <div className={stil.fiyatSatir}>
            <span className={stil.aracAlt}>Satıcının beklediği</span>
            <strong className={stil.fiyat}>{tl(k.fiyat)}</strong>
          </div>
        ) : null}
        {k.garaj.id ? (
          <Link
            href={`/garaj-araci/${k.garaj.id}`}
            className={cx(stil.cerceveBag, stil.tamGenis, stil.sayfaBag)}
          >
            Aracın sayfası
          </Link>
        ) : null}
      </div>
      {buyuk ? (
        <FotoBuyutucu fotolar={fotolar} baslangic={sira} ad={k.ad} kapat={() => setBuyuk(false)} />
      ) : null}
      {rapor && k.garaj.ekspertiz ? (
        <EkspertizPenceresi
          url={k.garaj.ekspertiz}
          baslik={`${k.ad} · ekspertiz raporu`}
          kapat={() => setRapor(false)}
        />
      ) : null}
    </div>
  );
}
