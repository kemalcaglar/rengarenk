import { createHmac } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '../src/database/prisma.js';
import {
  adSoyad,
  IyzicoIstemci,
  imzaFiyati,
  iyzicoFiyat,
  iyzicoTelefon,
  kurusOf,
} from '../src/payments/iyzico.js';
import { OrdersService } from '../src/payments/orders.service.js';
import { IyzicoPayment, type PaymentProvider, PaymentProviderFactory } from '../src/payments/providers.js';
import { IyzicoRefund } from '../src/refunds/executor/refund-gateway.js';
import { call, createTestApp, uyeOl } from './helpers.js';

/**
 * iyzico bağdaştırıcısı (8 Aralık 2026, sahip kararı; Karar 12, 38). Gerçek iyzico'ya gidilmez: `fetch` sahte iyzico
 * sunucusuna yönlenir; yanıtlar belgedeki kuralla (hex HMAC-SHA256, alanlar ":" ile) aynı gizli anahtarla imzalanır.
 */
const GIZLI = 'sandbox-gizli';
const imzala = (alanlar: (string | number | undefined)[]) =>
  createHmac('sha256', GIZLI)
    .update(alanlar.map((a) => (a === undefined ? '' : String(a))).join(':'))
    .digest('hex');

interface Istek {
  yol: string;
  body: Record<string, unknown>;
  basliklar: Record<string, string>;
}
const istekler: Istek[] = [];
let yanitla: (yol: string, body: Record<string, unknown>) => Record<string, unknown> = () => ({
  status: 'failure',
});
const gercekFetch = globalThis.fetch;

function sahteIyzico() {
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    const u = new URL(String(url));
    if (u.host !== 'sandbox-api.iyzipay.com') return gercekFetch(url, init);
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    istekler.push({ yol: u.pathname, body, basliklar: init?.headers as Record<string, string> });
    return new Response(JSON.stringify(yanitla(u.pathname, body)), {
      headers: { 'content-type': 'application/json' },
    });
  });
}
afterEach(() => {
  istekler.length = 0;
});

/** Başarılı ödeme formu sonucu (retrieve) */
function basariliSonuc(no: string, tl: number, ek: Record<string, unknown> = {}) {
  const r = {
    status: 'success',
    paymentStatus: 'SUCCESS',
    fraudStatus: 1,
    paymentId: `P${no}`,
    currency: 'TRY',
    basketId: no,
    conversationId: no,
    price: tl.toFixed(8),
    paidPrice: tl.toFixed(8),
    token: `tok-${no}`,
    ...ek,
  } as Record<string, unknown>;
  r.signature = imzala([
    r.paymentStatus as string,
    r.paymentId as string,
    r.currency as string,
    r.basketId as string,
    r.conversationId as string,
    String(Number(r.paidPrice)),
    String(Number(r.price)),
    r.token as string,
  ]);
  return r;
}

function formBaslatildi(body: Record<string, unknown>) {
  const token = `tok-${body.conversationId}`;
  return {
    status: 'success',
    conversationId: body.conversationId,
    token,
    paymentPageUrl: `https://sandbox-cpp.iyzipay.com?token=${token}&lang=tr`,
    signature: imzala([body.conversationId as string, token]),
  };
}

describe('iyzico yardımcıları', () => {
  it('tutar, imza tutarı, telefon ve ad soyad biçimleri', () => {
    expect(iyzicoFiyat(19_900)).toBe('199.0');
    expect(iyzicoFiyat(19_950)).toBe('199.5');
    expect(iyzicoFiyat(19_999)).toBe('199.99');
    expect(iyzicoFiyat(35_999)).toBe('359.99');
    expect(imzaFiyati('5.20000000')).toBe('5.2');
    expect(imzaFiyati(10.0)).toBe('10');
    expect(kurusOf('359.99000000')).toBe(35_999);
    expect(iyzicoTelefon('+905551112233')).toBe('+905551112233');
    expect(iyzicoTelefon('05551112233')).toBe('+905551112233');
    expect(iyzicoTelefon('5551112233')).toBe('+905551112233');
    expect(adSoyad('Ayşe Nur Yılmaz')).toEqual({ name: 'Ayşe Nur', surname: 'Yılmaz' });
    expect(adSoyad('Kadıköy')).toEqual({ name: 'Kadıköy', surname: 'Kadıköy' });
  });

  it('IYZWSv2 başlığı: rastgele + yol + gövde imzalanır, base64 içinde apiKey, randomKey, signature', () => {
    const c = new IyzicoIstemci('sandbox-anahtar', GIZLI, 'sandbox');
    const govde = '{"locale":"tr"}';
    const b = c.basliklar('/payment/auth', govde, '123abc');
    expect(b['x-iyzi-rnd']).toBe('123abc');
    const ic = Buffer.from(b.Authorization.replace('IYZWSv2 ', ''), 'base64').toString('utf8');
    const imza = createHmac('sha256', GIZLI).update(`123abc/payment/auth${govde}`).digest('hex');
    expect(ic).toBe(`apiKey:sandbox-anahtar&randomKey:123abc&signature:${imza}`);
    expect(c.base).toBe('https://sandbox-api.iyzipay.com');
    expect(new IyzicoIstemci('a', 'b', 'canli').base).toBe('https://api.iyzipay.com');
  });
});

describe('iyzico ödeme ve iade (sahte iyzico sunucusu)', () => {
  const c = new IyzicoIstemci('sandbox-anahtar', GIZLI, 'sandbox');
  const odeme = new IyzicoPayment(c, 'https://api.ornek');
  const girdi = {
    oid: 'RGTEST1',
    amountKurus: 32_700,
    email: 'ayse@ornek.com',
    userIp: '10.0.0.1',
    basket: [
      ['10 ek mesaj hakkı', '99.00', 1],
      ['Üst sıra · 7 gün', '228.00', 1],
    ] as [string, string, number][],
    userName: 'Ayşe Yılmaz',
    userAddress: 'Caferağa Mah. No: 1, Kadıköy / İstanbul',
    userPhone: '+905334440001',
    userId: 'kullanici-1',
    city: 'İstanbul',
    okUrl: 'https://web/ok',
    failUrl: 'https://web/hata',
  };
  beforeAll(sahteIyzico);
  afterAll(() => vi.unstubAllGlobals());

  it('ödeme formu: tek kalemli sepet, dönüş adresi, imzalı yanıt; çerçeve adresi', async () => {
    yanitla = (_y, b) => formBaslatildi(b);
    const r = await odeme.checkout(girdi);
    expect(r).toEqual({
      url: 'https://sandbox-cpp.iyzipay.com?token=tok-RGTEST1&lang=tr&iframe=true',
      token: 'tok-RGTEST1',
    });
    const [i] = istekler;
    expect(i?.yol).toBe('/payment/iyzipos/checkoutform/initialize/auth/ecom');
    expect(i?.basliklar.Authorization).toMatch(/^IYZWSv2 /);
    expect(i?.body).toMatchObject({
      price: '327.0',
      paidPrice: '327.0',
      currency: 'TRY',
      basketId: 'RGTEST1',
      paymentGroup: 'PRODUCT',
      callbackUrl: 'https://api.ornek/odeme/iyzico/donus/RGTEST1',
      enabledInstallments: [1],
      buyer: {
        name: 'Ayşe',
        surname: 'Yılmaz',
        gsmNumber: '+905334440001',
        city: 'İstanbul',
        country: 'Turkey',
      },
      basketItems: [
        {
          id: 'RGTEST1',
          name: 'Rengarenksite hizmetleri: 10 ek mesaj hakkı, Üst sıra · 7 gün',
          itemType: 'VIRTUAL',
          price: '327.0',
        },
      ],
    });
    // İmzası tutmayan yanıt kabul edilmez
    yanitla = (_y, b) => ({ ...formBaslatildi(b), signature: 'yanlis' });
    await expect(odeme.checkout(girdi)).rejects.toThrow('imzası');
  });

  it('sonuç: imzalı başarı, ret, incelemede bekler, imzası tutmayan reddedilir', async () => {
    yanitla = () => basariliSonuc('RGTEST1', 327, { cardUserKey: 'kullanici-anahtari' });
    expect(await odeme.result('tok-RGTEST1')).toMatchObject({
      oid: 'RGTEST1',
      status: 'success',
      amountKurus: 32_700,
      totalKurus: 32_700,
      providerRef: 'PRGTEST1',
      cardToken: 'kullanici-anahtari',
      testMode: true,
    });
    expect(istekler.at(-1)?.yol).toBe('/payment/iyzipos/checkoutform/auth/ecom/detail');

    yanitla = () =>
      basariliSonuc('RGTEST1', 327, { paymentStatus: 'FAILURE', errorMessage: 'Yetersiz bakiye' });
    expect(await odeme.result('tok')).toMatchObject({ status: 'failed', failMessage: 'Yetersiz bakiye' });

    yanitla = () => basariliSonuc('RGTEST1', 327, { fraudStatus: 0 });
    expect(await odeme.result('tok')).toBeNull();

    yanitla = () => ({ ...basariliSonuc('RGTEST1', 327), price: '1.00000000' });
    await expect(odeme.result('tok')).rejects.toThrow('imzası');

    // Formda henüz ödeme denenmemiş: hata değil, bekler
    yanitla = () => ({
      status: 'failure',
      errorCode: '5122',
      errorMessage: 'Gönderilen tokena ait ödeme bilgisi bulunamadı',
    });
    expect(await odeme.result('tok')).toBeNull();
    yanitla = () => ({ status: 'failure', errorCode: '5000', errorMessage: 'Sistem hatası' });
    await expect(odeme.result('tok')).rejects.toThrow('5000');
  });

  it('saklı karttan çekim: sonuç yanıtta; ret sipariş için başarısız bildirim', async () => {
    yanitla = (_y, b) => {
      const r = {
        status: 'success',
        fraudStatus: 1,
        paymentId: 'P9',
        currency: 'TRY',
        basketId: b.basketId,
        conversationId: b.conversationId,
        price: 1788,
        paidPrice: 1788,
      } as Record<string, unknown>;
      r.signature = imzala(['P9', 'TRY', b.basketId as string, b.conversationId as string, '1788', '1788']);
      return r;
    };
    const s = await odeme.chargeStored({ ...girdi, amountKurus: 178_800, utoken: 'ku', ctoken: 'kt' });
    expect(s).toMatchObject({ status: 'success', notification: { status: 'success', providerRef: 'P9' } });
    expect(istekler.at(-1)).toMatchObject({
      yol: '/payment/auth',
      body: {
        paymentCard: { cardUserKey: 'ku', cardToken: 'kt' },
        price: '1788.0',
        paymentGroup: 'SUBSCRIPTION',
      },
    });

    yanitla = () => ({ status: 'failure', errorCode: '10051', errorMessage: 'Kart limiti yetersiz' });
    expect(await odeme.chargeStored({ ...girdi, utoken: 'ku', ctoken: 'kt' })).toMatchObject({
      status: 'failed',
      message: 'Kart limiti yetersiz (10051)',
      notification: { oid: 'RGTEST1', status: 'failed' },
    });
  });

  it("iade: ödeme no'suyla v2; ret, uyuşmayan yanıt ve bağlantı hatası", async () => {
    const iade = new IyzicoRefund(c);
    const g = {
      oid: 'RGTEST1',
      paymentRef: 'P1',
      amountKurus: 9_900,
      referenceNo: 'IADE1',
      userIp: '10.0.0.1',
    };
    yanitla = (_y, b) => ({ status: 'success', paymentId: b.paymentId, price: Number(b.price) });
    expect(await iade.refund(g)).toEqual({ status: 'success', message: null, testMode: true });
    expect(istekler.at(-1)).toMatchObject({
      yol: '/v2/payment/refund',
      body: { paymentId: 'P1', price: '99.0', currency: 'TRY', ip: '10.0.0.1', conversationId: 'IADE1' },
    });

    expect((await iade.refund({ ...g, paymentRef: null })).status).toBe('failed');
    yanitla = () => ({ status: 'failure', errorCode: '5093', errorMessage: 'İade tutarı fazla' });
    expect(await iade.refund(g)).toMatchObject({
      status: 'failed',
      message: 'iyzico: İade tutarı fazla (5093)',
    });
    yanitla = () => ({ status: 'success', paymentId: 'P1', price: 1 });
    expect((await iade.refund(g)).status).toBe('unknown');
    yanitla = () => {
      throw new Error('bağlantı koptu');
    };
    expect((await iade.refund(g)).status).toBe('unknown');
  });
});

describe('iyzico ile sipariş (API)', () => {
  let app: NestFastifyApplication;
  let db: Db;
  let onceki: PaymentProvider | null;
  const fabrika = () => app.get(PaymentProviderFactory) as unknown as { provider: PaymentProvider | null };

  beforeAll(async () => {
    ({ app, db } = await createTestApp());
    onceki = fabrika().provider;
    fabrika().provider = new IyzicoPayment(
      new IyzicoIstemci('sandbox-anahtar', GIZLI, 'sandbox'),
      'http://api.test',
    );
    sahteIyzico();
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    fabrika().provider = onceki;
    await app.close();
  });

  const fatura = {
    ad: 'Ayşe Yılmaz',
    eposta: 'ayse@ornek.com',
    il: 'İstanbul',
    ilce: 'Kadıköy',
    adres: 'Caferağa Mah. Deneme Sok. No: 1',
  };
  const donus = (no: string, token: string) =>
    app.inject({
      method: 'POST',
      url: `/odeme/iyzico/donus/${no}`,
      payload: new URLSearchParams({ token }).toString(),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });

  it("ödeme formu açılır, dönüşte sonuç sorulur; ödeme no'su iade için saklanır; dönüş gelmezse işçi sorar", async () => {
    const t = (await uyeOl(app, '+905334449001')).accessToken as string;
    yanitla = (_y, b) => formBaslatildi(b);
    const siparis = async () =>
      (
        await call(
          app,
          'POST',
          '/orders',
          { kalemler: [{ urun: 'ek_talep' }], fatura, onay: { sozlesme: true } },
          t,
        )
      ).body as { no: string; odemeAdresi: string; toplamKurus: number };
    const s = await siparis();
    expect(s.odemeAdresi).toContain('iframe=true');
    const o = await db.order.findUniqueOrThrow({ where: { no: s.no } });
    expect(o).toMatchObject({ provider: 'iyzico', providerToken: `tok-${s.no}`, status: 'PENDING' });
    expect(istekler.at(-1)?.body).toMatchObject({
      buyer: { id: o.userId, registrationAddress: 'Caferağa Mah. Deneme Sok. No: 1, Kadıköy / İstanbul' },
    });

    // İmzası tutmayan sonuç işlenmez: sipariş beklemede kalır, tarayıcı "işleniyor" sayfasına gider
    yanitla = () => ({ ...basariliSonuc(s.no, s.toplamKurus / 100), signature: 'yanlis' });
    const r0 = await donus(s.no, `tok-${s.no}`);
    expect(r0.statusCode).toBe(303);
    expect((await db.order.findUniqueOrThrow({ where: { no: s.no } })).status).toBe('PENDING');

    // Başka siparişin sonucu bu siparişe yazılmaz
    yanitla = () => basariliSonuc('RGBASKA', s.toplamKurus / 100);
    expect((await donus(s.no, 'tok-baska')).headers.location).toContain('hata=1');
    expect((await db.order.findUniqueOrThrow({ where: { no: s.no } })).status).toBe('PENDING');

    yanitla = () => basariliSonuc(s.no, s.toplamKurus / 100);
    const r = await donus(s.no, `tok-${s.no}`);
    expect(r.statusCode).toBe(303);
    expect(r.headers.location).toMatch(new RegExp(`/haklarim/odeme-sonucu\\?siparis=${s.no}$`));
    expect((await db.order.findUniqueOrThrow({ where: { no: s.no } })).status).toBe('PAID');
    const p = await db.payment.findFirstOrThrow({ where: { order: { no: s.no }, status: 'success' } });
    expect(p).toMatchObject({
      provider: 'iyzico',
      providerRef: `P${s.no}`,
      amountKurus: BigInt(s.toplamKurus),
    });

    // Tarayıcı dönmedi: işçi formun anahtarıyla sorar
    yanitla = (_y, b) => formBaslatildi(b);
    const s2 = await siparis();
    await db.order.update({
      where: { no: s2.no },
      data: { createdAt: new Date(Date.now() - 10 * 60_000) },
    });
    yanitla = (_y, b) => basariliSonuc(String(b.token).replace('tok-', ''), s2.toplamKurus / 100);
    const h = await app.get(OrdersService).housekeeping();
    expect(h.iyzico).toBe(1);
    expect((await db.order.findUniqueOrThrow({ where: { no: s2.no } })).status).toBe('PAID');
  });
});
