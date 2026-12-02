import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { createServer, type Http2Server, type IncomingHttpHeaders } from 'node:http2';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ApnsPush, FakePush, PlatformPush } from '../src/notifications/channels.js';

/** Sahte Apple: gelen isteği saklar, cihaz koduna göre yanıt verir */
describe("iPhone push'u doğrudan Apple'dan (Karar 48)", () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const istekler: { h: IncomingHttpHeaders; govde: string }[] = [];
  let sunucu: Http2Server;
  let apns: ApnsPush;

  beforeAll(async () => {
    sunucu = createServer();
    sunucu.on('stream', (s, h) => {
      let govde = '';
      s.on('data', (p) => {
        govde += p;
      });
      s.on('end', () => {
        istekler.push({ h, govde });
        const yol = String(h[':path']);
        const [durum, neden] = yol.endsWith('/silindi')
          ? [410, 'Unregistered']
          : yol.endsWith('/bozuk')
            ? [400, 'BadDeviceToken']
            : yol.endsWith('/yogun')
              ? [503, 'ServiceUnavailable']
              : [200, null];
        s.respond({ ':status': durum, 'apns-id': 'apns-1' });
        s.end(neden ? JSON.stringify({ reason: neden }) : undefined);
      });
    });
    await new Promise<void>((ok) => sunucu.listen(0, '127.0.0.1', ok));
    apns = new ApnsPush({
      key: Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64'),
      keyId: 'ABCDEFGH12',
      teamId: 'TAKIM12345',
      topic: 'com.ornek.app',
      url: `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`,
    });
  });
  afterAll(() => {
    sunucu.close();
  });

  const ileti = (token: string) => ({
    token,
    platform: 'ios' as const,
    baslik: 'Yeni mesaj',
    metin: 'Talebine yazıldı',
    url: '/mesajlarim',
  });

  it('imzalı jeton, başlıklar ve expo-notifications verisi; jeton yeniden kullanılır', async () => {
    expect(await apns.send(ileti('cihaz'))).toEqual({ status: 'sent', id: 'apns-1', message: null });
    await apns.send(ileti('cihaz'));
    const [a, b] = istekler;
    expect(a?.h).toMatchObject({ 'apns-topic': 'com.ornek.app', 'apns-push-type': 'alert' });
    expect(a?.h.authorization).toBe(b?.h.authorization);
    expect(JSON.parse(a?.govde ?? '')).toEqual({
      aps: { alert: { title: 'Yeni mesaj', body: 'Talebine yazıldı' }, sound: 'default' },
      body: { url: '/mesajlarim' },
    });
    const [bas, govde, imza] = String(a?.h.authorization).replace('bearer ', '').split('.') as [
      string,
      string,
      string,
    ];
    expect(JSON.parse(Buffer.from(bas, 'base64url').toString())).toEqual({ alg: 'ES256', kid: 'ABCDEFGH12' });
    expect(JSON.parse(Buffer.from(govde, 'base64url').toString()).iss).toBe('TAKIM12345');
    expect(
      verify(
        'SHA256',
        Buffer.from(`${bas}.${govde}`),
        {
          key: createPublicKey(publicKey.export({ type: 'spki', format: 'pem' })),
          dsaEncoding: 'ieee-p1363',
        },
        Buffer.from(imza, 'base64url'),
      ),
    ).toBe(true);
  });

  it('silinen ya da bozuk cihaz kapatılır, geçici hatada yeniden denenir', async () => {
    expect((await apns.send(ileti('silindi'))).status).toBe('invalid');
    expect((await apns.send(ileti('bozuk'))).status).toBe('invalid');
    expect(await apns.send(ileti('yogun'))).toMatchObject({
      status: 'temporary',
      message: 'APNs ServiceUnavailable',
    });
  });

  it("iPhone Apple'a, Android Firebase'e gider", async () => {
    const diger = new FakePush();
    const p = new PlatformPush(apns, diger);
    expect(await p.send(ileti('cihaz'))).toMatchObject({ status: 'sent', saglayici: 'apns' });
    expect(await p.send({ ...ileti('android-cihaz'), platform: 'android' })).toMatchObject({
      saglayici: 'fake',
    });
    expect(diger.sent).toHaveLength(1);
  });
});
