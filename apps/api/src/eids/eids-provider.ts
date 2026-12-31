import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';

/**
 * EİDS (Elektronik İlan Doğrulama Sistemi, Ticaret Bakanlığı; yönetmelik m.22). Bakanlığın iki belgesine göre:
 *
 * - Faz 1 (kimlik): kişi `https://eids.ticaret.gov.tr/oturum?firmaKodu=…` adresinden e-Devlet'e girer, Bakanlık
 *   bildirdiğimiz dönüş adresine `?yetkiKodu=…&durum=…` ile döner. Yetki kodu 20 karakter, 2 dakika geçerli.
 *   `POST /EidsApi/Kullanici/GetKullaniciKodu` (Basic Auth) yetki kodu, kodla doğrulanmış telefon ve galeride vergi
 *   no ile kişinin adını, soyadını ve kullanıcı kodunu (GUID) verir.
 * - Faz 2 (araç): `POST /EidsAracApi` (Basic Auth + IP yetkisi) firma kodu, kullanıcı kodu ve plakayla anında yanıt
 *   verir: marka, ticari ad, model yılı ve ilan süresi; yetki yoksa ERR-300.
 */
export interface EidsKimlik {
  ad: string;
  soyad: string;
  kullaniciKodu: string;
}

export type KimlikSonucu = ({ ok: true } & EidsKimlik) | { ok: false; kod: string | null; mesaj: string };

export interface EidsArac {
  marka: string;
  ticariAd: string;
  modelYili: string;
  /** Araç sahibinin verdiği yetkinin sonu: bu tarihte ilan kalkar ya da yeniden sorulur */
  ilanSuresi: Date | null;
}

export type AracSonucu =
  | ({ durum: 'yetkili' } & EidsArac)
  | { durum: 'yetkisiz'; kod: string | null; mesaj: string }
  /** Kullanıcı kodu (ERR-200) ya da vergi no (ERR-400) geçmiyor: kişi yeniden doğrulanmalı */
  | { durum: 'kimlik'; kod: string | null; mesaj: string };

/** Bakanlığa ulaşılamadı ya da beklenmeyen yanıt: hiçbir şey değişmez, kullanıcı biraz sonra yeniden dener */
export class EidsUlasilamadi extends Error {
  constructor(
    mesaj: string,
    readonly kod: string | null = null,
  ) {
    super(mesaj);
  }
}

export interface EidsProvider {
  readonly ad: string;
  /** e-Devlet giriş adresi (bağlantı yoksa null) */
  oturumAdresi(): string | null;
  kullaniciKodu(i: { yetkiKodu: string; gsmNo: string; vergiNo: string | null }): Promise<KimlikSonucu>;
  /** `ipucu` yalnızca sahte sağlayıcı içindir (bizdeki araç bilgisini yansıtır); Bakanlığa gönderilmez */
  aracSorgu(i: {
    kullaniciKodu: string;
    plakaNo: string;
    vergiNo: string | null;
    ilanNo: string | null;
    ipucu?: { marka?: string | null; model?: string | null; yil?: number | null };
  }): Promise<AracSonucu>;
}

/** Bağlantı yok: e-Devlet doğrulaması açılamaz; EİDS gereken ilan yayına giremez (Karar 17) */
export class NoEids implements EidsProvider {
  readonly ad = 'none';
  oturumAdresi() {
    return null;
  }
  async kullaniciKodu(): Promise<KimlikSonucu> {
    throw new EidsUlasilamadi('e-Devlet doğrulaması henüz açılmadı');
  }
  async aracSorgu(): Promise<AracSonucu> {
    throw new EidsUlasilamadi('e-Devlet doğrulaması henüz açılmadı');
  }
}

/**
 * Geliştirme ve kapalı test: e-Devlet yerine web'deki benzetim sayfası (`/gelistirme/eids`). "HATA" içeren yetki kodu
 * TB-0002 döner; "0" ile biten plakada yetki yoktur (ERR-300), "9" ile biten plakada Bakanlığa ulaşılamaz. Plakayla
 * ön sorguda (ipucu yok) her plaka 2021 Renault Clio döner.
 */
export class FakeEids implements EidsProvider {
  readonly ad = 'fake';
  constructor(private readonly webOrigin: string) {}
  oturumAdresi() {
    return `${this.webOrigin}/gelistirme/eids`;
  }
  async kullaniciKodu(i: {
    yetkiKodu: string;
    gsmNo: string;
    vergiNo: string | null;
  }): Promise<KimlikSonucu> {
    if (i.yetkiKodu.includes('HATA'))
      return { ok: false, kod: 'TB-0002', mesaj: 'Yetki kodu hatalı veya geçerlilik süresi dolmuş!' };
    const h = createHash('sha256')
      .update(`sahte-eids:${i.gsmNo}:${i.vergiNo ?? ''}`)
      .digest('hex');
    const guid = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
    return { ok: true, ad: 'DENEME', soyad: 'KULLANICI', kullaniciKodu: guid };
  }
  async aracSorgu(i: {
    plakaNo: string;
    ipucu?: { marka?: string | null; model?: string | null; yil?: number | null };
  }): Promise<AracSonucu> {
    if (i.plakaNo.endsWith('0'))
      return { durum: 'yetkisiz', kod: 'ERR-300', mesaj: 'Araca ait yetkilendirme bilgisi bulunmadı.' };
    if (i.plakaNo.endsWith('9')) throw new EidsUlasilamadi('Bir hata oluştu.');
    // İpucu yoksa (plakayla ön sorgu) Bakanlığın yazımına benzer bir araç: büyük harf, model ve paket tek metinde
    if (!i.ipucu)
      return {
        durum: 'yetkili',
        marka: 'RENAULT',
        ticariAd: 'YENİ CLIO TOUCH 1.0 TCE',
        modelYili: '2021',
        ilanSuresi: new Date(Date.now() + 90 * 86_400_000),
      };
    return {
      durum: 'yetkili',
      marka: (i.ipucu.marka ?? 'SAHTE MARKA').toLocaleUpperCase('tr'),
      ticariAd: (i.ipucu.model ?? 'SAHTE MODEL').toLocaleUpperCase('tr'),
      modelYili: String(i.ipucu.yil ?? 2020),
      ilanSuresi: new Date(Date.now() + 90 * 86_400_000),
    };
  }
}

/** Yanıttaki hata dizisi: "ERR-…"/"TB-…" biçimindeki öğe kod, diğerleri ileti */
export function hataAyir(errors: unknown): { kod: string | null; mesaj: string } {
  const liste = Array.isArray(errors) ? errors.filter((e): e is string => typeof e === 'string') : [];
  const kodlu = (e: string) => /^(ERR|TB)-\d+$/.test(e.trim());
  const kod = liste.find(kodlu)?.trim() ?? null;
  const mesaj = liste
    .filter((e) => !kodlu(e))
    .join(' ')
    .trim();
  return { kod, mesaj: mesaj || 'EİDS sorgusu başarısız' };
}

/** Bakanlığın kullanıcı kodu: GUID biçiminde ve boş GUID (yalnızca sıfır) değil */
export function gecerliGuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) && /[1-9a-f]/i.test(v);
}

/** EİDS model yılı metin gelir ("2019"); geçerli yıl değilse null */
export function yilOku(v: string | null | undefined): number | null {
  const m = /^\s*(\d{4})\s*$/.exec(v ?? '');
  const y = m ? Number(m[1]) : Number.NaN;
  return y >= 1900 && y <= 2100 ? y : null;
}

/** Bakanlığın tarih biçimi belgede yalnızca "Datetime"; saat dilimi yoksa Türkiye saati sayılır */
export function tarihOku(v: unknown): Date | null {
  if (typeof v !== 'string' || !v.trim()) return null;
  const s = v.trim();
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) || !s.includes('T') ? s : `${s}+03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Gerçek bağdaştırıcı (Ticaret Bakanlığı). Kullanıcı adı ve şifre Bakanlıktan gelir; sunucunun IP'si Bakanlıkta kayıtlı. */
export class BakanlikEids implements EidsProvider {
  readonly ad = 'bakanlik';
  constructor(
    private readonly o: {
      firmaKodu: string;
      kullanici: string;
      sifre: string;
      api: string;
      oturum: string;
      fetch?: typeof fetch;
    },
  ) {}

  oturumAdresi() {
    return `${this.o.oturum}?firmaKodu=${encodeURIComponent(this.o.firmaKodu)}`;
  }

  private async post(
    yol: string,
    govde: unknown,
  ): Promise<{ status: number; veri: Record<string, unknown> }> {
    const f = this.o.fetch ?? fetch;
    let r: Response;
    try {
      r = await f(`${this.o.api}${yol}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          authorization: `Basic ${Buffer.from(`${this.o.kullanici}:${this.o.sifre}`).toString('base64')}`,
        },
        body: JSON.stringify(govde),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (e) {
      throw new EidsUlasilamadi(`EİDS'e ulaşılamadı: ${(e as Error).message}`);
    }
    if (r.status === 401 || r.status === 403)
      throw new EidsUlasilamadi(
        `EİDS erişimi reddedildi (${r.status}): kullanıcı adı, şifre ya da IP yetkisi`,
      );
    const metin = await r.text();
    let veri: Record<string, unknown> = {};
    try {
      veri = metin ? (JSON.parse(metin) as Record<string, unknown>) : {};
    } catch {
      throw new EidsUlasilamadi(`EİDS beklenmeyen yanıt verdi (${r.status})`);
    }
    return { status: r.status, veri };
  }

  async kullaniciKodu(i: {
    yetkiKodu: string;
    gsmNo: string;
    vergiNo: string | null;
  }): Promise<KimlikSonucu> {
    const { status, veri } = await this.post('/EidsApi/Kullanici/GetKullaniciKodu', {
      yetkiKodu: i.yetkiKodu,
      gsmNo: i.gsmNo,
      ...(i.vergiNo ? { vergiNo: i.vergiNo } : {}),
    });
    // Belgede örnek yanıt "hataKodu/hataMesaji", alan tablosu "islemSonucKodu/islemSonucMesaji" yazıyor
    const kod = String(veri.hataKodu ?? veri.islemSonucKodu ?? '').trim() || null;
    const mesaj = String(veri.hataMesaji ?? veri.islemSonucMesaji ?? '').trim();
    // Hata yanıtında da kullanıcı kodu dolu gelir: boş GUID "00000000-…" (31 Aralık 2026, gerçek yanıt). Başarı
    // yalnızca hata kodu yokken ve kod sıfırdan farklı bir GUID iken sayılır.
    const kullaniciKodu = typeof veri.kullaniciKodu === 'string' ? veri.kullaniciKodu.trim() : '';
    const hataVar = kod !== null && !/^(TB-)?0+$/.test(kod);
    if (gecerliGuid(kullaniciKodu) && !hataVar) {
      return {
        ok: true,
        ad: String(veri.ad ?? '').trim(),
        soyad: String(veri.soyad ?? '').trim(),
        kullaniciKodu,
      };
    }
    // TB-0001 beklenmeyen hata, TB-0004 provizyon hatası: Bakanlık tarafı, yeniden denenebilir
    if (!kod || kod === 'TB-0001' || kod === 'TB-0004' || status >= 500)
      throw new EidsUlasilamadi(mesaj || `EİDS kullanıcı kodu alınamadı (${status})`, kod);
    return { ok: false, kod, mesaj: mesaj || 'e-Devlet doğrulaması başarısız' };
  }

  async aracSorgu(i: {
    kullaniciKodu: string;
    plakaNo: string;
    vergiNo: string | null;
    ilanNo: string | null;
  }): Promise<AracSonucu> {
    const { status, veri } = await this.post('/EidsAracApi', {
      firmaKod: this.o.firmaKodu,
      kullaniciKodu: i.kullaniciKodu,
      plakaNo: i.plakaNo,
      ...(i.vergiNo ? { vergiNo: i.vergiNo } : {}),
      ...(i.ilanNo ? { ilanNo: i.ilanNo } : {}),
    });
    const data = veri.data as Record<string, unknown> | null | undefined;
    if (data && (veri.errors === null || veri.errors === undefined)) {
      return {
        durum: 'yetkili',
        marka: String(data.markaAdi ?? '').trim(),
        ticariAd: String(data.ticariAdi ?? '').trim(),
        modelYili: String(data.modelYili ?? '').trim(),
        ilanSuresi: tarihOku(data.ilanSuresi),
      };
    }
    const { kod, mesaj } = hataAyir(veri.errors);
    if (kod === 'ERR-300') return { durum: 'yetkisiz', kod, mesaj };
    if (kod === 'ERR-200' || kod === 'ERR-400') return { durum: 'kimlik', kod, mesaj };
    // ERR-100 (firma kodu ya da istek biçimi) ve 500: bizim ayar ya da Bakanlık tarafı
    throw new EidsUlasilamadi(`EİDS araç sorgusu: ${mesaj} (${kod ?? status})`, kod);
  }
}

@Injectable()
export class EidsFactory {
  constructor(@Inject(ENV) private readonly env: Env) {}
  create(): EidsProvider {
    const e = this.env;
    if (e.EIDS_PROVIDER === 'fake') return new FakeEids(e.WEB_ORIGIN);
    if (e.EIDS_PROVIDER === 'bakanlik') {
      return new BakanlikEids({
        firmaKodu: e.EIDS_FIRMA_KODU ?? '',
        kullanici: e.EIDS_KULLANICI ?? '',
        sifre: e.EIDS_SIFRE ?? '',
        api: e.EIDS_API,
        oturum: e.EIDS_OTURUM,
      });
    }
    return new NoEids();
  }
}
