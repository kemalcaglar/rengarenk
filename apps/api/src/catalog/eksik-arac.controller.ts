import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { EKSIK_ARAC_DURUMLARI, eksikAracKararSchema, eksikAracSchema } from '@rengarenk/shared';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AccessClaims } from '../auth/auth.service.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { RequirePermission } from '../staff/permissions.js';
import { StaffGuard, type StaffRequest } from '../staff/staff.guard.js';
import { EksikAracService } from './eksik-arac.service.js';

const durumSchema = z.enum(EKSIK_ARAC_DURUMLARI).optional();

/** "Aradığım araç burada yok" (sahip isteği, 15 Aralık 2026): giriş yapmış üye bildirir */
@Controller('catalog')
export class EksikAracController {
  constructor(private readonly eksik: EksikAracService) {}

  @Post('eksik-arac')
  @UseGuards(AuthGuard)
  bildir(
    @Req() req: { user: AccessClaims; ip: string },
    @Body(new ZodPipe(eksikAracSchema)) b: z.output<typeof eksikAracSchema>,
  ) {
    return this.eksik.bildir(req.user.sub, b, req.ip);
  }
}

/** Konsol › Katalog › Eksik araç bildirimleri */
@Controller('staff/catalog/eksik-arac')
@UseGuards(StaffGuard)
export class StaffEksikAracController {
  constructor(private readonly eksik: EksikAracService) {}

  @Get()
  @RequirePermission('kategori.ayarla')
  liste(@Query('durum', new ZodPipe(durumSchema)) durum?: z.output<typeof durumSchema>) {
    return this.eksik.liste(durum);
  }

  @Post(':id')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  karar(
    @Req() req: StaffRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(eksikAracKararSchema)) b: z.output<typeof eksikAracKararSchema>,
  ) {
    return this.eksik.karar(id, b, req.staff.staff.id, req.ip);
  }
}
