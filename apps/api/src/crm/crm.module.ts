import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { ContactsController } from './contacts.controller.js';
import { ContactsService } from './contacts.service.js';
import { Customer360Service } from './customer-360.service.js';
import { CustomerContactsService } from './customer-contacts.service.js';
import { CustomerServicesService } from './customer-services.service.js';
import { CustomersController } from './customers.controller.js';
import { CustomersService } from './customers.service.js';
import { LeadsController } from './leads.controller.js';
import { LeadsService } from './leads.service.js';

/** Liên hệ, cơ hội, khách hàng (P3, S4a). */
@Module({
  imports: [AuthModule],
  controllers: [ContactsController, LeadsController, CustomersController],
  providers: [
    ContactsService,
    LeadsService,
    CustomersService,
    Customer360Service,
    CustomerServicesService,
    CustomerContactsService,
    IdempotencyService,
  ],
  exports: [CustomersService],
})
export class CrmModule {}
