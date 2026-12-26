import { describe, expect, it } from 'vitest';
import { khoang_hieu_suat } from './hieu-suat.js';
import {
  chi_luong,
  chot_nguoi_nay,
  doi_muc_thuong,
  duoc_xem_nhom,
  duoc_xem_phieu,
  kiem_chot_thang,
  kiem_dieu_chinh,
  kiem_mo_chot,
  kiem_xac_nhan,
  thong_bao_chot,
  type BangDaChot,
  type NguoiThaoTacKpi,
} from './kpi-chot.js';

const nguoi = (o: Partial<NguoiThaoTacKpi> = {}): NguoiThaoTacKpi => ({
  id: 'u1',
  la_admin: false,
  kpi_xem: false,
  kpi_chot: false,
  cai_dat: false,
  pham_vi: new Set(['u1', 'u2']),
  ...o,
});
const admin = nguoi({ id: 'a', la_admin: true, pham_vi: new Set() });
const truong = nguoi({ kpi_chot: true });
const HOM_NAY = '2027-01-15';

describe('quyền xem phiếu', () => {
  it('nhân viên chỉ xem của mình', () => {
    expect(duoc_xem_phieu(nguoi(), 'u1')).toBe(true);
    expect(duoc_xem_phieu(nguoi(), 'u2')).toBe(false);
    expect(duoc_xem_nhom(nguoi())).toBe(false);
  });

  it('có quyền xem hoặc chốt thì xem được người trong phạm vi', () => {
    for (const u of [nguoi({ kpi_xem: true }), truong]) {
      expect(duoc_xem_phieu(u, 'u2')).toBe(true);
      expect(duoc_xem_phieu(u, 'u3')).toBe(false);
      expect(duoc_xem_nhom(u)).toBe(true);
    }
    expect(duoc_xem_phieu(admin, 'u3')).toBe(true);
  });
});

describe('chốt', () => {
  const p = { ky: '2026-12', hom_nay: HOM_NAY, loai: 'phap_ly' as const };

  it('cần quyền, tháng hợp lệ và đã kết thúc', () => {
    expect(() => kiem_chot_thang(nguoi(), p)).toThrow('Bạn không có quyền chốt bảng KPI.');
    expect(() => kiem_chot_thang(nguoi(), { ...p, loai: 'ke_toan' })).toThrow(
      'Bạn không có quyền chốt KPI.',
    );
    expect(() => kiem_chot_thang(truong, { ...p, ky: '12/2026' })).toThrow('Chọn tháng cần chốt.');
    expect(() => kiem_chot_thang(truong, { ...p, ky: '2027-01' })).toThrow(
      'Chỉ chốt tháng đã kết thúc (tháng 2027-01 chưa hết).',
    );
    expect(() => kiem_chot_thang(truong, p)).not.toThrow();
  });

  it('chỉ bảng pháp lý / 3P cho phép chốt tháng chưa hết', () => {
    const q = { ...p, ky: '2027-01', cho_thang_nay: true };
    expect(() => kiem_chot_thang(truong, q)).not.toThrow();
    expect(() => kiem_chot_thang(truong, { ...q, loai: 'ke_toan' })).toThrow(
      'Chỉ chốt tháng đã kết thúc.',
    );
  });

  it('bỏ qua người ngoài phạm vi và chính mình (trừ Admin)', () => {
    const q = { loai: 'phap_ly' as const, da_chot: null, ca_nhom: true };
    expect(chot_nguoi_nay(truong, { ...q, nguoi: 'u2' })).toBe(true);
    expect(chot_nguoi_nay(truong, { ...q, nguoi: 'u3' })).toBe(false);
    expect(chot_nguoi_nay(truong, { ...q, nguoi: 'u1' })).toBe(false);
    expect(chot_nguoi_nay(admin, { ...q, nguoi: 'a' })).toBe(true);
  });

  it('bảng đã chốt: tính lại chỉ khi chưa xác nhận hoặc yêu cầu tính lại', () => {
    const q = { nguoi: 'u2', loai: 'phap_ly' as const, ca_nhom: true };
    expect(chot_nguoi_nay(truong, { ...q, da_chot: 'da_chot' })).toBe(true);
    expect(chot_nguoi_nay(truong, { ...q, da_chot: 'nv_xac_nhan' })).toBe(false);
    expect(chot_nguoi_nay(truong, { ...q, da_chot: 'nv_xac_nhan', tinh_lai: true })).toBe(true);
  });

  it('bảng kế toán: chốt cả nhóm không đè, chốt riêng thì tính lại', () => {
    const q = { nguoi: 'u2', loai: 'ke_toan' as const, da_chot: 'da_chot' as const };
    expect(chot_nguoi_nay(truong, { ...q, ca_nhom: true })).toBe(false);
    expect(chot_nguoi_nay(truong, { ...q, ca_nhom: false })).toBe(true);
  });

  it('thông báo cho nhân viên', () => {
    expect(thong_bao_chot('2026-12', 9073022)).toEqual({
      tieu_de: 'Bảng KPI & thù lao tháng 12/2026 đã chốt',
      noi_dung: 'Thực lĩnh 9.073.022 đ. Vào mục KPI & thù lao để xem và xác nhận.',
    });
  });
});

describe('điều chỉnh', () => {
  const p = {
    nguoi: 'u2',
    ky: '2026-12',
    da_chot: 'da_chot' as const,
    luc: '2027-01-15 08:00:00',
    dong: [
      { ten: '  Thưởng nóng ', so_tien: '500.000 đ', dot: 1, ly_do: ' vì ' },
      { ten: 'Phạt', so_tien: '-200000', dot: '2' },
      { ten: '', so_tien: 100 },
      { ten: 'Không tiền', so_tien: 'abc' },
      { so_tien: 5 },
    ],
  };

  it('làm sạch danh sách', () => {
    expect(kiem_dieu_chinh(truong, p)).toEqual([
      { ten: 'Thưởng nóng', so_tien: 500000, dot: 1, ly_do: 'vì', boi: 'u1', luc: p.luc },
      { ten: 'Phạt', so_tien: -200000, dot: 2, ly_do: '', boi: 'u1', luc: p.luc },
    ]);
  });

  it('chặn khi thiếu quyền, sai người, chưa chốt, đã xác nhận', () => {
    expect(() => kiem_dieu_chinh(nguoi(), p)).toThrow('Bạn không có quyền điều chỉnh bảng KPI.');
    expect(() => kiem_dieu_chinh(truong, { ...p, ky: '' })).toThrow('Thiếu tháng hoặc nhân viên.');
    expect(() => kiem_dieu_chinh(truong, { ...p, nguoi: 'u3' })).toThrow(
      'Thiếu tháng hoặc nhân viên.',
    );
    expect(() => kiem_dieu_chinh(truong, { ...p, da_chot: null })).toThrow('Hãy chốt tháng trước');
    expect(() => kiem_dieu_chinh(truong, { ...p, da_chot: 'da_chi_du' })).toThrow('không sửa được');
  });
});

describe('mở chốt và xác nhận', () => {
  it('chỉ Admin, bảng đã chốt và chưa chi', () => {
    const p = { da_chot: 'da_chot' as const, phieu_chi: [null, null] };
    expect(() => kiem_mo_chot(truong, p)).toThrow('Chỉ Admin mở lại bảng đã chốt.');
    expect(() => kiem_mo_chot(admin, { ...p, da_chot: null })).toThrow('Bảng chưa chốt.');
    expect(() => kiem_mo_chot(admin, { ...p, phieu_chi: ['PC1', 'PC2'] })).toThrow(
      'Bảng đã chi tiền (PC1, PC2), không mở lại được.',
    );
    expect(() => kiem_mo_chot(admin, p)).not.toThrow();
  });

  it('nhân viên xác nhận bảng của mình một lần', () => {
    expect(kiem_xac_nhan(nguoi(), { nguoi: 'u1', da_chot: 'da_chot' })).toBe('nv_xac_nhan');
    for (const p of [
      { nguoi: 'u2', da_chot: 'da_chot' as const },
      { nguoi: 'u1', da_chot: 'nv_xac_nhan' as const },
      { nguoi: 'u1', da_chot: null },
    ]) {
      expect(() => kiem_xac_nhan(nguoi(), p)).toThrow('chưa chốt hoặc đã xác nhận');
    }
  });
});

describe('chi lương hai đợt', () => {
  const bang: BangDaChot = {
    trang_thai: 'nv_xac_nhan',
    dot1: 5000000,
    dot2: 1000000,
    phieu_chi_1: null,
    phieu_chi_2: null,
  };
  const p = { bang, dot: 1, ky: '2026-12', ten_nguoi: 'Nhân viên 004' };

  it('đợt 1 rồi đợt 2', () => {
    expect(chi_luong(truong, p)).toEqual({
      dot: 1,
      so_tien: 5000000,
      ghi_phieu: true,
      trang_thai: 'da_chi_dot_1',
      dien_giai: 'Chi lương & thù lao đợt 1 tháng 2026-12 – Nhân viên 004',
    });
    const sau = { ...bang, phieu_chi_1: 'PC1', trang_thai: 'da_chi_dot_1' as const };
    expect(chi_luong(truong, { ...p, bang: sau, dot: 2 }).trang_thai).toBe('da_chi_du');
  });

  it('chi đợt 2 trước thì giữ trạng thái; đợt không có tiền coi như xong', () => {
    expect(chi_luong(truong, { ...p, dot: 2 }).trang_thai).toBe('nv_xac_nhan');
    const mot_dot = { ...bang, dot2: 0 };
    expect(chi_luong(truong, { ...p, bang: mot_dot }).trang_thai).toBe('da_chi_du');
  });

  it('số tiền 0 hoặc âm, hay không ghi sổ quỹ: không lập phiếu', () => {
    const am = chi_luong(truong, { ...p, bang: { ...bang, dot1: -100 } });
    expect(am.ghi_phieu).toBe(false);
    expect(chi_luong(truong, { ...p, ghi_so_quy: false }).ghi_phieu).toBe(false);
  });

  it('chặn thiếu quyền, chưa chốt, chi trùng', () => {
    expect(() => chi_luong(nguoi(), p)).toThrow('Bạn không có quyền xác nhận chi lương.');
    expect(() => chi_luong(truong, { ...p, bang: null })).toThrow('Chưa chốt bảng tháng này.');
    expect(() => chi_luong(truong, { ...p, bang: { ...bang, phieu_chi_1: 'PC1' } })).toThrow(
      'Đợt 1 đã chi (PC1).',
    );
  });
});

describe('mức thưởng riêng', () => {
  const lich_su = [
    { nguoi: 'u2', tu: '2026-11', muc: 3000000 },
    { nguoi: 'u3', tu: '2026-11', muc: 1 },
  ];
  const cd = nguoi({ cai_dat: true });
  const p = { nguoi: 'u2', tu: '2027-01', muc: '4.000.000', lich_su, thang_da_chot: ['2026-12'] };

  it('thêm, thay và bỏ mức từ một tháng', () => {
    expect(doi_muc_thuong(cd, p)).toEqual([
      { nguoi: 'u2', tu: '2026-11', muc: 3000000 },
      { nguoi: 'u2', tu: '2027-01', muc: 4000000 },
    ]);
    expect(doi_muc_thuong(cd, { ...p, tu: '2026-11', muc: '', thang_da_chot: [] })).toEqual([]);
    expect(doi_muc_thuong(cd, { ...p, muc: 'x', lich_su: [] })).toEqual([
      { nguoi: 'u2', tu: '2027-01', muc: 0 },
    ]);
  });

  it('không tự đặt hay bỏ mức của mình, trừ Admin', () => {
    const minh = { ...p, nguoi: 'u1', thang_da_chot: [] };
    expect(() => doi_muc_thuong(cd, minh)).toThrow('của chính mình');
    expect(() => doi_muc_thuong(cd, { ...minh, muc: '' })).toThrow('của chính mình');
    expect(doi_muc_thuong({ ...cd, la_admin: true }, minh)).toContainEqual({
      nguoi: 'u1',
      tu: '2027-01',
      muc: 4000000,
    });
  });

  it('chặn thiếu quyền, sai tháng, tháng đã chốt', () => {
    expect(() => doi_muc_thuong(nguoi(), p)).toThrow('quyền đổi mức thưởng');
    expect(() => doi_muc_thuong(cd, { ...p, tu: '' })).toThrow('Chọn tháng áp dụng.');
    expect(() => doi_muc_thuong(cd, { ...p, tu: '2026-11' })).toThrow('Tháng 2026-12 đã chốt KPI');
  });
});

describe('kỳ của màn Hiệu suất (`bs_range_`)', () => {
  it.each([
    [undefined, '2027-01-15', '2027-01-01', '2027-01-31'],
    ['m1', '2027-01-15', '2026-12-01', '2026-12-31'],
    ['m1', '2027-03-15', '2027-02-01', '2027-02-28'],
    ['q0', '2027-05-15', '2027-04-01', '2027-06-30'],
    ['q1', '2027-02-15', '2026-10-01', '2026-12-31'],
    ['q1', '2027-05-15', '2027-01-01', '2027-03-31'],
    ['y0', '2027-05-15', '2027-01-01', '2027-12-31'],
    ['y1', '2027-05-15', '2026-01-01', '2026-12-31'],
    ['y3', '2027-05-15', '2025-01-01', '2027-05-15'],
    ['y5', '2027-05-15', '2023-01-01', '2027-05-15'],
    ['c', '2027-05-15', '2027-05-01', '2027-05-15'],
    ['la', '2027-05-15', '2027-05-01', '2027-05-15'],
  ])('%s tại %s', (ky, hom_nay, tu, den) => {
    expect(khoang_hieu_suat(ky, hom_nay)).toEqual({ tu, den });
  });
});
