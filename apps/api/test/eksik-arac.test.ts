import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { EKSIK_ARAC_GUNLUK } from '@rengarenk/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/database/prisma.js';
import { call, createTestApp, uyeOl } from './helpers.js';
import { createStaff, loginAs, staffCall } from './staff-helpers.js';

let app: NestFastifyApplication;
let db: Db;

beforeAll(async () => {
  ({ app, db } = await createTestApp());
});
afterAll(() => app.close());

describe('"Aradığım araç burada yok" bildirimi (sahip isteği, 15 Aralık 2026)', () => {
  it('üye bildirir: satır, işlem kaydı ve olay aynı işlemde; konsolda listelenir ve kapatılır', async () => {
    const bildir = (b: object, t?: string) => call(app, 'POST', '/catalog/eksik-arac', b, t);
    const temel = { kategori: 'otomobil', marka: 'Togg', model: 'T10F' };

    // Giriş gerekir
    expect((await bildir(temel)).status).toBe(401);

    const uye = await uyeOl(app, '+905327779101', { ad: ['Ayşe', 'Yılmaz'] });
    const t = uye.accessToken as string;

    // Doğrulama: boş marka, uzun not, bilinmeyen alan, bilinmeyen kategori
    expect((await bildir({ ...temel, marka: '  ' }, t)).status).toBe(400);
    expect((await bildir({ ...temel, not: 'x'.repeat(501) }, t)).status).toBe(400);
    expect((await bildir({ ...temel, telefon: '05550000000' }, t)).status).toBe(400);
    expect((await bildir({ ...temel, kategori: 'uzay-gemisi' }, t)).status).toBe(404);

    const r = await bildir({ ...temel, yil: 2025, not: 'V2 RWD Uzun menzil' }, t);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ id: expect.any(String), status: 'yeni' });
    const satir = await db.catalogMissingReport.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(satir).toMatchObject({
      userId: uye.userId,
      category: 'otomobil',
      make: 'Togg',
      series: 'T10F',
      year: 2025,
      details: 'V2 RWD Uzun menzil',
      status: 'yeni',
    });
    const olay = await db.outboxEvent.findFirstOrThrow({ where: { type: 'katalog.eksik_arac_bildirildi' } });
    expect(olay.payload).toEqual({ reportId: r.body.id });
    const kayit = await db.auditLog.findFirstOrThrow({
      where: { action: 'eksik_arac_bildirildi', entityId: r.body.id },
    });
    // Kullanıcının notu işlem kaydına yazılmaz
    expect(JSON.stringify(kayit.after)).not.toContain('Uzun menzil');

    // İzin: kategori.ayarla olmayan çalışan göremez
    const moderator = (await loginAs(app, await createStaff(db, 'MODERATOR'))).token;
    expect((await staffCall(app, 'GET', '/staff/catalog/eksik-arac', undefined, moderator)).status).toBe(403);
    expect(
      (
        await staffCall(
          app,
          'POST',
          `/staff/catalog/eksik-arac/${r.body.id}`,
          { durum: 'eklendi' },
          moderator,
        )
      ).status,
    ).toBe(403);

    const owner = (await loginAs(app, await createStaff(db, 'OWNER'))).token;
    expect((await staffCall(app, 'GET', '/staff/me', undefined, owner)).body.newMissingReports).toBe(1);
    const yeni = await staffCall(app, 'GET', '/staff/catalog/eksik-arac?durum=yeni', undefined, owner);
    expect(yeni.status).toBe(200);
    expect(yeni.body).toHaveLength(1);
    expect(yeni.body[0]).toMatchObject({
      id: r.body.id,
      kategori: 'otomobil',
      marka: 'Togg',
      model: 'T10F',
      yil: 2025,
      not: 'V2 RWD Uzun menzil',
      durum: 'yeni',
      kullanici: 'Ayşe Y.',
      userId: uye.userId,
    });
    expect(
      (await staffCall(app, 'GET', '/staff/catalog/eksik-arac?durum=uydurma', undefined, owner)).status,
    ).toBe(400);

    const karar = (b: object) => staffCall(app, 'POST', `/staff/catalog/eksik-arac/${r.body.id}`, b, owner);
    expect((await karar({ durum: 'yeni' })).status).toBe(400);
    const k = await karar({ durum: 'eklendi', not: 'Aralık dosyasına eklendi' });
    expect(k.status).toBe(200);
    expect(k.body).toEqual({ id: r.body.id, status: 'eklendi' });
    expect((await karar({ durum: 'reddedildi' })).status).toBe(409);
    const kapali = await db.catalogMissingReport.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(kapali).toMatchObject({ status: 'eklendi', staffNote: 'Aralık dosyasına eklendi' });
    expect(kapali.handledBy).toEqual(expect.any(String));
    expect(kapali.handledAt).toBeInstanceOf(Date);

    expect((await staffCall(app, 'GET', '/staff/me', undefined, owner)).body.newMissingReports).toBe(0);
    const eklenenler = await staffCall(
      app,
      'GET',
      '/staff/catalog/eksik-arac?durum=eklendi',
      undefined,
      owner,
    );
    expect(eklenenler.body[0]).toMatchObject({ durum: 'eklendi', calisanNotu: 'Aralık dosyasına eklendi' });
    expect((await staffCall(app, 'GET', '/staff/catalog/eksik-arac', undefined, owner)).body).toHaveLength(1);
  });

  it('kullanıcı başına günlük sınır', async () => {
    const t = (await uyeOl(app, '+905327779102')).accessToken as string;
    const b = { kategori: 'otomobil', marka: 'Marka', model: 'Model' };
    for (let i = 0; i < EKSIK_ARAC_GUNLUK; i++)
      expect((await call(app, 'POST', '/catalog/eksik-arac', b, t)).status).toBe(201);
    expect((await call(app, 'POST', '/catalog/eksik-arac', b, t)).status).toBe(429);
  });
});
