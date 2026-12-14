import {
  BOYA_AYNA,
  BOYA_SEMA_GENISLIK,
  BOYA_SEMA_GOVDE,
  BOYA_SEMA_PARCALARI,
  BOYA_SEMA_RENK,
  BOYA_SEMA_SUSLER,
  BOYA_SEMA_TEKERLER,
  BOYA_SEMA_YUKSEKLIK,
  boyaGorunum,
  boyaLejanti,
  boyaYazisi,
  butonOran,
  type CategoryField,
  colors,
  ILLER,
  kartOran,
  PAINT_PARTS,
  PAINT_STATES,
  radii,
  sonrakiBoya,
} from '@rengarenk/shared';
import { type ReactNode, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { Ikon } from '../ikon';
import { T, TInput } from '../t';

/** Sihirbazın ortak mobil bileşenleri (SihirbazMobilAkis.dc.html, SihirbazMobil.dc.html) */

export const binlik = (n: number | null | undefined) =>
  n === null || n === undefined ? '' : new Intl.NumberFormat('tr-TR').format(n);
export const sayiOku = (s: string) => {
  const d = s.replace(/\D/g, '');
  return d ? Number(d) : undefined;
};

export const kartStil = {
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
} as const;

export const girdiStil = {
  borderWidth: 1,
  borderColor: '#D5DAE5',
  get borderRadius() {
    return butonOran(12);
  },
  padding: 11,
  fontSize: 15,
  get backgroundColor() {
    return colors.surface;
  },
} as const;

/**
 * Seçim işareti: tek seçimde yuvarlak, çoklu seçimde kare; seçilince mavi dolar (sahip isteği, 25 Kasım 2026: seçilecek
 * kutular düz yazı gibi duruyordu).
 */
export function SecimIsareti({ on, tur }: { on: boolean; tur: 'tek' | 'coklu' }) {
  const kare = tur === 'coklu';
  return (
    <View
      style={{
        width: 18,
        height: 18,
        borderRadius: kare ? Math.min(radii.etiket, 5) : 9,
        borderWidth: on ? 0 : 1.5,
        borderColor: '#AEB5C4',
        backgroundColor: on ? colors.blue : colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {on && kare ? (
        <Svg width={12} height={12} viewBox="0 0 12 12">
          <Path
            d="M2.5 6.2l2.3 2.3 4.7-5"
            fill="none"
            stroke={colors.onBlue}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : on ? (
        <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.onBlue }} />
      ) : null}
    </View>
  );
}

/**
 * Tutar kutusu ve altında "yok" düğmesi (sahip isteği, 14 Aralık 2026; web `TutarYaDaYok` ile aynı): tramerde
 * "Tramersiz olsun", takasta "Üstüne nakit vermeyeceğim". Düğme işaretliyken tutar girilemez ve değer 0 sayılır.
 */
export function TutarYaDaYok({
  ad,
  value,
  onChange,
  yokAd,
  yokYazi,
  placeholder,
}: {
  /** Erişilebilirlik adı ("Üstüne nakit") */
  ad: string;
  /** 0: "yok" seçili; boş: yanıtlanmadı */
  value: number | null | undefined;
  onChange: (v: number | undefined) => void;
  yokAd: string;
  yokYazi: string;
  placeholder?: string;
}) {
  const yok = value === 0;
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderStyle: yok ? 'dashed' : 'solid',
          borderColor: '#D5DAE5',
          borderRadius: butonOran(12),
          paddingHorizontal: 12,
          backgroundColor: yok ? '#F1F3F8' : colors.surface,
        }}
      >
        <TInput
          accessibilityLabel={ad}
          keyboardType="number-pad"
          editable={!yok}
          value={yok ? '' : binlik(value)}
          onChangeText={(s) => onChange(sayiOku(s))}
          placeholder={yok ? yokYazi : placeholder}
          placeholderTextColor={yok ? colors.muted : '#8A90A0'}
          style={{ flex: 1, paddingVertical: 12, fontSize: 16, fontWeight: '800' }}
        />
        <T style={{ fontWeight: '700', color: colors.muted }}>TL</T>
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: yok }}
        onPress={() => onChange(yok ? undefined : 0)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderWidth: yok ? 1.5 : 1,
          borderColor: yok ? colors.blue : '#D5DAE5',
          backgroundColor: yok ? '#EEF3FF' : colors.surface,
          borderRadius: butonOran(12),
          paddingVertical: 11,
          paddingHorizontal: 12,
        }}
      >
        <SecimIsareti on={yok} tur="coklu" />
        <T style={{ fontSize: 14, fontWeight: '700', color: yok ? colors.link : colors.ink }}>{yokAd}</T>
      </Pressable>
    </View>
  );
}

/**
 * Seçim çipi: seçiliyken 2 px mavi çerçeve ve açık mavi zemin. `tur` verilirse başında seçim işareti durur (sihirbazdaki
 * sorular); verilmezse sekme ya da eylem çipidir.
 */
export function Cip({
  on,
  children,
  onPress,
  hex,
  tur,
}: {
  on: boolean;
  children: ReactNode;
  onPress: () => void;
  hex?: string;
  tur?: 'tek' | 'coklu';
}) {
  return (
    <Pressable
      accessibilityRole={tur === 'coklu' ? 'checkbox' : tur ? 'radio' : 'button'}
      accessibilityState={tur ? { checked: on } : { selected: on }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: tur ? 8 : 6,
        borderWidth: on ? 2 : 1,
        borderColor: on ? colors.blue : '#D5DAE5',
        backgroundColor: on ? '#EEF3FF' : pressed ? '#F3F6FC' : colors.surface,
        borderRadius: radii.etiket,
        paddingVertical: tur ? (on ? 8 : 9) : on ? 7 : 8,
        paddingLeft: tur ? (on ? 9 : 10) : on ? 11 : 12,
        paddingRight: tur ? (on ? 13 : 14) : on ? 11 : 12,
      })}
    >
      {tur ? <SecimIsareti on={on} tur={tur} /> : null}
      {hex ? (
        <View
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: hex,
            borderWidth: 1,
            borderColor: '#AEB5C4',
          }}
        />
      ) : null}
      <T style={{ fontSize: 13.5, fontWeight: '700' }}>{children}</T>
    </Pressable>
  );
}

/** Aç-kapa (Sihirbaz 5. adım) */
export function Anahtar({
  on,
  onPress,
  disabled,
  label,
}: {
  on: boolean;
  onPress: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      onPress={disabled ? undefined : onPress}
      style={{
        width: 52,
        height: 30,
        borderRadius: radii.etiket,
        backgroundColor: on ? colors.green : '#C9CEDB',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: on ? 25 : 3,
          width: 24,
          height: 24,
          borderRadius: butonOran(12),
          backgroundColor: colors.surface,
        }}
      />
    </Pressable>
  );
}

/** Uzun listeler için arama yapılabilen seçici (il, ilçe, marka, seri, model) */
export function Secici({
  etiket,
  deger,
  secenekler,
  onSec,
  bos = 'Seç',
  disabled,
}: {
  etiket: string;
  deger?: string;
  secenekler: { key: string; ad: string }[];
  onSec: (key: string | undefined) => void;
  bos?: string;
  disabled?: boolean;
}) {
  const [acik, setAcik] = useState(false);
  const [ara, setAra] = useState('');
  const kucuk = (s: string) => s.toLocaleLowerCase('tr-TR');
  const liste = ara ? secenekler.filter((x) => kucuk(x.ad).includes(kucuk(ara))) : secenekler;
  const secili = secenekler.find((x) => x.key === deger);
  return (
    <View style={{ flex: 1 }}>
      <T style={{ fontSize: 13, fontWeight: '800', marginBottom: 6 }}>{etiket}</T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${etiket}: ${secili?.ad ?? bos}`}
        disabled={disabled}
        onPress={() => setAcik(true)}
        style={{
          ...girdiStil,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          opacity: disabled ? 0.55 : 1,
        }}
      >
        <T style={{ fontSize: 15, color: secili ? colors.ink : '#8A91A3', flex: 1 }} numberOfLines={1}>
          {secili?.ad ?? bos}
        </T>
        <T style={{ color: colors.muted }}>▾</T>
      </Pressable>
      <Modal visible={acik} animationType="slide" onRequestClose={() => setAcik(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              padding: 12,
              borderBottomWidth: 1,
              borderBottomColor: colors.line,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kapat"
              onPress={() => setAcik(false)}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ikon d="kapat" />
            </Pressable>
            <TInput
              value={ara}
              onChangeText={setAra}
              placeholder={`${etiket} ara`}
              autoFocus
              style={{ ...girdiStil, flex: 1 }}
            />
          </View>
          <FlatList
            data={[{ key: '', ad: bos }, ...liste]}
            keyExtractor={(x) => x.key || 'bos'}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onSec(item.key || undefined);
                  setAcik(false);
                  setAra('');
                }}
                style={{
                  paddingVertical: 14,
                  paddingHorizontal: 18,
                  borderBottomWidth: 1,
                  borderBottomColor: '#EEF0F5',
                  backgroundColor: item.key === deger ? '#EEF3FF' : colors.surface,
                }}
              >
                <T
                  style={{
                    fontSize: 15,
                    fontWeight: item.key === deger ? '800' : '600',
                    color: item.key ? colors.ink : colors.muted,
                  }}
                >
                  {item.ad}
                </T>
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

/** İl ve ilçe */
export function Konum({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const v = (value as { il?: string; ilce?: string } | undefined) ?? {};
  const il = ILLER.find((i) => i.ad === v.il);
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Secici
        etiket="İl"
        deger={v.il}
        secenekler={ILLER.map((i) => ({ key: i.ad, ad: i.ad }))}
        onSec={(k) => onChange(k ? { il: k } : undefined)}
      />
      <Secici
        etiket="İlçe"
        deger={v.ilce}
        bos={il ? 'Tüm ilçeler' : 'Önce il seç'}
        disabled={!il}
        secenekler={(il?.ilceler ?? []).map((x) => ({ key: x, ad: x }))}
        onSec={(k) => onChange({ il: v.il, ...(k ? { ilce: k } : {}) })}
      />
    </View>
  );
}

/** Şemadaki bir alan (seçim, aralık, sayı, evet/hayır, metin, tarih aralığı, konum) */
export function Alan({
  f,
  value,
  onChange,
  hata,
  farkEtmez,
  gecildi,
}: {
  f: CategoryField;
  value: unknown;
  onChange: (v: unknown) => void;
  hata?: string;
  /** Verilirse soru "Fark etmez" ile geçilebilir (sihirbazda sıradaki soru açılır) */
  farkEtmez?: () => void;
  /** "Fark etmez" seçildi */
  gecildi?: boolean;
}) {
  const baslik = (
    <T style={{ fontSize: 14, fontWeight: '800', marginBottom: 8 }}>
      {f.key === 'km' ? 'En fazla kilometre' : f.label}
      {f.unit && f.type === 'range' ? ` (${f.unit})` : ''}
    </T>
  );
  const alt = hata ? (
    <T
      accessibilityRole="alert"
      style={{ fontSize: 12.5, color: '#A3271F', fontWeight: '700', marginTop: 6 }}
    >
      {hata}
    </T>
  ) : f.help ? (
    <T style={{ fontSize: 12.5, color: colors.muted, marginTop: 6 }}>{f.help}</T>
  ) : null;
  let govde: ReactNode = null;
  if (f.type === 'multiselect' || f.type === 'select') {
    const coklu = f.type === 'multiselect';
    const secili = coklu ? ((value as string[] | undefined) ?? []) : value ? [value as string] : [];
    govde = (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(f.options ?? []).map((o) => (
          <Cip
            key={o.value}
            on={secili.includes(o.value)}
            hex={o.hex}
            tur={coklu ? 'coklu' : 'tek'}
            onPress={() => {
              if (!coklu) return onChange(secili[0] === o.value ? undefined : o.value);
              const next = secili.includes(o.value)
                ? secili.filter((x) => x !== o.value)
                : [...secili, o.value];
              onChange(next.length ? next : undefined);
            }}
          >
            {o.label}
          </Cip>
        ))}
        {coklu && farkEtmez ? (
          <Cip
            tur="coklu"
            on={secili.length === 0 && (gecildi ?? true)}
            onPress={() => {
              onChange(undefined);
              farkEtmez();
            }}
          >
            Fark etmez
          </Cip>
        ) : null}
      </View>
    );
  } else if (f.type === 'boolean') {
    const v = value as boolean | undefined;
    govde = (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Cip tur="tek" on={v === true} onPress={() => onChange(v === true ? undefined : true)}>
          Evet
        </Cip>
        <Cip tur="tek" on={v === false} onPress={() => onChange(v === false ? undefined : false)}>
          Hayır
        </Cip>
        <Cip
          tur="tek"
          on={v === undefined && (gecildi ?? true)}
          onPress={() => {
            onChange(undefined);
            farkEtmez?.();
          }}
        >
          Fark etmez
        </Cip>
      </View>
    );
  } else if (f.type === 'range' && f.key === 'butce') {
    // Bütçe tek rakam (sahip isteği, 17 Kasım 2026): üst sınır olarak `max`a yazılır; eski aralıkta en çok gösterilir
    const v = (value as { min?: number; max?: number } | undefined) ?? {};
    govde = (
      <TInput
        accessibilityLabel={f.label}
        keyboardType="number-pad"
        placeholder="Ör. 1.500.000"
        value={binlik(v.max ?? v.min)}
        onChangeText={(s) => {
          const n = sayiOku(s);
          onChange(n === undefined ? undefined : { max: n });
        }}
        style={girdiStil}
      />
    );
    return (
      <View>
        {baslik}
        {govde}
        {alt ?? (
          <T style={{ fontSize: 12.5, color: colors.muted, marginTop: 6 }}>
            Aracı en çok bu tutara almak istiyorsun; satıcılar bu bütçeye uyan araçlarla yazar.
          </T>
        )}
      </View>
    );
  } else if (f.type === 'range') {
    const v = (value as { min?: number; max?: number } | undefined) ?? {};
    const para = f.unit === 'TL' || (f.max ?? 0) > 10_000;
    const set = (k: 'min' | 'max', s: string) => {
      const next = { ...v, [k]: sayiOku(s) };
      if (next.min === undefined) delete next.min;
      if (next.max === undefined) delete next.max;
      onChange(next.min === undefined && next.max === undefined ? undefined : next);
    };
    govde = (
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['min', 'max'] as const).map((k) => (
          <View key={k} style={{ flex: 1 }}>
            <T style={{ fontSize: 12, color: colors.muted, fontWeight: '700' }}>
              {k === 'min'
                ? f.key === 'yil'
                  ? 'En eski'
                  : 'En az'
                : f.key === 'yil'
                  ? 'En yeni'
                  : 'En fazla'}
            </T>
            <TInput
              accessibilityLabel={`${f.label} ${k === 'min' ? 'en az' : 'en çok'}`}
              keyboardType="number-pad"
              value={para ? binlik(v[k]) : v[k] === undefined ? '' : String(v[k])}
              onChangeText={(s) => set(k, s)}
              style={{ ...girdiStil, marginTop: 4 }}
            />
          </View>
        ))}
      </View>
    );
  } else if (f.type === 'number' && f.key === 'tramer') {
    return (
      <View>
        <T style={{ fontSize: 14, fontWeight: '800', marginBottom: 8 }}>En fazla tramer tutarı</T>
        <TutarYaDaYok
          ad="En fazla tramer tutarı"
          value={value as number | undefined}
          onChange={onChange}
          yokAd="Tramersiz olsun"
          yokYazi="Tramersiz araç isteniyor"
          placeholder="Ör. 25.000"
        />
        {alt}
      </View>
    );
  } else if (f.type === 'number') {
    const v = value as number | undefined;
    govde = (
      <TInput
        accessibilityLabel={f.label}
        keyboardType="number-pad"
        value={(f.max ?? 0) >= 10_000 ? binlik(v) : v === undefined ? '' : String(v)}
        onChangeText={(s) => onChange(sayiOku(s))}
        style={girdiStil}
      />
    );
  } else if (f.type === 'text') {
    govde = (
      <TInput
        accessibilityLabel={f.label}
        multiline
        numberOfLines={4}
        maxLength={2000}
        value={(value as string | undefined) ?? ''}
        onChangeText={(s) => onChange(s || undefined)}
        style={{ ...girdiStil, minHeight: 96, textAlignVertical: 'top' }}
      />
    );
  } else if (f.type === 'location') {
    return (
      <View>
        {f.key !== 'konum' ? baslik : null}
        <Konum value={value} onChange={onChange} />
        {alt}
      </View>
    );
  } else if (f.type === 'daterange') {
    const v = (value as { from?: string; to?: string } | undefined) ?? {};
    // "GG.AA.YYYY SS:DD" yazılır, İstanbul saatiyle ISO'ya çevrilir
    const oku = (s: string) => {
      const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(s.trim());
      if (!m) return undefined;
      const d = new Date(
        `${m[3]}-${m[2]?.padStart(2, '0')}-${m[1]?.padStart(2, '0')}T${(m[4] ?? '10').padStart(2, '0')}:${m[5] ?? '00'}:00+03:00`,
      );
      return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
    };
    const yaz = (iso?: string) =>
      iso
        ? new Intl.DateTimeFormat('tr-TR', {
            timeZone: 'Europe/Istanbul',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
            .format(new Date(iso))
            .replace(',', '')
        : '';
    govde = (
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['from', 'to'] as const).map((k) => (
          <View key={k} style={{ flex: 1 }}>
            <T style={{ fontSize: 12, color: colors.muted, fontWeight: '700' }}>
              {k === 'from' ? 'Alış' : 'İade'}
            </T>
            <TInput
              accessibilityLabel={k === 'from' ? 'Alış tarihi' : 'İade tarihi'}
              placeholder="GG.AA.YYYY SS:DD"
              defaultValue={yaz(v[k])}
              onEndEditing={(e) => {
                const iso = oku(e.nativeEvent.text);
                const next = { ...v, [k]: iso };
                onChange(next.from || next.to ? next : undefined);
              }}
              style={{ ...girdiStil, marginTop: 4 }}
            />
          </View>
        ))}
      </View>
    );
  }
  return (
    <View>
      {baslik}
      {govde}
      {alt}
    </View>
  );
}

/**
 * Üstten açılmış araç şeması (ortak çizim `boya-semasi.ts`, web ile aynı; sahibin şeması, 7 Aralık 2026): boyalıda B,
 * lokal boyalıda LB, değişende D, orijinalde "Orijinal" yazar (`boyaYazisi`). `onParca` verilirse parçaya dokununca durumu değişir. Değeri olmayan parça
 * orijinaldir. Lejant şemanın üstünde.
 */
export function AracSemasi({
  parts,
  width = 260,
  lejant = false,
  onParca,
}: {
  parts: Record<string, string | undefined>;
  width?: number;
  lejant?: boolean;
  onParca?: (key: string) => void;
}) {
  const parca = (p: (typeof BOYA_SEMA_PARCALARI)[number]) => {
    const g = boyaGorunum(parts[p.key]);
    const ad = PAINT_PARTS.find((x) => x.key === p.key)?.ad ?? p.key;
    return (
      <Path
        key={p.key}
        d={p.d}
        fill={g.dolgu}
        stroke="#FFFFFF"
        strokeWidth={2}
        onPress={onParca ? () => onParca(p.key) : undefined}
        accessibilityLabel={ad}
      />
    );
  };
  const sus = (s: { d: string }, renk: string) => <Path key={s.d} d={s.d} fill={renk} />;
  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      {lejant ? <BoyaLejanti /> : null}
      <Svg
        width={width}
        height={(width * BOYA_SEMA_YUKSEKLIK) / BOYA_SEMA_GENISLIK}
        viewBox={`0 0 ${BOYA_SEMA_GENISLIK} ${BOYA_SEMA_YUKSEKLIK}`}
        accessibilityLabel="Parça bazında boya ve değişen, üstten araç şeması"
      >
        <G pointerEvents="none">
          {BOYA_SEMA_GOVDE.filter((s) => !s.ayna).map((s) => sus(s, BOYA_SEMA_RENK.govde))}
          <G transform={BOYA_AYNA}>
            {BOYA_SEMA_GOVDE.filter((s) => s.ayna).map((s) => sus(s, BOYA_SEMA_RENK.govde))}
          </G>
        </G>
        {BOYA_SEMA_PARCALARI.filter((p) => !p.ayna).map(parca)}
        <G transform={BOYA_AYNA}>{BOYA_SEMA_PARCALARI.filter((p) => p.ayna).map(parca)}</G>
        <G pointerEvents="none">
          {BOYA_SEMA_SUSLER.filter((s) => !s.ayna).map((s) => sus(s, BOYA_SEMA_RENK.cam))}
          <G transform={BOYA_AYNA}>
            {BOYA_SEMA_SUSLER.filter((s) => s.ayna).map((s) => sus(s, BOYA_SEMA_RENK.cam))}
          </G>
          {BOYA_SEMA_TEKERLER.map((t) => (
            <Circle
              key={`${t.cx}-${t.cy}-${t.ayna ? 'sag' : 'sol'}`}
              cx={t.ayna ? BOYA_SEMA_GENISLIK - t.cx : t.cx}
              cy={t.cy}
              r={t.r}
              fill={BOYA_SEMA_RENK.teker}
              stroke="#FFFFFF"
              strokeWidth={3}
            />
          ))}
          {BOYA_SEMA_PARCALARI.map((p) => {
            const y = boyaYazisi(p, parts[p.key]);
            return (
              <SvgText
                key={p.key}
                x={y.x}
                y={y.y + y.boy * 0.36}
                textAnchor="middle"
                fontSize={y.boy}
                fontWeight={y.kalin ? '800' : '600'}
                transform={y.dik ? `rotate(90 ${y.x} ${y.y})` : undefined}
                fill={y.renk}
              >
                {y.yazi}
              </SvgText>
            );
          })}
        </G>
      </Svg>
    </View>
  );
}

/** Şemanın renk açıklaması (sahibin şeması): Orijinal, Lokal Boyalı, Boyalı, Değişen */
export function BoyaLejanti() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
      {boyaLejanti().map((s) => (
        <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{
              width: 14,
              height: 14,
              borderRadius: 2,
              backgroundColor: s.renk,
            }}
          />
          <T style={{ fontSize: 13, fontWeight: '700', color: s.renk }}>{s.ad}</T>
        </View>
      ))}
    </View>
  );
}

/** Parça parça boya ve değişen seçimi (SihirbazMobil.dc.html) */
export function ParcaSecimi({
  value,
  onChange,
  beyan,
}: {
  /** `limit` yalnızca eski taleplerde; yeni seçimde atılır */
  value?: { limit?: number; parts: Record<string, string> };
  onChange: (v: { parts: Record<string, string> }) => void;
  /** Portföy aracı: her parçanın gerçek durumu girilir; "kabul" düğmeleri yoktur */
  beyan?: boolean;
}) {
  // "Toplamda en fazla kaç parça" sorusu yok (sahip isteği, 14 Aralık 2026); eşleşmede parça başına kabul bakılır
  const v = { parts: value?.parts ?? {} };
  const hepsi = (k: string) => onChange({ parts: Object.fromEntries(PAINT_PARTS.map((p) => [p.key, k])) });
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(beyan
          ? [['orijinal', 'Tümü orijinal']]
          : [
              ['orijinal', 'Tümü orijinal olsun'],
              ['lokal', 'Tümünde lokal boya kabul'],
              ['boya', 'Tümünde boya kabul'],
            ]
        ).map(([k, ad]) => (
          <Cip key={k} on={false} onPress={() => hepsi(k as string)}>
            {ad}
          </Cip>
        ))}
      </View>
      <View style={{ ...kartStil, marginTop: 14, alignItems: 'center', gap: 10 }}>
        <AracSemasi
          parts={v.parts}
          lejant
          onParca={(k) => onChange({ parts: { ...v.parts, [k]: sonrakiBoya(v.parts[k]) } })}
        />
        <T style={{ fontSize: 12, color: colors.muted }}>Parçaya dokunarak da değiştirebilirsin.</T>
      </View>
      <View style={{ ...kartStil, marginTop: 12, padding: 0 }}>
        {PAINT_PARTS.map((p, i) => (
          <View key={p.key} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: '#EEF0F5' }}>
            <T style={{ fontSize: 14, fontWeight: '600', marginBottom: 6 }}>{p.ad}</T>
            <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
              {PAINT_STATES.map((s) => {
                const on = (v.parts[p.key] ?? 'orijinal') === s.key;
                return (
                  <Pressable
                    key={s.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${p.ad}: ${s.ad}`}
                    onPress={() => onChange({ parts: { ...v.parts, [p.key]: s.key } })}
                    style={{
                      borderWidth: on ? 1.5 : 1,
                      borderColor: on ? '#4A5064' : '#D5DAE5',
                      backgroundColor: on ? s.renk : colors.surface,
                      borderRadius: butonOran(8),
                      paddingVertical: 6,
                      paddingHorizontal: 9,
                    }}
                  >
                    <T
                      style={{
                        fontSize: 12.5,
                        fontWeight: on ? '800' : '600',
                        color: on ? s.yazi : colors.muted,
                      }}
                    >
                      {s.ad}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
