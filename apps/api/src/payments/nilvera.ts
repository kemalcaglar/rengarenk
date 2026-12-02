import { createHash } from 'node:crypto';
import type { EArsivProvider, InvoiceInput } from './providers.js';

/** Vergi kimlik numarası verilmeyen bireysel alıcı (nihai tüketici) için GİB'in kabul ettiği ortak numara */
const NIHAI_TUKETICI = '11111111111';
const KDV = 20;

export interface NilveraAyar {
  apiUrl: string;
  apiKey: string;
  /** Portalda açılmış 3 haneli fatura serileri (API seri vermeden fatura kabul etmez) */
  earsivSeri: string;
  efaturaSeri: string;
  /** Satışın yapıldığı site (internet satışında faturada zorunlu) */
  site: string;
  /** Ödemeyi alan kuruluş */
  odemeAracisi: string;
}

type Tur = 'earsiv' | 'efatura';
const YOL: Record<Tur, string> = { earsiv: '/earchive/Invoices', efatura: '/einvoice/Sale' };

interface Firma {
  TaxNumber: string;
  Name: string;
  TaxOffice?: string | null;
  Address?: string | null;
  District?: string | null;
  City?: string | null;
  Country?: string | null;
  PostalCode?: string | null;
}

export class NilveraHatasi extends Error {
  constructor(
    readonly durum: number,
    mesaj: string,
  ) {
    super(mesaj);
  }
}

/** Siparişten üretilen değişmez fatura kimliği (ETTN): yeniden denemede aynı fatura ikinci kez kesilemez */
export function ettn(anahtar: string): string {
  const h = createHash('sha256').update(`rengarenk-fatura:${anahtar}`).digest();
  h[6] = ((h[6] as number) & 0x0f) | 0x50;
  h[8] = ((h[8] as number) & 0x3f) | 0x80;
  const x = h.toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

/** Nilvera tarihi Türkiye saatiyle, dilim eki olmadan bekler: "2026-12-02T19:30:00" */
export const trSaat = (d: Date) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 19);

/** KDV dahil kalemler → net ve KDV; kuruş farkı son kaleme yazılır, toplam çekilen tutarla birebir aynı kalır */
export function kalemleriAyir(i: Pick<InvoiceInput, 'lines' | 'totalKurus' | 'vatKurus'>) {
  const toplam = i.lines.reduce((t, l) => t + l.tutarKurus, 0);
  if (toplam !== i.totalKurus) throw new Error('Fatura kalemleri sipariş tutarını tutmuyor');
  let kalanKdv = i.vatKurus;
  return i.lines.map((l, n) => {
    const kdv = n === i.lines.length - 1 ? kalanKdv : Math.round((l.tutarKurus * KDV) / (100 + KDV));
    kalanKdv -= kdv;
    return { ad: l.ad, adet: l.adet, netKurus: l.tutarKurus - kdv, kdvKurus: kdv };
  });
}

/**
 * Nilvera (Karar 12.7): özel entegratör, REST API (developer.nilvera.com). Alıcı e-Fatura mükellefiyse e-Fatura, değilse
 * e-Arşiv kesilir (mükellefe e-Arşiv gönderilemez). Satıcı bilgileri Nilvera hesabındaki firma kaydından gelir.
 * İadede e-Arşiv iptal edilir; gider pusulası ve alıcının iade faturası konsoldan girilir.
 */
export class NilveraEArsiv implements EArsivProvider {
  readonly ad = 'nilvera';
  private firma: Firma | null = null;
  constructor(private readonly ayar: NilveraAyar) {}

  async issue(i: InvoiceInput) {
    const uuid = ettn(i.orderNo);
    // Önceki deneme gönderip yanıtı kaybetmiş olabilir: aynı kimlikli fatura varsa yenisi kesilmez
    let tur: Tur = 'earsiv';
    let no = await this.faturaNo('earsiv', uuid);
    if (!no) {
      no = await this.faturaNo('efatura', uuid);
      if (no) tur = 'efatura';
    }
    if (!no) {
      const etiket = i.billing.kurumsal ? await this.efaturaEtiketi(i.billing.kurumsal.vergiNo) : null;
      tur = etiket ? 'efatura' : 'earsiv';
      const r = await this.json<{ InvoiceNumber?: string }>(
        'POST',
        tur === 'efatura' ? '/einvoice/Send/Model' : '/earchive/Send/Model',
        tur === 'efatura'
          ? { EInvoice: await this.belge(i, uuid, tur), CustomerAlias: etiket }
          : { ArchiveInvoice: await this.belge(i, uuid, tur) },
      );
      no = r.InvoiceNumber ?? null;
    }
    if (!no) throw new Error('Nilvera fatura numarası dönmedi');
    await this.kontrol(tur, uuid);
    return { no, pdf: await this.pdf(tur, uuid) };
  }

  async cancel(orderNo: string) {
    if (await this.isCancelled(orderNo)) return;
    await this.istek('PUT', `${YOL.earsiv}/${ettn(orderNo)}/Cancel`);
    if (!(await this.isCancelled(orderNo))) throw new Error('Nilvera iptali onaylamadı, yeniden denenecek');
  }

  async isCancelled(orderNo: string) {
    const r = await this.json<{ CancelStatus?: boolean }>('GET', `${YOL.earsiv}/${ettn(orderNo)}/Status`);
    return r.CancelStatus === true;
  }

  private async belge(i: InvoiceInput, uuid: string, tur: Tur) {
    const simdi = trSaat(new Date());
    const f = await this.satici();
    const k = i.billing.kurumsal;
    const tl = (kurus: number) => kurus / 100;
    return {
      InvoiceInfo: {
        UUID: uuid,
        InvoiceType: 'SATIS',
        InvoiceSerieOrNumber: tur === 'efatura' ? this.ayar.efaturaSeri : this.ayar.earsivSeri,
        // Fatura tarihi kesildiği an: kuyrukta bekleyen fatura seri sırasını bozmaz, ödeme tarihi ayrıca yazılır
        IssueDate: simdi,
        CurrencyCode: 'TRY',
        OrderReference: { IssueDate: trSaat(i.date), Value: i.orderNo },
        ...(tur === 'efatura'
          ? { InvoiceProfile: 'TEMELFATURA' }
          : {
              SalesPlatform: 'INTERNET',
              SendType: 'ELEKTRONIK',
              ISDespatch: false,
              InternetInfo: {
                WebSite: this.ayar.site,
                PaymentMethod: 'ODEMEARACISI',
                PaymentAgentName: this.ayar.odemeAracisi,
                PaymentDate: trSaat(i.date),
              },
            }),
      },
      CompanyInfo: {
        TaxNumber: f.TaxNumber,
        Name: f.Name,
        TaxOffice: f.TaxOffice,
        Address: f.Address,
        District: f.District,
        City: f.City,
        Country: f.Country ?? 'Türkiye',
        PostalCode: f.PostalCode,
      },
      CustomerInfo: {
        TaxNumber: k?.vergiNo ?? NIHAI_TUKETICI,
        Name: k?.unvan ?? i.billing.ad,
        ...(k ? { TaxOffice: k.vergiDairesi } : {}),
        Address: i.billing.adres ?? `${i.billing.ilce} / ${i.billing.il}`,
        District: i.billing.ilce,
        City: i.billing.il,
        Country: 'Türkiye',
        Mail: i.billing.eposta,
      },
      InvoiceLines: kalemleriAyir(i).map((l, n) => ({
        Index: String(n + 1),
        Name: l.ad,
        Quantity: l.adet,
        UnitType: 'C62',
        Price: Number((tl(l.netKurus) / l.adet).toFixed(8)),
        AllowanceTotal: 0,
        KDVPercent: KDV,
        KDVTotal: tl(l.kdvKurus),
      })),
      Notes: [`Sipariş no: ${i.orderNo}`],
    };
  }

  private async satici(): Promise<Firma> {
    this.firma ??= await this.json<Firma>('GET', '/general/Company');
    return this.firma;
  }

  /** Alıcının e-Fatura posta kutusu; mükellef değilse null */
  private async efaturaEtiketi(vergiNo: string): Promise<string | null> {
    const r = await this.json<{ Name?: string | null }[]>(
      'GET',
      `/general/GlobalCompany/Check/TaxNumber/${vergiNo}?globalUserType=Invoice`,
    );
    const adlar = r.map((x) => x.Name).filter((x): x is string => !!x);
    return adlar.find((a) => a.startsWith('urn:mail:defaultpk@')) ?? adlar[0] ?? null;
  }

  private async faturaNo(tur: Tur, uuid: string): Promise<string | null> {
    try {
      const r = await this.json<{ InvoiceNumber?: string | null }>('GET', `${YOL[tur]}/${uuid}/Details`);
      return r.InvoiceNumber ?? null;
    } catch (e) {
      if (e instanceof NilveraHatasi && e.durum === 404) return null;
      throw e;
    }
  }

  /**
   * Hatalı belge kesilmiş sayılmaz. Olumlu sonuç burada beklenmez: e-Arşiv raporu GİB'e gece gider (o zamana kadar durum
   * "unknown"), e-Faturada GİB yanıtı dakikalar sürebilir.
   */
  private async kontrol(tur: Tur, uuid: string) {
    const r = await this.json<{
      StatusCode?: string;
      StatusDetail?: string;
      InvoiceStatus?: { Code?: string; Description?: string };
    }>('GET', `${YOL[tur]}/${uuid}/Status`);
    if ((r.StatusCode ?? r.InvoiceStatus?.Code) === 'error')
      throw new Error(
        `Nilvera faturayı işleyemedi: ${temizle(r.StatusDetail ?? r.InvoiceStatus?.Description ?? '')}`,
      );
  }

  private async pdf(tur: Tur, uuid: string): Promise<Uint8Array> {
    const r = await this.istek('GET', `${YOL[tur]}/${uuid}/pdf`);
    let veri = new Uint8Array(await r.arrayBuffer());
    // Uç PDF'i base64 metin olarak da dönebiliyor
    if (Buffer.from(veri.subarray(0, 4)).toString('latin1') !== '%PDF')
      veri = new Uint8Array(Buffer.from(Buffer.from(veri).toString('utf8').replace(/^"|"$/g, ''), 'base64'));
    if (Buffer.from(veri.subarray(0, 4)).toString('latin1') !== '%PDF')
      throw new Error('Nilvera fatura PDF’i okunamadı');
    return veri;
  }

  private async json<T>(method: string, yol: string, govde?: unknown): Promise<T> {
    return (await (await this.istek(method, yol, govde)).json()) as T;
  }

  private async istek(method: string, yol: string, govde?: unknown): Promise<Response> {
    const r = await fetch(`${this.ayar.apiUrl}${yol}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.ayar.apiKey}`,
        ...(govde ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(govde ? { body: JSON.stringify(govde) } : {}),
      signal: AbortSignal.timeout(30_000),
    });
    if (r.ok) return r;
    const j = (await r.json().catch(() => null)) as {
      Message?: string;
      Errors?: { Code?: number; Description?: string; Detail?: string }[];
    } | null;
    const ayrinti = (j?.Errors ?? [])
      .map((e) => `${e.Code ?? ''} ${e.Description ?? ''} ${e.Detail ?? ''}`.trim())
      .join('; ');
    throw new NilveraHatasi(r.status, `Nilvera ${r.status}: ${temizle(ayrinti || j?.Message || '')}`);
  }
}

/** Hata metni veritabanına yazılır: vergi no, T.C. kimlik no ve e-posta çıkarılır */
const temizle = (s: string) =>
  s
    .replace(/\b\d{10,11}\b/g, '[no]')
    .replace(/\S+@\S+/g, '[e-posta]')
    .slice(0, 280);
