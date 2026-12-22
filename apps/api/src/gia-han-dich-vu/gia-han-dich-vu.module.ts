import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { CauHinhGiaHanService } from './cau-hinh.js';
import { ChuKySoService } from './chu-ky-so.service.js';
import { DichVuCoHanService } from './dich-vu-co-han.service.js';
import {
  DigitalSignaturesController,
  RenewalSettingsController,
  RenewalsController,
  TermServicesController,
} from './gia-han-dich-vu.controller.js';
import { GuiThuGiaHanService } from './gui-thu-gia-han.service.js';
import { NhacGiaHanService } from './nhac-gia-han.service.js';

/** Gia hạn dịch vụ có thời hạn và chữ ký số (S18, việc 2.2). */
@Module({
  imports: [AuthModule],
  controllers: [
    DigitalSignaturesController,
    TermServicesController,
    RenewalsController,
    RenewalSettingsController,
  ],
  providers: [
    CauHinhGiaHanService,
    ChuKySoService,
    DichVuCoHanService,
    NhacGiaHanService,
    GuiThuGiaHanService,
    IdempotencyService,
  ],
})
export class GiaHanDichVuModule {}
