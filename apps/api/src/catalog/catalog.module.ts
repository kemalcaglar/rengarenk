import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { ENV, type Env } from '../config/env.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { StaffModule } from '../staff/staff.module.js';
import { CatalogController, StaffCatalogController } from './catalog.controller.js';
import { CatalogImportService } from './catalog-import.service.js';
import { CatalogPhotoService } from './catalog-photo.service.js';
import { EksikAracController, StaffEksikAracController } from './eksik-arac.controller.js';
import { EksikAracService } from './eksik-arac.service.js';
import { StaffFotoController } from './foto.controller.js';
import { PLAKA_BULUCU, plakaBulucuOlustur } from './plaka.js';
import { KatalogSecimService } from './secim.service.js';
import { StaffTeknikController } from './teknik.controller.js';
import { TeknikDuzeltmeService } from './teknik-duzeltme.service.js';
import { TeknikMetinService } from './teknik-metin.service.js';

/**
 * Araç kataloğu (sahip kararı, 14 Aralık 2026; docs/KATALOG-YENI.md): seçici uçları, konsoldan dosya yükleme ve
 * teknik özelliklerin elle girilmesi, araç görselleri (elle yükleme, otomatik plaka bulanıklaştırma ve logo), "Aradığım
 * araç burada yok" bildirimleri.
 */
@Module({
  imports: [StaffModule, AuthModule],
  controllers: [
    CatalogController,
    StaffCatalogController,
    StaffTeknikController,
    StaffFotoController,
    EksikAracController,
    StaffEksikAracController,
  ],
  providers: [
    CatalogImportService,
    KatalogSecimService,
    CatalogPhotoService,
    { provide: PLAKA_BULUCU, inject: [ENV], useFactory: (env: Env) => plakaBulucuOlustur(env) },
    TeknikDuzeltmeService,
    TeknikMetinService,
    EksikAracService,
    AuditService,
    OutboxService,
  ],
  exports: [CatalogImportService, KatalogSecimService],
})
export class CatalogModule {}

/** Komut satırı (katalog:yukle): uçlar olmadan yalnızca içe aktarma */
@Module({ providers: [CatalogImportService, AuditService, OutboxService], exports: [CatalogImportService] })
export class CatalogImportModule {}
