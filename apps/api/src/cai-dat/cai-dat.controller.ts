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
import { can } from '../auth/actor.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { notFound, parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { ProblemError, parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import {
  BoardConfigBody,
  BoardConfigQuery,
  CotBangViecService,
  KY,
} from './cot-bang-viec.service.js';
import { CongTacJobService, JobSwitchesBody } from './cong-tac-job.service.js';
import {
  DichVuCreateBody,
  DichVuPatchBody,
  DichVuQuery,
  DichVuService,
} from './dich-vu.service.js';
import { MauDuAnCreateBody, MauDuAnPatchBody, MauDuAnService } from './mau-du-an.service.js';
import { NhatKyQuery, NhatKyService } from './nhat-ky.service.js';
import { LoaiMang, MangBody, PhanMangService } from './phan-mang.service.js';
import { MaTranBody, MaTranQuyenService } from './ma-tran-quyen.service.js';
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
import { CompanyProfileBody, ThongTinCongTyService } from './thong-tin-cong-ty.service.js';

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

/** Ma trận quyền: xem `CAIDAT`; sửa chỉ vai trò Admin (kiểm trong service, C7 S53). */
@Controller('permission-matrix')
export class PermissionMatrixController {
  constructor(private readonly matrix: MaTranQuyenService) {}

  @Get()
  @RequirePermission('CAIDAT')
  get(@CurrentActor() actor: UserActor) {
    return this.matrix.get(actor);
  }

  @Put(':ma/:vai_tro')
  @RequirePermission('CAIDAT')
  set(
    @CurrentActor() actor: UserActor,
    @Param('ma') ma: string,
    @Param('vai_tro') vaiTro: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    return this.matrix.set(actor, ma, vaiTro, parseBody(MaTranBody, body).co, requestContext(req));
  }
}

/** Phân mảng Kế toán / Pháp lý: `CAIDAT` (`TABLE_ACL.CH_MangNghiepVu`). */
@Controller('business-areas')
export class BusinessAreasController {
  constructor(private readonly mang: PhanMangService) {}

  @Get()
  @RequirePermission('CAIDAT')
  list(@CurrentActor() actor: UserActor) {
    return this.mang.list(actor);
  }

  @Put(':loai')
  @RequirePermission('CAIDAT')
  async save(
    @CurrentActor() actor: UserActor,
    @Param('loai') loai: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const l = LoaiMang.safeParse(loai);
    if (!l.success) throw notFound();
    const out = await this.mang.save(
      actor,
      l.data,
      requireIfMatch(req),
      parseBody(MangBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}

/**
 * Dịch vụ & giá. Đọc danh sách cho form báo giá cần `HD_XEM`; màn quản lý (`quan_ly=true`) và mọi lệnh ghi
 * cần `CAIDAT`. Dòng giá riêng của khách cần thêm `KH_PHI` (kiểm trong service).
 */
@Controller('services')
export class ServicesController {
  constructor(
    private readonly dichVu: DichVuService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @Authenticated()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    const q = parseBody(DichVuQuery, query);
    if (q.quan_ly) {
      if (!can(actor, 'CAIDAT'))
        throw new ProblemError(403, 'forbidden', 'Bạn không có quyền: CAIDAT.');
      return this.dichVu.listQuanLy(actor, q);
    }
    if (!can(actor, 'HD_XEM'))
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền: HD_XEM.');
    return this.dichVu.listCongKhai(actor, q.nhom_dv);
  }

  @Post()
  @RequirePermission('CAIDAT')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(DichVuCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.dichVu.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, Number((out as { version: number }).version));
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
    const out = await this.dichVu.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(DichVuPatchBody, body),
      requestContext(req),
    );
    setETag(reply, Number((out as { version: number }).version));
    return out;
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('CAIDAT')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.dichVu.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** Mẫu dự án: ghi `CAIDAT`; `GET /project-templates` (đang kích hoạt, `DA_XEM`) nằm ở `sales/catalog.ts`. */
@Controller('project-templates')
export class ProjectTemplatesController {
  constructor(
    private readonly mau: MauDuAnService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('all')
  @RequirePermission('CAIDAT')
  list(@CurrentActor() actor: UserActor) {
    return this.mau.list(actor);
  }

  @Post()
  @RequirePermission('CAIDAT')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(MauDuAnCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.mau.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, Number((out as { version: number }).version));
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
    const out = await this.mau.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(MauDuAnPatchBody, body),
      requestContext(req),
    );
    setETag(reply, Number((out as { version: number }).version));
    return out;
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('CAIDAT')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.mau.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** Thông tin công ty in trên văn bản, PDF, email: xem và sửa `CAIDAT`. */
@Controller('settings/company')
export class CompanyProfileController {
  constructor(private readonly congTy: ThongTinCongTyService) {}

  @Get()
  @RequirePermission('CAIDAT')
  get(@CurrentActor() actor: UserActor) {
    return this.congTy.get(actor);
  }

  @Patch()
  @RequirePermission('CAIDAT')
  save(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.congTy.save(actor, parseBody(CompanyProfileBody, body), requestContext(req));
  }
}

/** Công tắc các bước "Tự động" của `jobs:daily`: xem và đổi `CAIDAT`. */
@Controller('settings/jobs')
export class JobSwitchesController {
  constructor(private readonly congTac: CongTacJobService) {}

  @Get()
  @RequirePermission('CAIDAT')
  get(@CurrentActor() actor: UserActor) {
    return this.congTac.get(actor);
  }

  @Patch()
  @RequirePermission('CAIDAT')
  save(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.congTac.save(actor, parseBody(JobSwitchesBody, body), requestContext(req));
  }
}

/** Nhật ký thay đổi: chỉ đọc, chỉ Admin (`CAIDAT` là cổng; Admin kiểm lại trong service). */
@Controller('audit-log')
export class AuditLogController {
  constructor(private readonly nhatKy: NhatKyService) {}

  @Get()
  @RequirePermission('CAIDAT')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.nhatKy.list(actor, parseBody(NhatKyQuery, query));
  }
}
