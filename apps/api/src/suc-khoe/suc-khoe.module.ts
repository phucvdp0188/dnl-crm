import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CongTacJobService } from '../cai-dat/cong-tac-job.service.js';
import { KhoFile } from '../tep/kho-file.js';
import { KiemDuLieuService } from './kiem-du-lieu.service.js';
import { SystemHealthController } from './suc-khoe.controller.js';
import { SucKhoeService } from './suc-khoe.service.js';

/** Sức khỏe hệ thống (menu 36, K30). */
@Module({
  imports: [AuthModule],
  controllers: [SystemHealthController],
  providers: [SucKhoeService, KiemDuLieuService, CongTacJobService, KhoFile],
})
export class SucKhoeModule {}
