import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { HelpController, HelpNewsController } from './huong-dan.controller.js';
import { HuongDanService } from './huong-dan.service.js';

/** Hướng dẫn trong app (menu 35, K30). */
@Module({
  imports: [AuthModule],
  controllers: [HelpController, HelpNewsController],
  providers: [HuongDanService, IdempotencyService],
})
export class HuongDanModule {}
