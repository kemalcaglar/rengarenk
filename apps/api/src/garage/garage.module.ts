import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { DemandsModule } from '../demands/demands.module.js';
import { FlagsModule } from '../flags/flags.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { EidsFactory } from '../portfolio/eids.js';
import { GarageController, GarageFilesController, GarajAcik } from './garage.controller.js';
import { GarageService } from './garage.service.js';

/** Garajım (Karar 60–64): kişinin kendi aracı, e-Devlet doğrulaması, iletme, takas, talip olanlar, hatırlatmalar */
@Module({
  imports: [AuthModule, FlagsModule, MessagesModule, DemandsModule],
  controllers: [GarageController, GarageFilesController],
  providers: [GarageService, GarajAcik, EidsFactory, AuditService, OutboxService],
  exports: [GarageService],
})
export class GarageModule {}

/** İşçi: EİDS yoklaması, alıcı bildirimi, günlük hatırlatmalar ve süresi dolan ek yer */
@Module({
  providers: [GarageService, EidsFactory, AuditService, OutboxService],
  exports: [GarageService],
})
export class GarageWorkerModule {}
