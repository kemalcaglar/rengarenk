import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ettn, kalemleriAyir, NilveraEArsiv, trSaat } from '../src/payments/nilvera.js';
import type { InvoiceInput } from '../src/payments/providers.js';

const PDF = Buffer.from('%PDF-1.4 deneme');
interface Belge {
  InvoiceInfo: { UUID: string };
  CustomerInfo: { TaxNumber: string };
  InvoiceLines: { Price: number; Quantity: number; KDVTotal: number }[];
}
type Govde = { EInvoice?: Belge; ArchiveInvoice?: Belge };
type Istek = { yol: string; govde: Govde | null };

/** Sahte Nilvera: gönderilen faturaları kimliğiyle tutar; aynı kimlik ikinci kez gelirse 409 */
function sahteNilvera(mukellefler: string[] = []) {
  const faturalar = new Map<string, string>();
  const istekler: Istek[] = [];
  const iptaller = new Set<string>();
  let durum = 'unknown';
  const json = (v: unknown, status = 200) => Response.json(v, { status });
  const fetchSahte = vi.fn(async (url: string, o: RequestInit) => {
    const yol = new URL(url).pathname;
    const govde: Govde | null = o.body ? JSON.parse(String(o.body)) : null;
    istekler.push({ yol, govde });
    if (yol === '/general/Company')
      return json({
        TaxNumber: '1234567801',
        Name: 'Satıcı',
        Address: 'Adres',
        District: 'Kadıköy',
        City: 'İstanbul',
      });
    const m = yol.match(/TaxNumber\/(\d+)$/);
    if (m)
      return json(
        mukellefler.includes(m[1] as string)
          ? [{ Name: 'urn:mail:x@y' }, { Name: 'urn:mail:defaultpk@y' }]
          : [],
      );
    if (yol.endsWith('/Send/Model')) {
      const belge = govde?.EInvoice ?? govde?.ArchiveInvoice;
      if (!belge) return json({ Message: 'GECERSIZ ISTEK' }, 400);
      const uuid = belge.InvoiceInfo.UUID;
      const anahtar = `${yol.split('/')[1]}:${uuid}`;
      if (faturalar.has(anahtar)) return json({ Errors: [{ Code: 1001, Description: 'ETTN kayıtlı' }] }, 409);
      const no = `${govde?.EInvoice ? 'RGE' : 'RGA'}202600000000${faturalar.size + 1}`;
      faturalar.set(anahtar, no);
      return json({ UUID: uuid, InvoiceNumber: no });
    }
    const [, modul, , uuid, is] = yol.split('/');
    const no = faturalar.get(`${modul}:${uuid}`);
    if (!no) return json({ Errors: [{ Code: 3003, Description: 'Belge Sistemde Bulunamadı.' }] }, 404);
    if (is === 'Cancel') {
      iptaller.add(uuid as string);
      return json('İptal Kaydı Oluşturuldu.');
    }
    if (is === 'Details') return json({ InvoiceNumber: no });
    if (is === 'Status')
      return json(
        modul === 'einvoice'
          ? { InvoiceStatus: { Code: 'waiting' } }
          : {
              StatusCode: durum,
              StatusDetail: 'Hata 12345678901',
              CancelStatus: iptaller.has(uuid as string),
            },
      );
    return json(PDF.toString('base64'));
  });
  vi.stubGlobal('fetch', fetchSahte);
  return {
    istekler,
    gonderim: () => istekler.filter((i) => i.yol.endsWith('/Send/Model')),
    hata: () => (durum = 'error'),
  };
}

const saglayici = () =>
  new NilveraEArsiv({
    apiUrl: 'https://nilvera.test',
    apiKey: 'k',
    earsivSeri: 'RGA',
    efaturaSeri: 'RGE',
    site: 'www.example.com',
    odemeAracisi: 'PayTR',
  });

const siparis = (kurumsalVkn?: string): InvoiceInput => ({
  orderNo: 'RG-1',
  date: new Date('2026-12-02T10:00:00Z'),
  billing: {
    ad: 'Deneme Alıcı',
    eposta: 'deneme@example.com',
    il: 'İstanbul',
    ilce: 'Şişli',
    adres: 'Deneme Mah. Sakin Sok. No: 3',
    ...(kurumsalVkn
      ? { kurumsal: { unvan: 'Galeri A.Ş.', vergiNo: kurumsalVkn, vergiDairesi: 'Şişli' } }
      : {}),
  },
  lines: [
    { ad: 'Ek talep hakkı', adet: 1, tutarKurus: 19900 },
    { ad: 'Mesaj paketi', adet: 3, tutarKurus: 29970 },
  ],
  totalKurus: 49870,
  vatKurus: 8312,
});

describe('Nilvera faturası (Karar 12.7)', () => {
  let n: ReturnType<typeof sahteNilvera>;
  beforeEach(() => {
    n = sahteNilvera(['1234567802']);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('bireysel alıcıya internet satışı e-Arşiv; kuruşlar sipariş tutarını tutar', async () => {
    const r = await saglayici().issue(siparis());
    expect(r.no).toBe('RGA2026000000001');
    expect(Buffer.from(r.pdf).toString()).toBe(PDF.toString());
    const [g] = n.gonderim();
    expect(g?.yol).toBe('/earchive/Send/Model');
    const f = g?.govde?.ArchiveInvoice as Belge;
    expect(f.CustomerInfo).toMatchObject({
      TaxNumber: '11111111111',
      Address: 'Deneme Mah. Sakin Sok. No: 3',
    });
    expect(f.InvoiceInfo).toMatchObject({
      InvoiceSerieOrNumber: 'RGA',
      SalesPlatform: 'INTERNET',
      SendType: 'ELEKTRONIK',
      InternetInfo: { PaymentMethod: 'ODEMEARACISI', PaymentDate: '2026-12-02T13:00:00' },
    });
    const toplam = f.InvoiceLines.reduce((t, l) => t + l.Price * l.Quantity + l.KDVTotal, 0);
    expect(Math.round(toplam * 100)).toBe(49870);
  });

  it('e-Fatura mükellefine e-Fatura, mükellef olmayan firmaya e-Arşiv', async () => {
    const r = await saglayici().issue(siparis('1234567802'));
    expect(r.no).toMatch(/^RGE/);
    expect(n.gonderim()[0]?.govde).toMatchObject({
      CustomerAlias: 'urn:mail:defaultpk@y',
      EInvoice: { InvoiceInfo: { InvoiceProfile: 'TEMELFATURA' }, CustomerInfo: { TaxNumber: '1234567802' } },
    });
    const b = await saglayici().issue({ ...siparis('1234567890'), orderNo: 'RG-2' });
    expect(b.no).toMatch(/^RGA/);
  });

  it('yeniden denemede aynı fatura döner, ikinci kez kesilmez', async () => {
    const a = await saglayici().issue(siparis('1234567802'));
    const b = await saglayici().issue(siparis('1234567802'));
    expect(b.no).toBe(a.no);
    expect(n.gonderim()).toHaveLength(1);
    expect(ettn('RG-1')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('hatalı belge kesilmiş sayılmaz; hata metninde kimlik no yazmaz', async () => {
    n.hata();
    await expect(saglayici().issue(siparis())).rejects.toThrow('Hata [no]');
  });

  it('e-Arşiv iptali: bir kez istenir, ikinci çağrı yeniden istemez', async () => {
    const p = saglayici();
    await p.issue(siparis());
    expect(await p.isCancelled('RG-1')).toBe(false);
    await p.cancel('RG-1');
    await p.cancel('RG-1');
    expect(n.istekler.filter((i) => i.yol.endsWith('/Cancel'))).toHaveLength(1);
    expect(await p.isCancelled('RG-1')).toBe(true);
  });

  it('kalem toplamı siparişi tutmazsa fatura kesilmez; tarih Türkiye saatiyle', () => {
    expect(() => kalemleriAyir({ ...siparis(), totalKurus: 1 })).toThrow('tutmuyor');
    expect(trSaat(new Date('2026-12-31T22:30:00Z'))).toBe('2027-01-01T01:30:00');
  });
});
