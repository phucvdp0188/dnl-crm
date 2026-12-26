import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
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
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  AdjustBody,
  BangLuongService,
  CloseBody,
  ConfirmBody,
  KY,
  KyBatBuoc,
  KyTuyChon,
  PayBody,
} from './bang-luong.service.js';
import {
  CauHinhLuongService,
  PayRuleBody,
  PayRulePatch,
  StageRateBody,
  StageRatePatch,
} from './cau-hinh.service.js';
import {
  AllowanceBody,
  AttendanceBody,
  CheDoLuongService,
  ProfileBody,
  ProfilePatch,
  ProfileQuery,
} from './che-do.service.js';
import { HieuSuatService, PerformanceQuery } from './hieu-suat.service.js';
import { HoSoKpiService, ProjectKpiPatch } from './ho-so.service.js';
import {
  AccountingCloseBody,
  AccountingSettingsBody,
  BonusLevelBody,
  KpiKeToanService,
} from './ke-toan.service.js';

const parseKy = (ky: string) => parseBody(KY, ky);

/** Lệnh POST chạy trong một transaction, chống gửi lặp bằng `Idempotency-Key`. */
function lenh<T extends object>(
  idempotency: IdempotencyService,
  actor: UserActor,
  req: FastifyRequest,
  reply: FastifyReply,
  run: (tx: DbOrTx) => Promise<T>,
  status: 200 | 201 = 200,
) {
  return idempotency.execute({ actor, req, reply, status, run });
}

/** Hiệu suất (`/v1/performance`, menu 19). Phạm vi và `HQ_XEM` kiểm trong service. */
@Controller('performance')
export class PerformanceController {
  constructor(private readonly hieuSuat: HieuSuatService) {}

  @Get()
  @Authenticated()
  get(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.hieuSuat.get(actor, parseBody(PerformanceQuery, query));
  }
}

/** Bảng lương và thù lao (`/v1/pay-sheets`, menu 20). */
@Controller()
export class PaySheetsController {
  constructor(
    private readonly bang: BangLuongService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('pay-sheets')
  @Authenticated()
  team(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.bang.team(actor, parseBody(KyTuyChon, query));
  }

  @Get('pay-sheets/meta')
  @Authenticated()
  meta(@CurrentActor() actor: UserActor) {
    return this.bang.meta(actor);
  }

  @Get('pay-sheets/:nv/:ky([^:/]+)')
  @Authenticated()
  get(@CurrentActor() actor: UserActor, @Param('nv') nv: string, @Param('ky') ky: string) {
    return this.bang.get(actor, parseId(nv), parseKy(ky));
  }

  @Post('pay-sheets::close')
  @RequirePermission('KPI_CHOT')
  close(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CloseBody, body);
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.bang.close(tx, actor, input, requestContext(req)),
    );
  }

  @Post('pay-sheets/:nv/:ky([^:/]+)::adjust')
  @RequirePermission('KPI_CHOT')
  adjust(
    @CurrentActor() actor: UserActor,
    @Param('nv') nv: string,
    @Param('ky') ky: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const [id, k, input] = [parseId(nv), parseKy(ky), parseBody(AdjustBody, body)];
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.bang.adjust(tx, actor, id, k, input, requestContext(req)),
    );
  }

  @Post('pay-sheets/:nv/:ky([^:/]+)::recalculate')
  @RequirePermission('KPI_CHOT')
  recalculate(
    @CurrentActor() actor: UserActor,
    @Param('nv') nv: string,
    @Param('ky') ky: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const [id, k] = [parseId(nv), parseKy(ky)];
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.bang.recalculate(tx, actor, id, k, requestContext(req)),
    );
  }

  /** Nhân viên xác nhận bảng của chính mình. */
  @Post('pay-sheets/:nv/:ky([^:/]+)::confirm')
  @Authenticated()
  confirm(
    @CurrentActor() actor: UserActor,
    @Param('nv') nv: string,
    @Param('ky') ky: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const [id, k, input] = [parseId(nv), parseKy(ky), parseBody(ConfirmBody, body ?? {})];
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.bang.confirm(tx, actor, id, k, input, requestContext(req)),
    );
  }

  /** Chỉ Admin (kiểm trong service). */
  @Post('pay-sheets/:nv/:ky([^:/]+)::reopen')
  @Authenticated()
  reopen(
    @CurrentActor() actor: UserActor,
    @Param('nv') nv: string,
    @Param('ky') ky: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const [id, k] = [parseId(nv), parseKy(ky)];
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.bang.reopen(tx, actor, id, k, requestContext(req)),
    );
  }

  @Post('pay-sheets/:nv/:ky([^:/]+)::pay')
  @RequirePermission('KPI_CHOT')
  pay(
    @CurrentActor() actor: UserActor,
    @Param('nv') nv: string,
    @Param('ky') ky: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const [id, k, input] = [parseId(nv), parseKy(ky), parseBody(PayBody, body)];
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.bang.pay(tx, actor, id, k, input, requestContext(req)),
    );
  }
}

/** Chế độ lương, phụ cấp riêng, chấm công. */
@Controller()
export class PayProfilesController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly cheDo: CheDoLuongService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('pay-profiles')
  @RequirePermission('KPI_CHOT')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.cheDo.list(actor, parseBody(ProfileQuery, query));
  }

  @Post('pay-profiles')
  @RequirePermission('KPI_CHOT')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ProfileBody, body);
    const out = await lenh(
      this.idempotency,
      actor,
      req,
      reply,
      (tx) => this.cheDo.create(tx, actor, input, requestContext(req)),
      201,
    );
    setETag(reply, out.version);
    return out;
  }

  @Patch('pay-profiles/:id([^:/]+)')
  @RequirePermission('KPI_CHOT')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.cheDo.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(ProfilePatch, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post('pay-profiles/:id([^:/]+)::delete')
  @RequirePermission('KPI_CHOT')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.cheDo.update(actor, parseId(id), requireIfMatch(req), 'xoa', requestContext(req));
  }

  @Put('pay-allowances')
  @RequirePermission('KPI_CHOT')
  allowances(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    const input = parseBody(AllowanceBody, body);
    return this.db.transaction((tx) =>
      this.cheDo.allowances(tx, actor, input, requestContext(req)),
    );
  }

  @Get('pay-attendance')
  @RequirePermission('KPI_CHOT')
  attendance(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.cheDo.attendance(actor, parseBody(KyBatBuoc, query).ky);
  }

  @Put('pay-attendance')
  @RequirePermission('KPI_CHOT')
  saveAttendance(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const input = parseBody(AttendanceBody, body);
    return this.db.transaction((tx) =>
      this.cheDo.saveAttendance(tx, actor, input, requestContext(req)),
    );
  }
}

/** Cài đặt lương 3P và đơn giá công đoạn (`/v1/pay-settings`). Đọc: nhân viên; ghi: `CAIDAT`. */
@Controller('pay-settings')
export class PaySettingsController {
  constructor(
    private readonly cauHinh: CauHinhLuongService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('3p')
  @Authenticated()
  rules(@CurrentActor() actor: UserActor) {
    return this.cauHinh.listRules(actor);
  }

  @Post('3p::init')
  @RequirePermission('CAIDAT')
  initRules(
    @CurrentActor() actor: UserActor,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.cauHinh.initRules(tx, actor, requestContext(req)),
    );
  }

  @Post('3p')
  @RequirePermission('CAIDAT')
  createRule(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(PayRuleBody, body);
    return lenh(
      this.idempotency,
      actor,
      req,
      reply,
      (tx) => this.cauHinh.createRule(tx, actor, input, requestContext(req)),
      201,
    );
  }

  @Patch('3p/:id([^:/]+)')
  @RequirePermission('CAIDAT')
  updateRule(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    return this.cauHinh.updateRule(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(PayRulePatch, body),
      requestContext(req),
    );
  }

  @Post('3p/:id([^:/]+)::delete')
  @RequirePermission('CAIDAT')
  removeRule(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    const v = requireIfMatch(req);
    return this.cauHinh.updateRule(actor, parseId(id), v, 'xoa', requestContext(req));
  }

  @Get('stage-rates')
  @Authenticated()
  rates(@CurrentActor() actor: UserActor) {
    return this.cauHinh.listRates(actor);
  }

  @Post('stage-rates::init')
  @RequirePermission('CAIDAT')
  initRates(
    @CurrentActor() actor: UserActor,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.cauHinh.initRates(tx, actor, requestContext(req)),
    );
  }

  @Post('stage-rates')
  @RequirePermission('CAIDAT')
  createRate(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(StageRateBody, body);
    return lenh(
      this.idempotency,
      actor,
      req,
      reply,
      (tx) => this.cauHinh.createRate(tx, actor, input, requestContext(req)),
      201,
    );
  }

  @Patch('stage-rates/:id([^:/]+)')
  @RequirePermission('CAIDAT')
  updateRate(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    return this.cauHinh.updateRate(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(StageRatePatch, body),
      requestContext(req),
    );
  }

  @Post('stage-rates/:id([^:/]+)::delete')
  @RequirePermission('CAIDAT')
  removeRate(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    const v = requireIfMatch(req);
    return this.cauHinh.updateRate(actor, parseId(id), v, 'xoa', requestContext(req));
  }
}

/** Thẻ KPI, P3 của dự án (`/v1/projects/{id}/kpi`). */
@Controller('projects/:id/kpi')
export class ProjectKpiController {
  constructor(private readonly hoSo: HoSoKpiService) {}

  @Get()
  @Authenticated()
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.hoSo.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Patch()
  @Authenticated()
  async patch(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.hoSo.patch(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(ProjectKpiPatch, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}

/** KPI và thù lao kế toán (`/v1/accounting-kpi`, menu 21). */
@Controller()
export class AccountingKpiController {
  constructor(
    private readonly keToan: KpiKeToanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('accounting-kpi')
  @Authenticated()
  team(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.keToan.team(actor, parseBody(KyTuyChon, query).ky);
  }

  @Get('accounting-kpi/settings')
  @Authenticated()
  settings(@CurrentActor() actor: UserActor) {
    return this.keToan.settings(actor);
  }

  @Put('accounting-kpi/settings')
  @RequirePermission('CAIDAT')
  saveSettings(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const input = parseBody(AccountingSettingsBody, body);
    return this.keToan.saveSettings(actor, input, requestContext(req));
  }

  @Get('accounting-kpi/bonus-levels')
  @Authenticated()
  bonusLevels(@CurrentActor() actor: UserActor) {
    return this.keToan.bonusLevels(actor);
  }

  @Put('accounting-kpi/bonus-levels')
  @RequirePermission('CAIDAT')
  saveBonusLevel(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const input = parseBody(BonusLevelBody, body);
    return this.keToan.saveBonusLevel(actor, input, requestContext(req));
  }

  @Get('accounting-kpi/:nv/:ky([^:/]+)')
  @Authenticated()
  get(@CurrentActor() actor: UserActor, @Param('nv') nv: string, @Param('ky') ky: string) {
    return this.keToan.get(actor, parseId(nv), parseKy(ky));
  }

  @Post('accounting-kpi::close')
  @RequirePermission('KPI_CHOT')
  close(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(AccountingCloseBody, body);
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.keToan.close(tx, actor, input, requestContext(req)),
    );
  }

  /** Chỉ Admin (kiểm trong service). */
  @Post('accounting-kpi/:nv/:ky([^:/]+)::reopen')
  @Authenticated()
  reopen(
    @CurrentActor() actor: UserActor,
    @Param('nv') nv: string,
    @Param('ky') ky: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const [id, k] = [parseId(nv), parseKy(ky)];
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.keToan.reopen(tx, actor, id, k, requestContext(req)),
    );
  }
}
