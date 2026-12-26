import { describe, expect, it } from 'vitest';
import type { NguoiThaoTacKpi } from './kpi-chot.js';
import { CAU_HINH_3P_MAC_DINH } from './luong-3p.js';
import { co_phan_luong, nguoi_nhan_ho_so, tien_duoc_xem } from './quyen-the-kpi.js';
import {
  DON_GIA_CONG_DOAN_MAC_DINH,
  type DuLieuThuLao,
  type ViecKpi,
} from './thu-lao-cong-doan.js';

type DuAn = DuLieuThuLao['du_an'][number];

const du_an = (o: Partial<DuAn> = {}): DuAn => ({
  code: 'DA1',
  ten: 'Hồ sơ thử',
  mo_ta: null,
  loai_da: null,
  ma_kh: null,
  ma_don: null,
  ma_bg: null,
  dong_don: null,
  gia_tri: null,
  trang_thai: 'dang_thuc_hien',
  ngay_ket_thuc: null,
  han_hoan_thanh: null,
  ngay_bat_dau: '2027-01-05',
  ngay_tao: '2027-01-05',
  ngay_nhan_hs: null,
  ngay_thu_du: null,
  quan_ly: 'QL_DA',
  thanh_vien: [],
  nv_phap_ly_kh: null,
  phu_trach_hs: 'CHU',
  khong_tinh_kpi: false,
  nhom_hs: 'Thành lập mới',
  nhom_p3: null,
  thanh_vien_ph: null,
  so_loi: null,
  nguoi_chot: null,
  chia_p3: null,
  ...o,
});

const viec = (o: Partial<ViecKpi>): ViecKpi => ({
  code: 'CV1',
  ma_du_an: 'DA1',
  tieu_de: 'Việc',
  cong_doan_kpi: null,
  trang_thai: 'dang_thuc_hien',
  ngay_hoan_thanh: null,
  nguoi_thuc_hien: null,
  bat_dau: null,
  ngay_tao: '2027-01-05',
  bao_cao_dkkd: false,
  ...o,
});

const dl = (d: DuAn, ds: ViecKpi[] = []): DuLieuThuLao => ({
  hom_nay: '2027-01-15',
  nguoi: [],
  che_do: [],
  du_an: [d],
  viec: ds,
  don: [],
  dong_don: [],
  phieu: [],
  dich_vu: {},
  bao_gia: [],
  chot: [],
});

const co = (d: DuAn, nguoi: string, ds: ViecKpi[] = []) =>
  co_phan_luong(dl(d, ds), DON_GIA_CONG_DOAN_MAC_DINH, CAU_HINH_3P_MAC_DINH, 'DA1', nguoi);

describe('người có phần trên dự án', () => {
  it('phụ trách, phối hợp, người chốt, người được chia', () => {
    const d = du_an({ thanh_vien_ph: 'PH', nguoi_chot: 'CHOT', chia_p3: 'CHIA=40; CHU=60' });
    for (const x of ['CHU', 'PH', 'CHOT', 'CHIA']) expect(co(d, x), x).toBe(true);
    expect(co(d, 'NGOAI')).toBe(false);
  });

  it('người được giao bước công đoạn, kể cả chưa xong', () => {
    const ds = [viec({ cong_doan_kpi: '2', nguoi_thuc_hien: 'LAM' })];
    expect(co(du_an(), 'LAM', ds)).toBe(true);
    expect(co(du_an(), 'LAM', [{ ...ds[0]!, trang_thai: 'huy' }])).toBe(false);
  });

  it('quản lý dự án không có phần khi người khác phụ trách; có phần khi là người chính', () => {
    expect(co(du_an(), 'QL_DA')).toBe(false);
    expect(co(du_an({ phu_trach_hs: null }), 'QL_DA')).toBe(true);
  });

  it('dự án không có: không ai có phần', () => {
    expect(
      co_phan_luong(dl(du_an()), DON_GIA_CONG_DOAN_MAC_DINH, CAU_HINH_3P_MAC_DINH, 'DA9', 'CHU'),
    ).toBe(false);
  });
});

describe('số tiền theo người', () => {
  const u: NguoiThaoTacKpi = {
    id: 'TN',
    la_admin: false,
    kpi_xem: true,
    kpi_chot: false,
    cai_dat: false,
    pham_vi: new Set(['TN', 'NV']),
  };

  it('chỉ của mình và người xem được lương', () => {
    expect(tien_duoc_xem(u, 'TN', 5)).toBe(5);
    expect(tien_duoc_xem(u, 'NV', 5)).toBe(5);
    expect(tien_duoc_xem(u, 'KHAC', 5)).toBeNull();
    expect(tien_duoc_xem({ ...u, kpi_xem: false }, 'NV', 5)).toBeNull();
    expect(tien_duoc_xem({ ...u, la_admin: true }, 'KHAC', 5)).toBe(5);
    expect(tien_duoc_xem(u, '', 5)).toBeNull();
  });

  it('người nhận từng khoản: người làm bước, trống thì chủ hồ sơ; up-sell của người lập đơn', () => {
    const buoc = (nguoi: string) => ({ xong: true, ngay: '', nguoi, tu_dong: false, n: 1 });
    expect(
      nguoi_nhan_ho_so({
        chu: 'CHU',
        cong_doan: [buoc('A'), buoc(''), buoc('C')],
        nguoi_lap_don: 'BAN',
      }),
    ).toEqual({ cong_doan: ['A', 'CHU', 'C', 'CHU'], up_sell: 'BAN' });
  });
});
