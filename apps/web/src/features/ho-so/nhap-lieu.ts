/** Phần thuần của hộp thoại đọc tờ khai XML và C12 (menu 22, K33). */
import { QUY_TAC_TO_KHAI, quy_tac_rieng, type QuyTacToKhai, type SoLieuC12 } from '@dnl/domain';

/** Quy tắc riêng đứng trước quy tắc mặc định. */
export const dsQuyTac = (
  rows: readonly { gia_tri: string | null; mo_ta: string | null }[],
): QuyTacToKhai[] => [
  ...rows.flatMap((r) => quy_tac_rieng(r.gia_tri, r.mo_ta) ?? []),
  ...QUY_TAC_TO_KHAI,
];

/** 'M' | 'Q' | 'Y' | 'D' theo dạng kỳ đang gõ; '' khi chưa đúng dạng. */
export function kieuCuaKy(ky: string): string {
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(ky)) return 'M';
  if (/^\d{4}-Q[1-4]$/.test(ky)) return 'Q';
  if (/^\d{4}$/.test(ky)) return 'Y';
  return /^\d{4}-\d{2}-\d{2}$/.test(ky) ? 'D' : '';
}

/** Loại phiếu báo cáo thuộc bộ hồ sơ khai thuế (`Hoso.js:BHS_MAU`, nhóm đứng trước được ưu tiên). */
export const laPhieuThue = (loaiBc: string | null | undefined): boolean =>
  /tờ khai|quyết toán|thuế/i.test(loaiBc ?? '') &&
  !/ĐKKD|đăng ký kinh doanh|đăng ký doanh nghiệp|thành lập|giải thể|tạm ngừng|GPKD|hộ kinh doanh|báo cáo tài chính|BCTC|BHXH|bảo hiểm|lao động|hóa đơn/i.test(
    loaiBc ?? '',
  );

/** Số liệu C12 gửi lên API (không gửi file). */
export const soLieuC12 = (o: SoLieuC12, ky: string) => ({
  ky,
  ten_dv: o.ten_dv.slice(0, 300),
  ma_don_vi: o.ma_don_vi.slice(0, 30),
  ngay_tb: o.ngay_tb,
  so_ld: Math.max(0, Math.round(o.so_ld)),
  quy_luong: Math.max(0, Math.round(o.quy_luong)),
  ky_truoc_thieu: Math.round(o.ky_truoc_thieu),
  ky_truoc_thua: Math.round(o.ky_truoc_thua),
  ky_truoc_lai: Math.round(o.ky_truoc_lai),
  phat_sinh: Math.round(o.phat_sinh),
  dieu_chinh: Math.round(o.dieu_chinh),
  lai: Math.round(o.lai),
  de_lai: Math.round(o.de_lai),
  da_nop: Math.round(o.da_nop),
  ck_thieu: Math.round(o.ck_thieu),
  ck_thua: Math.round(o.ck_thua),
  ck_lai: Math.round(o.ck_lai),
});

export const coQuanC12 = (o: SoLieuC12) => ({
  ten: (o.cq.ten ?? '').slice(0, 200),
  dia_chi: (o.cq.dia_chi ?? '').slice(0, 250),
  sdt: (o.cq.sdt ?? '').slice(0, 60),
  stk: (o.cq.stk ?? '').slice(0, 40),
  nh: (o.cq.nh ?? '').slice(0, 120),
  stk_kb: (o.cq.stk_kb ?? '').slice(0, 40),
  kb: (o.cq.kb ?? '').slice(0, 120),
});
