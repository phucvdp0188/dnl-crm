import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { DeXuatBinhLuanService } from './de-xuat-binh-luan.service.js';
import { DeXuatChiService } from './de-xuat-chi.service.js';
import { DeXuatViewService } from './de-xuat-view.service.js';
import { RequestsController, RequestTypesController } from './de-xuat.controller.js';
import { DeXuatService } from './de-xuat.service.js';
import { LoaiDeXuatService } from './loai-de-xuat.service.js';

/** Đề xuất nội bộ (menu 18, K22). */
@Module({
  imports: [AuthModule],
  controllers: [RequestTypesController, RequestsController],
  providers: [
    LoaiDeXuatService,
    DeXuatService,
    DeXuatViewService,
    DeXuatChiService,
    DeXuatBinhLuanService,
    IdempotencyService,
  ],
  exports: [DeXuatViewService],
})
export class DeXuatModule {}
