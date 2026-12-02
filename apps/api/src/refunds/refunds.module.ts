import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { refundDocumentNoSchema, refundRequestSchema } from '@rengarenk/shared';
import type { z } from 'zod';
import { ApprovalsModule } from '../approvals/approvals.module.js';
import { AuditService } from '../audit/audit.service.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { RequirePermission } from '../staff/permissions.js';
import { StaffGuard, type StaffRequest } from '../staff/staff.guard.js';
import { StaffModule } from '../staff/staff.module.js';
import { RefundDocumentService } from './refund-document.service.js';
import { RefundsService } from './refunds.service.js';

type Reply = { header: (k: string, v: string) => unknown; send: (b: unknown) => unknown };

/**
 * Konsol › İade önerisi (Karar 39, 40). İade yetkisi "öneri" ya da "tam" olan çalışan (Finans, Destek, ajan) iade
 * önerir; istek Onay kuyruğuna düşer ve yalnızca Sahip onaylar. Bu modülde ödeme kuruluşu iade kodu yoktur: onaylanan
 * iadeyi ayrı iade yürütücü süreci yapar (`src/refund-executor.ts`, kilit 2).
 */
@Controller('staff/refunds')
@UseGuards(StaffGuard)
export class RefundsStaffController {
  constructor(
    private readonly refunds: RefundsService,
    private readonly documents: RefundDocumentService,
  ) {}

  @Get()
  @RequirePermission('rapor.gor', 'maskeli')
  list() {
    return this.refunds.list();
  }

  @Get('quote/:orderId')
  @RequirePermission('iade', 'oneri')
  quote(@Param('orderId', new ParseUUIDPipe()) orderId: string) {
    return this.refunds.quote(orderId);
  }

  @Post()
  @RequirePermission('iade', 'oneri')
  request(
    @Req() req: StaffRequest,
    @Body(new ZodPipe(refundRequestSchema)) b: z.output<typeof refundRequestSchema>,
  ) {
    return this.refunds.request(req.staff, b, req.ip);
  }

  /** Yürütülmüş iadenin belgesi: gövde dosyanın kendisi (PDF ya da görsel), belge no adreste */
  @Post(':id/belge')
  @HttpCode(200)
  @RequirePermission('iade', 'oneri')
  document(
    @Req() req: StaffRequest & { body: unknown },
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('no', new ZodPipe(refundDocumentNoSchema)) no: string,
  ) {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw new BadRequestException('Belgeyi PDF ya da görsel olarak yükle');
    }
    return this.documents.upload(req.staff.staff.id, id, no, new Uint8Array(req.body), req.ip);
  }

  @Get(':id/belge')
  @RequirePermission('iade', 'oneri')
  async documentFile(
    @Req() req: StaffRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() reply: Reply,
  ) {
    const f = await this.documents.file(req.staff.staff.id, id, req.ip);
    reply.header('content-type', f.contentType ?? 'application/octet-stream');
    reply.header('cache-control', 'no-store');
    return reply.send(f.body);
  }
}

@Module({
  imports: [StaffModule, ApprovalsModule],
  controllers: [RefundsStaffController],
  providers: [RefundsService, RefundDocumentService, AuditService],
})
export class RefundsModule {}
