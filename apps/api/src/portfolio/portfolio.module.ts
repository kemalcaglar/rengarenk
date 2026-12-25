import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { EidsCoreModule } from '../eids/eids.module.js';
import { FlagsModule } from '../flags/flags.module.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { BulkAssist } from './bulk-assist.js';
import {
  ApiKeyGuard,
  IntegrationController,
  PortfolioController,
  PublicPortfolioController,
} from './portfolio.controller.js';
import { PortfolioService } from './portfolio.service.js';
import { PortfolioBulkService } from './portfolio-bulk.service.js';

/** Galeri portföyü (Aşama 4): araç, fotoğraf, ekspertiz, EİDS, toplu yükleme, API (Karar 07, 17). */
@Module({
  imports: [AuthModule, FlagsModule, EidsCoreModule],
  controllers: [PortfolioController, PublicPortfolioController, IntegrationController],
  providers: [PortfolioService, PortfolioBulkService, BulkAssist, ApiKeyGuard, AuditService, OutboxService],
  exports: [PortfolioService],
})
export class PortfolioModule {}

/** İşçi için: ilan süresi dolan EİDS yetkisinin yeniden sorgusu. */
@Module({
  imports: [EidsCoreModule],
  providers: [PortfolioService, AuditService, OutboxService],
  exports: [PortfolioService],
})
export class PortfolioWorkerModule {}
