import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AppleAuthTokens } from '../src/auth/apple-tokens.js';

describe('Apple ile giriş bağlantısı (Karar 18, 31)', () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const kur = (yanit: () => Response) => {
    const f = vi.fn(async (_url: string, _o: RequestInit) => yanit());
    const t = new AppleAuthTokens(
      {
        key: Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64'),
        keyId: 'ABCDEFGH12',
        teamId: 'TAKIM12345',
        clientId: 'com.ornek.app',
      },
      f as unknown as typeof fetch,
    );
    const son = () => ({
      url: f.mock.calls.at(-1)?.[0],
      form: f.mock.calls.at(-1)?.[1].body as URLSearchParams,
    });
    return { t, son };
  };

  it('yetki kodunu yenileme anahtarına çevirir; istemci sırrı imzalı', async () => {
    const { t, son } = kur(() => Response.json({ refresh_token: 'r.1' }));
    expect(await t.exchange('kod-1234567890')).toBe('r.1');
    expect(son().url).toBe('https://appleid.apple.com/auth/token');
    const [bas, govde] = String(son().form.get('client_secret')).split('.') as [string, string];
    expect(JSON.parse(Buffer.from(bas, 'base64url').toString())).toEqual({ alg: 'ES256', kid: 'ABCDEFGH12' });
    expect(JSON.parse(Buffer.from(govde, 'base64url').toString())).toMatchObject({
      iss: 'TAKIM12345',
      sub: 'com.ornek.app',
      aud: 'https://appleid.apple.com',
    });
  });

  it('bağlantıyı keser; zaten kesilmişse hata vermez, geçici hatada verir', async () => {
    const ok = kur(() => new Response(null, { status: 200 }));
    await ok.t.revoke('r.1');
    expect(ok.son().url).toBe('https://appleid.apple.com/auth/revoke');
    expect(ok.son().form.get('token')).toBe('r.1');
    await kur(() => Response.json({ error: 'invalid_grant' }, { status: 400 })).t.revoke('r.1');
    await expect(kur(() => Response.json({}, { status: 500 })).t.revoke('r.1')).rejects.toThrow('500');
  });
});
