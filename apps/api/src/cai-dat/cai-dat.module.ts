import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import {
  ApprovalWorkflowsController,
  AuditLogController,
  BusinessAreasController,
  CompanyProfileController,
  JobSwitchesController,
  ProjectTemplatesController,
  ServicesController,
  HolidaysController,
  PermissionMatrixController,
  WorkBoardConfigController,
} from './cai-dat.controller.js';
import { CotBangViecService } from './cot-bang-viec.service.js';
import { CongTacJobService } from './cong-tac-job.service.js';
import { MaTranQuyenService } from './ma-tran-quyen.service.js';
import { NhatKyService } from './nhat-ky.service.js';
import { DichVuService } from './dich-vu.service.js';
import { MauDuAnService } from './mau-du-an.service.js';
import { MangCauHinhService, PhanMangService } from './phan-mang.service.js';
import { NgayLeService } from './ngay-le.service.js';
import { ThongTinCongTyService } from './thong-tin-cong-ty.service.js';
import { QuyTrinhDuyetService } from './quy-trinh-duyet.service.js';

/** Màn cài đặt (S13): ngày nghỉ, cột Bảng việc, quy trình duyệt, ma trận quyền; công tắc job (S87). */
@Module({
  imports: [AuthModule],
  controllers: [
    HolidaysController,
    WorkBoardConfigController,
    ApprovalWorkflowsController,
    PermissionMatrixController,
    BusinessAreasController,
    ServicesController,
    ProjectTemplatesController,
    AuditLogController,
    CompanyProfileController,
    JobSwitchesController,
  ],
  providers: [
    NgayLeService,
    CotBangViecService,
    QuyTrinhDuyetService,
    MaTranQuyenService,
    PhanMangService,
    DichVuService,
    NhatKyService,
    MauDuAnService,
    ThongTinCongTyService,
    MangCauHinhService,
    CongTacJobService,
    IdempotencyService,
  ],
})
export class CaiDatModule {}
