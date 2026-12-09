/**
 * Trang công khai xác nhận đối chiếu (`Finance.js:fin_dcByToken_`, `fin_dcPublicDecide_`).
 * Token băm, giới hạn tốc độ theo IP, chỉ trả số liệu in trên biên bản (không lộ ghi chú nội bộ,
 * người lập, cách xử lý, số lần nhắc). Khách chọn đồng ý hoặc báo chênh lệch; đã phản hồi thì không
 * phản hồi khác được, gửi lại đúng quyết định đã ghi không đổi gì.
 */
import { ngay_viet_nam, so_tien_bang_chu } from '@dnl/domain';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Injectable,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { requestContext } from '../auth/auth.controller.js';
import { Public } from '../auth/decorators.js';
import { so } from '../common/chung.js';
import { caiDatChu } from '../common/du-lieu.js';
import { parseBody, ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { doiChieu, khachHang } from '../db/schema/index.js';
import { REDIS } from '../infra/infra.module.js';
import { guiPdf } from '../sales/quotes.controller.js';
import { moLink, MUC_DICH_DOI_CHIEU } from '../sales/public-link.js';
import { doiChieuChiTiet, DoiChieuService, raDongSo } from './doi-chieu.service.js';

export const RespondBody = z
  .strictObject({
    quyet_dinh: z.enum(['dong_y', 'chenh_lech']),
    ten: z.string().trim().max(200).optional(),
    y_kien: z.string().trim().max(4000).optional(),
    /** Số dư cuối kỳ khách tính được (đồng). */
    so_tien: z.number().int().min(-999_999_999_999_999).max(999_999_999_999_999).optional(),
  })
  .refine((b) => b.quyet_dinh === 'dong_y' || !!b.y_kien || b.so_tien !== undefined, {
    message: 'Báo chênh lệch cần ghi ý kiến hoặc số dư khách tính.',
  });

/** Số yêu cầu mỗi phút cho một IP trên trang công khai. */
export const GIOI_HAN_MOI_PHUT = 60;

type Row = typeof doiChieu.$inferSelect;

@Injectable()
export class PublicDoiChieuService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly audit: AuditService,
    private readonly dc: DoiChieuService,
  ) {}

  async gioiHan(ip: string): Promise<void> {
    const key = `public:ip:${ip}`;
    const n = await this.redis.incr(key);
    if (n === 1) await this.redis.expire(key, 60);
    if (n > GIOI_HAN_MOI_PHUT) {
      throw new ProblemError(429, 'rate_limited', 'Thử lại sau ít phút.', { 'retry-after': '60' });
    }
  }

  private async mo(tx: DbOrTx, token: string, lock = false) {
    const homNay = ngay_viet_nam();
    const link = await moLink(tx, MUC_DICH_DOI_CHIEU, token, homNay, true);
    const q = tx
      .select()
      .from(doiChieu)
      .where(and(eq(doiChieu.id, link.doiTuongId), isNull(doiChieu.deletedAt)));
    const [row] = await (lock ? q.for('update') : q);
    // Biên bản nháp chưa gửi hoặc không còn: như link sai (không lộ sự tồn tại).
    if (!row || row.trangThai === 'nhap') {
      throw new ProblemError(404, 'link_khong_hop_le', 'Link không đúng hoặc đã được thay mới.');
    }
    // Hết hạn chỉ chặn khi còn chờ phản hồi; đã phản hồi thì vẫn xem được kết quả.
    if (row.trangThai === 'da_gui' && link.hetHan < homNay) {
      throw new ProblemError(410, 'link_het_han', 'Link đã hết hạn. Vui lòng liên hệ công ty.');
    }
    return { link, row, homNay };
  }

  private async xem(tx: DbOrTx, row: Row, hanLink: string) {
    const [kh] = await tx
      .select({ ten: khachHang.tenDn, mst: khachHang.mst })
      .from(khachHang)
      .where(eq(khachHang.id, row.khachHangId));
    const ct = doiChieuChiTiet(row);
    const cuoi = so(row.cuoiKy) ?? 0;
    return {
      code: row.code,
      cong_ty: await caiDatChu(tx, 'TenCongTy'),
      ten_khach: kh?.ten ?? null,
      mst: kh?.mst ?? null,
      tu_ngay: row.tuNgay,
      den_ngay: row.denNgay,
      dau_ky: so(row.dauKy),
      phat_sinh: so(row.phatSinh),
      da_thu: so(row.daThu),
      cuoi_ky: cuoi,
      bang_chu: so_tien_bang_chu(cuoi),
      ps: ct.ps.map(raDongSo),
      tt: ct.tt.map(raDongSo),
      bi_cat: ct.bi_cat,
      trang_thai: row.trangThai,
      cho_phep_phan_hoi: row.trangThai === 'da_gui',
      han_link: hanLink,
      kh_luc: row.khLuc?.toISOString() ?? null,
      kh_ten: row.khTen,
      kh_so_tien: so(row.khSoTien),
      kh_y_kien: row.khYKien,
    };
  }

  async view(token: string) {
    const { link, row } = await this.mo(this.db, token);
    return this.xem(this.db, row, link.hetHan);
  }

  async pdf(token: string) {
    return this.dc.pdfCua((await this.mo(this.db, token)).row);
  }

  async respond(token: string, input: z.infer<typeof RespondBody>, ctx: RequestContext) {
    return this.db.transaction(async (tx) => {
      await this.mo(tx, token);
      const { link, row } = await this.mo(tx, token, true);
      const trangThaiMoi = input.quyet_dinh === 'dong_y' ? 'khach_dong_y' : 'co_chenh_lech';
      if (row.trangThai !== 'da_gui') {
        // Gửi lại đúng quyết định đã ghi (mạng chập chờn, bấm hai lần, hai yêu cầu đồng thời): không đổi gì.
        if (row.khLuc && row.trangThai === trangThaiMoi) return this.xem(tx, row, link.hetHan);
        throw new ProblemError(409, 'doi_chieu_da_phan_hoi', 'Biên bản này đã được phản hồi.');
      }
      const [sau] = await tx
        .update(doiChieu)
        .set({
          trangThai: trangThaiMoi,
          khLuc: new Date(),
          khTen: input.ten ? `${input.ten} (qua link)` : null,
          khSoTien: input.so_tien === undefined ? null : String(input.so_tien),
          khYKien: input.y_kien || null,
          version: row.version + 1,
          updatedAt: new Date(),
          updatedBy: null,
        })
        .where(eq(doiChieu.id, row.id))
        .returning();
      await this.audit.record(
        {
          actor: null,
          action: `doi_chieu.khach_${input.quyet_dinh}`,
          entity: 'fin.doi_chieu',
          entityId: row.id,
          before: { trang_thai: row.trangThai },
          after: { trang_thai: trangThaiMoi, kh_so_tien: input.so_tien ?? null },
          ctx,
        },
        tx,
      );
      const [kh] = await tx
        .select({
          ten: khachHang.tenDn,
          nv: khachHang.nvPhuTrach,
          tn: khachHang.truongNhom,
        })
        .from(khachHang)
        .where(eq(khachHang.id, row.khachHangId));
      await guiThongBao(tx, {
        den: [row.nguoiLap, kh?.nv, kh?.tn],
        nguoiGui: null,
        loai: 'cn',
        tieuDe:
          input.quyet_dinh === 'dong_y'
            ? `Khách đồng ý đối chiếu ${row.code}`
            : `Khách báo chênh lệch ${row.code}`,
        noiDung: [kh?.ten, input.y_kien].filter(Boolean).join(' – '),
        link: `reconciliations/${row.id}`,
      });
      return this.xem(tx, sau!, link.hetHan);
    });
  }
}

@Controller('public/reconciliations')
@Public()
export class PublicDoiChieuController {
  constructor(private readonly service: PublicDoiChieuService) {}

  @Get(':token')
  async view(
    @Param('token') token: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.service.gioiHan(req.ip);
    void reply.header('cache-control', 'private, no-store');
    return this.service.view(token);
  }

  @Get(':token/pdf')
  async pdf(
    @Param('token') token: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.service.gioiHan(req.ip);
    return guiPdf(reply, await this.service.pdf(token));
  }

  /** Gửi lại cùng quyết định không đổi gì, nên không cần Idempotency-Key. */
  @Post(':token([^:/]+)::respond')
  @HttpCode(200)
  async respond(
    @Param('token') token: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.service.gioiHan(req.ip);
    void reply.header('cache-control', 'private, no-store');
    return this.service.respond(token, parseBody(RespondBody, body), requestContext(req));
  }
}
