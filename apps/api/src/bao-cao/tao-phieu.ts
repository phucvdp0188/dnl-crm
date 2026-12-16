/**
 * Chèn phiếu báo cáo nháp và nhật ký phiếu. Tách khỏi `BaoCaoService` để việc sự vụ lập phiếu cùng
 * transaction (`Tasks.js:task_save_`) mà hai module không phụ thuộc vòng.
 */
import { randomUUID } from 'node:crypto';
import {
  chon_quy_trinh,
  chot_co_quy_trinh,
  ngay_dau_ky_viec,
  ngay_viet_nam,
  type QuyTrinhDuyet,
} from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import type { DbOrTx } from '../db/client.js';
import { baoCao, baoCaoLichSu, quyTrinhDuyet } from '../db/schema/index.js';

/** Quy trình hiện hành của loại báo cáo (`bc_rule_`, Q7: thiếu dòng thì mặc định chỉ TN duyệt). */
export async function quyTrinhCua(
  tx: DbOrTx,
  loaiBc: string,
  ps: string | null,
): Promise<QuyTrinhDuyet> {
  const dong = await tx
    .select()
    .from(quyTrinhDuyet)
    .where(and(eq(quyTrinhDuyet.loaiBc, loaiBc), isNull(quyTrinhDuyet.deletedAt)));
  return chon_quy_trinh(
    dong.map((r) => ({
      loai_bc: r.loaiBc,
      tinh_trang_ps: r.tinhTrangPs,
      duyet_tn: r.duyetTn,
      duyet_gd: r.duyetGd,
      duyet_kh: r.duyetKh,
      xac_nhan_sau_nop: r.xacNhanSauNop,
      nop_cq: r.nopCq,
      cho_chap_nhan: r.choChapNhan,
      bat_buoc_file: r.batBuocFile,
    })),
    loaiBc,
    ps,
  );
}

export async function ghiLichSuPhieu(
  tx: DbOrTx,
  bcId: string,
  nguoi: string | null,
  hanhDong: readonly string[],
  noiDung: string | null,
  file: string | null = null,
): Promise<void> {
  if (!hanhDong.length) return;
  const luc = new Date();
  await tx.insert(baoCaoLichSu).values(
    hanhDong.map((hd, i) => ({
      code: randomUUID(),
      baoCaoId: bcId,
      // Cùng thao tác ghi nhiều dòng (vd. duyệt rồi hoàn tất): giữ đúng thứ tự khi sắp theo `luc`.
      luc: new Date(luc.getTime() + i),
      nguoiThaoTac: nguoi,
      hanhDong: hd,
      noiDung: i === 0 ? noiDung : null,
      file: i === 0 ? file : null,
      createdBy: nguoi,
      updatedBy: nguoi,
    })),
  );
}

export interface PhieuMoi {
  khachHangId: string;
  loaiBc: string;
  ky: string;
  tinhTrangPs: string;
  nguoiLap: string;
  hanNop: string | null;
  fileDinhKem?: string[];
  ghiChu?: string | null;
  congViecId?: string;
  /** Ghi vào dòng "Tạo" của lịch sử phiếu. */
  ghiChuLichSu?: string | null;
}

/** Người gọi kiểm quyền, phạm vi khách và file trước. */
export async function taoPhieu(
  tx: DbOrTx,
  audit: AuditService,
  actor: UserActor,
  phieu: PhieuMoi,
  ctx: RequestContext,
) {
  const co = chot_co_quy_trinh(await quyTrinhCua(tx, phieu.loaiBc, phieu.tinhTrangPs));
  const [row] = await tx
    .insert(baoCao)
    .values({
      code: await nextCode(tx, 'ops.bao_cao'),
      khachHangId: phieu.khachHangId,
      loaiBc: phieu.loaiBc,
      ky: phieu.ky,
      ngayDauKy: ngay_dau_ky_viec(phieu.ky) || null,
      tinhTrangPs: phieu.tinhTrangPs,
      congViecId: phieu.congViecId ?? null,
      nguoiLap: phieu.nguoiLap,
      ngayLap: ngay_viet_nam(),
      hanNop: phieu.hanNop,
      fileDinhKem: phieu.fileDinhKem ?? [],
      ghiChu: phieu.ghiChu ?? null,
      trangThai: 'nhap',
      canDuyetGd: co.can_duyet_gd,
      canDuyetKh: co.can_duyet_kh,
      canXacNhan: co.can_xac_nhan,
      canNopCq: co.can_nop_cq,
      canChapNhan: co.can_chap_nhan,
      createdBy: actor.id,
      updatedBy: actor.id,
    })
    .returning();
  await audit.record(
    { actor, action: 'bao_cao.tao', entity: 'ops.bao_cao', entityId: row!.id, after: row, ctx },
    tx,
  );
  await ghiLichSuPhieu(tx, row!.id, actor.id, ['tao'], phieu.ghiChuLichSu ?? null);
  return row!;
}
