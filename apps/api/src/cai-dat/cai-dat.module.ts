import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import {
  ApprovalWorkflowsController,
  HolidaysController,
  PermissionMatrixController,
  WorkBoardConfigController,
} from './cai-dat.controller.js';
import { CotBangViecService } from './cot-bang-viec.service.js';
import { MaTranQuyenService } from './ma-tran-quyen.service.js';
import { NgayLeService } from './ngay-le.service.js';
import { QuyTrinhDuyetService } from './quy-trinh-duyet.service.js';

/** Màn cài đặt (S13): ngày nghỉ, cột Bảng việc, quy trình duyệt, ma trận quyền. */
@Module({
  imports: [AuthModule],
  controllers: [
    HolidaysController,
    WorkBoardConfigController,
    ApprovalWorkflowsController,
    PermissionMatrixController,
  ],
  providers: [
    NgayLeService,
    CotBangViecService,
    QuyTrinhDuyetService,
    MaTranQuyenService,
    IdempotencyService,
  ],
})
export class CaiDatModule {}
