import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { SurveySettingsController, SurveysController } from './khao-sat.controller.js';
import { KhaoSatService } from './khao-sat.service.js';
import { PublicKhaoSatController, PublicKhaoSatService } from './public-khao-sat.js';

/** Khảo sát hài lòng (menu 14), K28. */
@Module({
  imports: [AuthModule],
  controllers: [SurveysController, SurveySettingsController, PublicKhaoSatController],
  providers: [KhaoSatService, PublicKhaoSatService, IdempotencyService],
})
export class KhaoSatModule {}
