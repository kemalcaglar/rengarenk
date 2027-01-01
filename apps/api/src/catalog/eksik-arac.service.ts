import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { uuidv7 } from '@rengarenk/db';
import {
  demandOwnerName,
  EKSIK_ARAC_GUNLUK,
  type EksikAracBildirimi,
  type EksikAracDurumu,
} from '@rengarenk/shared';
import { AuditService } from '../audit/audit.service.js';
import { type Db, PRISMA } from '../database/prisma.js';
import { OutboxService } from '../outbox/outbox.service.js';

/**
 * "Aradığım araç burada yok" (sahip isteği, 15 Aralık 2026): talep oluştururken katalog seçicide aracını bulamayan üye
 * bildirir; bildirim konsolda Katalog › Eksik araç bildirimleri kuyruğuna düşer ve katalog sorumlusuna uyarı gider
 * (`eksik_arac`). Katalog sorumlusu aracı katalog dosyasına ekleyince "Eklendi", değilse "Reddet" ile kapatır.
 * Satırlar silinmez.
 */
@Injectable()
export class EksikAracService {
  constructor(
    @Inject(PRISMA) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async bildir(userId: string, b: EksikAracBildirimi, ip?: string) {
    const kategori = await this.db.category.findUnique({ where: { slug: b.kategori }, select: { id: true } });
    if (!kategori) throw new NotFoundException('Kategori bulunamadı');
    const gun = await this.db.catalogMissingReport.count({
      where: { userId, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
    });
    if (gun >= EKSIK_ARAC_GUNLUK)
      throw new HttpException(
        'Bugün için bildirim sınırına ulaştınız; yarın yeniden deneyebilirsiniz',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    return this.db.$transaction(async (tx) => {
      const r = await tx.catalogMissingReport.create({
        data: {
          id: uuidv7(),
          userId,
          category: b.kategori,
          make: b.marka,
          series: b.model,
          year: b.yil ?? null,
          details: b.not || null,
        },
        select: { id: true, status: true },
      });
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: userId,
          action: 'eksik_arac_bildirildi',
          entityType: 'catalog_missing_report',
          entityId: r.id,
          // Kullanıcının notu işlem kaydına yazılmaz (kişisel veri olabilir)
          after: { kategori: b.kategori, marka: b.marka, model: b.model, yil: b.yil ?? null },
          ip,
        },
        tx,
      );
      await this.outbox.add(tx, 'katalog.eksik_arac_bildirildi', { reportId: r.id });
      return r;
    });
  }

  // ── Konsol ─────────────────────────────────────────────────

  /** Bildirim kuyruğu, en yeni önce; durum verilmezse hepsi */
  async liste(durum?: EksikAracDurumu) {
    const rows = await this.db.catalogMissingReport.findMany({
      where: durum ? { status: durum } : {},
      select: {
        id: true,
        category: true,
        make: true,
        series: true,
        year: true,
        details: true,
        status: true,
        staffNote: true,
        handledAt: true,
        createdAt: true,
        userId: true,
        user: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return rows.map((r) => ({
      id: r.id,
      kategori: r.category,
      marka: r.make,
      model: r.series,
      yil: r.year,
      not: r.details,
      durum: r.status as EksikAracDurumu,
      calisanNotu: r.staffNote,
      userId: r.userId,
      // Kısa ad ("Ayşe Y."); tam kimlik kullanıcı kartında, yetkiyle açılır. İmhadan sonra kişi bağı yok
      kullanici: r.user
        ? demandOwnerName(r.user.firstName, r.user.lastName, 'kisa')
        : 'Kişi bilgisi imha edildi',
      zaman: r.createdAt.toISOString(),
      karar: r.handledAt?.toISOString() ?? null,
    }));
  }

  /** Menü rozeti: bakılmamış bildirimler */
  yeniSayisi() {
    return this.db.catalogMissingReport.count({ where: { status: 'yeni' } });
  }

  async karar(
    id: string,
    b: { durum: 'eklendi' | 'reddedildi'; not?: string },
    staffId: string,
    ip?: string,
  ) {
    const r = await this.db.catalogMissingReport.findUnique({ where: { id }, select: { status: true } });
    if (!r) throw new NotFoundException('Bildirim bulunamadı');
    if (r.status !== 'yeni') throw new ConflictException('Bildirim zaten kapatıldı');
    return this.db.$transaction(async (tx) => {
      // Aynı anda iki karar verilmesin: yalnızca hâlâ "yeni" olan satır güncellenir
      const n = await tx.catalogMissingReport.updateMany({
        where: { id, status: 'yeni' },
        data: { status: b.durum, staffNote: b.not || null, handledBy: staffId, handledAt: new Date() },
      });
      if (n.count === 0) throw new ConflictException('Bildirim zaten kapatıldı');
      await this.audit.record(
        {
          actorType: 'STAFF',
          actorId: staffId,
          action: 'eksik_arac_kapatildi',
          entityType: 'catalog_missing_report',
          entityId: id,
          after: { durum: b.durum },
          ip,
        },
        tx,
      );
      return { id, status: b.durum };
    });
  }
}
