import { DetectTextCommand, RekognitionClient } from '@aws-sdk/client-rekognition';

/**
 * Katalog fotoğrafında plakayı otomatik bulma (Karar 34; sahip kararı, 14 Aralık 2026). Bulunan alanlar yüklemede
 * bulanıklaştırılır; bulunamazsa ya da yanlış bulunursa konsolda elle işaretlenir. Özgün kopya yalnızca konsolda
 * görünür.
 */

/** Fotoğrafa oranla alan (0–1) */
export interface Alan {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlakaSonucu {
  /** bulundu | bulunamadi | kapali (bulucu kapalı ya da hata) */
  durum: 'bulundu' | 'bulunamadi' | 'kapali';
  alanlar: Alan[];
}

export interface PlakaBulucu {
  readonly ad: string;
  bul(jpeg: Uint8Array): Promise<PlakaSonucu>;
}

export const PLAKA_BULUCU = Symbol('PLAKA_BULUCU');

/**
 * Türkiye plakası: il kodu (01–81), 1–3 harf, 2–4 rakam ("34 ABC 123", "06 A 1234"). Yazı tanıma boşlukları ve AB
 * şeridindeki "TR"yi ayrı okuyabilir; ikisi de atılır.
 */
export function plakaMi(metin: string): boolean {
  const s = metin
    .toLocaleUpperCase('tr-TR')
    .replace(/[\s.\-·]/g, '')
    .replace(/^TR/, '');
  return /^(0[1-9]|[1-7]\d|8[01])[A-ZÇĞİÖŞÜ]{1,3}\d{2,4}$/.test(s) && s.length >= 5 && s.length <= 9;
}

/** Plaka alanını kenarlardan genişletir (AB şeridi ve çerçeve de kapansın) ve fotoğraf içinde tutar */
export function genislet(a: Alan): Alan {
  const x = Math.max(0, a.x - a.w * 0.15);
  const y = Math.max(0, a.y - a.h * 0.35);
  const w = Math.min(1 - x, a.w * 1.3);
  const h = Math.min(1 - y, a.h * 1.7);
  return { x, y, w, h };
}

export class KapaliPlaka implements PlakaBulucu {
  readonly ad = 'none';
  async bul(): Promise<PlakaSonucu> {
    return { durum: 'kapali', alanlar: [] };
  }
}

/** AWS Rekognition DetectText (Frankfurt). Fotoğraf yalnızca bu istekte gider, AWS'de saklanmaz. */
export class RekognitionPlaka implements PlakaBulucu {
  readonly ad = 'rekognition';
  constructor(private readonly client: Pick<RekognitionClient, 'send'>) {}

  static olustur(region: string, accessKeyId: string, secretAccessKey: string) {
    return new RekognitionPlaka(
      new RekognitionClient({
        region,
        credentials: { accessKeyId, secretAccessKey },
        maxAttempts: 2,
        requestHandler: { requestTimeout: 20_000 },
      }),
    );
  }

  async bul(jpeg: Uint8Array): Promise<PlakaSonucu> {
    try {
      const r = await this.client.send(new DetectTextCommand({ Image: { Bytes: jpeg } }));
      const satirlar = (r.TextDetections ?? []).filter(
        (t) => t.Type === 'LINE' && t.DetectedText && t.Geometry?.BoundingBox,
      );
      const alanlar = satirlar
        .filter((t) => plakaMi(t.DetectedText as string))
        .map((t) => {
          const b = t.Geometry?.BoundingBox ?? {};
          return genislet({ x: b.Left ?? 0, y: b.Top ?? 0, w: b.Width ?? 0, h: b.Height ?? 0 });
        })
        .filter((a) => a.w > 0 && a.h > 0);
      return { durum: alanlar.length ? 'bulundu' : 'bulunamadi', alanlar };
    } catch {
      // Ağ ya da yetki hatası: yükleme sürer, plaka konsolda elle işaretlenir
      return { durum: 'kapali', alanlar: [] };
    }
  }
}

/** Ortam ayarından plaka bulucu (`PLAKA_PROVIDER`) */
export function plakaBulucuOlustur(env: {
  PLAKA_PROVIDER: 'none' | 'rekognition';
  PLAKA_REGION: string;
  PLAKA_ACCESS_KEY_ID?: string;
  PLAKA_SECRET_ACCESS_KEY?: string;
}): PlakaBulucu {
  if (env.PLAKA_PROVIDER === 'rekognition' && env.PLAKA_ACCESS_KEY_ID && env.PLAKA_SECRET_ACCESS_KEY)
    return RekognitionPlaka.olustur(env.PLAKA_REGION, env.PLAKA_ACCESS_KEY_ID, env.PLAKA_SECRET_ACCESS_KEY);
  return new KapaliPlaka();
}
