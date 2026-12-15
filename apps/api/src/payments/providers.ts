import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import {
  adSoyad,
  IyzicoIstemci,
  type IyzicoYanit,
  imzaFiyati,
  iyzicoFiyat,
  iyzicoTelefon,
  kurusOf,
} from './iyzico.js';
import { NilveraEArsiv } from './nilvera.js';

export interface CheckoutInput {
  oid: string;
  amountKurus: number;
  email: string;
  userIp: string;
  /** Sepet: [ad, birim fiyat "199.00", adet] */
  basket: [string, string, number][];
  userName: string;
  userAddress: string;
  userPhone: string;
  /** Alıcının kullanıcı no'su (iyzico alıcı kimliği) */
  userId: string;
  /** Fatura ili (iyzico şehir alanı) */
  city: string;
  okUrl: string;
  failUrl: string;
}

/** Başlatılan ödeme: ödeme sayfasının adresi; iyzico'da formun anahtarı da (dönüş gelmezse sonuç bununla sorulur) */
export interface CheckoutStart {
  url: string;
  token?: string | null;
}

export interface Notification {
  oid: string;
  status: 'success' | 'failed';
  amountKurus: number;
  totalKurus: number;
  method: string | null;
  failCode: string | null;
  failMessage: string | null;
  testMode: boolean;
  /** Kart saklandıysa ödeme kuruluşunun kullanıcı anahtarı (PayTR utoken, iyzico cardUserKey) */
  cardToken: string | null;
  /** Ödeme kuruluşundaki ödeme no'su (iyzico paymentId; iade bununla yapılır) */
  providerRef?: string | null;
}

/** Kart saklayan ödeme (galeri aboneliği): kartı kayıtlı kullanıcının anahtarı da gönderilir */
export interface CardCheckoutInput extends CheckoutInput {
  utoken?: string | null;
}

/** Tarayıcının kart bilgisiyle doğrudan ödeme kuruluşuna gönderdiği form */
export interface CardForm {
  action: string;
  fields: Record<string, string>;
}

export interface StoredCard {
  ctoken: string;
  last4: string;
  schema: string;
  requireCvv: boolean;
}

export interface ChargeResult {
  status: 'success' | 'failed' | 'wait_callback';
  message: string | null;
  /** Sonuç yanıtta kesinse (iyzico) bildirim yerine işlenecek sonuç */
  notification?: Notification;
}

/**
 * Ödeme kuruluşu (Karar 12.7, Teknik tasarım §7). Kart bilgisi Rengarenk'e gelmez: kuruluşun ödeme çerçevesi açılır,
 * sonuç imzalı bildirimle gelir. İade bu arayüzde yoktur: iade yalnızca sahibin onayıyla, ayrı yürütücü süreçte yapılır.
 */
export interface PaymentProvider {
  readonly ad: 'none' | 'fake' | 'paytr' | 'iyzico';
  /** Ödeme sayfasını başlatır */
  checkout(i: CheckoutInput): Promise<CheckoutStart>;
  /** Bildirimin imzasını doğrular; geçersizse null */
  verify(body: Record<string, string>): Notification | null;
  /** Ödeme formunun sonucunu anahtarıyla sorar (iyzico dönüşü ve işçi); sonuç yoksa ya da beklemedeyse null */
  result(token: string): Promise<Notification | null>;
  /**
   * Kartı saklayarak ödeme. PayTR'de kendi formumuz (Direkt API, `store_card=1`; kart bilgisi tarayıcıdan doğrudan
   * PayTR'ye gider), iyzico'da kart kaydeden ödeme formu (adrese yönlenir). Kart bilgisi Rengarenk'e gelmez.
   */
  cardCheckout(i: CardCheckoutInput): Promise<{ form: CardForm } | CheckoutStart>;
  /** Kullanıcının saklı kartları (PayTR CAPI LIST) */
  cards(utoken: string): Promise<StoredCard[]>;
  /** Saklı karttan tekrarlı tahsilat (3D'siz, `recurring_payment=1`); kesin sonuç bildirimle de gelir */
  chargeStored(i: CheckoutInput & { utoken: string; ctoken: string }): Promise<ChargeResult>;
}

const hmac = (key: string, msg: string) => createHmac('sha256', key).update(msg).digest('base64');
const esit = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

function parseNotification(body: Record<string, string>, key: string, salt: string): Notification | null {
  const { merchant_oid: oid, status, total_amount: total, hash } = body;
  if (!oid || !status || !total || !hash) return null;
  if (status !== 'success' && status !== 'failed') return null;
  if (!esit(hmac(key, `${oid}${salt}${status}${total}`), hash)) return null;
  return {
    oid,
    status,
    amountKurus: Number(body.payment_amount ?? total),
    totalKurus: Number(total),
    method: body.payment_type ?? null,
    failCode: body.failed_reason_code ?? null,
    failMessage: body.failed_reason_msg ?? null,
    testMode: body.test_mode === '1',
    cardToken: body.utoken || null,
  };
}

/** PayTR Direkt API tutar biçimi: "1788.00" */
const tutar = (kurus: number) => (kurus / 100).toFixed(2);

/** Ödeme kapalı: PayTR sözleşmesi gelene kadar canlıda satın alma yapılamaz. */
export class NoPayment implements PaymentProvider {
  readonly ad = 'none' as const;
  async checkout(): Promise<CheckoutStart> {
    throw new Error('Ödeme şu an kapalı');
  }
  verify() {
    return null;
  }
  async result() {
    return null;
  }
  async cardCheckout(): Promise<{ form: CardForm }> {
    throw new Error('Ödeme şu an kapalı');
  }
  async cards(): Promise<StoredCard[]> {
    return [];
  }
  async chargeStored(): Promise<ChargeResult> {
    return { status: 'failed', message: 'Ödeme şu an kapalı' };
  }
}

/**
 * PayTR iFrame API (dev.paytr.com › iFrame API 1. ve 2. adım): token isteği sunucudan, çerçeve
 * `https://www.paytr.com/odeme/guvenli/{token}`. Bildirim özeti HMAC-SHA256(merchant_key,
 * merchant_oid + merchant_salt + status + total_amount), base64.
 */
export class PaytrPayment implements PaymentProvider {
  readonly ad = 'paytr' as const;
  constructor(
    private readonly id: string,
    private readonly key: string,
    private readonly salt: string,
    private readonly testMode: '0' | '1',
  ) {}

  async checkout(i: CheckoutInput): Promise<CheckoutStart> {
    const basket = Buffer.from(JSON.stringify(i.basket)).toString('base64');
    const noInstallment = '1';
    const maxInstallment = '0';
    const currency = 'TL';
    const amount = String(i.amountKurus);
    const token = hmac(
      this.key,
      `${this.id}${i.userIp}${i.oid}${i.email}${amount}${basket}${noInstallment}${maxInstallment}${currency}${this.testMode}${this.salt}`,
    );
    const form = new URLSearchParams({
      merchant_id: this.id,
      user_ip: i.userIp,
      merchant_oid: i.oid,
      email: i.email,
      payment_amount: amount,
      paytr_token: token,
      user_basket: basket,
      debug_on: '0',
      no_installment: noInstallment,
      max_installment: maxInstallment,
      user_name: i.userName.slice(0, 60),
      user_address: i.userAddress.slice(0, 400),
      user_phone: i.userPhone.slice(0, 20),
      merchant_ok_url: i.okUrl,
      merchant_fail_url: i.failUrl,
      timeout_limit: '30',
      currency,
      test_mode: this.testMode,
      lang: 'tr',
    });
    const r = await fetch('https://www.paytr.com/odeme/api/get-token', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
    const j = (await r.json().catch(() => ({}))) as { status?: string; token?: string; reason?: string };
    if (j.status !== 'success' || !j.token) throw new Error(`PayTR: ${j.reason ?? r.status}`);
    return { url: `https://www.paytr.com/odeme/guvenli/${j.token}` };
  }

  verify(body: Record<string, string>) {
    return parseNotification(body, this.key, this.salt);
  }

  /** PayTR sonucu yalnızca bildirimle gönderir */
  async result() {
    return null;
  }

  /**
   * Direkt API 1. adım ve Kart Saklama API özeti: merchant_id + user_ip + merchant_oid + email + payment_amount +
   * payment_type + installment_count + currency + test_mode + non_3d + merchant_salt
   */
  private token(i: CheckoutInput, non3d: '0' | '1') {
    return hmac(
      this.key,
      `${this.id}${i.userIp}${i.oid}${i.email}${tutar(i.amountKurus)}card0TL${this.testMode}${non3d}${this.salt}`,
    );
  }

  private ortak(i: CheckoutInput, non3d: '0' | '1') {
    return {
      merchant_id: this.id,
      paytr_token: this.token(i, non3d),
      user_ip: i.userIp,
      merchant_oid: i.oid,
      email: i.email,
      payment_amount: tutar(i.amountKurus),
      payment_type: 'card',
      installment_count: '0',
      currency: 'TL',
      client_lang: 'tr',
      test_mode: this.testMode,
      non_3d: non3d,
      merchant_ok_url: i.okUrl,
      merchant_fail_url: i.failUrl,
      user_name: i.userName.slice(0, 60),
      user_address: i.userAddress.slice(0, 400),
      user_phone: i.userPhone.slice(0, 20),
      user_basket: JSON.stringify(i.basket),
      debug_on: '0',
    };
  }

  async cardCheckout(i: CardCheckoutInput) {
    return {
      form: {
        action: 'https://www.paytr.com/odeme',
        fields: { ...this.ortak(i, '0'), store_card: '1', ...(i.utoken ? { utoken: i.utoken } : {}) },
      },
    };
  }

  async cards(utoken: string): Promise<StoredCard[]> {
    const r = await fetch('https://www.paytr.com/odeme/capi/list', {
      method: 'POST',
      body: new URLSearchParams({
        merchant_id: this.id,
        utoken,
        paytr_token: hmac(this.key, `${utoken}${this.salt}`),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const j = (await r.json().catch(() => null)) as unknown;
    if (!Array.isArray(j)) return [];
    return j.map((c: Record<string, string>) => ({
      ctoken: c.ctoken ?? '',
      last4: c.last_4 ?? '',
      schema: c.schema ?? 'KART',
      requireCvv: c.require_cvv === '1',
    }));
  }

  async chargeStored(i: CheckoutInput & { utoken: string; ctoken: string }): Promise<ChargeResult> {
    const r = await fetch('https://www.paytr.com/odeme', {
      method: 'POST',
      body: new URLSearchParams({
        ...this.ortak(i, '1'),
        utoken: i.utoken,
        ctoken: i.ctoken,
        recurring_payment: '1',
        sync_mode: '1',
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const j = (await r.json().catch(() => ({}))) as { status?: string; msg?: string; reason?: string };
    if (j.status === 'success') return { status: 'success', message: null };
    if (j.status === 'wait_callback') return { status: 'wait_callback', message: j.msg ?? null };
    return { status: 'failed', message: (j.msg ?? j.reason ?? `PayTR ${r.status}`).slice(0, 300) };
  }
}

/** iyzico ödeme formunun ve saklı karttan çekimin yanıtı (yalnızca kullanılan alanlar) */
interface IyzicoOdeme extends IyzicoYanit {
  paymentStatus?: string;
  paymentId?: string;
  price?: number | string;
  paidPrice?: number | string;
  currency?: string;
  basketId?: string;
  token?: string;
  fraudStatus?: number;
  cardUserKey?: string;
  cardToken?: string;
}

/**
 * iyzico (8 Aralık 2026, sahip kararı: PayTR başvuruyu kabul etmedi). Ödeme formu (Checkout Form) çerçevede açılır
 * (`paymentPageUrl` + `iframe=true`); tarayıcı formun anahtarıyla `/odeme/iyzico/donus/:no` adresine döner, sonuç
 * imzalı sorguyla (retrieve) alınır. Sepet her zaman tek kalem gönderilir: iyzico'nun iade ucu (v2, ödeme no'suyla)
 * çok kalemli sepette önerilmiyor. Kart saklama: ödeme formu kart anahtarlarını (cardUserKey, cardToken) yalnızca
 * iyzico açınca döner; dönmezse yenileme "kayıtlı kart yok" ile ödemesi beklenen duruma düşer ve galeri sahibi elle öder.
 * Saklı karttan 3D'siz çekim için de iyzico'nun izni gerekir.
 */
export class IyzicoPayment implements PaymentProvider {
  readonly ad = 'iyzico' as const;
  constructor(
    private readonly c: IyzicoIstemci,
    private readonly apiUrl: string,
  ) {}

  private alici(i: CheckoutInput) {
    const { name, surname } = adSoyad(i.userName);
    return {
      buyer: {
        id: i.userId,
        name,
        surname,
        // T.C. kimlik no istenmez (Karar 12): iyzico'nun belgelediği yer tutucu
        identityNumber: '11111111111',
        email: i.email,
        gsmNumber: iyzicoTelefon(i.userPhone),
        registrationAddress: i.userAddress.slice(0, 250),
        city: i.city,
        country: 'Turkey',
        ip: i.userIp,
      },
      billingAddress: {
        contactName: i.userName.slice(0, 100),
        city: i.city,
        country: 'Turkey',
        address: i.userAddress.slice(0, 250),
      },
    };
  }

  /** Tek kalemli sepet: kalem adları birleştirilir, tutar siparişin toplamı */
  private sepet(i: CheckoutInput) {
    const adlar = i.basket.map(([ad, , adet]) => (adet > 1 ? `${adet} x ${ad}` : ad));
    return [
      {
        id: i.oid,
        name: (adlar.length === 1 ? adlar[0] : `Rengarenksite hizmetleri: ${adlar.join(', ')}`)?.slice(
          0,
          200,
        ),
        category1: 'Dijital hizmet',
        itemType: 'VIRTUAL',
        price: iyzicoFiyat(i.amountKurus),
      },
    ];
  }

  private async formBaslat(i: CheckoutInput, grup: 'PRODUCT' | 'SUBSCRIPTION', cardUserKey?: string | null) {
    const fiyat = iyzicoFiyat(i.amountKurus);
    const r = await this.c.post<IyzicoOdeme & { paymentPageUrl?: string }>(
      '/payment/iyzipos/checkoutform/initialize/auth/ecom',
      {
        locale: 'tr',
        conversationId: i.oid,
        price: fiyat,
        paidPrice: fiyat,
        currency: 'TRY',
        basketId: i.oid,
        paymentGroup: grup,
        callbackUrl: `${this.apiUrl}/odeme/iyzico/donus/${encodeURIComponent(i.oid)}`,
        enabledInstallments: [1],
        ...(cardUserKey ? { cardUserKey } : {}),
        ...this.alici(i),
        basketItems: this.sepet(i),
      },
      20_000,
    );
    if (r.status !== 'success' || !r.token || !r.paymentPageUrl)
      throw new Error(
        `iyzico: ${r.errorMessage ?? 'ödeme formu açılamadı'}${r.errorCode ? ` (${r.errorCode})` : ''}`,
      );
    if (!this.c.imzaDogru([r.conversationId, r.token], r.signature))
      throw new Error('iyzico: ödeme formu yanıtının imzası doğrulanamadı');
    const url = `${r.paymentPageUrl}${r.paymentPageUrl.includes('?') ? '&' : '?'}iframe=true`;
    return { url, token: r.token };
  }

  checkout(i: CheckoutInput): Promise<CheckoutStart> {
    return this.formBaslat(i, 'PRODUCT');
  }

  /** iyzico'nun sunucudan sunucuya bildirimi (webhook) kullanılmıyor: sonuç dönüşte ve işçide sorgulanır */
  verify() {
    return null;
  }

  /**
   * Ödeme formunun sonucu. İmza doğrulanmazsa fırlatır. Ödeme sürüyorsa ya da dolandırıcılık incelemesindeyse
   * (fraudStatus 0) null: işçi sonra yeniden sorar. iyzico yalnızca fraudStatus 1'de teslim edilmesini ister.
   */
  async result(token: string): Promise<Notification | null> {
    const r = await this.c.post<IyzicoOdeme>('/payment/iyzipos/checkoutform/auth/ecom/detail', {
      locale: 'tr',
      token,
    });
    // 5122: formda henüz ödeme denenmemiş (canlı iyzico, 15 Aralık 2026). Bekler; süresi dolunca sipariş iptal olur.
    if (r.status !== 'success' && String(r.errorCode) === '5122') return null;
    if (r.status !== 'success') {
      throw new Error(
        `iyzico: ${r.errorMessage ?? 'sonuç alınamadı'}${r.errorCode ? ` (${r.errorCode})` : ''}`,
      );
    }
    const oid = r.basketId ?? r.conversationId;
    if (!oid) return null;
    if (
      !this.c.imzaDogru(
        [
          r.paymentStatus,
          r.paymentId,
          r.currency,
          r.basketId,
          r.conversationId,
          imzaFiyati(r.paidPrice),
          imzaFiyati(r.price),
          r.token,
        ],
        r.signature,
      )
    )
      throw new Error('iyzico: sonuç imzası doğrulanamadı');
    if (r.paymentStatus === 'SUCCESS') {
      if (r.fraudStatus === 0) return null;
      if (r.fraudStatus === -1)
        return this.bildirim(oid, r, 'failed', 'Ödeme güvenlik incelemesinde reddedildi');
      return this.bildirim(oid, r, 'success');
    }
    if (r.paymentStatus === 'FAILURE')
      return this.bildirim(oid, r, 'failed', r.errorMessage ?? 'Ödeme onaylanmadı');
    return null;
  }

  private bildirim(oid: string, r: IyzicoOdeme, status: 'success' | 'failed', neden?: string): Notification {
    return {
      oid,
      status,
      amountKurus: kurusOf(r.price),
      totalKurus: kurusOf(r.paidPrice ?? r.price),
      method: 'card',
      failCode: status === 'failed' ? (r.errorCode ?? null) : null,
      failMessage: status === 'failed' ? (neden ?? null) : null,
      testMode: this.c.ortam === 'sandbox',
      cardToken: status === 'success' ? (r.cardUserKey ?? null) : null,
      providerRef: r.paymentId ?? null,
    };
  }

  /** Kart kaydeden ödeme formu (galeri aboneliği): kart kayıtlı kullanıcının anahtarıyla */
  cardCheckout(i: CardCheckoutInput): Promise<CheckoutStart> {
    return this.formBaslat(i, 'SUBSCRIPTION', i.utoken);
  }

  async cards(utoken: string): Promise<StoredCard[]> {
    const r = await this.c.post<IyzicoYanit & { cardDetails?: Record<string, string>[] }>(
      '/cardstorage/cards',
      {
        locale: 'tr',
        cardUserKey: utoken,
      },
    );
    if (r.status !== 'success' || !Array.isArray(r.cardDetails)) return [];
    return r.cardDetails.map((k) => ({
      ctoken: k.cardToken ?? '',
      last4: k.lastFourDigits ?? '',
      schema: (k.cardAssociation ?? 'KART').replace('MASTER_CARD', 'MASTERCARD').replace('_', ' '),
      requireCvv: false,
    }));
  }

  /** Saklı karttan çekim (3D'siz; iyzico'nun izniyle). Sonuç yanıtta kesindir, bildirim gelmez. */
  async chargeStored(i: CheckoutInput & { utoken: string; ctoken: string }): Promise<ChargeResult> {
    const fiyat = iyzicoFiyat(i.amountKurus);
    const r = await this.c.post<IyzicoOdeme>('/payment/auth', {
      locale: 'tr',
      conversationId: i.oid,
      price: fiyat,
      paidPrice: fiyat,
      currency: 'TRY',
      installment: 1,
      basketId: i.oid,
      paymentChannel: 'WEB',
      paymentGroup: 'SUBSCRIPTION',
      paymentCard: { cardUserKey: i.utoken, cardToken: i.ctoken },
      ...this.alici(i),
      basketItems: this.sepet(i),
    });
    if (r.status !== 'success') {
      const neden = `${r.errorMessage ?? 'Kart reddedildi'}${r.errorCode ? ` (${r.errorCode})` : ''}`.slice(
        0,
        300,
      );
      return { status: 'failed', message: neden, notification: this.bildirim(i.oid, r, 'failed', neden) };
    }
    if (
      !this.c.imzaDogru(
        [r.paymentId, r.currency, r.basketId, r.conversationId, imzaFiyati(r.paidPrice), imzaFiyati(r.price)],
        r.signature,
      )
    )
      throw new Error('iyzico: çekim yanıtının imzası doğrulanamadı');
    // İncelemedeki ödeme: sipariş beklemede kalır (bir gün içinde sonuçlanmazsa sahip inceler)
    if (r.fraudStatus === 0) return { status: 'wait_callback', message: 'Ödeme incelemede' };
    if (r.fraudStatus === -1)
      return {
        status: 'failed',
        message: 'Ödeme güvenlik incelemesinde reddedildi',
        notification: this.bildirim(i.oid, r, 'failed', 'Ödeme güvenlik incelemesinde reddedildi'),
      };
    return { status: 'success', message: null, notification: this.bildirim(i.oid, r, 'success') };
  }
}

/**
 * Geliştirme ve test: kendi sahte ödeme sayfamız (`/odeme/sahte/:no`). Sayfa PayTR'nin bildirimiyle aynı biçimde,
 * aynı özetle bildirim gönderir; böylece bildirim işleme kodu gerçek akışla aynı yoldan sınanır.
 */
export class FakePayment implements PaymentProvider {
  readonly ad = 'fake' as const;
  readonly key: string;
  readonly salt = 'sahte-tuz';
  constructor(
    private readonly apiUrl: string,
    secret: string,
  ) {
    this.key = `sahte-odeme:${secret}`;
  }
  async checkout(i: CheckoutInput): Promise<CheckoutStart> {
    return { url: `${this.apiUrl}/odeme/sahte/${encodeURIComponent(i.oid)}` };
  }
  async result() {
    return null;
  }
  /** Sahte sayfanın göndereceği bildirim gövdesi; kart saklandıysa kullanıcı anahtarıyla */
  notification(oid: string, status: 'success' | 'failed', amountKurus: number, utoken?: string) {
    const total = String(amountKurus);
    return {
      ...(utoken && status === 'success' ? { utoken } : {}),
      merchant_oid: oid,
      status,
      total_amount: total,
      payment_amount: total,
      payment_type: 'card',
      currency: 'TL',
      test_mode: '1',
      ...(status === 'failed'
        ? { failed_reason_code: '0', failed_reason_msg: 'Kart limiti yetersiz (sahte)' }
        : {}),
      hash: hmac(this.key, `${oid}${this.salt}${status}${total}`),
    };
  }
  verify(body: Record<string, string>) {
    return parseNotification(body, this.key, this.salt);
  }
  /** Sahte kart sayfası: kart bilgisi istenmez, "kartı kaydet" düğmeleri */
  async cardCheckout(i: CardCheckoutInput) {
    return { form: { action: `${this.apiUrl}/odeme/sahte/${encodeURIComponent(i.oid)}`, fields: {} } };
  }
  /** "sahte-red-" ile başlayan anahtarın kartı yenilemede reddedilir (başarısız yenileme denemesi için) */
  async cards(utoken: string): Promise<StoredCard[]> {
    const red = utoken.startsWith('sahte-red-');
    return [{ ctoken: `c-${utoken}`, last4: red ? '0002' : '4242', schema: 'VISA', requireCvv: false }];
  }
  async chargeStored(i: CheckoutInput & { utoken: string; ctoken: string }): Promise<ChargeResult> {
    if (i.utoken.startsWith('sahte-red-')) return { status: 'failed', message: 'Kart reddedildi (sahte)' };
    return { status: 'success', message: null };
  }
}

@Injectable()
export class PaymentProviderFactory {
  private provider: PaymentProvider | null = null;
  constructor(@Inject(ENV) private readonly env: Env) {}
  get(): PaymentProvider {
    if (this.provider) return this.provider;
    const e = this.env;
    this.provider =
      e.PAYMENT_PROVIDER === 'iyzico'
        ? new IyzicoPayment(
            new IyzicoIstemci(e.IYZICO_API_KEY as string, e.IYZICO_SECRET_KEY as string, e.IYZICO_ORTAM),
            e.API_PUBLIC_URL,
          )
        : e.PAYMENT_PROVIDER === 'paytr'
          ? new PaytrPayment(
              e.PAYTR_MERCHANT_ID as string,
              e.PAYTR_MERCHANT_KEY as string,
              e.PAYTR_MERCHANT_SALT as string,
              e.PAYTR_TEST_MODE,
            )
          : e.PAYMENT_PROVIDER === 'fake'
            ? new FakePayment(e.API_PUBLIC_URL, e.JWT_SECRET)
            : new NoPayment();
    return this.provider;
  }
}

// ── e-Arşiv ─────────────────────────────────────────────────────

export interface InvoiceInput {
  orderNo: string;
  date: Date;
  billing: {
    ad: string;
    eposta: string;
    il: string;
    ilce: string;
    /** Açık adres; alan eklenmeden önceki siparişlerde yok */
    adres?: string | undefined;
    kurumsal?: { unvan: string; vergiNo: string; vergiDairesi: string };
  };
  lines: { ad: string; adet: number; tutarKurus: number }[];
  totalKurus: number;
  vatKurus: number;
}

/**
 * e-Arşiv entegratörü (Karar 12.7): fatura no ve PDF döner. İadede yalnızca kesilmiş e-Arşiv iptal edilir; gider pusulası
 * ve alıcının iade faturası konsoldan girilir (e-Gider Pusulası alıcının T.C. kimlik no'sunu ve onay kodunu ister).
 */
export interface EArsivProvider {
  readonly ad: string;
  issue(i: InvoiceInput): Promise<{ no: string; pdf: Uint8Array }>;
  /** Siparişin e-Arşiv faturasını iptal eder; zaten iptalse bir şey yapmaz */
  cancel(orderNo: string): Promise<void>;
  isCancelled(orderNo: string): Promise<boolean>;
}

/** Entegratör yok: fatura kesilemez, kuyrukta bekler */
export class NoEArsiv implements EArsivProvider {
  readonly ad = 'none';
  async issue(): Promise<{ no: string; pdf: Uint8Array }> {
    throw new Error('e-Arşiv entegratörü henüz bağlanmadı');
  }
  async cancel(): Promise<void> {
    throw new Error('e-Arşiv entegratörü henüz bağlanmadı');
  }
  async isCancelled() {
    return false;
  }
}

/** Geliştirme ve test: "SAHTE" damgalı, gerçek olmayan bir fatura PDF'i üretir */
export class FakeEArsiv implements EArsivProvider {
  readonly ad = 'fake';
  async issue(i: InvoiceInput) {
    const no = `RGS${i.date.getFullYear()}${String(Date.now()).slice(-9)}`;
    return { no, pdf: basitPdf(no, i) };
  }
  private readonly iptaller = new Set<string>();
  async cancel(orderNo: string) {
    this.iptaller.add(orderNo);
  }
  async isCancelled(orderNo: string) {
    return this.iptaller.has(orderNo);
  }
}

@Injectable()
export class EArsivFactory {
  constructor(@Inject(ENV) private readonly env: Env) {}
  create(): EArsivProvider {
    const e = this.env;
    if (e.EARSIV_PROVIDER === 'fake') return new FakeEArsiv();
    if (e.EARSIV_PROVIDER === 'nilvera')
      return new NilveraEArsiv({
        apiUrl: e.NILVERA_ORTAM === 'canli' ? 'https://api.nilvera.com' : 'https://apitest.nilvera.com',
        apiKey: e.NILVERA_API_KEY as string,
        earsivSeri: e.NILVERA_EARSIV_SERI as string,
        efaturaSeri: e.NILVERA_EFATURA_SERI as string,
        site: new URL(e.WEB_ORIGIN).host,
        odemeAracisi: e.PAYMENT_PROVIDER === 'paytr' ? 'PayTR' : 'iyzico',
      });
    return new NoEArsiv();
  }
}

/** Türkçe harfleri PDF'in standart yazı tipinde gösterilebilir harflere çevirir (yalnızca sahte fatura için) */
const ascii = (s: string) =>
  s
    .replace(/[ğĞ]/g, (c) => (c === 'ğ' ? 'g' : 'G'))
    .replace(/[üÜ]/g, (c) => (c === 'ü' ? 'u' : 'U'))
    .replace(/[şŞ]/g, (c) => (c === 'ş' ? 's' : 'S'))
    .replace(/[ıİ]/g, (c) => (c === 'ı' ? 'i' : 'I'))
    .replace(/[öÖ]/g, (c) => (c === 'ö' ? 'o' : 'O'))
    .replace(/[çÇ]/g, (c) => (c === 'ç' ? 'c' : 'C'))
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[()\\]/g, ' ');

/** Tek sayfalık, metin içeren en küçük PDF */
function basitPdf(no: string, i: InvoiceInput): Uint8Array {
  const tl = (k: number) => `${(k / 100).toFixed(2)} TL`;
  const satirlar = [
    'SAHTE FATURA - GELISTIRME ORTAMI, GECERSIZDIR',
    `Fatura no: ${no}`,
    `Siparis no: ${i.orderNo}`,
    `Tarih: ${i.date.toISOString().slice(0, 10)}`,
    `Alici: ${i.billing.kurumsal ? `${i.billing.kurumsal.unvan} VKN ${i.billing.kurumsal.vergiNo}` : i.billing.ad}`,
    `${i.billing.il} / ${i.billing.ilce}`,
    '',
    ...i.lines.map((l) => `${l.adet} x ${l.ad}  ${tl(l.tutarKurus)}`),
    '',
    `KDV dahil toplam: ${tl(i.totalKurus)}   KDV (%20): ${tl(i.vatKurus)}`,
  ].map(ascii);
  const icerik = [
    'BT /F1 11 Tf 50 790 Td 16 TL',
    ...satirlar.map((s, n) => (n === 0 ? `(${s}) Tj` : `T* (${s}) Tj`)),
    'ET',
  ].join('\n');
  const nesneler = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(icerik)} >>\nstream\n${icerik}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const konumlar: number[] = [];
  nesneler.forEach((n, k) => {
    konumlar.push(Buffer.byteLength(pdf));
    pdf += `${k + 1} 0 obj\n${n}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${nesneler.length + 1}\n0000000000 65535 f \n`;
  for (const k of konumlar) pdf += `${String(k).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${nesneler.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, 'latin1'));
}
