import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BanGiaoModule } from '../ban-giao/ban-giao.module.js';
import { DeXuatModule } from '../de-xuat/de-xuat.module.js';
import { BaoCaoModule } from '../bao-cao/bao-cao.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { OpsModule } from '../ops/ops.module.js';
import { SalesModule } from '../sales/sales.module.js';
import { ThuChiModule } from '../thu-chi/thu-chi.module.js';
import { ViecDinhKyModule } from '../viec-dinh-ky/viec-dinh-ky.module.js';
import { HoSoModule } from '../ho-so/ho-so.module.js';
import { KhoFile } from './kho-file.js';
import { FilesController } from './tep.controller.js';
import { TepService } from './tep.service.js';

/** File tải lên kho S3-compatible (ADR-003): chứng từ, báo cáo thuế, bản ký hợp đồng, công việc, dự án, gói HĐĐT, sổ thu chi, biên bản bàn giao. */
@Module({
  imports: [
    AuthModule,
    BaoCaoModule,
    OpsModule,
    SalesModule,
    ViecDinhKyModule,
    HoSoModule,
    ThuChiModule,
    DeXuatModule,
    BanGiaoModule,
  ],
  controllers: [FilesController],
  providers: [TepService, KhoFile, IdempotencyService],
})
export class TepModule {}
