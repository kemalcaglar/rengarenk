import { butonOran, colors, kartOran, radii, takasButcesi } from '@rengarenk/shared';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { useOturum } from '../lib/oturum';
import { FotoGalerisi, KucukFoto, useEkspertiz } from './foto';
import { T } from './t';
import { TutarYaDaYok } from './talep/ortak';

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
export function AracCizim({ g = 46 }: { g?: number }) {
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
  uyum: GarajUyum;
  /** TL; artı: beklenen fiyat bütçenin üstünde, eksi: altında */
  fark: number;
}

export type GarajUyum = 'tam' | 'yakin';

/**
 * Pazarlık payı (sahip isteği, 7 Aralık 2026): beklenen fiyat bütçenin içindeyse "Tam uyuyor", ±200.000 TL içindeyse
 * "Bütçesine yakın". Yakın olan da iletilebilir. Garajım talip olanlar ve "Garajımdan ilet" kutusunda.
 */
export function UyumEtiketi({ uyum, fark }: { uyum: GarajUyum; fark: number }) {
  const tam = uyum === 'tam' || fark === 0;
  return (
    <T
      style={{
        alignSelf: 'flex-start',
        marginTop: 4,
        fontSize: 12,
        fontWeight: '500',
        lineHeight: 17,
        paddingVertical: 3,
        paddingHorizontal: 8,
        borderRadius: Math.min(radii.etiket, 10),
        overflow: 'hidden',
        backgroundColor: tam ? '#E7FAF0' : '#FFF6DF',
        color: tam ? '#11683F' : '#8A5A00',
      }}
    >
      {tam
        ? 'Tam uyuyor'
        : `Bütçesine yakın · ${binlik(Math.abs(fark))} TL ${fark > 0 ? 'üstünde' : 'altında'} — pazarlıkla konuşabilirsiniz`}
    </T>
  );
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
          <T style={{ fontSize: 12.5, lineHeight: 18.5 }}>
            <T style={{ fontSize: 12.5, fontWeight: '500' }}>Aracınızı ilettiniz.</T> Yanıt gelince
            Mesajlar'da görürsünüz.
          </T>
          {gitti ? (
            <T
              accessibilityRole="link"
              onPress={() => router.push(`/sohbet/${gitti}`)}
              style={{ marginTop: 6, fontSize: 12.5, fontWeight: '500', color: colors.link }}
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
        <Etiket bg="#E7FAF0" renk="#11683F" yazi="Garajınızdaki aracınız bu talebe uyuyor" />
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 12, alignItems: 'center' }}>
          {arac.foto ? (
            <KucukFoto
              uri={arac.foto}
              etiket={arac.ad}
              onPress={() => router.push(`/garaj-araci/${arac.id}`)}
              style={{ width: 104, borderRadius: butonOran(12) }}
            />
          ) : (
            <View
              style={{
                width: 104,
                aspectRatio: 4 / 3,
                borderRadius: butonOran(12),
                backgroundColor: '#EEF3FF',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AracCizim />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 14, fontWeight: '600' }}>{arac.ad}</T>
            <T style={{ fontSize: 12, color: colors.muted }}>
              {arac.ozet} · %{arac.skor} uyum
            </T>
            <UyumEtiketi uyum={arac.uyum} fark={arac.fark} />
            <T
              accessibilityRole="link"
              onPress={() => router.push(`/garaj-araci/${arac.id}`)}
              style={{ marginTop: 4, fontSize: 12.5, fontWeight: '500', color: colors.link }}
            >
              Aracın sayfası
            </T>
          </View>
        </View>
        <T style={{ fontSize: 12.5, fontWeight: '500', marginTop: 14, marginBottom: 6 }}>İlk mesajınız</T>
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
            fontSize: 13,
            color: colors.ink,
            textAlignVertical: 'top',
          }}
        />
        {arac.beklenenFiyat !== null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <Switch value={fiyat} onValueChange={setFiyat} />
            <T style={{ flex: 1, fontSize: 12.5, fontWeight: '500' }}>
              Beklediğim fiyatı kartta göster ({binlik(arac.beklenenFiyat)} TL)
            </T>
          </View>
        ) : null}
        {hata ? <T style={{ marginTop: 8, fontSize: 12.5, color: '#A3271F' }}>{hata}</T> : null}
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
          <T style={{ fontSize: 14, fontWeight: '600', color: colors.onBlue }}>Garajımdan ilet</T>
        </Pressable>
        <T style={{ marginTop: 8, fontSize: 12, color: colors.muted, textAlign: 'center' }}>
          İlk mesaj hakkınızdan 1 düşer
        </T>
        <T
          accessibilityRole="link"
          onPress={() => router.push('/garaj')}
          style={{
            marginTop: 10,
            fontSize: 12.5,
            fontWeight: '500',
            color: colors.link,
            textAlign: 'center',
          }}
        >
          Garajıma git
        </T>
      </View>
    );
  }

  if (dogrulanmamis) {
    return (
      <View style={kutu()}>
        <Etiket bg="#FFF6DF" renk="#7A5300" yazi="Garajınızdaki aracınız doğrulanmamış" />
        <T style={{ marginTop: 10, fontSize: 12.5, color: '#3A4052', lineHeight: 18.5 }}>
          <T style={{ fontSize: 12.5, fontWeight: '500' }}>{dogrulanmamis.ad}</T> bu talebe uyuyor. İletmek
          için önce e-Devlet ile doğrulamanız gerekiyor.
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
          <T style={{ fontSize: 13, fontWeight: '500' }}>e-Devlet ile doğrula</T>
        </Pressable>
      </View>
    );
  }

  if (v.garajVar) return null;
  return (
    <View style={{ ...kutu(), borderStyle: 'dashed', borderColor: '#C9CFDB' }}>
      <T style={{ fontSize: 13.5, fontWeight: '500' }}>Aracınız bu talebe uyuyor mu?</T>
      <T style={{ marginTop: 6, fontSize: 12.5, color: colors.muted, lineHeight: 18.5 }}>
        Aracınızı garajınıza eklerseniz uyan taleplere tek dokunuşla iletebilirsiniz. Garaj yalnızca size
        görünür.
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
        <T style={{ fontSize: 13, fontWeight: '500', color: colors.onGreen }}>Garajıma araç ekle</T>
      </Pressable>
    </View>
  );
}

export function Etiket({ bg, renk, yazi }: { bg: string; renk: string; yazi: string }) {
  return (
    <T
      style={{
        alignSelf: 'flex-start',
        fontSize: 12,
        fontWeight: '500',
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
  const { durum } = useOturum();
  const ekspertiz = useEkspertiz();
  // Aracın sayfası giriş yapmış kişiye açılır
  const sayfa = () => router.push(durum === 'uye' ? `/garaj-araci/${k.aracId}` : '/giris');
  return (
    <View style={kutu()}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T style={{ fontSize: 12.5, color: colors.muted }}>Bütçe</T>
        <Etiket bg="#FFEEF6" renk="#A3236A" yazi="Takaslı" />
      </View>
      <T style={{ fontSize: 16.5, fontWeight: '700', marginTop: 2 }}>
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
        {k.fotolar.length ? (
          <FotoGalerisi
            fotolar={k.fotolar}
            etiket={k.ad}
            ust={<Etiket bg="#E7FAF0" renk="#11683F" yazi="✓ e-Devlet ile doğrulandı" />}
          />
        ) : (
          <View
            style={{
              aspectRatio: 4 / 3,
              backgroundColor: '#EEF3FF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AracCizim g={100} />
          </View>
        )}
        <View style={{ padding: 12 }}>
          <T style={{ fontSize: 11.5, fontWeight: '500', color: '#A3236A' }}>Takasa verilecek araç</T>
          <T style={{ fontSize: 14, fontWeight: '600' }}>{k.ad}</T>
          <T style={{ fontSize: 12.5, color: colors.muted }}>
            {[k.ozet, ...(k.boya ?? []), k.ekspertiz ? 'Ekspertizli' : null].filter(Boolean).join(' · ')}
          </T>
          {k.beklenenFiyat ? (
            <T style={{ fontSize: 12, color: colors.muted, marginTop: 4 }}>
              Beklediğiniz (yalnızca siz görürsünüz): {binlik(k.beklenenFiyat)} TL
            </T>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 10 }}>
            <T
              accessibilityRole="link"
              onPress={sayfa}
              style={{ fontSize: 12.5, fontWeight: '500', color: colors.link }}
            >
              Aracın tüm bilgileri
            </T>
            {k.ekspertiz ? (
              <T
                accessibilityRole="link"
                onPress={() => ekspertiz.ac(k.ekspertiz as string)}
                style={{ fontSize: 12.5, fontWeight: '500', color: colors.link }}
              >
                Ekspertiz raporu
              </T>
            ) : null}
          </View>
        </View>
      </View>
      {ekspertiz.goruntuleyici}
    </View>
  );
}

export interface TakasAday {
  id: string;
  ad: string;
  kisaAd: string;
  ozet: string;
  dogrulandi: boolean;
  beklenenFiyat: number | null;
  foto: string | null;
}
/**
 * Garajdan takas seçimi (Karar 62): `garaj` "Garajımdan araç vereceğim" seçili mi; `fiyat` aracın beklenen fiyatı
 * garajda yoksa burada yazılan (yalnızca sahibine görünür)
 */
export type TakasSecim = {
  garaj: boolean;
  aracId: string | null;
  nakit: number | null;
  fiyat: number | null;
};
export const BOS_TAKAS: TakasSecim = { garaj: false, aracId: null, nakit: null, fiyat: null };

/** Takasa konabilecek garaj araçları */
export function useTakasAdaylari(acik: boolean) {
  const { istek } = useOturum();
  const [adaylar, setAdaylar] = useState<TakasAday[] | null>(null);
  useEffect(() => {
    if (!acik) return;
    istek<TakasAday[]>('/garaj/takas-adaylari')
      .then(setAdaylar)
      .catch(() => setAdaylar([]));
  }, [istek, acik]);
  return adaylar;
}

/** Garajdan takasta iç bütçe: beklenen fiyat + nakit (eşleşme için; herkese "Takas aracı + nakit" görünür) */
export function takasToplami(s: TakasSecim, adaylar: TakasAday[] | null): number | null {
  if (!s.garaj || !s.aracId) return null;
  const fiyat = adaylar?.find((a) => a.id === s.aracId)?.beklenenFiyat ?? s.fiyat;
  return fiyat ? fiyat + (s.nakit ?? 0) : null;
}

/**
 * Talep sihirbazında takas (Takas.dc.html; Karar 62): Takas yok / Garajımdan araç vereceğim / Takas olabilir. Konum ve
 * iletişim adımında açıklamanın altında (sahip kuralı, 7 Aralık 2026); "Takas yok" ve "Takas olabilir"de altında bütçe
 * sorulur (sihirbaz çizer), "Garajımdan"da bütçe sorulmaz: doğrulanmış garaj aracı ve üstüne nakit. Seçilen araç
 * yayından önce `PUT /garaj/takas/:talepId` ile talebe konur (sihirbaz kaydeder).
 */
export function TakasSecimi({
  deger,
  secim: sc,
  adaylar,
  onDegis,
  hata,
}: {
  deger: boolean | undefined;
  secim: TakasSecim;
  adaylar: TakasAday[] | null;
  onDegis: (deger: boolean, s: TakasSecim) => void;
  /** Garaj seçiliyken bütçe hatası (araç ya da fiyat eksik) */
  hata?: string;
}) {
  const secim = sc.garaj ? 'garaj' : deger === true ? 'evet' : deger === false ? 'hayir' : null;
  const secenekler = [
    ['hayir', 'Takas yok', 'Yalnızca nakit'],
    ['garaj', 'Garajımdan araç vereceğim', 'Doğrulanmış aracınız ve üstüne nakit'],
    ['evet', 'Takas olabilir', 'Aracım garajımda değil; satıcıyla konuşurum'],
  ] as const;
  const secili = adaylar?.find((a) => a.id === sc.aracId);

  return (
    <View>
      <T style={{ fontSize: 14, fontWeight: '600', marginBottom: 8 }}>Takas</T>
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        {secenekler.map(([k, ad, alt]) => {
          const s = secim === k;
          return (
            <Pressable
              key={k}
              accessibilityRole="radio"
              accessibilityState={{ checked: s }}
              onPress={() => {
                if (k === 'hayir') onDegis(false, { ...sc, garaj: false, aracId: null });
                else if (k === 'evet') onDegis(true, { ...sc, garaj: false, aracId: null });
                else
                  onDegis(true, {
                    ...sc,
                    garaj: true,
                    aracId: sc.aracId ?? adaylar?.find((a) => a.dogrulandi)?.id ?? null,
                  });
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
                <T style={{ fontSize: 13.5, fontWeight: '500' }}>{ad}</T>
                <T style={{ fontSize: 12, color: colors.muted }}>{alt}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
      {secim === 'garaj' ? (
        <View style={{ marginTop: 14 }}>
          <T style={{ fontSize: 12.5, fontWeight: '500', marginBottom: 8 }}>Garajınızdan takas aracı</T>
          {adaylar === null ? null : adaylar.length === 0 ? (
            // Garajda araç yok: uyarı (sahip isteği, 15 Aralık 2026); seçim değişmeden ya da araç eklenmeden ilerlenmez
            <View
              accessibilityRole="alert"
              style={{
                gap: 6,
                backgroundColor: '#FFF6DF',
                borderWidth: 1,
                borderColor: '#F2C46B',
                borderRadius: butonOran(12),
                padding: 12,
              }}
            >
              <T style={{ fontSize: 13, fontWeight: '500', color: '#6B3A00' }}>Garajınızda araç yok</T>
              <T style={{ fontSize: 12.5, color: '#6B3A00', lineHeight: 17.5 }}>
                Bu seçenekle devam etmek için önce garajınıza araç ekleyip e-Devlet ile doğrulamanız
                gerekiyor; dilerseniz yukarıdan başka bir takas seçeneği seçebilirsiniz.
              </T>
              <T
                accessibilityRole="link"
                onPress={() => router.push('/garaj/ekle')}
                style={{ fontSize: 13, fontWeight: '500', color: colors.link, paddingVertical: 4 }}
              >
                Garajıma araç ekle
              </T>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {adaylar.map((a) => {
                const s = sc.aracId === a.id;
                return (
                  <Pressable
                    key={a.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: s, disabled: !a.dogrulandi }}
                    disabled={!a.dogrulandi}
                    onPress={() => onDegis(true, { ...sc, aracId: a.id })}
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
                    {a.foto ? (
                      <KucukFoto
                        uri={a.foto}
                        etiket={a.ad}
                        style={{ width: 80, borderRadius: butonOran(10) }}
                      />
                    ) : (
                      <View
                        style={{
                          width: 80,
                          aspectRatio: 4 / 3,
                          borderRadius: butonOran(10),
                          backgroundColor: '#EEF3FF',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <AracCizim />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <T style={{ fontSize: 13.5, fontWeight: '500' }}>{a.ad}</T>
                      <T style={{ fontSize: 12, color: a.dogrulandi ? colors.muted : '#A3271F' }}>
                        {a.dogrulandi ? a.ozet : 'Önce e-Devlet ile doğrulanmalı'}
                      </T>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
          <T style={{ fontSize: 12.5, fontWeight: '500', marginTop: 14, marginBottom: 6 }}>Üstüne nakit</T>
          {/* "Üstüne nakit vermeyeceğim" işaretliyken tutar girilmez (sahip isteği, 14 Aralık 2026) */}
          <TutarYaDaYok
            ad="Üstüne nakit"
            value={sc.nakit}
            onChange={(n) => onDegis(true, { ...sc, nakit: n ?? null })}
            yokAd="Üstüne nakit vermeyeceğim"
            yokYazi="Nakit yok, yalnızca araç"
            placeholder="Ör. 250.000"
          />
          {secili && !secili.beklenenFiyat ? (
            <>
              <T style={{ fontSize: 12.5, fontWeight: '500', marginTop: 14, marginBottom: 6 }}>
                {secili.kisaAd} için beklediğiniz fiyat
              </T>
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
                  accessibilityLabel={`${secili.kisaAd} için beklediğiniz fiyat`}
                  value={sc.fiyat ? binlik(sc.fiyat) : ''}
                  onChangeText={(x) => onDegis(true, { ...sc, fiyat: Number(x.replace(/\D/g, '')) || null })}
                  placeholder="Ör. 1.450.000"
                  placeholderTextColor="#8A90A0"
                  style={{ flex: 1, paddingVertical: 12, fontSize: 14, fontWeight: '600', color: colors.ink }}
                />
                <T style={{ fontWeight: '600', color: colors.muted }}>TL</T>
              </View>
              <T style={{ marginTop: 6, fontSize: 11.5, color: colors.muted }}>
                Yalnızca siz görürsünüz; garajınızdaki araca da kaydedilir ve uygun satıcıları bulmakta
                kullanılır.
              </T>
            </>
          ) : null}
          {secili ? (
            <View
              style={{ marginTop: 14, padding: 12, borderRadius: kartOran(12), backgroundColor: '#EEF3FF' }}
            >
              <T style={{ fontSize: 12.5, fontWeight: '500', color: colors.muted }}>Toplam bütçe</T>
              <T style={{ fontSize: 15, fontWeight: '600', marginTop: 2 }}>
                {takasButcesi(sc.nakit, secili.kisaAd)}
              </T>
              {secili.beklenenFiyat ? (
                <T style={{ marginTop: 4, fontSize: 11.5, color: colors.muted }}>
                  {secili.kisaAd} için beklediğiniz: {binlik(secili.beklenenFiyat)} TL · yalnızca size görünür
                </T>
              ) : null}
            </View>
          ) : null}
          {hata ? (
            <T
              accessibilityRole="alert"
              style={{ marginTop: 10, fontSize: 12.5, fontWeight: '500', color: '#A3271F' }}
            >
              {hata}
            </T>
          ) : null}
          <T style={{ marginTop: 10, fontSize: 12, color: colors.muted, lineHeight: 17.5 }}>
            Takas aracının fotoğrafları ve ekspertizi talep sayfasında görünür; plakanız görünmez. Pazarlık ve
            anlaşma sizinle satıcı arasındadır.
          </T>
        </View>
      ) : null}
    </View>
  );
}
