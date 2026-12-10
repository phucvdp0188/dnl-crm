import { describe, expect, it } from 'vitest';
import { CAU_HINH_RUI_RO_MAC_DINH } from './rui-ro-no.js';
import {
  BUOC_CHO_KHOI_PHUC,
  co_the_quyet_dinh_gia_han,
  dong_bo_rui_ro,
  ket_qua_rui_ro,
  so_tien_bang_chu,
  viec_cua_muc,
  type HoSoRuiRoMo,
} from './van-hanh-rui-ro.js';

const hs = (o: Partial<HoSoRuiRoMo> = {}): HoSoRuiRoMo => ({
  trang_thai: 'dang_xu_ly',
  muc: 2,
  tong_no: 3_000_000,
  ...o,
});
const tt = (muc: 0 | 1 | 2 | 3, tong_no: number) => ({
  khach_hang_id: 'k',
  tong_no,
  no_som_nhat: '2026-01-01',
  so_thang: 4,
  so_khoan: 1,
  lo_hen: 0,
  muc,
});

describe('co_the_quyet_dinh_gia_han (gh_canDecide_)', () => {
  const de_nghi = {
    trang_thai: 'cho_duyet',
    cap_duyet: 'truong_nhom' as const,
    nguoi_de_nghi_id: 'a',
    nguoi_duyet_du_kien_id: 'tn',
  };
  const co = (o: object = {}) =>
    co_the_quyet_dinh_gia_han({
      nguoi_id: 'x',
      co_cn_duyet: false,
      de_nghi,
      truong_nhom_khach_id: null,
      nguoi_de_nghi_trong_cay: false,
      ...o,
    });
  it('không tự duyệt, không duyệt đề nghị đã quyết định', () => {
    expect(co({ nguoi_id: 'a', co_cn_duyet: true })).toBe(false);
    expect(co({ co_cn_duyet: true, de_nghi: { ...de_nghi, trang_thai: 'da_duyet' } })).toBe(false);
  });
  it('cấp giám đốc cần CN_DUYET', () => {
    const gd = { ...de_nghi, cap_duyet: 'giam_doc' as const };
    expect(co({ de_nghi: gd, nguoi_id: 'tn' })).toBe(false);
    expect(co({ de_nghi: gd, co_cn_duyet: true })).toBe(true);
  });
  it('cấp trưởng nhóm: CN_DUYET, người dự kiến, trưởng nhóm khách, hoặc cây quản lý', () => {
    expect(co()).toBe(false);
    expect(co({ co_cn_duyet: true })).toBe(true);
    expect(co({ nguoi_id: 'tn' })).toBe(true);
    expect(co({ truong_nhom_khach_id: 'x' })).toBe(true);
    expect(co({ nguoi_de_nghi_trong_cay: true })).toBe(true);
  });
});

describe('dong_bo_rui_ro (rr_sync_)', () => {
  it('hết nợ → đóng; còn dưới mốc theo dõi (mức 0) cũng đóng', () => {
    expect(dong_bo_rui_ro({ ho_so: hs() })).toEqual({
      kieu: 'dong',
      tra: 3_000_000,
      rut_de_xuat: false,
    });
    expect(dong_bo_rui_ro({ ho_so: hs(), tinh_trang: tt(0, 600_000) })).toMatchObject({
      kieu: 'dong',
      tra: 2_400_000,
    });
  });
  it('rút đề xuất khi đang chờ GĐ', () => {
    expect(
      dong_bo_rui_ro({ ho_so: hs({ trang_thai: 'cho_gd_duyet_tam_ngung', muc: 3 }) }),
    ).toMatchObject({ kieu: 'dong', rut_de_xuat: true });
  });
  it('đã tạm ngừng mà hết nợ → chờ khôi phục, chỉ một lần', () => {
    expect(dong_bo_rui_ro({ ho_so: hs({ trang_thai: 'da_tam_ngung' }) }).kieu).toBe(
      'cho_khoi_phuc',
    );
    expect(
      dong_bo_rui_ro({ ho_so: hs({ trang_thai: 'da_tam_ngung', buoc_tiep: BUOC_CHO_KHOI_PHUC }) })
        .kieu,
    ).toBe('khong_doi');
  });
  it('trả một phần: hạ mức nếu mức thấp hơn, không thì giữ', () => {
    expect(dong_bo_rui_ro({ ho_so: hs(), tinh_trang: tt(1, 1_000_000) })).toMatchObject({
      kieu: 'ha_muc',
      muc: 1,
    });
    expect(dong_bo_rui_ro({ ho_so: hs(), tinh_trang: tt(2, 1_000_000) }).kieu).toBe('tra_mot_phan');
    expect(dong_bo_rui_ro({ ho_so: hs(), tinh_trang: tt(2, 3_000_000) }).kieu).toBe('khong_doi');
  });
  it('không đụng hồ sơ đã giải quyết', () => {
    expect(dong_bo_rui_ro({ ho_so: hs({ trang_thai: 'da_giai_quyet' }) }).kieu).toBe('khong_doi');
  });
});

describe('viec_cua_muc (rr_act_)', () => {
  const p = {
    hom_nay: '2026-12-09', // thứ Tư
    ngay_le: new Set<string>(),
    cau_hinh: CAU_HINH_RUI_RO_MAC_DINH,
    nv_phu_trach_id: 'nv',
    truong_nhom_id: 'tn',
  };
  it('mức 1: thông báo lần 1, việc cho NV, hạn 7 ngày làm việc', () => {
    const r = viec_cua_muc({ ...p, muc: 1 });
    expect(r.thong_bao_khach).toBe(1);
    expect(r.tao_viec).toMatchObject({ nguoi_thuc_hien_id: 'nv', han: '2026-12-18' });
    expect(r.ho_so.nguoi_xu_ly_id).toBe('nv');
  });
  it('mức 2: thông báo lần 2, việc cho trưởng nhóm, NV phối hợp', () => {
    const r = viec_cua_muc({ ...p, muc: 2 });
    expect(r.thong_bao_khach).toBe(2);
    expect(r.tao_viec).toMatchObject({ nguoi_thuc_hien_id: 'tn', phoi_hop_id: 'nv' });
  });
  it('mức 3: chờ GĐ duyệt, báo giám đốc, không việc', () => {
    const r = viec_cua_muc({ ...p, muc: 3 });
    expect(r).toMatchObject({ bao_giam_doc: true, tao_viec: null });
    expect(r.ho_so.trang_thai).toBe('cho_gd_duyet_tam_ngung');
  });
  it('tắt gửi thông báo và tạo việc theo cấu hình', () => {
    const cau_hinh = { ...CAU_HINH_RUI_RO_MAC_DINH, gui_tb: false, tao_viec: false };
    const r = viec_cua_muc({ ...p, muc: 1, cau_hinh });
    expect(r.thong_bao_khach).toBeNull();
    expect(r.tao_viec).toBeNull();
  });
});

describe('ket_qua_rui_ro (rr_result_)', () => {
  const base = { muc: 2, trang_thai: 'dang_xu_ly' as const };
  it('bắt buộc ghi chú; hẹn/cam kết cần ngày', () => {
    expect(() => ket_qua_rui_ro({ ...base, ket_qua: 'ghi_chu', ghi_chu: ' ' })).toThrow();
    expect(() => ket_qua_rui_ro({ ...base, ket_qua: 'hen_tra', ghi_chu: 'x' })).toThrow();
    const r = ket_qua_rui_ro({
      ...base,
      ket_qua: 'cam_ket_tra',
      ghi_chu: 'x',
      hen_tra: '2026-12-20',
    });
    expect(r.han_buoc).toBe('2026-12-20');
    expect(r.buoc_tiep).toContain('20/12/2026');
  });
  it('"không đạt" mức ≥ 2 đang xử lý lên mức 3, mức 1 thì không', () => {
    expect(ket_qua_rui_ro({ ...base, ket_qua: 'khong_dat', ghi_chu: 'x' }).len_muc_3).toBe(true);
    expect(ket_qua_rui_ro({ ...base, muc: 1, ket_qua: 'khong_dat', ghi_chu: 'x' }).len_muc_3).toBe(
      false,
    );
  });
});

describe('so_tien_bang_chu (numToVi_)', () => {
  it.each([
    [0, 'Không đồng'],
    [1_000, 'Một nghìn đồng'],
    [1_200_000, 'Một triệu hai trăm nghìn đồng'],
    [15, 'Mười lăm đồng'],
    [21, 'Hai mươi mốt đồng'],
    [105, 'Một trăm lẻ năm đồng'],
    [1_000_005, 'Một triệu không trăm lẻ năm đồng'],
    [2_500_000_000, 'Hai tỷ năm trăm triệu đồng'],
    [-1_000, 'Âm một nghìn đồng'],
  ])('%i', (so, chu) => {
    expect(so_tien_bang_chu(so)).toBe(chu);
  });
});
