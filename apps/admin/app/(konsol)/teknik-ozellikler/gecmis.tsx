'use client';

import {
  aralikMetni,
  type DonanimGrubu,
  type EkSatir,
  TEKNIK_ALANLARI,
  TEKNIK_SATIRLAR,
  type TeknikDuzeltme,
  vitesYaz,
} from '@rengarenk/shared';
import { useCallback, useEffect, useState } from 'react';
import { tarih, yonetim } from '../../../lib/istemci';
import { Duzenleyici } from './duzenleyici';
import stil from './gecmis.module.css';

export interface GecmisKaydi {
  id: string;
  modelId: string;
  arac: string | null;
  motor: string;
  yillar: [number | null, number | null];
  paket: string | null;
  vites: string | null;
  govde: string | null;
  degerler: TeknikDuzeltme;
  donanim: DonanimGrubu[] | null;
  gizli: string[];
  ekSatirlar: EkSatir[];
  not: string | null;
  durum: 'aktif' | 'kaldirildi';
  yerineGelen: string | null;
  ekleyen: string | null;
  kaldiran: string | null;
  zaman: string;
  kaldirilma: string | null;
}

const VITES_AD: Record<string, string> = {
  manuel: 'Manuel',
  otomatik: 'Otomatik',
  yari_otomatik: 'Yarı otomatik',
};
const GOVDE_AD = Object.fromEntries(
  TEKNIK_ALANLARI.find((a) => a.key === 'govdeler')?.secenekler ?? [],
) as Record<string, string>;

const kapsam = (k: GecmisKaydi) =>
  [
    k.yillar[0] || k.yillar[1] ? `${k.yillar[0] ?? '…'}–${k.yillar[1] ?? 'devam'}` : 'bütün yıllar',
    k.govde ? (GOVDE_AD[k.govde] ?? k.govde) : null,
    k.paket ? `${k.paket} paketi` : 'bütün paketler',
    k.vites ? (VITES_AD[k.vites] ?? k.vites) : 'bütün vitesler',
  ]
    .filter(Boolean)
    .join(' · ');

const degerYaz = (k: string, v: unknown) => {
  const a = TEKNIK_ALANLARI.find((x) => x.key === k);
  const d =
    Array.isArray(v) && typeof v[0] === 'number'
      ? `${aralikMetni(v as [number, number], a?.basamak ?? 0)}${a?.birim ? ` ${a.birim}` : ''}`
      : k === 'vitesler'
        ? (v as string[]).map(vitesYaz).join(', ')
        : (v as string[]).map((x) => a?.secenekler?.find(([s]) => s === x)?.[1] ?? x).join(', ');
  return [a?.ad ?? k, d] as const;
};

const ogeSayisi = (g: readonly DonanimGrubu[] | null) => (g ?? []).reduce((n, x) => n + x.ogeler.length, 0);

/**
 * İşlem geçmişi (sahip isteği, 8 Aralık 2026): elle girilen teknik özellik ve donanım kayıtları, en yeni önce. Etkin
 * kayıt kaldırılabilir; kaldırılan kayıt geri getirilebilir (düzenlemeyle kaldırıldıysa yerine gelen kayıt kaldırılır,
 * yani düzenleme geri alınır). Hiçbir kayıt silinmez.
 */
export function Gecmis({ modelId, degisti }: { modelId?: string; degisti?: () => void }) {
  const [liste, setListe] = useState<GecmisKaydi[] | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [acik, setAcik] = useState<string | null>(null);
  const [duzenle, setDuzenle] = useState<string | null>(null);
  const [yalnizEtkin, setYalnizEtkin] = useState(false);
  const [ara, setAra] = useState('');

  const yukle = useCallback(() => {
    yonetim<GecmisKaydi[]>(`catalog/teknik/gecmis${modelId ? `?model=${modelId}` : ''}`)
      .then(setListe)
      .catch((e: Error) => setHata(e.message));
  }, [modelId]);
  useEffect(yukle, [yukle]);

  async function islem(k: GecmisKaydi, tur: 'kaldir' | 'geri-getir') {
    const soru =
      tur === 'kaldir'
        ? 'Bu kayıt kaldırılsın mı? Kayıt silinmez; kaynaktaki değer (ya da önceki kayıt) yeniden gösterilir.'
        : k.yerineGelen
          ? 'Bu kayıt geri getirilsin mi? Kayıt düzenlenerek değiştirilmişti; yerine gelen kayıt kaldırılır.'
          : 'Bu kayıt geri getirilsin mi? Talep sayfalarında yeniden uygulanır.';
    if (!window.confirm(soru)) return;
    setHata(null);
    setMesaj(null);
    try {
      await yonetim(`catalog/teknik/duzeltme/${k.id}/${tur}`, { method: 'POST', body: {} });
      setMesaj(tur === 'kaldir' ? 'Kayıt kaldırıldı.' : 'Kayıt geri getirildi.');
      yukle();
      degisti?.();
    } catch (err) {
      setHata((err as Error).message);
    }
  }

  if (!liste) return <div className="k-panel k-empty">{hata ?? 'Yükleniyor…'}</div>;
  const q = ara.trim().toLocaleLowerCase('tr');
  const gorunen = liste.filter(
    (k) =>
      (!yalnizEtkin || k.durum === 'aktif') &&
      (!q || `${k.arac ?? ''} ${k.motor}`.toLocaleLowerCase('tr').includes(q)),
  );
  return (
    <div className={stil.kutu1}>
      {modelId ? null : (
        <div className={stil.arac}>
          <input
            className={stil.ara}
            placeholder="Araç ya da motor ara (ör. Megane, 1.3 TCe)"
            value={ara}
            onChange={(e) => setAra(e.target.value)}
          />
          <label className={stil.secim}>
            <input type="checkbox" checked={yalnizEtkin} onChange={(e) => setYalnizEtkin(e.target.checked)} />
            Yalnızca etkin kayıtlar
          </label>
        </div>
      )}
      {hata ? (
        <p className="k-error" role="alert">
          {hata}
        </p>
      ) : null}
      {mesaj ? (
        <p className="k-ok" role="status">
          {mesaj}
        </p>
      ) : null}
      {gorunen.length === 0 ? (
        <div className="k-panel k-empty">Kayıt yok.</div>
      ) : (
        gorunen.map((k) => {
          const degerler = Object.entries(k.degerler);
          const donanimSayi = ogeSayisi(k.donanim);
          return (
            <div key={k.id}>
              <section
                className={`k-panel ${stil.satir} ${k.durum === 'aktif' ? '' : stil.soluk}`}
                aria-label={`${k.arac ?? ''} ${k.motor}`}
              >
                <div className={stil.ust}>
                  <div className={stil.bilgi}>
                    <strong>
                      {modelId ? null : `${k.arac ?? ''} ${k.motor} · `}
                      {kapsam(k)}
                    </strong>
                    <span className={stil.alt}>
                      {tarih(k.zaman)}
                      {k.ekleyen ? ` · ${k.ekleyen}` : ''}
                      {' · '}
                      {degerler.length ? `${degerler.length} değer` : 'değer yok'}
                      {donanimSayi
                        ? ` · ${donanimSayi} donanım öğesi`
                        : k.donanim?.length === 0
                          ? ' · donanım listesi boşaltıldı'
                          : ''}
                      {k.gizli.length ? ` · ${k.gizli.length} gizli satır` : ''}
                      {k.ekSatirlar.length ? ` · ${k.ekSatirlar.length} ek satır` : ''}
                    </span>
                    <span className={stil.alt}>
                      {k.durum === 'aktif' ? (
                        <span className={`k-pill ${stil.etkin}`}>Etkin</span>
                      ) : (
                        <span className={`k-pill ${stil.kaldirildi}`}>
                          {k.yerineGelen ? 'Düzenlendi (yerine yeni kayıt)' : 'Kaldırıldı'}
                        </span>
                      )}
                      {k.kaldirilma ? ` ${tarih(k.kaldirilma)}${k.kaldiran ? ` · ${k.kaldiran}` : ''}` : ''}
                    </span>
                  </div>
                  <div className={stil.dugmeler}>
                    <button
                      type="button"
                      className="k-btn-line"
                      aria-expanded={acik === k.id}
                      onClick={() => setAcik((x) => (x === k.id ? null : k.id))}
                    >
                      {acik === k.id ? 'Gizle' : 'Ayrıntı'}
                    </button>
                    {modelId ? null : (
                      <button
                        type="button"
                        className="k-btn-line"
                        onClick={() => setDuzenle((x) => (x === k.id ? null : k.id))}
                      >
                        {duzenle === k.id ? 'Aracı kapat' : 'Aracı aç'}
                      </button>
                    )}
                    {k.durum === 'aktif' ? (
                      <button
                        type="button"
                        className={`k-btn-line ${stil.kirmizi}`}
                        onClick={() => islem(k, 'kaldir')}
                      >
                        Kaldır
                      </button>
                    ) : (
                      <button type="button" className="k-btn-ok" onClick={() => islem(k, 'geri-getir')}>
                        {k.yerineGelen ? 'Düzenlemeyi geri al' : 'Geri getir'}
                      </button>
                    )}
                  </div>
                </div>
                {acik === k.id ? (
                  <div className={stil.ayrinti}>
                    {degerler.length ? (
                      <dl className={stil.degerler}>
                        {degerler.map(([a, v]) => {
                          const [ad, d] = degerYaz(a, v);
                          return (
                            <div key={a}>
                              <dt>{ad}</dt>
                              <dd>{d}</dd>
                            </div>
                          );
                        })}
                      </dl>
                    ) : null}
                    {k.donanim?.map((g) => (
                      <p key={g.ad} className={stil.donanim}>
                        <b>{g.ad}:</b> {g.ogeler.join(', ')}
                      </p>
                    ))}
                    {k.gizli.length ? (
                      <p className={stil.donanim}>
                        <b>Gizli satırlar:</b>{' '}
                        {k.gizli.map((g) => TEKNIK_SATIRLAR.find((t) => t.key === g)?.etiket ?? g).join(', ')}
                      </p>
                    ) : null}
                    {k.ekSatirlar.length ? (
                      <p className={stil.donanim}>
                        <b>Ek satırlar:</b> {k.ekSatirlar.map((e) => `${e.etiket}: ${e.deger}`).join(', ')}
                      </p>
                    ) : null}
                    {k.not ? <p className={stil.donanim}>Not: {k.not}</p> : null}
                  </div>
                ) : null}
              </section>
              {duzenle === k.id ? <Duzenleyici key={k.modelId} modelId={k.modelId} /> : null}
            </div>
          );
        })
      )}
    </div>
  );
}
