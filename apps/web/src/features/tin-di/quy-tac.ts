/** Nhãn và quy tắc hiển thị của màn theo dõi tin đi. */
import { BANG_KENH_MAC_DINH } from '@dnl/domain';
import type { MauNhan } from '../../components/ui';
import type { S } from '../../lib/kieu';

export const TRANG_THAI: Record<S['OutboxStatus'], { nhan: string; mau: MauNhan }> = {
  cho: { nhan: 'Chờ gửi', mau: 'thuong' },
  dang_gui: { nhan: 'Đang gửi', mau: 'chinh' },
  da_gui: { nhan: 'Đã gửi', mau: 'tot' },
  loi: { nhan: 'Lỗi', mau: 'xau' },
  khong_ro: { nhan: 'Không rõ đã gửi', mau: 'canh' },
  bo_qua: { nhan: 'Bỏ qua', mau: 'thuong' },
  het_han: { nhan: 'Hết hạn', mau: 'canh' },
};

export const KENH: Record<S['OutboxChannel'], string> = {
  email: 'Email',
  zalo_tu_van: 'Zalo',
  zns: 'ZNS',
};

/** Loại hệ thống xếp vào `sys.tin_di` ngoài bảng kênh. */
const LOAI_HE_THONG: Record<string, string> = {
  nhac_no: 'Nhắc nợ',
  thong_bao_no: 'Thông báo nợ (rủi ro)',
  nhan_chung_tu: 'Báo nhận chứng từ',
  xac_nhan_lien_ket: 'Xác nhận liên kết Zalo',
  thu_he_thong: 'Thư thử hệ thống',
};

export const LOAI: Record<string, string> = {
  ...LOAI_HE_THONG,
  ...Object.fromEntries(Object.entries(BANG_KENH_MAC_DINH).map(([ma, d]) => [ma, d.ten])),
};

export const nhanLoai = (loai: string) => LOAI[loai] ?? loai;

/** API chỉ gửi lại được email `loi` hoặc `khong_ro`; kênh Zalo chưa hỗ trợ (lát e). */
export const guiLaiDuoc = (t: Pick<S['OutboxMessage'], 'kenh' | 'trang_thai' | 'co_noi_dung'>) =>
  t.kenh === 'email' && (t.trang_thai === 'loi' || t.trang_thai === 'khong_ro') && t.co_noi_dung;
