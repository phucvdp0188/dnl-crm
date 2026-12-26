import { bao_cao_lai_lo } from './lai-lo.js';
import { describe, expect, it } from 'vitest';
import { thang_ghi_nhan } from './lai-lo.js';
import {
  chuan_doi_tuong,
  chuan_khoan_muc,
  chuan_ly_do,
  quyen_tren_phieu,
  la_phieu_lien_quan_luong,
} from './thu-chi.js';

describe('quyen_tren_phieu', () => {
  it.each([
    [null, false, 'du', true, false],
    ['don_hang', true, 'tien', true, true],
    ['cong_no', false, 'tien', true, true],
    ['hoa_hong_ncc', true, 'ghi_chu', true, true],
    ['hoa_hong_ncc', false, 'ghi_chu', false, false],
    ['de_xuat', false, 'ghi_chu', false, false],
    ['kpi', false, 'ghi_chu', false, false],
    ['hoa_hong_ngt', false, 'ghi_chu', false, false],
    ['doi_tac', false, 'du', false, false],
  ] as const)('%s (đơn %s)', (nguon, co_don, muc_sua, duoc_huy, can_ly_do) => {
    expect(quyen_tren_phieu(nguon, co_don)).toEqual({ muc_sua, duoc_huy, can_ly_do });
  });
});

describe('kiểm phiếu khác', () => {
  it('để trống đối tượng là "khac", giữ tên', () => {
    expect(chuan_doi_tuong({ ten_doi_tuong: ' Chủ nhà ' })).toEqual({
      doi_tuong: 'khac',
      ma_doi_tuong: null,
      ten_doi_tuong: 'Chủ nhà',
    });
  });

  it('đối tượng khác "khac" bắt buộc có mã', () => {
    expect(() => chuan_doi_tuong({ doi_tuong: 'nhan_vien' })).toThrow('Chọn đối tượng');
  });

  it('không tự đặt khoản mục hoa hồng NCC, phiếu vốn có thì giữ', () => {
    expect(() => chuan_khoan_muc('Hoa hồng giới thiệu')).toThrow('phiếu nhận hoa hồng');
    expect(chuan_khoan_muc('Hoa hồng giới thiệu', 'Hoa hồng giới thiệu')).toBe(
      'Hoa hồng giới thiệu',
    );
    expect(chuan_khoan_muc('  ')).toBeNull();
    expect(chuan_khoan_muc('a'.repeat(100))).toHaveLength(80);
  });

  it('lý do bắt buộc', () => {
    expect(() => chuan_ly_do('  ')).toThrow('Ghi lý do');
  });
});

describe('thang_ghi_nhan', () => {
  it('chia kỳ thành tháng', () => {
    expect(thang_ghi_nhan('2026-Q2')).toEqual(['2026-04', '2026-05', '2026-06']);
    expect(thang_ghi_nhan('2026')).toHaveLength(12);
    expect(thang_ghi_nhan('2026-05-09')).toEqual(['2026-05']);
    expect(thang_ghi_nhan('sai')).toEqual([]);
  });
});

describe('lãi lỗ: phiếu của đề xuất', () => {
  it('nhân viên nộp lại tạm ứng thừa thì giảm chi phí, không thành doanh thu', () => {
    const phieu = (loai: 'thu' | 'chi', so_tien: number, khoan_muc: string | null) => ({
      ngay: '2026-12-10',
      loai,
      so_tien,
      khoan_muc,
      doi_tuong: 'nhan_vien',
      ghi_chu: null,
      co_don: false,
      co_phan_bo: false,
      co_khach: false,
      nguon_cu: 'de_xuat',
      la_chi_hoa_hong: false,
    });
    const r = bao_cao_lai_lo({
      tu: '2026-12',
      den: '2026-12',
      hom_nay: '2026-12-25',
      cong_no: [],
      dong_don: [],
      phieu: [phieu('chi', 1000, null), phieu('thu', 400, 'Hoàn ứng')],
    });
    expect(r.doanh_thu).toEqual([]);
    expect(r.chi_phi.map((d) => [d.ten, d.tong])).toEqual([['Đề xuất nội bộ', 600]]);
    expect(r.tong).toMatchObject({ dt: 0, cp: 600, ln: -600, thu: 400, chi: 1000 });
  });
});

describe('phiếu có thể lộ lương', () => {
  const p = { co_chung_tu: false, la_nhan_vien: false, khoan_muc: '', ghi_chu: '' };

  it('đối tượng là nhân viên, hoặc khoản mục, ghi chú về lương (không phân biệt dấu)', () => {
    expect(la_phieu_lien_quan_luong({ ...p, la_nhan_vien: true })).toBe(true);
    expect(la_phieu_lien_quan_luong({ ...p, khoan_muc: 'Lương & phụ cấp' })).toBe(true);
    for (const ghi_chu of ['tra luong T9', 'Thưởng Tết', 'THÙ LAO cộng tác viên', 'Đóng BHXH']) {
      expect(la_phieu_lien_quan_luong({ ...p, ghi_chu }), ghi_chu).toBe(true);
    }
  });

  it('phiếu khác, và phiếu có chứng từ gốc, không nhận', () => {
    expect(la_phieu_lien_quan_luong({ ...p, khoan_muc: 'Thuê văn phòng' })).toBe(false);
    expect(la_phieu_lien_quan_luong({ ...p, co_chung_tu: true, la_nhan_vien: true })).toBe(false);
  });
});
