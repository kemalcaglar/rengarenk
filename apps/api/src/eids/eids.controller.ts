import { Body, Controller, Get, HttpCode, Post, Query, Req, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AccessClaims } from '../auth/auth.service.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { EidsService } from './eids.service.js';

type AuthedRequest = { user: AccessClaims };

const oturumSchema = z.object({
  hesap: z.uuid().nullish(),
  platform: z.enum(['web', 'mobil']),
  hedef: z.string().max(200).nullish(),
});
const jetonSchema = z.object({ token: z.string().min(10).max(100) });
const donusSchema = jetonSchema.extend({
  yetkiKodu: z.string().max(100).nullish(),
  durum: z.string().max(500).nullish(),
});
const hesapSchema = z.object({ hesap: z.uuid().optional() });

/**
 * e-Devlet ile kimlik doğrulaması (EİDS Faz 1). `oturum/yonlendir` ve `donus` web sunucusunun kendisi çağırır:
 * jeton tarayıcının httpOnly çerezindedir, oturum açmayı tek başına sağlar (15 dakika, tek kullanım).
 */
@Controller('eids')
export class EidsController {
  constructor(private readonly eids: EidsService) {}

  @Get('kimlik')
  @UseGuards(AuthGuard)
  durum(@Req() req: AuthedRequest, @Query(new ZodPipe(hesapSchema)) q: z.output<typeof hesapSchema>) {
    return this.eids.durum(req.user.sub, q.hesap);
  }

  @Post('oturum')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  oturum(@Req() req: AuthedRequest, @Body(new ZodPipe(oturumSchema)) b: z.output<typeof oturumSchema>) {
    return this.eids.oturumAc(req.user.sub, b);
  }

  @Post('oturum/yonlendir')
  @HttpCode(200)
  yonlendir(@Body(new ZodPipe(jetonSchema)) b: z.output<typeof jetonSchema>) {
    return this.eids.yonlendir(b.token);
  }

  @Post('donus')
  @HttpCode(200)
  donus(@Body(new ZodPipe(donusSchema)) b: z.output<typeof donusSchema>) {
    return this.eids.donus(b.token, b.yetkiKodu ?? null, b.durum ?? null);
  }

  /** Web'deki benzetim sayfası yalnızca sahte sağlayıcıda açılır */
  @Get('saglayici')
  saglayici() {
    return { ad: this.eids.saglayici.ad };
  }
}
