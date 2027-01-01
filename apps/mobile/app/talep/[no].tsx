import {
  boyaKabulMetni,
  butonOran,
  type CategoryField,
  type CategoryRules,
  colors,
  ekle,
  kartOran,
  motorGucuYaz,
  PAINT_PARTS,
  PAINT_STATES,
  radii,
  saatYaz,
  type TeknikOzet,
  takasButcesi,
} from '@rengarenk/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, Share, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AciklamaGoster } from '../../components/aciklama';
import { AracKapak } from '../../components/arac-kapak';
import { Banner } from '../../components/banner';
import { Etiket, GarajIletKutusu, TakasKarti, type TakasKartVeri } from '../../components/garaj';
import { Ikon } from '../../components/ikon';
import { IlkMesaj } from '../../components/ilk-mesaj';
import { Sikayet } from '../../components/sikayet';
import { T } from '../../components/t';
import { AracSemasi } from '../../components/talep/ortak';
import { TeknikTablo } from '../../components/teknik-tablo';
import { API } from '../../lib/api';
import { useOturum } from '../../lib/oturum';
import { butceAraligi, deger, etiket, uzunTarih } from '../../lib/talep-bicim';

type Values = Record<string, unknown>;

/** Kapaktaki yıl: "2019–2023", "2019 ve sonrası", "2015 ve öncesi" */
const kapakYil = (y?: { min?: number; max?: number }) =>
  y?.min && y.max
    ? y.min === y.max
      ? `${y.min}`
      : `${y.min}–${y.max}`
    : y?.min
      ? `${y.min} ve sonrası`
      : y?.max
        ? `${y.max} ve öncesi`
        : null;
/** Temsilî fotoğraf (Karar 34): kasa, yıl ya da model geneli */
interface Foto {
  id?: string;
  url: string;
  width?: number;
  height?: number;
  caption: string;
}
interface Talep {
  no: number;
  status: string;
  baslik: string;
  category: { slug: string; name: string };
  il: string | null;
  ilce: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  data: { alanlar: Values; alternatifler: Values[] };
  schema: { fields: CategoryField[]; rules: CategoryRules };
  gorunum: {
    katalog: { marka: string | null; seri: string | null; model: string | null };
    alternatifler: {
      kasa: {
        value: string;
        label: string;
        yillar: string | null;
        foto: Foto | null;
      }[];
      /** Alternatifin görseli (kasa, yıl ya da model geneli); yoksa marka ve model kapağı */
      foto?: Foto | null;
      /** Versiyonlar */
      paket: string[];
      motor: string | null;
      /** Katalogdaki araç (dosyadaki tam adı) */
      arac: string | null;
      teknik: { label: string; value: string }[];
      teknikOrnek: string | null;
      /** Ayrıntılı teknik özellikler, motor sürümü başına */
      motorlar?: { ad: string; model?: string; ozet: TeknikOzet }[];
    }[];
  };
  /** Garajdan takasa konan araç (Karar 62) */
  takas?: TakasKartVeri | null;
  owner: {
    name: string;
    isYou: boolean;
    /** Galeri adına açılmış talep (Karar 12.2) */
    galeri?: { ad: string; slug: string } | null;
    /** Üyelik başlangıcı ("Kasım 2025'ten beri üye") */
    memberSince?: string;
    favori: boolean;
    phone: string | null;
    phoneHidden: boolean;
    whatsapp: boolean;
    /** Aranabilir saatler (Karar 29): dışındaysa numara ve WhatsApp gizli */
    aramaSaati?: { bas: number; bit: number; simdiGizli: boolean } | null;
  };
}

/** Bilgiler sekmesinin bir satırı; bütçe mavi ve kalın, talep no vurgulu */
interface Satir {
  label: string;
  value: string;
  tur?: 'butce' | 'vurgu';
}

const BOYA_AD: Record<string, string> = {
  orijinal: 'Orijinal olmalı',
  lokal: 'Lokal boya kabul',
  boya: 'Boya kabul',
  degisen: 'Değişen kabul',
};

/**
 * Talep detayı (Karar 08, 11.4, 24; tasarım tuvali "Talep sayfası – üç kolonlu yeni tasarım", Uygulama, sahip onayı
 * 15 Aralık 2026). Üst ve alt çubuk ekranda sabit; arada başlık şeridi, kaydırmalı galeri, talep sahibi şeridi, yol ve
 * konum, çerçeveli sekmeler (Bilgiler | Açıklama | Teknik). Görsel sayısı ve sahibin bilgileri artsa da düzen bozulmaz.
 */
export default function TalepDetay() {
  const { no } = useLocalSearchParams<{ no: string }>();
  const { durum, istek } = useOturum();
  const { width: genislik } = useWindowDimensions();
  const [t, setT] = useState<Talep | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [alt, setAlt] = useState(0);
  const [sekme, setSekme] = useState<'bilgi' | 'aciklama' | 'teknik'>('bilgi');
  /** Galeride görünen görsel ve tam ekran */
  const [gorsel, setGorsel] = useState(0);
  const [buyuk, setBuyuk] = useState(false);
  const [sikayet, setSikayet] = useState(false);
  // İlk mesaj (Karar 08, 11): yazıldıysa sohbete gider
  const [mesaj, setMesaj] = useState<{
    kendi: boolean;
    yazildi: string | null;
    gunluk: { toplam: number; kalan: number } | null;
  } | null>(null);
  const [pencere, setPencere] = useState(false);
  useEffect(() => {
    if (durum === 'uye')
      istek<NonNullable<typeof mesaj>>(`/talepler/${no}/mesaj`)
        .then(setMesaj)
        .catch(() => undefined);
  }, [no, durum, istek]);

  useEffect(() => {
    if (durum === 'yukleniyor') return;
    const al =
      durum === 'uye'
        ? istek<Talep>(`/talepler/${no}`)
        : fetch(`${API}/talepler/${no}`).then((r) =>
            r.ok ? (r.json() as Promise<Talep>) : Promise.reject(new Error('Talep bulunamadı')),
          );
    al.then(setT).catch((e: Error) => setHata(e.message));
    // Görüntülenme (Taleplerim istatistiği); sunucu sahibi ve 24 saat içindeki tekrarı saymaz
    (durum === 'uye'
      ? istek(`/talepler/${no}/goruntu`, { method: 'POST' })
      : fetch(`${API}/talepler/${no}/goruntu`, { method: 'POST' })
    ).catch(() => undefined);
  }, [no, durum, istek]);

  // Favori (Karar 06.4): misafir önce giriş yapar
  async function favori() {
    if (!t) return;
    if (durum !== 'uye') {
      router.push('/giris');
      return;
    }
    const yeni = !t.owner.favori;
    const ayarla = (v: boolean) => setT((o) => (o ? { ...o, owner: { ...o.owner, favori: v } } : o));
    ayarla(yeni);
    try {
      await istek(`/favorites/${t.no}`, { method: yeni ? 'PUT' : 'DELETE' });
    } catch {
      ayarla(!yeni);
    }
  }

  if (!t) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T style={{ color: colors.muted }}>{hata ?? 'Yükleniyor…'}</T>
      </SafeAreaView>
    );
  }
  const f = t.schema.fields;
  const a = t.data.alternatifler[alt] ?? {};
  const g = t.gorunum.alternatifler[alt];
  const cokAlt = t.data.alternatifler.length > 1;
  // Galeri: alternatifin bütün görselleri, her biri bir kez. İleride talebe eklenecek görseller de buraya girer
  // (sahip isteği, 15 Aralık 2026: görsel sayısı artınca tasarım bozulmamalı)
  const fotolar = [...(g?.kasa ?? []).map((x) => x.foto), g?.foto].filter(
    (x, i, l): x is Foto => Boolean(x) && l.findIndex((y) => y?.url === x?.url) === i,
  );
  const sira = Math.min(gorsel, Math.max(0, fotolar.length - 1));
  const foto = fotolar[sira] ?? null;
  const k = t.gorunum.katalog;
  const yayinda = t.status === 'PUBLISHED';
  const gun = Math.max(
    0,
    Math.ceil(((t.expiresAt ? new Date(t.expiresAt).getTime() : 0) - Date.now()) / 86_400_000),
  );
  const katalogda = f.some((x) => x.key === 'kasa');
  // Bütçe alternatife göre değişebilir: seçili alternatifin bütçesi, satırların en üstünde
  const butce = a.butce as { min?: number; max?: number } | undefined;
  const butceYazi = t.takas ? takasButcesi(t.takas.nakit) : butceAraligi(butce?.min, butce?.max);
  // Tramer tek satır (sahip isteği, 15 Aralık 2026): şemada alternatife de talebe de bağlı olabilir
  const tramer = (a.tramer ?? t.data.alanlar.tramer) as number | undefined;
  // Motor gücü: alıcının ölçütü, yoksa seçilen motorun katalogdaki gücü
  // (motor seçilmemişse serinin bütün motorları gelir; o aralık yanıltıcı olduğu için gösterilmez)
  const guc = motorGucuYaz(a.motorGucu, typeof a.motor === 'string' ? g?.motorlar : null);
  /** Kendi satırı olan ya da kasayla aynı bilgiyi veren ölçütler kriter listesinde tekrar yazılmaz */
  const ayri = new Set(['tramer', 'motorGucu', ...(katalogda ? ['kasaTipi'] : [])]);
  const kim = t.data.alanlar.kimden as string[] | undefined;
  const satirlar = [
    butceYazi ? { label: t.takas ? 'Bütçe (takaslı)' : 'Bütçe', value: butceYazi, tur: 'butce' } : null,
    { label: 'Talep no', value: String(t.no), tur: 'vurgu' },
    t.publishedAt ? { label: 'Talep tarihi', value: uzunTarih(t.publishedAt) } : null,
    k.marka ? { label: 'Marka', value: k.marka } : null,
    k.seri ? { label: 'Model', value: k.seri } : null,
    ...f
      .filter((x) => x.step === 'ana_arac' && x.type !== 'catalog')
      .map((x) => {
        const v = deger(x, t.data.alanlar[x.key]);
        return v ? { label: etiket(x), value: v } : null;
      }),
    // Kasa, motor, versiyon ve araç katalogdan; seçilmemişse "Fark etmez" yazar (sahip isteği)
    ...(katalogda
      ? [
          { label: 'Kasa', value: g?.kasa.length ? g.kasa.map((x) => x.label).join(' veya ') : 'Fark etmez' },
          { label: 'Motor', value: g?.motor ?? 'Fark etmez' },
        ]
      : []),
    guc ? { label: 'Motor gücü', value: guc } : null,
    ...(katalogda
      ? [
          { label: 'Paket', value: g?.paket.length ? g.paket.join(' veya ') : 'Fark etmez' },
          { label: 'Araç', value: g?.arac ?? 'Fark etmez' },
        ]
      : []),
    ...f
      .filter(
        (x) =>
          x.scope === 'alternatif' &&
          x.key !== 'butce' &&
          x.source !== 'katalog' &&
          x.step === 'kriterler' &&
          !ayri.has(x.key),
      )
      .map((x) => {
        const v = deger(x, a[x.key]);
        return v ? { label: etiket(x), value: v } : null;
      }),
    f.some((x) => x.key === 'tramer')
      ? {
          label: 'Maksimum tramer',
          value:
            tramer === 0
              ? 'Tramersiz'
              : tramer !== undefined
                ? `${new Intl.NumberFormat('tr-TR').format(tramer)} TL`
                : 'Belirtilmedi',
        }
      : null,
    f.some((x) => x.key === 'kimden') && kim?.length === 1
      ? { label: 'Kimden', value: kim[0] === 'galeri' ? 'Galeriden' : 'Sahibinden' }
      : null,
    t.takas ? { label: 'Takas', value: 'Garajındaki aracını veriyor' } : null,
  ].filter((x): x is Satir => x !== null);
  const boya = t.data.alanlar.boya as { limit?: number; parts: Record<string, string> } | undefined;
  const islem = f.find((x) => x.key === 'islemKabul');
  const kabul = (t.data.alanlar.islemKabul as string[] | undefined) ?? [];
  const yol = [t.category.name, k.marka, k.seri].filter(Boolean).join(' › ');
  const konum = [t.il, t.ilce].filter(Boolean).join(', ');
  const galeriYuksek = Math.round(genislik * 0.75);
  const altSec = (i: number) => {
    setAlt(i);
    setGorsel(0);
  };
  const mesajKapali = durum === 'uye' && !yayinda && !mesaj?.yazildi;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
      {/* Üst çubuk ekranda sabit (sahip isteği, 15 Aralık 2026) */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 4,
          paddingVertical: 4,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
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
        <T
          accessibilityRole="header"
          numberOfLines={1}
          style={{ flex: 1, textAlign: 'center', fontSize: 14.5, fontWeight: '600' }}
        >
          Talep detayı
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Paylaş"
            onPress={() =>
              Share.share({ message: `${t.baslik} · https://rengarenksite.com/talep/${t.no}` }).catch(
                () => undefined,
              )
            }
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ikon d="paylas" size={21} width={2} />
          </Pressable>
          {t.owner.isYou ? (
            <View style={{ width: 44 }} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.owner.favori ? 'Favorilerden çıkar' : 'Favorilere ekle'}
              accessibilityState={{ selected: t.owner.favori }}
              onPress={favori}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ikon
                d="kalp"
                size={21}
                width={2}
                color={t.owner.favori ? '#E0479A' : colors.ink}
                fill={t.owner.favori ? colors.pink : 'none'}
              />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ paddingBottom: 16 }}>
        <Banner yer="talep_detay" style={{ marginHorizontal: 12, marginTop: 12 }} />
        <View
          style={{
            paddingVertical: 10,
            paddingHorizontal: 16,
            backgroundColor: colors.background,
            borderBottomWidth: 1,
            borderBottomColor: colors.line,
            alignItems: 'center',
            gap: 4,
          }}
        >
          <T style={{ fontSize: 14.5, fontWeight: '600', textAlign: 'center', lineHeight: 19.5 }}>
            {t.baslik}
          </T>
          <T style={{ fontSize: 12, fontWeight: '500', color: yayinda ? '#11683F' : '#3A4052' }}>
            {yayinda
              ? `Yayında · ${gun} gün kaldı`
              : t.status === 'PASSIVE'
                ? 'Pasif'
                : t.status === 'COMPLETED'
                  ? 'Tamamlandı'
                  : 'Kapatıldı'}
          </T>
        </View>

        {/* Galeri: ekran genişliğinde, sağa sola kaydırılır; fotoğraf kırpılmadan sığar, dokununca tam ekran */}
        <View style={{ width: genislik, height: galeriYuksek, backgroundColor: '#DCE3F0' }}>
          {fotolar.length ? (
            <ScrollView
              key={alt}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => setGorsel(Math.round(e.nativeEvent.contentOffset.x / genislik))}
            >
              {fotolar.map((x, i) => (
                <Pressable
                  key={x.url}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`Temsilî fotoğraf ${i + 1} / ${fotolar.length}, büyütmek için dokunun`}
                  onPress={() => {
                    setGorsel(i);
                    setBuyuk(true);
                  }}
                  style={{ width: genislik, height: galeriYuksek }}
                >
                  <Image
                    source={{ uri: `${API}${x.url}` }}
                    style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.6 }}
                    resizeMode="cover"
                    blurRadius={18}
                  />
                  <Image
                    source={{ uri: `${API}${x.url}` }}
                    style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
                    resizeMode="contain"
                  />
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <AracKapak
              boyut="buyuk"
              marka={k.marka}
              seri={[k.seri, k.model].filter(Boolean).join(' ') || t.category.name}
              bilgi={[
                kapakYil(a.yil as { min?: number; max?: number } | undefined),
                // Kasa ve versiyon her zaman yazar (sahip isteği): seçilmemişse "fark etmez"
                katalogda
                  ? `Kasa: ${g?.kasa.length ? g.kasa.map((x) => x.label).join(' ya da ') : 'fark etmez'}`
                  : null,
                katalogda ? `Motor: ${g?.motor ?? 'fark etmez'}` : null,
                katalogda ? `Paket: ${g?.paket.length ? g.paket.join(' ya da ') : 'fark etmez'}` : null,
              ]}
            />
          )}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              right: 10,
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <Etiket bg={colors.surface} renk="#3A4052" yazi="Temsilî görsel" />
            {cokAlt ? <Etiket bg={colors.surface} renk="#3A4052" yazi={`Alternatif ${alt + 1}`} /> : null}
          </View>
          {fotolar.length > 1 ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                bottom: 10,
                alignSelf: 'center',
                backgroundColor: 'rgba(30,35,51,0.72)',
                borderRadius: 14,
                paddingVertical: 4,
                paddingHorizontal: 12,
              }}
            >
              <T style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '500' }}>
                {sira + 1} / {fotolar.length}
              </T>
            </View>
          ) : null}
        </View>
        {foto ? (
          <Modal visible={buyuk} animationType="fade" onRequestClose={() => setBuyuk(false)} transparent>
            <View style={{ flex: 1, backgroundColor: 'rgba(14,17,26,0.96)' }}>
              {/* iOS'ta iki parmakla yakınlaştırılır; Android'de tam ekran sığdırır */}
              <ScrollView
                key={foto.url}
                maximumZoomScale={4}
                minimumZoomScale={1}
                centerContent
                contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
              >
                <Image
                  source={{ uri: `${API}${foto.url}` }}
                  style={{ width: '100%', aspectRatio: 3 / 2 }}
                  resizeMode="contain"
                  accessibilityLabel="Temsilî fotoğraf"
                />
              </ScrollView>
              {fotolar.length > 1 ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 18,
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Önceki fotoğraf"
                    onPress={() => setGorsel((sira - 1 + fotolar.length) % fotolar.length)}
                    style={ok}
                  >
                    <T style={{ color: '#FFFFFF', fontSize: 19.5, lineHeight: 21 }}>‹</T>
                  </Pressable>
                  <T style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '500' }}>
                    {sira + 1} / {fotolar.length}
                  </T>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Sonraki fotoğraf"
                    onPress={() => setGorsel((sira + 1) % fotolar.length)}
                    style={ok}
                  >
                    <T style={{ color: '#FFFFFF', fontSize: 19.5, lineHeight: 21 }}>›</T>
                  </Pressable>
                </View>
              ) : null}
              <T style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12, textAlign: 'center', padding: 16 }}>
                Temsilî fotoğraf; satıcının aracı değildir. {foto.caption.replace(' · temsilî görsel', '')}
              </T>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Kapat"
                onPress={() => setBuyuk(false)}
                hitSlop={10}
                style={{ ...ok, position: 'absolute', top: 48, right: 16 }}
              >
                <T style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 19.5 }}>×</T>
              </Pressable>
            </View>
          </Modal>
        ) : null}

        <SahipSeridi owner={t.owner} />

        <View
          style={{
            paddingVertical: 10,
            paddingHorizontal: 16,
            alignItems: 'center',
            borderBottomWidth: 1,
            borderBottomColor: colors.line,
          }}
        >
          <T numberOfLines={1} ellipsizeMode="head" style={{ fontSize: 13, color: colors.link }}>
            {yol}
          </T>
          {konum ? (
            <T numberOfLines={1} style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>
              {konum}
            </T>
          ) : null}
        </View>

        {/* Çerçeveli sekmeler: seçili olan sarı (sahip isteği, 15 Aralık 2026: tıklanabilir olduğu belli olsun) */}
        <View
          accessibilityRole="tablist"
          accessibilityLabel="Talep ayrıntısı"
          style={{
            flexDirection: 'row',
            gap: 6,
            paddingTop: 10,
            paddingHorizontal: 8,
            backgroundColor: colors.background,
            borderBottomWidth: 3,
            borderBottomColor: colors.yellow,
          }}
        >
          {(
            [
              ['bilgi', 'Bilgiler'],
              ['aciklama', 'Açıklama'],
              ['teknik', 'Teknik'],
            ] as const
          ).map(([s, ad]) => {
            const on = sekme === s;
            return (
              <Pressable
                key={s}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setSekme(s)}
                style={{
                  flex: 1,
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 4,
                  borderWidth: 1,
                  borderBottomWidth: 0,
                  borderColor: on ? colors.yellow : '#C9D0DE',
                  borderTopLeftRadius: butonOran(8),
                  borderTopRightRadius: butonOran(8),
                  backgroundColor: on ? colors.yellow : colors.surface,
                }}
              >
                <T
                  numberOfLines={1}
                  style={{ fontSize: 13.5, fontWeight: '500', color: on ? colors.onYellow : colors.link }}
                >
                  {ad}
                </T>
              </Pressable>
            );
          })}
        </View>

        {sekme === 'bilgi' ? (
          <View>
            {/* Alternatif seçimi: her düğme en az 112 birim, sığmazsa yana kayar; yazılar iç içe girmez */}
            {cokAlt ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: 12, marginTop: 12 }}
                contentContainerStyle={{
                  flexGrow: 1,
                  gap: 4,
                  padding: 4,
                  borderRadius: butonOran(14),
                  backgroundColor: '#ECEEF4',
                }}
              >
                {t.data.alternatifler.map((_, i) => {
                  const on = alt === i;
                  return (
                    <Pressable
                      // biome-ignore lint/suspicious/noArrayIndexKey: alternatiflerin kimliği sırasıdır
                      key={i}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      onPress={() => altSec(i)}
                      style={{
                        flexGrow: 1,
                        minWidth: 112,
                        minHeight: 40,
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingHorizontal: 12,
                        borderRadius: butonOran(10),
                        backgroundColor: on ? colors.surface : 'transparent',
                      }}
                    >
                      <T
                        numberOfLines={1}
                        style={{ fontSize: 13, fontWeight: '500', color: on ? colors.link : '#3A4052' }}
                      >
                        {`Alternatif ${i + 1}`}
                      </T>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            {satirlar.map((r) => (
              <View
                key={r.label}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 11,
                  paddingHorizontal: 16,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.line,
                }}
              >
                <T style={{ fontSize: 13.5, color: colors.muted }}>{r.label}</T>
                <T
                  style={{
                    flex: 1,
                    textAlign: 'right',
                    fontSize: r.tur === 'butce' ? 14.5 : 13.5,
                    fontWeight: r.tur === 'butce' ? '600' : '500',
                    color: r.tur === 'butce' ? colors.link : r.tur === 'vurgu' ? '#B83A1D' : colors.ink,
                  }}
                >
                  {r.value}
                </T>
              </View>
            ))}

            {boya || islem ? (
              <>
                <T
                  accessibilityRole="header"
                  style={{
                    paddingVertical: 10,
                    paddingHorizontal: 16,
                    fontSize: 14,
                    fontWeight: '600',
                    backgroundColor: colors.background,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.line,
                  }}
                >
                  Boya ve değişen
                </T>
                <View style={{ padding: 16 }}>
                  {boya ? (
                    <>
                      <T style={{ fontSize: 12.5, color: '#3A4052', marginBottom: 10, lineHeight: 17.5 }}>
                        {boyaKabulMetni(boya)} Belirtilmeyen parçalar orijinal olmalı.
                      </T>
                      <View style={{ alignItems: 'center' }}>
                        <AracSemasi parts={boya.parts} width={Math.min(300, genislik - 48)} lejant />
                      </View>
                      {PAINT_STATES.map((s) => {
                        const p = PAINT_PARTS.filter((x) => (boya.parts[x.key] ?? 'orijinal') === s.key).map(
                          (x) => x.ad,
                        );
                        return (
                          <View key={s.key} style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                            <View
                              style={{
                                width: 18,
                                height: 18,
                                borderRadius: butonOran(5),
                                backgroundColor: s.renk,
                                borderWidth: 1,
                                borderColor: '#AEB5C4',
                              }}
                            />
                            <View style={{ flex: 1 }}>
                              <T style={{ fontSize: 12.5, fontWeight: '500' }}>{BOYA_AD[s.key]}</T>
                              <T style={{ fontSize: 12, color: colors.muted }}>
                                {p.length ? p.join(', ') : 'Hiçbir parça'}
                              </T>
                            </View>
                          </View>
                        );
                      })}
                    </>
                  ) : null}
                  {islem ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
                      {(islem.options ?? []).map((o) => {
                        const evet = kabul.includes(o.value);
                        return (
                          <T
                            key={o.value}
                            style={{
                              fontSize: 12,
                              fontWeight: '500',
                              paddingVertical: 4,
                              paddingHorizontal: 9,
                              borderRadius: radii.etiket,
                              overflow: 'hidden',
                              backgroundColor: evet ? '#E7FAF0' : '#FDECEC',
                              color: evet ? '#11683F' : '#A3271F',
                            }}
                          >
                            {o.label} · {evet ? 'kabul' : 'kabul etmiyor'}
                          </T>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
        ) : sekme === 'aciklama' ? (
          <View style={{ padding: 16 }}>
            <AciklamaGoster
              metin={(t.data.alanlar.aciklama as string | undefined) || 'Talep sahibi açıklama yazmadı.'}
            />
          </View>
        ) : (
          <View style={{ padding: 16 }}>
            <TeknikTablo
              talepNo={t.no}
              motorlar={g?.motorlar ?? []}
              not={[
                cokAlt ? `Alternatif ${alt + 1}` : null,
                g?.kasa[0] ? `${g.kasa[0].label} kasa` : null,
                g?.paket.length ? g.paket.join(', ') : null,
                g?.arac ?? null,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          </View>
        )}

        <View style={{ paddingHorizontal: 12 }}>
          {t.takas ? <TakasKarti k={t.takas} /> : null}
          {durum === 'uye' && !t.owner.isYou ? <GarajIletKutusu talepNo={t.no} yayinda={yayinda} /> : null}
          <View
            style={{
              marginTop: 12,
              backgroundColor: '#FFF6DF',
              borderRadius: kartOran(14),
              padding: 14,
              flexDirection: 'row',
              gap: 10,
            }}
          >
            <Ikon d="kalkan" size={20} width={2} color="#5C3F00" />
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 13, fontWeight: '500', color: '#5C3F00', marginBottom: 2 }}>
                Güvenliğiniz için
              </T>
              <T style={{ fontSize: 12.5, lineHeight: 18.5, color: '#4A3500' }}>
                Aracı görmeden kapora ödemeyin; ödemeyi noterde Güvenli Ödeme Sistemi ile yapın.
              </T>
            </View>
          </View>
          {t.schema.rules.legalNotice ? (
            <T style={{ marginTop: 12, fontSize: 12, color: '#3A4052', lineHeight: 17.5 }}>
              {t.schema.rules.legalNotice}
            </T>
          ) : null}
          {t.owner.isYou ? null : (
            <T
              accessibilityRole="button"
              onPress={() => (durum === 'uye' ? setSikayet(true) : router.push('/giris'))}
              style={{
                marginTop: 6,
                fontSize: 12.5,
                fontWeight: '500',
                color: '#5A6073',
                paddingVertical: 12,
              }}
            >
              Bu talebi şikayet et
            </T>
          )}
        </View>
      </ScrollView>
      <Sikayet acik={sikayet} hedef="talep" id={String(t.no)} kapat={() => setSikayet(false)} />

      {/* Alt çubuk ekranda sabit: Ara (numara açıksa), WhatsApp ve Mesaj at (sahip isteği, 15 Aralık 2026) */}
      <View
        style={{
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          paddingTop: 10,
          paddingBottom: 10,
          paddingHorizontal: 12,
          gap: 6,
        }}
      >
        {t.owner.isYou ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/(sekmeler)/taleplerim')}
            style={{
              borderWidth: 1,
              borderColor: '#D5DAE5',
              borderRadius: radii.buton,
              minHeight: 50,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T style={{ fontSize: 14, fontWeight: '600' }}>Bu sizin talebiniz · Taleplerim</T>
          </Pressable>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {yayinda && (t.owner.phone || t.owner.phoneHidden) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.owner.phone ? 'Ara' : 'Aramak için giriş yapın'}
                  onPress={() =>
                    t.owner.phone ? Linking.openURL(`tel:${t.owner.phone}`) : router.push('/giris')
                  }
                  style={{
                    flex: 1,
                    minHeight: 50,
                    flexDirection: 'row',
                    gap: 6,
                    borderWidth: 1.5,
                    borderColor: colors.blue,
                    borderRadius: radii.buton,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ikon d="telefon" size={18} width={2} color={colors.link} />
                  <T numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '600', color: colors.link }}>
                    Ara
                  </T>
                </Pressable>
              ) : null}
              {yayinda && t.owner.whatsapp && t.owner.phone ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="WhatsApp'tan yaz"
                  onPress={() => Linking.openURL(`https://wa.me/${t.owner.phone?.replace(/\D/g, '')}`)}
                  style={{
                    flex: 1,
                    minHeight: 50,
                    backgroundColor: '#E7FAF0',
                    borderRadius: radii.buton,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <T numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '500', color: '#11683F' }}>
                    WhatsApp
                  </T>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={mesajKapali}
                onPress={() => {
                  if (durum !== 'uye') router.push('/giris');
                  else if (mesaj?.yazildi) router.push(`/sohbet/${mesaj.yazildi}`);
                  else setPencere(true);
                }}
                style={{
                  flex: 1.6,
                  minHeight: 50,
                  flexDirection: 'row',
                  gap: 8,
                  backgroundColor: colors.blue,
                  borderRadius: radii.buton,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: mesajKapali ? 0.55 : 1,
                }}
              >
                <Ikon d="mesaj" size={19} width={2.2} color={colors.onBlue} />
                <T numberOfLines={1} style={{ color: colors.onBlue, fontSize: 14, fontWeight: '600' }}>
                  {mesaj?.yazildi ? 'Sohbete git' : 'Mesaj at'}
                </T>
              </Pressable>
            </View>
            <T style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>
              {yayinda
                ? 'Bu talebe yalnızca bir ilk mesaj atabilirsiniz.'
                : 'Talep yayında değil; satıcılar yazamaz.'}
              {yayinda && mesaj?.gunluk && !mesaj.yazildi
                ? ` Bugün kalan hakkınız: ${mesaj.gunluk.kalan} / ${mesaj.gunluk.toplam}`
                : ''}
            </T>
            {yayinda && t.owner.aramaSaati?.simdiGizli ? (
              <T style={{ textAlign: 'center', fontSize: 12, color: colors.muted, lineHeight: 17.5 }}>
                Telefon ve WhatsApp {saatYaz(t.owner.aramaSaati.bas)}–
                {t.owner.aramaSaati.bit === 24 ? '24.00' : saatYaz(t.owner.aramaSaati.bit)} arasında görünür.
                Mesaj her zaman açık.
              </T>
            ) : null}
          </>
        )}
      </View>
      <IlkMesaj
        acik={pencere}
        talepNo={t.no}
        talepBaslik={t.baslik}
        sahip={t.owner.name}
        kapat={() => setPencere(false)}
        gonderildi={(id) => {
          setPencere(false);
          router.push(`/sohbet/${id}`);
        }}
      />
    </SafeAreaView>
  );
}

/** Tam ekran görseldeki yuvarlak düğme */
const ok = {
  width: 44,
  height: 44,
  borderRadius: 22,
  backgroundColor: 'rgba(255,255,255,0.16)',
  alignItems: 'center',
  justifyContent: 'center',
} as const;

/** "Kasım 2025'ten beri üye" */
function uyelik(iso: string) {
  const d = new Date(iso);
  const ay = new Intl.DateTimeFormat('tr-TR', { month: 'long', timeZone: 'Europe/Istanbul' }).format(d);
  const yil = new Intl.DateTimeFormat('tr-TR', { year: 'numeric', timeZone: 'Europe/Istanbul' }).format(d);
  return `${ekle(`${ay} ${yil}`, 'ayrilma')} beri üye`;
}

/**
 * Talep sahibi şeridi (sahip isteği, 15 Aralık 2026): galerinin hemen altında, üstte mavi çizgi, ortada ad. Galeri adına
 * talepte dokununca galeri profili açılır. Uzun ad tek satırda kısalır; mesaj ve arama alttaki sabit çubukta.
 */
function SahipSeridi({ owner }: { owner: Talep['owner'] }) {
  const galeri = owner.galeri ?? null;
  const alt = [
    galeri ? 'Galeri' : '✓ Telefon numarası doğrulandı',
    owner.memberSince ? uyelik(owner.memberSince) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole={galeri ? 'link' : undefined}
      accessibilityLabel={galeri ? `${galeri.ad}, galeri profilini aç` : `Talep sahibi ${owner.name}`}
      disabled={!galeri}
      onPress={() => (galeri ? router.push(`/galeri/${galeri.slug}`) : undefined)}
      style={{
        alignItems: 'center',
        gap: 3,
        paddingTop: 10,
        paddingBottom: 12,
        paddingHorizontal: 16,
        borderTopWidth: 4,
        borderTopColor: colors.blue,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' }}>
        <T numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, fontWeight: '600', color: colors.link }}>
          {owner.name}
        </T>
        {owner.isYou ? <Etiket bg="#EEF3FF" renk={colors.link} yazi="Sizin talebiniz" /> : null}
        {galeri && !owner.isYou ? (
          <T style={{ fontSize: 12.5, fontWeight: '500', color: colors.link }}>Profil ›</T>
        ) : null}
      </View>
      <T numberOfLines={1} style={{ fontSize: 12, color: '#11683F', fontWeight: '500' }}>
        {alt}
      </T>
    </Pressable>
  );
}
