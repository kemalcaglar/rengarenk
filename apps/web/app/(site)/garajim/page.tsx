'use client';

import { DOTS, GARAGE_REMOVE_REASONS, type GarageRemoveReason } from '@rengarenk/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  Anahtar,
  AracCizimi,
  DogrulandiRozeti,
  type IletArac,
  IletPenceresi,
  tl,
  UyumEtiketi,
  YerPenceresi,
} from '../../../components/garaj';
import { FotoCerceve } from '../../../components/garaj-foto';
import { HesabimMenu } from '../../../components/hesabim-menu';
import { cx } from '../../../lib/cx';
import { istek, useGiris } from '../../../lib/istemci';
import { zaman } from '../../../lib/talep-bicim';
import stil from './page.module.css';
import type { GarajArac, GarajOzet, Talipler } from './tipler';

/** Garajım (Garaj.dc.html; Karar 60–64). Garaj yalnızca sahibine görünür. */

const TINT = [
  ['#EEF3FF', '#5B8CFF'],
  ['#FFF6DF', '#FFC84A'],
  ['#E7FAF0', '#3DD68C'],
  ['#FFEEF6', '#FF6FB5'],
] as const;

const tarihYaz = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

/** Talip sayısı: tam uyanlar ve bütçesine yakın olanlar ayrı (liste önce tam, sonra yakın sıralı gelir) */
function TalipSayaci({ t }: { t: Talipler }) {
  const tam = t.liste.filter((x) => x.uyum !== 'yakin').length;
  const yakin = Math.max(0, t.sayi - tam);
  if (!yakin)
    return (
      <>
        <strong className={stil.koyu}>{t.sayi} talep</strong> uyuyor
      </>
    );
  return (
    <>
      {tam ? (
        <>
          <strong className={stil.koyu}>{tam} talep</strong> tam uyuyor,{' '}
        </>
      ) : null}
      <strong className={stil.koyu}>{yakin} talep</strong> bütçesine yakın
    </>
  );
}

function butceYazi(min: number | null, max: number | null) {
  if (!min && !max) return '';
  if (min === max || !min) return tl(max);
  return `${new Intl.NumberFormat('tr-TR').format(min)} – ${tl(max)}`;
}

export default function Garajim() {
  const giris = useGiris();
  const router = useRouter();
  const [o, setO] = useState<GarajOzet | null>(null);
  const [talipler, setTalipler] = useState<Record<string, Talipler>>({});
  const [hata, setHata] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [yer, setYer] = useState<null | 'dolu' | 'al'>(null);
  const [cik, setCik] = useState<GarajArac | null>(null);
  const [neden, setNeden] = useState<GarageRemoveReason>('sattim');
  const [ilet, setIlet] = useState<{ arac: IletArac; talep: { no: number; baslik: string } } | null>(null);
  const [tarihDuzen, setTarihDuzen] = useState<{ id: string; tur: string; deger: string } | null>(null);
  const [ipucuKapali, setIpucuKapali] = useState(false);

  const yukle = useCallback(async () => {
    const x = await istek<GarajOzet>('/garaj');
    setO(x);
    const l = await Promise.all(
      x.araclar
        .filter((a) => a.durum === 'AKTIF')
        .map(async (a) => [a.id, await istek<Talipler>(`/garaj/${a.id}/talipler`)] as const),
    );
    setTalipler(Object.fromEntries(l));
  }, []);

  useEffect(() => {
    if (giris === false) router.replace('/giris?sonra=/garajim');
    if (giris) yukle().catch((e: Error) => setHata(e.message));
  }, [giris, router, yukle]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function dene(is: () => Promise<unknown>, mesaj?: string) {
    setHata(null);
    try {
      await is();
      if (mesaj) setToast(mesaj);
    } catch (e) {
      setHata((e as Error).message);
    }
    await yukle().catch(() => undefined);
  }

  const dolu = o ? o.kapasite.etkin >= o.kapasite.toplam : false;
  const ekle = () => (dolu ? setYer('dolu') : router.push('/garajim/ekle'));
  const fiyat = o?.urun.tl ?? 149;

  // En yakın hatırlatma (30 gün içinde)
  const yakin = o?.araclar
    .filter((a) => a.durum === 'AKTIF')
    .flatMap((a) => a.hatirlatmalar.map((h) => ({ a, h })))
    .filter(({ h }) => h.kalan !== null && h.kalan >= 0 && h.kalan <= 30)
    .sort((x, y) => (x.h.kalan ?? 0) - (y.h.kalan ?? 0))[0];

  if (giris && o === null && !hata) return <div className={`rr-sayfa ${stil.kutu1}`} />;

  return (
    <div className={`rr-sayfa ${stil.kutu1}`}>
      <HesabimMenu aktif="/garajim" />
      <main className={stil.kutu2}>
        <div className={stil.ust}>
          <div>
            <h1 className={stil.baslik1}>Garajım</h1>
            {o ? (
              <p className={stil.metin1}>
                Garaj yeriniz:{' '}
                <strong className={stil.koyu}>
                  {o.kapasite.etkin} / {o.kapasite.toplam} dolu
                </strong>{' '}
                · {o.kapasite.ucretsiz} araç ücretsiz, ek garaj yeri {tl(fiyat)} / 12 ay
              </p>
            ) : null}
          </div>
          <button type="button" onClick={ekle} disabled={!o} className={stil.ekle}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Araç ekle
          </button>
        </div>

        <div className={stil.bilgi}>
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{ stroke: '#2450C8', flex: 'none', marginTop: 1 }}
          >
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <p className={stil.bilgiMetin}>
            <strong>Garajınız yalnızca size görünür.</strong> Plaka, şasi numarası ve kimlik bilginiz hiçbir
            zaman gösterilmez. Aracınızı siz iletmedikçe kimse göremez; aracınıza uyan bir talep açıldığında
            size haber veririz.
          </p>
        </div>

        {yakin && !ipucuKapali ? (
          <div className={stil.hatirlat} role="status">
            <span>
              <strong>
                {yakin.a.kisaAd}: {yakin.h.ad.toLocaleLowerCase('tr-TR')}{' '}
                {yakin.h.kalan === 0 ? 'bugün bitiyor' : `${yakin.h.kalan} gün sonra bitiyor`}
              </strong>
              {yakin.h.tarih ? ` (${tarihYaz(yakin.h.tarih)})` : ''}.
              {(yakin.h.kalan ?? 0) > 7 ? ' 7 gün kala bir kez daha hatırlatırız.' : ''}
            </span>
            <button type="button" onClick={() => setIpucuKapali(true)} className={stil.tamam}>
              Tamam
            </button>
          </div>
        ) : null}

        {hata ? (
          <p role="alert" className={stil.hata}>
            {hata}
          </p>
        ) : null}

        <div className={stil.liste}>
          {(o?.araclar ?? []).map((a, i) => {
            const [tint, ink] = TINT[i % TINT.length] ?? TINT[0];
            const t = talipler[a.id];
            const dogru = a.dogrulama === 'DOGRULANDI';
            const beklemede = a.durum === 'BEKLEMEDE';
            const haber = a.veri.haberVer !== false;
            const iletArac: IletArac = {
              id: a.id,
              ad: a.ad,
              ozet: a.ozet,
              foto: a.fotolar[0]?.url ?? null,
              beklenenFiyat: a.veri.beklenenFiyat ?? null,
            };
            return (
              <article key={a.id} className={cx(stil.kart, beklemede ? stil.soluk : undefined)}>
                <div className={stil.kartUst}>
                  <Link
                    href={`/garaj-araci/${a.id}`}
                    aria-label={`${a.ad} · araç sayfası`}
                    className={stil.gorsel}
                    style={{ background: tint }}
                  >
                    {a.fotolar[0] ? (
                      <FotoCerceve src={a.fotolar[0].url} alt={a.ad} oran="190 / 128" />
                    ) : (
                      <AracCizimi renk={ink} />
                    )}
                    <span className={stil.fotoSay}>
                      {a.fotolar.length ? `${a.fotolar.length} fotoğraf` : 'Fotoğraf yok'}
                    </span>
                  </Link>
                  <div className={stil.orta}>
                    <div className={stil.rozetler}>
                      {dogru ? <DogrulandiRozeti /> : null}
                      {a.dogrulama === 'BEKLIYOR' ? (
                        <span className={cx(stil.rozet, stil.rozetSari)}>e-Devlet onayı bekleniyor</span>
                      ) : null}
                      {a.dogrulama === 'TASLAK' || a.dogrulama === 'REDDEDILDI' ? (
                        <span className={cx(stil.rozet, stil.rozetSari)}>
                          {a.dogrulama === 'REDDEDILDI' ? 'Doğrulanamadı' : 'Doğrulanmadı'}
                        </span>
                      ) : null}
                      {beklemede ? (
                        <span className={cx(stil.rozet, stil.rozetGri)}>
                          {a.yonetimNotu != null
                            ? `Rengarenksite ekibi beklemeye aldı${a.yonetimNotu ? ` · ${a.yonetimNotu}` : ''}`
                            : 'Beklemede · garaj yeri süresi doldu'}
                        </span>
                      ) : null}
                      <span className={stil.kategori}>{a.kategori.ad}</span>
                    </div>
                    <h2 className={stil.baslik2}>
                      <Link href={`/garaj-araci/${a.id}`} className={stil.adBag}>
                        {a.ad}
                      </Link>
                    </h2>
                    <p className={stil.ozet}>{a.ozet}</p>
                    {a.dogrulama === 'REDDEDILDI' && a.eidsNot ? (
                      <p className={stil.eidsNot}>{a.eidsNot}</p>
                    ) : null}
                    <div className={stil.belgeler}>
                      <span className={stil.belge}>
                        <span
                          className={stil.nokta}
                          style={{ background: a.ekspertiz ? '#3DD68C' : '#AEB5C4' }}
                        />
                        {a.ekspertiz
                          ? `Ekspertiz raporu${a.ekspertiz.tarih ? ` · ${tarihYaz(a.ekspertiz.tarih)}` : ''}`
                          : 'Ekspertiz yok'}
                      </span>
                      <span className={stil.belge}>
                        <span className={stil.nokta} style={{ background: '#5B8CFF' }} />
                        {a.fotolar.length} fotoğraf
                      </span>
                    </div>
                  </div>
                  <div className={stil.sag}>
                    <div className={stil.fiyatKutu}>
                      <span className={stil.fiyatEtiket}>Beklediğiniz fiyat</span>
                      <span className={stil.fiyat}>
                        {a.veri.beklenenFiyat ? tl(a.veri.beklenenFiyat) : 'Yazılmadı'}
                      </span>
                      <span className={stil.fiyatNot}>Yalnızca size ve ilettiğiniz kişiye görünür</span>
                    </div>
                    {beklemede && a.yonetimNotu != null ? (
                      <Link
                        href="/destek"
                        className={stil.mavi}
                        title={`Rengarenksite ekibi beklemeye aldı${a.yonetimNotu ? `: ${a.yonetimNotu}` : ''}`}
                      >
                        Destek ekibine yaz
                      </Link>
                    ) : beklemede ? (
                      <button
                        type="button"
                        onClick={() =>
                          dene(
                            () => istek(`/garaj/${a.id}/etkin`, { method: 'POST', body: {} }),
                            'Araç yeniden etkin.',
                          )
                        }
                        className={stil.mavi}
                      >
                        Etkin yap
                      </button>
                    ) : !dogru ? (
                      <Link href={`/garajim/ekle?id=${a.id}&adim=5`} className={stil.mavi}>
                        e-Devlet ile doğrula
                      </Link>
                    ) : null}
                    <Link href={`/garajim/ekle?id=${a.id}`} className={stil.duzenle}>
                      Düzenle
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setNeden('sattim');
                        setCik(a);
                      }}
                      className={stil.cikar}
                    >
                      Sattım / garajdan çıkar
                    </button>
                  </div>
                </div>
                <div className={stil.kartAlt}>
                  <section className={stil.talipler} aria-label="Aracınıza talip olanlar">
                    <div className={stil.talipBas}>
                      <h3 className={stil.baslik3}>Aracınıza talip olanlar</h3>
                      {t?.sayi ? (
                        <span className={stil.talipOzet}>
                          <TalipSayaci t={t} />
                          {t.butceMax ? (
                            <>
                              {' '}
                              · bütçeler{' '}
                              <strong className={stil.koyu}>{butceYazi(t.butceMin, t.butceMax)}</strong>
                            </>
                          ) : null}
                        </span>
                      ) : null}
                    </div>
                    <div className={stil.talipListe}>
                      {beklemede ? (
                        <p className={stil.bos}>
                          Araç beklemede; etkin yaptığınızda talip olanları görebilirsiniz.
                        </p>
                      ) : t && t.liste.length === 0 ? (
                        <p className={stil.bos}>Şu an uyan talep yok. Açıldığında haber veririz.</p>
                      ) : (
                        (t?.liste ?? []).slice(0, 5).map((x, j) => (
                          <div key={x.no} className={stil.talip}>
                            <span className={stil.talipNokta} style={{ background: DOTS[j % DOTS.length] }} />
                            <div className={stil.talipMetin}>
                              <Link href={`/talep/${x.no}`} className={stil.talipBaslik}>
                                {x.baslik}
                              </Link>
                              <span className={stil.talipAlt}>
                                {[x.il, x.ilce, zaman(x.yayin), x.takas ? 'Takaslı' : null]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                              <UyumEtiketi uyum={x.uyum} fark={x.fark} />
                            </div>
                            <span className={stil.talipButce}>{x.butce}</span>
                            {x.iletildi ? (
                              <span className={cx(stil.rozet, stil.rozetYesil)}>İletildi</span>
                            ) : dogru ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setIlet({ arac: iletArac, talep: { no: x.no, baslik: x.baslik } })
                                }
                                className={stil.iletDugme}
                              >
                                Garajımdan ilet
                              </button>
                            ) : (
                              <span
                                className={stil.kilitli}
                                title="Aracı iletmek için önce e-Devlet ile doğrulamanız gerekiyor"
                              >
                                İletmek için doğrula
                              </span>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </section>
                  <aside className={stil.yan} aria-label="Bildirim ve hatırlatmalar">
                    <Anahtar
                      acik={haber}
                      baslik="Alıcı çıkarsa haber ver"
                      alt={
                        haber
                          ? a.veri.beklenenFiyat
                            ? 'Bütçesi beklediğiniz fiyata yakın yeni talepte · haftada en fazla 3'
                            : 'Uyan her yeni talepte · haftada en fazla 3'
                          : 'Kapalı · talip olanları yine burada görebilirsiniz'
                      }
                      degis={() =>
                        dene(
                          () => istek(`/garaj/${a.id}/ayar`, { method: 'PUT', body: { haberVer: !haber } }),
                          haber ? 'Bu araç için bildirim kapandı.' : 'Uyan talep açılınca haber vereceğiz.',
                        )
                      }
                    />
                    <h3 className={stil.yanBaslik}>Hatırlatmalar</h3>
                    {a.hatirlatmalar.map((h) => {
                      const duzen = tarihDuzen?.id === a.id && tarihDuzen.tur === h.tur ? tarihDuzen : null;
                      return (
                        <div key={h.tur} className={stil.tarihSatir}>
                          <span className={stil.tarihAd}>{h.ad}</span>
                          {duzen ? (
                            <span className={stil.tarihDuzen}>
                              <input
                                type="date"
                                aria-label={`${h.ad} bitişi`}
                                value={duzen.deger}
                                onChange={(e) => setTarihDuzen({ ...duzen, deger: e.target.value })}
                                className={stil.tarihGirdi}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setTarihDuzen(null);
                                  dene(
                                    () =>
                                      istek(`/garaj/${a.id}/ayar`, {
                                        method: 'PUT',
                                        body: { [h.tur]: duzen.deger || null },
                                      }),
                                    'Tarih kaydedildi.',
                                  );
                                }}
                                className={stil.tarihKaydet}
                              >
                                Kaydet
                              </button>
                            </span>
                          ) : h.yazi ? (
                            <button
                              type="button"
                              onClick={() => setTarihDuzen({ id: a.id, tur: h.tur, deger: h.tarih ?? '' })}
                              className={stil.tarihDeger}
                              style={{ color: h.kalan !== null && h.kalan <= 30 ? '#A35A00' : '#3A4052' }}
                            >
                              {h.yazi}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setTarihDuzen({ id: a.id, tur: h.tur, deger: '' })}
                              className={stil.tarihEkle}
                            >
                              Tarih ekle
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </aside>
                </div>
              </article>
            );
          })}

          {o && o.araclar.length === 0 ? (
            <div className={stil.ilk}>
              <strong className={stil.ilkBaslik}>Garajınız boş</strong>
              <span className={stil.ilkAlt}>
                Aracınızı eklerseniz uyan bir talep açıldığında haber veririz. İsterseniz aracınızı talep
                sahiplerine iletebilir ya da yeni talebinizde takasa koyabilirsiniz.
              </span>
              <Link href="/garajim/ekle" className={stil.ekle}>
                İlk aracı ekle
              </Link>
            </div>
          ) : null}

          {o && o.araclar.length > 0 ? (
            <div className={stil.dahaFazla}>
              <div className={stil.minSifir}>
                <strong className={stil.dahaBaslik}>Bir araç daha mı var?</strong>
                <span className={stil.dahaAlt}>
                  {o.kapasite.ekler.length
                    ? `Ek garaj yerleriniz: ${o.kapasite.ekler.map((e) => `${tarihYaz(e.bitis)}'e kadar`).join(', ')}.`
                    : dolu
                      ? 'Ücretsiz garaj yeriniz dolu. Ek garaj yeriyle aynı anda bir araç daha tutabilirsiniz.'
                      : 'Garajınızda boş yer var; aracınızı hemen ekleyebilirsiniz.'}
                </span>
              </div>
              <button type="button" onClick={() => (dolu ? setYer('al') : ekle())} className={stil.ikincil}>
                {dolu ? `Ek garaj yeri al · ${tl(fiyat)}` : 'Araç ekle'}
              </button>
            </div>
          ) : null}
        </div>
      </main>

      {yer ? <YerPenceresi fiyat={fiyat} dolu={yer === 'dolu'} kapat={() => setYer(null)} /> : null}

      {ilet ? (
        <IletPenceresi
          arac={ilet.arac}
          talep={ilet.talep}
          kapat={() => setIlet(null)}
          iletildi={() => {
            setIlet(null);
            setToast('Aracınız iletildi. Talep sahibi yanıtlayınca Mesajlarım’da görebilirsiniz.');
            yukle().catch(() => undefined);
          }}
        />
      ) : null}

      {cik ? (
        <div className={stil.perde}>
          <div role="dialog" aria-modal="true" aria-labelledby="cik-baslik" className={stil.pencere}>
            <h2 id="cik-baslik" className={stil.pencereBaslik}>
              {cik.kisaAd} garajdan çıksın mı?
            </h2>
            <p className={stil.pencereAlt}>
              İlettiğiniz kartlarda "Bu araç artık satışta değil" yazar. Takasa koyduğunuz bir talep varsa
              takassız sürer.
            </p>
            <div role="radiogroup" aria-label="Aracı neden çıkarıyorsunuz" className={stil.secenekler}>
              {GARAGE_REMOVE_REASONS.map((r) => {
                const on = neden === r.key;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: tasarımdaki özel seçim düğmesi (Garaj.dc.html)
                  <button
                    key={r.key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setNeden(r.key)}
                    className={cx(stil.secenek, on ? stil.secenekOn : undefined)}
                  >
                    <span className={cx(stil.radyo, on ? stil.radyoOn : undefined)} />
                    {r.ad}
                  </button>
                );
              })}
            </div>
            <div className={stil.dugmeler}>
              <button type="button" onClick={() => setCik(null)} className={stil.ikincil}>
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  const a = cik;
                  setCik(null);
                  dene(
                    () => istek(`/garaj/${a.id}/cikar`, { method: 'POST', body: { neden } }),
                    neden === 'vazgectim'
                      ? 'Araç garajdan çıkarıldı.'
                      : 'Araç garajdan çıkarıldı. Hayırlı olsun!',
                  );
                }}
                className={stil.pembe}
              >
                Garajdan çıkar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div role="status" className={stil.toast}>
          {toast}
        </div>
      ) : null}
    </div>
  );
}
