import { Controller, Get, Query } from '@nestjs/common';
import type { UserActor } from '../auth/actor.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { KiemDuLieuService } from './kiem-du-lieu.service.js';
import { SucKhoeService } from './suc-khoe.service.js';

@Controller('system-health')
export class SystemHealthController {
  constructor(
    private readonly sucKhoe: SucKhoeService,
    private readonly duLieu: KiemDuLieuService,
  ) {}

  @Get()
  @RequirePermission('CAIDAT')
  get(@CurrentActor() actor: UserActor) {
    return this.sucKhoe.tongQuan(actor);
  }

  @Get('data-checks')
  @RequirePermission('CAIDAT')
  dataChecks(@CurrentActor() actor: UserActor) {
    return this.duLieu.kiem(actor);
  }

  @Get('file-checks')
  @RequirePermission('CAIDAT')
  fileChecks(@CurrentActor() actor: UserActor, @Query('cursor') cursor?: string) {
    return this.sucKhoe.kiemTep(actor, cursor);
  }
}
