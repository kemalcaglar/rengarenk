import { colors, radii } from '@rengarenk/shared';
import * as WebBrowser from 'expo-web-browser';
import { type ReactNode, useCallback, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  type LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native';
import { API } from '../lib/api';
import { T } from './t';

/** API'nin göreli yolu (`/garaj/fotolar/...`) ya da tam adres */
export const tamAdres = (u: string) => (/^https?:/.test(u) ? u : `${API}${u}`);

const DOLU = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

/**
 * Büyük çerçevede fotoğraf (talep sayfasındaki yöntem, sahip isteği 7 Aralık 2026): çerçeve sabit oranlıdır, fotoğraf
 * kırpılmadan ve bozulmadan sığar; boş kalan kenarları aynı fotoğrafın bulanık kopyası doldurur.
 */
export function CerceveFoto({
  uri,
  oran = 4 / 3,
  onPress,
  etiket,
  style,
  children,
}: {
  uri: string;
  oran?: number;
  onPress?: () => void;
  etiket?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const adres = tamAdres(uri);
  const ic = (
    <>
      <Image source={{ uri: adres }} style={{ ...DOLU, opacity: 0.6 }} resizeMode="cover" blurRadius={18} />
      <Image source={{ uri: adres }} style={DOLU} resizeMode="contain" accessibilityLabel={etiket} />
    </>
  );
  return (
    <View style={[{ aspectRatio: oran, overflow: 'hidden', backgroundColor: '#DCE3F0' }, style]}>
      {onPress ? (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={`${etiket ?? 'Fotoğraf'}, büyütmek için dokunun`}
          onPress={onPress}
          style={DOLU}
        >
          {ic}
        </Pressable>
      ) : (
        ic
      )}
      {children}
    </View>
  );
}

/** Küçük resim: sabit oranlı çerçeveyi bozulmadan doldurur (taşan kısım kırpılır) */
export function KucukFoto({
  uri,
  oran = 4 / 3,
  onPress,
  etiket,
  style,
  children,
}: {
  uri: string;
  oran?: number;
  onPress?: () => void;
  etiket?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const resim = (
    <Image
      source={{ uri: tamAdres(uri) }}
      style={{ width: '100%', height: '100%' }}
      resizeMode="cover"
      accessibilityLabel={etiket}
    />
  );
  return (
    <View style={[{ aspectRatio: oran, overflow: 'hidden', backgroundColor: '#DCE3F0' }, style]}>
      {onPress ? (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={`${etiket ?? 'Fotoğraf'}, büyütmek için dokunun`}
          onPress={onPress}
          style={{ flex: 1 }}
        >
          {resim}
        </Pressable>
      ) : (
        resim
      )}
      {children}
    </View>
  );
}

/**
 * Uygulama içi tam ekran fotoğraf görüntüleyici: tarayıcıya ya da başka uygulamaya gitmez. Yana kaydırarak önceki ve
 * sonraki, üstte sayı; iOS'ta iki parmakla yakınlaştırılır.
 */
export function FotoGoruntuleyici({
  fotolar,
  sira,
  kapat,
  altyazi,
}: {
  fotolar: string[];
  /** Açılacak fotoğrafın sırası; null ise kapalı */
  sira: number | null;
  kapat: () => void;
  altyazi?: string | null;
}) {
  const { width, height } = Dimensions.get('window');
  const [simdi, setSimdi] = useState(0);
  const acik = sira !== null && fotolar.length > 0;
  return (
    <Modal
      visible={acik}
      animationType="fade"
      transparent
      onRequestClose={kapat}
      onShow={() => setSimdi(sira ?? 0)}
    >
      <View style={{ flex: 1, backgroundColor: 'rgba(14,17,26,0.96)' }}>
        {acik ? (
          <FlatList
            data={fotolar}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={Math.min(sira ?? 0, fotolar.length - 1)}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            keyExtractor={(f, i) => `${i}-${f}`}
            onMomentumScrollEnd={(e) => setSimdi(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item, index }) => (
              <ScrollView
                style={{ width, height }}
                maximumZoomScale={4}
                minimumZoomScale={1}
                centerContent
                contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
              >
                <Image
                  source={{ uri: tamAdres(item) }}
                  style={{ width, height: height * 0.8 }}
                  resizeMode="contain"
                  accessibilityLabel={`Fotoğraf ${index + 1} / ${fotolar.length}`}
                />
              </ScrollView>
            )}
          />
        ) : null}
        {fotolar.length > 1 ? (
          <T
            style={{
              position: 'absolute',
              top: 56,
              left: 16,
              color: '#FFFFFF',
              fontSize: 12.5,
              fontWeight: '500',
              backgroundColor: 'rgba(255,255,255,0.16)',
              paddingVertical: 4,
              paddingHorizontal: 10,
              borderRadius: radii.etiket,
              overflow: 'hidden',
            }}
          >
            {simdi + 1} / {fotolar.length}
          </T>
        ) : null}
        {altyazi ? (
          <T
            style={{
              position: 'absolute',
              bottom: 32,
              left: 16,
              right: 16,
              color: 'rgba(255,255,255,0.8)',
              fontSize: 12,
              textAlign: 'center',
            }}
          >
            {altyazi}
          </T>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kapat"
          onPress={kapat}
          hitSlop={10}
          style={{
            position: 'absolute',
            top: 48,
            right: 16,
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: 'rgba(255,255,255,0.16)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <T style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 19.5 }}>×</T>
        </Pressable>
      </View>
    </Modal>
  );
}

/**
 * Kaydırmalı fotoğraf galerisi: her fotoğraf sabit oranlı çerçeveye kırpılmadan oturur (`CerceveFoto`), altta sayfa
 * noktaları ve sayı; dokununca uygulama içi tam ekran görüntüleyici açılır.
 */
export function FotoGalerisi({
  fotolar,
  oran = 4 / 3,
  etiket,
  kose = 0,
  ust,
}: {
  fotolar: string[];
  oran?: number;
  etiket?: string;
  /** Çerçevenin köşesi (kartın içinde `kartOran(16)`) */
  kose?: number;
  /** Fotoğrafın üstünde (sol üst) gösterilecek etiket */
  ust?: ReactNode;
}) {
  const [genislik, setGenislik] = useState(0);
  const [simdi, setSimdi] = useState(0);
  const [buyuk, setBuyuk] = useState<number | null>(null);
  const olc = useCallback((e: LayoutChangeEvent) => setGenislik(e.nativeEvent.layout.width), []);
  if (!fotolar.length) return null;
  return (
    <View onLayout={olc} style={{ borderRadius: kose, overflow: 'hidden' }}>
      {genislik > 0 ? (
        <FlatList
          data={fotolar}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(f, i) => `${i}-${f}`}
          onMomentumScrollEnd={(e) => setSimdi(Math.round(e.nativeEvent.contentOffset.x / genislik))}
          renderItem={({ item, index }) => (
            <CerceveFoto
              uri={item}
              oran={oran}
              style={{ width: genislik }}
              etiket={`${etiket ?? 'Araç'}, fotoğraf ${index + 1}`}
              onPress={() => setBuyuk(index)}
            />
          )}
        />
      ) : (
        <View style={{ aspectRatio: oran, backgroundColor: '#DCE3F0' }} />
      )}
      {ust ? <View style={{ position: 'absolute', top: 10, left: 10 }}>{ust}</View> : null}
      {fotolar.length > 1 ? (
        <>
          <T
            style={{
              position: 'absolute',
              right: 10,
              top: 10,
              fontSize: 12,
              fontWeight: '500',
              paddingVertical: 4,
              paddingHorizontal: 10,
              borderRadius: radii.etiket,
              overflow: 'hidden',
              backgroundColor: 'rgba(30,35,51,0.72)',
              color: '#FFFFFF',
            }}
          >
            {simdi + 1} / {fotolar.length}
          </T>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: 8,
              left: 0,
              right: 0,
              flexDirection: 'row',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            {fotolar.slice(0, 12).map((f, i) => (
              <View
                key={f}
                style={{
                  width: i === simdi ? 14 : 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: i === simdi ? '#FFFFFF' : 'rgba(255,255,255,0.55)',
                }}
              />
            ))}
          </View>
        </>
      ) : null}
      <FotoGoruntuleyici fotolar={fotolar} sira={buyuk} kapat={() => setBuyuk(null)} />
    </View>
  );
}

/**
 * Ekspertiz raporu: fotoğrafsa uygulama içi görüntüleyicide, PDF ise uygulamanın içindeki tarayıcı penceresinde açılır
 * (cihazın tarayıcısına geçmez). Türü sunucunun bildirdiği dosya türünden okunur.
 */
export function useEkspertiz() {
  const [gorsel, setGorsel] = useState<string | null>(null);
  const ac = useCallback(async (url: string) => {
    const adres = tamAdres(url);
    let tur = '';
    try {
      const r = await fetch(adres, { method: 'HEAD' });
      tur = r.headers.get('content-type') ?? '';
    } catch {
      // okunamazsa PDF sayılır
    }
    if (tur.startsWith('image/')) setGorsel(url);
    else
      await WebBrowser.openBrowserAsync(adres, {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
        toolbarColor: colors.surface,
      });
  }, []);
  const goruntuleyici = (
    <FotoGoruntuleyici
      fotolar={gorsel ? [gorsel] : []}
      sira={gorsel ? 0 : null}
      kapat={() => setGorsel(null)}
      altyazi="Ekspertiz raporu"
    />
  );
  return { ac, goruntuleyici };
}
