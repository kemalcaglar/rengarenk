import {
  boyaKabulMetni,
  butonOran,
  type CategoryField,
  type CategoryRules,
  colors,
  ekle,
  kartOran,
  PAINT_PARTS,
  PAINT_STATES,
  radii,
  saatYaz,
  type TeknikOzet,
  takasButcesi,
} from '@rengarenk/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AciklamaGoster } from '../../components/aciklama';
import { AracKapak } from '../../components/arac-kapak';
import { Banner } from '../../components/banner';
import { Etiket, GarajIletKutusu, TakasKarti, type TakasKartVeri } from '../../components/garaj';
import { Ikon } from '../../components/ikon';
import { IlkMesaj } from '../../components/ilk-mesaj';
import { Sikayet } from '../../components/sikayet';
import { T } from '../../components/t';
import { AracSemasi, kartStil } from '../../components/talep/ortak';
import { TeknikTablo } from '../../components/teknik-tablo';
import { API } from '../../lib/api';
import { basHarf, useOturum } from '../../lib/oturum';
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

const TINTS = ['#EEF3FF', '#FFEEF6', '#FFF6DF', '#E7FAF0'];
const BOYA_AD: Record<string, string> = {
  orijinal: 'Orijinal olmalı',
  lokal: 'Lokal boya kabul',
  boya: 'Boya kabul',
  degisen: 'Değişen kabul',
};

/**
 * Talep detayı (tasarım: Mobil.dc.html; Karar 08, 11.4, 24). İlan sahibi ve bütçe başlığın hemen altında (sahip isteği,
 * 7 Aralık 2026); altta sabit çubukta Mesaj at, izin verildiyse Ara ve WhatsApp.
 */
export default function TalepDetay() {
  const { no } = useLocalSearchParams<{ no: string }>();
  const { durum, istek } = useOturum();
  const [t, setT] = useState<Talep | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [alt, setAlt] = useState(0);
  const [sekme, setSekme] = useState<'aciklama' | 'teknik'>('aciklama');
  /** Fotoğraf tam ekran */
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
  const foto = g?.kasa.find((x) => x.foto)?.foto ?? g?.foto ?? null;
  const k = t.gorunum.katalog;
  const yayinda = t.status === 'PUBLISHED';
  const gun = Math.max(
    0,
    Math.ceil(((t.expiresAt ? new Date(t.expiresAt).getTime() : 0) - Date.now()) / 86_400_000),
  );
  const anaArac = [
    { label: 'Kategori', value: t.category.name },
    k.marka ? { label: 'Marka', value: k.marka } : null,
    k.seri ? { label: 'Model', value: k.seri } : null,
    ...f
      .filter((x) => x.step === 'ana_arac' && x.type !== 'catalog')
      .map((x) => {
        const v = deger(x, t.data.alanlar[x.key]);
        return v ? { label: etiket(x), value: v } : null;
      }),
  ].filter((x): x is { label: string; value: string } => x !== null);
  // Kriter satırları: kasa, motor, versiyon ve araç katalogdan okunur, seçilmemişse "Fark etmez" yazar (sahip isteği)
  const katalogda = f.some((x) => x.key === 'kasa');
  const satirlar = [
    ...(katalogda
      ? [
          { label: 'Kasa', value: g?.kasa.length ? g.kasa.map((x) => x.label).join(' veya ') : 'Fark etmez' },
          { label: 'Motor', value: g?.motor ?? 'Fark etmez' },
          { label: 'Versiyon', value: g?.paket.length ? g.paket.join(' veya ') : 'Fark etmez' },
          { label: 'Araç', value: g?.arac ?? 'Fark etmez' },
        ]
      : []),
    ...f
      .filter(
        (x) =>
          x.scope === 'alternatif' && x.key !== 'butce' && x.source !== 'katalog' && x.step === 'kriterler',
      )
      .map((x) => {
        const v = deger(x, a[x.key]);
        return v ? { label: etiket(x), value: v } : null;
      }),
  ].filter((x): x is { label: string; value: string } => x !== null);
  // Bütçe alternatife göre değişebilir: seçili alternatifin bütçesi (sahip isteği, 14 Aralık 2026)
  const butce = a.butce as { min?: number; max?: number } | undefined;
  const boya = t.data.alanlar.boya as { limit?: number; parts: Record<string, string> } | undefined;
  const islem = f.find((x) => x.key === 'islemKabul');
  const kabul = (t.data.alanlar.islemKabul as string[] | undefined) ?? [];
  const tramer = t.data.alanlar.tramer as number | undefined;
  const bolum = { ...kartStil, borderRadius: radii.kart, padding: 16, marginTop: 12 } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 8,
          paddingVertical: 6,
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
        <T style={{ fontSize: 15, fontWeight: '800' }}>Talep No {t.no}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {t.owner.isYou ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.owner.favori ? 'Favorilerden çıkar' : 'Favorilere ekle'}
              accessibilityState={{ selected: t.owner.favori }}
              onPress={favori}
              style={{
                width: 44,
                height: 44,
                borderRadius: butonOran(12),
                alignItems: 'center',
                justifyContent: 'center',
              }}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Paylaş"
            onPress={() =>
              Share.share({ message: `${t.baslik} · https://rengarenksite.com/talep/${t.no}` }).catch(
                () => undefined,
              )
            }
            style={{ height: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' }}
          >
            <T style={{ fontSize: 13, fontWeight: '700', color: colors.link }}>Paylaş</T>
          </Pressable>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        <Banner yer="talep_detay" style={{ marginBottom: 12 }} />
        <View style={{ flexDirection: 'row' }}>
          <T
            style={{
              backgroundColor: yayinda ? '#E7FAF0' : '#F3F5FA',
              color: yayinda ? '#11683F' : '#3A4052',
              fontSize: 12.5,
              fontWeight: '700',
              paddingVertical: 5,
              paddingHorizontal: 11,
              borderRadius: radii.etiket,
              overflow: 'hidden',
            }}
          >
            {yayinda
              ? `Yayında · ${gun} gün kaldı`
              : t.status === 'PASSIVE'
                ? 'Pasif'
                : t.status === 'COMPLETED'
                  ? 'Tamamlandı'
                  : 'Kapatıldı'}
          </T>
        </View>
        <T
          accessibilityRole="header"
          style={{ fontSize: 21, fontWeight: '800', lineHeight: 27, marginTop: 10 }}
        >
          {t.baslik}
        </T>
        <T style={{ fontSize: 13, color: colors.muted, marginTop: 6 }}>
          {[`Yayın ${uzunTarih(t.publishedAt)}`, [t.il, t.ilce].filter(Boolean).join(', ')]
            .filter(Boolean)
            .join(' · ')}
        </T>
        <SahipSeridi owner={t.owner} />
        {/* Alternatifler kartı talep sahibi kartının hemen altında (sahip isteği, 14 Aralık 2026; web ile aynı) */}
        <AlternatifKarti
          sayi={t.data.alternatifler.length}
          alt={alt}
          setAlt={setAlt}
          butce={t.takas ? takasButcesi(t.takas.nakit) : butceAraligi(butce?.min, butce?.max)}
          takasli={Boolean(t.takas)}
          satirlar={satirlar}
        />
        {foto ? (
          <Modal visible={buyuk} animationType="fade" onRequestClose={() => setBuyuk(false)} transparent>
            <View style={{ flex: 1, backgroundColor: 'rgba(14,17,26,0.96)' }}>
              {/* iOS'ta iki parmakla yakınlaştırılır; Android'de tam ekran sığdırır */}
              <ScrollView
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
              <T style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12, textAlign: 'center', padding: 16 }}>
                Temsilî fotoğraf; satıcının aracı değildir. {foto.caption.replace(' · temsilî görsel', '')}
              </T>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Kapat"
                onPress={() => setBuyuk(false)}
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
                <T style={{ color: '#FFFFFF', fontSize: 22, lineHeight: 24 }}>×</T>
              </Pressable>
            </View>
          </Modal>
        ) : null}
        {/* Fotoğraf kırpılmadan sığar (kenarlar bulanık kopyayla dolar), dokununca tam ekran büyür (sahip isteği) */}
        <View
          style={{
            marginTop: 12,
            aspectRatio: 16 / 9,
            borderRadius: kartOran(16),
            overflow: 'hidden',
            backgroundColor: '#DCE3F0',
            justifyContent: 'space-between',
          }}
        >
          {foto ? (
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel="Temsilî fotoğraf, büyütmek için dokun"
              onPress={() => setBuyuk(true)}
              style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
            >
              <Image
                source={{ uri: `${API}${foto.url}` }}
                style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.6 }}
                resizeMode="cover"
                blurRadius={18}
              />
              <Image
                source={{ uri: `${API}${foto.url}` }}
                style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
                resizeMode="contain"
              />
            </Pressable>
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
                katalogda ? `Versiyon: ${g?.paket.length ? g.paket.join(' ya da ') : 'fark etmez'}` : null,
              ]}
            />
          )}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 10 }}>
            <T
              style={{
                backgroundColor: colors.surface,
                fontSize: 11.5,
                fontWeight: '700',
                paddingVertical: 4,
                paddingHorizontal: 9,
                borderRadius: radii.etiket,
                overflow: 'hidden',
              }}
            >
              Temsili görsel
            </T>
            {t.data.alternatifler.length > 1 ? (
              <T
                style={{
                  backgroundColor: colors.surface,
                  fontSize: 11.5,
                  fontWeight: '700',
                  paddingVertical: 4,
                  paddingHorizontal: 9,
                  borderRadius: radii.etiket,
                  overflow: 'hidden',
                }}
              >{`Alternatif ${alt + 1}`}</T>
            ) : null}
          </View>
          {foto ? (
            <T
              style={{ fontSize: 10.5, color: '#FFFFFF', padding: 8, backgroundColor: 'rgba(30,35,51,0.45)' }}
            >
              {foto.caption}
            </T>
          ) : null}
        </View>

        <View style={bolum}>
          <T accessibilityRole="header" style={{ fontSize: 16.5, fontWeight: '800', marginBottom: 10 }}>
            Aranan araç
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {anaArac.map((x, i) => (
              <View
                key={x.label}
                style={{
                  width: '48.5%',
                  backgroundColor: TINTS[i % TINTS.length],
                  borderRadius: butonOran(12),
                  padding: 10,
                }}
              >
                <T style={{ fontSize: 12, fontWeight: '600', color: '#4A5064' }}>{x.label}</T>
                <T style={{ fontSize: 15.5, fontWeight: '800', marginTop: 2 }}>{x.value}</T>
              </View>
            ))}
          </View>
        </View>

        <View style={bolum}>
          {/* Açıklama ve teknik özellikler yan yana sekme (sahip isteği, 17 Kasım 2026; web ile aynı) */}
          <View
            accessibilityRole="tablist"
            accessibilityLabel="Talep ayrıntısı"
            style={{
              flexDirection: 'row',
              gap: 18,
              borderBottomWidth: 1,
              borderBottomColor: colors.line,
              marginBottom: 14,
            }}
          >
            {(
              [
                ['aciklama', 'Açıklama'],
                ['teknik', 'Teknik özellikler'],
              ] as const
            ).map(([s, ad]) => (
              <Pressable
                key={s}
                accessibilityRole="tab"
                accessibilityState={{ selected: sekme === s }}
                onPress={() => setSekme(s)}
                style={{
                  paddingTop: 4,
                  paddingBottom: 10,
                  paddingHorizontal: 2,
                  marginBottom: -1,
                  borderBottomWidth: 3,
                  borderBottomColor: sekme === s ? colors.blue : 'transparent',
                }}
              >
                <T
                  style={{ fontSize: 16, fontWeight: '800', color: sekme === s ? colors.ink : colors.muted }}
                >
                  {ad}
                </T>
              </Pressable>
            ))}
          </View>
          {sekme === 'aciklama' ? (
            // Biçimli açıklama; uzayabileceği için yükseklik sabit, fazlası kaydırılır
            <AciklamaGoster
              metin={(t.data.alanlar.aciklama as string | undefined) || 'Talep sahibi açıklama yazmadı.'}
              sabit
            />
          ) : (
            <TeknikTablo
              talepNo={t.no}
              motorlar={g?.motorlar ?? []}
              not={[
                t.data.alternatifler.length > 1 ? `Alternatif ${alt + 1}` : null,
                g?.kasa[0] ? `${g.kasa[0].label} kasa` : null,
                g?.paket.length ? g.paket.join(', ') : null,
                g?.arac ?? null,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          )}
        </View>

        {boya || islem ? (
          <View style={bolum}>
            <T accessibilityRole="header" style={{ fontSize: 16.5, fontWeight: '800', marginBottom: 8 }}>
              Boya, değişen ve hasar
            </T>
            {boya ? (
              <>
                <T style={{ fontSize: 13.5, color: '#3A4052', marginBottom: 10 }}>{boyaKabulMetni(boya)}</T>
                <View style={{ alignItems: 'center' }}>
                  <AracSemasi parts={boya.parts} width={260} />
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
                        <T style={{ fontSize: 13.5, fontWeight: '700' }}>{BOYA_AD[s.key]}</T>
                        <T style={{ fontSize: 12.5, color: colors.muted }}>
                          {p.length ? p.join(', ') : 'Hiçbir parça'}
                        </T>
                      </View>
                    </View>
                  );
                })}
              </>
            ) : null}
            {islem ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                {(islem.options ?? []).map((o) => {
                  const ok = kabul.includes(o.value);
                  return (
                    <T
                      key={o.value}
                      style={{
                        fontSize: 12.5,
                        fontWeight: '700',
                        paddingVertical: 4,
                        paddingHorizontal: 9,
                        borderRadius: radii.etiket,
                        overflow: 'hidden',
                        backgroundColor: ok ? '#E7FAF0' : '#FDECEC',
                        color: ok ? '#11683F' : '#A3271F',
                      }}
                    >
                      {o.label} · {ok ? 'kabul' : 'kabul etmiyor'}
                    </T>
                  );
                })}
              </View>
            ) : null}
            {f.some((x) => x.key === 'tramer') ? (
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  marginTop: 12,
                  paddingTop: 12,
                  borderTopWidth: 1,
                  borderTopColor: '#EEF0F5',
                }}
              >
                <T style={{ flex: 1, fontSize: 13.5, fontWeight: '600', color: '#3A4052' }}>
                  Tramer (hasar kaydı)
                </T>
                <T style={{ fontSize: 14.5, fontWeight: '800' }}>
                  {tramer === 0
                    ? 'Tramersiz'
                    : tramer !== undefined
                      ? `En fazla ${new Intl.NumberFormat('tr-TR').format(tramer)} TL`
                      : 'Belirtilmedi'}
                </T>
              </View>
            ) : null}
          </View>
        ) : null}

        {t.takas ? <TakasKarti k={t.takas} /> : null}
        {durum === 'uye' && !t.owner.isYou ? <GarajIletKutusu talepNo={t.no} yayinda={yayinda} /> : null}

        <View style={{ marginTop: 12, backgroundColor: '#FFF6DF', borderRadius: kartOran(16), padding: 14 }}>
          <T style={{ fontSize: 14.5, fontWeight: '800', color: '#5C3F00', marginBottom: 4 }}>
            Güvenliğiniz için
          </T>
          <T style={{ fontSize: 13, lineHeight: 20, color: '#4A3500' }}>
            Aracı görmeden kapora ödemeyin; ödemeyi noterde Güvenli Ödeme Sistemi ile yapın.
          </T>
        </View>
        {t.schema.rules.legalNotice ? (
          <T style={{ marginTop: 12, fontSize: 12.5, color: '#3A4052', lineHeight: 18 }}>
            {t.schema.rules.legalNotice}
          </T>
        ) : null}
        {t.owner.isYou ? null : (
          <T
            accessibilityRole="button"
            onPress={() => (durum === 'uye' ? setSikayet(true) : router.push('/giris'))}
            style={{ marginTop: 14, fontSize: 13.5, fontWeight: '600', color: '#5A6073', paddingVertical: 6 }}
          >
            Bu talebi şikayet et
          </T>
        )}
      </ScrollView>
      <Sikayet acik={sikayet} hedef="talep" id={String(t.no)} kapat={() => setSikayet(false)} />

      <View
        style={{
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          padding: 12,
          paddingHorizontal: 16,
          gap: 8,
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
              paddingVertical: 14,
              alignItems: 'center',
            }}
          >
            <T style={{ fontSize: 15, fontWeight: '800' }}>Bu senin talebin · Taleplerim</T>
          </Pressable>
        ) : (
          <>
            <T style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>
              {yayinda
                ? 'Bu talebe yalnızca bir ilk mesaj atabilirsiniz.'
                : 'Talep yayında değil; satıcılar yazamaz.'}
              {yayinda && mesaj?.gunluk && !mesaj.yazildi
                ? ` Bugün kalan hakkın: ${mesaj.gunluk.kalan} / ${mesaj.gunluk.toplam}`
                : ''}
            </T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                accessibilityRole="button"
                disabled={durum === 'uye' && !yayinda && !mesaj?.yazildi}
                onPress={() => {
                  if (durum !== 'uye') router.push('/giris');
                  else if (mesaj?.yazildi) router.push(`/sohbet/${mesaj.yazildi}`);
                  else setPencere(true);
                }}
                style={{
                  flex: 2,
                  backgroundColor: colors.blue,
                  borderRadius: radii.buton,
                  paddingVertical: 14,
                  alignItems: 'center',
                  opacity: durum === 'uye' && !yayinda && !mesaj?.yazildi ? 0.55 : 1,
                }}
              >
                <T style={{ color: colors.onBlue, fontSize: 15.5, fontWeight: '800' }}>
                  {mesaj?.yazildi ? 'Sohbete git' : 'Mesaj at'}
                </T>
              </Pressable>
              {yayinda && (t.owner.phone || t.owner.phoneHidden) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.owner.phone ? 'Ara' : 'Aramak için giriş yap'}
                  onPress={() =>
                    t.owner.phone ? Linking.openURL(`tel:${t.owner.phone}`) : router.push('/giris')
                  }
                  style={{
                    flex: 1,
                    borderWidth: 1.5,
                    borderColor: '#25A35A',
                    borderRadius: radii.buton,
                    paddingVertical: 13,
                    alignItems: 'center',
                  }}
                >
                  <T style={{ fontSize: 14.5, fontWeight: '700', color: '#11683F' }}>Ara</T>
                </Pressable>
              ) : null}
              {yayinda && t.owner.whatsapp && t.owner.phone ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="WhatsApp'tan yaz"
                  onPress={() => Linking.openURL(`https://wa.me/${t.owner.phone?.replace(/\D/g, '')}`)}
                  style={{
                    flex: 1,
                    backgroundColor: '#E7FAF0',
                    borderRadius: radii.buton,
                    paddingVertical: 14,
                    alignItems: 'center',
                  }}
                >
                  <T style={{ fontSize: 14.5, fontWeight: '700', color: '#11683F' }}>WhatsApp</T>
                </Pressable>
              ) : null}
            </View>
            {yayinda && t.owner.aramaSaati?.simdiGizli ? (
              <T style={{ textAlign: 'center', fontSize: 12.5, color: colors.muted, lineHeight: 18 }}>
                Telefon ve WhatsApp {saatYaz(t.owner.aramaSaati.bas)}–
                {t.owner.aramaSaati.bit === 24 ? '24.00' : saatYaz(t.owner.aramaSaati.bit)} arasında görünür.
                Mesaj her zaman açık.
              </T>
            ) : null}
          </>
        )}
      </View>
      {t ? (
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
      ) : null}
    </SafeAreaView>
  );
}

/** "Kasım 2025'ten beri üye" */
function uyelik(iso: string) {
  const d = new Date(iso);
  const ay = new Intl.DateTimeFormat('tr-TR', { month: 'long', timeZone: 'Europe/Istanbul' }).format(d);
  const yil = new Intl.DateTimeFormat('tr-TR', { year: 'numeric', timeZone: 'Europe/Istanbul' }).format(d);
  return `${ekle(`${ay} ${yil}`, 'ayrilma')} beri üye`;
}

/**
 * İlan sahibi kartı (sahip isteği, 7 Aralık 2026: "ilan açanın bilgileri çok altta kalıyor"): fotoğrafın üstünde,
 * başlığın hemen altında; galeri adına talepte dokununca galeri profili açılır. Altında alternatifler kartı (bütçe ile).
 * Mesaj ve arama alttaki sabit çubukta.
 */
function SahipSeridi({ owner }: { owner: Talep['owner'] }) {
  const galeri = owner.galeri ?? null;
  const alt = [
    galeri ? 'Galeri' : 'Telefon numarası doğrulandı',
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
        ...kartStil,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: kartOran(14),
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: '#EEF3FF',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T style={{ fontWeight: '800', color: colors.link }}>{basHarf(owner.name)}</T>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ fontSize: 12, color: colors.muted }}>Talep sahibi</T>
        <T numberOfLines={1} style={{ fontSize: 15.5, fontWeight: '800' }}>
          {owner.name}
        </T>
        <T numberOfLines={1} style={{ fontSize: 12.5, color: '#11683F', fontWeight: '600', marginTop: 1 }}>
          {galeri ? '' : '✓ '}
          {alt}
        </T>
      </View>
      {owner.isYou ? (
        <Etiket bg="#EEF3FF" renk={colors.link} yazi="Senin talebin" />
      ) : galeri ? (
        <T style={{ fontSize: 13, fontWeight: '700', color: colors.link }}>Profil ›</T>
      ) : null}
    </Pressable>
  );
}

/**
 * Alternatifler kartı (sahip isteği, 14 Aralık 2026; web ile aynı): talep sahibi kartının altında, aynı kart
 * görünümünde. Alternatif seçimi, seçili alternatifin bütçesi ("En çok" yazılmaz; garajdan takasta "Takas aracı +
 * nakit") ve kriterleri. Seçim fotoğrafı ve teknik sekmeyi de değiştirir.
 */
function AlternatifKarti({
  sayi,
  alt,
  setAlt,
  butce,
  takasli,
  satirlar,
}: {
  sayi: number;
  alt: number;
  setAlt: (i: number) => void;
  butce: string;
  takasli: boolean;
  satirlar: { label: string; value: string }[];
}) {
  const cok = sayi > 1;
  return (
    <View
      style={{
        ...kartStil,
        marginTop: 10,
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: kartOran(14),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <T accessibilityRole="header" style={{ fontSize: 15.5, fontWeight: '800' }}>
          {cok ? 'Alternatifler' : 'Aradığı araç'}
        </T>
        {cok ? (
          <T style={{ fontSize: 12.5, color: colors.muted, fontWeight: '600' }}>{sayi} alternatif</T>
        ) : null}
      </View>
      {cok ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 10 }}
          contentContainerStyle={{
            flexGrow: 1,
            gap: 4,
            padding: 4,
            borderRadius: butonOran(14),
            backgroundColor: '#ECEEF4',
          }}
        >
          {Array.from({ length: sayi }, (_, i) => {
            const on = alt === i;
            return (
              <Pressable
                // biome-ignore lint/suspicious/noArrayIndexKey: alternatiflerin kimliği sırasıdır
                key={i}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setAlt(i)}
                style={{
                  flexGrow: 1,
                  alignItems: 'center',
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: butonOran(10),
                  backgroundColor: on ? colors.surface : 'transparent',
                }}
              >
                <T style={{ fontSize: 13.5, fontWeight: '700', color: on ? colors.link : colors.muted }}>
                  {`Alternatif ${i + 1}`}
                </T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {butce ? (
        <View
          accessible
          accessibilityLabel={`Bütçe ${butce}${takasli ? ', takaslı' : ''}`}
          style={{
            gap: 4,
            marginTop: 10,
            paddingVertical: 10,
            paddingHorizontal: 12,
            borderRadius: kartOran(12),
            backgroundColor: '#EEF3FF',
            borderWidth: 1,
            borderColor: '#D3DEFF',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T style={{ fontSize: 13.5, fontWeight: '700', color: '#3A4052' }}>Bütçe</T>
            {takasli ? <Etiket bg="#FFEEF6" renk="#A3236A" yazi="Takaslı" /> : null}
          </View>
          <T style={{ fontSize: 19, fontWeight: '800', color: colors.link }}>{butce}</T>
        </View>
      ) : null}
      {satirlar.length ? (
        <View style={{ marginTop: 6 }}>
          {satirlar.map((r, i) => (
            <View
              key={r.label}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: 12,
                paddingVertical: 10,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: '#EEF0F5',
              }}
            >
              <T style={{ fontSize: 13.5, color: colors.muted }}>{r.label}</T>
              <T style={{ flex: 1, fontSize: 13.5, fontWeight: '700', textAlign: 'right' }}>{r.value}</T>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
