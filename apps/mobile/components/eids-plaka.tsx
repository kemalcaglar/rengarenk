import {
  butonOran,
  colors,
  type EidsOnSorgu,
  eidsDoldur,
  type KatalogSecimi,
  radii,
  tints,
} from '@rengarenk/shared';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { IstekHatasi, useOturum } from '../lib/oturum';
import { EidsKimlikKutusu, useEidsKimlik } from './eids-kimlik';
import { T, TInput } from './t';
import { girdiStil } from './talep/ortak';

/** Ön sorgunun sonucu ve sorulan plaka (araç kaydedilince doğrulama bu plakayla yapılır) */
export interface PlakaSonucu {
  plaka: string;
  r: EidsOnSorgu;
}

/**
 * Seçicide bir sütun seçilince (çoğu kez yakıt: benzin ya da LPG): e-Devlet'ten gelen ticari ada uyan adaylardan
 * sonraki sütunlar tekse doldurulur. Kişi önerilen marka ve modelden ayrıldıysa dokunulmaz.
 */
export function eidsTamamla(o: PlakaSonucu | null, s: KatalogSecimi): KatalogSecimi {
  const r = o?.r;
  if (r?.durum !== 'yetkili' || !r.adaylar || s.marka !== r.secim?.marka || s.model !== r.secim?.model)
    return s;
  return { ...s, ...eidsDoldur(r.adaylar, s) };
}

/** "RENAULT" → "Renault": katalogu olmayan kategoride elle yazılan marka için */
export function adYaz(s: string) {
  return s
    .toLocaleLowerCase('tr')
    .split(/(\s+|-)/)
    .map((p) => p.charAt(0).toLocaleUpperCase('tr') + p.slice(1))
    .join('');
}

const YESIL = '#11683F';

/**
 * Plakayla e-Devlet'ten getir (sahip isteği, 31 Aralık 2026; Karar 17, 60). Web `components/eids-plaka.tsx` ile aynı:
 * kişi (galeride galerinin kaydı) e-Devlet ile doğrulandıysa plakayı yazar, Ticaret Bakanlığı marka, ticari ad ve
 * model yılını verir; form katalogdan dolar ve model yılı kilitlenir. e-Devlet bağlantısı kapalıysa görünmez.
 */
export function EidsPlakaSorgu({
  yol,
  kategori,
  hesap,
  sonuc,
  onSonuc,
}: {
  yol: string;
  kategori: string;
  hesap?: string | null;
  sonuc: PlakaSonucu | null;
  onSonuc: (s: PlakaSonucu | null) => void;
}) {
  const { istek } = useOturum();
  const kimlik = useEidsKimlik(hesap ?? null);
  const [plaka, setPlaka] = useState('');
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  if (!kimlik.durum?.acik) return null;

  if (sonuc?.r.durum === 'yetkili' && sonuc.r.bakanlik) {
    const b = sonuc.r.bakanlik;
    return (
      <View
        style={{
          backgroundColor: '#E7FAF0',
          borderWidth: 1,
          borderColor: '#BFE9D2',
          borderRadius: radii.buton,
          padding: 12,
          gap: 8,
          marginBottom: 12,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T style={{ flex: 1, fontSize: 13.5, fontWeight: '500', color: YESIL }}>✓ e-Devlet kaydı geldi</T>
          <T
            style={{
              fontSize: 12,
              fontWeight: '500',
              backgroundColor: colors.surface,
              borderRadius: Math.min(radii.etiket, 6),
              overflow: 'hidden',
              paddingHorizontal: 8,
              paddingVertical: 2,
            }}
          >
            {sonuc.plaka}
          </T>
        </View>
        {(
          [
            ['Marka', b.marka],
            ['Ticari ad', b.ticariAd],
            ['Model yılı', b.modelYili],
          ] as const
        ).map(([k, d]) => (
          <View
            key={k}
            style={{
              flexDirection: 'row',
              gap: 8,
              backgroundColor: colors.surface,
              borderRadius: butonOran(8),
              paddingHorizontal: 10,
              paddingVertical: 8,
            }}
          >
            <T style={{ width: 76, fontSize: 12, color: colors.muted }}>{k}</T>
            <T style={{ flex: 1, fontSize: 12.5, fontWeight: '500' }}>{d}</T>
          </View>
        ))}
        <T style={{ fontSize: 12, lineHeight: 17.5 }}>
          Model yılı bu kayıttan gelir, değiştirilemez. Katalogda tek karşılığı olan bilgiler seçildi;
          kalanları aşağıdan seçebilirsiniz. Kilometre, renk ve hasar e-Devlet'te yok, bunları siz yazarsınız.
        </T>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setPlaka('');
            onSonuc(null);
          }}
        >
          <T style={{ fontSize: 12.5, fontWeight: '500', color: YESIL, textDecorationLine: 'underline' }}>
            Başka plaka gir
          </T>
        </Pressable>
      </View>
    );
  }

  async function getir() {
    setMesgul(true);
    setHata(null);
    try {
      const r = await istek<EidsOnSorgu>(yol, { method: 'POST', body: { plaka, kategori } });
      if (r.durum === 'yetkili') onSonuc({ plaka, r });
      else setHata(r.mesaj ?? "Bu araç için e-Devlet'te ilan yetkisi bulunamadı.");
    } catch (e) {
      if (e instanceof IstekHatasi && e.body.code === 'eids_kimlik') await kimlik.yenile();
      setHata((e as Error).message);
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
      <T style={{ fontSize: 13.5, fontWeight: '500' }}>Plakayla e-Devlet'ten getir</T>
      <T style={{ fontSize: 12.5, lineHeight: 18.5 }}>
        Plakayı yazınca marka, model ve model yılı Ticaret Bakanlığı'ndan gelir; aracınız da e-Devlet ile
        doğrulanır.
      </T>
      {kimlik.durum.gecerli ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TInput
            accessibilityLabel="Plaka"
            placeholder="34 ABC 123"
            autoCapitalize="characters"
            autoCorrect={false}
            value={plaka}
            onChangeText={(x) => setPlaka(x.toLocaleUpperCase('tr-TR'))}
            style={[girdiStil, { flex: 1, minWidth: 0 }]}
          />
          <Pressable
            accessibilityRole="button"
            onPress={getir}
            disabled={mesgul || !plaka.trim()}
            style={{
              backgroundColor: colors.blue,
              borderRadius: radii.buton,
              paddingHorizontal: 14,
              justifyContent: 'center',
              opacity: mesgul || !plaka.trim() ? 0.55 : 1,
            }}
          >
            <T style={{ fontSize: 13, fontWeight: '500', color: colors.onBlue }} numberOfLines={1}>
              {mesgul ? 'Sorgulanıyor…' : 'Getir'}
            </T>
          </Pressable>
        </View>
      ) : (
        <EidsKimlikKutusu durum={kimlik.durum} hesap={hesap ?? null} yenile={kimlik.yenile} />
      )}
      {hata ? (
        <T
          style={{
            fontSize: 12.5,
            lineHeight: 17.5,
            color: '#A3271F',
            backgroundColor: '#FFF0EE',
            borderRadius: butonOran(10),
            overflow: 'hidden',
            padding: 8,
          }}
        >
          {hata}
        </T>
      ) : null}
      <T style={{ fontSize: 12, color: colors.muted }}>
        İsterseniz plakasız devam edebilirsiniz; aracı katalogdan seçer, doğrulamayı sonra yaparsınız.
      </T>
    </View>
  );
}
