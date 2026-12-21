/**
 * Trang công khai duyệt báo giá, viết lại `Manage.js:qo_publicView_`, `qo_publicDecide_`,
 * `qo_decideCore_`. Khách đồng ý **không** tự chấp nhận báo giá: nhân viên bấm `:accept`.
 */
import {
  co_hoi_theo_bao_gia,
  ngay_viet_nam,
  quyet_dinh_khach,
  trang_thai_cong_khai,
} from '@dnl/domain';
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
import { caiDatChu } from '../common/du-lieu.js';
import { parseBody, ProblemError } from '../common/problem.js';
import { gioiHanIp } from '../common/gioi-han-ip.js';
import { guiThongBao } from '../common/thong-bao.js';
import { apDungSuKien, khoaCoHoi } from '../crm/su-kien-co-hoi.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { baoGia, khachHang } from '../db/schema/index.js';
import { REDIS } from '../infra/infra.module.js';
import { guiPdf } from './quotes.controller.js';
import { docDong, QuotesService } from './quotes.service.js';
import { moLink, MUC_DICH_BAO_GIA } from './public-link.js';

export const DecideBody = z.strictObject({
  /** `version` của báo giá khách đang xem: nội dung đổi sau đó thì phải xem lại. */
  version: z.number().int().min(1),
  quyet_dinh: z.enum(['dong_y', 'yeu_cau_sua', 'tu_choi']),
  ten: z.string().max(200).optional(),
  y_kien: z.string().max(4000).optional(),
});

export { GIOI_HAN_MOI_PHUT } from '../common/gioi-han-ip.js';

type BaoGia = typeof baoGia.$inferSelect;
const so = (v: string | null) => Number(v ?? 0);

@Injectable()
export class PublicQuotesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly audit: AuditService,
    private readonly quotes: QuotesService,
  ) {}

  gioiHan(ip: string): Promise<void> {
    return gioiHanIp(this.redis, ip);
  }

  private async mo(tx: DbOrTx, token: string, lock = false) {
    const link = await moLink(tx, MUC_DICH_BAO_GIA, token, ngay_viet_nam());
    const query = tx
      .select()
      .from(baoGia)
      .where(and(eq(baoGia.id, link.doiTuongId), isNull(baoGia.deletedAt)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw new ProblemError(404, 'link_khong_hop_le', 'Báo giá không còn.');
    return { link, row };
  }

  private trangThai(row: BaoGia, hanLink: string) {
    return trang_thai_cong_khai({
      trang_thai: row.trangThai,
      hieu_luc_den: row.hieuLucDen,
      han_link: hanLink,
      hom_nay: ngay_viet_nam(),
    });
  }

  /** Chỉ những gì in trên báo giá: không có ghi chú nội bộ, giá nhập, hoa hồng. */
  private async xem(tx: DbOrTx, row: BaoGia, hanLink: string) {
    const dong = await docDong(tx, row.id);
    return {
      code: row.code,
      version: row.version,
      cong_ty: await caiDatChu(tx, 'TenCongTy'),
      ten_khach: row.tenKhach,
      mst: row.mst,
      ngay_lap: row.ngayLap,
      hieu_luc_den: row.hieuLucDen,
      loi_mo_dau: row.loiMoDau,
      tong_truoc_thue: so(row.tongTruocThue),
      tien_vat: so(row.tienVat),
      tong_tien: so(row.tongTien),
      gia_tri_gt: so(row.giaTriGt),
      ...this.trangThai(row, hanLink),
      kh_luc: row.khLuc?.toISOString() ?? null,
      kh_ten: row.khTen,
      kh_y_kien: row.khYKien,
      dong: dong.map((d) => ({
        stt: d.stt,
        ten_dv: d.tenDv,
        so_luong: so(d.soLuong),
        don_gia: so(d.donGia),
        thanh_tien: so(d.thanhTien),
        thue_vat: d.thueVat,
        tien_vat: so(d.tienVat),
        tuy_chon: d.tuyChon,
        ncc_thu: d.cachBan === 'gioi_thieu_ncc_thu',
        ghi_chu: d.ghiChu,
      })),
    };
  }

  async view(token: string) {
    const { link, row } = await this.mo(this.db, token);
    return this.xem(this.db, row, link.hetHan);
  }

  async pdf(token: string) {
    return this.quotes.pdfCua((await this.mo(this.db, token)).row);
  }

  async decide(token: string, input: z.infer<typeof DecideBody>, ctx: RequestContext) {
    return this.db.transaction(async (tx) => {
      const { link, row } = await this.mo(tx, token, true);
      // `:send` khóa báo giá rồi mới thu hồi link cũ: đọc lại link sau khi đã giữ khóa.
      await moLink(tx, MUC_DICH_BAO_GIA, token, ngay_viet_nam());
      const qd = quyet_dinh_khach(input);
      const tt = this.trangThai(row, link.hetHan);
      if (row.trangThai === 'thay_the') {
        throw new ProblemError(
          409,
          'bao_gia_co_ban_moi',
          'Báo giá này đã được thay bằng phiên bản mới. Vui lòng dùng link mới công ty gửi.',
        );
      }
      if (!tt.cho_phep_phan_hoi) {
        // Gửi lại đúng quyết định đã ghi (mạng chập chờn, bấm hai lần): không đổi gì.
        if (row.khLuc && row.trangThai === qd.trang_thai) return this.xem(tx, row, link.hetHan);
        throw new ProblemError(
          409,
          tt.trang_thai === 'het_hieu_luc' ? 'bao_gia_het_hieu_luc' : 'bao_gia_da_phan_hoi',
          tt.trang_thai === 'het_hieu_luc'
            ? 'Báo giá đã hết hiệu lực. Vui lòng liên hệ công ty để nhận báo giá mới.'
            : 'Báo giá này đã được phản hồi.',
        );
      }
      if (input.version !== row.version) {
        throw new ProblemError(
          409,
          'bao_gia_da_thay_doi',
          'Báo giá vừa được cập nhật. Vui lòng tải lại trang và xem nội dung mới.',
        );
      }
      const [sau] = await tx
        .update(baoGia)
        .set({
          trangThai: qd.trang_thai,
          khLuc: new Date(),
          khTen: qd.ten ? `${qd.ten} (qua link)` : null,
          khYKien: qd.y_kien || null,
          version: row.version + 1,
          updatedAt: new Date(),
          updatedBy: null,
        })
        .where(eq(baoGia.id, row.id))
        .returning();
      await this.audit.record(
        {
          actor: null,
          action: `bao_gia.khach_${input.quyet_dinh}`,
          entity: 'sales.bao_gia',
          entityId: row.id,
          before: row,
          after: sau,
          ctx,
        },
        tx,
      );

      const ch = row.coHoiId ? await khoaCoHoi(tx, row.coHoiId) : undefined;
      if (ch) {
        await apDungSuKien(tx, this.audit, {
          cur: ch,
          actor: null,
          ctx,
          suKien: co_hoi_theo_bao_gia({
            su_kien: input.quyet_dinh,
            giai_doan: ch.giaiDoan,
            ma_bao_gia: row.code,
            hom_nay: ngay_viet_nam(),
            ten: qd.ten || undefined,
            y_kien: qd.y_kien || undefined,
          }),
        });
      }
      const [kh] = row.khachHangId
        ? await tx.select().from(khachHang).where(eq(khachHang.id, row.khachHangId))
        : [];
      const nhan = {
        dong_y: 'Khách ĐỒNG Ý',
        yeu_cau_sua: 'Khách yêu cầu điều chỉnh',
        tu_choi: 'Khách từ chối',
      }[input.quyet_dinh];
      await guiThongBao(tx, {
        den: [row.nguoiLap, kh?.nvPhuTrach, kh?.truongNhom, ch?.nguoiPhuTrach],
        nguoiGui: null,
        loai: 'bg',
        tieuDe: `${nhan} báo giá ${row.code}`,
        noiDung: [row.tenKhach, qd.ten ? `(${qd.ten})` : '', qd.y_kien].filter(Boolean).join(' '),
        link: `quotes/${row.id}`,
      });
      return this.xem(tx, sau!, link.hetHan);
    });
  }
}

@Controller('public/quotes')
@Public()
export class PublicQuotesController {
  constructor(private readonly service: PublicQuotesService) {}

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
  @Post(':token([^:/]+)::decide')
  @HttpCode(200)
  async decide(@Param('token') token: string, @Body() body: unknown, @Req() req: FastifyRequest) {
    await this.service.gioiHan(req.ip);
    return this.service.decide(token, parseBody(DecideBody, body), requestContext(req));
  }
}
