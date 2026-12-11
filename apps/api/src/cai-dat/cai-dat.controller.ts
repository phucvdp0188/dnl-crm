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
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { notFound, parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import {
  BoardConfigBody,
  BoardConfigQuery,
  CotBangViecService,
  KY,
} from './cot-bang-viec.service.js';
import { MaTranQuyenService } from './ma-tran-quyen.service.js';
import {
  HolidayCreateBody,
  HolidayPatchBody,
  HolidayQuery,
  NgayLeService,
} from './ngay-le.service.js';
import {
  QuyTrinhDuyetService,
  WorkflowCreateBody,
  WorkflowPatchBody,
} from './quy-trinh-duyet.service.js';

/** Ngày nghỉ: đọc tự do cho nhân viên, ghi `CAIDAT`. */
@Controller('holidays')
export class HolidaysController {
  constructor(
    private readonly holidays: NgayLeService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @Authenticated()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.holidays.list(actor, parseBody(HolidayQuery, query));
  }

  @Post()
  @RequirePermission('CAIDAT')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(HolidayCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.holidays.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  @RequirePermission('CAIDAT')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.holidays.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(HolidayPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('CAIDAT')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.holidays.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** Nhóm điểm và cột Bảng việc: `CAIDAT`. */
@Controller('work-board/config')
export class WorkBoardConfigController {
  constructor(private readonly config: CotBangViecService) {}

  @Get()
  @RequirePermission('CAIDAT')
  async get(
    @CurrentActor() actor: UserActor,
    @Query() query: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.config.get(actor, parseBody(BoardConfigQuery, query));
    setETag(reply, out.version);
    return out;
  }

  @Put(':tu_ky')
  @RequirePermission('CAIDAT')
  async save(
    @CurrentActor() actor: UserActor,
    @Param('tu_ky') tuKy: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const ky = KY.safeParse(tuKy);
    if (!ky.success) throw notFound();
    const out = await this.config.save(
      actor,
      ky.data,
      requireIfMatch(req),
      parseBody(BoardConfigBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}

/** Quy trình duyệt báo cáo: đọc tự do cho nhân viên, ghi `CAIDAT` (`TABLE_ACL.CH_QuyTrinhDuyet`). */
@Controller('approval-workflows')
export class ApprovalWorkflowsController {
  constructor(
    private readonly workflows: QuyTrinhDuyetService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @Authenticated()
  list(@CurrentActor() actor: UserActor) {
    return this.workflows.list(actor);
  }

  @Post()
  @RequirePermission('CAIDAT')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(WorkflowCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.workflows.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  @RequirePermission('CAIDAT')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.workflows.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(WorkflowPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('CAIDAT')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.workflows.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** Ma trận quyền, chỉ xem. */
@Controller('permission-matrix')
export class PermissionMatrixController {
  constructor(private readonly matrix: MaTranQuyenService) {}

  @Get()
  @RequirePermission('CAIDAT')
  get(@CurrentActor() actor: UserActor) {
    return this.matrix.get(actor);
  }
}
