import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import {
  PeriodLocksController,
  WorkBoardActionsController,
  WorkBoardController,
} from './bang-viec.controller.js';
import { BangViecService } from './bang-viec.service.js';
import { DuyetViecService } from './duyet-viec.service.js';
import { KhoaSoService } from './khoa-so.service.js';

/**
 * Bảng việc tháng, chốt điểm, khóa sổ nhập liệu (S7-M2 lát d, ADR-008). Gửi duyệt, xác nhận, trả lại, đối
 * chiếu nằm ở `TasksController` (cùng `DuyetViecService`).
 */
@Module({
  imports: [AuthModule],
  controllers: [WorkBoardController, WorkBoardActionsController, PeriodLocksController],
  providers: [BangViecService, DuyetViecService, KhoaSoService, IdempotencyService],
})
export class BangViecModule {}
