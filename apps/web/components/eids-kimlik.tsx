'use client';

import { useCallback, useEffect, useState } from 'react';
import { istek } from '../lib/istemci';
import stil from './eids-kimlik.module.css';

/** `GET /eids/kimlik`: e-Devlet ile kimlik doğrulamasının durumu (EİDS Faz 1) */
export interface EidsDurum {
  acik: boolean;
  galeri: boolean;
  gecerli: boolean;
  adSoyad: string | null;
  dogrulama: string | null;
  bitis: string | null;
}

export function useEidsKimlik(hesap?: string | null, hazir = true) {
  const [durum, setDurum] = useState<EidsDurum | null>(null);
  const yenile = useCallback(async () => {
    setDurum(await istek<EidsDurum>(`/eids/kimlik${hesap ? `?hesap=${hesap}` : ''}`).catch(() => null));
  }, [hesap]);
  useEffect(() => {
    if (hazir) yenile();
  }, [hazir, yenile]);
  return { durum, yenile };
}

/** Bakanlığın dönüşünden sonra adreste `?eids=tamam|hata&eidsMesaj=…` gelir; bir kez okunur ve adresten silinir */
function useDonusSonucu() {
  const [s, setS] = useState<{ ok: boolean; mesaj: string } | null>(null);
  useEffect(() => {
    const u = new URL(window.location.href);
    const e = u.searchParams.get('eids');
    if (!e) return;
    setS({
      ok: e === 'tamam',
      mesaj:
        e === 'tamam'
          ? 'e-Devlet doğrulaması tamamlandı'
          : (u.searchParams.get('eidsMesaj') ?? 'Doğrulanamadı'),
    });
    u.searchParams.delete('eids');
    u.searchParams.delete('eidsMesaj');
    window.history.replaceState(null, '', u.toString());
  }, []);
  return s;
}

const tarih = (s: string | null) => (s ? new Date(s).toLocaleDateString('tr-TR') : '');

/**
 * "e-Devlet ile doğrula" (Karar 17, 60; yönetmelik m.22). Kişi e-Devlet'e bir kez girer; kayıt bir yıl geçerli ve
 * araç sorgularında kullanılır. Galeride (`hesap`) galerinin yetkilisi vergi numarasıyla doğrular. Dönüşte bu sayfaya
 * (`hedef`) gelinir.
 */
export function EidsKimlikKutusu({
  durum,
  hesap,
  hedef,
}: {
  durum: EidsDurum | null;
  hesap?: string | null;
  hedef: string;
}) {
  const donus = useDonusSonucu();
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  if (!durum) return null;

  async function baslat() {
    setMesgul(true);
    setHata(null);
    try {
      const r = await istek<{ yol: string }>('/eids/oturum', {
        method: 'POST',
        body: { hesap: hesap ?? null, platform: 'web', hedef },
      });
      window.location.href = r.yol;
    } catch (e) {
      setHata((e as Error).message);
      setMesgul(false);
    }
  }

  return (
    <div className={stil.kutu}>
      {donus ? <p className={donus.ok ? stil.tamam : stil.hata}>{donus.mesaj}</p> : null}
      {hata ? <p className={stil.hata}>{hata}</p> : null}
      {!durum.acik ? (
        <p className={stil.metin}>
          e-Devlet doğrulaması henüz açılmadı. Ticaret Bakanlığı bağlantısı tamamlanınca buradan
          doğrulayabileceksiniz.
        </p>
      ) : durum.gecerli ? (
        <p className={stil.dogru}>
          <span className={stil.tik} aria-hidden="true">
            ✓
          </span>
          <span>
            <strong>e-Devlet ile doğrulandı</strong>
            {durum.adSoyad ? ` · ${durum.adSoyad}` : ''}
            {durum.bitis ? ` · ${tarih(durum.bitis)} tarihine kadar geçerli` : ''}
          </span>
        </p>
      ) : (
        <>
          <p className={stil.metin}>
            {durum.galeri
              ? 'Araçlarınızı ilana koymadan önce galerinizi temsile yetkili kişi (sahip ya da yönetici) e-Devlet ile bir kez doğrulanır. Ticaret Bakanlığı vergi numaranızla yetkinizi kontrol eder; doğrulama bir yıl geçerlidir.'
              : 'Aracınızı doğrulamadan önce kimliğinizi e-Devlet ile bir kez doğrularsınız. Doğrulama bir yıl geçerlidir; T.C. kimlik numaranız bize gelmez.'}
          </p>
          <button type="button" disabled={mesgul} onClick={baslat} className={stil.dugme}>
            {mesgul ? 'e-Devlet açılıyor…' : 'e-Devlet ile doğrula'}
          </button>
        </>
      )}
    </div>
  );
}
