'use client';

import { type Damage, PAINT_PARTS, PAINT_STATES } from '@rengarenk/shared';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type ComponentProps, useEffect, useState } from 'react';
import { AracSemasiGorunum } from '../../../../components/arac-semasi';
import { AracCizimi, DogrulandiRozeti, tl } from '../../../../components/garaj';
import { EkspertizPenceresi, FotoGaleri } from '../../../../components/garaj-foto';
import { TeknikTablo } from '../../../../components/teknik-tablo';
import { cx } from '../../../../lib/cx';
import { ApiHatasi, binlik, istek, useGiris } from '../../../../lib/istemci';
import stil from './page.module.css';

/**
 * Garaj aracının sayfası (sahip isteği, 7 Aralık 2026; Karar 60–62): sahibi, aracın iletildiği alıcı ve araç takasa
 * konduysa talebi gören kişi açar. Fotoğraflar, araç bilgisi, teknik özellikler ve donanım (katalogdan), boya ve
 * hasar, açıklama, ekspertiz. Plaka hiçbir yerde yazmaz.
 */

type Motorlar = ComponentProps<typeof TeknikTablo>['motorlar'];

interface Sayfa {
  id: string;
  rol: 'sahip' | 'alici' | 'takas';
  ad: string;
  kisaAd: string;
  katalog: { marka: string | null; seri: string | null; model: string | null; paket: string | null };
  kategori: { slug: string; ad: string };
  yil: number;
  km: number;
  yakit: string | null;
  vites: string | null;
  renk: string | null;
  il: string | null;
  ilce: string | null;
  ozet: string;
  dogrulandi: boolean;
  /** EİDS'ten gelen, değiştirilemeyen bilgiler */
  eids: { marka: string | null; model: string | null; yil: string | null } | null;
  satista: boolean;
  durum: 'AKTIF' | 'BEKLEMEDE' | 'CIKARILDI' | null;
  dogrulama: 'TASLAK' | 'BEKLIYOR' | 'DOGRULANDI' | 'REDDEDILDI' | null;
  dogrulamaAd: string | null;
  fotolar: string[];
  ekspertiz: { ad: string; tarih: string | null; url: string } | null;
  hasar: Damage;
  aciklama: string | null;
  fiyat: number | null;
  talepNo: number | null;
  hatirlatmalar: {
    tur: string;
    ad: string;
    tarih: string | null;
    yazi: string | null;
    kalan: number | null;
  }[];
  teknik: Motorlar;
}

const tarihYaz = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
const DURUM_AD: Record<string, string> = {
  orijinal: 'Orijinal',
  lokal: 'Lokal boyalı',
  boya: 'Boyalı',
  degisen: 'Değişen',
};

export default function GarajAraci() {
  const { id } = useParams<{ id: string }>();
  const giris = useGiris();
  const router = useRouter();
  const [a, setA] = useState<Sayfa | null>(null);
  const [yok, setYok] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [rapor, setRapor] = useState(false);

  useEffect(() => {
    if (giris === false) router.replace(`/giris?sonra=/garaj-araci/${id}`);
    if (!giris) return;
    istek<Sayfa>(`/garaj/${id}/sayfa`)
      .then(setA)
      .catch((e: Error) => {
        if (e instanceof ApiHatasi && e.status === 404) setYok(true);
        else setHata(e.message);
      });
  }, [giris, id, router]);

  if (yok) {
    return (
      <div className={stil.sayfa}>
        <div className={stil.bulunamadi}>
          <h1 className={stil.baslik}>Araç bulunamadı</h1>
          <p className={stil.soluk}>Bu araç garajdan çıkarılmış ya da size gösterilemiyor.</p>
          <Link href="/" className={stil.ikincil}>
            Ana sayfaya dön
          </Link>
        </div>
      </div>
    );
  }
  if (hata) {
    return (
      <div className={stil.sayfa}>
        <p role="alert" className={stil.hata}>
          {hata}
        </p>
      </div>
    );
  }
  if (!a) {
    return (
      <div className={stil.sayfa}>
        <p className={stil.soluk}>Yükleniyor…</p>
      </div>
    );
  }

  const h = a.hasar;
  const parcalar = h.parcalar ?? {};
  const durumlar = PAINT_STATES.filter((s) => s.key !== 'orijinal').map((s) => ({
    ...s,
    sayi: Object.values(parcalar).filter((x) => x === s.key).length,
  }));
  const isaretler: [string, string, boolean][] = [
    ['Tramer kaydı', h.tramer ? `${binlik(h.tramer)} TL` : 'Yok', !h.tramer],
    ['Şasi işlemi', h.sasiIslem ? 'Var' : 'Yok', !h.sasiIslem],
    ['Podye işlemi', h.podyeIslem ? 'Var' : 'Yok', !h.podyeIslem],
    ['Hava yastığı açıldı', h.airbagAcildi ? 'Evet' : 'Hayır', !h.airbagAcildi],
    ['Ağır hasar kaydı', h.agirHasar ? 'Var' : 'Yok', !h.agirHasar],
  ];
  const bilgiler: [string, string][] = (
    [
      ['Marka', a.katalog.marka],
      ['Seri', a.katalog.seri],
      ['Model', a.katalog.model],
      ['Paket', a.katalog.paket],
      ['Model yılı', String(a.yil)],
      ['Kilometre', `${binlik(a.km)} km`],
      ['Yakıt', a.yakit],
      ['Vites', a.vites],
      ['Renk', a.renk],
      ['Kategori', a.kategori.ad],
      ['Bulunduğu yer', [a.il, a.ilce].filter(Boolean).join(', ') || null],
    ] as [string, string | null][]
  ).filter((x): x is [string, string] => Boolean(x[1]));
  const cipler = [String(a.yil), `${binlik(a.km)} km`, a.yakit, a.vites, a.renk, a.il].filter(Boolean);

  return (
    <div className={stil.sayfa}>
      <nav aria-label="Konum" className={stil.yol}>
        {a.rol === 'sahip' ? (
          <Link href="/garajim">Garajım</Link>
        ) : a.talepNo ? (
          <Link href={`/talep/${a.talepNo}`}>Talep #{a.talepNo}</Link>
        ) : (
          <span>Garaj aracı</span>
        )}{' '}
        › {a.kategori.ad} › {[a.katalog.marka, a.katalog.seri].filter(Boolean).join(' ')}
      </nav>
      <div className={stil.ust}>
        <h1 className={stil.baslik}>{a.ad}</h1>
        <span className={stil.soluk}>
          {a.rol === 'sahip'
            ? 'Garajınızdaki araç · yalnızca siz ve ilettiğiniz kişiler görür'
            : a.rol === 'alici'
              ? 'Bireysel satıcının garajından size iletilen araç'
              : 'Talep sahibinin takasa verdiği araç'}
        </span>
      </div>

      {!a.satista && a.rol !== 'sahip' ? (
        <div className={stil.satistaDegil}>Bu araç artık satışta değil</div>
      ) : null}

      <div className={stil.duzen}>
        <div className={stil.ana}>
          <FotoGaleri
            fotolar={a.fotolar}
            ad={a.ad}
            ust={a.dogrulandi ? <DogrulandiRozeti kucuk /> : null}
            bos={<AracCizimi genislik={220} />}
          />

          <section className={stil.kutu} aria-labelledby="bilgi">
            <h2 id="bilgi" className={stil.altBaslik}>
              Araç bilgileri
            </h2>
            <div className={`rr-iki-sutun ${stil.bilgiler}`}>
              {bilgiler.map(([k, v]) => (
                <div key={k} className={stil.satir}>
                  <span className={stil.soluk}>{k}</span>
                  <span className={stil.deger}>{v}</span>
                </div>
              ))}
            </div>
          </section>

          <section className={stil.kutu} aria-labelledby="teknik">
            <h2 id="teknik" className={stil.altBaslik}>
              Teknik özellikler ve donanım
            </h2>
            <TeknikTablo
              motorlar={a.teknik}
              not={[a.katalog.model, a.katalog.paket ? `${a.katalog.paket} paketi` : null, String(a.yil)]
                .filter(Boolean)
                .join(' · ')}
            />
            <p className={stil.dipNot}>
              Değerler katalogdaki Türkiye'de satılan sürümlerden gelir; aracın kendi donanımı farklı
              olabilir.
            </p>
          </section>

          <section className={stil.kutu} aria-labelledby="hasar">
            <h2 id="hasar" className={stil.altBaslik}>
              Boya, değişen ve hasar
            </h2>
            <div className={stil.hasarDuzen}>
              <AracSemasiGorunum parts={parcalar} lejant etiket="Parça bazında boya ve değişen" />
              <div className={stil.hasarListe}>
                <div className={stil.lejant}>
                  {durumlar.map((d) => (
                    <span key={d.key} className={stil.lejantOge}>
                      <span className={stil.renkKare} style={{ background: d.renk }} />
                      {DURUM_AD[d.key]} · {d.sayi ? `${d.sayi} parça` : 'yok'}
                    </span>
                  ))}
                </div>
                {PAINT_PARTS.filter((p) => parcalar[p.key] && parcalar[p.key] !== 'orijinal').map((p) => (
                  <div key={p.key} className={stil.hasarSatir}>
                    <span className={stil.parcaAd}>{p.ad}</span>
                    <span className={stil.parcaDurum}>{DURUM_AD[parcalar[p.key] as string]}</span>
                  </div>
                ))}
                {isaretler.map(([k, v, iyi]) => (
                  <div key={k} className={stil.hasarSatir}>
                    <span className={stil.parcaAd}>{k}</span>
                    <span className={cx(stil.isaret, iyi ? stil.iyi : stil.uyari)}>{v}</span>
                  </div>
                ))}
                <p className={stil.dipNot}>
                  Boya, değişen ve hasar bilgileri araç sahibinin beyanıdır; ekspertiz raporuyla
                  karşılaştırmanızı öneririz.
                </p>
              </div>
            </div>
          </section>

          {a.aciklama ? (
            <section className={stil.kutu} aria-labelledby="aciklama">
              <h2 id="aciklama" className={stil.altBaslik}>
                {a.rol === 'sahip' ? 'Araç hakkında notunuz' : 'Satıcının notu'}
              </h2>
              <p className={stil.aciklama}>{a.aciklama}</p>
            </section>
          ) : null}
        </div>

        <aside className={stil.yan} aria-label="Fiyat ve işlemler">
          <section className={stil.kutu}>
            <div className={stil.rozetler}>
              {a.dogrulandi ? <DogrulandiRozeti /> : null}
              {a.rol === 'sahip' && a.dogrulama && a.dogrulama !== 'DOGRULANDI' ? (
                <span className={stil.rozetSari}>{a.dogrulamaAd}</span>
              ) : null}
              {a.rol === 'sahip' && a.durum === 'BEKLEMEDE' ? (
                <span className={stil.rozetGri}>Beklemede</span>
              ) : null}
            </div>
            <div className={stil.cipler}>
              {cipler.map((c) => (
                <span key={c} className={stil.cip}>
                  {c}
                </span>
              ))}
            </div>
            {a.fiyat ? (
              <div className={stil.fiyatKutu}>
                <div className={stil.fiyat}>{tl(a.fiyat)}</div>
                <div className={stil.soluk}>
                  {a.rol === 'sahip'
                    ? 'Beklediğiniz fiyat · yalnızca siz görürsünüz'
                    : 'Satıcının beklediği fiyat'}
                </div>
              </div>
            ) : null}
            {a.ekspertiz ? (
              <button type="button" onClick={() => setRapor(true)} className={stil.raporDugme}>
                <span>
                  Ekspertiz raporu
                  {a.ekspertiz.tarih ? (
                    <span className={stil.raporTarih}> · {tarihYaz(a.ekspertiz.tarih)}</span>
                  ) : null}
                </span>
                <span className={stil.raporAc}>Aç</span>
              </button>
            ) : (
              <p className={stil.dipNot}>Ekspertiz raporu eklenmemiş.</p>
            )}
            <div className={stil.dugmeler}>
              {a.rol === 'sahip' ? (
                <>
                  <Link href={`/garajim/ekle?id=${a.id}`} className={stil.birincil}>
                    Düzenle
                  </Link>
                  <Link href="/garajim" className={stil.ikincil}>
                    Garajıma dön
                  </Link>
                </>
              ) : (
                <>
                  {a.talepNo ? (
                    <Link href={`/talep/${a.talepNo}`} className={stil.birincil}>
                      Talebe dön
                    </Link>
                  ) : null}
                  {a.rol === 'alici' ? (
                    <Link href="/mesajlarim" className={stil.ikincil}>
                      Mesajlarım
                    </Link>
                  ) : null}
                </>
              )}
            </div>
          </section>

          {a.rol === 'sahip' && a.hatirlatmalar.some((x) => x.tarih) ? (
            <section className={stil.kutu} aria-labelledby="hatirlatma">
              <h2 id="hatirlatma" className={stil.yanBaslik}>
                Hatırlatmalar
              </h2>
              {a.hatirlatmalar
                .filter((x) => x.tarih)
                .map((x) => (
                  <div key={x.tur} className={stil.satir}>
                    <span className={stil.soluk}>{x.ad}</span>
                    <span
                      className={cx(stil.deger, x.kalan !== null && x.kalan <= 30 ? stil.yakin : undefined)}
                    >
                      {x.yazi}
                    </span>
                  </div>
                ))}
            </section>
          ) : null}

          <p className={stil.dipNot}>
            Plaka ve ruhsat bilgisi paylaşılmaz.
            {a.dogrulandi ? " EİDS'den yetki doğrulaması yapıldı" : ''}
            {a.dogrulandi && a.eids
              ? ` (${[a.eids.marka, a.eids.model, a.eids.yil].filter(Boolean).join(' · ')}).`
              : a.dogrulandi
                ? '.'
                : ''}
          </p>
        </aside>
      </div>

      {rapor && a.ekspertiz ? (
        <EkspertizPenceresi
          url={a.ekspertiz.url}
          baslik={`Ekspertiz raporu${a.ekspertiz.tarih ? ` · ${tarihYaz(a.ekspertiz.tarih)}` : ''}`}
          kapat={() => setRapor(false)}
        />
      ) : null}
    </div>
  );
}
