/**
 * Nhập liệu của menu 22 (K33): tờ khai XML → Nợ thuế, C12-TS → Nợ BHXH & KPCĐ, "Thông báo nộp", và cài đặt đi
 * kèm. Máy chủ chỉ nhận số liệu đã đọc, không nhận nội dung file.
 */
import { Body, Controller, Get, HttpCode, Patch, Post, Put, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import {
  C12Service,
  InsuranceSettingsBody,
  NoticeImportBody,
  NoticePreviewBody,
} from './c12.service.js';
import { DebtNoticeBody, ThongBaoNopService } from './thong-bao-nop.service.js';
import {
  DeclarationApplyBody,
  DeclarationPreviewBody,
  TaxXmlRuleBody,
  ToKhaiService,
} from './to-khai.service.js';

@Controller()
export class HoSoNhapController {
  constructor(
    private readonly toKhai: ToKhaiService,
    private readonly c12: C12Service,
    private readonly thongBao: ThongBaoNopService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post('tax-debts::preview-declarations')
  @HttpCode(200)
  @RequirePermission('HS_SUA')
  previewDeclarations(@CurrentActor() actor: UserActor, @Body() body: unknown) {
    return this.toKhai.preview(actor, parseBody(DeclarationPreviewBody, body));
  }

  @Post('tax-debts::apply-declarations')
  @RequirePermission('HS_SUA')
  applyDeclarations(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(DeclarationApplyBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.toKhai.apply(tx, actor, input, requestContext(req)),
    });
  }

  @Post('insurance-debts::preview-notices')
  @HttpCode(200)
  @RequirePermission('HS_SUA')
  previewNotices(@CurrentActor() actor: UserActor, @Body() body: unknown) {
    return this.c12.preview(actor, parseBody(NoticePreviewBody, body));
  }

  @Post('insurance-debts::import-notices')
  @RequirePermission('HS_SUA')
  importNotices(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(NoticeImportBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.c12.import(tx, actor, input, requestContext(req)),
    });
  }

  @Post('debt-notices')
  @RequirePermission('CV_SUA')
  debtNotices(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(DebtNoticeBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.thongBao.tao(tx, actor, input, requestContext(req)),
    });
  }

  @Get('settings/tax-xml-rules')
  @RequirePermission('HS_SUA')
  rules(@CurrentActor() actor: UserActor) {
    return this.toKhai.quyTac(actor);
  }

  @Put('settings/tax-xml-rules')
  @RequirePermission('CAIDAT')
  saveRule(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.toKhai.luuQuyTac(actor, parseBody(TaxXmlRuleBody, body), requestContext(req));
  }

  @Get('settings/insurance-debts')
  @RequirePermission('KH_XEM')
  insuranceSettings(@CurrentActor() actor: UserActor) {
    return this.c12.caiDat(actor);
  }

  @Patch('settings/insurance-debts')
  @RequirePermission('CAIDAT')
  saveInsuranceSettings(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    return this.c12.suaCaiDat(actor, parseBody(InsuranceSettingsBody, body), requestContext(req));
  }
}
