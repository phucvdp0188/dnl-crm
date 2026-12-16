import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ngay_viet_nam } from '@dnl/domain';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { KH_COLS, parseId } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { canMangTatCa } from '../cong-no/cau-hinh-cn.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { ScopeService } from '../scope/scope.service.js';
import {
  CalendarCreateBody,
  CalendarPatchBody,
  CalendarQuery,
  CalendarReviewBody,
  ComplianceCalendarService,
} from './compliance-calendar.service.js';
import {
  DocumentChecklistsService,
  DocumentCreateBody,
  DocumentPatchBody,
  DocumentQuery,
} from './document-checklists.service.js';
import {
  DocumentReceiptsService,
  ReceiptCreateBody,
  ReceiptQuery,
} from './document-receipts.service.js';
import { sinhViecDinhKy } from './sinh-viec.js';
import {
  TaskTemplatesService,
  TemplateCreateBody,
  TemplatePatchBody,
} from './task-templates.service.js';

/** Mẫu việc: đọc tự do cho nhân viên, ghi `CAIDAT` (`TABLE_ACL.CH_MauCongViec`). */
@Controller('task-templates')
export class TaskTemplatesController {
  constructor(
    private readonly templates: TaskTemplatesService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @Authenticated()
  list(@CurrentActor() actor: UserActor) {
    return this.templates.list(actor);
  }

  @Get(':id')
  @Authenticated()
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.templates.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post()
  @RequirePermission('CAIDAT')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(TemplateCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.templates.create(tx, actor, input, requestContext(req)),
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
    const out = await this.templates.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(TemplatePatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}

/** Lịch nghĩa vụ năm: đọc tự do cho nhân viên, ghi `LICH_SUA` (`TABLE_ACL.CH_LichNam`). */
@Controller('compliance-calendar')
export class ComplianceCalendarController {
  constructor(
    private readonly calendar: ComplianceCalendarService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @Authenticated()
  year(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.calendar.year(actor, parseBody(CalendarQuery, query));
  }

  @Post()
  @RequirePermission('LICH_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CalendarCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.calendar.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  @RequirePermission('LICH_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.calendar.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(CalendarPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::review')
  @RequirePermission('LICH_SUA')
  async review(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const lichId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(CalendarReviewBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.calendar.review(tx, actor, lichId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('LICH_SUA')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.calendar.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

const SinhViecBody = z.strictObject({
  ngay: z.iso.date().optional(),
  mau_ids: z.array(z.uuid()).max(200).optional(),
  khach_hang_ids: z.array(z.uuid()).max(2000).optional(),
  nhan_vien_id: z.uuid().optional(),
  bo_qua_ngay_sinh: z.boolean().optional(),
});

/** Xem trước và sinh việc định kỳ; quyền `CAIDAT` như `runRecurring`, `recurringPreview`. */
@Controller()
export class RecurringTasksController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly idempotency: IdempotencyService,
  ) {}

  private chay(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof SinhViecBody>,
    xemTruoc: boolean,
    req: FastifyRequest,
  ) {
    chiNhanVien(actor);
    // Sinh việc đụng mọi mảng của khách.
    canMangTatCa(actor);
    return sinhViecDinhKy(tx, this.audit, actor, {
      ...input,
      ngay: input.ngay ?? ngay_viet_nam(),
      xemTruoc,
      phamVi: this.scope.customerCondition(actor, KH_COLS),
      ctx: requestContext(req),
    });
  }

  /** Chỉ tính, không ghi, nên không cần Idempotency-Key. */
  @Post('recurring-tasks::preview')
  @HttpCode(200)
  @RequirePermission('CAIDAT')
  preview(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    const input = parseBody(SinhViecBody, body);
    return this.db.transaction((tx) => this.chay(tx, actor, input, true, req));
  }

  @Post('recurring-tasks::generate')
  @RequirePermission('CAIDAT')
  generate(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(SinhViecBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.chay(tx, actor, input, false, req),
    });
  }
}

/** Hồ sơ chứng từ theo kỳ: đọc `KH_XEM`, ghi `HS_SUA` (`TABLE_ACL.HoSoChungTu`). */
@Controller('document-checklists')
export class DocumentChecklistsController {
  constructor(
    private readonly documents: DocumentChecklistsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.documents.list(actor, parseBody(DocumentQuery, query));
  }

  @Get(':id')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.documents.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post()
  @RequirePermission('HS_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(DocumentCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.documents.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  @RequirePermission('HS_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.documents.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(DocumentPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}

/** Lần tiếp nhận chứng từ: đọc `KH_XEM`, ghi `HS_SUA`; báo khách cần thêm `TD_GUI`. */
@Controller()
export class DocumentReceiptsController {
  constructor(
    private readonly receipts: DocumentReceiptsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('document-receipts')
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.receipts.list(actor, parseBody(ReceiptQuery, query));
  }

  @Get('document-receipts/:id')
  @RequirePermission('KH_XEM')
  get(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.receipts.get(actor, parseId(id));
  }

  @Post('document-receipts')
  @RequirePermission('HS_SUA')
  create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReceiptCreateBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.receipts.create(tx, actor, input, requestContext(req)),
    });
  }

  @Post('document-receipts/:id([^:/]+)::notify')
  @RequirePermission('HS_SUA')
  notify(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const lanId = parseId(id);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.receipts.notify(tx, actor, lanId, requestContext(req)),
    });
  }
}
