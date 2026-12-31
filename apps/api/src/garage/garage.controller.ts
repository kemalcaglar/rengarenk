import {
  BadRequestException,
  Body,
  type CanActivate,
  Controller,
  Delete,
  type ExecutionContext,
  Get,
  Headers,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  demandTradeSchema,
  eidsOnSorguSchema,
  garageForwardSchema,
  garageRemoveSchema,
  garageSettingsSchema,
  garageVehicleSchema,
  garageVerifySchema,
} from '@rengarenk/shared';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AccessClaims } from '../auth/auth.service.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DemandService } from '../demands/demand.service.js';
import { FeatureFlagService } from '../flags/feature-flag.service.js';
import { MessagesService } from '../messages/messages.service.js';
import { GarageService } from './garage.service.js';

type AuthedRequest = { user: AccessClaims; ip: string; body?: unknown };
type Reply = { header: (k: string, v: string) => unknown; send: (b: unknown) => unknown };

const ham = (req: { body?: unknown }) => {
  if (!Buffer.isBuffer(req.body)) throw new BadRequestException('Dosya gövdede gelmeli');
  return new Uint8Array(req.body);
};
const etkinSchema = z.object({ yerine: z.uuid().optional() });

/** Garajım özellik anahtarı (EİDS erişimi gelene kadar kapalı; beta için açılır) */
@Injectable()
export class GarajAcik implements CanActivate {
  constructor(private readonly flags: FeatureFlagService) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<{ user?: AccessClaims }>();
    if (!(await this.flags.isOn('garaj', { userId: req.user?.sub })))
      throw new NotFoundException('Garajım henüz açık değil');
    return true;
  }
}

/** Garajım (Garaj.dc.html, AracEkle.dc.html, GarajIlet.dc.html, Takas.dc.html; Karar 60–64) */
@Controller('garaj')
@UseGuards(AuthGuard, GarajAcik)
export class GarageController {
  constructor(
    private readonly garage: GarageService,
    private readonly messages: MessagesService,
    private readonly demands: DemandService,
  ) {}

  @Get()
  overview(@Req() req: AuthedRequest) {
    return this.garage.overview(req.user.sub);
  }

  @Post()
  create(
    @Req() req: AuthedRequest,
    @Body(new ZodPipe(garageVehicleSchema)) b: z.output<typeof garageVehicleSchema>,
  ) {
    return this.garage.create(req.user.sub, b, req.ip);
  }

  /** Plakayla ön sorgu: marka, ticari ad ve model yılı e-Devlet'ten gelir, form katalogdan dolar */
  @Post('eids-sorgu')
  @HttpCode(200)
  preQuery(
    @Req() req: AuthedRequest,
    @Body(new ZodPipe(eidsOnSorguSchema)) b: z.output<typeof eidsOnSorguSchema>,
  ) {
    return this.garage.onSorgu(req.user.sub, b, req.ip);
  }

  /** Talep sayfası: garajındaki araçlardan bu talebe uyanlar */
  @Get('talep/:no')
  forDemand(@Req() req: AuthedRequest, @Param('no', new ParseIntPipe()) no: number) {
    return this.garage.talepIcin(req.user.sub, no);
  }

  /** Talep sihirbazı: takasa konabilecek araçlar */
  @Get('takas-adaylari')
  tradeCandidates(@Req() req: AuthedRequest) {
    return this.garage.takasAdaylari(req.user.sub);
  }

  /** Talebe takas aracı koy ya da kaldır (Karar 62) */
  @Put('takas/:talepId')
  setTrade(
    @Req() req: AuthedRequest,
    @Param('talepId', new ParseUUIDPipe()) talepId: string,
    @Body(new ZodPipe(demandTradeSchema)) b: z.output<typeof demandTradeSchema>,
  ) {
    return this.garage.takasKoy(req.user.sub, talepId, b);
  }

  /** Araç sayfası: sahibi, aracın iletildiği alıcı ya da takastaki aracı gören kişi; teknik özelliklerle */
  @Get(':id/sayfa')
  async page(@Req() req: AuthedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    const { teknikAnahtar, ...s } = await this.garage.sayfa(req.user.sub, id);
    return { ...s, teknik: await this.demands.aracTeknigi(teknikAnahtar) };
  }

  @Get(':id')
  detail(@Req() req: AuthedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.garage.detail(req.user.sub, id);
  }

  @Put(':id')
  update(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(garageVehicleSchema)) b: z.output<typeof garageVehicleSchema>,
  ) {
    return this.garage.update(req.user.sub, id, b, req.ip);
  }

  @Put(':id/ayar')
  settings(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(garageSettingsSchema)) b: z.output<typeof garageSettingsSchema>,
  ) {
    return this.garage.ayar(req.user.sub, id, b);
  }

  @Post(':id/fotolar')
  addPhoto(@Req() req: AuthedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.garage.addPhoto(req.user.sub, id, ham(req));
  }

  @Delete(':id/fotolar/:fotoId')
  removePhoto(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('fotoId', new ParseUUIDPipe()) fotoId: string,
  ) {
    return this.garage.removePhoto(req.user.sub, id, fotoId);
  }

  @Post(':id/fotolar/:fotoId/kapak')
  @HttpCode(200)
  cover(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('fotoId', new ParseUUIDPipe()) fotoId: string,
  ) {
    return this.garage.kapakYap(req.user.sub, id, fotoId);
  }

  /** Ekspertiz raporu (PDF ya da fotoğraf); tarih `?tarih=YYYY-AA-GG` */
  @Post(':id/ekspertiz')
  setReport(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('tarih') tarih?: string,
    @Headers('x-file-name') ad?: string,
  ) {
    let dosya = 'ekspertiz.pdf';
    try {
      dosya = decodeURIComponent(ad ?? dosya);
    } catch {
      // bozuk ad
    }
    return this.garage.setReport(req.user.sub, id, ham(req), tarih ?? '', dosya);
  }

  @Delete(':id/ekspertiz')
  removeReport(@Req() req: AuthedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.garage.removeReport(req.user.sub, id);
  }

  /** EİDS araç sorgusu (önce e-Devlet ile kimlik doğrulaması: `/eids/oturum`) */
  @Post(':id/dogrula')
  @HttpCode(200)
  verify(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(garageVerifySchema)) b: z.output<typeof garageVerifySchema>,
  ) {
    return this.garage.dogrula(req.user.sub, id, b, req.ip);
  }

  /** Sattım / garajdan çıkar */
  @Post(':id/cikar')
  @HttpCode(200)
  remove(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(garageRemoveSchema)) b: z.output<typeof garageRemoveSchema>,
  ) {
    return this.garage.cikar(req.user.sub, id, b.neden, req.ip);
  }

  /** Beklemedeki aracı etkin yap (yer yoksa `yerine` beklemeye alınır) */
  @Post(':id/etkin')
  @HttpCode(200)
  activate(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(etkinSchema)) b: z.output<typeof etkinSchema>,
  ) {
    return this.garage.etkinYap(req.user.sub, id, b.yerine);
  }

  /** Aracına talip olanlar (Karar 63) */
  @Get(':id/talipler')
  buyers(@Req() req: AuthedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.garage.taliplerListesi(req.user.sub, id);
  }

  /** Garajımdan ilet (Karar 61): ilk mesaj hakkıyla, araç kartıyla */
  @Post(':id/ilet')
  async forward(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(garageForwardSchema)) b: z.output<typeof garageForwardSchema>,
  ) {
    await this.garage.iletKontrol(req.user.sub, id, b.talepNo);
    return this.messages.sendFirst(req.user.sub, b.talepNo, {
      metin: b.metin,
      garaj: { id, fiyatGoster: b.fiyatGoster },
    });
  }
}

/** İmzalı bağlantıyla garaj fotoğrafı ve ekspertiz raporu (iletilen kart ve takas kartı; garage-links.ts) */
@Controller('garaj')
export class GarageFilesController {
  constructor(private readonly garage: GarageService) {}

  @Get('fotolar/:id')
  async photo(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('e') e: string,
    @Query('s') s: string,
    @Res() reply: Reply,
  ) {
    const f = await this.garage.dosya('foto', id, e ?? '', s ?? '');
    reply.header('content-type', f.mime);
    reply.header('cache-control', 'private, max-age=86400');
    reply.header('cross-origin-resource-policy', 'cross-origin');
    reply.header('etag', `"${f.sha256}"`);
    return reply.send(f.body);
  }

  @Get('ekspertiz/:id')
  async report(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('e') e: string,
    @Query('s') s: string,
    @Res() reply: Reply,
  ) {
    const f = await this.garage.dosya('ekspertiz', id, e ?? '', s ?? '');
    reply.header('content-type', f.mime);
    reply.header(
      'content-disposition',
      `inline; filename="ekspertiz.${f.mime === 'application/pdf' ? 'pdf' : 'jpg'}"`,
    );
    reply.header('cache-control', 'private, max-age=3600');
    reply.header('cross-origin-resource-policy', 'cross-origin');
    return reply.send(f.body);
  }
}
