import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { EidsController } from './eids.controller.js';
import { EidsService } from './eids.service.js';
import { EidsFactory } from './eids-provider.js';

/** e-Devlet doğrulaması ve araç ilan yetkisi (EİDS; Karar 17, 60) */
@Module({
  imports: [AuthModule],
  controllers: [EidsController],
  providers: [EidsService, EidsFactory, AuditService],
  exports: [EidsService],
})
export class EidsModule {}

/** İşçi ve başka modüller: denetleyicisiz */
@Module({
  providers: [EidsService, EidsFactory, AuditService],
  exports: [EidsService],
})
export class EidsCoreModule {}
