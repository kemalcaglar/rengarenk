import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { uuidv7 } from '@rengarenk/db';
import { normalizeTrMobile, type SignupConsents, type TokenPair } from '@rengarenk/shared';
import { AppModule } from '../src/app.module.js';
import { registerXlsxBody } from '../src/catalog/xlsx-body.js';
import { registerUploadBodies } from '../src/common/upload-body.js';
import { type Db, PRISMA } from '../src/database/prisma.js';
import { IysKayitService } from '../src/notifications/iys.js';
import { registerCspReportBody } from '../src/security/csp-report.js';
import type { MemorySmsSender } from '../src/sms/console.sender.js';
import { SMS_SENDER } from '../src/sms/sms.js';
import { STORAGE, type Storage } from '../src/storage/storage.service.js';

/** Bellek içi depo: testler SeaweedFS'e bağlı kalmaz (CI'da depo servisi yok) */
export function memoryStorage(): Storage {
  const files = new Map<string, { body: Uint8Array; type: string }>();
  return {
    put: async (key, body, contentType) => {
      files.set(key, { body, type: contentType });
    },
    get: async (key) => {
      const { Readable } = await import('node:stream');
      const f = files.get(key);
      if (!f) throw new Error(`depoda yok: ${key}`);
      return { body: Readable.from([Buffer.from(f.body)]), contentType: f.type, length: f.body.byteLength };
    },
    delete: async (key) => {
      files.delete(key);
    },
  };
}

/** `degistir`: testin kendi sağlayıcıları (ör. arka plan ayırıcısı yerine sahtesi) */
export async function createTestApp(degistir?: (b: TestingModuleBuilder) => TestingModuleBuilder) {
  const taban = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(STORAGE)
    .useValue(memoryStorage());
  const mod = await (degistir ? degistir(taban) : taban).compile();
  const app = mod.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), { logger: ['error'] });
  registerXlsxBody(app);
  registerUploadBodies(app);
  registerCspReportBody(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return { app, sms: app.get<MemorySmsSender>(SMS_SENDER), db: app.get<Db>(PRISMA) };
}

export async function call(
  app: NestFastifyApplication,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  body?: object,
  token?: string,
) {
  const res = await app.inject({
    method,
    url,
    payload: body,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : undefined };
}

/** Üyelik onayları (Karar 59): yeni üye kullanım koşulları ve KVKK aydınlatma onayı olmadan açılmaz */
export const SIGNUP_CONSENTS = {
  kullanimKosullari: true,
  kvkkAydinlatma: true,
  ticariIleti: false,
  reklamOlcum: false,
} as const;

/** Testlerde formla üye olanın şifresi ve numaradan türetilen e-postası (Karar 18) */
export const TEST_SIFRE = 'Deneme1234';
export const testEposta = (phone: string) => `u${phone.replace(/\D/g, '')}@ornek.com`;

export interface UyeOlSecenek {
  ad?: [string, string];
  eposta?: string;
  sifre?: string;
  consents?: Partial<SignupConsents>;
  platform?: 'IOS' | 'ANDROID' | 'WEB';
  kurulum?: string;
}

/**
 * Üye ol (Karar 18): ad, soyad, e-posta, şifre ve telefon; telefona gelen kodla hesap açılır. Numara zaten kayıtlıysa
 * e-posta ve şifreyle giriş yapar (aynı kişinin ikinci oturumu).
 */
export async function uyeOl(
  app: NestFastifyApplication,
  phone: string,
  o: UyeOlSecenek = {},
): Promise<TokenPair & { userId: string; challengeId: string }> {
  const tel = normalizeTrMobile(phone) ?? phone;
  const db = app.get<Db>(PRISMA);
  const sms = app.get<MemorySmsSender>(SMS_SENDER);
  const kayitli = await db.user.findUnique({ where: { phone: tel }, select: { id: true, email: true } });
  if (kayitli) {
    const g = await call(app, 'POST', '/auth/login', {
      eposta: kayitli.email ?? o.eposta ?? testEposta(tel),
      sifre: o.sifre ?? TEST_SIFRE,
      ...(o.platform ? { platform: o.platform } : {}),
      ...(o.kurulum ? { kurulum: o.kurulum } : {}),
    });
    if (g.status !== 200) throw new Error(`giriş olmadı (${g.status}): ${JSON.stringify(g.body)}`);
    return { ...g.body, userId: kayitli.id, challengeId: '' };
  }
  const r = await call(app, 'POST', '/auth/register', {
    ad: o.ad?.[0] ?? 'Deneme',
    soyad: o.ad?.[1] ?? 'Kullanıcı',
    eposta: o.eposta ?? testEposta(tel),
    telefon: tel,
    sifre: o.sifre ?? TEST_SIFRE,
    consents: { ...SIGNUP_CONSENTS, ...o.consents },
    ...(o.platform ? { platform: o.platform } : {}),
    ...(o.kurulum ? { kurulum: o.kurulum } : {}),
  });
  if (r.status !== 200) throw new Error(`üyelik başlamadı (${r.status}): ${JSON.stringify(r.body)}`);
  const v = await call(app, 'POST', '/auth/register/verify', {
    challengeId: r.body.challengeId,
    code: sms.lastCode(tel),
    ...(o.kurulum ? { kurulum: o.kurulum } : {}),
  });
  if (v.status !== 200) throw new Error(`üyelik tamamlanmadı (${v.status}): ${JSON.stringify(v.body)}`);
  const u = await db.user.findUniqueOrThrow({ where: { phone: tel }, select: { id: true } });
  return { ...v.body, userId: u.id, challengeId: r.body.challengeId };
}

/**
 * Kişinin İYS kayıtlarını yazar ve paketini "Yüklendi" işaretler: ticari e-posta ve SMS yalnızca İYS'ye yüklenmiş
 * onaya gider (Karar 49).
 */
export async function iysYuklendi(app: NestFastifyApplication, userId: string) {
  const db = app.get<Db>(PRISMA);
  await app.get(IysKayitService).esitle(userId);
  const ids = (await db.iysRecord.findMany({ where: { userId, batchId: null }, select: { id: true } })).map(
    (r) => r.id,
  );
  if (!ids.length) return;
  const b = await db.iysBatch.create({
    data: {
      id: uuidv7(),
      count: ids.length,
      createdBy: uuidv7(),
      uploadedAt: new Date(),
      uploadedBy: uuidv7(),
    },
  });
  await db.iysRecord.updateMany({ where: { id: { in: ids } }, data: { batchId: b.id } });
}

/** Katalog dosyasının bir satırı (sahibin CSV'si; boş bırakılan sütunlar dosyada da boştur) */
export interface KatalogSatiri {
  yil: number;
  marka: string;
  model: string;
  yakit?: string;
  kasa?: string;
  motor?: string;
  versiyon?: string;
  arac?: string;
  uretim?: string;
  vites?: string;
  guc?: number;
  hacim?: number;
  detay?: string;
  kategori?: string;
}

export const KATALOG_BASLIK =
  'Kategori;Yıl;Yakıt;Marka;Model;Kasa;Motor;Versiyon;Araç;Üretim Yılları;Vites;Kasa Tipi;Motor Gücü;Motor Hacmi;Detay';

export function katalogCsv(satirlar: readonly KatalogSatiri[]) {
  const s = satirlar.map((r) =>
    [
      r.kategori ?? 'Otomobil',
      r.yil,
      r.yakit ?? 'Benzin',
      r.marka,
      r.model,
      r.kasa ?? '',
      r.motor ?? '',
      r.versiyon ?? '',
      r.arac ?? '',
      r.uretim ?? '',
      r.vites ?? '',
      r.kasa ?? '',
      r.guc ? `${r.guc}hp` : '',
      r.hacim ? `${r.hacim}cc` : '',
      r.detay ?? '',
    ].join(';'),
  );
  return new TextEncoder().encode(`﻿${[KATALOG_BASLIK, ...s].join('\n')}\n`);
}

/** Kataloğu dosyadan kurar (komut satırındaki gibi); kategorinin dosyada olmayan araçları son sürümden düşer */
export async function katalogYukle(app: NestFastifyApplication, satirlar: readonly KatalogSatiri[]) {
  const { CatalogImportService } = await import('../src/catalog/catalog-import.service.js');
  const r = await app.get(CatalogImportService).dosyaYukle(katalogCsv(satirlar), { trigger: 'komut' });
  if (r.durum !== 'APPLIED') throw new Error(`katalog yüklenemedi: ${r.durum} ${r.hata ?? ''}`);
  return r;
}

/**
 * e-Devlet doğrulaması (EİDS Faz 1) sahte sağlayıcıyla: oturum açılır, Bakanlığın dönüşü taklit edilir. `hesap`
 * verilirse galeri (yetkili kişi, vergi no), verilmezse kişinin bireysel hesabı.
 */
export async function eidsDogrula(app: NestFastifyApplication, token: string, hesap?: string) {
  const o = await call(app, 'POST', '/eids/oturum', { hesap, platform: 'web', hedef: '/garajim' }, token);
  if (o.status !== 200) throw new Error(`e-Devlet oturumu: ${o.status} ${JSON.stringify(o.body)}`);
  const t = new URL(o.body.yol as string, 'http://x').searchParams.get('t') as string;
  const d = await call(app, 'POST', '/eids/donus', { token: t, yetkiKodu: 'SAHTE12345678901234' });
  if (d.body?.sonuc !== 'tamam') throw new Error(`e-Devlet dönüşü: ${JSON.stringify(d.body)}`);
  return d.body;
}
