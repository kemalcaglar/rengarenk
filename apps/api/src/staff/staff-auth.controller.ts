import { Body, Controller, Get, Headers, HttpCode, Inject, Ip, Post, Req, UseGuards } from '@nestjs/common';
import {
  APPROVAL_POLICIES,
  BUILTIN_ROLES,
  STAFF_IDLE_MINUTES,
  satisfies,
  totpCodeSchema,
} from '@rengarenk/shared';
import { z } from 'zod';
import { ApprovalService } from '../approvals/approval.service.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { type Db, PRISMA } from '../database/prisma.js';
import { DemandSearchService } from '../search/demand-search.service.js';
import { StaffOnly, StaffPublic } from './permissions.js';
import { StaffGuard, type StaffRequest } from './staff.guard.js';
import { StaffAuthService } from './staff-auth.service.js';

const callbackSchema = z
  .object({ state: z.string().min(20).max(200), code: z.string().min(1).max(4096) })
  .strict();
const ticketSchema = z.object({ ticket: z.string().min(20).max(200) }).strict();
const verifySchema = z
  .object({
    ticket: z.string().min(20).max(200),
    code: totpCodeSchema,
    deviceId: z.string().min(16).max(200).optional(),
  })
  .strict();

/** Yönetim konsolu girişi. Konsolun sunucu tarafı (Next.js) bu uçları çağırır; tarayıcı doğrudan çağırmaz. */
@Controller('staff/auth')
@UseGuards(StaffGuard)
export class StaffAuthController {
  constructor(private readonly auth: StaffAuthService) {}

  @Post('google/start')
  @HttpCode(200)
  @StaffPublic()
  start(@Ip() ip: string) {
    return this.auth.start(ip);
  }

  @Post('google/callback')
  @HttpCode(200)
  @StaffPublic()
  callback(@Body(new ZodPipe(callbackSchema)) body: z.output<typeof callbackSchema>, @Ip() ip: string) {
    return this.auth.google(body.state, body.code, ip);
  }

  @Post('2fa/setup')
  @HttpCode(200)
  @StaffPublic()
  setup(@Body(new ZodPipe(ticketSchema)) body: z.output<typeof ticketSchema>) {
    return this.auth.setup(body.ticket);
  }

  @Post('2fa/verify')
  @HttpCode(200)
  @StaffPublic()
  verify(
    @Body(new ZodPipe(verifySchema)) body: z.output<typeof verifySchema>,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.auth.verify(body.ticket, body.code, { deviceId: body.deviceId, userAgent, ip });
  }

  @Post('logout')
  @HttpCode(204)
  @StaffOnly()
  async logout(@Req() req: StaffRequest) {
    await this.auth.logout(req.staff, req.ip);
  }
}

/** Giriş yapmış çalışanın kendi bilgisi: rolü, yetkileri ve onayını bekleyen istek sayısı. */
@Controller('staff/me')
@UseGuards(StaffGuard)
export class StaffMeController {
  constructor(
    @Inject(PRISMA) private readonly db: Db,
    private readonly approvals: ApprovalService,
    private readonly search: DemandSearchService,
  ) {}

  @Get()
  @StaffOnly()
  async me(@Req() req: StaffRequest) {
    const { staff, grants } = req.staff;
    const custom = staff.customRoleId
      ? await this.db.staffCustomRole.findUnique({
          where: { id: staff.customRoleId },
          select: { name: true },
        })
      : null;
    return {
      id: staff.id,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      roleName: custom?.name ?? BUILTIN_ROLES.find((r) => r.key === staff.role)?.ad ?? staff.role,
      permissions: grants,
      approverOf: Object.entries(APPROVAL_POLICIES)
        .filter(([, p]) => (p.approvers as string[]).includes(staff.role))
        .map(([k]) => k),
      pendingApprovals: await this.approvals.pendingCount(req.staff),
      /** Üst çubukta "Uyarı" etiketi: çalışanın okunmamış uyarıları */
      unreadAlerts: await this.db.staffAlert.count({ where: { staffId: staff.id, readAt: null } }),
      /** Menüde Entegrasyonlar rozeti: son denemesi hata veren etkin kaynaklar (tasarım: "1 uyarı") */
      integrationWarnings: await this.db.catalogSource.count({
        where: { active: true, lastError: { not: null } },
      }),
      /** Menüde Araç görselleri rozeti: görsel bekleyen yayındaki talepler (sahip isteği, 17 Kasım 2026) */
      pendingImages: req.staff.grants['kategori.ayarla'] ? await this.search.gorselsizSayisi() : 0,
      /** Menüde Teknik özellikler rozeti: açık "yanlış" bildirimleri (sahip isteği, 17 Kasım 2026) */
      openSpecReports: req.staff.grants['kategori.ayarla']
        ? await this.db.catalogSpecReport.count({ where: { status: 'acik' } })
        : 0,
      /** Menüde Eksik araç bildirimleri rozeti: bakılmamış bildirimler (sahip isteği, 15 Aralık 2026) */
      newMissingReports: req.staff.grants['kategori.ayarla']
        ? await this.db.catalogMissingReport.count({ where: { status: 'yeni' } })
        : 0,
      /** Menüde Galeri başvuruları rozeti: insan kararı bekleyenler (Karar 03) */
      pendingGalleryApplications: satisfies(req.staff.grants['galeri_basvuru.onayla'], 'tam')
        ? await this.db.galleryApplication.count({
            where: { status: { in: ['IN_REVIEW', 'DOCS_REQUESTED'] } },
          })
        : 0,
      /** Menüde Moderasyon rozeti: süresi aşan açık şikâyetler (Karar 53; tasarım "3 süre aştı") */
      overdueReports: satisfies(req.staff.grants['sikayet.coz'], 'tam')
        ? await this.db.report.count({ where: { status: 'acik', dueAt: { lt: new Date() } } })
        : 0,
      /** Menüde Destek rozeti: yanıt bekleyen talepler (Karar 54) */
      openSupport: satisfies(req.staff.grants['destek.yanitla'], 'tam')
        ? await this.db.supportTicket.count({ where: { status: 'acik' } })
        : 0,
      /** Menüde KVKK başvuruları rozeti: yanıt bekleyen başvurular (Karar 58) */
      openKvkk: req.staff.grants['kvkk.yanitla']
        ? await this.db.kvkkRequest.count({ where: { status: 'acik' } })
        : 0,
      idleMinutes: STAFF_IDLE_MINUTES,
    };
  }
}
