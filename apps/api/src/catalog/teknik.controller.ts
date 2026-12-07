import {
  Body,
  ConflictException,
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
import { z } from 'zod';
import { AgentService } from '../agent/agent.service.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { RequirePermission } from '../staff/permissions.js';
import { StaffGuard, type StaffRequest } from '../staff/staff.guard.js';
import { TeknikAjanService } from './teknik-ajan.service.js';
import { TeknikDuzeltmeService } from './teknik-duzeltme.service.js';

const yil = z.coerce.number().int().min(1900).max(2100);
const durumSchema = z.enum(['acik', 'kapali']).optional();
const kontrolDurumu = z
  .enum(['bekliyor', 'dogru', 'duzeltildi', 'bulunamadi', 'yapilamadi', 'geri_alindi'])
  .optional();
const kararSchema = z.object({ durum: z.enum(['duzeltildi', 'reddedildi']) }).strict();
const yilSorgu = z
  .object({
    yilBas: yil.optional(),
    yilSon: yil.optional(),
    paket: z.uuid().optional(),
    vites: z.enum(['manuel', 'otomatik', 'yari_otomatik']).optional(),
  })
  .refine((v) => !v.yilBas || !v.yilSon || v.yilBas <= v.yilSon, 'Yıl aralığı ters');
const ekleSchema = z
  .object({
    yilBas: yil.nullable().optional(),
    yilSon: yil.nullable().optional(),
    /** Pakete özel kayıt (donanım pakete göre değişir); boşsa bütün paketler */
    paket: z.uuid().nullable().optional(),
    /** Vitese özel kayıt (aynı paketin manuel ve otomatik tipi ayrı bilgi taşır); boşsa bütün vitesler */
    vites: z.enum(['manuel', 'otomatik', 'yari_otomatik']).nullable().optional(),
    /** Düzenlenen kayıt: yeni kayıt onun yerine geçer */
    yerine: z.uuid().nullable().optional(),
    /** Alan → [en az, en çok] ya da metin listesi; servis alan tanımına göre denetler */
    degerler: z.record(z.string(), z.union([z.tuple([z.number(), z.number()]), z.array(z.string())])),
    donanim: z
      .array(z.object({ ad: z.string().max(200), ogeler: z.array(z.string().max(500)).max(500) }).strict())
      .max(100)
      .nullable()
      .optional(),
    /** Bu araçta gösterilmeyecek satırlar (sahip isteği, 18 Kasım 2026) */
    gizli: z.array(z.string().max(40)).max(60).nullable().optional(),
    /** Serbest ek satırlar: bölüm, etiket, değer */
    ekSatirlar: z
      .array(
        z
          .object({ bolum: z.string().max(60), etiket: z.string().max(80), deger: z.string().max(200) })
          .strict(),
      )
      .max(60)
      .nullable()
      .optional(),
    not: z.string().trim().max(500).nullable().optional(),
    /** Bir bildirimden gelindiyse: düzeltmeyle birlikte kapanır */
    bildirim: z.uuid().nullable().optional(),
  })
  .strict()
  .refine((v) => !v.yilBas || !v.yilSon || v.yilBas <= v.yilSon, 'Yıl aralığı ters');

const arastirSchema = z
  .object({
    paket: z.uuid().nullable().optional(),
    vites: z.enum(['manuel', 'otomatik', 'yari_otomatik']).nullable().optional(),
    yilBas: z.number().int().min(1950).max(2100).nullable().optional(),
    yilSon: z.number().int().min(1950).max(2100).nullable().optional(),
  })
  .strict();

/**
 * Konsol › Katalog › Teknik özellikler (sahip isteği, 17 ve 18 Kasım 2026): kullanıcıların "yanlış" bildirimleri,
 * bilgisi eksik araçlar, motor sürümlerinin değerlerini ve paket donanımını elle girme.
 */
@Controller('staff/catalog/teknik')
@UseGuards(StaffGuard)
export class StaffTeknikController {
  constructor(
    private readonly teknik: TeknikDuzeltmeService,
    private readonly ajan: TeknikAjanService,
    private readonly agent: AgentService,
  ) {}

  @Get('bildirimler')
  @RequirePermission('kategori.ayarla')
  bildirimler(@Query('durum', new ZodPipe(durumSchema)) durum?: 'acik' | 'kapali') {
    return this.teknik.bildirimler(durum);
  }

  @Post('bildirimler/:id')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  karar(
    @Req() req: StaffRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(kararSchema)) b: z.output<typeof kararSchema>,
  ) {
    return this.teknik.bildirimKarar(id, b.durum, req.staff.staff.id, req.ip);
  }

  @Get('eksikler')
  @RequirePermission('kategori.ayarla')
  eksikler() {
    return this.teknik.eksikler();
  }

  @Get('markalar')
  @RequirePermission('kategori.ayarla')
  markalar() {
    return this.teknik.markalar();
  }

  @Get('marka/:id')
  @RequirePermission('kategori.ayarla')
  marka(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.teknik.markaSerileri(id);
  }

  @Get('seri/:id')
  @RequirePermission('kategori.ayarla')
  seri(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.teknik.seriModelleri(id);
  }

  @Get('model/:id')
  @RequirePermission('kategori.ayarla')
  model(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query(new ZodPipe(yilSorgu)) q: z.output<typeof yilSorgu>,
  ) {
    // Boş son yıl "devam ediyor", boş ilk yıl "baştan" demektir (kayıttaki yıl aralığıyla aynı)
    const a =
      q.yilBas || q.yilSon
        ? ([q.yilBas ?? 1950, q.yilSon ?? new Date().getFullYear() + 1] as [number, number])
        : null;
    return this.teknik.model(id, a, q.paket ?? null, q.vites ?? null);
  }

  @Post('model/:id')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  ekle(
    @Req() req: StaffRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(ekleSchema)) b: z.output<typeof ekleSchema>,
  ) {
    return this.teknik.ekle(id, b, req.staff.staff.id, req.ip);
  }

  // ── Ajanın kontrolleri (sahip kararı, 7 Aralık 2026) ──

  @Get('ajan')
  @RequirePermission('kategori.ayarla')
  ajanListe(@Query('durum', new ZodPipe(kontrolDurumu)) durum?: z.output<typeof kontrolDurumu>) {
    return this.ajan.liste(durum);
  }

  @Post('ajan/:id/yeniden')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  ajanYeniden(@Req() req: StaffRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.ajan.yeniden(id, req.staff.staff.id, req.ip);
  }

  /** "Bu aracı yeniden araştır" (sahip isteği, 7 Aralık 2026): seçilen motor sürümü, paket, vites ve yıllar için */
  @Post('model/:id/arastir')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  ajanArastir(
    @Req() req: StaffRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodPipe(arastirSchema)) b: z.output<typeof arastirSchema>,
  ) {
    return this.ajan.arastir(id, b, req.staff.staff.id, req.ip);
  }

  /** Ajanın düzeltmesini geri alır (ajan işlemi üzerinden: işlem kaydına girer, düzeltme kaldırılır) */
  @Post('ajan/:id/geri-al')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  async ajanGeriAl(@Req() req: StaffRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    const eylem = await this.ajan.geriAlEylemi(id);
    if (!eylem) throw new ConflictException('Geri alınacak düzeltme yok');
    await this.agent.undo(req.staff, eylem, req.ip);
    return { geriAlindi: true };
  }

  @Post('duzeltme/:id/kaldir')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  kaldir(@Req() req: StaffRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.teknik.kaldir(id, req.staff.staff.id, req.ip);
  }
}
