/**
 * Ai đã góp tay vào một phiếu báo cáo ngoài người lập (chủ dự án chốt 2026-12-11): người đã gửi duyệt hoặc
 * sửa file thì không duyệt phiếu đó; người đã nộp cơ quan thì không xác nhận. Gửi và nộp đọc từ lịch sử phiếu;
 * sửa file (`PATCH`) đọc từ nhật ký kiểm toán. Người đã tải lên một file đang nằm trong `file_dinh_kem`
 * (ADR-003) cũng là người sửa file, dù người khác mới là người đính. Dùng chung cho luồng Báo cáo và Xác nhận trên Bảng việc.
 */
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import { auditLog, baoCao, baoCaoLichSu, tepTin } from '../db/schema/index.js';

export interface ThamGiaPhieu {
  gui_hoac_sua: Set<string>;
  nop: Set<string>;
}

export async function thamGiaPhieu(tx: DbOrTx, bcId: string): Promise<ThamGiaPhieu> {
  const lich = await tx
    .select({ u: baoCaoLichSu.nguoiThaoTac, hd: baoCaoLichSu.hanhDong })
    .from(baoCaoLichSu)
    .where(
      and(
        eq(baoCaoLichSu.baoCaoId, bcId),
        inArray(baoCaoLichSu.hanhDong, ['gui_duyet', 'gui_lai', 'nop_cq']),
        isNull(baoCaoLichSu.deletedAt),
      ),
    );
  const sua = await tx
    .select({ u: auditLog.actorId })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.entity, 'ops.bao_cao'),
        eq(auditLog.entityId, bcId),
        eq(auditLog.action, 'bao_cao.sua'),
        sql`(${auditLog.before} -> 'fileDinhKem') is distinct from (${auditLog.after} -> 'fileDinhKem')`,
      ),
    );
  const tai = await tx
    .select({ u: tepTin.createdBy })
    .from(tepTin)
    .innerJoin(baoCao, eq(baoCao.id, tepTin.doiTuongId))
    .where(
      and(
        eq(tepTin.loai, 'bao_cao'),
        eq(tepTin.doiTuongId, bcId),
        sql`'tep:' || ${tepTin.id}::text = any(${baoCao.fileDinhKem})`,
      ),
    );
  const kq: ThamGiaPhieu = { gui_hoac_sua: new Set(), nop: new Set() };
  for (const r of lich) {
    if (r.u) (r.hd === 'nop_cq' ? kq.nop : kq.gui_hoac_sua).add(r.u);
  }
  for (const r of [...sua, ...tai]) if (r.u) kq.gui_hoac_sua.add(r.u);
  return kq;
}
