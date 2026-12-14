import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  KATALOG_SUTUNLARI,
  type KatalogSutunu,
  katalogSecimSorgusu,
  VEHICLE_CATEGORIES,
} from '@rengarenk/shared';
import { z } from 'zod';
import { ZodPipe } from '../common/zod.pipe.js';
import { RateLimiter } from '../ratelimit/rate-limiter.js';
import { RequirePermission } from '../staff/permissions.js';
import { StaffGuard, type StaffRequest } from '../staff/staff.guard.js';
import { CatalogImportService } from './catalog-import.service.js';
import { CatalogPhotoService } from './catalog-photo.service.js';
import { KatalogSecimService } from './secim.service.js';
import { CSV_MIME } from './xlsx-body.js';

const kategoriSchema = z.enum(VEHICLE_CATEGORIES.map((c) => c.slug) as [string, ...string[]]);
const sutunSchema = z.enum(KATALOG_SUTUNLARI);
const anahtar = z.string().trim().min(1).max(200).optional();
const adlarSchema = z.object({ marka: anahtar, model: anahtar, motor: anahtar, versiyon: anahtar }).strip();

/**
 * Hız sınırı (sahip isteği, 14 Aralık 2026: "bu veriyi bizden alamamalılar"): IP başına dakikada 120, günde 3.000
 * seçim isteği. Bir talep açmak birkaç düzine istek ister; bütün kataloğu sütun sütun çekmek yüz binlerce.
 */
export const SECIM_DAKIKA = 120;
export const SECIM_GUN = 3000;

/**
 * Araç kataloğu (sahip kararı, 14 Aralık 2026; docs/KATALOG-YENI.md). Seçici sütun sütun okur; giriş gerekmez.
 */
@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly secim: KatalogSecimService,
    private readonly limiter: RateLimiter,
    private readonly fotolar: CatalogPhotoService,
  ) {}

  /**
   * Araç görseli (Karar 34): plakası bulanık, logolu kopya. Adresteki `v` görselin özetinden; düzenlenince adres
   * değişir, bu yüzden uzun süre önbellekte kalabilir.
   */
  @Get('foto/:id')
  async foto(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() reply: { header: (k: string, v: string) => unknown; send: (b: unknown) => unknown },
  ) {
    const f = await this.fotolar.dosya(id);
    reply.header('content-type', 'image/jpeg');
    reply.header('cache-control', 'public, max-age=604800, immutable');
    // Görsel web sitesinde ve uygulamada gösterilir (başka köken); helmet'in "same-origin" varsayılanı burada gevşer
    reply.header('cross-origin-resource-policy', 'cross-origin');
    reply.header('etag', `"${f.sha256}"`);
    return reply.send(f.body);
  }

  /** Bir sütunun seçenekleri; önceki sütunların seçimleri sorguda (`katalogSorgusu`) */
  @Get('secim/:sutun')
  async secenekler(
    @Param('sutun', new ZodPipe(sutunSchema)) sutun: KatalogSutunu,
    @Query(new ZodPipe(katalogSecimSorgusu)) q: z.output<typeof katalogSecimSorgusu>,
    @Req() req: { ip: string },
    @Res({ passthrough: true }) reply: { header: (k: string, v: string) => unknown },
  ) {
    if (!kategoriSchema.safeParse(q.kategori).success) throw new BadRequestException('Bilinmeyen kategori');
    await this.limiter.hit(`katalog:dk:${req.ip}`, SECIM_DAKIKA, 60);
    await this.limiter.hit(`katalog:gun:${req.ip}`, SECIM_GUN, 86_400);
    reply.header('cache-control', 'private, max-age=600');
    return { sutun, secenekler: await this.secim.secenekler(sutun, q) };
  }

  /** Seçilen anahtarların adları (taslağa dönüşte sihirbazın özeti); seçim uçlarıyla aynı hız sınırı */
  @Get('adlar')
  async adlar(@Query(new ZodPipe(adlarSchema)) q: z.output<typeof adlarSchema>, @Req() req: { ip: string }) {
    await this.limiter.hit(`katalog:dk:${req.ip}`, SECIM_DAKIKA, 60);
    await this.limiter.hit(`katalog:gun:${req.ip}`, SECIM_GUN, 86_400);
    return this.secim.adlar(q);
  }

  /** Kategorinin katalog dosyası yüklendi mi; yüklenmediyse sihirbaz marka ve modeli elle yazdırır */
  @Get('var/:kategori')
  async katalogVar(@Param('kategori', new ZodPipe(kategoriSchema)) kategori: string) {
    return { katalog: await this.secim.katalogVar(kategori) };
  }

  /**
   * Veri kaynakları ve atıflar: sitenin ve uygulamanın "Veri kaynakları" sayfası. Katalog Rengarenksite'nin kendi
   * verisidir, atıf gerektirmez; eşleştirmedeki il komşulukları açık veriden hesaplandı.
   */
  @Get('attributions')
  attributions() {
    return [
      {
        key: 'iller',
        name: 'İl komşulukları (eşleştirme)',
        license: 'CC BY-SA 2.0',
        attribution:
          'İl sınırları © OpenStreetMap katkıcıları, geoBoundaries (William & Mary geoLab) üzerinden',
        url: 'https://www.geoboundaries.org',
        notice: null,
      },
    ];
  }
}

/** Yönetim › Katalog dosyası: sahibin dosyasını yükleme ve yükleme geçmişi */
@Controller('staff/catalog')
@UseGuards(StaffGuard)
export class StaffCatalogController {
  constructor(private readonly imports: CatalogImportService) {}

  @Get('dosya')
  @RequirePermission('kategori.ayarla')
  durum() {
    return this.imports.durum();
  }

  /** Gövde: CSV dosyasının kendisi; dosya adı `x-dosya-adi`, bayt sayısı `x-dosya-boyut` başlığında */
  @Post('dosya')
  @HttpCode(200)
  @RequirePermission('kategori.ayarla')
  yukle(
    @Req() req: StaffRequest & { body: unknown },
    @Headers('content-type') contentType?: string,
    @Headers('x-dosya-adi') dosyaAdi?: string,
    @Headers('x-dosya-boyut') dosyaBoyutu?: string,
  ) {
    if (!contentType?.startsWith(CSV_MIME) || !Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw new BadRequestException('Bir CSV dosyası yükle');
    }
    // Yarım gelen dosya, eksik satırları "dosyadan düştü" sayar: tarayıcının bildirdiği boyut tutmazsa reddedilir
    if (dosyaBoyutu !== undefined && Number(dosyaBoyutu) !== req.body.length) {
      throw new BadRequestException('Dosya eksik geldi, tekrar yükle');
    }
    const ad = dosyaAdi
      ? decodeURIComponent(dosyaAdi)
          .replace(/[^\wçğıöşüÇĞİÖŞÜ.-]/g, '_')
          .slice(0, 160)
      : undefined;
    return this.imports.dosyaYukle(new Uint8Array(req.body), {
      dosyaAdi: ad,
      trigger: 'elle',
      staffId: req.staff.staff.id,
      ip: req.ip,
    });
  }
}
