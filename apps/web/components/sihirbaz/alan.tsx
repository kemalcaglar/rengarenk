'use client';

import { type CategoryField, ILLER } from '@rengarenk/shared';
import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { binlik, sayiOku } from '../../lib/istemci';
import stil from './alan.module.css';
import { ButceKaydirici, useButceKolu } from './deney';

/** Sihirbazdaki ortak ölçüler (Sihirbaz.dc.html) */
export const etiket: CSSProperties = { display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 8 };
export const kutu: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid #D5DAE5',
  borderRadius: 'calc(var(--rr-buton-kose) * 12 / 14)',
  padding: 12,
  fontSize: 14,
  background: 'var(--rr-kart, #FFFFFF)',
  color: 'var(--rr-murekkep, #1E2333)',
  fontFamily: 'inherit',
};

/**
 * Seçim işareti: tek seçimde yuvarlak, çoklu seçimde kare; seçilince mavi dolar (sahip isteği, 25 Kasım 2026: seçilecek
 * kutular düz yazı gibi duruyordu). Mobilde aynı adla.
 */
export function SecimIsareti({ on, tur }: { on: boolean; tur: 'tek' | 'coklu' }) {
  const kare = tur === 'coklu';
  return (
    <span
      aria-hidden="true"
      className={cx(stil.metin1, kare ? stil.metin2 : stil.metin3, on ? stil.metin4 : stil.metin5)}
    >
      {on && kare ? (
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path
            d="M2.5 6.2l2.3 2.3 4.7-5"
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={stil.gorsel1}
          />
        </svg>
      ) : on ? (
        <span className={stil.metin6} />
      ) : null}
    </span>
  );
}

/**
 * Tutar kutusu ve yanında "yok" düğmesi (sahip isteği, 14 Aralık 2026): tramerde "Tramersiz olsun", takasta "Üstüne
 * nakit vermeyeceğim". Düğme işaretliyken tutar girilemez ve değer 0 sayılır. Mobilde aynı adla.
 */
export function TutarYaDaYok({
  id,
  etiket: ad,
  value,
  onChange,
  yokAd,
  yokYazi,
  placeholder,
}: {
  id: string;
  etiket: string;
  /** 0: "yok" seçili; boş: yanıtlanmadı */
  value: number | null | undefined;
  onChange: (v: number | undefined) => void;
  /** Düğmenin yazısı ("Tramersiz olsun") */
  yokAd: string;
  /** Düğme işaretliyken kutuda görünen yazı ("Tramersiz") */
  yokYazi: string;
  placeholder?: string;
}) {
  const yok = value === 0;
  return (
    <div>
      <label htmlFor={id} className={stil.etiket1}>
        {ad}
      </label>
      <div className={stil.tutarSatir}>
        <div className={cx(stil.tutarKutu, yok ? stil.tutarKapali : undefined)}>
          <input
            id={id}
            inputMode="numeric"
            disabled={yok}
            value={yok ? '' : binlik(value ?? undefined)}
            placeholder={yok ? yokYazi : placeholder}
            onChange={(e) => {
              const n = sayiOku(e.target.value);
              // 0 yazmak da "yok" demektir; düğme işaretlenir
              onChange(n);
            }}
            className={stil.tutarGirdi}
          />
          <span className={stil.tutarTl}>TL</span>
        </div>
        <button
          type="button"
          aria-pressed={yok}
          onClick={() => onChange(yok ? undefined : 0)}
          className={cx(stil.yokDugme, yok ? stil.yokDugmeOn : undefined)}
        >
          <SecimIsareti on={yok} tur="coklu" />
          {yokAd}
        </button>
      </div>
    </div>
  );
}

/**
 * Yuvarlak seçim çipi (Yakıt, Vites …); `hex` verilirse renk noktası, `alt` verilirse ikinci satır. `tur` verilirse
 * başında seçim işareti durur (sihirbazdaki sorular); verilmezse eylem çipidir.
 */
export function Cip({
  on,
  children,
  hex,
  alt,
  tur,
  onClick,
}: {
  on: boolean;
  children: ReactNode;
  hex?: string;
  alt?: string;
  tur?: 'tek' | 'coklu';
  onClick: () => void;
}) {
  const kare = Boolean(alt);
  const altSatir = alt ? (
    <span className={cx(stil.metin7, on ? stil.metin8 : stil.metin9)}>{alt}</span>
  ) : null;
  // İşaretli çipte sol boşluk işarete göre biraz daha dar
  const sol = (px: number) => (tur ? px - 4 : px);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="rr-cip"
      style={{
        display: hex || tur ? 'inline-flex' : 'inline-block',
        alignItems: 'center',
        gap: tur ? 9 : 7,
        textAlign: 'left',
        // Seçili olmayanın çerçeve ve zemini globals.css'te (.rr-cip; üstüne gelince değişir)
        ...(on ? { border: '1.5px solid var(--rr-mavi, #5B8CFF)', background: '#EEF3FF' } : {}),
        borderRadius: kare ? 'var(--rr-buton-kose)' : 'var(--rr-etiket-kose)',
        padding: kare
          ? on
            ? `9px 14px 9px ${sol(14)}px`
            : `9.5px 14.5px 9.5px ${sol(14.5)}px`
          : hex
            ? on
              ? '7px 13px 7px 8px'
              : '7.5px 13.5px 7.5px 8.5px'
            : on
              ? `8px 14px 8px ${sol(14)}px`
              : `8.5px 14.5px 8.5px ${sol(14.5)}px`,
        fontSize: 13,
        fontWeight: on ? 600 : 500,
        color: on ? 'var(--rr-murekkep, #1E2333)' : '#3A4052',
        cursor: 'pointer',
        fontFamily: 'inherit',
      }}
    >
      {tur ? <SecimIsareti on={on} tur={tur} /> : null}
      {hex ? <span aria-hidden="true" className={stil.metin10} style={{ background: hex }} /> : null}
      {tur && alt ? (
        <span>
          {children}
          {altSatir}
        </span>
      ) : (
        <>
          {children}
          {altSatir}
        </>
      )}
    </button>
  );
}

/** Aç-kapa (Sihirbaz 5. adım: telefon, WhatsApp) */
export function Anahtar({
  on,
  label,
  renk = 'var(--rr-mavi, #5B8CFF)',
  disabled,
  onClick,
}: {
  on: boolean;
  label: string;
  renk?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cx(stil.dugme1, disabled ? stil.dugme2 : stil.dugme3)}
      style={{ background: on ? renk : '#C9CFDB' }}
    >
      <span className={cx(stil.metin11, on ? stil.metin12 : stil.metin13)} />
    </button>
  );
}

type Aralik = { min?: number; max?: number };

/** Şemadaki bir alanı çizer. Katalog, boya ve konum alanları kendi bileşenleriyle gelir. */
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
  const id = `alan-${f.key}`;
  const ad = `${f.label}${f.unit && f.type !== 'number' ? ` (${f.unit})` : ''}`;
  const butceKolu = useButceKolu();
  const alt = hata ? (
    <span role="alert" className={stil.metin14}>
      {hata}
    </span>
  ) : f.help ? (
    <span className={stil.metin15}>{f.help}</span>
  ) : null;

  if (f.type === 'multiselect' || (f.type === 'select' && (f.options?.length ?? 0) <= 10)) {
    const coklu = f.type === 'multiselect';
    const secili = coklu ? ((value as string[] | undefined) ?? []) : value ? [value as string] : [];
    const renkli = f.options?.some((o) => o.hex);
    const sec = (v: string) => {
      if (coklu) {
        const next = secili.includes(v) ? secili.filter((x) => x !== v) : [...secili, v];
        onChange(next.length ? next : undefined);
      } else onChange(secili[0] === v ? undefined : v);
    };
    return (
      <div>
        <span className={stil.metin16}>{ad}</span>
        <div className={stil.kutu1}>
          {(f.options ?? []).map((o) => (
            <Cip
              key={o.value}
              on={secili.includes(o.value)}
              hex={o.hex}
              tur={coklu ? 'coklu' : 'tek'}
              onClick={() => sec(o.value)}
            >
              {o.label}
            </Cip>
          ))}
          {coklu && (renkli || farkEtmez) ? (
            <Cip
              on={secili.length === 0 && (gecildi ?? true)}
              hex={renkli ? '#F3F5FA' : undefined}
              tur="coklu"
              onClick={() => {
                onChange(undefined);
                farkEtmez?.();
              }}
            >
              Fark etmez
            </Cip>
          ) : null}
        </div>
        {alt}
      </div>
    );
  }
  if (f.type === 'select') {
    return (
      <div>
        <label htmlFor={id} className={stil.etiket1}>
          {ad}
        </label>
        <select
          id={id}
          value={(value as string | undefined) ?? ''}
          onChange={(e) => onChange(e.target.value || undefined)}
          className={stil.girdi1}
        >
          <option value="">Seçin</option>
          {(f.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {alt}
      </div>
    );
  }
  if (f.type === 'boolean') {
    const v = value as boolean | undefined;
    return (
      <div>
        <span className={stil.metin16}>{f.label}</span>
        <div className={stil.kutu1}>
          <Cip tur="tek" on={v === true} onClick={() => onChange(v === true ? undefined : true)}>
            Evet
          </Cip>
          <Cip tur="tek" on={v === false} onClick={() => onChange(v === false ? undefined : false)}>
            Hayır
          </Cip>
          <Cip
            tur="tek"
            on={v === undefined && (gecildi ?? true)}
            onClick={() => {
              onChange(undefined);
              farkEtmez?.();
            }}
          >
            Fark etmez
          </Cip>
        </div>
        {alt}
      </div>
    );
  }
  // Bütçe adımı deneyinin A kolu: kaydırıcı (B kolu ve varsayılan: tasarımdaki iki kutu)
  if (f.type === 'range' && f.key === 'butce' && butceKolu === 'A') {
    return (
      <ButceKaydirici
        id={id}
        ad={ad}
        deger={(value as Aralik | undefined) ?? {}}
        onChange={onChange}
        alt={alt}
      />
    );
  }
  // Bütçe tek rakam (sahip isteği, 17 Kasım 2026): üst sınır olarak `max`a yazılır
  if (f.type === 'range' && f.key === 'butce') {
    const v = (value as Aralik | undefined) ?? {};
    return (
      <div className={stil.kutu2}>
        <label htmlFor={id} className={stil.etiket1}>
          {ad}
        </label>
        <input
          id={id}
          inputMode="numeric"
          placeholder="Ör. 1.500.000"
          value={binlik(v.max ?? v.min)}
          onChange={(e) => {
            const n = sayiOku(e.target.value);
            onChange(n === undefined ? undefined : { max: n });
          }}
          className={stil.girdi2}
        />
        {alt ?? (
          <span className={stil.metin15}>
            Aracı en çok bu tutara almak istiyorsunuz; satıcılar bu bütçeye uyan araçlarla yazar.
          </span>
        )}
      </div>
    );
  }
  if (f.type === 'range') {
    const v = (value as Aralik | undefined) ?? {};
    const para = f.unit === 'TL' || (f.max ?? 0) > 10_000;
    const set = (k: 'min' | 'max', s: string) => {
      const n = sayiOku(s);
      const next = { ...v, [k]: n };
      if (next.min === undefined) delete next.min;
      if (next.max === undefined) delete next.max;
      onChange(next.min === undefined && next.max === undefined ? undefined : next);
    };
    return (
      <div>
        <span className={stil.etiket1}>{ad}</span>
        <div className={cx(stil.kutu3, f.key === 'butce' ? stil.kutu2 : undefined)}>
          <label htmlFor={`${id}-1`} className={stil.etiket2}>
            En az {f.label.toLocaleLowerCase('tr-TR')}
          </label>
          <input
            id={`${id}-1`}
            inputMode="numeric"
            placeholder="En az"
            value={para ? binlik(v.min) : (v.min ?? '')}
            onChange={(e) => set('min', e.target.value)}
            className={stil.girdi3}
          />
          <span className={stil.metin17}>–</span>
          <label htmlFor={`${id}-2`} className={stil.etiket2}>
            En çok {f.label.toLocaleLowerCase('tr-TR')}
          </label>
          <input
            id={`${id}-2`}
            inputMode="numeric"
            placeholder="En çok"
            value={para ? binlik(v.max) : (v.max ?? '')}
            onChange={(e) => set('max', e.target.value)}
            className={stil.girdi3}
          />
        </div>
        {alt}
      </div>
    );
  }
  if (f.type === 'number' && f.key === 'tramer') {
    return (
      <div>
        <TutarYaDaYok
          id={id}
          etiket="En fazla tramer tutarı"
          value={value as number | undefined}
          onChange={onChange}
          yokAd="Tramersiz olsun"
          yokYazi="Tramersiz araç isteniyor"
          placeholder="Ör. 25.000"
        />
        {alt}
      </div>
    );
  }
  if (f.type === 'number') {
    const v = value as number | undefined;
    return (
      <div>
        <label htmlFor={id} className={stil.etiket1}>
          {f.key === 'km' ? 'En fazla kilometre' : f.label}
          {f.unit && f.key !== 'km' ? ` (${f.unit})` : ''}
        </label>
        <input
          id={id}
          inputMode="numeric"
          value={(f.max ?? 0) >= 10_000 ? binlik(v) : (v ?? '')}
          onChange={(e) => onChange(sayiOku(e.target.value))}
          className={stil.girdi2}
        />
        {alt}
      </div>
    );
  }
  if (f.type === 'text') {
    return (
      <div>
        <label htmlFor={id} className={stil.etiket1}>
          {f.label}
        </label>
        <textarea
          id={id}
          rows={f.key === 'aciklama' ? 4 : 2}
          maxLength={2000}
          value={(value as string | undefined) ?? ''}
          onChange={(e) => onChange(e.target.value || undefined)}
          className={stil.girdi4}
        />
        {f.key === 'aciklama' ? (
          <span className={stil.metin18}>
            Telefon numarası, IBAN veya bağlantı yazmayın; iletişim bilgileri aşağıdaki ayarlarla paylaşılır.
          </span>
        ) : (
          alt
        )}
      </div>
    );
  }
  if (f.type === 'location') return <Konum f={f} value={value} onChange={onChange} hata={hata} />;
  if (f.type === 'daterange') {
    const v = (value as { from?: string; to?: string } | undefined) ?? {};
    const yerel = (iso?: string) =>
      iso
        ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60_000)
            .toISOString()
            .slice(0, 16)
        : '';
    const set = (k: 'from' | 'to', s: string) => {
      const next = { ...v, [k]: s ? new Date(s).toISOString() : undefined };
      onChange(next.from || next.to ? next : undefined);
    };
    return (
      <div>
        <span className={stil.etiket1}>{f.label}</span>
        <div className={stil.kutu4}>
          <label htmlFor={`${id}-1`} className={stil.etiket2}>
            Alış
          </label>
          <input
            id={`${id}-1`}
            type="datetime-local"
            value={yerel(v.from)}
            onChange={(e) => set('from', e.target.value)}
            className={stil.girdi5}
          />
          <span className={stil.metin17}>–</span>
          <label htmlFor={`${id}-2`} className={stil.etiket2}>
            İade
          </label>
          <input
            id={`${id}-2`}
            type="datetime-local"
            value={yerel(v.to)}
            onChange={(e) => set('to', e.target.value)}
            className={stil.girdi5}
          />
        </div>
        {alt}
      </div>
    );
  }
  return null;
}

/** İl ve ilçe seçimi (81 il, 973 ilçe) */
export function Konum({
  f,
  value,
  onChange,
  hata,
}: {
  f: CategoryField;
  value: unknown;
  onChange: (v: unknown) => void;
  hata?: string;
}) {
  const v = (value as { il?: string; ilce?: string } | undefined) ?? {};
  const il = ILLER.find((i) => i.ad === v.il);
  const ikinci = f.key !== 'konum';
  return (
    <div className={cx(ikinci ? undefined : stil.kutu5)}>
      {ikinci ? <span className={stil.etiket1}>{f.label}</span> : null}
      <div className={stil.kutu6}>
        <div>
          <label htmlFor={`${f.key}-il`} className={stil.etiket1}>
            İl
          </label>
          <select
            id={`${f.key}-il`}
            value={v.il ?? ''}
            onChange={(e) => onChange(e.target.value ? { il: e.target.value } : undefined)}
            className={stil.girdi1}
          >
            <option value="">Seçin</option>
            {ILLER.map((i) => (
              <option key={i.plaka} value={i.ad}>
                {i.ad}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${f.key}-ilce`} className={stil.etiket1}>
            İlçe
          </label>
          <select
            id={`${f.key}-ilce`}
            value={v.ilce ?? ''}
            disabled={!il}
            onChange={(e) => onChange({ il: v.il, ...(e.target.value ? { ilce: e.target.value } : {}) })}
            className={stil.girdi1}
          >
            <option value="">{il ? 'Tüm ilçeler' : 'Önce il seçin'}</option>
            {(il?.ilceler ?? []).map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </div>
      </div>
      {hata ? (
        <span role="alert" className={stil.metin14}>
          {hata}
        </span>
      ) : null}
    </div>
  );
}
