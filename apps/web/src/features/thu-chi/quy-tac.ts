/** Quy tắc thuần của form sổ thu chi và bảng lãi lỗ. Quyền sửa, hủy do API quyết (`muc_sua`, `duoc_huy`). */
import { hoacNull, phanTichTien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

export type DoiTuong = NonNullable<S['CashEntryCreate']['doi_tuong']>;
export type MucSua = NonNullable<S['CashEntry']['muc_sua']>;

export interface NhapPhieuTc {
  loai: 'thu' | 'chi';
  so_tien: string;
  ngay: string;
  hinh_thuc: 'chuyen_khoan' | 'tien_mat';
  doi_tuong: DoiTuong;
  ma_doi_tuong: string;
  ten_doi_tuong: string;
  khoan_muc: string;
  ghi_chu: string;
}

export const PHIEU_MOI: NhapPhieuTc = {
  loai: 'chi',
  so_tien: '',
  ngay: '',
  hinh_thuc: 'chuyen_khoan',
  doi_tuong: 'khac',
  ma_doi_tuong: '',
  ten_doi_tuong: '',
  khoan_muc: '',
  ghi_chu: '',
};

export const nhapTuPhieu = (p: S['CashEntry']): NhapPhieuTc => ({
  loai: p.loai,
  so_tien: String(p.so_tien),
  ngay: p.ngay_tt ?? '',
  hinh_thuc: p.hinh_thuc ?? 'chuyen_khoan',
  doi_tuong: p.doi_tuong,
  ma_doi_tuong: p.ma_doi_tuong ?? '',
  // Chỉ đối tượng "Khác" có tên gõ tay; loại khác API tra tên theo mã.
  ten_doi_tuong: p.doi_tuong === 'khac' ? (p.ten_doi_tuong ?? '') : '',
  khoan_muc: p.khoan_muc ?? '',
  ghi_chu: p.ghi_chu ?? '',
});

const soTien = (s: string) => {
  const r = phanTichTien(s);
  return r.loi ? null : r.gia_tri;
};

export function kiemPhieu(v: NhapPhieuTc, homNay: string): string | null {
  const t = soTien(v.so_tien);
  if (!t) return 'Số tiền phải là số nguyên lớn hơn 0 (VND).';
  if (v.ngay > homNay) return 'Ngày phiếu không được ở tương lai.';
  if (v.doi_tuong !== 'khac' && !v.ma_doi_tuong) {
    return 'Chọn đối tượng, hoặc để loại đối tượng là "Khác".';
  }
  return null;
}

const doiTuong = (v: NhapPhieuTc) => ({
  doi_tuong: v.doi_tuong,
  ma_doi_tuong: v.doi_tuong === 'khac' ? null : v.ma_doi_tuong,
  ten_doi_tuong: v.doi_tuong === 'khac' ? hoacNull(v.ten_doi_tuong) : null,
});

export const thanhTao = (v: NhapPhieuTc): S['CashEntryCreate'] => ({
  loai: v.loai,
  so_tien: soTien(v.so_tien) ?? 0,
  ngay: v.ngay || null,
  hinh_thuc: v.hinh_thuc,
  ...doiTuong(v),
  khoan_muc: hoacNull(v.khoan_muc),
  ghi_chu: hoacNull(v.ghi_chu),
});

/** Thân PATCH: chỉ trường đã đổi so với bản gốc, và chỉ trường mức sửa cho phép. */
export function thanhSua(
  v: NhapPhieuTc,
  goc: NhapPhieuTc,
  muc: MucSua,
  lyDo: string,
): S['CashEntryUpdate'] {
  const d = thayDoi(v, goc);
  const body: S['CashEntryUpdate'] = {};
  if (d.hinh_thuc !== undefined) body.hinh_thuc = d.hinh_thuc;
  if (d.khoan_muc !== undefined) body.khoan_muc = hoacNull(v.khoan_muc);
  if (d.ghi_chu !== undefined) body.ghi_chu = hoacNull(v.ghi_chu);
  if (muc === 'ghi_chu') return body;
  if (d.so_tien !== undefined && soTien(v.so_tien) !== soTien(goc.so_tien)) {
    body.so_tien = soTien(v.so_tien) ?? 0;
  }
  if (d.ngay !== undefined && v.ngay) body.ngay = v.ngay;
  if (muc === 'tien') {
    if (lyDo.trim() && (body.so_tien !== undefined || body.ngay !== undefined)) {
      body.ly_do = lyDo.trim();
    }
    return body;
  }
  if (d.loai !== undefined) body.loai = d.loai;
  if (d.doi_tuong !== undefined || d.ma_doi_tuong !== undefined || d.ten_doi_tuong !== undefined) {
    Object.assign(body, doiTuong(v));
  }
  return body;
}

/** Đổi số tiền hoặc ngày của phiếu gắn đơn, công nợ thì phải ghi lý do. */
export const thieuLyDo = (body: S['CashEntryUpdate'], canLyDo: boolean): boolean =>
  canLyDo && (body.so_tien !== undefined || body.ngay !== undefined) && !body.ly_do;

/** `yyyy-MM` → `MM/yyyy`. */
export const thangNam = (k: string) => `${k.slice(5, 7)}/${k.slice(0, 4)}`;

export const kyBaoCao = (d: { thang: string[] }) =>
  d.thang.length > 1
    ? `${thangNam(d.thang[0]!)} – ${thangNam(d.thang.at(-1)!)}`
    : thangNam(d.thang[0]!);

export interface DongSoSanh {
  id: string;
  ten: string;
  ky: number;
  so_sanh: number;
  /** Dòng tổng. */
  dam?: boolean;
}

const tongDong = (d: S['ProfitLoss'], khoa: keyof S['ProfitLossTotals'], ten: string) => ({
  id: khoa,
  ten,
  ky: d.tong[khoa],
  so_sanh: d.tong_so_sanh[khoa],
  dam: true,
});

const dongMuc = (tien_to: string, ds: S['ProfitLossLine'][]): DongSoSanh[] =>
  ds.map((l) => ({ id: `${tien_to}-${l.ten}`, ten: l.ten, ky: l.tong, so_sanh: l.so_sanh }));

export function bangKetQua(d: S['ProfitLoss']) {
  return {
    doanh_thu: [...dongMuc('dt', d.doanh_thu), tongDong(d, 'dt', 'Tổng doanh thu')],
    chi_phi: [...dongMuc('cp', d.chi_phi), tongDong(d, 'cp', 'Tổng chi phí')],
    ket_qua: [
      tongDong(d, 'dt', 'Doanh thu'),
      tongDong(d, 'giam', 'Giảm trừ'),
      tongDong(d, 'thuan', 'Doanh thu thuần'),
      tongDong(d, 'gv', 'Giá vốn'),
      tongDong(d, 'gop', 'Lãi gộp'),
      tongDong(d, 'cp', 'Chi phí'),
      tongDong(d, 'ln', 'Lãi (lỗ)'),
    ].map((r) => ({ ...r, dam: r.id === 'thuan' || r.id === 'ln' })) as DongSoSanh[],
    dong_tien: [
      tongDong(d, 'thu', 'Tiền thu trong sổ'),
      tongDong(d, 'chi', 'Tiền chi trong sổ'),
    ].map((r) => ({ ...r, dam: false })) as DongSoSanh[],
  };
}
