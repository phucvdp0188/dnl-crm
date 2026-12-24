import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import {
  DoiTacService,
  PartnerBody,
  PartnerDetailQuery,
  PartnerPayBody,
  PartnerQuery,
  ReceiveCommissionBody,
} from './doi-tac.service.js';
import {
  GioiThieuDtService,
  PartnerReferralCreateBody,
  PartnerReferralPatchBody,
  PartnerReferralQuery,
} from './gioi-thieu-dt.service.js';
import {
  CommissionCloseBody,
  CommissionPatchBody,
  CommissionPayBody,
  CommissionQuery,
  HoaHongService,
} from './hoa-hong.service.js';
import {
  NguoiGioiThieuService,
  ReferrerBody,
  ReferrerDetailQuery,
  ReferrerQuery,
  ReferrerQuickBody,
} from './nguoi-gioi-thieu.service.js';

/** Đối tác và công nợ phải trả (`/v1/partners`). */
@Controller('partners')
export class PartnersController {
  constructor(
    private readonly doiTac: DoiTacService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Danh sách ngắn cho ô chọn. */
  @Get('options')
  @Authenticated()
  options(@CurrentActor() actor: UserActor) {
    return this.doiTac.options(actor);
  }

  @Get()
  @RequirePermission('DT_QL')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.doiTac.list(actor, parseBody(PartnerQuery, query));
  }

  @Get(':id([^:/]+)')
  @RequirePermission('DT_QL')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Query() query: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.doiTac.get(actor, parseId(id), parseBody(PartnerDetailQuery, query));
    setETag(reply, out.version);
    return out;
  }

  @Post()
  @RequirePermission('DT_QL')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(PartnerBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.doiTac.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id([^:/]+)')
  @RequirePermission('DT_QL')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.doiTac.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(PartnerBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Delete(':id([^:/]+)')
  @HttpCode(204)
  @RequirePermission('DT_QL')
  async remove(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    await this.doiTac.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }

  /** Phiếu chi trả đối tác, hoặc đối tác hoàn tiền (`loai: thu`). */
  @Post(':id([^:/]+)::pay')
  @RequirePermission('DT_QL')
  async pay(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const doiTacId = parseId(id);
    const input = parseBody(PartnerPayBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.doiTac.pay(tx, actor, doiTacId, input, requestContext(req)),
    });
  }

  /** Nhận hoa hồng giới thiệu NCC trả công ty, phân bổ đơn cũ trước. */
  @Post(':id([^:/]+)::receive-commission')
  @RequirePermission('DT_QL')
  async receiveCommission(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const doiTacId = parseId(id);
    const input = parseBody(ReceiveCommissionBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.doiTac.receiveCommission(tx, actor, doiTacId, input, requestContext(req)),
    });
  }
}

/** Người giới thiệu (`/v1/referrers`). */
@Controller()
export class ReferrersController {
  constructor(
    private readonly ngt: NguoiGioiThieuService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('referrers/options')
  @Authenticated()
  options(@CurrentActor() actor: UserActor) {
    return this.ngt.options(actor);
  }

  @Get('referrers')
  @RequirePermission('HH_QL')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.ngt.list(actor, parseBody(ReferrerQuery, query));
  }

  @Get('referrers/:id([^:/]+)')
  @RequirePermission('HH_QL')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Query() query: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.ngt.get(actor, parseId(id), parseBody(ReferrerDetailQuery, query));
    setETag(reply, out.version);
    return out;
  }

  @Post('referrers')
  @RequirePermission('HH_QL')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReferrerBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.ngt.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  /** Thêm nhanh từ ô chọn trên cơ hội, đơn, khách, hợp đồng. */
  @Post('referrers::quick')
  @Authenticated()
  async quick(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReferrerQuickBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.ngt.quick(tx, actor, input, requestContext(req)),
    });
  }

  @Patch('referrers/:id([^:/]+)')
  @RequirePermission('HH_QL')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.ngt.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(ReferrerBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Delete('referrers/:id([^:/]+)')
  @HttpCode(204)
  @RequirePermission('HH_QL')
  async remove(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    await this.ngt.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** Chốt và chi hoa hồng (`/v1/commissions`). */
@Controller()
export class CommissionsController {
  constructor(
    private readonly hoaHong: HoaHongService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('commissions')
  @RequirePermission('HH_QL')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.hoaHong.list(actor, parseBody(CommissionQuery, query));
  }

  @Get('commissions/:id([^:/]+)')
  @RequirePermission('HH_QL')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.hoaHong.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post('commissions::close')
  @RequirePermission('HH_QL')
  async close(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CommissionCloseBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.hoaHong.close(tx, actor, input, requestContext(req)),
    });
  }

  @Patch('commissions/:id([^:/]+)')
  @RequirePermission('HH_QL')
  async adjust(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.hoaHong.adjust(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(CommissionPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post('commissions/:id([^:/]+)::pay')
  @RequirePermission('HH_QL')
  async pay(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const hoaHongId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(CommissionPayBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.hoaHong.pay(tx, actor, hoaHongId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  /** Hủy chốt khi chưa chi. */
  @Delete('commissions/:id([^:/]+)')
  @HttpCode(204)
  @RequirePermission('HH_QL')
  async remove(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    await this.hoaHong.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** Lượt giới thiệu khách cho đối tác (`/v1/partner-referrals`). */
@Controller('partner-referrals')
export class PartnerReferralsController {
  constructor(
    private readonly gtd: GioiThieuDtService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post()
  @RequirePermission('DH_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(PartnerReferralCreateBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.gtd.create(tx, actor, input, requestContext(req)),
    });
  }

  @Get()
  @RequirePermission('DH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.gtd.list(actor, parseBody(PartnerReferralQuery, query));
  }

  @Patch(':id([^:/]+)')
  @RequirePermission('DH_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.gtd.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(PartnerReferralPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}
