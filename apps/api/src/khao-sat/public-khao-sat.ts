/**
 * Trang công khai trả lời khảo sát (`Manage.js:ks_byToken_`, `ks_publicData_`, `ks_answer_`). Token băm, giới
 * hạn tốc độ theo IP, chỉ trả những gì trang cần (không ý kiến đã gửi, cách xử lý, nhân viên, MST, liên hệ).
 * `GET` không đổi dữ liệu. Trả lời một lần; gửi lại đúng nội dung không đổi gì.
 */
import { chuan_tieu_chi, khao_sat_thap, ngay_viet_nam, TIEU_CHI_KHAO_SAT } from '@dnl/domain';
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
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { requestContext } from '../auth/auth.controller.js';
import { Public } from '../auth/decorators.js';
import { caiDatChu } from '../common/du-lieu.js';
import { gioiHanIp } from '../common/gioi-han-ip.js';
import { parseBody, ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { khachHang, khaoSat, roles, users } from '../db/schema/index.js';
import { REDIS } from '../infra/infra.module.js';
import { moLink, MUC_DICH_KHAO_SAT } from '../sales/public-link.js';
import { docCauHinhKhaoSat, type PhieuRow } from './gui.js';

export const SurveyRespondBody = z.strictObject({
  diem: z.number().int().min(1).max(5),
  nps: z.number().int().min(0).max(10).nullable().optional(),
  tieu_chi: z.partialRecord(z.enum(TIEU_CHI_KHAO_SAT), z.number().int().min(1).max(5)).optional(),
  y_kien: z.string().trim().max(2000).optional(),
  ten: z.string().trim().max(120).optional(),
});

@Injectable()
export class PublicKhaoSatService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly audit: AuditService,
  ) {}

  gioiHan(ip: string): Promise<void> {
    return gioiHanIp(this.redis, ip);
  }

  private async mo(tx: DbOrTx, token: string, lock = false) {
    const link = await moLink(tx, MUC_DICH_KHAO_SAT, token, ngay_viet_nam());
    const q = tx
      .select()
      .from(khaoSat)
      .where(and(eq(khaoSat.id, link.doiTuongId), isNull(khaoSat.deletedAt)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) {
      throw new ProblemError(404, 'link_khong_hop_le', 'Link không đúng hoặc đã được thay mới.');
    }
    if (row.trangThai === 'het_han') {
      throw new ProblemError(410, 'link_het_han', 'Khảo sát đã hết hạn.');
    }
    return row;
  }

  private async xem(tx: DbOrTx, row: PhieuRow) {
    const [kh] = await tx
      .select({ ten: khachHang.tenDn })
      .from(khachHang)
      .where(eq(khachHang.id, row.khachHangId));
    return {
      cong_ty: await caiDatChu(tx, 'TenCongTy'),
      ten_khach: kh?.ten ?? null,
      loai: row.loai,
      ho_so: row.loai === 'sau_ho_so' ? row.nguon || null : null,
      tieu_chi: [...TIEU_CHI_KHAO_SAT],
      da_tra_loi: row.trangThai !== 'cho_tra_loi',
      diem: row.diem,
      han: row.hetHan,
    };
  }

  async view(token: string) {
    return this.xem(this.db, await this.mo(this.db, token));
  }

  async respond(token: string, input: z.infer<typeof SurveyRespondBody>, ctx: RequestContext) {
    return this.db.transaction(async (tx) => {
      const row = await this.mo(tx, token, true);
      const cfg = await docCauHinhKhaoSat(tx);
      const nps = input.nps ?? null;
      const moi = {
        diem: input.diem,
        nps,
        tieuChi: chuan_tieu_chi(input.tieu_chi ?? {}),
        yKien: input.y_kien || null,
        nguoiTraLoi: input.ten || null,
      };
      const thap = khao_sat_thap(input.diem, nps, cfg);
      if (row.trangThai !== 'cho_tra_loi') {
        // Gửi lại đúng nội dung đã ghi (mạng chập chờn, bấm hai lần): không đổi gì.
        const cu = row.tieuChi as Record<string, number> | null;
        const giong =
          row.diem === moi.diem &&
          row.nps === moi.nps &&
          row.yKien === moi.yKien &&
          row.nguoiTraLoi === moi.nguoiTraLoi &&
          TIEU_CHI_KHAO_SAT.every((t) => cu?.[t] === moi.tieuChi[t]);
        if (giong) return { ...(await this.xem(tx, row)), thap };
        throw new ProblemError(409, 'khao_sat_da_tra_loi', 'Quý khách đã trả lời khảo sát này.');
      }
      const [sau] = await tx
        .update(khaoSat)
        .set({
          ...moi,
          trangThai: thap ? 'can_xu_ly' : 'da_tra_loi',
          lucTraLoi: new Date(),
          version: row.version + 1,
          updatedAt: new Date(),
          updatedBy: null,
        })
        .where(eq(khaoSat.id, row.id))
        .returning();
      await this.audit.record(
        {
          actor: null,
          action: 'khao_sat.khach_tra_loi',
          entity: 'crm.khao_sat',
          entityId: row.id,
          before: { trang_thai: row.trangThai },
          after: { trang_thai: sau!.trangThai, diem: moi.diem, nps },
          ctx,
        },
        tx,
      );
      if (thap) await this.baoDiemThap(tx, sau!);
      return { ...(await this.xem(tx, sau!)), thap };
    });
  }

  /** `ks_answer_`: trưởng nhóm, nhân viên phụ trách và một Admin. */
  private async baoDiemThap(tx: DbOrTx, row: PhieuRow): Promise<void> {
    const [kh] = await tx
      .select({ ten: khachHang.tenDn, nv: khachHang.nvPhuTrach, tn: khachHang.truongNhom })
      .from(khachHang)
      .where(eq(khachHang.id, row.khachHangId));
    const [admin] = await tx
      .select({ id: users.id })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(and(eq(roles.code, 'AD'), eq(users.status, 'hoat_dong'), isNull(users.deletedAt)))
      .orderBy(asc(users.code))
      .limit(1);
    const loai = row.loai === 'sau_ho_so' ? `Sau hồ sơ ${row.nguon ?? ''}`.trim() : 'Định kỳ';
    await guiThongBao(tx, {
      den: [kh?.tn, kh?.nv, admin?.id],
      nguoiGui: null,
      loai: 'ks',
      tieuDe: `⚠ Khách chấm ${row.diem}★: ${kh?.ten ?? ''}`,
      noiDung: `Khảo sát ${loai}: ${row.diem}/5${row.nps === null ? '' : `, giới thiệu ${row.nps}/10`}${
        row.yKien ? ` – "${row.yKien.slice(0, 200)}"` : ''
      }. Liên hệ khách và ghi cách xử lý.`,
      link: `surveys/${row.id}`,
      khoaTrung: `khao_sat:${row.id}`,
    });
  }
}

@Controller('public/surveys')
@Public()
export class PublicKhaoSatController {
  constructor(private readonly service: PublicKhaoSatService) {}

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

  /** Gửi lại cùng câu trả lời không đổi gì, nên không cần Idempotency-Key. */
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
    return this.service.respond(token, parseBody(SurveyRespondBody, body), requestContext(req));
  }
}
