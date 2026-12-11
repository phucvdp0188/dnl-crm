/**
 * Bước `nhac_bao_cao` của `jobs:daily` (ADR-008 mục 5, Q10), thay `Reports.js:bc_reminders_`. Chỉ thông báo trong
 * app (không email: hệ cũ gửi thư tổng hợp, kênh email ở S7-M3). Mốc nhắc là hàm thuần `chon_moc_nhac_bao_cao`;
 * `khoaTrung` theo (phiếu, loại, ngày) nên chạy lại trong ngày không nhắc trùng. Người gọi quyết bật/tắt
 * (cài đặt `NhacBaoCaoTuDong`, mặc định tắt đến khi chuyển hẳn module).
 */
import {
  chon_moc_nhac_bao_cao,
  ngay_viet_nam,
  nguoi_duyet_cap_1,
  type LoaiNhacBaoCao,
  type TrangThaiBaoCao,
} from '@dnl/domain';
import { and, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { guiThongBao } from '../common/thong-bao.js';
import type { DbOrTx } from '../db/client.js';
import { baoCao, khachHang, users } from '../db/schema/index.js';

const TIEU_DE: Record<LoaiNhacBaoCao, string> = {
  cho_chap_nhan: 'Chờ thông báo chấp nhận',
  ho_so_treo: 'Hồ sơ treo chưa có chấp nhận',
  khach_chua_duyet: 'Khách chưa duyệt',
  qua_han: 'Quá hạn nộp',
  sap_den_han: 'Sắp đến hạn nộp',
};

/** Trả số thông báo vừa tạo. */
export async function nhacBaoCao(tx: DbOrTx, homNay: string): Promise<number> {
  const ds = await tx
    .select()
    .from(baoCao)
    .where(
      and(
        isNull(baoCao.deletedAt),
        eq(baoCao.luuTru, false),
        or(isNull(baoCao.trangThai), ne(baoCao.trangThai, 'hoan_tat')),
      ),
    );
  const nhac = chon_moc_nhac_bao_cao(
    ds.map((b) => ({
      code: b.code,
      trang_thai: (b.trangThai ?? 'nhap') as TrangThaiBaoCao,
      can_nop_cq: b.canNopCq,
      can_chap_nhan: b.canChapNhan,
      han_nop: b.hanNop,
      ngay_nop_cq: b.ngayNopCq,
      ngay_gui_kh: b.ngayGuiKh ? ngay_viet_nam(b.ngayGuiKh) : null,
    })),
    homNay,
  );
  if (!nhac.length) return 0;
  const theoMa = new Map(ds.map((b) => [b.code, b]));
  const lap = [...new Set(ds.map((b) => b.nguoiLap).filter((x): x is string => !!x))];
  const ql = new Map(
    (lap.length
      ? await tx
          .select({ id: users.id, ql: users.quanLyTrucTiep })
          .from(users)
          .where(inArray(users.id, lap))
      : []
    ).map((u) => [u.id, u.ql]),
  );
  const khIds = [...new Set(ds.map((b) => b.khachHangId).filter((x): x is string => !!x))];
  const tn = new Map(
    (khIds.length
      ? await tx
          .select({ id: khachHang.id, tn: khachHang.truongNhom })
          .from(khachHang)
          .where(inArray(khachHang.id, khIds))
      : []
    ).map((k) => [k.id, k.tn]),
  );
  let so = 0;
  for (const n of nhac) {
    const b = theoMa.get(n.code)!;
    const den =
      n.nguoi_nhan === 'nguoi_lap'
        ? b.nguoiLap
        : nguoi_duyet_cap_1(
            b.nguoiLap ? (ql.get(b.nguoiLap) ?? null) : null,
            b.khachHangId ? (tn.get(b.khachHangId) ?? null) : null,
          );
    so += await guiThongBao(tx, {
      den: [den],
      nguoiGui: null,
      loai: 'bc',
      tieuDe: `${TIEU_DE[n.loai]}${n.so_ngay ? ` (${n.so_ngay} ngày)` : ''}: ${b.loaiBc ?? 'Báo cáo'} ${b.ky ?? ''} (${b.code})`,
      noiDung: b.hanNop ? `Hạn nộp ${b.hanNop.split('-').reverse().join('/')}` : null,
      link: `reports/${b.id}`,
      khoaTrung: `bc:${b.code}:${n.loai}:${homNay}`,
    });
  }
  return so;
}
