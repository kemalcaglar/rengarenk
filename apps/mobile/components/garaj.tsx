import { butonOran, colors, kartOran, radii } from '@rengarenk/shared';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Pressable, Switch, TextInput, View } from 'react-native';
import { API } from '../lib/api';
import { useOturum } from '../lib/oturum';
import { T } from './t';

const binlik = (n: number) => new Intl.NumberFormat('tr-TR').format(n);

/** Garajım (Karar 60–64) yalnızca `garaj` özellik anahtarı açıkken görünür */
export function useGarajAcik(): boolean {
  const { durum, istek } = useOturum();
  const [acik, setAcik] = useState(false);
  useEffect(() => {
    if (durum !== 'uye') {
      setAcik(false);
      return;
    }
    istek<{ flags: Record<string, boolean> }>('/flags')
      .then((f) => setAcik(Boolean(f.flags.garaj)))
      .catch(() => setAcik(false));
  }, [durum, istek]);
  return acik;
}

const kutu = () => ({
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.line,
  borderRadius: kartOran(20),
  padding: 16,
  marginTop: 12,
});

/** Basit araç çizimi (fotoğraf yoksa) */
function AracCizim({ g = 46 }: { g?: number }) {
  return (
    <View
      style={{
        width: g,
        height: g * 0.42,
        borderRadius: butonOran(8),
        backgroundColor: colors.blue,
        opacity: 0.8,
      }}
    />
  );
}

interface Uyan {
  id: string;
  ad: string;
  ozet: string;
  foto: string | null;
  skor: number;
  dogrulandi: boolean;
  beklenenFiyat: number | null;
  iletildi: boolean;
}

/**
 * Talep sayfası "Garajımdan ilet" kutusu (GarajIlet.dc.html; Karar 61): garajındaki uyan araç, ilk mesaj ve "beklediğim
 * fiyatı kartta göster". Doğrulanmamış araçta doğrulamaya, garajı boşsa araç eklemeye çağırır.
 */
export function GarajIletKutusu({ talepNo, yayinda }: { talepNo: number; yayinda: boolean }) {
  const { istek } = useOturum();
  const acik = useGarajAcik();
  const [v, setV] = useState<{ kendi: boolean; garajVar: boolean; uyan: Uyan[] } | null>(null);
  const [metin, setMetin] = useState('');
  const [fiyat, setFiyat] = useState(true);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [gitti, setGitti] = useState<string | null>(null);

  const yukle = useCallback(() => {
    istek<{ kendi: boolean; garajVar: boolean; uyan: Uyan[] }>(`/garaj/talep/${talepNo}`)
      .then(setV)
      .catch(() => setV(null));
  }, [istek, talepNo]);
  useEffect(() => {
    if (acik) yukle();
  }, [acik, yukle]);

  if (!acik || !v || v.kendi || !yayinda) return null;
  const arac = v.uyan.find((u) => u.dogrulandi && !u.iletildi);
  const iletilmis = v.uyan.find((u) => u.iletildi);
  const dogrulanmamis = v.uyan.find((u) => !u.dogrulandi);

  async function ilet() {
    if (!arac) return;
    setMesgul(true);
    setHata(null);
    try {
      const r = await istek<{ id: string }>(`/garaj/${arac.id}/ilet`, {
        method: 'POST',
        body: { talepNo, metin: metin.trim(), fiyatGoster: fiyat && arac.beklenenFiyat !== null },
      });
      setGitti(r.id);
      yukle();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  }

  if (gitti || (iletilmis && !arac)) {
    return (
      <View style={kutu()}>
        <View style={{ backgroundColor: '#E7FAF0', borderRadius: butonOran(12), padding: 12 }}>
          <T style={{ fontSize: 13.5, lineHeight: 20 }}>
            <T style={{ fontSize: 13.5, fontWeight: '800' }}>Aracını ilettin.</T> Yanıt gelince Mesajlar'da
            görürsün.
          </T>
          {gitti ? (
            <T
              accessibilityRole="link"
              onPress={() => router.push(`/sohbet/${gitti}`)}
              style={{ marginTop: 6, fontSize: 13.5, fontWeight: '700', color: colors.link }}
            >
              Sohbete git
            </T>
          ) : null}
        </View>
      </View>
    );
  }

  if (arac) {
    return (
      <View style={kutu()}>
        <Etiket bg="#E7FAF0" renk="#11683F" yazi="Garajındaki aracın bu talebe uyuyor" />
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 12, alignItems: 'center' }}>
          <View
            style={{
              width: 84,
              height: 62,
              borderRadius: butonOran(12),
              backgroundColor: '#EEF3FF',
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {arac.foto ? (
              <Image source={{ uri: `${API}${arac.foto}` }} style={{ width: '100%', height: '100%' }} />
            ) : (
              <AracCizim />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 15, fontWeight: '800' }}>{arac.ad}</T>
            <T style={{ fontSize: 12.5, color: colors.muted }}>
              {arac.ozet} · %{arac.skor} uyum
            </T>
          </View>
        </View>
        <T style={{ fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 6 }}>İlk mesajın</T>
        <TextInput
          value={metin}
          onChangeText={setMetin}
          multiline
          maxLength={1000}
          placeholder="Merhaba, aradığınız araca uygun bir aracım var. Fotoğraflar ve ekspertiz kartta."
          placeholderTextColor="#8A90A0"
          style={{
            minHeight: 80,
            borderWidth: 1,
            borderColor: '#D5DAE5',
            borderRadius: butonOran(12),
            padding: 10,
            fontSize: 14,
            color: colors.ink,
            textAlignVertical: 'top',
          }}
        />
        {arac.beklenenFiyat !== null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <Switch value={fiyat} onValueChange={setFiyat} />
            <T style={{ flex: 1, fontSize: 13.5, fontWeight: '600' }}>
              Beklediğim fiyatı kartta göster ({binlik(arac.beklenenFiyat)} TL)
            </T>
          </View>
        ) : null}
        {hata ? <T style={{ marginTop: 8, fontSize: 13, color: '#A3271F' }}>{hata}</T> : null}
        <Pressable
          accessibilityRole="button"
          disabled={mesgul || metin.trim().length < 2}
          onPress={ilet}
          style={{
            marginTop: 14,
            backgroundColor: colors.blue,
            borderRadius: radii.buton,
            paddingVertical: 13,
            alignItems: 'center',
            opacity: mesgul || metin.trim().length < 2 ? 0.55 : 1,
          }}
        >
          <T style={{ fontSize: 15, fontWeight: '800', color: colors.onBlue }}>Garajımdan ilet</T>
        </Pressable>
        <T style={{ marginTop: 8, fontSize: 12, color: colors.muted, textAlign: 'center' }}>
          İlk mesaj hakkından 1 düşer
        </T>
        <T
          accessibilityRole="link"
          onPress={() => router.push('/garaj')}
          style={{ marginTop: 10, fontSize: 13, fontWeight: '700', color: colors.link, textAlign: 'center' }}
        >
          Garajıma git
        </T>
      </View>
    );
  }

  if (dogrulanmamis) {
    return (
      <View style={kutu()}>
        <Etiket bg="#FFF6DF" renk="#7A5300" yazi="Garajındaki aracın doğrulanmamış" />
        <T style={{ marginTop: 10, fontSize: 13.5, color: '#3A4052', lineHeight: 20 }}>
          <T style={{ fontSize: 13.5, fontWeight: '800' }}>{dogrulanmamis.ad}</T> bu talebe uyuyor. İletmek
          için önce e-Devlet ile doğrula.
        </T>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: '/garaj/ekle', params: { id: dogrulanmamis.id, adim: '5' } })
          }
          style={{
            marginTop: 12,
            borderWidth: 1,
            borderColor: '#D5DAE5',
            borderRadius: radii.buton,
            paddingVertical: 11,
            alignItems: 'center',
          }}
        >
          <T style={{ fontSize: 14, fontWeight: '800' }}>e-Devlet ile doğrula</T>
        </Pressable>
      </View>
    );
  }

  if (v.garajVar) return null;
  return (
    <View style={{ ...kutu(), borderStyle: 'dashed', borderColor: '#C9CFDB' }}>
      <T style={{ fontSize: 14.5, fontWeight: '800' }}>Aracın bu talebe uyuyor mu?</T>
      <T style={{ marginTop: 6, fontSize: 13.5, color: colors.muted, lineHeight: 20 }}>
        Aracını garajına ekle; uyan taleplere tek dokunuşla iletebilirsin. Garaj yalnızca sana görünür.
      </T>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/garaj/ekle')}
        style={{
          marginTop: 12,
          backgroundColor: colors.green,
          borderRadius: radii.buton,
          paddingVertical: 11,
          alignItems: 'center',
        }}
      >
        <T style={{ fontSize: 14, fontWeight: '800', color: colors.onGreen }}>Garajıma araç ekle</T>
      </Pressable>
    </View>
  );
}

function Etiket({ bg, renk, yazi }: { bg: string; renk: string; yazi: string }) {
  return (
    <T
      style={{
        alignSelf: 'flex-start',
        fontSize: 12,
        fontWeight: '800',
        paddingVertical: 3,
        paddingHorizontal: 9,
        borderRadius: radii.etiket,
        overflow: 'hidden',
        backgroundColor: bg,
        color: renk,
      }}
    >
      {yazi}
    </T>
  );
}

export interface TakasKartVeri {
  aracId: string;
  ad: string;
  kisaAd: string;
  ozet: string;
  boya?: string[];
  nakit: number | null;
  fotolar: string[];
  ekspertiz: string | null;
  beklenenFiyat: number | null;
}

/** Talep sayfasındaki takas kartı (Takas.dc.html; Karar 62): plaka yok, fotoğraf ve ekspertiz imzalı bağlantıyla */
export function TakasKarti({ k }: { k: TakasKartVeri }) {
  const [sira, setSira] = useState(0);
  const foto = k.fotolar[sira];
  return (
    <View style={kutu()}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T style={{ fontSize: 13, color: colors.muted }}>Bütçe</T>
        <Etiket bg="#FFEEF6" renk="#A3236A" yazi="Takaslı" />
      </View>
      <T style={{ fontSize: 20, fontWeight: '800', marginTop: 2 }}>
        {k.nakit ? `Takas aracı + ${binlik(k.nakit)} TL` : 'Takas aracı'}
      </T>
      <View
        style={{
          marginTop: 12,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: kartOran(14),
          overflow: 'hidden',
        }}
      >
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel="Sonraki fotoğraf"
          disabled={k.fotolar.length < 2}
          onPress={() => setSira((i) => (i + 1) % k.fotolar.length)}
          style={{ height: 150, backgroundColor: '#EEF3FF', alignItems: 'center', justifyContent: 'center' }}
        >
          {foto ? (
            <Image source={{ uri: `${API}${foto}` }} style={{ width: '100%', height: '100%' }} />
          ) : (
            <AracCizim g={100} />
          )}
          <T
            style={{
              position: 'absolute',
              left: 10,
              top: 10,
              fontSize: 11.5,
              fontWeight: '800',
              paddingVertical: 3,
              paddingHorizontal: 9,
              borderRadius: radii.etiket,
              overflow: 'hidden',
              backgroundColor: '#E7FAF0',
              color: '#11683F',
            }}
          >
            ✓ e-Devlet ile doğrulandı
          </T>
          {k.fotolar.length > 1 ? (
            <T
              style={{
                position: 'absolute',
                right: 8,
                bottom: 8,
                fontSize: 11,
                fontWeight: '700',
                color: '#FFFFFF',
                backgroundColor: 'rgba(30,35,51,0.7)',
                borderRadius: radii.etiket,
                overflow: 'hidden',
                paddingVertical: 2,
                paddingHorizontal: 7,
              }}
            >
              {sira + 1} / {k.fotolar.length}
            </T>
          ) : null}
        </Pressable>
        <View style={{ padding: 12 }}>
          <T style={{ fontSize: 11.5, fontWeight: '800', color: '#A3236A' }}>Takasa verilecek araç</T>
          <T style={{ fontSize: 15, fontWeight: '800' }}>{k.ad}</T>
          <T style={{ fontSize: 13, color: colors.muted }}>
            {[k.ozet, ...(k.boya ?? []), k.ekspertiz ? 'Ekspertizli' : null].filter(Boolean).join(' · ')}
          </T>
          {k.beklenenFiyat ? (
            <T style={{ fontSize: 12.5, color: colors.muted, marginTop: 4 }}>
              Beklediğin (yalnızca sen görürsün): {binlik(k.beklenenFiyat)} TL
            </T>
          ) : null}
          {k.ekspertiz ? (
            <T
              accessibilityRole="link"
              onPress={() => Linking.openURL(`${API}${k.ekspertiz}`)}
              style={{ marginTop: 10, fontSize: 13.5, fontWeight: '700', color: colors.link }}
            >
              {k.fotolar.length} fotoğraf ve ekspertiz raporu
            </T>
          ) : null}
        </View>
      </View>
    </View>
  );
}

interface TakasAday {
  id: string;
  ad: string;
  kisaAd: string;
  ozet: string;
  dogrulandi: boolean;
  beklenenFiyat: number | null;
  foto: string | null;
}
export type TakasSecim = { aracId: string; nakit: number | null } | null;

/**
 * Talep sihirbazında takas (Takas.dc.html; Karar 62): Takas yok / Garajımdan araç vereceğim / Takas olabilir. Yalnızca
 * e-Devlet ile doğrulanmış garaj aracı seçilir; üstüne nakit. Seçilen araç yayından önce `PUT /garaj/takas/:talepId`
 * ile talebe konur (sihirbaz kaydeder).
 */
export function TakasSecimi({
  deger,
  arac,
  onDeger,
  onArac,
}: {
  deger: boolean | undefined;
  arac: TakasSecim;
  onDeger: (v: boolean) => void;
  onArac: (v: TakasSecim) => void;
}) {
  const { istek } = useOturum();
  const [adaylar, setAdaylar] = useState<TakasAday[] | null>(null);
  useEffect(() => {
    istek<TakasAday[]>('/garaj/takas-adaylari')
      .then(setAdaylar)
      .catch(() => setAdaylar([]));
  }, [istek]);
  const secim = arac ? 'garaj' : deger ? 'evet' : 'hayir';
  const secenekler = [
    ['hayir', 'Takas yok', 'Yalnızca nakit'],
    ['garaj', 'Garajımdan araç vereceğim', 'Doğrulanmış aracın ve üstüne nakit'],
    ['evet', 'Takas olabilir', 'Aracım garajımda değil; satıcıyla konuşurum'],
  ] as const;
  const [garajAcik, setGarajAcik] = useState(secim === 'garaj');
  const secilen = adaylar?.find((a) => a.id === arac?.aracId);

  return (
    <View>
      <T style={{ fontSize: 15, fontWeight: '800', marginBottom: 8 }}>Takas</T>
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        {secenekler.map(([k, ad, alt]) => {
          const s = k === 'garaj' ? garajAcik || secim === 'garaj' : !garajAcik && secim === k;
          return (
            <Pressable
              key={k}
              accessibilityRole="radio"
              accessibilityState={{ checked: s }}
              onPress={() => {
                setGarajAcik(k === 'garaj');
                if (k === 'hayir') {
                  onArac(null);
                  onDeger(false);
                } else if (k === 'evet') {
                  onArac(null);
                  onDeger(true);
                } else {
                  onDeger(true);
                }
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                borderWidth: s ? 2 : 1,
                borderColor: s ? colors.blue : '#D5DAE5',
                backgroundColor: s ? '#EEF3FF' : colors.surface,
                borderRadius: butonOran(12),
                padding: 12,
              }}
            >
              <View
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  borderWidth: 2,
                  borderColor: s ? colors.blue : '#AEB5C4',
                  backgroundColor: s ? colors.blue : colors.surface,
                }}
              />
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 14.5, fontWeight: '700' }}>{ad}</T>
                <T style={{ fontSize: 12.5, color: colors.muted }}>{alt}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
      {garajAcik || secim === 'garaj' ? (
        <View style={{ marginTop: 14 }}>
          <T style={{ fontSize: 13.5, fontWeight: '700', marginBottom: 8 }}>Garajından takas aracı</T>
          {adaylar === null ? null : adaylar.length === 0 ? (
            <View style={{ gap: 8 }}>
              <T style={{ fontSize: 13, color: colors.muted }}>Garajında etkin araç yok.</T>
              <T
                accessibilityRole="link"
                onPress={() => router.push('/garaj/ekle')}
                style={{ fontSize: 13.5, fontWeight: '700', color: colors.link }}
              >
                Garajıma araç ekle
              </T>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {adaylar.map((a) => {
                const s = arac?.aracId === a.id;
                return (
                  <Pressable
                    key={a.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: s, disabled: !a.dogrulandi }}
                    disabled={!a.dogrulandi}
                    onPress={() => onArac({ aracId: a.id, nakit: arac?.nakit ?? null })}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      borderWidth: s ? 2 : 1,
                      borderColor: s ? colors.blue : '#D5DAE5',
                      backgroundColor: s ? '#EEF3FF' : colors.surface,
                      borderRadius: kartOran(14),
                      padding: 10,
                      opacity: a.dogrulandi ? 1 : 0.55,
                    }}
                  >
                    <View
                      style={{
                        width: 64,
                        height: 46,
                        borderRadius: butonOran(10),
                        backgroundColor: '#EEF3FF',
                        overflow: 'hidden',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {a.foto ? (
                        <Image
                          source={{ uri: `${API}${a.foto}` }}
                          style={{ width: '100%', height: '100%' }}
                        />
                      ) : (
                        <AracCizim />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <T style={{ fontSize: 14.5, fontWeight: '800' }}>{a.ad}</T>
                      <T style={{ fontSize: 12.5, color: a.dogrulandi ? colors.muted : '#A3271F' }}>
                        {a.dogrulandi ? a.ozet : 'Önce e-Devlet ile doğrula'}
                      </T>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
          <T style={{ fontSize: 13.5, fontWeight: '700', marginTop: 14, marginBottom: 6 }}>Üstüne nakit</T>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              borderWidth: 1,
              borderColor: '#D5DAE5',
              borderRadius: butonOran(12),
              paddingHorizontal: 12,
            }}
          >
            <TextInput
              keyboardType="number-pad"
              editable={Boolean(arac)}
              value={arac?.nakit ? binlik(arac.nakit) : ''}
              onChangeText={(x) => arac && onArac({ ...arac, nakit: Number(x.replace(/\D/g, '')) || null })}
              placeholder="0"
              placeholderTextColor="#8A90A0"
              style={{ flex: 1, paddingVertical: 12, fontSize: 16, fontWeight: '800', color: colors.ink }}
            />
            <T style={{ fontWeight: '700', color: colors.muted }}>TL</T>
          </View>
          {secilen ? (
            <View
              style={{ marginTop: 10, backgroundColor: '#F6F8FD', borderRadius: butonOran(12), padding: 12 }}
            >
              <T style={{ fontSize: 12, color: colors.muted }}>Toplam bütçe</T>
              <T style={{ fontSize: 16, fontWeight: '800' }}>
                {secilen.kisaAd}
                {arac?.nakit ? ` + ${binlik(arac.nakit)} TL` : ''}
              </T>
              {secilen.beklenenFiyat ? (
                <T style={{ fontSize: 11.5, color: colors.muted }}>
                  {secilen.kisaAd} için beklediğin: {binlik(secilen.beklenenFiyat)} TL
                </T>
              ) : null}
            </View>
          ) : null}
          <T style={{ marginTop: 10, fontSize: 12.5, color: colors.muted, lineHeight: 18 }}>
            Takas aracının fotoğrafları ve ekspertizi talep sayfasında görünür; plakan görünmez. Pazarlık ve
            anlaşma senin ile satıcı arasındadır.
          </T>
        </View>
      ) : null}
    </View>
  );
}
