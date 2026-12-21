import { Controller, Get, Query } from '@nestjs/common';
import type { UserActor } from '../auth/actor.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseBody } from '../common/problem.js';
import { BanHangService, SalesOverviewQuery } from './ban-hang.service.js';

/** Tổng quan bán hàng: người xem được đơn hàng (`DH_XEM`), trong đúng phạm vi đơn của họ. */
@Controller('sales')
export class BanHangController {
  constructor(private readonly banHang: BanHangService) {}

  @Get('overview')
  @RequirePermission('DH_XEM')
  tongQuan(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.banHang.tongQuan(actor, parseBody(SalesOverviewQuery, query));
  }
}
