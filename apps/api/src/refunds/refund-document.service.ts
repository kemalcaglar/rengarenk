import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { uuidv7 } from '@rengarenk/db';
import { REFUND_DOCUMENT_NAMES, type RefundDocumentKind } from '@rengarenk/shared';
import { AuditService } from '../audit/audit.service.js';
import { sniff } from '../common/files.js';
import { type Db, PRISMA } from '../database/prisma.js';
import { STORAGE, type Storage } from '../storage/storage.service.js';

/**
 * Konsol › Ödemeler › İadeler: yürütülmüş iadenin elle gelen belgesi (gider pusulası ya da kurumsal alıcının iade
 * faturası). Para iadesi yapmaz, iade kaydını ve onayını değiştirmez.
 */
@Injectable()
export class RefundDocumentService {
  constructor(
    @Inject(PRISMA) private readonly db: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly audit: AuditService,
  ) {}

  async upload(staffId: string, refundId: string, no: string, body: Uint8Array, ip?: string) {
    const ri = await this.db.refundInvoice.findUnique({ where: { refundId } });
    if (!ri) throw new NotFoundException('İade belgesi kaydı bulunamadı');
    if (ri.status === 'ISSUED') throw new ConflictException('Bu iadenin belgesi zaten var');
    if (ri.kind !== 'gider_pusulasi' && ri.kind !== 'alici_faturasi')
      throw new ConflictException('Bu iade için belge beklenmiyor');
    const tur = sniff(body);
    if (!tur) throw new BadRequestException('Belge PDF ya da görsel olmalı');
    const key = `faturalar/iade-${refundId}-${uuidv7()}`;
    await this.storage.put(key, body, tur);
    await this.db.$transaction(async (tx) => {
      const { count } = await tx.refundInvoice.updateMany({
        where: { id: ri.id, status: 'PENDING' },
        data: {
          status: 'ISSUED',
          no,
          pdfKey: key,
          provider: 'konsol',
          issuedAt: new Date(),
          lastError: null,
        },
      });
      if (!count) throw new ConflictException('Bu iadenin belgesi zaten var');
      await this.audit.record(
        {
          actorType: 'STAFF',
          actorId: staffId,
          action: 'iade_belgesi_yuklendi',
          entityType: 'refund',
          entityId: refundId,
          after: { tur: REFUND_DOCUMENT_NAMES[ri.kind as RefundDocumentKind], no },
          ip,
        },
        tx,
      );
    });
    return { ok: true };
  }

  async file(staffId: string, refundId: string, ip?: string) {
    const ri = await this.db.refundInvoice.findUnique({ where: { refundId } });
    if (!ri?.pdfKey) throw new NotFoundException('Belge yüklenmedi');
    await this.audit.record({
      actorType: 'STAFF',
      actorId: staffId,
      action: 'iade_belgesi_acildi',
      entityType: 'refund',
      entityId: refundId,
      ip,
    });
    return this.storage.get(ri.pdfKey);
  }
}
