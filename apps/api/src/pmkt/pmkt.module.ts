import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { AccountingEntryService } from './accounting-entry.service.js';
import { AccountingSoftwareService } from './accounting-software.service.js';
import { AccountingEntryController, AccountingSoftwareController } from './pmkt.controller.js';

/** Theo dõi nhập liệu phần mềm kế toán và phần mềm, phân quyền của khách (menu 04). */
@Module({
  imports: [AuthModule],
  controllers: [AccountingEntryController, AccountingSoftwareController],
  providers: [AccountingEntryService, AccountingSoftwareService, IdempotencyService],
})
export class PmktModule {}
