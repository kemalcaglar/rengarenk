import { createPrivateKey, createSign, type KeyObject } from 'node:crypto';
import { type ClientHttp2Session, connect } from 'node:http2';
import nodemailer, { type Transporter } from 'nodemailer';
import type { Env } from '../config/env.js';

// ── E-posta (Karar 50: Amazon SES, SMTP ile) ───────────────────

export interface EmailMessage {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** İşlemsel (varsayılan) ya da ticari: SES'te ayrı yapılandırma kümesi, biri şikâyet alırsa öteki etkilenmez */
  akis?: 'islemsel' | 'ticari';
  /** Ek (ör. zamanlanmış raporun PDF'i ve Excel'i) */
  attachments?: { filename: string; content: Buffer | string; contentType: string }[];
}

export interface EmailResult {
  /** kalici: adres yok ya da alan reddediyor (gönderim dışı listeye alınır) */
  status: 'sent' | 'temporary' | 'permanent';
  id: string | null;
  message: string | null;
}

export interface EmailSender {
  readonly ad: string;
  send(m: EmailMessage): Promise<EmailResult>;
}

class NoEmail implements EmailSender {
  readonly ad = 'none';
  async send(): Promise<EmailResult> {
    return { status: 'temporary', id: null, message: 'E-posta kanalı kapalı' };
  }
}

/** Test: gönderilenler bellekte */
export class MemoryEmail implements EmailSender {
  readonly ad = 'memory';
  readonly sent: EmailMessage[] = [];
  async send(m: EmailMessage): Promise<EmailResult> {
    this.sent.push(m);
    if (m.to.endsWith('@kalici-hata.test'))
      return { status: 'permanent', id: null, message: '550 adres yok' };
    return { status: 'sent', id: `mem-${this.sent.length}`, message: null };
  }
}

/** SES'in yapılandırma kümesini seçen başlık (Karar 50); küme tanımlı değilse boş */
export function sesBasliklari(
  env: Pick<Env, 'SES_YAPILANDIRMA_ISLEMSEL' | 'SES_YAPILANDIRMA_TICARI'>,
  m: Pick<EmailMessage, 'akis'>,
): Record<string, string> {
  const kume = m.akis === 'ticari' ? env.SES_YAPILANDIRMA_TICARI : env.SES_YAPILANDIRMA_ISLEMSEL;
  return kume ? { 'X-SES-CONFIGURATION-SET': kume } : {};
}

class SmtpEmail implements EmailSender {
  readonly ad = 'smtp';
  private readonly t: Transporter;
  constructor(private readonly env: Env) {
    this.t = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === '1',
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } : undefined,
    });
  }
  async send(m: EmailMessage): Promise<EmailResult> {
    try {
      const { akis: _akis, ...ileti } = m;
      const r = await this.t.sendMail({ ...ileti, headers: { ...m.headers, ...sesBasliklari(this.env, m) } });
      if (r.rejected?.length) return { status: 'permanent', id: r.messageId, message: 'Alıcı reddedildi' };
      return { status: 'sent', id: r.messageId ?? null, message: null };
    } catch (e) {
      const err = e as { responseCode?: number; message: string };
      const kalici = (err.responseCode ?? 0) >= 500 && (err.responseCode ?? 0) < 600;
      return { status: kalici ? 'permanent' : 'temporary', id: null, message: err.message.slice(0, 300) };
    }
  }
}

export function createEmailSender(env: Env): EmailSender {
  if (env.EMAIL_PROVIDER === 'smtp') return new SmtpEmail(env);
  if (env.EMAIL_PROVIDER === 'memory') return new MemoryEmail();
  return new NoEmail();
}

// ── Push (Karar 48: Android Firebase Cloud Messaging, iPhone doğrudan Apple) ──

export interface PushMessage {
  token: string;
  platform: 'ios' | 'android' | 'web';
  baslik: string;
  metin: string;
  url: string | null;
}

export interface PushResult {
  /** gecersiz: cihaz anahtarı artık geçerli değil (kapatılır) */
  status: 'sent' | 'temporary' | 'invalid';
  id: string | null;
  message: string | null;
  /** Gönderen (fcm | apns); verilmezse göndericinin adı */
  saglayici?: string;
}

export interface PushSender {
  readonly ad: string;
  send(m: PushMessage): Promise<PushResult>;
}

class NoPush implements PushSender {
  readonly ad = 'none';
  async send(): Promise<PushResult> {
    return { status: 'temporary', id: null, message: 'Push kanalı kapalı' };
  }
}

/** Geliştirme ve test: "gecersiz" ile başlayan anahtar geçersiz sayılır */
export class FakePush implements PushSender {
  readonly ad = 'fake';
  readonly sent: PushMessage[] = [];
  async send(m: PushMessage): Promise<PushResult> {
    if (m.token.startsWith('gecersiz')) return { status: 'invalid', id: null, message: 'UNREGISTERED' };
    this.sent.push(m);
    return { status: 'sent', id: `fake-${this.sent.length}`, message: null };
  }
}

/**
 * FCM HTTP v1 (firebase.google.com/docs/cloud-messaging/send-message): hizmet hesabıyla imzalı JWT → OAuth erişim
 * jetonu → `POST /v1/projects/{proje}/messages:send`. Push içeriğine kişisel veri konmaz: başlık ve kısa metin.
 */
class FcmPush implements PushSender {
  readonly ad = 'fcm';
  private readonly sa: { project_id: string; client_email: string; private_key: string };
  private jeton: { deger: string; bitis: number } | null = null;
  constructor(json: string) {
    this.sa = JSON.parse(Buffer.from(json, 'base64').toString('utf8'));
  }
  private async erisim() {
    if (this.jeton && this.jeton.bitis > Date.now() + 60_000) return this.jeton.deger;
    const simdi = Math.floor(Date.now() / 1000);
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const govde = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
      iss: this.sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: simdi,
      exp: simdi + 3600,
    })}`;
    const imza = createSign('RSA-SHA256').update(govde).sign(this.sa.private_key, 'base64url');
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${govde}.${imza}`,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const j = (await r.json()) as { access_token?: string; expires_in?: number };
    if (!j.access_token) throw new Error(`FCM erişim jetonu alınamadı (${r.status})`);
    this.jeton = { deger: j.access_token, bitis: Date.now() + (j.expires_in ?? 3600) * 1000 };
    return j.access_token;
  }
  async send(m: PushMessage): Promise<PushResult> {
    try {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${this.sa.project_id}/messages:send`, {
        method: 'POST',
        headers: { authorization: `Bearer ${await this.erisim()}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          message: {
            token: m.token,
            notification: { title: m.baslik, body: m.metin },
            data: m.url ? { url: m.url } : {},
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const j = (await r.json().catch(() => ({}))) as {
        name?: string;
        error?: { status?: string; message?: string };
      };
      if (r.ok) return { status: 'sent', id: j.name ?? null, message: null };
      const gecersiz =
        r.status === 404 || j.error?.status === 'UNREGISTERED' || j.error?.status === 'INVALID_ARGUMENT';
      return {
        status: gecersiz ? 'invalid' : 'temporary',
        id: null,
        message: j.error?.message?.slice(0, 300) ?? null,
      };
    } catch (e) {
      return { status: 'temporary', id: null, message: (e as Error).message.slice(0, 300) };
    }
  }
}

/**
 * Apple Push Notification service (HTTP/2, anahtarla imzalı jeton). Uygulama iPhone'da Apple'ın cihaz anahtarını kaydeder;
 * bu yüzden uygulamaya Firebase SDK'sı gerekmez ve iPhone push'u Google'dan geçmez. Ek veri `body` altında gider
 * (expo-notifications oradan okur).
 */
export class ApnsPush implements PushSender {
  readonly ad = 'apns';
  private readonly anahtar: KeyObject;
  private jeton: { deger: string; bitis: number } | null = null;
  private oturum: ClientHttp2Session | null = null;
  private suren = 0;
  constructor(
    private readonly ayar: { key: string; keyId: string; teamId: string; topic: string; url?: string },
  ) {
    this.anahtar = createPrivateKey(Buffer.from(ayar.key, 'base64').toString('utf8'));
  }

  /** Apple aynı jetonun 20–60 dakika kullanılmasını ister */
  private yetki() {
    if (this.jeton && this.jeton.bitis > Date.now()) return this.jeton.deger;
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const govde = `${b64({ alg: 'ES256', kid: this.ayar.keyId })}.${b64({
      iss: this.ayar.teamId,
      iat: Math.floor(Date.now() / 1000),
    })}`;
    const imza = createSign('SHA256')
      .update(govde)
      .sign({ key: this.anahtar, dsaEncoding: 'ieee-p1363' }, 'base64url');
    this.jeton = { deger: `${govde}.${imza}`, bitis: Date.now() + 45 * 60_000 };
    return this.jeton.deger;
  }

  private baglan() {
    if (this.oturum && !this.oturum.closed && !this.oturum.destroyed) return this.oturum;
    const o = connect(this.ayar.url ?? 'https://api.push.apple.com');
    const birak = () => {
      if (this.oturum === o) this.oturum = null;
    };
    // Bağlantı hatası isteğe de düşer; burada yalnızca oturum bırakılır
    o.on('error', birak);
    o.on('goaway', birak);
    o.on('close', birak);
    o.setTimeout(5 * 60_000, () => o.close());
    o.unref();
    this.oturum = o;
    return o;
  }

  async send(m: PushMessage): Promise<PushResult> {
    // Bağlantı yalnızca istek sürerken süreci ayakta tutar; boştayken kapanışı bekletmez
    this.suren++;
    let o: ClientHttp2Session | null = null;
    try {
      const oturum = this.baglan();
      o = oturum;
      oturum.ref();
      const r = await new Promise<{ durum: number; id: string | null; govde: string }>((ok, hata) => {
        const istek = oturum.request({
          ':method': 'POST',
          ':path': `/3/device/${encodeURIComponent(m.token)}`,
          authorization: `bearer ${this.yetki()}`,
          'apns-topic': this.ayar.topic,
          'apns-push-type': 'alert',
          'apns-priority': '10',
          'content-type': 'application/json',
        });
        let durum = 0;
        let id: string | null = null;
        let govde = '';
        istek.setEncoding('utf8');
        istek.setTimeout(15_000, () => istek.destroy(new Error('Apple yanıt vermedi')));
        istek.on('response', (h) => {
          durum = Number(h[':status']);
          id = typeof h['apns-id'] === 'string' ? h['apns-id'] : null;
        });
        istek.on('data', (p: string) => {
          govde += p;
        });
        istek.on('error', hata);
        istek.on('close', () =>
          durum ? ok({ durum, id, govde }) : hata(new Error('Apple bağlantısı kapandı')),
        );
        istek.end(
          JSON.stringify({
            aps: { alert: { title: m.baslik, body: m.metin }, sound: 'default' },
            body: m.url ? { url: m.url } : {},
          }),
        );
      });
      if (r.durum === 200) return { status: 'sent', id: r.id, message: null };
      const neden = (() => {
        try {
          return String((JSON.parse(r.govde) as { reason?: string }).reason ?? r.durum);
        } catch {
          return String(r.durum);
        }
      })();
      if (neden === 'ExpiredProviderToken') this.jeton = null;
      const gecersiz = r.durum === 410 || neden === 'BadDeviceToken' || neden === 'DeviceTokenNotForTopic';
      return { status: gecersiz ? 'invalid' : 'temporary', id: null, message: `APNs ${neden}` };
    } catch (e) {
      return { status: 'temporary', id: null, message: (e as Error).message.slice(0, 300) };
    } finally {
      if (--this.suren === 0 && o && !o.destroyed) o.unref();
    }
  }
}

/** iPhone'a Apple, diğer cihazlara Firebase ile gönderir */
export class PlatformPush implements PushSender {
  readonly ad = 'fcm';
  constructor(
    private readonly ios: PushSender,
    private readonly diger: PushSender,
  ) {}
  async send(m: PushMessage): Promise<PushResult> {
    const g = m.platform === 'ios' ? this.ios : this.diger;
    return { ...(await g.send(m)), saglayici: g.ad };
  }
}

export function createPushSender(env: Env): PushSender {
  if (env.PUSH_PROVIDER === 'fcm' && env.FCM_SERVICE_ACCOUNT)
    return new PlatformPush(
      env.APNS_KEY && env.APNS_KEY_ID && env.APNS_TEAM_ID
        ? new ApnsPush({
            key: env.APNS_KEY,
            keyId: env.APNS_KEY_ID,
            teamId: env.APNS_TEAM_ID,
            topic: env.APNS_TOPIC,
          })
        : new NoPush(),
      new FcmPush(env.FCM_SERVICE_ACCOUNT),
    );
  if (env.PUSH_PROVIDER === 'fake') return new FakePush();
  return new NoPush();
}

export const EMAIL_SENDER = Symbol('EMAIL_SENDER');
export const PUSH_SENDER = Symbol('PUSH_SENDER');
