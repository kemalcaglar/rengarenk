import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { BadRequestException } from '@nestjs/common';

/**
 * Bağlantısı verilen görseli indirir (konsolda "görsel bağlantısı"; sahip isteği, 2 Ocak 2027). Sunucu adına dışarıya
 * istek attığı için iç ağa ulaşılamaz: yalnızca http/https ve 80/443, özel, döngü, bağlantı-yerel (AWS üst veri
 * adresi 169.254.169.254 dahil) ve ayrılmış adresler reddedilir. Adres bağlanma anında denetlenir (ad çözümlemesi
 * bağlantının kendisinde), bu yüzden ad ikinci çözümlemede iç adrese dönse de (DNS rebinding) geçemez; her
 * yönlendirme aynı denetimden geçer.
 */

export interface UzakGorsel {
  getir(adres: string): Promise<Uint8Array>;
}
export const UZAK_GORSEL = Symbol('UZAK_GORSEL');

export const UZAK_GORSEL_EN_COK = 10 * 1024 * 1024;
const SURE_MS = 20_000;
const YONLENDIRME_EN_COK = 3;

// İki ayrı liste: BlockList IPv4 adresini IPv6 kurallarıyla da (::ffff: eşlemesiyle) karşılaştırır
const YASAK4 = new BlockList();
const YASAK6 = new BlockList();
for (const [a, p] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  YASAK4.addSubnet(a, p, 'ipv4');
for (const [a, p] of [
  ['::', 128],
  ['::1', 128],
  ['::ffff:0:0', 96],
  ['64:ff9b::', 96],
  ['100::', 64],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const)
  YASAK6.addSubnet(a, p, 'ipv6');

/** İç ağ ya da ayrılmış adres mi (IP olmayan değer de yasak sayılır) */
export function adresYasak(ip: string): boolean {
  const tur = isIP(ip);
  if (tur === 4) return YASAK4.check(ip, 'ipv4');
  if (tur === 6) return YASAK6.check(ip, 'ipv6');
  return true;
}

class YasakAdres extends Error {}

const hata = (m: string) => new BadRequestException(`Görsel indirilemedi: ${m}`);

export class UzakGorselIndirici implements UzakGorsel {
  /** `testIzinli` yalnızca testte: bu adreslere her porttan izin verir (yerel sunucuyla yönlendirme, boyut, tür) */
  constructor(private readonly secenek: { testIzinli?: string[] } = {}) {}

  private yasak(ip: string) {
    return !this.secenek.testIzinli?.includes(ip) && adresYasak(ip);
  }

  private readonly lookup: LookupFunction = (ad, options, cb) => {
    dnsLookup(ad, { ...options, all: true }, (err, sonuc) => {
      const liste = (sonuc ?? []) as LookupAddress[];
      const ilk = liste[0];
      if (err || !ilk) return (cb as (e: Error | null) => void)(err ?? new Error('adres bulunamadı'));
      if (liste.some((a) => this.yasak(a.address)))
        return (cb as (e: Error | null) => void)(new YasakAdres('iç ağ adresi'));
      if (options.all) return (cb as (e: null, l: LookupAddress[]) => void)(null, liste);
      return cb(null, ilk.address, ilk.family);
    });
  };

  async getir(adres: string): Promise<Uint8Array> {
    let url = this.denetle(adres);
    for (let i = 0; ; i++) {
      const yanit = await this.iste(url);
      if (yanit.yonlendir) {
        if (i >= YONLENDIRME_EN_COK) throw hata('çok fazla yönlendirme');
        url = this.denetle(new URL(yanit.yonlendir, url).toString());
        continue;
      }
      return yanit.govde as Uint8Array;
    }
  }

  private denetle(adres: string): URL {
    let url: URL;
    try {
      url = new URL(adres.trim());
    } catch {
      throw hata('bağlantı geçersiz');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:')
      throw hata('yalnızca http ya da https bağlantısı');
    if (url.port && url.port !== '80' && url.port !== '443' && !this.secenek.testIzinli)
      throw hata('yalnızca 80 ve 443 portu');
    if (url.username || url.password) throw hata('kullanıcı adı ve şifre içeren bağlantı kabul edilmez');
    const ad = url.hostname.replace(/^\[|\]$/g, '');
    if (isIP(ad) && this.yasak(ad)) throw hata('iç ağ adresine izin verilmez');
    return url;
  }

  private iste(url: URL): Promise<{ yonlendir?: string; govde?: Uint8Array }> {
    const modul = url.protocol === 'https:' ? https : http;
    return new Promise((coz, red) => {
      const zaman = setTimeout(() => istek.destroy(new Error('süre doldu')), SURE_MS);
      const resolve = (v: { yonlendir?: string; govde?: Uint8Array }) => {
        clearTimeout(zaman);
        coz(v);
      };
      const reject = (e: Error) => {
        clearTimeout(zaman);
        red(e);
      };
      const istek = modul.get(
        url,
        {
          agent: false,
          lookup: this.lookup,
          headers: {
            'user-agent': 'Mozilla/5.0 (compatible; RengarenksiteGorsel/1.0)',
            accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
          },
        },
        (res: IncomingMessage) => {
          const durum = res.statusCode ?? 0;
          if ([301, 302, 303, 307, 308].includes(durum) && res.headers.location) {
            res.resume();
            return resolve({ yonlendir: res.headers.location });
          }
          if (durum !== 200) {
            res.resume();
            return reject(
              hata(
                `site görseli vermedi (HTTP ${durum}). Görseli bilgisayara indirip dosya olarak yükleyebilirsin`,
              ),
            );
          }
          const tur = String(res.headers['content-type'] ?? '').toLowerCase();
          if (tur && !tur.startsWith('image/') && !tur.startsWith('application/octet-stream')) {
            res.resume();
            return reject(
              hata('bağlantı bir görsel değil (sayfanın değil, görselin kendi bağlantısını ver)'),
            );
          }
          if (Number(res.headers['content-length'] ?? 0) > UZAK_GORSEL_EN_COK) {
            res.destroy();
            return reject(hata('görsel 10 MB’tan büyük'));
          }
          const parcalar: Buffer[] = [];
          let boy = 0;
          res.on('data', (p: Buffer) => {
            boy += p.length;
            if (boy > UZAK_GORSEL_EN_COK) {
              res.destroy();
              reject(hata('görsel 10 MB’tan büyük'));
              return;
            }
            parcalar.push(p);
          });
          res.on('end', () => resolve({ govde: new Uint8Array(Buffer.concat(parcalar)) }));
          res.on('error', () => reject(hata('bağlantı yarıda kesildi')));
        },
      );
      istek.on('error', (e) => {
        if (e instanceof YasakAdres) reject(hata('iç ağ adresine izin verilmez'));
        else if (e.message === 'süre doldu') reject(hata('site 20 saniyede yanıt vermedi'));
        else reject(hata('siteye ulaşılamadı'));
      });
    });
  }
}
