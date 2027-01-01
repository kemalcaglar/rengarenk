import { butonOran, colors, kartOran, radii } from '@rengarenk/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BosDurum } from '../../components/bos-durum';
import { PuanVer } from '../../components/puan-ver';
import { T } from '../../components/t';
import { useCanli } from '../../lib/canli';
import { useOturum } from '../../lib/oturum';

interface Satir {
  id: string;
  taraf: 'alici' | 'satici';
  ad: string;
  bas: string;
  galeri: boolean;
  talep: { no: number; baslik: string } | null;
  arac: { no: number; ad: string } | null;
  son: string;
  zaman: string;
  durum: 'WAITING' | 'OPEN' | 'DECLINED';
  ilkMesaj: boolean;
  bekliyor: boolean;
  uyari: boolean;
  numara: boolean;
  rozetler: { key: 'onay' | 'hizli' | 'guven' }[];
  okunmamis: number;
}

const AV = ['#FFF6DF', '#EEF3FF', '#FFEEF6', '#E7FAF0', '#F3EFFF'];
const R = {
  ilk: { ad: 'İlk mesaj', bg: '#EEF3FF', renk: '#2450C8' },
  bireysel: { ad: 'Bireysel', bg: '#F3F5FA', renk: '#3A4052' },
  galeri: { ad: 'Galeri', bg: '#FFF6DF', renk: '#7A5200' },
  numara: { ad: 'Numaranız paylaşıldı', bg: '#E7FAF0', renk: '#11683F' },
  uyari: { ad: 'Güvenlik uyarısı', bg: '#FFEEEE', renk: '#A11B1B' },
  bekliyor: { ad: 'Yanıt bekleniyor', bg: '#FFF6DF', renk: '#7A5300' },
  kapandi: { ad: 'Kapandı', bg: '#F3F5FA', renk: '#5A6073' },
  hizli: { ad: '⚡ Hızlı yanıt', bg: '#FFF6DF', renk: '#7A5200' },
  guven: { ad: '★ Güvenilir satıcı', bg: '#FFF6DF', renk: '#7A5200' },
};

const zamanYaz = (iso: string) => {
  const d = new Date(iso);
  const gun = (x: Date) => x.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
  if (gun(d) === gun(new Date())) {
    return d.toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' });
  }
  if (gun(d) === gun(new Date(Date.now() - 86_400_000))) return 'Dün';
  return d.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', weekday: 'short' });
};

/**
 * Mesajlar (tasarım: MesajlarMobil.dc.html): sohbetler talebe göre gruplanır; okunmamış sayısı, rozetler, süzgeçler
 * (Tümü, Okunmamış, talep başına, Arşiv). Yeni mesaj WebSocket ile gelir. Puan verme kartı yıldız ve rozetlerle
 * (Karar 55) gelecek.
 */
export default function Mesajlar() {
  const { durum, istek } = useOturum();
  const [liste, setListe] = useState<Satir[] | null>(null);
  const [filtre, setFiltre] = useState('hepsi');
  // Yıldız verilmemiş uygun sohbet: "… puan ver" kartı (Karar 55)
  const [bekleyen, setBekleyen] = useState<{
    sohbet: string;
    ad: string;
    talep: string | null;
    temsilci: string | null;
  } | null>(null);
  const [puanAcik, setPuanAcik] = useState(false);
  // Destek talebi varsa listenin başında sabit "Rengarenk Destek" satırı (Karar 54)
  const [destek, setDestek] = useState<{
    no: number;
    ozet: string;
    okunmamis: boolean;
    durumAd: string;
  } | null>(null);

  const yukle = useCallback(() => {
    istek<Satir[]>('/conversations')
      .then(setListe)
      .catch(() => setListe([]));
    istek<typeof bekleyen>('/ratings/pending')
      .then(setBekleyen)
      .catch(() => setBekleyen(null));
    istek<{ no: number; ozet: string; okunmamis: boolean; durumAd: string }[]>('/support/tickets')
      .then((l) => setDestek(l[0] ?? null))
      .catch(() => setDestek(null));
  }, [istek]);
  useFocusEffect(
    useCallback(() => {
      if (durum === 'uye') yukle();
    }, [durum, yukle]),
  );
  useCanli((o) => {
    if (o.tip === 'sohbet') yukle();
  });

  const grupAnahtar = (m: Satir) => (m.talep ? `t${m.talep.no}` : m.arac ? `a${m.arac.no}` : m.id);
  const talepler = [
    ...new Map(
      (liste ?? [])
        .filter((m) => m.talep && m.taraf === 'alici')
        .map((m) => [grupAnahtar(m), m.talep?.baslik ?? '']),
    ),
  ];
  const F: [string, string][] = [
    ['hepsi', 'Tümü'],
    ['okunmamis', 'Okunmamış'],
    ...talepler.map(([k, ad]) => [k, ad.length > 22 ? `${ad.slice(0, 22)}…` : ad] as [string, string]),
    ['arsiv', 'Arşiv'],
  ];
  const gorunen = (liste ?? []).filter((m) =>
    filtre === 'hepsi'
      ? m.durum !== 'DECLINED'
      : filtre === 'okunmamis'
        ? m.okunmamis > 0
        : filtre === 'arsiv'
          ? m.durum === 'DECLINED'
          : grupAnahtar(m) === filtre,
  );
  const gruplar = [...new Set(gorunen.map(grupAnahtar))].map((k) => {
    const satirlar = gorunen.filter((m) => grupAnahtar(m) === k);
    const ilk = satirlar[0] as Satir;
    const tumu = (liste ?? []).filter((m) => grupAnahtar(m) === k).length;
    return {
      k,
      ad: ilk.talep?.baslik ?? ilk.arac?.ad ?? '',
      ozet:
        ilk.taraf === 'alici'
          ? ilk.talep
            ? `${tumu} satıcı yazdı`
            : 'Galeriye yazdınız'
          : 'Sizin yazdığınız',
      satirlar,
    };
  });
  const okunmamis = (liste ?? []).reduce((t, m) => t + m.okunmamis, 0);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={['top']}>
      <View
        style={{
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          paddingTop: 12,
          paddingHorizontal: 16,
          paddingBottom: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T accessibilityRole="header" style={{ fontSize: 18, fontWeight: '700' }}>
            Mesajlar
          </T>
          <T style={{ fontSize: 12, fontWeight: '500', color: colors.muted }}>{okunmamis} okunmamış</T>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, marginTop: 10 }}
        >
          {F.map(([k, ad]) => {
            const on = k === filtre;
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setFiltre(k)}
                style={{
                  borderWidth: 1,
                  borderColor: on ? colors.ink : '#D5DAE5',
                  backgroundColor: on ? colors.ink : colors.surface,
                  borderRadius: radii.etiket,
                  paddingVertical: 8,
                  paddingHorizontal: 13,
                }}
              >
                <T style={{ fontSize: 12.5, fontWeight: '500', color: on ? '#FFFFFF' : colors.ink }}>{ad}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ paddingTop: 10, paddingHorizontal: 12, paddingBottom: 24 }}
      >
        {destek ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/destek/${destek.no}`)}
            style={{
              flexDirection: 'row',
              gap: 12,
              alignItems: 'center',
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: kartOran(16),
              padding: 12,
              marginBottom: 6,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: '#E7FAF0',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T style={{ fontSize: 13, fontWeight: '500', color: '#11683F' }}>RD</T>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <T style={{ fontSize: 14, fontWeight: destek.okunmamis ? '700' : '600' }}>
                  Rengarenksite Destek
                </T>
                <T style={{ fontSize: 12, color: colors.muted }}>{destek.durumAd}</T>
              </View>
              <T numberOfLines={1} style={{ fontSize: 12.5, color: '#3A4052', marginTop: 2 }}>
                {destek.okunmamis ? 'Yeni yanıt · ' : ''}
                {destek.ozet}
              </T>
            </View>
          </Pressable>
        ) : null}
        {liste && !gruplar.length && !destek ? (
          <BosDurum
            baslik={liste.length ? 'Bu süzgeçte sohbet yok' : 'Henüz mesajınız yok'}
            metin="Talebinize satıcılar yazdığında sohbetler burada görünür."
          />
        ) : null}
        {gruplar.map((g) => (
          <View key={g.k}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 10,
                marginHorizontal: 4,
                marginBottom: 8,
                gap: 8,
              }}
            >
              <T
                accessibilityRole="header"
                numberOfLines={1}
                style={{ flex: 1, fontSize: 12.5, fontWeight: '500' }}
              >
                {g.ad}
              </T>
              <T style={{ fontSize: 12, color: colors.muted }}>{g.ozet}</T>
            </View>
            <View
              style={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: kartOran(16),
                overflow: 'hidden',
              }}
            >
              {g.satirlar.map((m, i) => {
                const yeni = m.okunmamis > 0;
                const rozetler = [
                  m.ilkMesaj && m.taraf === 'alici' && m.bekliyor ? R.ilk : null,
                  m.taraf === 'alici' ? (m.galeri ? R.galeri : R.bireysel) : null,
                  m.numara && m.taraf === 'alici' ? R.numara : null,
                  m.rozetler?.some((r) => r.key === 'hizli') ? R.hizli : null,
                  m.rozetler?.some((r) => r.key === 'guven') ? R.guven : null,
                  m.uyari ? R.uyari : null,
                  m.bekliyor && m.taraf === 'satici' ? R.bekliyor : null,
                  m.durum === 'DECLINED' ? R.kapandi : null,
                ].filter((x): x is (typeof R)[keyof typeof R] => Boolean(x));
                return (
                  <Pressable
                    key={m.id}
                    accessibilityRole="link"
                    onPress={() => router.push(`/sohbet/${m.id}`)}
                    style={{
                      flexDirection: 'row',
                      gap: 12,
                      paddingVertical: 12,
                      paddingHorizontal: 14,
                      borderBottomWidth: 1,
                      borderBottomColor: '#EEF0F5',
                      backgroundColor: yeni ? '#F8FAFF' : colors.surface,
                    }}
                  >
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        backgroundColor: AV[i % AV.length],
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <T style={{ fontSize: 12.5, fontWeight: '500' }}>{m.bas}</T>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                        <T
                          numberOfLines={1}
                          style={{ flex: 1, fontSize: 13.5, fontWeight: yeni ? '600' : '500' }}
                        >
                          {m.ad}
                        </T>
                        <T style={{ fontSize: 11.5, color: colors.muted }}>{zamanYaz(m.zaman)}</T>
                      </View>
                      {rozetler.length ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
                          {rozetler.map((r) => (
                            <T
                              key={r.ad}
                              style={{
                                fontSize: 10.5,
                                fontWeight: '500',
                                paddingVertical: 2,
                                paddingHorizontal: 7,
                                borderRadius: radii.etiket,
                                overflow: 'hidden',
                                backgroundColor: r.bg,
                                color: r.renk,
                              }}
                            >
                              {r.ad}
                            </T>
                          ))}
                        </View>
                      ) : null}
                      <T numberOfLines={1} style={{ fontSize: 12.5, color: '#3A4052', marginTop: 4 }}>
                        {m.son}
                      </T>
                    </View>
                    {yeni ? (
                      <View
                        accessibilityLabel={`${m.okunmamis} okunmamış mesaj`}
                        style={{
                          alignSelf: 'center',
                          minWidth: 20,
                          height: 20,
                          paddingHorizontal: 5,
                          borderRadius: radii.etiket,
                          backgroundColor: '#5B8CFF',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <T style={{ fontSize: 11, fontWeight: '500' }}>{m.okunmamis}</T>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        {bekleyen ? (
          <View
            style={{
              marginTop: 14,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: kartOran(16),
              padding: 14,
              flexDirection: 'row',
              gap: 12,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: butonOran(12),
                backgroundColor: '#FFF6DF',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T style={{ fontSize: 16 }}>★</T>
            </View>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 13, fontWeight: '500' }}>{bekleyen.ad}’e puan ver</T>
              <T style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>
                {bekleyen.talep ? `${bekleyen.talep} · ` : ''}Görüşme nasıldı?
              </T>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setPuanAcik(true)}
              style={{
                backgroundColor: colors.ink,
                borderRadius: butonOran(12),
                paddingVertical: 10,
                paddingHorizontal: 14,
              }}
            >
              <T style={{ fontSize: 12.5, fontWeight: '500', color: '#FFFFFF' }}>Puan ver</T>
            </Pressable>
          </View>
        ) : null}
        <T style={{ marginTop: 14, marginHorizontal: 6, fontSize: 12, color: colors.muted, lineHeight: 18 }}>
          Satıcı numaranızı yalnızca siz “numaramı paylaş” derseniz görür. Kapora isteyen, ödeme bağlantısı
          gönderen satıcıyı şikayet edebilirsiniz; mesaj hemen gizlenir.
        </T>
      </ScrollView>
      {bekleyen ? (
        <PuanVer
          acik={puanAcik}
          sohbet={bekleyen.sohbet}
          ad={bekleyen.ad}
          bas={bekleyen.ad
            .split(/\s+/)
            .slice(0, 2)
            .map((x) => x.charAt(0).toLocaleUpperCase('tr-TR'))
            .join('')}
          alt={[bekleyen.talep ? `${bekleyen.talep} talebiniz` : null, bekleyen.temsilci]
            .filter(Boolean)
            .join(' · ')}
          kapat={() => {
            setPuanAcik(false);
            yukle();
          }}
          verildi={() => undefined}
        />
      ) : null}
    </SafeAreaView>
  );
}
