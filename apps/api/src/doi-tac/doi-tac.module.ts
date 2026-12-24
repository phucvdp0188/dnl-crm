import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import {
  CommissionsController,
  PartnerReferralsController,
  PartnersController,
  ReferrersController,
} from './doi-tac.controller.js';
import { DoiTacService } from './doi-tac.service.js';
import { GioiThieuDtService } from './gioi-thieu-dt.service.js';
import { HoaHongService } from './hoa-hong.service.js';
import { NguoiGioiThieuService } from './nguoi-gioi-thieu.service.js';

/** Đối tác và người giới thiệu (menu 28, 29, K18): công nợ phải trả, hoa hồng, chốt kỳ. */
@Module({
  imports: [AuthModule],
  controllers: [
    PartnersController,
    ReferrersController,
    CommissionsController,
    PartnerReferralsController,
  ],
  providers: [
    DoiTacService,
    NguoiGioiThieuService,
    HoaHongService,
    GioiThieuDtService,
    IdempotencyService,
  ],
})
export class DoiTacModule {}
