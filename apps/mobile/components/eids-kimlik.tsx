import { butonOran, colors, radii, tints } from '@rengarenk/shared';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useOturum } from '../lib/oturum';
import { T } from './t';

const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? 'http://localhost:3000';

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
  const { istek } = useOturum();
  const [durum, setDurum] = useState<EidsDurum | null>(null);
  const yenile = useCallback(async () => {
    setDurum(await istek<EidsDurum>(`/eids/kimlik${hesap ? `?hesap=${hesap}` : ''}`).catch(() => null));
  }, [istek, hesap]);
  useEffect(() => {
    if (hazir) yenile();
  }, [hazir, yenile]);
  return { durum, yenile };
}

const tarih = (s: string | null) => (s ? new Date(s).toLocaleDateString('tr-TR') : '');

/**
 * "e-Devlet ile doğrula" (Karar 17, 60). e-Devlet uygulama içi tarayıcıda açılır; Bakanlık sitedeki dönüş sayfasına
 * döner, o sayfa sonucu `rengarenk://eids` ile uygulamaya iletir. Galeride (`hesap`) yetkili kişi vergi numarasıyla
 * doğrular. Kayıt bir yıl geçerlidir.
 */
export function EidsKimlikKutusu({
  durum,
  hesap,
  yenile,
}: {
  durum: EidsDurum | null;
  hesap?: string | null;
  yenile: () => Promise<void>;
}) {
  const { istek } = useOturum();
  const [mesgul, setMesgul] = useState(false);
  const [sonuc, setSonuc] = useState<{ ok: boolean; mesaj: string } | null>(null);
  if (!durum) return null;

  async function baslat() {
    setMesgul(true);
    setSonuc(null);
    try {
      const r = await istek<{ yol: string }>('/eids/oturum', {
        method: 'POST',
        body: { hesap: hesap ?? null, platform: 'mobil' },
      });
      const s = await WebBrowser.openAuthSessionAsync(`${WEB}${r.yol}`, 'rengarenk://eids');
      if (s.type === 'success') {
        const q = new URL(s.url).searchParams;
        setSonuc({ ok: q.get('sonuc') === 'tamam', mesaj: q.get('mesaj') ?? '' });
      }
      await yenile();
    } catch (e) {
      setSonuc({ ok: false, mesaj: (e as Error).message });
    } finally {
      setMesgul(false);
    }
  }

  return (
    <View
      style={{
        backgroundColor: tints.blue,
        borderRadius: radii.buton,
        padding: 12,
        gap: 10,
        marginBottom: 12,
      }}
    >
      {sonuc ? (
        <T
          style={{
            fontSize: 12.5,
            color: sonuc.ok ? '#11683F' : '#A3271F',
            backgroundColor: sonuc.ok ? '#E7FAF0' : '#FDECEC',
            borderRadius: butonOran(10),
            overflow: 'hidden',
            padding: 8,
          }}
        >
          {sonuc.ok ? 'e-Devlet doğrulaması tamamlandı' : sonuc.mesaj || 'Doğrulanamadı'}
        </T>
      ) : null}
      {!durum.acik ? (
        <T style={{ fontSize: 12.5, lineHeight: 18.5 }}>
          e-Devlet doğrulaması henüz açılmadı. Ticaret Bakanlığı bağlantısı tamamlanınca buradan
          doğrulayabileceksiniz.
        </T>
      ) : durum.gecerli ? (
        <T style={{ fontSize: 12.5, color: '#11683F', lineHeight: 18.5 }}>
          ✓ <T style={{ fontWeight: '600', color: '#11683F' }}>e-Devlet ile doğrulandı</T>
          {durum.adSoyad ? ` · ${durum.adSoyad}` : ''}
          {durum.bitis ? ` · ${tarih(durum.bitis)} tarihine kadar geçerli` : ''}
        </T>
      ) : (
        <>
          <T style={{ fontSize: 12.5, lineHeight: 18.5 }}>
            {durum.galeri
              ? 'Araçlarınızı ilana koymadan önce galerinizi temsile yetkili kişi (sahip ya da yönetici) e-Devlet ile bir kez doğrulanır. Ticaret Bakanlığı vergi numaranızla yetkinizi kontrol eder; doğrulama bir yıl geçerlidir.'
              : 'Aracınızı doğrulamadan önce kimliğinizi e-Devlet ile bir kez doğrularsınız. Doğrulama bir yıl geçerlidir; T.C. kimlik numaranız bize gelmez.'}
          </T>
          <Pressable
            accessibilityRole="button"
            onPress={baslat}
            disabled={mesgul}
            style={{
              backgroundColor: colors.blue,
              borderRadius: radii.buton,
              paddingVertical: 12,
              alignItems: 'center',
              opacity: mesgul ? 0.55 : 1,
            }}
          >
            <T style={{ fontSize: 14, fontWeight: '600', color: colors.onBlue }}>
              {mesgul ? 'e-Devlet açılıyor…' : 'e-Devlet ile doğrula'}
            </T>
          </Pressable>
        </>
      )}
    </View>
  );
}
