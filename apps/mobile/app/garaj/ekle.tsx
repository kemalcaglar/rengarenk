import {
  butonOran,
  COLORS,
  colors,
  type Damage,
  FUELS,
  GARAGE_CATEGORIES,
  GARAGE_PHOTO_MAX,
  GARAGE_PHOTO_MIN,
  type GarageVehicleInput,
  GEARBOXES,
  garageVehicleSchema,
  ILLER,
  ilBul,
  KATALOG_SUTUNLARI,
  type KatalogSutunu,
  radii,
} from '@rengarenk/shared';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EidsKimlikKutusu, useEidsKimlik } from '../../components/eids-kimlik';
import { adYaz, EidsPlakaSorgu, eidsTamamla, type PlakaSonucu } from '../../components/eids-plaka';
import { FotoGoruntuleyici } from '../../components/foto';
import { Ikon } from '../../components/ikon';
import { KatalogSecici } from '../../components/katalog-secici';
import { T, TInput } from '../../components/t';
import { girdiStil, kartStil, ParcaSecimi, Secici } from '../../components/talep/ortak';
import { API } from '../../lib/api';
import { useKatalogVar } from '../../lib/katalog';
import { useKategoriler } from '../../lib/kategoriler';
import { IstekHatasi, useOturum } from '../../lib/oturum';

type Veri = GarageVehicleInput & { hasar: Damage };
export interface GarajDetay {
  id: string;
  ad: string;
  durum: 'AKTIF' | 'BEKLEMEDE' | 'CIKARILDI';
  dogrulama: 'TASLAK' | 'BEKLIYOR' | 'DOGRULANDI' | 'REDDEDILDI';
  dogrulamaAd: string;
  eidsNot: string | null;
  /** EİDS'ten gelen, değiştirilemeyen bilgiler */
  eids: { marka: string | null; model: string | null; yil: string | null; bitis: string | null } | null;
  veri: Veri;
  fotolar: { id: string; url: string }[];
  ekspertiz: { ad: string; tarih: string | null; url: string } | null;
}

const ADIMLAR = [
  'Araç',
  'Durum',
  'Fotoğraf ve ekspertiz',
  'Fiyat ve bildirim',
  'e-Devlet doğrulaması',
] as const;
const ALT = [
  'Aracı katalogdan seçtiğinizde teknik bilgiler kendiliğinden gelir.',
  'Talep sahipleri iletilen kartta bunları görür.',
  'İlettiğiniz kişi aracınızı bu fotoğraflarla görür.',
  'Beklediğiniz fiyatı ve ne zaman haber vereceğimizi seçebilirsiniz.',
  'Aracın size ait olduğunu Ticaret Bakanlığı üzerinden doğrularız.',
];
const BOS_HASAR: Damage = {
  parcalar: {},
  tramer: 0,
  sasiIslem: false,
  podyeIslem: false,
  airbagAcildi: false,
  agirHasar: false,
};
const binlik = (n?: number | null) => (n ? new Intl.NumberFormat('tr-TR').format(n) : '');
const sayi = (s: string) => Number(s.replace(/\D/g, '')) || 0;
const tarihGecerli = (s?: string | null) => !s || /^\d{4}-\d{2}-\d{2}$/.test(s);

function Etiketli({ ad, children, tam }: { ad: string; children: React.ReactNode; tam?: boolean }) {
  return (
    <View style={{ width: tam ? '100%' : '48.5%' }}>
      <T style={{ fontSize: 12, fontWeight: '500', color: colors.muted, marginBottom: 4 }}>{ad}</T>
      {children}
    </View>
  );
}

function Onay({ secili, yazi, onPress }: { secili: boolean; yazi: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: secili }}
      onPress={onPress}
      style={{ flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'center' }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: butonOran(5),
          borderWidth: 2,
          borderColor: secili ? colors.blue : '#AEB5C4',
          backgroundColor: secili ? colors.blue : colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {secili ? <Ikon d="onay" size={14} width={3} color={colors.surface} /> : null}
      </View>
      <T style={{ flex: 1, fontSize: 12.5, color: '#3A4052' }}>{yazi}</T>
    </Pressable>
  );
}

/**
 * Garaja araç ekle (AracEkleMobil.dc.html; Karar 60): 1 Araç, 2 Durum, 3 Fotoğraf ve ekspertiz, 4 Fiyat ve bildirim,
 * 5 e-Devlet doğrulaması. Araç ilk adımın sonunda kaydedilir (garaj doluysa "Garajın dolu" penceresine dönülür), sonraki
 * adımlar aynı kaydı günceller. Doğrulama sonraya bırakılabilir (taslak). Bildirim kanalları Ayarlar'daki tercihlerdir.
 */
export default function GarajaEkle() {
  const p = useLocalSearchParams<{ id?: string; adim?: string }>();
  const { istek } = useOturum();
  const kategoriler = useKategoriler().filter((c) =>
    (GARAGE_CATEGORIES as readonly string[]).includes(c.slug),
  );
  const [adim, setAdim] = useState(Math.min(5, Math.max(1, Number(p.adim) || 1)));
  const [id, setId] = useState<string | undefined>(p.id);
  const [d, setD] = useState<GarajDetay | null>(null);
  const [v, setV] = useState<Veri>({
    kategori: 'otomobil',
    yil: new Date().getFullYear() - 3,
    km: 0,
    hasar: BOS_HASAR,
    il: '',
    haberVer: true,
  });
  const [plaka, setPlaka] = useState('');
  /** İlk adımdaki plaka sorgusu (e-Devlet'ten marka, ticari ad, model yılı); araç kaydedilince bu plakayla doğrulanır */
  const [onSorgu, setOnSorgu] = useState<PlakaSonucu | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [buyuk, setBuyuk] = useState<number | null>(null);

  useEffect(() => {
    if (p.id) {
      istek<GarajDetay>(`/garaj/${p.id}`)
        .then((x) => {
          setD(x);
          setV({ ...x.veri, hasar: x.veri.hasar ?? BOS_HASAR });
        })
        .catch((e: Error) => setHata(e.message));
      return;
    }
    // Aracın bulunduğu il: profildeki il
    istek<{ profil: { il: string | null; ilce: string | null } }>('/garaj')
      .then((o) => setV((x) => ({ ...x, il: x.il || o.profil.il || '', ilce: x.ilce ?? o.profil.ilce })))
      .catch(() => undefined);
  }, [p.id, istek]);

  const set = <K extends keyof Veri>(k: K, x: Veri[K]) => setV((o) => ({ ...o, [k]: x }));
  const katalogVar = useKatalogVar(v.kategori);
  // "Fark etmez" denen sütunlar ve seçilen araç (araçta saklanmaz; seçici sıradaki sütuna geçer)
  const [farketmez, setFarketmez] = useState<KatalogSutunu[]>([]);
  const [arac, setArac] = useState<string | undefined>();
  const il = ilBul(v.il);
  // Model yılı e-Devlet kaydından gelir ve değiştirilemez (yönetmelik m.21/1-a)
  const kilitYil =
    (onSorgu?.r.durum === 'yetkili' ? onSorgu.r.yil : null) ??
    (d?.eids?.yil ? Number(d.eids.yil) || null : null);

  /** Ön sorgunun sonucu forma: katalogda tek karşılığı olan sütunlar seçilir, yıl kilitlenir */
  function plakaSonucu(x: PlakaSonucu | null) {
    setOnSorgu(x);
    if (x?.r.durum !== 'yetkili') return;
    const r = x.r;
    const sc = r.secim ?? {};
    setFarketmez([]);
    setArac(undefined);
    setV((o) => ({
      ...o,
      kategori: r.kategori ?? o.kategori,
      marka: sc.marka,
      seri: sc.model,
      yakit: sc.yakit as Veri['yakit'],
      kasa: sc.kasa,
      model: sc.motor,
      paket: sc.versiyon,
      markaAd: r.elle ? adYaz(r.elle.marka) : undefined,
      modelAd: r.elle ? r.elle.model : undefined,
      yil: r.yil ?? o.yil,
    }));
  }

  async function calis(ad: string, fn: () => Promise<unknown>) {
    setBusy(ad);
    setHata(null);
    try {
      await fn();
    } catch (e) {
      if (e instanceof IstekHatasi && e.body.code === 'garaj_dolu') {
        Alert.alert('Garajınız dolu', e.message, [
          {
            text: 'Garajıma dön',
            onPress: () => router.replace({ pathname: '/garaj', params: { dolu: '1' } }),
          },
        ]);
        return;
      }
      setHata((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** Kaydeder (ilk kez POST, sonra PUT) */
  async function kaydet(): Promise<GarajDetay | null> {
    const r = garageVehicleSchema.safeParse(v);
    if (!r.success) {
      setHata(r.error.issues[0]?.message ?? 'Bilgileri kontrol edin');
      return null;
    }
    for (const t of [v.muayene, v.trafik, v.kasko])
      if (!tarihGecerli(t)) {
        setHata('Tarihleri YYYY-AA-GG biçiminde yazın (ör. 2027-03-14)');
        return null;
      }
    const x = id
      ? await istek<GarajDetay>(`/garaj/${id}`, { method: 'PUT', body: v })
      : await istek<GarajDetay>('/garaj', { method: 'POST', body: v });
    setId(x.id);
    setD(x);
    return x;
  }

  const ileri = () =>
    calis('ileri', async () => {
      if (adim === 3) {
        if ((d?.fotolar.length ?? 0) < GARAGE_PHOTO_MIN) {
          setHata(`En az ${GARAGE_PHOTO_MIN} fotoğraf eklemeniz gerekiyor`);
          return;
        }
        setAdim(4);
        return;
      }
      const yeni = !id;
      const x = await kaydet();
      if (!x) return;
      // İlk adımda plakayla getirildiyse araç yazılır yazılmaz aynı plakayla doğrulanır; olmazsa 5. adımda yeniden
      if (yeni && onSorgu?.r.durum === 'yetkili') {
        setPlaka(onSorgu.plaka);
        const dg = await istek<GarajDetay>(`/garaj/${x.id}/dogrula`, {
          method: 'POST',
          body: { plaka: onSorgu.plaka },
        }).catch(() => null);
        if (dg) setD(dg);
      }
      setAdim((a) => Math.min(5, a + 1));
    });

  const yukle = (uri: string, tip: string, yol: string, ad = 'foto.jpg') =>
    calis('foto', async () => {
      const x = id ? d : await kaydet();
      if (!x) return;
      const blob = await (await fetch(uri)).blob();
      setD(await istek<GarajDetay>(`/garaj/${x.id}/${yol}`, { dosya: { blob, tur: tip, ad } }));
    });

  function fotoEkle() {
    Alert.alert('Fotoğraf ekle', `En az ${GARAGE_PHOTO_MIN}, en fazla ${GARAGE_PHOTO_MAX} fotoğraf`, [
      {
        text: 'Kamerayla çek',
        onPress: async () => {
          const izin = await ImagePicker.requestCameraPermissionsAsync();
          if (!izin.granted) return Alert.alert('Kamera izni gerekli');
          const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
          const a = r.canceled ? null : r.assets[0];
          if (a) await yukle(a.uri, a.mimeType ?? 'image/jpeg', 'fotolar');
        },
      },
      {
        text: 'Galeriden seç',
        onPress: async () => {
          const r = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.7,
            allowsMultipleSelection: true,
            selectionLimit: 10,
          });
          for (const a of r.canceled ? [] : r.assets)
            await yukle(a.uri, a.mimeType ?? 'image/jpeg', 'fotolar');
        },
      },
      { text: 'Vazgeç', style: 'cancel' },
    ]);
  }

  async function raporEkle() {
    const r = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
    });
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    const bugun = new Date().toISOString().slice(0, 10);
    await yukle(a.uri, a.mimeType ?? 'application/pdf', `ekspertiz?tarih=${bugun}`, a.name);
  }

  // e-Devlet kimlik doğrulaması (EİDS Faz 1): bir kez, bir yıl geçerli; sonra plakayla anında sorgu
  const kimlik = useEidsKimlik(null, adim === 5);
  const dogrula = () =>
    calis('dogrula', async () => {
      if (!id) return;
      try {
        setD(await istek<GarajDetay>(`/garaj/${id}/dogrula`, { method: 'POST', body: { plaka } }));
      } catch (e) {
        if (e instanceof IstekHatasi && e.body.code === 'eids_kimlik') await kimlik.yenile();
        throw e;
      }
    });

  const ikili = { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' } as const;
  const e = d?.dogrulama;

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
          onPress={() => (adim > 1 ? setAdim(adim - 1) : router.back())}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ikon d="geri" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <T accessibilityRole="header" numberOfLines={1} style={{ fontSize: 14, fontWeight: '600' }}>
            {ADIMLAR[adim - 1]}
          </T>
          <T style={{ fontSize: 12, color: colors.muted }}>
            Adım {adim} / 5{d ? ` · ${d.ad}` : ''}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingTop: 8 }}>
        {ADIMLAR.map((a, i) => (
          <View
            key={a}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: i < adim ? colors.blue : colors.line,
            }}
          />
        ))}
      </View>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ padding: 12, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <T style={{ marginHorizontal: 4, marginBottom: 10, fontSize: 12.5, color: colors.muted }}>
          {ALT[adim - 1]}
        </T>
        {hata ? (
          <T
            style={{
              marginBottom: 10,
              backgroundColor: '#FFF0EE',
              color: '#A3271F',
              borderRadius: butonOran(12),
              padding: 12,
            }}
          >
            {hata}
          </T>
        ) : null}

        {adim === 1 ? (
          <View style={kartStil}>
            {id ? null : (
              <EidsPlakaSorgu
                yol="/garaj/eids-sorgu"
                kategori={v.kategori}
                sonuc={onSorgu}
                onSonuc={plakaSonucu}
              />
            )}
            <View style={ikili}>
              <Etiketli ad="Araç türü" tam>
                <Secici
                  etiket="Araç türü"
                  deger={v.kategori}
                  secenekler={kategoriler.map((c) => ({ key: c.slug, ad: c.name }))}
                  onSec={(x) => {
                    if (!x) return;
                    setFarketmez([]);
                    setArac(undefined);
                    setV((o) => ({
                      ...o,
                      kategori: x,
                      marka: undefined,
                      seri: undefined,
                      model: undefined,
                      kasa: undefined,
                      paket: undefined,
                    }));
                  }}
                />
              </Etiketli>
              {katalogVar === false ? (
                <>
                  <Etiketli ad="Marka">
                    <TInput
                      value={v.markaAd ?? ''}
                      onChangeText={(x) => set('markaAd', x)}
                      style={girdiStil}
                    />
                  </Etiketli>
                  <Etiketli ad="Model">
                    <TInput
                      value={v.modelAd ?? ''}
                      onChangeText={(x) => set('modelAd', x)}
                      style={girdiStil}
                    />
                  </Etiketli>
                  <Etiketli ad="Model yılı">
                    <TInput
                      keyboardType="number-pad"
                      editable={!kilitYil}
                      value={v.yil ? String(v.yil) : ''}
                      onChangeText={(x) => set('yil', sayi(x))}
                      style={girdiStil}
                    />
                  </Etiketli>
                  <Etiketli ad="Yakıt">
                    <Secici
                      etiket="Yakıt"
                      deger={v.yakit}
                      secenekler={[...FUELS]}
                      onSec={(x) => set('yakit', x as Veri['yakit'])}
                    />
                  </Etiketli>
                </>
              ) : (
                <Etiketli ad="Araç" tam>
                  {katalogVar === null ? (
                    <T style={{ fontSize: 12.5, color: colors.muted }}>Yükleniyor…</T>
                  ) : (
                    <KatalogSecici
                      kategori={v.kategori}
                      tekYil
                      // e-Devlet'ten gelen model yılı sorulmaz; seçimde durur, sonraki sütunları süzer
                      {...(kilitYil ? { sutunlar: KATALOG_SUTUNLARI.filter((k) => k !== 'yil') } : {})}
                      secim={{
                        ...(v.marka ? { marka: v.marka } : {}),
                        ...(v.seri ? { model: v.seri } : {}),
                        ...((kilitYil || (v.marka && v.seri)) && v.yil
                          ? { yil: { min: Number(v.yil), max: Number(v.yil) } }
                          : {}),
                        ...(v.yakit ? { yakit: v.yakit } : {}),
                        ...(v.kasa ? { kasa: v.kasa } : {}),
                        ...(v.model ? { motor: v.model } : {}),
                        ...(v.paket ? { versiyon: v.paket } : {}),
                        ...(arac ? { arac } : {}),
                        ...(farketmez.length ? { farketmez } : {}),
                      }}
                      onChange={(s0, ek) => {
                        const s = eidsTamamla(onSorgu, s0);
                        setFarketmez(s.farketmez ?? []);
                        setArac(s.arac);
                        setV((o) => ({
                          ...o,
                          marka: s.marka,
                          seri: s.model,
                          yil: kilitYil ?? s.yil?.min ?? 0,
                          yakit: s.yakit as Veri['yakit'],
                          kasa: s.kasa,
                          model: s.motor,
                          paket: s.versiyon,
                          ...(s.arac && ek.vites ? { vites: ek.vites as Veri['vites'] } : {}),
                        }));
                      }}
                    />
                  )}
                </Etiketli>
              )}
              <Etiketli ad="Kilometre">
                <TInput
                  keyboardType="number-pad"
                  value={binlik(Number(v.km))}
                  onChangeText={(x) => set('km', sayi(x))}
                  style={girdiStil}
                />
              </Etiketli>
              <Etiketli ad="Vites">
                <Secici
                  etiket="Vites"
                  deger={v.vites}
                  secenekler={[...GEARBOXES]}
                  onSec={(x) => set('vites', x as Veri['vites'])}
                />
              </Etiketli>
              <Etiketli ad="Renk" tam>
                <Secici
                  etiket="Renk"
                  deger={v.renk}
                  secenekler={[...COLORS]}
                  onSec={(x) => set('renk', x as Veri['renk'])}
                />
              </Etiketli>
            </View>
            <T style={{ marginTop: 8, fontSize: 11.5, color: colors.muted }}>
              Garaj yalnızca size görünür. Garaja plakalı kara taşıtları eklenir.
            </T>
          </View>
        ) : null}

        {adim === 2 ? (
          <View style={kartStil}>
            <ParcaSecimi
              beyan
              value={{ parts: v.hasar.parcalar as Record<string, string> }}
              onChange={(b) => set('hasar', { ...v.hasar, parcalar: b.parts as Damage['parcalar'] })}
            />
            <View style={{ ...ikili, marginTop: 12 }}>
              <Etiketli ad="Tramer (TL)" tam>
                <TInput
                  keyboardType="number-pad"
                  value={binlik(v.hasar.tramer)}
                  onChangeText={(x) => set('hasar', { ...v.hasar, tramer: sayi(x) })}
                  style={girdiStil}
                />
              </Etiketli>
            </View>
            <Onay
              secili={Boolean(v.hasar.agirHasar)}
              yazi="Ağır hasar kaydı var"
              onPress={() => set('hasar', { ...v.hasar, agirHasar: !v.hasar.agirHasar })}
            />
            <Onay
              secili={Boolean(v.hasar.sasiIslem)}
              yazi="Şasi işlemi var"
              onPress={() => set('hasar', { ...v.hasar, sasiIslem: !v.hasar.sasiIslem })}
            />
            <Onay
              secili={Boolean(v.hasar.airbagAcildi)}
              yazi="Hava yastığı açıldı"
              onPress={() => set('hasar', { ...v.hasar, airbagAcildi: !v.hasar.airbagAcildi })}
            />
            <T
              style={{ fontSize: 12, fontWeight: '500', color: colors.muted, marginTop: 14, marginBottom: 4 }}
            >
              Araç hakkında not
            </T>
            <TInput
              multiline
              maxLength={1000}
              value={v.aciklama ?? ''}
              onChangeText={(x) => set('aciklama', x)}
              placeholder="Bakımları yetkili serviste yapıldı, lastikler yeni…"
              style={{ ...girdiStil, minHeight: 90, textAlignVertical: 'top' }}
            />
          </View>
        ) : null}

        {adim === 3 ? (
          <View style={kartStil}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(d?.fotolar ?? []).map((f, i) => (
                <Pressable
                  key={f.id}
                  accessibilityLabel={`Fotoğraf ${i + 1}, büyütmek için dokunun, seçenekler için basılı tutun`}
                  onPress={() => setBuyuk(i)}
                  onLongPress={() =>
                    Alert.alert('Fotoğraf', undefined, [
                      { text: 'Vazgeç', style: 'cancel' },
                      {
                        text: 'Kapak yap',
                        onPress: () =>
                          calis('kapak', async () =>
                            setD(
                              await istek<GarajDetay>(`/garaj/${d?.id}/fotolar/${f.id}/kapak`, {
                                method: 'POST',
                              }),
                            ),
                          ),
                      },
                      {
                        text: 'Sil',
                        style: 'destructive',
                        onPress: () =>
                          calis('sil', async () =>
                            setD(
                              await istek<GarajDetay>(`/garaj/${d?.id}/fotolar/${f.id}`, {
                                method: 'DELETE',
                              }),
                            ),
                          ),
                      },
                    ])
                  }
                  style={{
                    width: '31.8%',
                    aspectRatio: 4 / 3,
                    borderRadius: butonOran(10),
                    overflow: 'hidden',
                    borderWidth: i === 0 ? 2 : 1,
                    borderColor: i === 0 ? colors.blue : colors.line,
                  }}
                >
                  <Image
                    source={{ uri: `${API}${f.url}` }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="cover"
                  />
                  {i === 0 ? (
                    <T
                      style={{
                        position: 'absolute',
                        left: 4,
                        bottom: 4,
                        fontSize: 10,
                        fontWeight: '500',
                        color: colors.onBlue,
                        backgroundColor: colors.blue,
                        borderRadius: radii.etiket,
                        overflow: 'hidden',
                        paddingHorizontal: 6,
                        paddingVertical: 1,
                      }}
                    >
                      Kapak
                    </T>
                  ) : null}
                </Pressable>
              ))}
              {(d?.fotolar.length ?? 0) < GARAGE_PHOTO_MAX ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={fotoEkle}
                  disabled={busy === 'foto'}
                  style={{
                    width: '31.8%',
                    aspectRatio: 4 / 3,
                    borderRadius: butonOran(10),
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: '#C9CFDB',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <T style={{ fontSize: 11, fontWeight: '500', color: colors.link, textAlign: 'center' }}>
                    {busy === 'foto' ? 'Yükleniyor…' : '+ Fotoğraf'}
                  </T>
                </Pressable>
              ) : null}
            </View>
            <FotoGoruntuleyici
              fotolar={(d?.fotolar ?? []).map((f) => f.url)}
              sira={buyuk}
              kapat={() => setBuyuk(null)}
            />
            <T style={{ marginTop: 6, fontSize: 11.5, color: colors.muted }}>
              {d?.fotolar.length ?? 0} / en az {GARAGE_PHOTO_MIN} · ilk fotoğraf kapak olur · dokununca büyür,
              basılı tutunca kapak yapma ve silme seçenekleri açılır
            </T>
            <T
              style={{
                marginTop: 10,
                fontSize: 12,
                color: '#7A5300',
                backgroundColor: '#FFF6DF',
                borderRadius: butonOran(10),
                overflow: 'hidden',
                padding: 10,
              }}
            >
              Fotoğraflarda plakanızın görünmemesine dikkat edin.
            </T>
            <Pressable
              accessibilityRole="button"
              onPress={raporEkle}
              style={{
                marginTop: 10,
                borderWidth: 1,
                borderColor: '#D5DAE5',
                borderRadius: butonOran(12),
                padding: 12,
                alignItems: 'center',
              }}
            >
              <T style={{ fontSize: 13, fontWeight: '500' }}>
                {d?.ekspertiz ? `Ekspertiz: ${d.ekspertiz.ad}` : 'Ekspertiz raporu ekle (PDF ya da fotoğraf)'}
              </T>
            </Pressable>
            <T style={{ marginTop: 6, fontSize: 11.5, color: colors.muted }}>
              Ekspertiz isteğe bağlı; varsa iletilen kartta alıcı açabilir.
            </T>
          </View>
        ) : null}

        {adim === 4 ? (
          <View style={kartStil}>
            <View style={ikili}>
              <Etiketli ad="Beklediğiniz fiyat (TL)" tam>
                <TInput
                  keyboardType="number-pad"
                  placeholder="İsteğe bağlı"
                  value={binlik(Number(v.beklenenFiyat) || null)}
                  onChangeText={(x) => set('beklenenFiyat', sayi(x) || null)}
                  style={girdiStil}
                />
              </Etiketli>
              <Etiketli ad="Aracın bulunduğu il">
                <Secici
                  etiket="İl"
                  deger={v.il || undefined}
                  secenekler={ILLER.map((x) => ({ key: x.ad, ad: x.ad }))}
                  onSec={(x) => setV((o) => ({ ...o, il: x ?? '', ilce: null }))}
                />
              </Etiketli>
              <Etiketli ad="İlçe">
                <Secici
                  etiket="İlçe"
                  deger={v.ilce ?? undefined}
                  disabled={!il}
                  secenekler={(il?.ilceler ?? []).map((x) => ({ key: x, ad: x }))}
                  onSec={(x) => set('ilce', x ?? null)}
                />
              </Etiketli>
            </View>
            <T style={{ marginTop: 6, fontSize: 11.5, color: colors.muted }}>
              Fiyat yalnızca size görünür; iletirken kartta gösterilip gösterilmeyeceğini siz seçersiniz.
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 13, fontWeight: '500' }}>Alıcı çıkarsa haber ver</T>
                <T style={{ fontSize: 12, color: colors.muted }}>
                  Uyan yeni talep açılınca; haftada en çok 3. Kanallar Ayarlar'daki tercihleriniz.
                </T>
              </View>
              <Switch value={v.haberVer ?? true} onValueChange={(x) => set('haberVer', x)} />
            </View>
            <T style={{ fontSize: 13, fontWeight: '500', marginTop: 16 }}>Hatırlatmalar (isteğe bağlı)</T>
            <T style={{ fontSize: 12, color: colors.muted, marginBottom: 8 }}>
              30 ve 7 gün kala hatırlatırız.
            </T>
            <View style={ikili}>
              {(
                [
                  ['muayene', 'Muayene bitişi'],
                  ['trafik', 'Trafik sigortası bitişi'],
                  ['kasko', 'Kasko bitişi'],
                ] as const
              ).map(([a, ad]) => (
                <Etiketli key={a} ad={ad} tam>
                  <TInput
                    placeholder="YYYY-AA-GG"
                    value={v[a] ?? ''}
                    onChangeText={(x) => set(a, x || null)}
                    style={girdiStil}
                  />
                </Etiketli>
              ))}
            </View>
          </View>
        ) : null}

        {adim === 5 ? (
          <View style={kartStil}>
            {e === 'DOGRULANDI' ? (
              <View style={{ alignItems: 'center', paddingVertical: 12 }}>
                <T style={{ fontSize: 28 }}>✅</T>
                <T style={{ fontSize: 15, fontWeight: '600', marginTop: 6 }}>Aracınız garajınızda</T>
                <T style={{ fontSize: 12.5, color: colors.muted, textAlign: 'center', marginTop: 4 }}>
                  EİDS'den yetki doğrulaması yapıldı. Uyan taleplere iletebilir, takasa koyabilirsiniz.
                </T>
                {d?.eids ? (
                  <T style={{ fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 4 }}>
                    EİDS kaydı: {[d.eids.marka, d.eids.model, d.eids.yil].filter(Boolean).join(' · ')}
                  </T>
                ) : null}
              </View>
            ) : (
              <View>
                {e === 'REDDEDILDI' ? (
                  <T
                    style={{
                      marginBottom: 10,
                      fontSize: 12.5,
                      color: '#A3271F',
                      backgroundColor: '#FDECEC',
                      borderRadius: butonOran(10),
                      overflow: 'hidden',
                      padding: 10,
                    }}
                  >
                    {d?.eidsNot ?? 'Doğrulanamadı'}
                  </T>
                ) : null}
                <EidsKimlikKutusu durum={kimlik.durum} yenile={kimlik.yenile} />
                {kimlik.durum?.gecerli ? (
                  <>
                    <View style={ikili}>
                      <Etiketli ad="Plaka" tam>
                        <TInput
                          autoCapitalize="characters"
                          placeholder="34 ABC 123"
                          value={plaka}
                          onChangeText={(x) => setPlaka(x.toLocaleUpperCase('tr-TR'))}
                          style={girdiStil}
                        />
                      </Etiketli>
                    </View>
                    <T style={{ marginTop: 8, fontSize: 11.5, color: colors.muted, lineHeight: 17 }}>
                      Sizin, eşinizin ya da 1.–2. derece yakınınızın aracı olabilir; araç sizin adınıza
                      değilse sahibinin e-Devlet'te size ilan yetkisi vermesi gerekir. Plaka şifreli saklanır,
                      kimseye gösterilmez ve araç garajınızdan çıkınca silinir.
                    </T>
                    <Pressable
                      accessibilityRole="button"
                      onPress={dogrula}
                      disabled={busy === 'dogrula' || !plaka}
                      style={{
                        marginTop: 14,
                        backgroundColor: colors.blue,
                        borderRadius: radii.buton,
                        paddingVertical: 13,
                        alignItems: 'center',
                        opacity: busy === 'dogrula' || !plaka ? 0.55 : 1,
                      }}
                    >
                      <T style={{ fontSize: 14, fontWeight: '600', color: colors.onBlue }}>
                        {busy === 'dogrula' ? 'Sorgulanıyor…' : 'Plakayla doğrula'}
                      </T>
                    </Pressable>
                  </>
                ) : null}
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          padding: 12,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.line,
        }}
      >
        {adim < 5 ? (
          <Pressable
            accessibilityRole="button"
            disabled={Boolean(busy)}
            onPress={ileri}
            style={{
              flex: 1,
              backgroundColor: colors.blue,
              borderRadius: radii.buton,
              paddingVertical: 14,
              alignItems: 'center',
              opacity: busy ? 0.55 : 1,
            }}
          >
            <T style={{ fontSize: 14, fontWeight: '600', color: colors.onBlue }}>
              {busy === 'ileri' ? 'Kaydediliyor…' : 'Devam'}
            </T>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/garaj')}
            style={{
              flex: 1,
              borderWidth: e === 'DOGRULANDI' ? 0 : 1,
              borderColor: '#D5DAE5',
              backgroundColor: e === 'DOGRULANDI' ? colors.green : colors.surface,
              borderRadius: radii.buton,
              paddingVertical: 14,
              alignItems: 'center',
            }}
          >
            <T
              style={{
                fontSize: 14,
                fontWeight: '600',
                color: e === 'DOGRULANDI' ? colors.onGreen : colors.ink,
              }}
            >
              {e === 'DOGRULANDI' || e === 'BEKLIYOR' ? 'Garajıma dön' : 'Sonra doğrularım'}
            </T>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}
