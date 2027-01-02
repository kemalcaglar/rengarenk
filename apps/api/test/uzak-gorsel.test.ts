import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adresYasak, UZAK_GORSEL_EN_COK, UzakGorselIndirici } from '../src/common/uzak-gorsel.js';

/** Görsel bağlantısından indirme (sahip isteği, 2 Ocak 2027): iç ağ koruması, yönlendirme, tür ve boyut */

let sunucu: Server;
let kok: string;
const GORSEL = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

beforeAll(async () => {
  sunucu = createServer((req, res) => {
    const yol = req.url ?? '/';
    if (yol === '/gorsel.jpg') return res.writeHead(200, { 'content-type': 'image/jpeg' }).end(GORSEL);
    if (yol === '/yonlen') return res.writeHead(302, { location: '/gorsel.jpg' }).end();
    if (yol === '/dongu') return res.writeHead(302, { location: '/dongu' }).end();
    if (yol === '/ice') return res.writeHead(302, { location: 'http://169.254.169.254/latest/' }).end();
    if (yol === '/sayfa') return res.writeHead(200, { 'content-type': 'text/html' }).end('<html></html>');
    if (yol === '/buyuk') {
      res.writeHead(200, { 'content-type': 'image/jpeg' });
      const parca = Buffer.alloc(1024 * 1024);
      for (let i = 0; i <= UZAK_GORSEL_EN_COK / parca.length; i++) res.write(parca);
      return res.end();
    }
    return res.writeHead(404).end();
  });
  await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', r));
  kok = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => sunucu.close(() => r())));

describe('uzak görsel', () => {
  it('iç ağ ve ayrılmış adresler yasak', () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '172.20.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:8.8.8.8',
      'ornek.com',
    ])
      expect(adresYasak(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '63.184.9.173', '2a00:1450:4001:82a::200e'])
      expect(adresYasak(ip), ip).toBe(false);
  });

  it('gerçek indirici yerel sunucuya ulaşamaz (ad çözümlemesiyle de)', async () => {
    const d = new UzakGorselIndirici();
    await expect(d.getir(`${kok}/gorsel.jpg`)).rejects.toThrow('80 ve 443');
    await expect(d.getir('http://127.0.0.1/gorsel.jpg')).rejects.toThrow('iç ağ');
    await expect(d.getir('http://localhost/gorsel.jpg')).rejects.toThrow('iç ağ');
    await expect(d.getir('http://[::1]/gorsel.jpg')).rejects.toThrow('iç ağ');
    await expect(d.getir('file:///etc/passwd')).rejects.toThrow('http');
  });

  it('görsel iner; yönlendirme izlenir ve her adımda denetlenir', async () => {
    const d = new UzakGorselIndirici({ testIzinli: ['127.0.0.1'] });
    expect(Buffer.from(await d.getir(`${kok}/gorsel.jpg`))).toEqual(GORSEL);
    expect(Buffer.from(await d.getir(`${kok}/yonlen`))).toEqual(GORSEL);
    await expect(d.getir(`${kok}/dongu`)).rejects.toThrow('yönlendirme');
    await expect(d.getir(`${kok}/yok`)).rejects.toThrow('HTTP 404');
    await expect(d.getir(`${kok}/sayfa`)).rejects.toThrow('görsel değil');
    await expect(d.getir(`${kok}/buyuk`)).rejects.toThrow('10 MB');
    await expect(d.getir(`${kok}/ice`)).rejects.toThrow('iç ağ');
  });
});
