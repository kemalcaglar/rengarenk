import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import type { Env } from '../config/env.js';

/**
 * Web araştırması (sahip kararı, 7 Aralık 2026): yapay zekâ internette arar ve kaynak bağlantılarıyla yanıt verir.
 * Yalnızca kişisel veri taşımayan katalog sorguları için (araç adı, yıl, paket); kullanıcı metni buraya gitmez.
 * Bedrock Nova Web Grounding yalnızca ABD bölgelerinde çalışır (docs.aws.amazon.com/nova/latest/nova2-userguide/
 * web-grounding.html), bu yüzden ayrı bölge ve ayrı sağlayıcı ayarıyla (`AI_ARASTIRMA_PROVIDER`) açılır; genel
 * yapay zekâ sağlayıcısı (`AI_PROVIDER`) bundan etkilenmez.
 */
export interface ArastirmaIstegi {
  model: string;
  system: string;
  prompt: string;
  maxOutputTokens: number;
}

export interface ArastirmaKaynagi {
  url: string;
  alan: string | null;
}

export interface ArastirmaSonucu {
  text: string;
  kaynaklar: ArastirmaKaynagi[];
  inputTokens: number;
  outputTokens: number;
}

export interface ArastirmaProvider {
  readonly ad: 'fake' | 'bedrock';
  arastir(r: ArastirmaIstegi): Promise<ArastirmaSonucu>;
}

export const ARASTIRMA_PROVIDER = Symbol('ARASTIRMA_PROVIDER');

/** Testte ve yerelde: verilen yanıtı ve kaynakları döndürür */
export class FakeArastirmaProvider implements ArastirmaProvider {
  readonly ad = 'fake';
  readonly calls: ArastirmaIstegi[] = [];
  yanit = '{"degerler":{},"gizle":[],"guven":0.5}';
  kaynaklar: ArastirmaKaynagi[] = [{ url: 'https://ornek.com/teknik', alan: 'ornek.com' }];
  fail = false;

  async arastir(r: ArastirmaIstegi): Promise<ArastirmaSonucu> {
    this.calls.push(r);
    if (this.fail) throw new Error('sahte araştırma hatası');
    return {
      text: this.yanit,
      kaynaklar: this.kaynaklar,
      inputTokens: Math.ceil(r.prompt.length / 4),
      outputTokens: Math.ceil(this.yanit.length / 4),
    };
  }
}

/** Converse çağrısının bu sınıfın kullandığı kısmı (testte sahte istemci verilir) */
export interface ArastirmaConverseClient {
  send(command: ConverseCommand): Promise<{
    output?: {
      message?: {
        content?: {
          text?: string;
          citationsContent?: { citations?: { location?: { web?: { url?: string; domain?: string } } }[] };
        }[];
      };
    };
    usage?: { inputTokens?: number; outputTokens?: number };
  }>;
}

/** Bedrock Nova Web Grounding: Converse API ve `nova_grounding` sistem aracı; kaynaklar yanıttaki atıflardan */
export class BedrockArastirmaProvider implements ArastirmaProvider {
  readonly ad = 'bedrock';
  constructor(private readonly client: ArastirmaConverseClient) {}

  static olustur(region: string, accessKeyId: string, secretAccessKey: string) {
    return new BedrockArastirmaProvider(
      new BedrockRuntimeClient({
        region,
        credentials: { accessKeyId, secretAccessKey },
        maxAttempts: 2,
        // Arama ve okuma bir dakikayı bulabilir
        requestHandler: { requestTimeout: 120_000 },
      }),
    );
  }

  async arastir(q: ArastirmaIstegi): Promise<ArastirmaSonucu> {
    const r = await this.client.send(
      new ConverseCommand({
        modelId: q.model,
        system: [{ text: q.system }],
        messages: [{ role: 'user', content: [{ text: q.prompt }] }],
        inferenceConfig: { maxTokens: q.maxOutputTokens },
        toolConfig: { tools: [{ systemTool: { name: 'nova_grounding' } }] },
      }),
    );
    const icerik = r.output?.message?.content ?? [];
    const text = icerik
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!text) throw new Error('Bedrock araştırması boş yanıt verdi');
    const gorulen = new Set<string>();
    const kaynaklar: ArastirmaKaynagi[] = [];
    for (const p of icerik)
      for (const c of p.citationsContent?.citations ?? []) {
        const url = c.location?.web?.url;
        if (!url || gorulen.has(url)) continue;
        gorulen.add(url);
        kaynaklar.push({ url, alan: c.location?.web?.domain ?? null });
      }
    return {
      text,
      kaynaklar,
      inputTokens: r.usage?.inputTokens ?? 0,
      outputTokens: r.usage?.outputTokens ?? 0,
    };
  }
}

/** none: araştırma yok (teknik özellik kontrolü çalışmaz) */
export function createArastirmaProvider(env: Env): ArastirmaProvider | null {
  if (env.AI_ARASTIRMA_PROVIDER === 'fake') return new FakeArastirmaProvider();
  if (env.AI_ARASTIRMA_PROVIDER === 'bedrock')
    return BedrockArastirmaProvider.olustur(
      env.AI_ARASTIRMA_REGION,
      env.BEDROCK_ACCESS_KEY_ID as string,
      env.BEDROCK_SECRET_ACCESS_KEY as string,
    );
  return null;
}
