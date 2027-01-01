import {
  butonOran,
  colors,
  KATALOG_SUTUNLARI,
  KATALOG_ZORUNLU,
  type KatalogSecenek,
  type KatalogSecimi,
  type KatalogSutunu,
  kalanlariGec,
  kartOran,
  katalogKesin,
  katalogSorgusu,
  katalogSorusu,
  katalogSutunAdi,
  katalogSutunlari,
  radii,
  secimiDegistir,
  yilTikla,
} from '@rengarenk/shared';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { API } from '../lib/api';
import { EksikAracDugmesi } from './eksik-arac';
import { T, TInput } from './t';

/** Aynı sorgu bir kez istenir (uygulama açık kaldıkça); katalog yalnızca sütun sütun okunur */
const onbellek = new Map<string, Promise<KatalogSecenek[]>>();

class CokIstek extends Error {}

function secenekleriAl(sutun: KatalogSutunu, sorgu: string): Promise<KatalogSecenek[]> {
  const k = `${sutun}?${sorgu}`;
  let p = onbellek.get(k);
  if (!p) {
    p = fetch(`${API}/catalog/secim/${sutun}?${sorgu}`).then(async (r) => {
      if (r.status === 429) throw new CokIstek();
      if (!r.ok) throw new Error('Katalog okunamadı');
      return ((await r.json()) as { secenekler: KatalogSecenek[] }).secenekler;
    });
    p.catch(() => onbellek.delete(k));
    onbellek.set(k, p);
  }
  return p;
}

/**
 * Seçimden kesin çıkan vites ve kasa tipi (`katalogKesin`): marka, model ve yıl seçiliyse araç ve kasa sütunlarını
 * (önbellekten) okur. Kesin olan bilgi sihirbazda yeniden sorulmaz. Yüklenirken null.
 */
export function useKatalogKesin(
  kategori: string | undefined,
  secim: KatalogSecimi,
): { vites?: string; tip?: string } | null {
  const hazir = Boolean(kategori && secim.marka && secim.model && secim.yil);
  const aracQ = hazir ? katalogSorgusu(kategori as string, secim, 'arac') : '';
  const kasaQ = hazir ? katalogSorgusu(kategori as string, secim, 'kasa') : '';
  const [sonuc, setSonuc] = useState<{ anahtar: string; ek: { vites?: string; tip?: string } } | null>(null);
  const anahtar = `${aracQ}|${kasaQ}|${secim.arac ?? ''}|${secim.kasa ?? ''}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: anahtar seçimi özetler
  useEffect(() => {
    if (!hazir) return;
    let canli = true;
    Promise.all([secenekleriAl('arac', aracQ), secenekleriAl('kasa', kasaQ)])
      .then(([araclar, kasalar]) => {
        if (canli) setSonuc({ anahtar, ek: katalogKesin(secim, araclar, kasalar) });
      })
      .catch(() => canli && setSonuc({ anahtar, ek: {} }));
    return () => {
      canli = false;
    };
  }, [anahtar, hazir]);
  if (!hazir) return {};
  return sonuc?.anahtar === anahtar ? sonuc.ek : null;
}

/** Seçilen kasanın kasa tipi ve aracın vitesi (seçici yazarken talebin ilgili sorularını doldurur) */
export interface SecimEki {
  tip?: string;
  vites?: string;
}

interface Durum {
  sorgu: string;
  yukleniyor: boolean;
  hata: string | null;
  secenekler: KatalogSecenek[];
}

const ARAMA_ESIGI = 12;

const yilYazi = (y: { min: number; max: number } | undefined) =>
  y ? (y.min === y.max ? `${y.min}` : `${y.min}–${y.max}`) : null;

/**
 * Katalog seçici, soru soru (sahip onayı, 14 Aralık 2026: "Talep oluşturma akışı – yeni tasarım"; web ile aynı akış).
 * Üstte kayan şeritte her sütunun kutusu (seçilen, "Fark etmez", sıradaki); dokununca o soruya dönülür. Altta tek soru
 * büyük seçeneklerle. Marka, model ve yıl zorunlu; diğerlerinde "Fark etmez" ya da "Kalanları geç". Yılda iki yıla
 * dokununca aralık olur (`tekYil` verilirse tek yıl). Her sütun ayrı istekle gelir; katalog toplu indirilemez.
 */
export function KatalogSecici({
  kategori,
  secim,
  onChange,
  sutunlar: sutunlarVerilen = KATALOG_SUTUNLARI,
  tekYil = false,
  kilitli,
}: {
  kategori: string;
  secim: KatalogSecimi;
  onChange: (s: KatalogSecimi, ek: SecimEki) => void;
  /** Gösterilen sütunlar (sırayla); önceki sütunların seçimi `secim` içinde gelir */
  sutunlar?: readonly KatalogSutunu[];
  tekYil?: boolean;
  /** Gösterilmeyen önceki sütunların adları (çiplerin başında yazılır: "Renault Clio") */
  kilitli?: string;
}) {
  // Yedek parçada yıl sorulmaz (`katalogSutunlari`)
  const sutunlar = katalogSutunlari(kategori, sutunlarVerilen);
  const [durumlar, setDurumlar] = useState<Partial<Record<KatalogSutunu, Durum>>>({});
  const [aramalar, setAramalar] = useState<Partial<Record<KatalogSutunu, string>>>({});
  // Kullanıcının döndüğü sütun; yoksa sıradaki (seçilmemiş, "Fark etmez" denmemiş ilk sütun)
  const [odak, setOdak] = useState<KatalogSutunu | null>(null);
  /** Yıl aralığı seçiliyor: ilk dokunuş başlangıç, ikincisi bitiş (sonra kendiliğinden sıradaki soruya geçilir) */
  const [aralik, setAralik] = useState<{ bas: number | null } | null>(null);

  const secildi = (k: KatalogSutunu) => Boolean(k === 'yil' ? secim.yil : secim[k]);
  const gecildi = (k: KatalogSutunu) => secim.farketmez?.includes(k) ?? false;

  // Görünen sütunlar: seçilenler ve sıradaki
  const gorunen = useMemo(() => {
    const out: KatalogSutunu[] = [];
    for (const k of sutunlar) {
      out.push(k);
      const tamam = k === 'yil' ? secim.yil : secim[k];
      if (!tamam && !secim.farketmez?.includes(k)) break;
    }
    return out;
  }, [sutunlar, secim]);
  const siradaki = gorunen.find((k) => !secildi(k) && !gecildi(k)) ?? null;
  const aktif = odak && gorunen.includes(odak) ? odak : siradaki;
  // Soru değişince yarım kalan yıl aralığı bırakılır
  useEffect(() => {
    if (aktif !== 'yil') setAralik(null);
  }, [aktif]);

  const sorgular = gorunen.map((k) => [k, katalogSorgusu(kategori, secim, k)] as const);
  const anahtar = sorgular.map(([k, q]) => `${k}?${q}`).join('|');

  // `durumlar` bilerek dışarıda: yalnızca sorgular değişince istenir
  // biome-ignore lint/correctness/useExhaustiveDependencies: sorgu anahtarı yeterli
  useEffect(() => {
    let canli = true;
    for (const [sutun, sorgu] of sorgular) {
      if (durumlar[sutun]?.sorgu === sorgu && !durumlar[sutun]?.hata) continue;
      setDurumlar((d) => ({
        ...d,
        [sutun]: {
          sorgu,
          yukleniyor: true,
          hata: null,
          secenekler: d[sutun]?.sorgu === sorgu ? d[sutun].secenekler : [],
        },
      }));
      secenekleriAl(sutun, sorgu)
        .then((secenekler) => {
          if (canli)
            setDurumlar((d) => ({ ...d, [sutun]: { sorgu, yukleniyor: false, hata: null, secenekler } }));
        })
        .catch((e) => {
          if (!canli) return;
          const hata =
            e instanceof CokIstek
              ? 'Çok fazla istek gönderildi; lütfen biraz sonra tekrar deneyin.'
              : 'Liste yüklenemedi, lütfen tekrar deneyin.';
          setDurumlar((d) => ({ ...d, [sutun]: { sorgu, yukleniyor: false, hata, secenekler: [] } }));
        });
    }
    return () => {
      canli = false;
    };
  }, [anahtar]);

  const ekiBul = (s: KatalogSecimi): SecimEki => {
    const kasa = durumlar.kasa?.secenekler.find((x) => x.deger === s.kasa);
    const arac = durumlar.arac?.secenekler.find((x) => x.deger === s.arac);
    return { ...(kasa?.tip ? { tip: kasa.tip } : {}), ...(arac?.vites ? { vites: arac.vites } : {}) };
  };
  const sec = (sutun: KatalogSutunu, deger: string | null, secenek?: KatalogSecenek) => {
    setOdak(null);
    // Aynı seçeneğe yeniden dokunmak sonrakileri silmez, yalnızca sıradaki soruya geçer
    if (deger !== null && secim[sutun as Exclude<KatalogSutunu, 'yil'>] === deger) return;
    if (deger === null && gecildi(sutun)) return;
    const s = secimiDegistir(secim, sutun, deger);
    const ek = ekiBul(s);
    if (sutun === 'kasa' && secenek?.tip) ek.tip = secenek.tip;
    if (sutun === 'arac' && secenek?.vites) ek.vites = secenek.vites;
    onChange(s, ek);
  };
  /**
   * Yıl seçilince sıradaki soruya kendiliğinden geçilir (sahip isteği, 15 Aralık 2026; web ile aynı). Aralık isteyen
   * "Yıl aralığı seç" der: ilk dokunuş başlangıç, ikincisi bitiş yılı, sonra yine kendiliğinden geçilir.
   */
  const yilSec = (yil: number) => {
    const s = secimiDegistir(secim, 'yil', '');
    if (aralik && !tekYil) {
      if (aralik.bas === null) {
        setAralik({ bas: yil });
        s.yil = { min: yil, max: yil };
        setOdak('yil');
        onChange(s, ekiBul(s));
        return;
      }
      s.yil = yilTikla({ min: aralik.bas, max: aralik.bas }, yil) ?? { min: yil, max: yil };
    } else s.yil = { min: yil, max: yil };
    setAralik(null);
    setOdak(null);
    onChange(s, ekiBul(s));
  };
  const hepsiniGec = () => {
    const s = kalanlariGec(secim, sutunlar);
    setOdak(null);
    onChange(s, ekiBul(s));
  };

  const adi = (sutun: KatalogSutunu) => {
    if (sutun === 'yil') return yilYazi(secim.yil);
    const d = secim[sutun];
    if (!d) return null;
    return durumlar[sutun]?.secenekler.find((x) => x.deger === d)?.ad ?? d;
  };

  const d = aktif ? durumlar[aktif] : undefined;
  // Seçeneği olmayan sütun (dosyada o seviye yok: motosiklette motor ya da versiyon, yalnızca markası olan kickscooter'da
  // model) kendiliğinden geçilir; marka hariç
  const aktifSorgu = aktif ? sorgular.find(([k]) => k === aktif)?.[1] : undefined;
  const bosSutun =
    aktif !== null &&
    aktif !== 'marka' &&
    d !== undefined &&
    d.sorgu === aktifSorgu &&
    !d.yukleniyor &&
    !d.hata &&
    d.secenekler.length === 0 &&
    !secildi(aktif) &&
    !gecildi(aktif);
  // biome-ignore lint/correctness/useExhaustiveDependencies: yalnızca boş sütun belirince
  useEffect(() => {
    if (bosSutun && aktif) sec(aktif, null);
  }, [bosSutun, aktif]);
  const zorunlu = aktif ? KATALOG_ZORUNLU.includes(aktif) : false;
  const arama = aktif ? (aramalar[aktif] ?? '') : '';
  const ara = arama.trim().toLocaleLowerCase('tr');
  const liste = (d?.secenekler ?? []).filter((x) => !ara || x.ad.toLocaleLowerCase('tr').includes(ara));
  const sira = aktif ? sutunlar.indexOf(aktif) : -1;
  const hazir = KATALOG_ZORUNLU.every((k) => !sutunlar.includes(k) || secildi(k) || gecildi(k));
  const kalanVar = sutunlar.some((k) => !KATALOG_ZORUNLU.includes(k) && !secildi(k) && !gecildi(k));
  const yol = [kilitli, ...sutunlar.map(adi)].filter((x): x is string => Boolean(x));
  const sutunSayisi = aktif === 'yil' ? 4 : aktif === 'arac' || aktif === 'kasa' || aktif === 'motor' ? 1 : 2;
  const mavi = '#EEF3FF';

  const secenekStil = (on: boolean) => ({
    width:
      sutunSayisi === 1 ? ('100%' as const) : sutunSayisi === 2 ? ('48.5%' as const) : ('23.5%' as const),
    minHeight: 48,
    justifyContent: 'center' as const,
    alignItems: sutunSayisi === 1 ? ('flex-start' as const) : ('center' as const),
    borderWidth: on ? 2 : 1,
    borderColor: on ? colors.blue : '#D5DAE5',
    backgroundColor: on ? mavi : colors.surface,
    borderRadius: butonOran(12),
    paddingVertical: 8,
    paddingHorizontal: on ? 11 : 12,
  });

  return (
    <View style={{ gap: 12 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {kilitli ? (
          <View
            style={{
              minHeight: 44,
              justifyContent: 'center',
              backgroundColor: mavi,
              borderWidth: 1.5,
              borderColor: colors.blue,
              borderRadius: butonOran(12),
              paddingHorizontal: 11,
            }}
          >
            <T style={{ fontSize: 10.5, fontWeight: '500', color: colors.muted }}>Araç</T>
            <T style={{ fontSize: 12.5, fontWeight: '500' }}>{kilitli}</T>
          </View>
        ) : null}
        {sutunlar.map((k) => {
          const simdi = k === aktif;
          const deger = adi(k);
          const fe = !deger && gecildi(k);
          const ulasildi = gorunen.includes(k);
          return (
            <Pressable
              key={k}
              disabled={!ulasildi}
              accessibilityRole="button"
              accessibilityState={{ selected: simdi, disabled: !ulasildi }}
              accessibilityLabel={`${katalogSutunAdi(kategori, k)}: ${deger ?? (fe ? 'Fark etmez' : 'seçilmedi')}`}
              onPress={() => setOdak(k)}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                borderWidth: simdi ? 2 : deger || fe ? 1.5 : 1,
                borderStyle: fe ? 'dashed' : 'solid',
                borderColor: simdi ? colors.ink : deger ? colors.blue : fe ? '#9AA3B8' : colors.line,
                backgroundColor: deger && !simdi ? mavi : fe ? '#F6F8FD' : colors.surface,
                borderRadius: butonOran(12),
                paddingHorizontal: 11,
              }}
            >
              <T style={{ fontSize: 10.5, fontWeight: '500', color: colors.muted }}>
                {katalogSutunAdi(kategori, k)}
              </T>
              <T
                numberOfLines={1}
                style={{
                  fontSize: 12.5,
                  maxWidth: 140,
                  fontWeight: deger ? '500' : simdi ? '500' : '500',
                  color: deger || simdi ? colors.ink : colors.muted,
                }}
              >
                {simdi
                  ? 'Şimdi'
                  : (deger ?? (fe ? 'Fark etmez' : KATALOG_ZORUNLU.includes(k) ? 'Zorunlu' : 'İsteğe bağlı'))}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>

      {aktif ? (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: kartOran(18),
            padding: 14,
            gap: 12,
            backgroundColor: colors.surface,
          }}
        >
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T style={{ fontSize: 12, fontWeight: '500', color: colors.muted }}>
                Soru {sira + 1} / {sutunlar.length}
              </T>
              <View
                style={{
                  backgroundColor: zorunlu ? '#FFEEF6' : '#E7FAF0',
                  borderRadius: Math.min(radii.etiket, 999),
                  paddingVertical: 2,
                  paddingHorizontal: 8,
                }}
              >
                <T style={{ fontSize: 11.5, fontWeight: '500' }}>{zorunlu ? 'Zorunlu' : 'İsteğe bağlı'}</T>
              </View>
            </View>
            <T style={{ fontSize: 16.5, fontWeight: '700', marginTop: 6 }}>
              {katalogSorusu(kategori, aktif).soru}
            </T>
            <T style={{ fontSize: 12.5, color: colors.muted, marginTop: 3, lineHeight: 17.5 }}>
              {aktif === 'yil' && tekYil
                ? 'Aracın model yılını seçin.'
                : aktif === 'yil' && aralik
                  ? aralik.bas === null
                    ? 'Önce başlangıç yılına dokunun.'
                    : `Başlangıç ${aralik.bas}. Şimdi bitiş yılına dokunun.`
                  : katalogSorusu(kategori, aktif).ipucu}
            </T>
          </View>
          {(d?.secenekler.length ?? 0) > ARAMA_ESIGI ? (
            <TInput
              value={arama}
              onChangeText={(x) => setAramalar((a) => ({ ...a, [aktif]: x }))}
              placeholder={`${katalogSutunAdi(kategori, aktif)} ara`}
              accessibilityLabel={`${katalogSutunAdi(kategori, aktif)} ara`}
              autoCorrect={false}
              style={{
                borderWidth: 1,
                borderColor: '#D5DAE5',
                borderRadius: butonOran(12),
                padding: 12,
                fontSize: 14,
                backgroundColor: colors.surface,
              }}
            />
          ) : null}
          {d?.yukleniyor && !d.secenekler.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
              <ActivityIndicator size="small" color={colors.blue} />
              <T style={{ fontSize: 12.5, color: colors.muted }}>Yükleniyor…</T>
            </View>
          ) : null}
          {d?.hata ? (
            <T accessibilityRole="alert" style={{ fontSize: 12.5, color: '#A3271F', fontWeight: '500' }}>
              {d.hata}
            </T>
          ) : null}
          {d && !d.yukleniyor && !d.hata && d.secenekler.length === 0 ? (
            <T style={{ fontSize: 12.5, color: colors.muted }}>
              Bu seçimde kayıt yok. “Fark etmez” diyerek geçebilirsiniz.
            </T>
          ) : null}
          <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }}
          >
            {liste.map((x) => {
              const y = Number(x.deger);
              const on =
                aktif === 'yil'
                  ? aralik
                    ? aralik.bas === y
                    : Boolean(secim.yil && y >= secim.yil.min && y <= secim.yil.max)
                  : secim[aktif] === x.deger;
              return (
                <Pressable
                  key={x.deger}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => (aktif === 'yil' ? yilSec(y) : sec(aktif, x.deger, x))}
                  style={secenekStil(on)}
                >
                  <T
                    style={{
                      fontSize: 13.5,
                      fontWeight: on ? '600' : '500',
                      textAlign: sutunSayisi === 1 ? 'left' : 'center',
                    }}
                  >
                    {x.ad}
                  </T>
                  {x.alt ? <T style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{x.alt}</T> : null}
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {sira > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setOdak(sutunlar[sira - 1] ?? null)}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: butonOran(12),
                  paddingHorizontal: 14,
                }}
              >
                <T style={{ fontSize: 13, fontWeight: '500' }}>← Önceki</T>
              </Pressable>
            ) : null}
            {zorunlu ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: gecildi(aktif) }}
                onPress={() => sec(aktif, null)}
                style={{
                  flex: 1,
                  minHeight: 44,
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderWidth: 1.5,
                  borderStyle: 'dashed',
                  borderColor: '#9AA3B8',
                  backgroundColor: '#F6F8FD',
                  borderRadius: butonOran(12),
                  paddingHorizontal: 14,
                }}
              >
                <T style={{ fontSize: 14, fontWeight: '600' }}>Fark etmez</T>
              </Pressable>
            )}
            {aktif === 'yil' && !tekYil ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: Boolean(aralik) }}
                onPress={() => setAralik(aralik ? null : { bas: null })}
                style={{
                  flex: 1,
                  minHeight: 44,
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderWidth: 1.5,
                  borderColor: aralik ? colors.blue : '#9AA3B8',
                  backgroundColor: aralik ? '#EEF3FF' : '#F6F8FD',
                  borderRadius: butonOran(12),
                  paddingHorizontal: 14,
                }}
              >
                <T numberOfLines={1} style={{ fontSize: 14, fontWeight: '600' }}>
                  {aralik ? 'Tek yıl seçeceğim' : 'Yıl aralığı seç'}
                </T>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : (
        <View
          style={{
            borderWidth: 1,
            borderColor: '#BFEBD3',
            backgroundColor: '#E7FAF0',
            borderRadius: kartOran(18),
            padding: 14,
            gap: 4,
          }}
        >
          <T style={{ fontSize: 15, fontWeight: '600' }}>Araç seçimi tamam</T>
          <T style={{ fontSize: 13, color: colors.inkSoft, lineHeight: 18.5 }}>{yol.join(' · ')}</T>
          <T style={{ fontSize: 12.5, color: colors.inkSoft }}>
            Değiştirmek için yukarıdaki kutulara dokunabilirsiniz.
          </T>
        </View>
      )}

      {aktif && hazir && kalanVar && !zorunlu ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: mavi,
            borderRadius: kartOran(14),
            padding: 12,
          }}
        >
          <T style={{ flex: 1, fontSize: 12.5, lineHeight: 17.5 }}>
            <T style={{ fontWeight: '600' }}>Bu kadarı yeterli.</T> İsterseniz kalanları geçebilirsiniz.
          </T>
          <Pressable
            accessibilityRole="button"
            onPress={hepsiniGec}
            style={{
              minHeight: 44,
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: colors.blue,
              backgroundColor: colors.surface,
              borderRadius: butonOran(10),
              paddingHorizontal: 12,
            }}
          >
            <T style={{ fontSize: 12.5, fontWeight: '500' }}>Kalanları geç</T>
          </Pressable>
        </View>
      ) : null}

      {/* Katalogda olmayan araç bildirilir, konsoldaki kuyruğa düşer (sahip isteği, 15 Aralık 2026) */}
      <View style={{ alignItems: 'center' }}>
        <EksikAracDugmesi
          kategori={kategori}
          marka={adi('marka') ?? undefined}
          model={adi('model') ?? undefined}
          yil={secim.yil?.min}
        />
      </View>
    </View>
  );
}
