import {
  butonOran,
  colors,
  type Damage,
  kartOran,
  PAINT_PARTS,
  PAINT_STATES,
  radii,
} from '@rengarenk/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentProps, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FotoGalerisi, useEkspertiz } from '../../components/foto';
import { AracCizim, Etiket } from '../../components/garaj';
import { Ikon } from '../../components/ikon';
import { T } from '../../components/t';
import { AracSemasi, binlik } from '../../components/talep/ortak';
import { TeknikTablo } from '../../components/teknik-tablo';
import { IstekHatasi, useOturum } from '../../lib/oturum';

type Motorlar = ComponentProps<typeof TeknikTablo>['motorlar'];

interface Sayfa {
  id: string;
  rol: 'sahip' | 'alici' | 'takas';
  ad: string;
  kisaAd: string;
  katalog: { marka: string | null; seri: string | null; model: string | null; paket: string | null };
  kategori: { slug: string; ad: string };
  yil: number;
  km: number;
  yakit: string | null;
  vites: string | null;
  renk: string | null;
  il: string | null;
  ilce: string | null;
  ozet: string;
  dogrulandi: boolean;
  satista: boolean;
  durum: 'AKTIF' | 'BEKLEMEDE' | 'CIKARILDI' | null;
  dogrulama: 'TASLAK' | 'BEKLIYOR' | 'DOGRULANDI' | 'REDDEDILDI' | null;
  dogrulamaAd: string | null;
  fotolar: string[];
  ekspertiz: { ad: string; tarih: string | null; url: string } | null;
  hasar: Damage;
  aciklama: string | null;
  fiyat: number | null;
  talepNo: number | null;
  hatirlatmalar: {
    tur: string;
    ad: string;
    tarih: string | null;
    yazi: string | null;
    kalan: number | null;
  }[];
  teknik: Motorlar;
}

const DURUM_AD: Record<string, string> = {
  orijinal: 'Orijinal',
  lokal: 'Lokal boyalı',
  boya: 'Boyalı',
  degisen: 'Değişen',
};
const tarihYaz = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
const kart = {
  get backgroundColor() {
    return colors.surface;
  },
  borderWidth: 1,
  get borderColor() {
    return colors.line;
  },
  get borderRadius() {
    return kartOran(16);
  },
  padding: 14,
  marginTop: 10,
  marginHorizontal: 12,
} as const;

function Baslik({ yazi }: { yazi: string }) {
  return (
    <T accessibilityRole="header" style={{ fontSize: 14, fontWeight: '600', marginBottom: 10 }}>
      {yazi}
    </T>
  );
}

/**
 * Garaj aracının sayfası (sahip isteği, 7 Aralık 2026; Karar 60–62; web `/garaj-araci/[id]` ile aynı): sahibi, aracın
 * iletildiği alıcı ve araç takasa konduysa talebi gören kişi açar. Fotoğraflar çerçeveye kırpılmadan oturur ve uygulama
 * içinde büyür; teknik özellikler ve donanım katalogdan, boya ve hasar salt okunur. Plaka hiçbir yerde yazmaz.
 */
export default function GarajAraciEkrani() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { durum, istek } = useOturum();
  const [a, setA] = useState<Sayfa | null>(null);
  const [yok, setYok] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const ekspertiz = useEkspertiz();

  useEffect(() => {
    if (durum === 'misafir') router.replace('/giris');
    if (durum !== 'uye') return;
    istek<Sayfa>(`/garaj/${id}/sayfa`)
      .then(setA)
      .catch((e: Error) => {
        if (e instanceof IstekHatasi && e.status === 404) setYok(true);
        else setHata(e.message);
      });
  }, [durum, id, istek]);

  const geri = () => (router.canGoBack() ? router.back() : router.replace('/'));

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
          onPress={geri}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ikon d="geri" />
        </Pressable>
        <T numberOfLines={1} accessibilityRole="header" style={{ flex: 1, fontSize: 14, fontWeight: '600' }}>
          {a?.kisaAd ?? 'Garaj aracı'}
        </T>
      </View>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ paddingBottom: 28 }}
      >
        {yok ? (
          <View style={{ ...kart, marginTop: 16, alignItems: 'center', padding: 20 }}>
            <T style={{ fontSize: 15, fontWeight: '600' }}>Araç bulunamadı</T>
            <T style={{ marginTop: 6, fontSize: 12.5, color: colors.muted, textAlign: 'center' }}>
              Bu araç garajdan çıkarılmış ya da size gösterilemiyor.
            </T>
            <T
              accessibilityRole="link"
              onPress={geri}
              style={{ marginTop: 12, fontSize: 13, fontWeight: '500', color: colors.link }}
            >
              Geri dön
            </T>
          </View>
        ) : hata ? (
          <T accessibilityRole="alert" style={{ margin: 16, color: '#B42318' }}>
            {hata}
          </T>
        ) : !a ? (
          <T style={{ margin: 16, color: colors.muted }}>Yükleniyor…</T>
        ) : (
          <Icerik a={a} ekspertizAc={ekspertiz.ac} />
        )}
      </ScrollView>
      {ekspertiz.goruntuleyici}
    </SafeAreaView>
  );
}

function Icerik({ a, ekspertizAc }: { a: Sayfa; ekspertizAc: (url: string) => void }) {
  const h = a.hasar;
  const parcalar = (h.parcalar ?? {}) as Record<string, string | undefined>;
  const durumlar = PAINT_STATES.filter((s) => s.key !== 'orijinal').map((s) => ({
    ...s,
    sayi: Object.values(parcalar).filter((x) => x === s.key).length,
  }));
  const isaretler: [string, string, boolean][] = [
    ['Tramer kaydı', h.tramer ? `${binlik(h.tramer)} TL` : 'Yok', !h.tramer],
    ['Şasi işlemi', h.sasiIslem ? 'Var' : 'Yok', !h.sasiIslem],
    ['Podye işlemi', h.podyeIslem ? 'Var' : 'Yok', !h.podyeIslem],
    ['Hava yastığı açıldı', h.airbagAcildi ? 'Evet' : 'Hayır', !h.airbagAcildi],
    ['Ağır hasar kaydı', h.agirHasar ? 'Var' : 'Yok', !h.agirHasar],
  ];
  const bilgiler = (
    [
      ['Marka', a.katalog.marka],
      ['Seri', a.katalog.seri],
      ['Model', a.katalog.model],
      ['Paket', a.katalog.paket],
      ['Model yılı', String(a.yil)],
      ['Kilometre', `${binlik(a.km)} km`],
      ['Yakıt', a.yakit],
      ['Vites', a.vites],
      ['Renk', a.renk],
      ['Kategori', a.kategori.ad],
      ['Bulunduğu yer', [a.il, a.ilce].filter(Boolean).join(', ') || null],
    ] as [string, string | null][]
  ).filter((x): x is [string, string] => Boolean(x[1]));
  const cipler = [String(a.yil), `${binlik(a.km)} km`, a.yakit, a.vites, a.renk, a.il].filter(
    (x): x is string => Boolean(x),
  );
  const hatirlatmalar = a.rol === 'sahip' ? a.hatirlatmalar.filter((x) => x.tarih) : [];

  return (
    <>
      {a.fotolar.length ? (
        <FotoGalerisi
          fotolar={a.fotolar}
          etiket={a.ad}
          ust={a.dogrulandi ? <Etiket bg="#E7FAF0" renk="#11683F" yazi="✓ e-Devlet ile doğrulandı" /> : null}
        />
      ) : (
        <View
          style={{
            aspectRatio: 4 / 3,
            backgroundColor: '#DCE3F0',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AracCizim g={140} />
          <T style={{ marginTop: 12, fontSize: 12, color: colors.muted }}>Fotoğraf eklenmemiş</T>
        </View>
      )}

      <View
        style={{
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          paddingVertical: 14,
          paddingHorizontal: 16,
        }}
      >
        <T style={{ fontSize: 12, color: colors.muted }}>
          {a.rol === 'sahip'
            ? 'Garajınızdaki araç · yalnızca siz ve ilettiğiniz kişiler görür'
            : a.rol === 'alici'
              ? 'Bireysel satıcının garajından size iletilen araç'
              : 'Talep sahibinin takasa verdiği araç'}
        </T>
        <T style={{ marginTop: 4, fontSize: 16.5, fontWeight: '700', lineHeight: 21.5 }}>{a.ad}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {a.dogrulandi ? <Etiket bg="#E7FAF0" renk="#11683F" yazi="✓ e-Devlet ile doğrulandı" /> : null}
          {a.rol === 'sahip' && a.dogrulama && a.dogrulama !== 'DOGRULANDI' && a.dogrulamaAd ? (
            <Etiket bg="#FFF6DF" renk="#8A5A00" yazi={a.dogrulamaAd} />
          ) : null}
          {a.rol === 'sahip' && a.durum === 'BEKLEMEDE' ? (
            <Etiket bg="#EEF0F5" renk="#3A4052" yazi="Beklemede" />
          ) : null}
          {!a.satista && a.rol !== 'sahip' ? (
            <Etiket bg="#1E2333" renk="#FFFFFF" yazi="Bu araç artık satışta değil" />
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {cipler.map((c) => (
            <T
              key={c}
              style={{
                fontSize: 12,
                fontWeight: '500',
                paddingVertical: 4,
                paddingHorizontal: 10,
                borderRadius: radii.etiket,
                overflow: 'hidden',
                backgroundColor: colors.background,
                color: '#3A4052',
              }}
            >
              {c}
            </T>
          ))}
        </View>
        {a.fiyat ? (
          <View style={{ marginTop: 12 }}>
            <T style={{ fontSize: 18, fontWeight: '700', color: colors.link }}>{binlik(a.fiyat)} TL</T>
            <T style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>
              {a.rol === 'sahip'
                ? 'Beklediğiniz fiyat · yalnızca siz görürsünüz'
                : 'Satıcının beklediği fiyat'}
            </T>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {a.rol === 'sahip' ? (
            <Dugme yazi="Düzenle" birincil onPress={() => router.push(`/garaj/ekle?id=${a.id}`)} />
          ) : a.talepNo ? (
            <Dugme yazi="Talebe dön" birincil onPress={() => router.push(`/talep/${a.talepNo}`)} />
          ) : null}
          {a.rol === 'sahip' ? <Dugme yazi="Garajım" onPress={() => router.push('/garaj')} /> : null}
          {a.rol === 'alici' ? <Dugme yazi="Mesajlar" onPress={() => router.push('/mesajlar')} /> : null}
        </View>
      </View>

      <View style={{ ...kart, padding: 0, overflow: 'hidden' }}>
        <T
          style={{ paddingTop: 14, paddingHorizontal: 14, paddingBottom: 6, fontSize: 14, fontWeight: '600' }}
        >
          Araç bilgileri
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {bilgiler.map(([k, v]) => (
            <View
              key={k}
              style={{
                width: '50%',
                paddingVertical: 9,
                paddingHorizontal: 14,
                borderTopWidth: 1,
                borderTopColor: '#EEF0F5',
              }}
            >
              <T style={{ fontSize: 11.5, color: colors.muted }}>{k}</T>
              <T style={{ marginTop: 2, fontSize: 12.5, fontWeight: '500' }}>{v}</T>
            </View>
          ))}
        </View>
      </View>

      <View style={kart}>
        <Baslik yazi="Teknik özellikler ve donanım" />
        <TeknikTablo
          motorlar={a.teknik}
          not={[a.katalog.model, a.katalog.paket ? `${a.katalog.paket} paketi` : null, String(a.yil)]
            .filter(Boolean)
            .join(' · ')}
        />
        <T style={{ marginTop: 10, fontSize: 11.5, color: colors.muted, lineHeight: 16 }}>
          Değerler katalogdaki Türkiye'de satılan sürümlerden gelir; aracın kendi donanımı farklı olabilir.
        </T>
      </View>

      <View style={kart}>
        <Baslik yazi="Boya, değişen ve hasar" />
        <View style={{ gap: 12 }}>
          <AracSemasi parts={parcalar} width={260} lejant />
          <View style={{ flex: 1, gap: 6 }}>
            {durumlar.map((d) => (
              <View key={d.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View
                  style={{ width: 12, height: 12, borderRadius: butonOran(4), backgroundColor: d.renk }}
                />
                <T style={{ fontSize: 12, fontWeight: '500' }}>
                  {DURUM_AD[d.key]} · {d.sayi ? `${d.sayi} parça` : 'yok'}
                </T>
              </View>
            ))}
            {PAINT_PARTS.filter((p) => parcalar[p.key] && parcalar[p.key] !== 'orijinal').map((p) => (
              <View key={p.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
                <T style={{ fontSize: 12, color: '#3A4052', flexShrink: 1 }}>{p.ad}</T>
                <T style={{ fontSize: 12, fontWeight: '500' }}>{DURUM_AD[parcalar[p.key] as string]}</T>
              </View>
            ))}
          </View>
        </View>
        <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: '#EEF0F5' }}>
          {isaretler.map(([k, v, iyi]) => (
            <View
              key={k}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: 8,
                borderBottomWidth: 1,
                borderBottomColor: '#EEF0F5',
              }}
            >
              <T style={{ fontSize: 12.5, color: '#3A4052' }}>{k}</T>
              <T style={{ fontSize: 12.5, fontWeight: '500', color: iyi ? '#11683F' : '#B42318' }}>{v}</T>
            </View>
          ))}
        </View>
        <T style={{ marginTop: 10, fontSize: 11.5, color: colors.muted, lineHeight: 16 }}>
          Boya, değişen ve hasar bilgileri araç sahibinin beyanıdır; ekspertiz raporuyla karşılaştırmanızı
          öneririz.
        </T>
      </View>

      {a.aciklama ? (
        <View style={kart}>
          <Baslik yazi={a.rol === 'sahip' ? 'Araç hakkında notunuz' : 'Satıcının notu'} />
          <T style={{ fontSize: 13, lineHeight: 19.5, color: '#3A4052' }}>{a.aciklama}</T>
        </View>
      ) : null}

      <View style={kart}>
        <Baslik yazi="Ekspertiz raporu" />
        {a.ekspertiz ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ekspertiz raporunu aç"
            onPress={() => a.ekspertiz && ekspertizAc(a.ekspertiz.url)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 12,
              borderRadius: butonOran(12),
              backgroundColor: colors.background,
            }}
          >
            <T style={{ fontSize: 12.5, fontWeight: '500', flexShrink: 1 }}>
              Ekspertiz raporu{a.ekspertiz.tarih ? ` · ${tarihYaz(a.ekspertiz.tarih)}` : ''}
            </T>
            <T style={{ fontSize: 12.5, fontWeight: '500', color: colors.link }}>Aç</T>
          </Pressable>
        ) : (
          <T style={{ fontSize: 12.5, color: colors.muted }}>Ekspertiz raporu eklenmemiş.</T>
        )}
      </View>

      {hatirlatmalar.length ? (
        <View style={kart}>
          <Baslik yazi="Hatırlatmalar" />
          {hatirlatmalar.map((x) => (
            <View
              key={x.tur}
              style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, gap: 8 }}
            >
              <T style={{ fontSize: 12.5, color: colors.muted }}>{x.ad}</T>
              <T
                style={{
                  fontSize: 12.5,
                  fontWeight: '500',
                  color: x.kalan !== null && x.kalan <= 30 ? '#B42318' : undefined,
                }}
              >
                {x.yazi}
              </T>
            </View>
          ))}
        </View>
      ) : null}

      <T style={{ marginTop: 12, marginHorizontal: 16, fontSize: 11.5, color: colors.muted, lineHeight: 16 }}>
        Plaka ve ruhsat bilgisi paylaşılmaz. Araç e-Devlet ile doğrulandıysa EİDS'den yetki doğrulaması
        yapılmıştır.
      </T>
    </>
  );
}

function Dugme({ yazi, onPress, birincil }: { yazi: string; onPress: () => void; birincil?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: butonOran(12),
        backgroundColor: birincil ? colors.blue : colors.surface,
        borderWidth: birincil ? 0 : 1,
        borderColor: colors.line,
      }}
    >
      <T style={{ fontSize: 13.5, fontWeight: '500', color: birincil ? colors.onBlue : colors.ink }}>
        {yazi}
      </T>
    </Pressable>
  );
}
