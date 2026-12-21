/**
 * Đề xuất chuyển khách sang "Hoàn thành dịch vụ" (`Business.js:kh_htdvDeXuat_`, `kh_htdvApply_`; v3.13.3).
 * Khách chỉ làm hồ sơ, giấy phép xong, không còn dịch vụ định kỳ → đề xuất; người có `KH_SUA` duyệt hàng loạt.
 * Khách quay lại (dự án, đơn, dịch vụ mới) tự về "Đang hợp tác" (`sales/don-hang-ghi.ts:kichHoatKhach`).
 */
import { de_xuat_hoan_thanh, doc_so_ngay_hoan_thanh, ngay_viet_nam } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { KH_COLS } from '../common/chung.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { khachHang, users } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { docKhachPhucVu } from './du-lieu-khach.js';

export const SO_NGAY_TOI_DA_DUYET = 500;

export const ProposalApplyBody = z.strictObject({
  khach_hang_ids: z.array(z.uuid()).min(1).max(SO_NGAY_TOI_DA_DUYET),
  ghi_chu: z.string().trim().max(150).optional(),
});

export const CAI_DAT_SO_NGAY = 'KhGiayPhep_SoNgay';

@Injectable()
export class DeXuatHoanThanhService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private dieuKien(actor: UserActor) {
    return this.scope.customerCondition(actor, KH_COLS);
  }

  async soNgay(tx: DbOrTx): Promise<number> {
    return doc_so_ngay_hoan_thanh(await caiDatChu(tx, CAI_DAT_SO_NGAY));
  }

  async list(actor: UserActor) {
    chiNhanVien(actor);
    const homNay = ngay_viet_nam();
    const soNgay = await this.soNgay(this.db);
    const ds = await docKhachPhucVu(this.db, this.dieuKien(actor), homNay);
    const dung = ds
      .map((k) => ({ k, dx: de_xuat_hoan_thanh(k.trang_thai, k.facts, homNay, soNgay) }))
      .filter((x) => x.dx.du_dieu_kien);
    const nvIds = [
      ...new Set(
        dung.map((x) => x.k.nv_phap_ly ?? x.k.nv_phu_trach).filter((x): x is string => !!x),
      ),
    ];
    const ten = new Map(
      (nvIds.length
        ? await this.db
            .select({ id: users.id, ten: users.hoTen })
            .from(users)
            .where(inArray(users.id, nvIds))
        : []
      ).map((u) => [u.id, u.ten]),
    );
    return {
      so_ngay: soNgay,
      rows: dung
        .map(({ k, dx }) => {
          const nv = k.nv_phap_ly ?? k.nv_phu_trach;
          return {
            khach_hang_id: k.id,
            ma_khach_hang: k.code,
            ten_khach_hang: k.ten_dn,
            mst: k.mst,
            nhan_vien_id: nv,
            ten_nhan_vien: nv ? (ten.get(nv) ?? null) : null,
            loai: dx.loai,
            xong_ngay: dx.xong_ngay,
            con_no: k.con_no,
            viec_mo: k.viec_mo,
          };
        })
        .sort(
          (a, b) =>
            a.xong_ngay.localeCompare(b.xong_ngay) ||
            a.ma_khach_hang.localeCompare(b.ma_khach_hang),
        ),
    };
  }

  /**
   * Duyệt: khóa các khách, tính lại điều kiện rồi mới đổi. Khách ngoài phạm vi, không tồn tại hoặc không còn đủ
   * điều kiện không bị đổi và được báo trong `bo_qua` (cùng một lý do, không lộ khách ngoài phạm vi).
   */
  async apply(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ProposalApplyBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const homNay = ngay_viet_nam();
    const soNgay = await this.soNgay(tx);
    const ids = [...new Set(input.khach_hang_ids)];
    // Chỉ các khách trong phạm vi; khóa dòng để hai người duyệt cùng lúc không ghi chồng.
    const trongPhamVi = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(and(inArray(khachHang.id, ids), isNull(khachHang.deletedAt), this.dieuKien(actor)))
      .for('update');
    const idHopLe = trongPhamVi.map((r) => r.id);
    const ds = idHopLe.length
      ? await docKhachPhucVu(tx, and(inArray(khachHang.id, idHopLe), this.dieuKien(actor))!, homNay)
      : [];
    const du = new Map(
      ds
        .filter((k) => de_xuat_hoan_thanh(k.trang_thai, k.facts, homNay, soNgay).du_dieu_kien)
        .map((k) => [k.id, k]),
    );
    const daDuyet: string[] = [];
    const boQua: Array<{ khach_hang_id: string; ly_do: string }> = [];
    const lyDo = `Hoàn thành dịch vụ${input.ghi_chu ? `: ${input.ghi_chu}` : ''}`.slice(0, 200);
    for (const id of ids) {
      const k = du.get(id);
      if (!k) {
        boQua.push({ khach_hang_id: id, ly_do: 'khong_du_dieu_kien_hoac_ngoai_pham_vi' });
        continue;
      }
      const [truoc] = await tx.select().from(khachHang).where(eq(khachHang.id, id));
      const [sau] = await tx
        .update(khachHang)
        .set({
          trangThai: 'hoan_thanh_dich_vu',
          ngayDoiTt: homNay,
          lyDoTt: lyDo,
          version: sql`${khachHang.version} + 1`,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(khachHang.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'khach_hang.hoan_thanh_dich_vu',
          entity: 'crm.khach_hang',
          entityId: id,
          before: { trang_thai: truoc!.trangThai },
          after: { trang_thai: sau!.trangThai, ly_do: lyDo },
          ctx,
        },
        tx,
      );
      daDuyet.push(id);
    }
    return { da_duyet: daDuyet, bo_qua: boQua };
  }
}
