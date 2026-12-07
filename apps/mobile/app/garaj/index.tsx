import { butonOran, colors, fiyatYaz, GARAGE_REMOVE_REASONS, kartOran, radii } from '@rengarenk/shared';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CerceveFoto } from '../../components/foto';
import { type GarajUyum, UyumEtiketi } from '../../components/garaj';
import { Ikon } from '../../components/ikon';
import { T } from '../../components/t';
import { type Niyet, satinAl } from '../../lib/magaza';
import { useOturum } from '../../lib/oturum';

interface Hatirlatma {
  tur: 'muayene' | 'trafik' | 'kasko';
  ad: string;
  tarih: string | null;
  yazi: string | null;
  kalan: number | null;
}
interface Arac {
  id: string;
  ad: string;
  kisaAd: string;
  durum: 'AKTIF' | 'BEKLEMEDE' | 'CIKARILDI';
  dogrulama: 'TASLAK' | 'BEKLIYOR' | 'DOGRULANDI' | 'REDDEDILDI';
  dogrulamaAd: string;
  eidsNot: string | null;
  /** Rengarenksite ekibi beklemeye aldıysa gerekçe: sahibi etkin yapamaz */
  yonetimNotu?: string | null;
  ozet: string;
  veri: { beklenenFiyat: number | null; haberVer: boolean };
  fotolar: { id: string; url: string }[];
  ekspertiz: { ad: string } | null;
  hatirlatmalar: Hatirlatma[];
  talip: { sayi: number; butceMin: number | null; butceMax: number | null };
}
interface Ozet {
  kapasite: { toplam: number; etkin: number; ucretsiz: number; ekler: { bitis: string }[] };
  urun: { key: string; tl: number; mobil: number };
  araclar: Arac[];
}
interface Talip {
  no: number;
  baslik: string;
  il: string | null;
  ilce: string | null;
  yayin: string | null;
  butce: string;
  takas: boolean;
  skor: number;
  iletildi: boolean;
  uyum: GarajUyum;
  /** TL; artı: beklenen fiyat bütçenin üstünde, eksi: altında */
  fark: number;
}

const binlik = (n: number) => new Intl.NumberFormat('tr-TR').format(n);
const kisaTutar = (n: number) =>
  n >= 1_000_000
    ? `${fiyatYaz(Math.round(n / 10_000) / 100)} milyon`
    : n >= 1000
      ? `${binlik(Math.round(n / 1000))} bin`
      : binlik(n);
const butceYaz = (min: number | null, max: number | null) =>
  min && max && min !== max
    ? `${kisaTutar(min)} – ${kisaTutar(max)} TL`
    : max || min
      ? `${kisaTutar((max ?? min) as number)} TL`
      : '';
const once = (iso: string | null) => {
  if (!iso) return '';
  const g = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return g <= 0 ? 'bugün' : `${g} gün önce`;
};
const uzunTarih = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

const ROZET: Record<Arac['dogrulama'], [string, string]> = {
  DOGRULANDI: ['#E7FAF0', '#11683F'],
  BEKLIYOR: ['#FFF6DF', '#7A5300'],
  TASLAK: ['#F3F5FA', '#3A4052'],
  REDDEDILDI: ['#FDECEC', '#A3271F'],
};

/**
 * Garajım (GarajMobil.dc.html; Karar 60–64): garaj yeri, araç kartları (talip olanlar, alıcı çıkarsa haber ver,
 * muayene ve sigorta tarihleri), beklemedeki aracı etkin yapma, garajdan çıkarma. Garaj doluysa "Araç ekle" ek garaj
 * yeri penceresini açar (mağaza satışı, Karar 38).
 */
export default function Garajim() {
  const { durum, istek } = useOturum();
  const q = useLocalSearchParams<{ dolu?: string }>();
  const [o, setO] = useState<Ozet | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [yer, setYer] = useState(q.dolu === '1');
  const [mesgul, setMesgul] = useState(false);
  const [talipler, setTalipler] = useState<{ arac: Arac; liste: Talip[] | null } | null>(null);
  const [cikar, setCikar] = useState<Arac | null>(null);

  const yukle = useCallback(async () => {
    setO(await istek<Ozet>('/garaj'));
  }, [istek]);

  useFocusEffect(
    useCallback(() => {
      if (durum === 'misafir') router.replace('/giris');
      if (durum === 'uye') yukle().catch((e: Error) => setHata(e.message));
    }, [durum, yukle]),
  );

  const dolu = o ? o.kapasite.etkin >= o.kapasite.toplam : false;
  const ekle = () => (dolu ? setYer(true) : router.push('/garaj/ekle'));

  async function dene(fn: () => Promise<unknown>) {
    setHata(null);
    try {
      await fn();
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  async function yerAl() {
    if (!o) return;
    setMesgul(true);
    try {
      const niyet = await istek<Niyet>('/store/intents', {
        method: 'POST',
        body: { urun: o.urun.key, platform: Platform.OS === 'ios' ? 'ios' : 'android' },
      });
      const r = await satinAl(niyet, istek, `Ek garaj yeri · 12 ay · ₺${fiyatYaz(o.urun.mobil)}`);
      if (r === 'tamam') {
        setYer(false);
        await yukle();
        router.push('/garaj/ekle');
      }
    } catch (e) {
      Alert.alert('Satın alınamadı', (e as Error).message);
    } finally {
      setMesgul(false);
    }
  }

  const haberVer = (a: Arac, x: boolean) =>
    dene(async () => {
      setO((s) =>
        s
          ? {
              ...s,
              araclar: s.araclar.map((y) => (y.id === a.id ? { ...y, veri: { ...y.veri, haberVer: x } } : y)),
            }
          : s,
      );
      await istek(`/garaj/${a.id}/ayar`, { method: 'PUT', body: { haberVer: x } });
    });

  const etkinYap = (a: Arac) =>
    dene(async () => {
      try {
        setO(await istek<Ozet>(`/garaj/${a.id}/etkin`, { method: 'POST', body: {} }));
      } catch (e) {
        // Birden çok etkin araç varsa hangisinin beklemeye alınacağı sorulur
        const etkinler = (o?.araclar ?? []).filter((y) => y.durum === 'AKTIF');
        if (etkinler.length < 2) throw e;
        Alert.alert('Garaj yerin dolu', 'Hangi araç beklemeye alınsın?', [
          ...etkinler.map((y) => ({
            text: y.kisaAd,
            onPress: () =>
              dene(async () =>
                setO(await istek<Ozet>(`/garaj/${a.id}/etkin`, { method: 'POST', body: { yerine: y.id } })),
              ),
          })),
          { text: 'Vazgeç', style: 'cancel' as const },
        ]);
      }
    });

  const talipAc = (a: Arac) => {
    setTalipler({ arac: a, liste: null });
    istek<{ liste: Talip[] }>(`/garaj/${a.id}/talipler`)
      .then((r) => setTalipler({ arac: a, liste: r.liste }))
      .catch((e: Error) => {
        setTalipler(null);
        setHata(e.message);
      });
  };

  const cikarOnay = (a: Arac, neden: string) =>
    dene(async () => {
      setCikar(null);
      await istek(`/garaj/${a.id}/cikar`, { method: 'POST', body: { neden } });
      await yukle();
    });

  const kart = {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: kartOran(20),
  } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={['top', 'bottom']}>
      <View
        style={{
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          padding: 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          onPress={() => router.back()}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ikon d="geri" />
        </Pressable>
        <T accessibilityRole="header" style={{ flex: 1, fontSize: 17, fontWeight: '800' }}>
          Garajım
        </T>
        <Pressable
          accessibilityRole="button"
          onPress={ekle}
          style={{
            backgroundColor: colors.green,
            borderRadius: radii.buton,
            paddingVertical: 9,
            paddingHorizontal: 14,
            marginRight: 4,
          }}
        >
          <T style={{ fontSize: 14, fontWeight: '800', color: colors.onGreen }}>+ Araç ekle</T>
        </Pressable>
      </View>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ padding: 12, paddingBottom: 28, gap: 12 }}
      >
        {hata ? (
          <T
            style={{
              backgroundColor: '#FFF0EE',
              color: '#A3271F',
              borderRadius: butonOran(12),
              overflow: 'hidden',
              padding: 12,
            }}
          >
            {hata}
          </T>
        ) : null}
        {!o ? (
          <ActivityIndicator style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={{ ...kart, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 14.5, fontWeight: '800' }}>
                  Garaj yeri: {o.kapasite.etkin} / {o.kapasite.toplam}
                </T>
                <T style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>
                  {o.kapasite.ucretsiz} ücretsiz
                  {o.kapasite.ekler.length
                    ? ` · ${o.kapasite.ekler.length} ek yer (${o.kapasite.ekler.map((x) => uzunTarih(x.bitis)).join(', ')} bitiyor)`
                    : ''}
                  {' · '}Garaj yalnızca sana görünür
                </T>
              </View>
            </View>

            {o.araclar.length === 0 ? (
              <View style={{ ...kart, padding: 20, alignItems: 'center' }}>
                <T style={{ fontSize: 34 }}>🔑</T>
                <T style={{ fontSize: 16, fontWeight: '800', marginTop: 6 }}>Garajın boş</T>
                <T
                  style={{
                    fontSize: 13.5,
                    color: colors.muted,
                    textAlign: 'center',
                    marginTop: 4,
                    lineHeight: 20,
                  }}
                >
                  Aracını ekle; uyan bir talep açılınca haber verelim, aracını tek dokunuşla iletebil.
                </T>
                <Pressable
                  accessibilityRole="button"
                  onPress={ekle}
                  style={{
                    marginTop: 14,
                    backgroundColor: colors.green,
                    borderRadius: radii.buton,
                    paddingVertical: 12,
                    paddingHorizontal: 22,
                  }}
                >
                  <T style={{ fontSize: 15, fontWeight: '800', color: colors.onGreen }}>Garajıma araç ekle</T>
                </Pressable>
              </View>
            ) : null}

            {o.araclar.map((a) => {
              const [bg, renk] = ROZET[a.dogrulama];
              const beklemede = a.durum === 'BEKLEMEDE';
              return (
                <View key={a.id} style={{ ...kart, overflow: 'hidden', opacity: beklemede ? 0.85 : 1 }}>
                  {/* Fotoğraf kırpılmadan çerçeveye oturur; dokununca aracın sayfası (sahip isteği, 7 Aralık 2026) */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${a.ad}, aracın sayfası`}
                    onPress={() => router.push(`/garaj-araci/${a.id}`)}
                    style={{ aspectRatio: 16 / 10, backgroundColor: '#EEF3FF' }}
                  >
                    {a.fotolar[0] ? (
                      <CerceveFoto
                        uri={a.fotolar[0].url}
                        oran={16 / 10}
                        etiket={a.ad}
                        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                      />
                    ) : null}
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
                        backgroundColor: bg,
                        color: renk,
                      }}
                    >
                      {a.dogrulama === 'DOGRULANDI' ? '✓ ' : ''}
                      {a.dogrulamaAd}
                    </T>
                    {beklemede ? (
                      <T
                        style={{
                          position: 'absolute',
                          right: 10,
                          top: 10,
                          fontSize: 11.5,
                          fontWeight: '800',
                          paddingVertical: 3,
                          paddingHorizontal: 9,
                          borderRadius: radii.etiket,
                          overflow: 'hidden',
                          backgroundColor: '#1E2333',
                          color: '#FFFFFF',
                        }}
                      >
                        Beklemede
                      </T>
                    ) : null}
                  </Pressable>
                  <View style={{ padding: 14 }}>
                    <T
                      accessibilityRole="link"
                      onPress={() => router.push(`/garaj-araci/${a.id}`)}
                      style={{ fontSize: 16, fontWeight: '800' }}
                    >
                      {a.ad}
                    </T>
                    <T style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>
                      {[a.ozet, a.ekspertiz ? 'Ekspertizli' : null].filter(Boolean).join(' · ')}
                    </T>
                    <T style={{ fontSize: 13, marginTop: 6 }}>
                      Beklediğin:{' '}
                      <T style={{ fontSize: 13, fontWeight: '800' }}>
                        {a.veri.beklenenFiyat ? `${binlik(a.veri.beklenenFiyat)} TL` : 'Yazılmadı'}
                      </T>
                    </T>

                    {beklemede ? (
                      <View
                        style={{
                          marginTop: 12,
                          backgroundColor: '#FFF6DF',
                          borderRadius: butonOran(12),
                          padding: 12,
                        }}
                      >
                        <T style={{ fontSize: 13, color: '#4A3500', lineHeight: 19 }}>
                          {a.yonetimNotu != null
                            ? `Rengarenksite ekibi bu aracı beklemeye aldı${a.yonetimNotu ? `: ${a.yonetimNotu}` : ''}. Talip bildirimi gelmez, iletilemez ve takasa konamaz.`
                            : 'Ek garaj yerin bittiği için bu araç beklemede: talip bildirimi gelmez, iletilemez ve takasa konamaz.'}
                        </T>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => (a.yonetimNotu != null ? router.push('/yardim') : etkinYap(a))}
                          style={{ marginTop: 10, alignSelf: 'flex-start' }}
                        >
                          <T style={{ fontSize: 13.5, fontWeight: '800', color: colors.link }}>
                            {a.yonetimNotu != null ? 'Destek ekibine yaz' : 'Bu aracı etkin yap'}
                          </T>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => talipAc(a)}
                        style={{
                          marginTop: 12,
                          backgroundColor: '#EEF3FF',
                          borderRadius: butonOran(12),
                          padding: 12,
                          flexDirection: 'row',
                          alignItems: 'center',
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <T style={{ fontSize: 14, fontWeight: '800' }}>
                            {a.talip.sayi ? `${a.talip.sayi} kişi aracına talip` : 'Şu an uyan talep yok'}
                          </T>
                          <T style={{ fontSize: 12.5, color: colors.muted }}>
                            {a.talip.sayi
                              ? `Bütçeler ${butceYaz(a.talip.butceMin, a.talip.butceMax) || 'belirtilmemiş'}`
                              : 'Uyan talep açılınca haber veririz'}
                          </T>
                        </View>
                        {a.talip.sayi ? (
                          <T style={{ fontSize: 13.5, fontWeight: '700', color: colors.link }}>
                            Talip olanları gör ›
                          </T>
                        ) : null}
                      </Pressable>
                    )}

                    {a.dogrulama !== 'DOGRULANDI' ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          router.push({ pathname: '/garaj/ekle', params: { id: a.id, adim: '5' } })
                        }
                        style={{
                          marginTop: 10,
                          borderWidth: 1,
                          borderColor: '#D5DAE5',
                          borderRadius: radii.buton,
                          paddingVertical: 11,
                          alignItems: 'center',
                        }}
                      >
                        <T style={{ fontSize: 14, fontWeight: '800' }}>
                          {a.dogrulama === 'BEKLIYOR'
                            ? 'e-Devlet onayını kontrol et'
                            : 'e-Devlet ile doğrula'}
                        </T>
                        {a.eidsNot ? (
                          <T style={{ fontSize: 11.5, color: colors.muted, marginTop: 2 }}>{a.eidsNot}</T>
                        ) : null}
                      </Pressable>
                    ) : null}

                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        marginTop: 12,
                        paddingTop: 12,
                        borderTopWidth: 1,
                        borderTopColor: '#EEF0F5',
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <T style={{ fontSize: 13.5, fontWeight: '700' }}>Alıcı çıkarsa haber ver</T>
                        <T style={{ fontSize: 12, color: colors.muted }}>Haftada en fazla 3 bildirim</T>
                      </View>
                      <Switch
                        value={a.veri.haberVer}
                        onValueChange={(x) => haberVer(a, x)}
                        disabled={beklemede}
                      />
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {a.hatirlatmalar.map((h) => {
                        const yakin = h.kalan !== null && h.kalan <= 30;
                        return (
                          <Pressable
                            key={h.tur}
                            accessibilityRole="button"
                            onPress={() =>
                              router.push({ pathname: '/garaj/ekle', params: { id: a.id, adim: '4' } })
                            }
                            style={{
                              borderRadius: radii.etiket,
                              paddingVertical: 5,
                              paddingHorizontal: 10,
                              backgroundColor: h.tarih ? (yakin ? '#FFF6DF' : '#F3F5FA') : colors.surface,
                              borderWidth: h.tarih ? 0 : 1,
                              borderStyle: 'dashed',
                              borderColor: '#C9CFDB',
                            }}
                          >
                            <T
                              style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: h.tarih ? (yakin ? '#7A5300' : '#3A4052') : colors.muted,
                              }}
                            >
                              {h.tur === 'trafik' ? 'Trafik sig.' : h.ad} ·{' '}
                              {h.tarih ? (yakin ? `${h.kalan} gün` : uzunTarih(h.tarih)) : 'tarih ekle'}
                            </T>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.push({ pathname: '/garaj/ekle', params: { id: a.id } })}
                        style={{
                          flex: 1,
                          borderWidth: 1,
                          borderColor: '#D5DAE5',
                          borderRadius: radii.buton,
                          paddingVertical: 10,
                          alignItems: 'center',
                        }}
                      >
                        <T style={{ fontSize: 13.5, fontWeight: '700' }}>Düzenle</T>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setCikar(a)}
                        style={{
                          flex: 1,
                          borderWidth: 1,
                          borderColor: '#D5DAE5',
                          borderRadius: radii.buton,
                          paddingVertical: 10,
                          alignItems: 'center',
                        }}
                      >
                        <T style={{ fontSize: 13.5, fontWeight: '700' }}>Sattım / çıkar</T>
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>

      {/* Garajın dolu: ek garaj yeri (mağaza satışı) */}
      <Modal visible={yer} transparent animationType="slide" onRequestClose={() => setYer(false)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(30,35,51,0.45)' }}
          onPress={() => setYer(false)}
        />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: kartOran(22),
            borderTopRightRadius: kartOran(22),
            padding: 20,
            paddingBottom: 32,
          }}
        >
          <T accessibilityRole="header" style={{ fontSize: 18, fontWeight: '800' }}>
            Garajın dolu
          </T>
          <T style={{ fontSize: 14, color: '#3A4052', marginTop: 6, lineHeight: 21 }}>
            Garajında aynı anda {o?.kapasite.ucretsiz ?? 1} araç ücretsiz. Yeni bir araç eklemek için ek garaj
            yeri al ya da bir aracını garajdan çıkar.
          </T>
          <View
            style={{
              marginTop: 14,
              borderWidth: 2,
              borderColor: colors.blue,
              borderRadius: kartOran(16),
              padding: 14,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 15, fontWeight: '800' }}>Ek garaj yeri</T>
              <T style={{ fontSize: 12.5, color: colors.muted }}>
                12 ay · garajında 1 araç daha · kendiliğinden yenilenmez
              </T>
            </View>
            <T style={{ fontSize: 17, fontWeight: '800' }}>₺{fiyatYaz(o?.urun.mobil ?? 0)}</T>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={mesgul}
            onPress={yerAl}
            style={{
              marginTop: 14,
              backgroundColor: colors.blue,
              borderRadius: radii.buton,
              paddingVertical: 14,
              alignItems: 'center',
              opacity: mesgul ? 0.55 : 1,
            }}
          >
            <T style={{ fontSize: 15.5, fontWeight: '800', color: colors.onBlue }}>
              {mesgul ? 'Bekleniyor…' : 'Satın al ve aracı ekle'}
            </T>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setYer(false)}
            style={{ marginTop: 10, paddingVertical: 10, alignItems: 'center' }}
          >
            <T style={{ fontSize: 14, fontWeight: '700', color: colors.muted }}>Vazgeç</T>
          </Pressable>
          <T style={{ fontSize: 11.5, color: colors.muted, textAlign: 'center' }}>
            Süre dolunca fazla araç silinmez, beklemeye düşer.
          </T>
        </View>
      </Modal>

      {/* Talip olanlar */}
      <Modal visible={!!talipler} transparent animationType="slide" onRequestClose={() => setTalipler(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(30,35,51,0.45)' }}
          onPress={() => setTalipler(null)}
        />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: kartOran(22),
            borderTopRightRadius: kartOran(22),
            padding: 20,
            paddingBottom: 32,
            maxHeight: '75%',
          }}
        >
          <T accessibilityRole="header" style={{ fontSize: 18, fontWeight: '800' }}>
            Aracına talip olanlar
          </T>
          <T style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>{talipler?.arac.ad}</T>
          {!talipler?.liste ? (
            <ActivityIndicator style={{ marginTop: 20 }} />
          ) : talipler.liste.length === 0 ? (
            <T style={{ marginTop: 14, fontSize: 14, color: colors.muted }}>Şu an uyan talep yok.</T>
          ) : (
            <ScrollView style={{ marginTop: 12 }}>
              {talipler.liste.map((t, i) => (
                <Pressable
                  key={t.no}
                  accessibilityRole="link"
                  onPress={() => {
                    setTalipler(null);
                    router.push(`/talep/${t.no}`);
                  }}
                  style={{
                    paddingVertical: 12,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: '#EEF0F5',
                    flexDirection: 'row',
                    gap: 10,
                    alignItems: 'center',
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 14.5, fontWeight: '800' }} numberOfLines={1}>
                      {t.baslik}
                    </T>
                    <T style={{ fontSize: 12.5, color: colors.muted }}>
                      {[t.il, once(t.yayin), `%${t.skor} uyum`].filter(Boolean).join(' · ')}
                      {t.takas ? ' · Takaslı' : ''}
                    </T>
                    <UyumEtiketi uyum={t.uyum} fark={t.fark} />
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T style={{ fontSize: 13.5, fontWeight: '800' }}>{t.butce || '—'}</T>
                    <T
                      style={{ fontSize: 12, fontWeight: '700', color: t.iletildi ? '#11683F' : colors.link }}
                    >
                      {t.iletildi ? 'İletildi' : 'Gör ve ilet ›'}
                    </T>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      </Modal>

      {/* Garajdan çıkar */}
      <Modal visible={!!cikar} transparent animationType="slide" onRequestClose={() => setCikar(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(30,35,51,0.45)' }}
          onPress={() => setCikar(null)}
        />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: kartOran(22),
            borderTopRightRadius: kartOran(22),
            padding: 20,
            paddingBottom: 32,
          }}
        >
          <T accessibilityRole="header" style={{ fontSize: 18, fontWeight: '800' }}>
            Garajdan çıkar
          </T>
          <T style={{ fontSize: 13.5, color: '#3A4052', marginTop: 6, lineHeight: 20 }}>
            {cikar?.ad} garajından çıkar. İlettiğin kartlarda "Bu araç artık satışta değil" görünür; takasa
            koyduysan talebin takassız sürer.
          </T>
          {GARAGE_REMOVE_REASONS.map((r) => (
            <Pressable
              key={r.key}
              accessibilityRole="button"
              onPress={() => cikar && cikarOnay(cikar, r.key)}
              style={{
                marginTop: 10,
                borderWidth: 1,
                borderColor: '#D5DAE5',
                borderRadius: radii.buton,
                paddingVertical: 12,
                paddingHorizontal: 14,
              }}
            >
              <T style={{ fontSize: 14, fontWeight: '700' }}>{r.ad}</T>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => setCikar(null)}
            style={{ marginTop: 10, paddingVertical: 10, alignItems: 'center' }}
          >
            <T style={{ fontSize: 14, fontWeight: '700', color: colors.muted }}>Vazgeç</T>
          </Pressable>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
