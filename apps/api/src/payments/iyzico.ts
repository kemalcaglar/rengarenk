import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * iyzico istemcisi (8 Aralık 2026, sahip kararı; Karar 12, 38). SDK kullanılmaz; kurallar iyzipay-node 2.0.71 ve
 * docs.iyzico.com'dan:
 * - Yetki IYZWSv2: imza = hex(HMAC-SHA256(gizli anahtar, rastgele + yol + gövde)); başlık
 *   "IYZWSv2 " + base64("apiKey:…&randomKey:…&signature:…"), `x-iyzi-rnd` aynı rastgele değer. Yol sorgu içermez,
 *   imzalanan gövde gönderilen gövdeyle aynı dizgidir.
 * - Yanıt imzası: hex(HMAC-SHA256(gizli anahtar, alanlar ":" ile)); tutarlar sondaki sıfırlar atılarak ("10.50" → "10.5").
 * Ödeme kuruluşunun ödeme uçları (payments/providers.ts) ve iade ucu (refunds/executor/refund-gateway.ts) bunu kullanır;
 * iade ucu yalnızca iade yürütücü sürecinde kurulur.
 */
export class IyzicoIstemci {
  constructor(
    private readonly apiKey: string,
    private readonly secret: string,
    readonly ortam: 'sandbox' | 'canli',
  ) {}

  get base() {
    return this.ortam === 'canli' ? 'https://api.iyzipay.com' : 'https://sandbox-api.iyzipay.com';
  }

  /** Yetki başlıkları (dışa açık: test imzayı belgedeki örnekle sınar) */
  basliklar(yol: string, govde: string, rnd = `${Date.now()}${randomBytes(4).toString('hex')}`) {
    const imza = createHmac('sha256', this.secret)
      .update(rnd + yol + govde)
      .digest('hex');
    const yetki = Buffer.from(`apiKey:${this.apiKey}&randomKey:${rnd}&signature:${imza}`, 'utf8').toString(
      'base64',
    );
    return { Authorization: `IYZWSv2 ${yetki}`, 'x-iyzi-rnd': rnd, 'Content-Type': 'application/json' };
  }

  /** POST; ağ hatası ve okunamayan yanıt fırlatır (çağıran "belirsiz" sayar) */
  async post<T extends IyzicoYanit>(yol: string, body: Record<string, unknown>, sureMs = 30_000): Promise<T> {
    const govde = JSON.stringify(body);
    const r = await fetch(`${this.base}${yol}`, {
      method: 'POST',
      headers: { ...this.basliklar(yol, govde), Accept: 'application/json' },
      body: govde,
      signal: AbortSignal.timeout(sureMs),
    });
    const j = (await r.json().catch(() => null)) as T | null;
    if (!j || typeof j !== 'object') throw new Error(`iyzico yanıtı okunamadı (${r.status})`);
    return j;
  }

  /** Yanıt imzası doğru mu (alanlar sırayla, ":" ile) */
  imzaDogru(alanlar: (string | number | null | undefined)[], imza: string | undefined) {
    if (!imza) return false;
    const beklenen = createHmac('sha256', this.secret)
      .update(alanlar.map((a) => (a === null || a === undefined ? '' : String(a))).join(':'))
      .digest('hex');
    const x = Buffer.from(beklenen);
    const y = Buffer.from(imza);
    return x.length === y.length && timingSafeEqual(x, y);
  }
}

export interface IyzicoYanit {
  status?: 'success' | 'failure';
  errorCode?: string;
  errorMessage?: string;
  conversationId?: string;
  signature?: string;
}

/** iyzico tutar biçimi (iyzipay-node formatPrice): 199 → "199.0", 199.5 → "199.5", 19999 kuruş → "199.99" */
export const iyzicoFiyat = (kurus: number) => {
  const s = String(kurus / 100);
  return s.includes('.') ? s : `${s}.0`;
};

/** İmza için tutar: sondaki sıfırlar atılır ("5.20000000" → "5.2", "10.0" → "10") */
export const imzaFiyati = (v: string | number | undefined) => (v === undefined ? '' : String(Number(v)));

/** Yanıttaki tutar → kuruş */
export const kurusOf = (v: string | number | undefined) => Math.round(Number(v ?? 0) * 100);

/** iyzico telefon biçimi: +905xxxxxxxxx */
export function iyzicoTelefon(tel: string) {
  const d = tel.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('90')) return `+${d}`;
  if (d.length === 11 && d.startsWith('0')) return `+9${d}`;
  if (d.length === 10) return `+90${d}`;
  return tel.startsWith('+') ? tel : `+${d}`;
}

/** Ad soyad → ad ve soyad (son sözcük soyad) */
export function adSoyad(tam: string): { name: string; surname: string } {
  const p = tam.trim().split(/\s+/).filter(Boolean);
  if (p.length < 2) return { name: p[0] ?? 'Müşteri', surname: p[0] ?? 'Müşteri' };
  return { name: p.slice(0, -1).join(' '), surname: p.at(-1) as string };
}
