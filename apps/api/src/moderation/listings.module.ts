import {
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
import {
  listingActionSchema,
  listingBulkRemoveSchema,
  listingEditSchema,
  listingExpirySchema,
  listingPhotoRemoveSchema,
} from '@rengarenk/shared';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { GarageModule } from '../garage/garage.module.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { RequireAnyPermission, RequirePermission } from '../staff/permissions.js';
import { StaffGuard, type StaffRequest } from '../staff/staff.guard.js';
import { StaffModule } from '../staff/staff.module.js';
import { ListingsService } from './listings.service.js';
import { ModerationServiceModule } from './moderation.module.js';

const turSchema = z.enum(['talep', 'arac', 'garaj']);
const fotoTurSchema = z.enum(['arac', 'garaj']);
const araSchema = z.string().trim().max(80).optional();
type Reply = { header: (k: string, v: string) => unknown; send: (b: unknown) => unknown };

/**
 * Konsol › Pazar › Talepler ve portföy (YonetimPazar.dc.html › talep; Karar 53): liste, ayrıntı ve işlemler. Listeyi
 * moderasyon, ilan yönetimi ya da süre yetkisi olan görür; her işlemin kendi yetkisi var (sahip kararı, 7 Aralık 2026).
 */
@Controller('staff/listings')
@UseGuards(StaffGuard)
export class ListingsStaffController {
  constructor(private readonly l: ListingsService) {}

  @Get(':tur')
  @RequireAnyPermission('sikayet.coz', 'ilan.yonet', 'ilan.sure')
  list(
    @Param('tur', new ZodPipe(turSchema)) tur: 'talep' | 'arac' | 'garaj',
    @Query('q', new ZodPipe(araSchema)) q?: string,
    @Query('taslak') taslak?: string,
  ) {
    return this.l.liste(tur, q, taslak === '1');
  }

  @Get(':tur/:id/detay')
  @RequireAnyPermission('sikayet.coz', 'ilan.yonet', 'ilan.sure')
  detail(
    @Param('tur', new ZodPipe(turSchema)) tur: 'talep' | 'arac' | 'garaj',
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.l.detay(tur, id);
  }

  @Get(':tur/foto/:id')
  @RequireAnyPermission('sikayet.coz', 'ilan.yonet', 'ilan.sure')
  async photo(
    @Param('tur', new ZodPipe(fotoTurSchema)) tur: 'arac' | 'garaj',
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() reply: Reply,
  ) {
    const f = await this.l.foto(tur, id);
    reply.header('content-type', f.mime);
    reply.header('cache-control', 'private, max-age=300');
    return reply.send(f.body);
  }

  /** İşlemin kendi yetkisi serviste denetlenir (moderasyon işlemleri şikâyet, yönetim işlemleri ilan yönetimi) */
  @Post(':tur/islem')
  @HttpCode(200)
  @RequireAnyPermission('sikayet.coz', 'ilan.yonet')
  act(
    @Req() req: StaffRequest,
    @Param('tur', new ZodPipe(turSchema)) tur: 'talep' | 'arac' | 'garaj',
    @Body(new ZodPipe(listingActionSchema)) b: z.output<typeof listingActionSchema>,
  ) {
    return this.l.islem(req.staff, tur, b, req.ip);
  }

  @Post('talep/sure')
  @HttpCode(200)
  @RequirePermission('ilan.sure', 'tam')
  expiry(
    @Req() req: StaffRequest,
    @Body(new ZodPipe(listingExpirySchema)) b: z.output<typeof listingExpirySchema>,
  ) {
    return this.l.sure(req.staff, b, req.ip);
  }

  @Post(':tur/:id/duzenle')
  @HttpCode(200)
  @RequirePermission('ilan.yonet', 'tam')
  edit(
    @Req() req: StaffRequest,
    @Param('tur', new ZodPipe(turSchema)) tur: 'talep' | 'arac' | 'garaj',
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(listingEditSchema)) b: z.output<typeof listingEditSchema>,
  ) {
    return this.l.duzenle(req.staff, tur, id, b, req.ip);
  }

  @Post(':tur/foto/:id/kaldir')
  @HttpCode(200)
  @RequirePermission('ilan.yonet', 'tam')
  removePhoto(
    @Req() req: StaffRequest,
    @Param('tur', new ZodPipe(fotoTurSchema)) tur: 'arac' | 'garaj',
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(listingPhotoRemoveSchema)) b: z.output<typeof listingPhotoRemoveSchema>,
  ) {
    return this.l.fotoKaldir(req.staff, tur, id, b, req.ip);
  }

  /** Kullanıcı kartından bütün ilanları kaldırma: yalnızca Sahip ve Yönetici */
  @Post('kullanici/:userId/kaldir')
  @HttpCode(200)
  @RequirePermission('ilan.toplu_kaldir', 'tam')
  removeAll(
    @Req() req: StaffRequest,
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body(new ZodPipe(listingBulkRemoveSchema)) b: z.output<typeof listingBulkRemoveSchema>,
  ) {
    return this.l.kullaniciIlanlari(req.staff, userId, b, req.ip);
  }
}

/** Talepler ve portföy: garaj modülünü kullandığı için moderasyon modülünden ayrı (mesajlar ↔ moderasyon döngüsü) */
@Module({
  imports: [StaffModule, ModerationServiceModule, GarageModule],
  controllers: [ListingsStaffController],
  providers: [ListingsService, AuditService, OutboxService],
})
export class ListingsModule {}
