import {
  butonOran,
  colors,
  KATALOG_SUTUN_ADLARI,
  KATALOG_SUTUNLARI,
  KATALOG_ZORUNLU,
  type KatalogSecenek,
  type KatalogSecimi,
  type KatalogSutunu,
  kartOran,
  katalogKesin,
  katalogSorgusu,
  radii,
  secimiDegistir,
  yilTikla,
} from '@rengarenk/shared';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { API } from '../lib/api';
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
 * Katalog seçici, telefon için adım adım (sahip kararı, 14 Aralık 2026: web'deki çok sütunlu seçicinin mobil hâli).
 * Üstte seçilen sütunlar çip olarak durur; çipe dokununca o sütuna dönülür. Altta sıradaki sütunun listesi.
 * Marka, model ve yıl zorunlu; diğerlerinde ilk seçenek "Fark etmez". Yılda iki yıla dokununca aralık olur (`tekYil`
 * verilirse tek yıl). Her sütun ayrı istekle gelir; katalog toplu indirilemez.
 */
export function KatalogSecici({
  kategori,
  secim,
  onChange,
  sutunlar = KATALOG_SUTUNLARI,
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
  const [durumlar, setDurumlar] = useState<Partial<Record<KatalogSutunu, Durum>>>({});
  const [aramalar, setAramalar] = useState<Partial<Record<KatalogSutunu, string>>>({});
  // Kullanıcının döndüğü sütun; yoksa sıradaki (seçilmemiş, "Fark etmez" denmemiş ilk sütun)
  const [odak, setOdak] = useState<KatalogSutunu | null>(null);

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
              ? 'Çok fazla istek; biraz sonra tekrar dene.'
              : 'Liste yüklenemedi, tekrar dene.';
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
    const s = secimiDegistir(secim, sutun, deger);
    const ek = ekiBul(s);
    if (sutun === 'kasa' && secenek?.tip) ek.tip = secenek.tip;
    if (sutun === 'arac' && secenek?.vites) ek.vites = secenek.vites;
    setOdak(null);
    onChange(s, ek);
  };
  const yilSec = (yil: number) => {
    const y = tekYil
      ? secim.yil?.min === yil && secim.yil.max === yil
        ? undefined
        : { min: yil, max: yil }
      : yilTikla(secim.yil, yil);
    const s = secimiDegistir(secim, 'yil', '');
    if (y) s.yil = y;
    // Aralıkta ikinci yıl seçilebilsin diye yıl sütununda kalınır ("Devam" ile geçilir)
    setOdak(tekYil && y ? null : 'yil');
    onChange(s, ekiBul(s));
  };

  const adi = (sutun: KatalogSutunu) => {
    if (sutun === 'yil') return yilYazi(secim.yil);
    if (gecildi(sutun)) return 'Fark etmez';
    const d = secim[sutun];
    if (!d) return null;
    return durumlar[sutun]?.secenekler.find((x) => x.deger === d)?.ad ?? d;
  };

  const d = aktif ? durumlar[aktif] : undefined;
  const zorunlu = aktif ? KATALOG_ZORUNLU.includes(aktif) : false;
  const arama = aktif ? (aramalar[aktif] ?? '') : '';
  const ara = arama.trim().toLocaleLowerCase('tr');
  const liste = (d?.secenekler ?? []).filter((x) => !ara || x.ad.toLocaleLowerCase('tr').includes(ara));
  const cipler = gorunen.filter((k) => k !== aktif || secildi(k) || gecildi(k)).filter((k) => adi(k));

  const satir = (on: boolean) => ({
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    borderWidth: on ? 2 : 1,
    borderColor: on ? colors.blue : colors.line,
    backgroundColor: on ? '#EEF3FF' : colors.surface,
    borderRadius: butonOran(12),
    paddingVertical: on ? 10 : 11,
    paddingHorizontal: on ? 12 : 13,
  });

  return (
    <View style={{ gap: 10 }}>
      {kilitli || cipler.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {kilitli ? (
            <View
              style={{
                backgroundColor: '#F3F6FC',
                borderRadius: Math.min(radii.etiket, 999),
                paddingVertical: 7,
                paddingHorizontal: 12,
              }}
            >
              <T style={{ fontSize: 13, fontWeight: '700' }}>{kilitli}</T>
            </View>
          ) : null}
          {cipler.map((k) => {
            const on = k === aktif;
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel={`${KATALOG_SUTUN_ADLARI[k]}: ${adi(k)}. Değiştirmek için dokun`}
                onPress={() => setOdak(on ? null : k)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? colors.blue : '#D5DAE5',
                  backgroundColor: pressed ? '#F3F6FC' : colors.surface,
                  borderRadius: Math.min(radii.etiket, 999),
                  paddingVertical: on ? 6 : 7,
                  paddingHorizontal: on ? 11 : 12,
                })}
              >
                <T style={{ fontSize: 12, color: colors.muted }}>{KATALOG_SUTUN_ADLARI[k]}</T>
                <T style={{ fontSize: 13, fontWeight: '700' }}>{adi(k)}</T>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {aktif ? (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: kartOran(14),
            padding: 12,
            gap: 8,
            backgroundColor: colors.surface,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <T style={{ fontSize: 15, fontWeight: '800' }}>{KATALOG_SUTUN_ADLARI[aktif]}</T>
            <T style={{ fontSize: 12, color: colors.muted }}>{zorunlu ? 'Zorunlu' : 'İsteğe bağlı'}</T>
          </View>
          {(d?.secenekler.length ?? 0) > ARAMA_ESIGI ? (
            <TInput
              value={arama}
              onChangeText={(x) => setAramalar((a) => ({ ...a, [aktif]: x }))}
              placeholder={`${KATALOG_SUTUN_ADLARI[aktif]} ara`}
              accessibilityLabel={`${KATALOG_SUTUN_ADLARI[aktif]} ara`}
              autoCorrect={false}
              style={{
                borderWidth: 1,
                borderColor: '#D5DAE5',
                borderRadius: butonOran(12),
                padding: 10,
                fontSize: 15,
                backgroundColor: colors.surface,
              }}
            />
          ) : null}
          {zorunlu ? null : (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: gecildi(aktif) }}
              onPress={() => sec(aktif, null)}
              style={satir(gecildi(aktif))}
            >
              <T style={{ fontSize: 15, fontWeight: '700', color: colors.link }}>Fark etmez</T>
            </Pressable>
          )}
          {d?.yukleniyor && !d.secenekler.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
              <ActivityIndicator size="small" color={colors.blue} />
              <T style={{ fontSize: 13, color: colors.muted }}>Yükleniyor…</T>
            </View>
          ) : null}
          {d?.hata ? (
            <T accessibilityRole="alert" style={{ fontSize: 13, color: '#A3271F', fontWeight: '700' }}>
              {d.hata}
            </T>
          ) : null}
          {d && !d.yukleniyor && !d.hata && d.secenekler.length === 0 ? (
            <T style={{ fontSize: 13, color: colors.muted }}>Bu seçimde kayıt yok.</T>
          ) : null}
          {liste.map((x) => {
            const y = Number(x.deger);
            const on =
              aktif === 'yil'
                ? Boolean(secim.yil && y >= secim.yil.min && y <= secim.yil.max)
                : secim[aktif] === x.deger;
            return (
              <Pressable
                key={x.deger}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => (aktif === 'yil' ? yilSec(y) : sec(aktif, x.deger, x))}
                style={satir(on)}
              >
                <View style={{ flex: 1 }}>
                  <T style={{ fontSize: 15, fontWeight: on ? '700' : '500' }}>{x.ad}</T>
                  {x.alt ? <T style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{x.alt}</T> : null}
                </View>
              </Pressable>
            );
          })}
          {aktif === 'yil' && !tekYil ? (
            <View style={{ gap: 8 }}>
              <T style={{ fontSize: 12, color: colors.muted }}>Aralık için ikinci bir yıla dokun.</T>
              {secim.yil && sutunlar.indexOf('yil') < sutunlar.length - 1 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setOdak(null)}
                  style={{
                    alignSelf: 'flex-start',
                    backgroundColor: colors.blue,
                    borderRadius: butonOran(12),
                    paddingVertical: 10,
                    paddingHorizontal: 16,
                  }}
                >
                  <T style={{ color: colors.onBlue, fontWeight: '700' }}>Devam</T>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : (
        <T style={{ fontSize: 13, color: colors.muted }}>
          Seçim tamam. Değiştirmek için yukarıdaki bir seçime dokun.
        </T>
      )}
    </View>
  );
}
