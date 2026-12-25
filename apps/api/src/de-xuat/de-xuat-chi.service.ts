/** Xác nhận chi và đảo phiếu (`Workflow.js:dx_act_` nhánh `chi`; đảo phiếu là mới ở hệ này). */
import {
  can_chi_tien,
  can_chon_tam_ung,
  chuan_ly_do,
  con_du_tam_ung,
  kiem_nguoi_chi,
  luc_ghi_no,
  ngay_viet_nam,
  quyet_toan_tam_ung,
  type TrangThaiDeXuat,
  type VaiTamUng,
} from '@dnl/domain';
import { Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { invalid, ngay } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import type { DbOrTx } from '../db/client.js';
import { deXuat, thanhToan, users } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import {
  ghiDeXuat,
  ghiNoChiHo,
  ghiTraoDoi,
  huyNoChiHo,
  khoaDeXuat,
  linkDeXuat,
  tienVn,
  type DeXuat,
} from './de-xuat-chung.js';
import { DeXuatViewService, quyetToanCua } from './de-xuat-view.service.js';

export const PayBody = z.strictObject({
  ngay: ngay,
  hinh_thuc: z.enum(['chuyen_khoan', 'tien_mat']).default('chuyen_khoan'),
  /** Hoàn ứng chi ít hơn số tạm ứng: thu lại phần thừa và đóng phiếu tạm ứng. */
  quyet_toan_het: z.boolean().default(false),
  ghi_chu: z.string().trim().max(500).optional(),
});
export const ReverseBody = z.strictObject({ ly_do: z.string().trim().min(1).max(300) });

@Injectable()
export class DeXuatChiService {
  constructor(
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly view: DeXuatViewService,
  ) {}

  private async lapPhieu(
    tx: DbOrTx,
    actor: UserActor,
    d: DeXuat,
    p: {
      loai: 'thu' | 'chi';
      soTien: number;
      ngayTt: string;
      hinhThuc: string;
      ghiChu: string;
      khoanMuc?: string;
      /** Chi hộ: phiếu đứng tên khách; còn lại đứng tên người đề xuất. */
      choKhach: boolean;
    },
    ctx: RequestContext,
  ) {
    let maDoiTuong: string | null = null;
    if (!p.choKhach) {
      const [u] = await tx
        .select({ code: users.code })
        .from(users)
        .where(eq(users.id, d.nguoiTao!));
      maDoiTuong = u?.code ?? null;
    }
    const [row] = await tx
      .insert(thanhToan)
      .values({
        code: await nextCode(tx, 'fin.thanh_toan'),
        loai: p.loai,
        doiTuong: p.choKhach ? 'khach_hang' : 'nhan_vien',
        maDoiTuong,
        khachHangId: p.choKhach ? d.khachHangId : null,
        ngayTt: p.ngayTt,
        soTien: String(p.soTien),
        hinhThuc: p.hinhThuc,
        khoanMuc: p.khoanMuc ?? null,
        ghiChu: p.ghiChu,
        nguoiThu: actor.id,
        nguonCu: 'de_xuat',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: `thanh_toan.de_xuat_${p.loai}`,
        entity: 'fin.thanh_toan',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    return row!;
  }

  async pay(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof PayBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const cur = await khoaDeXuat(tx, this.scope, actor, id, version);
    const soTien = cur.soTien === null ? null : Number(cur.soTien);
    if (
      !can_chi_tien({
        can_chi: cur.canChi,
        so_tien: soTien,
        trang_thai: cur.trangThai as TrangThaiDeXuat,
      })
    ) {
      throw new ProblemError(409, 'khong_cho_chi', 'Đề xuất này không ở trạng thái chờ chi tiền.');
    }
    kiem_nguoi_chi({ nguoi_tao: cur.nguoiTao ?? '' }, actor.id);
    const homNay = ngay_viet_nam();
    const ngayTt = input.ngay ?? homNay;
    if (ngayTt > homNay) throw invalid('Ngày chi ở tương lai.');

    const ghiChu = `Chi theo đề xuất ${cur.code}: ${cur.tieuDe}${input.ghi_chu ? ` – ${input.ghi_chu}` : ''}`;
    let chi = soTien!;
    let tru = 0;
    let thu = 0;
    if (can_chon_tam_ung(cur.vaiTamUng as VaiTamUng, cur.duLieu)) {
      // Khóa phiếu tạm ứng để hai hoàn ứng không cùng trừ một số dư.
      const [tu] = await tx
        .select()
        .from(deXuat)
        .where(and(eq(deXuat.id, cur.tamUngId!), isNull(deXuat.deletedAt)))
        .for('update');
      if (!tu || tu.trangThai !== 'da_chi') {
        throw new ProblemError(
          409,
          'tam_ung_khong_con',
          'Phiếu tạm ứng không còn ở trạng thái đã chi.',
        );
      }
      const qt = await quyetToanCua(tx, [tu.id]);
      const kq = quyet_toan_tam_ung({
        so_tien: soTien!,
        con_du: con_du_tam_ung(Number(tu.soTien ?? 0), qt(tu.id)),
        het: input.quyet_toan_het,
      });
      ({ chi, tru, thu } = kq);
    }

    const phieuChi =
      chi > 0
        ? await this.lapPhieu(
            tx,
            actor,
            cur,
            {
              loai: 'chi',
              soTien: chi,
              ngayTt,
              hinhThuc: input.hinh_thuc,
              ghiChu,
              choKhach: cur.chiHo,
            },
            ctx,
          )
        : null;
    const phieuThu =
      thu > 0
        ? await this.lapPhieu(
            tx,
            actor,
            cur,
            {
              loai: 'thu',
              soTien: thu,
              ngayTt,
              hinhThuc: input.hinh_thuc,
              ghiChu: `Thu lại tạm ứng thừa theo đề xuất ${cur.code}`,
              khoanMuc: 'Hoàn ứng',
              choKhach: false,
            },
            ctx,
          )
        : null;
    const no =
      luc_ghi_no(cur.canChi) === 'chi' ? await ghiNoChiHo(tx, this.audit, actor, cur, ctx) : null;

    const d = await ghiDeXuat(
      tx,
      this.audit,
      actor,
      cur,
      {
        trangThai: 'da_chi',
        ngayXong: new Date(),
        phieuChiId: phieuChi?.id ?? null,
        phieuThuId: phieuThu?.id ?? null,
        soTruTamUng: cur.tamUngId ? String(tru) : null,
        soThuTamUng: cur.tamUngId ? String(thu) : null,
        congNoId: no?.id ?? cur.congNoId,
      },
      'de_xuat.chi',
      ctx,
    );
    const cac = [
      tru > 0 ? `Trừ vào tạm ứng ${tienVn(tru)} đ.` : '',
      phieuChi ? `Đã chi ${tienVn(chi)} đ, phiếu chi ${phieuChi.code}.` : '',
      phieuThu ? `Thu lại ${tienVn(thu)} đ, phiếu thu ${phieuThu.code}.` : '',
      no ? `Đã ghi công nợ ${no.code} cho khách ${tienVn(no.soTien)} đ.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    await ghiTraoDoi(tx, id, actor.id, cac);
    await guiThongBao(tx, {
      den: [d.nguoiTao],
      nguoiGui: actor.id,
      loai: 'dx',
      tieuDe: `Đã chi tiền: ${d.tieuDe}`,
      noiDung: cac,
      link: linkDeXuat(id),
    });
    return this.view.chiTiet(tx, actor, d);
  }

  /** Đảo việc đã chi: xóa mềm phiếu và khoản nợ chi hộ chưa thu, đề xuất về "Đã duyệt". */
  async reverse(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReverseBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const cur = await khoaDeXuat(tx, this.scope, actor, id, version);
    if (cur.trangThai !== 'da_chi') {
      throw new ProblemError(409, 'chua_chi', 'Đề xuất này chưa được chi.');
    }
    const lyDo = chuan_ly_do(input.ly_do);
    if (cur.vaiTamUng === 'tam_ung') {
      const qt = await quyetToanCua(tx, [id]);
      if (qt(id).some((q) => q.tru > 0 || q.thu > 0)) {
        throw new ProblemError(
          409,
          'tam_ung_da_tru',
          'Tạm ứng đã có phiếu hoàn ứng trừ vào: đảo các phiếu hoàn ứng đó trước.',
        );
      }
    }
    // Đề xuất chuyển từ hệ cũ: nợ chi hộ có thể ghi lúc duyệt, phiếu chi độc lập với nó.
    const boNo = !!cur.congNoId && luc_ghi_no(cur.canChi) === 'chi';
    if (boNo) await huyNoChiHo(tx, this.audit, actor, cur.congNoId!, ctx);
    const ids = [cur.phieuChiId, cur.phieuThuId].filter((x): x is string => !!x);
    if (ids.length) {
      const phieu = await tx
        .select()
        .from(thanhToan)
        .where(and(inArray(thanhToan.id, ids), isNull(thanhToan.deletedAt)))
        .for('update');
      for (const p of phieu) {
        const [sau] = await tx
          .update(thanhToan)
          .set({ deletedAt: new Date(), version: p.version + 1, updatedBy: actor.id })
          .where(eq(thanhToan.id, p.id))
          .returning();
        await this.audit.record(
          {
            actor,
            action: 'thanh_toan.de_xuat_dao',
            entity: 'fin.thanh_toan',
            entityId: p.id,
            before: p,
            after: { ...sau, ly_do: lyDo },
            ctx,
          },
          tx,
        );
      }
    }
    const d = await ghiDeXuat(
      tx,
      this.audit,
      actor,
      cur,
      {
        trangThai: 'da_duyet',
        phieuChiId: null,
        phieuThuId: null,
        soTruTamUng: null,
        soThuTamUng: null,
        ...(boNo && { congNoId: null }),
      },
      'de_xuat.dao_chi',
      ctx,
      { ly_do: lyDo },
    );
    await ghiTraoDoi(tx, id, actor.id, `Đã hủy việc chi tiền: ${lyDo}`);
    await guiThongBao(tx, {
      den: [d.nguoiTao],
      nguoiGui: actor.id,
      loai: 'dx',
      tieuDe: `Đã hủy việc chi: ${d.tieuDe}`,
      noiDung: lyDo,
      link: linkDeXuat(id),
    });
    return this.view.chiTiet(tx, actor, d);
  }
}
