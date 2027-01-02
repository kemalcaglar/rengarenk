import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { DOCUMENT_MIMES } from '@rengarenk/shared';
import { z } from 'zod';
import { UZAK_GORSEL, type UzakGorsel } from '../common/uzak-gorsel.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { RequirePermission } from '../staff/permissions.js';
import { StaffGuard, type StaffRequest } from '../staff/staff.guard.js';
import { CatalogPhotoService } from './catalog-photo.service.js';

const GORSEL_MIMES = DOCUMENT_MIMES.filter((m) => m.startsWith('image/'));

const yil = z.coerce.number().int().min(1900).max(2100).optional();
const yukleSchema = z
  .object({
    seri: z.uuid(),
    yilMin: yil,
    yilMax: yil,
    kasa: z.string().trim().min(1).max(60).optional(),
  })
  .strip();

const baglantiSchema = yukleSchema.extend({ adres: z.url().max(2000) });

const oran = z.number().min(0).max(1);
const plakaSchema = z
  .object({
    alanlar: z.array(z.object({ x: oran, y: oran, w: oran.positive(), h: oran.positive() })).max(10),
  })
  .strip();

type Yanit = { header: (k: string, v: string) => unknown; send: (b: unknown) => unknown };

/** Yönetim › Katalog › Araç görselleri (Karar 34; sahip kararı, 14 Aralık 2026) */
@Controller('staff/catalog/foto')
@UseGuards(StaffGuard)
export class StaffFotoController {
  constructor(
    private readonly fotolar: CatalogPhotoService,
    @Inject(UZAK_GORSEL) private readonly uzak: UzakGorsel,
  ) {}

  /** Görsel bekleyen yayındaki talepler, modele göre */
  @Get('bekleyenler')
  @RequirePermission('kategori.ayarla')
  bekleyenler() {
    return this.fotolar.bekleyenler();
  }

  /** Modelin kasaları, yılları ve fotoğrafları */
  @Get('seri/:id')
  @RequirePermission('kategori.ayarla')
  seri(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.fotolar.seri(id);
  }

  /** Gövde: fotoğrafın kendisi (JPEG, PNG ya da WEBP, en çok 10 MB); yeri sorgu dizesinde */
  @Post()
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  yukle(
    @Query(new ZodPipe(yukleSchema)) q: z.output<typeof yukleSchema>,
    @Req() req: StaffRequest & { body: unknown },
    @Headers('content-type') contentType?: string,
  ) {
    if (
      !GORSEL_MIMES.some((m) => contentType?.startsWith(m)) ||
      !Buffer.isBuffer(req.body) ||
      req.body.length === 0
    ) {
      throw new BadRequestException('Bir fotoğraf yükle (JPEG, PNG ya da WEBP)');
    }
    return this.fotolar.yukle(
      { seriesId: q.seri, yilMin: q.yilMin ?? null, yilMax: q.yilMax ?? null, kasa: q.kasa ?? null },
      new Uint8Array(req.body),
      req.staff.staff.id,
      req.ip,
    );
  }

  /** Görseli bağlantısından indirip yükler (sahip isteği, 2 Ocak 2027); sonrası dosya yüklemeyle aynı */
  @Post('baglanti')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  async baglanti(
    @Body(new ZodPipe(baglantiSchema)) b: z.output<typeof baglantiSchema>,
    @Req() req: StaffRequest,
  ) {
    const dosya = await this.uzak.getir(b.adres);
    return this.fotolar.yukle(
      { seriesId: b.seri, yilMin: b.yilMin ?? null, yilMax: b.yilMax ?? null, kasa: b.kasa ?? null },
      dosya,
      req.staff.staff.id,
      req.ip,
      b.adres,
    );
  }

  /** Plaka alanlarını elle düzelt (fotoğrafa oranla 0–1); boş liste bulanıklaştırmayı kaldırır */
  @Post(':id/plaka')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  plaka(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(plakaSchema)) b: z.output<typeof plakaSchema>,
    @Req() req: StaffRequest,
  ) {
    return this.fotolar.plakaDuzenle(id, b.alanlar, req.staff.staff.id, req.ip);
  }

  /** Stüdyo görünümüne yeniden çevir (arka planı yeniden kaldır) */
  @Post(':id/yeniden-isle')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  yenidenIsle(@Param('id', new ParseUUIDPipe()) id: string, @Req() req: StaffRequest) {
    return this.fotolar.yenidenIsle(id, req.staff.staff.id, req.ip);
  }

  @Post(':id/kaldir')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  kaldir(@Param('id', new ParseUUIDPipe()) id: string, @Req() req: StaffRequest) {
    return this.fotolar.kaldir(id, req.staff.staff.id, req.ip);
  }

  /** Özgün kopya (plakalı; yalnızca konsolda, plaka işaretlemek için) */
  @Get(':id/ozgun')
  @RequirePermission('kategori.ayarla')
  async ozgun(@Param('id', new ParseUUIDPipe()) id: string, @Res() reply: Yanit) {
    reply.header('content-type', 'image/jpeg');
    reply.header('cache-control', 'private, no-store');
    return reply.send(await this.fotolar.ozgun(id));
  }

  /** İşlenmiş kopya (kaldırılmış fotoğraflar da) */
  @Get(':id/onizleme')
  @RequirePermission('kategori.ayarla')
  async onizleme(@Param('id', new ParseUUIDPipe()) id: string, @Res() reply: Yanit) {
    reply.header('content-type', 'image/jpeg');
    reply.header('cache-control', 'private, max-age=600');
    return reply.send(await this.fotolar.onizleme(id));
  }
}
