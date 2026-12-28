/**
 * Báo kết quả tin về bản ghi nghiệp vụ (ADR-010 mục 2). Thêm `doi_tuong` mới = thêm một hàm vào `BAO_LAI`,
 * không sửa vòng gửi. Hàm chạy trong cùng transaction với việc ghi trạng thái tin.
 */
import { ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { guiThongBao } from '../../common/thong-bao.js';
import { ghiNhatKyRR, hoSoDangMo } from '../../cong-no/rui-ro-ho-so.js';
import type { DbOrTx } from '../../db/client.js';
import { congViecEmailKh, khachHang, nhacNo, tinDi } from '../../db/schema/index.js';
import { nhanDaGui } from '../email/email-sender.js';
import { dongBoZnsGui } from '../zns/so-zns.js';
import { tienNhom } from '../gui-khach/nhom-tin.js';
import { sauGiuKetNoi } from '../zalo/giu-ket-noi-ket-qua.js';

export type TinRow = typeof tinDi.$inferSelect;

export interface KetQuaTin {
  /** `dang_gui`: người quản trị bấm gửi lại. */
  trangThai: 'dang_gui' | 'da_gui' | 'loi' | 'bo_qua' | 'khong_ro' | 'het_han';
  ma: string | null;
  /** Chắc chắn chưa giao cho máy chủ SMTP. */
  chuaGiao: boolean;
}

/**
 * Đầu chuỗi `nhac_no.ket_qua` của thư chắc chắn chưa đi: job nhắc nợ không tính dòng đó là đã nhắc (mốc còn
 * nguyên, như `fin_nnDaily_`). Đổi chuỗi này thì phải đổi cả cách đọc ở `nhac-no.service.ts`.
 */
export const CHUA_GUI = 'Chưa gửi';

function nhanKetQua(kq: KetQuaTin): string {
  const ma = kq.ma ?? 'khong_ro';
  switch (kq.trangThai) {
    case 'dang_gui':
      return 'Đang gửi';
    case 'da_gui':
      return nhanDaGui({ chuyenHuong: kq.ma === 'chuyen_huong' });
    case 'khong_ro':
      return 'Không rõ đã gửi';
    default:
      return kq.chuaGiao ? `${CHUA_GUI} (${ma})` : `Lỗi gửi (${ma})`;
  }
}

/** Thông báo nợ của hồ sơ rủi ro không tự gửi lại được thì người phụ trách phải biết để gửi tay. */
async function baoGuiTay(tx: DbOrTx, khachId: string, lan: 1 | 2, kq: KetQuaTin): Promise<void> {
  const [k] = await tx
    .select({ ten: khachHang.tenDn, nv: khachHang.nvPhuTrach, tn: khachHang.truongNhom })
    .from(khachHang)
    .where(eq(khachHang.id, khachId));
  if (!k) return;
  const lyDo =
    kq.trangThai === 'khong_ro' ? 'không rõ thư đã đi chưa' : `mã ${kq.ma ?? 'khong_ro'}`;
  const ghi = `chưa gửi thông báo nợ lần ${lan} (${lyDo})`;
  const hoSo = await hoSoDangMo(tx, khachId, true);
  if (hoSo) await ghiNhatKyRR(tx, hoSo, null, ghi);
  await guiThongBao(tx, {
    den: [k.nv, k.tn],
    nguoiGui: null,
    loai: 'cn',
    tieuDe: `Cần gửi tay thông báo nợ lần ${lan}: ${k.ten ?? ''}`,
    noiDung: `Hệ thống chưa gửi được (${lyDo}).`,
    link: 'debt-risk',
    khoaTrung: `rr-chua-gui:${khachId}:${lan}:${ngay_viet_nam()}`,
  });
}

const BAO_LAI: Record<string, (tx: DbOrTx, tin: TinRow, kq: KetQuaTin) => Promise<void>> = {
  'fin.nhac_no': async (tx, tin, kq) => {
    const [row] = await tx
      .update(nhacNo)
      .set({ ketQua: nhanKetQua(kq), updatedAt: new Date() })
      .where(eq(nhacNo.id, tin.doiTuongId!))
      .returning({ loai: nhacNo.loai, khach: nhacNo.khachHangId });
    if (!row || kq.trangThai === 'da_gui' || kq.trangThai === 'dang_gui') return;
    if (row.loai === 'thong_bao_no_1') await baoGuiTay(tx, row.khach, 1, kq);
    else if (row.loai === 'thong_bao_no_2') await baoGuiTay(tx, row.khach, 2, kq);
  },
};

// Email theo công việc (E36). Kết quả bắt đầu bằng "Lỗi" không tính vào số lần gửi trong tháng.
BAO_LAI['ops.cong_viec_email_kh'] = async (tx, tin, kq) => {
  const ket_qua =
    kq.trangThai === 'dang_gui' || kq.trangThai === 'da_gui' || kq.trangThai === 'khong_ro'
      ? nhanKetQua(kq)
      : `Lỗi: ${kq.chuaGiao ? 'chưa gửi' : 'gửi không được'} (${kq.ma ?? 'khong_ro'})`;
  await tx
    .update(congViecEmailKh)
    .set({ ketQua: ket_qua, updatedAt: new Date() })
    .where(eq(congViecEmailKh.id, tin.doiTuongId!));
};

// Tin theo bảng kênh: nhóm xếp bước dự phòng, khi đóng thì báo một kết quả gộp về bản ghi nghiệp vụ.
BAO_LAI['sys.nhom_tin'] = async (tx, tin, kq) => {
  const r = await tienNhom(tx, tin.nhomId, kq);
  if (r) await baoNghiepVu(tx, { ...tin, doiTuong: r.doiTuong, doiTuongId: r.doiTuongId }, r.kq);
};

// Z53: gửi được tin giữ kết nối thì ghi mốc và đếm tin chưa phản hồi.
BAO_LAI['zalo.giu_ket_noi'] = (tx, tin, kq) => sauGiuKetNoi(tx, tin, kq, false);
BAO_LAI['zalo.giu_ket_noi_cu'] = (tx, tin, kq) => sauGiuKetNoi(tx, tin, kq, true);

async function baoNghiepVu(tx: DbOrTx, tin: TinRow, kq: KetQuaTin): Promise<void> {
  if (tin.doiTuong && tin.doiTuongId) await BAO_LAI[tin.doiTuong]?.(tx, tin, kq);
}

/** Gọi mỗi khi một tin đổi trạng thái: cập nhật sổ ZNS theo chính tin đó, rồi báo bản ghi nghiệp vụ. */
export async function baoKetQua(tx: DbOrTx, tin: TinRow, kq: KetQuaTin): Promise<void> {
  await dongBoZnsGui(tx, tin, kq);
  await baoNghiepVu(tx, tin, kq);
}
