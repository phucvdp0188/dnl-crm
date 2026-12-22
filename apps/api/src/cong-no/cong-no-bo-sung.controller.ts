/**
 * Công nợ bổ sung (S57, menu 27): phiếu thu, QR và đề nghị thanh toán, nhập nợ cũ, hóa đơn đầu ra.
 * Đọc: `CN_XEM`. Ghi: `CN_LAP`. Cài đặt tài khoản nhận tiền: `CAIDAT`.
 */
import { MAU_NO_CU_CSV } from '@dnl/domain';
import { Body, Controller, Get, HttpCode, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { guiPdf } from '../sales/quotes.controller.js';
import {
  DeNghiThanhToanService,
  PaymentAccountBody,
  PaymentRequestBody,
} from './de-nghi-thanh-toan.service.js';
import {
  HoaDonDauRaService,
  ImportInvoicesBody,
  OutputInvoiceQuery,
  SetInvoiceNumberBody,
} from './hoa-don-dau-ra.service.js';
import { ImportOldBody, NoCuService } from './no-cu.service.js';
import { PhieuThuService, ReceiptQuery } from './phieu-thu.service.js';

@Controller()
export class CongNoBoSungController {
  constructor(
    private readonly phieuThu: PhieuThuService,
    private readonly deNghi: DeNghiThanhToanService,
    private readonly noCu: NoCuService,
    private readonly hoaDon: HoaDonDauRaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Danh sách phiếu thu của khách (loại thu), kèm phân bổ vào các khoản. */
  @Get('receipts')
  @RequirePermission('CN_XEM')
  receipts(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.phieuThu.list(actor, parseBody(ReceiptQuery, query));
  }

  /** Dữ liệu đề nghị thanh toán và mã QR VietQR; chỉ đọc nên không cần Idempotency-Key. */
  @Post('receivables::payment-request')
  @HttpCode(200)
  @RequirePermission('CN_XEM')
  paymentRequest(@CurrentActor() actor: UserActor, @Body() body: unknown) {
    return this.deNghi.dung(actor, parseBody(PaymentRequestBody, body));
  }

  @Post('receivables::payment-request-pdf')
  @HttpCode(200)
  @RequirePermission('CN_XEM')
  async paymentRequestPdf(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return guiPdf(reply, await this.deNghi.pdf(actor, parseBody(PaymentRequestBody, body)));
  }

  @Get('settings/payment-account')
  @RequirePermission('CN_XEM')
  paymentAccount(@CurrentActor() actor: UserActor) {
    return this.deNghi.docTaiKhoan(actor);
  }

  @Put('settings/payment-account')
  @RequirePermission('CAIDAT')
  savePaymentAccount(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    return this.deNghi.luuTaiKhoan(actor, parseBody(PaymentAccountBody, body), requestContext(req));
  }

  /** Nhập nợ cũ: `xem_truoc` chỉ phân tích; ghi thật cần Idempotency-Key. */
  @Post('receivables::import-old')
  @HttpCode(200)
  @RequirePermission('CN_LAP', 'CN_XEM')
  importOld(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ImportOldBody, body);
    const ctx = requestContext(req);
    if (input.xem_truoc) {
      return this.noCu.db.transaction((tx) => this.noCu.nhap(tx, actor, input, ctx));
    }
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.noCu.nhap(tx, actor, input, ctx),
    });
  }

  @Get('receivables::import-old/template')
  @RequirePermission('CN_LAP')
  importOldTemplate(@Res({ passthrough: true }) reply: FastifyReply): string {
    void reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', 'attachment; filename="mau-no-cu.csv"')
      .header('cache-control', 'private, no-store');
    // BOM để Excel đọc đúng tiếng Việt.
    return `\uFEFF${MAU_NO_CU_CSV}`;
  }

  @Get('output-invoices')
  @RequirePermission('CN_XEM')
  outputInvoices(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.hoaDon.list(actor, parseBody(OutputInvoiceQuery, query));
  }

  @Post('output-invoices::set-number')
  @HttpCode(200)
  @RequirePermission('CN_LAP')
  setInvoiceNumber(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(SetInvoiceNumberBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.hoaDon.ghiSo(tx, actor, input, requestContext(req)),
    });
  }

  @Post('output-invoices::import')
  @HttpCode(200)
  @RequirePermission('CN_LAP')
  importInvoices(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ImportInvoicesBody, body);
    const ctx = requestContext(req);
    if (input.xem_truoc) {
      return this.hoaDon.db.transaction((tx) => this.hoaDon.nhapBangKe(tx, actor, input, ctx));
    }
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.hoaDon.nhapBangKe(tx, actor, input, ctx),
    });
  }
}
