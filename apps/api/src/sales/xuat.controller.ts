import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { parseBody } from '../common/problem.js';
import { ContractQuery } from './contracts.service.js';
import { OrderQuery } from './orders.service.js';
import { guiPdf } from './quotes.controller.js';
import { QuoteQuery } from './quotes.service.js';
import { XuatService } from './xuat.service.js';

function guiCsv(reply: FastifyReply, ten: string, noiDung: string): string {
  void reply
    .header('content-type', 'text/csv; charset=utf-8')
    .header('content-disposition', `attachment; filename="${ten}.csv"`)
    .header('cache-control', 'private, no-store');
  return noiDung;
}

/** Xuất CSV theo bộ lọc của danh sách (cùng quyền, cùng phạm vi) và PDF đơn hàng. */
@Controller()
export class XuatController {
  constructor(private readonly xuat: XuatService) {}

  @Get('orders::export')
  @RequirePermission('DH_XEM')
  async donHang(
    @CurrentActor() actor: UserActor,
    @Query() query: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return guiCsv(
      reply,
      'don-hang',
      await this.xuat.donHangCsv(actor, parseBody(OrderQuery, query)),
    );
  }

  @Get('orders/:id/pdf')
  @RequirePermission('DH_XEM')
  async donHangPdf(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return guiPdf(reply, await this.xuat.donHangPdf(actor, parseId(id)));
  }

  @Get('quotes::export')
  @RequirePermission('HD_XEM')
  async baoGia(
    @CurrentActor() actor: UserActor,
    @Query() query: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return guiCsv(reply, 'bao-gia', await this.xuat.baoGiaCsv(actor, parseBody(QuoteQuery, query)));
  }

  @Get('contracts::export')
  @RequirePermission('HD_XEM')
  async hopDong(
    @CurrentActor() actor: UserActor,
    @Query() query: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return guiCsv(
      reply,
      'hop-dong',
      await this.xuat.hopDongCsv(actor, parseBody(ContractQuery, query)),
    );
  }
}
