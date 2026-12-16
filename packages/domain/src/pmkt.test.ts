import { describe, expect, it } from 'vitest';
import { bang_kenh, email_theo_loai_tin, type NguoiNhanTin } from './kenh-gui.js';
import {
  bao_cao_cuoi_nam,
  canh_bao_phan_mem,
  ket_xuat_nam,
  kiem_tai_khoan,
  noi_dung_da_nhan_chung_tu,
  o_pmkt,
  tong_nam,
  tong_nhan_vien,
  uu_tien_o,
  type ViecPmkt,
} from './pmkt.js';

const HOM_NAY = '2026-04-20';
const viec = (them: Partial<ViecPmkt> = {}): ViecPmkt => ({
  trang_thai: 'hoan_thanh',
  han: '2026-04-15',
  tien_do: 1,
  ngay_gui_duyet: '2026-04-10',
  ngay_hoan_thanh: '2026-04-10',
  ngay_duyet: '2026-04-10',
  hanh_dong_cuoi: 'xn',
  nguoi_thuc_hien: 'u1',
  so_lan_tra_lai: 0,
  ...them,
});

describe('ô (khách, tháng)', () => {
  it('đã xác nhận quá 5 ngày chưa khóa thì cảnh báo', () => {
    const o = o_pmkt(viec(), null, HOM_NAY);
    expect(o).toMatchObject({ st: 'done', cho_khoa: true, cho_khoa_qua: true, gui_tre: false });
    expect(o_pmkt(viec(), null, '2026-04-15').cho_khoa_qua).toBe(false);
    expect(uu_tien_o(o)).toBe(2);
  });

  it('tháng đã khóa vẫn đếm trễ theo ngày gửi duyệt, giống nhau ở ba tab', () => {
    const v = viec({ ngay_gui_duyet: '2026-04-18', so_lan_tra_lai: 2 });
    const o = o_pmkt(v, { trang_thai: 'da_khoa', ngay_khoa: '2026-04-19' }, HOM_NAY);
    expect(o).toMatchObject({ st: 'khoa', cho_khoa: false, gui_tre: true });
    expect(tong_nam([{ viec: v, o }], HOM_NAY)).toEqual({ dung: 0, tre: 1, tra_lai: 2, ton: 0 });
    expect(
      tong_nhan_vien([{ nv_phu_trach: 'u2', viec: v, o, so_hoa_don: 7 }], ['u1']),
    ).toMatchObject([{ nhan_vien: 'u1', so_hoa_don: 7, tre: 1, da_khoa: 1, ton: 1, ty_le: 0 }]);
  });
});

it('cuối năm: kết xuất và quyết toán', () => {
  const ck = [{ noi_dung: 'Kết chuyển cuối kỳ', xong: true }];
  expect(ket_xuat_nam({ han: '2027-01-15', checklist: ck }, HOM_NAY)).toBe('done');
  expect(ket_xuat_nam({ han: '2026-01-15', checklist: [] }, HOM_NAY)).toBe('over');
  const p = {
    id: 'b1',
    loai_bc: 'Báo cáo tài chính năm',
    trang_thai: 'nhap',
    han_nop: '2026-03-31',
    ngay_nop_cq: null,
  };
  expect(bao_cao_cuoi_nam([p], 'bctc', HOM_NAY)?.st).toBe('over');
  expect(bao_cao_cuoi_nam([p], 'tndn', HOM_NAY)).toBeNull();
});

describe('phần mềm và phân quyền', () => {
  const du = {
    che_do_kt: 'tt_133',
    tai_khoan: ['111'],
    phan_quyen: ['co', 'co', 'co', 'khong_ap_dung', 'co'],
    ngay_sao_luu: '2026-04-01',
  };

  it('đủ thì không cảnh báo; thiếu, cũ, sắp hết hạn thì có', () => {
    const p = { hom_nay: HOM_NAY, han_ban_quyen: null, tk_sai: [] };
    expect(canh_bao_phan_mem(du, p)).toEqual({ canh_bao: [], so_quyen_thieu: 0 });
    const r = canh_bao_phan_mem(
      { ...du, phan_quyen: ['chua', null, 'co', 'co', 'co'], ngay_sao_luu: '2026-03-01' },
      { ...p, han_ban_quyen: '2026-05-01' },
    );
    expect(r.so_quyen_thieu).toBe(2);
    expect(r.canh_bao).toEqual([
      'Thiếu 2 mục phân quyền',
      'Quá 30 ngày chưa sao lưu',
      'Bản quyền còn 11 ngày',
    ]);
    expect(canh_bao_phan_mem(null, p).canh_bao).toEqual(['Chưa khai báo phần mềm']);
  });

  it('tài khoản phải thuộc hệ thống, chi tiết phải thuộc tài khoản đang dùng', () => {
    const dm = new Set(['111', '112', '131']);
    const x = { tai_khoan: ['131', '111', '111'], tk_doi_chieu: ['111'], tk_chi_tiet: {} };
    expect(kiem_tai_khoan(x, dm).tai_khoan).toEqual(['111', '131']);
    expect(() => kiem_tai_khoan(x, null)).toThrow(/chế độ kế toán/);
    expect(() => kiem_tai_khoan({ ...x, tai_khoan: ['999'] }, dm)).toThrow(/999/);
    expect(() => kiem_tai_khoan({ ...x, tk_chi_tiet: { '6421': 'Lương' } }, dm)).toThrow(/6421/);
    expect(kiem_tai_khoan({ ...x, tk_chi_tiet: { '1311': ' Khách A ' } }, dm).tk_chi_tiet).toEqual({
      '1311': 'Khách A',
    });
  });
});

describe('báo khách đã nhận chứng từ', () => {
  const nguoi = (them: Partial<NguoiNhanTin>): NguoiNhanTin => ({
    id: 'l',
    ho_ten: 'A',
    email: 'a@vidu.test',
    sdt: null,
    zalo_uid: null,
    zalo_tuong_tac_cuoi: null,
    zalo_uu_tien_email: false,
    chuc_danh: null,
    chinh: false,
    vai_tro: '',
    kenh_tin: '',
    loai_tin: [],
    nhan_thong_bao: false,
    ...them,
  });
  const bang = bang_kenh(null);

  it('gửi kế toán; chỉ Zalo thì không gửi; không có email thì dùng email hồ sơ', () => {
    const kt = nguoi({ id: 'kt', vai_tro: 'Kế toán', email: 'KT@vidu.test' });
    const gd = nguoi({ id: 'gd', vai_tro: 'Giám đốc', chinh: true });
    expect(email_theo_loai_tin([gd, kt], 'chungTu', bang, 'dn@vidu.test').den).toEqual([
      'kt@vidu.test',
    ]);
    const zalo = { ...kt, kenh_tin: 'Chỉ Zalo' };
    expect(email_theo_loai_tin([gd, zalo], 'chungTu', bang, 'dn@vidu.test')).toEqual({
      den: [],
      chi_zalo: true,
    });
    expect(
      email_theo_loai_tin([{ ...kt, email: null }], 'chungTu', bang, 'dn@vidu.test').den,
    ).toEqual(['dn@vidu.test']);
  });

  it('nội dung liệt kê loại, không trùng', () => {
    const t = noi_dung_da_nhan_chung_tu('2026-03', ['Sao kê', 'Sao kê', 'Hóa đơn']);
    expect(t.tieu_de).toBe('DNL đã nhận chứng từ kỳ 03/2026');
    expect(t.noi_dung).toContain('Sao kê, Hóa đơn.');
  });
});
