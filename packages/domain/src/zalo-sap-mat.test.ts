/** Vector viết tay từ `ZaloKB.js:zlkb_sapDong_`, `zlkb_tick_`. Tên, uid đều là dữ liệu giả. */
import { describe, expect, it } from 'vitest';
import {
  can_bao_sap_mat,
  dem_sap_mat,
  loi_nhan_sap_mat,
  so_sanh_sap_mat,
  tinh_trang_sap_mat,
  trong_khung_bao_sap_mat,
  type NguoiSapMat,
} from './zalo-sap-mat.js';

const GIO = 3_600_000;
const NOW = new Date('2026-12-15T10:00:00+07:00');

/** Cửa sổ 7 ngày trừ biên 12 giờ: nhắn cách đây `156 - con` giờ thì còn `con` giờ. */
const con_gio = (con: number) => new Date(NOW.getTime() - (156 - con) * GIO);
const nguoi = (ghi_de: Partial<NguoiSapMat> = {}): NguoiSapMat => ({
  zalo_uid: '1000000000000001',
  zalo_tuong_tac_cuoi: con_gio(10),
  zalo_uu_tien_email: false,
  zalo_khong_ph: 0,
  ...ghi_de,
});
const truoc_ngay = (ngay: number) => new Date(NOW.getTime() - ngay * 24 * GIO);

describe('tinh_trang_sap_mat', () => {
  it('còn mở: chỉ lấy khi còn ≤ 48 giờ', () => {
    expect(tinh_trang_sap_mat(nguoi({ zalo_tuong_tac_cuoi: con_gio(48) }), NOW)).toEqual({
      mo: true,
      con_gio: 48,
    });
    expect(tinh_trang_sap_mat(nguoi({ zalo_tuong_tac_cuoi: con_gio(49) }), NOW)).toBeNull();
  });

  it('đã đóng: lấy khi nhắn OA trong 14 ngày', () => {
    const dung_14 = tinh_trang_sap_mat(nguoi({ zalo_tuong_tac_cuoi: truoc_ngay(14) }), NOW);
    expect(dung_14?.mo).toBe(false);
    const qua = new Date(truoc_ngay(14).getTime() - 1000);
    expect(tinh_trang_sap_mat(nguoi({ zalo_tuong_tac_cuoi: qua }), NOW)).toBeNull();
  });

  it('ưu tiên email thì luôn lấy, kể cả chưa từng nhắn', () => {
    expect(
      tinh_trang_sap_mat(nguoi({ zalo_uu_tien_email: true, zalo_tuong_tac_cuoi: null }), NOW),
    ).toEqual({ mo: false, con_gio: null });
    expect(tinh_trang_sap_mat(nguoi({ zalo_tuong_tac_cuoi: null }), NOW)).toBeNull();
  });

  it('chưa liên kết thì không lấy', () => {
    expect(tinh_trang_sap_mat(nguoi({ zalo_uid: null, zalo_uu_tien_email: true }), NOW)).toBeNull();
  });
});

describe('sắp xếp và đếm', () => {
  const ds = [
    { mo: false, con_gio: -5 },
    { mo: true, con_gio: 30 },
    { mo: false, con_gio: -100 },
    { mo: true, con_gio: 2 },
    { mo: true, con_gio: 60 },
  ];
  it('còn mở trước, rồi giờ còn lại tăng dần', () => {
    expect([...ds].sort(so_sanh_sap_mat).map((x) => x.con_gio)).toEqual([2, 30, 60, -100, -5]);
  });
  it('sắp đóng không gồm người còn trên 48 giờ', () => {
    expect(dem_sap_mat(ds)).toEqual({ sap_dong: 2, da_dong: 2 });
  });
});

describe('thông báo', () => {
  it('cần đã nhắc ≥ 1 lần, còn mở, còn ≤ 48 giờ', () => {
    expect(can_bao_sap_mat(nguoi({ zalo_khong_ph: 1 }), NOW)).toBe(true);
    expect(can_bao_sap_mat(nguoi({ zalo_khong_ph: 0 }), NOW)).toBe(false);
    expect(can_bao_sap_mat(nguoi({ zalo_khong_ph: null }), NOW)).toBe(false);
    expect(
      can_bao_sap_mat(nguoi({ zalo_khong_ph: 1, zalo_tuong_tac_cuoi: con_gio(49) }), NOW),
    ).toBe(false);
    expect(
      can_bao_sap_mat(nguoi({ zalo_khong_ph: 1, zalo_tuong_tac_cuoi: truoc_ngay(8) }), NOW),
    ).toBe(false);
  });

  it('khung giờ Việt Nam 09:00 đến trước 12:00', () => {
    const luc = (hm: string) => new Date(`2026-12-15T${hm}:00+07:00`);
    expect(trong_khung_bao_sap_mat(luc('08:59'))).toBe(false);
    expect(trong_khung_bao_sap_mat(luc('09:00'))).toBe(true);
    expect(trong_khung_bao_sap_mat(luc('11:59'))).toBe(true);
    expect(trong_khung_bao_sap_mat(luc('12:00'))).toBe(false);
  });
});

describe('loi_nhan_sap_mat', () => {
  it('gọi theo vai trò và tên cuối', () => {
    const chung = { ten_oa: 'OA Giả', ten_viet_tat: 'ABC' };
    expect(
      loi_nhan_sap_mat({ ...chung, ho_ten: 'Trần Văn An', vai_tro: ['Phó Giám đốc'] }),
    ).toMatch(/^Anh\/chị An ơi/);
    expect(loi_nhan_sap_mat({ ...chung, ho_ten: 'Lê Thị Bình', vai_tro: ['Kế toán'] })).toBe(
      'Chị/anh Bình ơi, anh/chị nhắn giúp em 1 tin (ví dụ “OK”) vào Zalo OA “OA Giả” để ABC tiếp tục gửi thông báo dịch vụ qua Zalo nhé. Cảm ơn anh/chị!',
    );
  });

  it('thiếu tên, tên OA, tên viết tắt thì dùng mặc định', () => {
    const t = loi_nhan_sap_mat({ ho_ten: ' ', vai_tro: [], ten_oa: '', ten_viet_tat: null });
    expect(t).toMatch(/^Chị\/anh ơi/);
    expect(t).toContain('Zalo OA “OA” để Công ty');
  });
});
