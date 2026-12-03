import { createPrivateKey, createSign, type KeyObject } from 'node:crypto';
import type { Env } from '../config/env.js';

const APPLE = 'https://appleid.apple.com';

export interface AppleTokens {
  /** Girişte gelen tek kullanımlık yetki kodu → yenileme anahtarı */
  exchange(yetkiKodu: string): Promise<string | null>;
  /** Kişinin Apple hesabındaki uygulama bağlantısını keser */
  revoke(yenileme: string): Promise<void>;
}

export const APPLE_TOKENS = Symbol('APPLE_TOKENS');

/**
 * Apple ile giriş bağlantısı (Karar 18, 31): App Store kuralı gereği hesabını kapatan kişinin Apple'daki bağlantısı da
 * kesilir. "Sign in with Apple" anahtarıyla (push anahtarından ayrı .p8) imzalı istemci sırrı kullanılır.
 */
export class AppleAuthTokens implements AppleTokens {
  private readonly anahtar: KeyObject;
  constructor(
    private readonly ayar: { key: string; keyId: string; teamId: string; clientId: string },
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    this.anahtar = createPrivateKey(Buffer.from(ayar.key, 'base64').toString('utf8'));
  }

  private sir() {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const simdi = Math.floor(Date.now() / 1000);
    const govde = `${b64({ alg: 'ES256', kid: this.ayar.keyId })}.${b64({
      iss: this.ayar.teamId,
      iat: simdi,
      exp: simdi + 300,
      aud: APPLE,
      sub: this.ayar.clientId,
    })}`;
    const imza = createSign('SHA256')
      .update(govde)
      .sign({ key: this.anahtar, dsaEncoding: 'ieee-p1363' }, 'base64url');
    return `${govde}.${imza}`;
  }

  private istek(yol: string, alanlar: Record<string, string>) {
    return this.fetchFn(`${APPLE}${yol}`, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: this.ayar.clientId,
        client_secret: this.sir(),
        ...alanlar,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  }

  async exchange(yetkiKodu: string) {
    const r = await this.istek('/auth/token', { grant_type: 'authorization_code', code: yetkiKodu });
    const j = (await r.json().catch(() => ({}))) as { refresh_token?: string; error?: string };
    if (!r.ok) throw new Error(`Apple yetki kodu alınamadı (${r.status} ${j.error ?? ''})`);
    return j.refresh_token ?? null;
  }

  async revoke(yenileme: string) {
    const r = await this.istek('/auth/revoke', { token: yenileme, token_type_hint: 'refresh_token' });
    if (r.ok) return;
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    // Bağlantı zaten kesilmiş (kişi Apple ayarlarından kaldırmış)
    if (j.error === 'invalid_grant') return;
    throw new Error(`Apple bağlantısı kesilemedi (${r.status} ${j.error ?? ''})`);
  }
}

/** Anahtar yoksa null: giriş çalışır, bağlantı kesme için anahtar saklanmaz */
export function createAppleTokens(env: Env): AppleTokens | null {
  const clientId = env.APPLE_CLIENT_IDS[0];
  if (
    env.APPLE_AUTH_PROVIDER !== 'apple' ||
    !env.APPLE_GIRIS_KEY ||
    !env.APPLE_GIRIS_KEY_ID ||
    !env.APNS_TEAM_ID ||
    !clientId
  )
    return null;
  return new AppleAuthTokens({
    key: env.APPLE_GIRIS_KEY,
    keyId: env.APPLE_GIRIS_KEY_ID,
    teamId: env.APNS_TEAM_ID,
    clientId,
  });
}
