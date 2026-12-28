import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { TichHopModule } from '../tich-hop/tich-hop.module.js';
import { ChienDichService } from './chien-dich.service.js';
import {
  ZnsCampaignsController,
  ZnsPreviewController,
  ZnsSettingsController,
} from './zns.controller.js';
import { ZnsService } from './zns.service.js';

/** Chiến dịch ZNS (menu 07), K35b. */
@Module({
  imports: [AuthModule, TichHopModule],
  controllers: [ZnsPreviewController, ZnsSettingsController, ZnsCampaignsController],
  providers: [ZnsService, ChienDichService, IdempotencyService],
})
export class ZnsModule {}
