/**
 * Gia hạn dịch vụ có thời hạn, chữ ký số (S18). Đọc `KH_XEM`, ghi `TK_SUA`; danh sách nhắc `GH_XEM`.
 * Ghi nhận liên hệ cần cả `GH_XEM` và `TK_SUA`. Mọi lệnh ghi một bản ghi dùng `If-Match`; lệnh tạo và hành động
 * dùng thêm `Idempotency-Key`. Email nhắc hàng loạt chỉ xếp vào hàng đợi (`GuiThuGiaHanService`), không gửi Zalo.
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { CauHinhGiaHanService, RenewalSettingsBody } from './cau-hinh.js';
import {
  ChuKySoService,
  CksBulkBody,
  CksCreateBody,
  CksQuery,
  CksRenewBody,
  CksReviewQuery,
  CksStopBody,
  CksUpdateBody,
} from './chu-ky-so.service.js';
import {
  DichVuCoHanService,
  DvchCreateBody,
  DvchQuery,
  DvchUpdateBody,
} from './dich-vu-co-han.service.js';
import { GuiThuGiaHanService, RenewalEmailBody } from './gui-thu-gia-han.service.js';
import { ContactBody, NhacGiaHanService, RenewalsQuery } from './nhac-gia-han.service.js';

@Controller()
export class DigitalSignaturesController {
  constructor(
    private readonly cks: ChuKySoService,
    private readonly lienHe: NhacGiaHanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('digital-signatures')
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.cks.list(actor, parseBody(CksQuery, query));
  }

  /** Chữ ký số đang dùng đã hết hạn quá `ngay` ngày (`cks_review_`). */
  @Get('digital-signatures::review')
  @RequirePermission('TK_SUA')
  review(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.cks.review(actor, parseBody(CksReviewQuery, query));
  }

  @Post('digital-signatures::bulk-stop')
  @RequirePermission('TK_SUA')
  bulkStop(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CksBulkBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.cks.bulkStop(tx, actor, input, requestContext(req)),
    });
  }

  @Get('digital-signatures/:id')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.cks.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post('digital-signatures')
  @RequirePermission('TK_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CksCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.cks.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch('digital-signatures/:id')
  @RequirePermission('TK_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.cks.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(CksUpdateBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Delete('digital-signatures/:id')
  @HttpCode(204)
  @RequirePermission('TK_SUA')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.cks.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }

  @Post('digital-signatures/:id([^:/]+)::renew')
  @RequirePermission('TK_SUA')
  async renew(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const chuKyId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(CksRenewBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.cks.renew(tx, actor, chuKyId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post('digital-signatures/:id([^:/]+)::stop')
  @RequirePermission('TK_SUA')
  async stop(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const chuKyId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(CksStopBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.cks.stop(tx, actor, chuKyId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post('digital-signatures/:id([^:/]+)::resume')
  @RequirePermission('TK_SUA')
  async resume(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const chuKyId = parseId(id);
    const version = requireIfMatch(req);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.cks.resume(tx, actor, chuKyId, version, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  /** Ghi nhận đã liên hệ khách về gia hạn (không gửi gì). */
  @Post('digital-signatures/:id([^:/]+)::contact')
  @RequirePermission('GH_XEM', 'TK_SUA')
  contact(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const chuKyId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ContactBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) =>
        this.lienHe.lienHe(tx, actor, 'cks', chuKyId, version, input, requestContext(req)),
    });
  }
}

@Controller()
export class TermServicesController {
  constructor(
    private readonly dv: DichVuCoHanService,
    private readonly lienHe: NhacGiaHanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('term-services')
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.dv.list(actor, parseBody(DvchQuery, query));
  }

  @Get('term-services/:id')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.dv.get(actor, parseId(id));
    setETag(reply, out.version as number);
    return out;
  }

  @Post('term-services')
  @RequirePermission('TK_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(DvchCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.dv.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version as number);
    return out;
  }

  @Patch('term-services/:id')
  @RequirePermission('TK_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.dv.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(DvchUpdateBody, body),
      requestContext(req),
    );
    setETag(reply, out.version as number);
    return out;
  }

  @Delete('term-services/:id')
  @HttpCode(204)
  @RequirePermission('TK_SUA')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.dv.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }

  @Post('term-services/:id([^:/]+)::contact')
  @RequirePermission('GH_XEM', 'TK_SUA')
  contact(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const dvId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ContactBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.lienHe.lienHe(tx, actor, 'dv', dvId, version, input, requestContext(req)),
    });
  }
}

/** Danh sách nhắc gia hạn gom hai loại (`gh_list_`). */
@Controller()
export class RenewalsController {
  constructor(
    private readonly nhac: NhacGiaHanService,
    private readonly guiThu: GuiThuGiaHanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Xếp email nhắc gia hạn cho nhiều dòng; kết quả từng dòng. Cần như ghi nhận liên hệ: `GH_XEM` + `TK_SUA`. */
  @Post('renewals::send-email')
  @HttpCode(200)
  @RequirePermission('GH_XEM', 'TK_SUA')
  sendEmail(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(RenewalEmailBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.guiThu.guiHangLoat(tx, actor, input, requestContext(req)),
    });
  }

  @Get('renewals')
  @RequirePermission('GH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.nhac.list(actor, parseBody(RenewalsQuery, query));
  }
}

/** Mốc nhắc và ngưỡng tạo việc (S26). PUT thay cả cấu hình, tự lặp lại an toàn nên không cần Idempotency-Key. */
@Controller('settings/renewals')
export class RenewalSettingsController {
  constructor(private readonly cauHinh: CauHinhGiaHanService) {}

  @Get()
  @RequirePermission('CAIDAT')
  get(@CurrentActor() actor: UserActor) {
    return this.cauHinh.doc(actor);
  }

  @Put()
  @RequirePermission('CAIDAT')
  save(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.cauHinh.luu(actor, parseBody(RenewalSettingsBody, body), requestContext(req));
  }
}
