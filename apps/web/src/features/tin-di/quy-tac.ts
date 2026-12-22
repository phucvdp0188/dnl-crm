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
  email_cong_viec: 'Email khách theo công việc',
};

export const LOAI: Record<string, string> = {
  ...LOAI_HE_THONG,
  ...Object.fromEntries(Object.entries(BANG_KENH_MAC_DINH).map(([ma, d]) => [ma, d.ten])),
};

export const nhanLoai = (loai: string) => LOAI[loai] ?? loai;

/**
 * Tin `loi` hoặc `khong_ro` còn nội dung thì gửi lại được, trừ tin giữ kết nối (job sau xét lại). Điều kiện riêng
 * của Zalo, ZNS (cửa sổ, người nhận, đã dự phòng) do API kiểm và trả lỗi 409.
 */
export const guiLaiDuoc = (t: Pick<S['OutboxMessage'], 'loai' | 'trang_thai' | 'co_noi_dung'>) =>
  (t.trang_thai === 'loi' || t.trang_thai === 'khong_ro') &&
  t.co_noi_dung &&
  t.loai !== 'giu_ket_noi';
