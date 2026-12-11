/**
 * Trang công khai khách duyệt báo cáo (ADR-009 mục 5), viết lại `Reports.js:bc_publicView_`,
 * `bc_publicDecide_`. Khác hệ cũ: token chỉ lưu hash (`sys.public_link`), không nhận file, không phát link
 * file (ADR-003; phát file có kiểm quyền ở lát f), chỉ hiện tối thiểu. Link dùng một lần cho thao tác quyết:
 * quyết xong thì thu hồi (mở lại → 404). Không có "quá hạn coi như đồng ý".
 */
import {
  hanh_dong_lich_su,
  khach_quyet_bao_cao,
  ngay_viet_nam,
  type TrangThaiBaoCao,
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
import type { RequestContext } from '../audit/audit.service.js';
import { requestContext } from '../auth/auth.controller.js';
import { Public } from '../auth/decorators.js';
import { caiDatChu } from '../common/du-lieu.js';
import { gioiHanIp } from '../common/gioi-han-ip.js';
import { parseBody, ProblemError } from '../common/problem.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { baoCao, khachHang, users } from '../db/schema/index.js';
import { REDIS } from '../infra/infra.module.js';
import { moLink } from '../sales/public-link.js';
import { BaoCaoService, MUC_DICH_DUYET_BAO_CAO } from './bao-cao.service.js';

export const PublicReportDecisionBody = z
  .strictObject({
    /** `version` của phiếu khách đang xem: phiếu đổi sau đó thì phải tải lại. */
    version: z.number().int().min(1),
    quyet_dinh: z.enum(['dong_y', 'yeu_cau_sua']),
    /** `bc_publicDecide_`: khách phải ghi họ tên. */
    ten: z.string().trim().min(1).max(200),
    y_kien: z.string().trim().max(4000).optional(),
  })
  .refine((b) => b.quyet_dinh === 'dong_y' || !!b.y_kien, {
    message: 'Vui lòng ghi nội dung cần chỉnh sửa.',
    path: ['y_kien'],
  });

type BaoCao = typeof baoCao.$inferSelect;

@Injectable()
export class PublicBaoCaoService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly baoCao: BaoCaoService,
  ) {}

  gioiHan(ip: string): Promise<void> {
    return gioiHanIp(this.redis, ip);
  }

  private async mo(tx: DbOrTx, token: string) {
    const link = await moLink(tx, MUC_DICH_DUYET_BAO_CAO, token, ngay_viet_nam());
    const [row] = await tx
      .select()
      .from(baoCao)
      .where(and(eq(baoCao.id, link.doiTuongId), isNull(baoCao.deletedAt)));
    if (!row) throw new ProblemError(404, 'link_khong_hop_le', 'Báo cáo không còn.');
    return { link, row };
  }

  /** Tối thiểu (ADR-009): không lịch sử, không người duyệt, không ghi chú nội bộ, không link file. */
  private async xem(tx: DbOrTx, row: BaoCao, hanLink: string) {
    const [kh] = row.khachHangId
      ? await tx
          .select({ ten: khachHang.tenDn, nv: khachHang.nvPhuTrach })
          .from(khachHang)
          .where(eq(khachHang.id, row.khachHangId))
      : [];
    const [nv] = kh?.nv
      ? await tx.select({ ten: users.hoTen }).from(users).where(eq(users.id, kh.nv))
      : [];
    const trang = (row.trangThai ?? 'nhap') as TrangThaiBaoCao;
    return {
      code: row.code,
      version: row.version,
      cong_ty: await caiDatChu(tx, 'TenCongTy'),
      ten_khach: kh?.ten ?? null,
      loai_bc: row.loaiBc,
      ky: row.ky,
      han_nop: row.hanNop,
      so_file: (row.fileDinhKem ?? []).length,
      nguoi_phu_trach: nv?.ten ?? null,
      han_link: hanLink,
      cho_phep_quyet: trang === 'cho_kh_duyet',
      kh_duyet_luc: row.khDuyetLuc?.toISOString() ?? null,
    };
  }

  async view(token: string) {
    const { link, row } = await this.mo(this.db, token);
    return this.xem(this.db, row, link.hetHan);
  }

  async decide(
    token: string,
    input: z.infer<typeof PublicReportDecisionBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const { row: s } = await this.mo(tx, token);
      const k = await this.baoCao.khoaPhieu(tx, s.id, s.congViecId, null);
      // Nhân viên có thể vừa tạo link mới hoặc ghi thay quyết định (thu hồi link) trong lúc chờ khóa.
      const link = await moLink(tx, MUC_DICH_DUYET_BAO_CAO, token, ngay_viet_nam());
      if (input.version !== k.bc.version) {
        throw new ProblemError(
          409,
          'bao_cao_da_thay_doi',
          'Báo cáo vừa được cập nhật. Vui lòng tải lại trang và xem nội dung mới.',
        );
      }
      if (k.bc.trangThai !== 'cho_kh_duyet') {
        throw new ProblemError(409, 'bao_cao_da_phan_hoi', 'Báo cáo này không còn chờ duyệt.');
      }
      const dong_y = input.quyet_dinh === 'dong_y';
      const kq = khach_quyet_bao_cao({
        co_quyen: true,
        trang_thai: 'cho_kh_duyet',
        co: {
          can_duyet_gd: k.bc.canDuyetGd,
          can_duyet_kh: k.bc.canDuyetKh,
          can_xac_nhan: k.bc.canXacNhan,
          can_nop_cq: k.bc.canNopCq,
          can_chap_nhan: k.bc.canChapNhan,
        },
        dong_y,
        noi_dung: input.y_kien,
        hom_nay: ngay_viet_nam(),
      });
      await this.baoCao.thuHoiLink(tx, k.bc.id);
      const boi = `${input.ten} (qua link)`;
      const sau = await this.baoCao.apDung(tx, null, k, {
        chuyen: kq,
        patch: { khDuyetLuc: new Date(), khDuyetBoi: boi, khYKien: input.y_kien || null },
        hanhDong: hanh_dong_lich_su({ thao_tac: 'khDecide', trang_thai_moi: kq.trang_thai }),
        noiDung: [boi, input.y_kien].filter(Boolean).join(': '),
        action: dong_y ? 'bao_cao.kh_duyet' : 'bao_cao.kh_yeu_cau_sua',
        ctx,
      });
      return this.xem(tx, sau, link.hetHan);
    });
  }
}

@Controller('public/reports')
@Public()
export class PublicReportsController {
  constructor(private readonly service: PublicBaoCaoService) {}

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

  /** Dùng một lần: quyết xong link bị thu hồi, nên không cần Idempotency-Key. */
  @Post(':token([^:/]+)::decide')
  @HttpCode(200)
  async decide(
    @Param('token') token: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.service.gioiHan(req.ip);
    void reply.header('cache-control', 'private, no-store');
    return this.service.decide(
      token,
      parseBody(PublicReportDecisionBody, body),
      requestContext(req),
    );
  }
}
