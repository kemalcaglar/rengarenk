import { butonOran, colors, kartOran, radii } from '@rengarenk/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useOturum } from '../lib/oturum';
import { T, TInput } from './t';

const girdiStili = () => ({
  marginTop: 6,
  borderWidth: 1,
  borderColor: colors.line,
  borderRadius: butonOran(12),
  backgroundColor: colors.surface,
  paddingHorizontal: 12,
  paddingVertical: 10,
  fontSize: 13.5,
});

/**
 * "Aradığım araç burada yok" (sahip isteği, 15 Aralık 2026; web `EksikAracDugmesi` ile aynı): talep oluştururken
 * katalog seçicide aracını bulamayan üye marka, model, isteğe bağlı yıl ve kısa bir not yazar; bildirim konsolda
 * Katalog › Eksik araç bildirimleri kuyruğuna düşer. Alanlar o ana kadar seçilenlerle dolu açılır. Giriş yoksa giriş
 * ekranına gider.
 */
export function EksikAracDugmesi({
  kategori,
  marka,
  model,
  yil,
}: {
  kategori: string;
  marka?: string;
  model?: string;
  yil?: number;
}) {
  const { durum: oturum } = useOturum();
  const [acik, setAcik] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        disabled={oturum === 'yukleniyor'}
        onPress={() => (oturum === 'uye' ? setAcik(true) : router.push('/giris'))}
        hitSlop={8}
        style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
      >
        <T
          numberOfLines={1}
          style={{ fontSize: 12.5, fontWeight: '500', color: colors.link, textDecorationLine: 'underline' }}
        >
          Aradığım araç burada yok
        </T>
      </Pressable>
      {acik ? (
        <Pencere kategori={kategori} marka={marka} model={model} yil={yil} kapat={() => setAcik(false)} />
      ) : null}
    </>
  );
}

function Pencere({
  kategori,
  marka: m0,
  model: s0,
  yil: y0,
  kapat,
}: {
  kategori: string;
  marka?: string;
  model?: string;
  yil?: number;
  kapat: () => void;
}) {
  const { istek } = useOturum();
  const [marka, setMarka] = useState(m0 ?? '');
  const [model, setModel] = useState(s0 ?? '');
  const [yil, setYil] = useState(y0 ? String(y0) : '');
  const [not, setNot] = useState('');
  const [durum, setDurum] = useState<'bos' | 'gonderiliyor' | 'tamam'>('bos');
  const [hata, setHata] = useState<string | null>(null);
  const hazir = Boolean(marka.trim() && model.trim());

  async function gonder() {
    if (!hazir || durum === 'gonderiliyor') return;
    setHata(null);
    const y = yil.trim() ? Number(yil) : undefined;
    if (y !== undefined && (!Number.isInteger(y) || y < 1900 || y > 2100))
      return setHata('Yıl 1900 ile 2100 arasında olmalı');
    setDurum('gonderiliyor');
    try {
      await istek('/catalog/eksik-arac', {
        method: 'POST',
        body: {
          kategori,
          marka: marka.trim(),
          model: model.trim(),
          ...(y !== undefined ? { yil: y } : {}),
          ...(not.trim() ? { not: not.trim() } : {}),
        },
      });
      setDurum('tamam');
    } catch (e) {
      setHata((e as Error).message);
      setDurum('bos');
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={kapat}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          accessibilityLabel="Kapat"
          onPress={kapat}
          style={{ flex: 1, backgroundColor: 'rgba(30,35,51,0.45)' }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: kartOran(24),
            borderTopRightRadius: kartOran(24),
            paddingTop: 10,
            paddingHorizontal: 20,
            paddingBottom: 28,
            maxHeight: '90%',
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 40,
              height: 5,
              borderRadius: Math.min(radii.etiket, 3),
              backgroundColor: colors.line,
              marginBottom: 14,
            }}
          />
          {durum === 'tamam' ? (
            <View>
              <T accessibilityRole="header" style={{ fontSize: 16, fontWeight: '700' }}>
                Bildiriminiz alındı
              </T>
              <T style={{ fontSize: 13, color: colors.muted, marginTop: 8, lineHeight: 19.5 }}>
                Teşekkürler, ekibimiz aracı kataloğa eklemek için inceleyecek.
              </T>
              <Pressable
                accessibilityRole="button"
                onPress={kapat}
                style={{
                  marginTop: 16,
                  backgroundColor: colors.blue,
                  borderRadius: radii.buton,
                  paddingVertical: 15,
                  alignItems: 'center',
                }}
              >
                <T style={{ color: colors.onBlue, fontSize: 14.5, fontWeight: '600' }}>Tamam</T>
              </Pressable>
            </View>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled">
              <T accessibilityRole="header" style={{ fontSize: 16, fontWeight: '700' }}>
                Aradığınız araç katalogda yok mu?
              </T>
              <T
                style={{
                  fontSize: 12.5,
                  color: colors.muted,
                  marginTop: 4,
                  marginBottom: 6,
                  lineHeight: 17.5,
                }}
              >
                Aracın bilgilerini yazmanız yeterli; ekibimiz inceleyip kataloğa ekler.
              </T>
              <T style={{ fontSize: 12.5, fontWeight: '500', marginTop: 10 }}>Marka</T>
              <TInput
                accessibilityLabel="Marka"
                value={marka}
                onChangeText={setMarka}
                maxLength={80}
                style={girdiStili()}
              />
              <T style={{ fontSize: 12.5, fontWeight: '500', marginTop: 10 }}>Model</T>
              <TInput
                accessibilityLabel="Model"
                value={model}
                onChangeText={setModel}
                maxLength={80}
                style={girdiStili()}
              />
              <T style={{ fontSize: 12.5, fontWeight: '500', marginTop: 10 }}>Yıl (isteğe bağlı)</T>
              <TInput
                accessibilityLabel="Yıl"
                value={yil}
                onChangeText={(v) => setYil(v.replace(/\D/g, ''))}
                keyboardType="number-pad"
                maxLength={4}
                placeholder={String(new Date().getFullYear())}
                style={{ ...girdiStili(), width: 120 }}
              />
              <T style={{ fontSize: 12.5, fontWeight: '500', marginTop: 10 }}>
                Motor, paket ya da ek bilgi (isteğe bağlı)
              </T>
              <TInput
                accessibilityLabel="Motor, paket ya da ek bilgi"
                value={not}
                onChangeText={setNot}
                multiline
                maxLength={500}
                placeholder="Ör. 1.6 dizel, Comfort paketi"
                style={{ ...girdiStili(), minHeight: 72, textAlignVertical: 'top' }}
              />
              {hata ? (
                <T
                  accessibilityRole="alert"
                  style={{ marginTop: 8, fontSize: 12.5, color: '#A3271F', fontWeight: '500' }}
                >
                  {hata}
                </T>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={kapat}
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: radii.buton,
                    paddingVertical: 14,
                    alignItems: 'center',
                  }}
                >
                  <T style={{ fontSize: 14, fontWeight: '600' }}>Vazgeç</T>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !hazir || durum === 'gonderiliyor' }}
                  onPress={gonder}
                  style={{
                    flex: 1,
                    backgroundColor: colors.blue,
                    opacity: hazir ? 1 : 0.55,
                    borderRadius: radii.buton,
                    paddingVertical: 15,
                    alignItems: 'center',
                  }}
                >
                  <T style={{ fontSize: 14.5, fontWeight: '600', color: colors.onBlue }}>
                    {durum === 'gonderiliyor' ? 'Gönderiliyor…' : 'Gönder'}
                  </T>
                </Pressable>
              </View>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
