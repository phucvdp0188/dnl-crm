/** Quy tắc thuần của màn khách: ẩn/hiện trường theo loại khách và thân yêu cầu ghi. */
import { hoacNull, tienHoacNull } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

/** `''` = để trống, `'true'`/`'false'` = Có/Không. */
const tuBool = (v: boolean | null | undefined) =>
  v === true ? 'true' : v === false ? 'false' : '';
const thanhBool = (v: string) => (v === '' ? null : v === 'true');

export function tuKhach(k: S['Customer'] | undefined) {
  return {
    ten_dn: k?.ten_dn ?? '',
    mst: k?.mst ?? '',
    ma_dinh_danh: k?.ma_dinh_danh ?? '',
    loai_kh: k ? (k.loai_kh ?? '') : 'doanh_nghiep',
    loai_hinh: k?.loai_hinh ?? '',
    linh_vuc: k?.linh_vuc ?? '',
    co_xnk: tuBool(k?.co_xnk),
    phu_thu_xnk: k?.phu_thu_xnk?.toString() ?? '',
    thue_vat: k?.thue_vat ?? '',
    ky_ke_khai_thue: k?.ky_ke_khai_thue ?? '',
    co_lao_dong: tuBool(k?.co_lao_dong),
    dong_kpcd: tuBool(k?.dong_kpcd),
    han_nop_bh: k?.han_nop_bh ?? '',
    dia_chi: k?.dia_chi ?? '',
    nguoi_dai_dien: k?.nguoi_dai_dien ?? '',
    chuc_vu_ndd: k?.chuc_vu_ndd ?? '',
    cccd: k?.cccd ?? '',
    ngay_cap_cccd: k?.ngay_cap_cccd ?? '',
    noi_cap_cccd: k?.noi_cap_cccd ?? '',
    ten_dn_du_kien: k?.ten_dn_du_kien ?? '',
    sdt: k?.sdt ?? '',
    email: k?.email ?? '',
    ngay_bat_dau: k?.ngay_bat_dau ?? '',
    tinh_trang: k?.tinh_trang ?? '',
    trang_thai: k?.trang_thai ?? '',
    nguon_khach: k?.nguon_khach ?? '',
    ngt_code: k?.ngt_code ?? '',
    la_doi_tac_gui: k?.la_doi_tac_gui ? 'true' : 'false',
    zns_tu_choi: k?.zns_tu_choi ? 'true' : 'false',
    dau_moi_dt: k?.dau_moi_dt ?? '',
    kh_gui_id: k?.kh_gui_id ?? '',
    lien_he_id: k?.lien_he_id ?? '',
    giay_phep_kd: k?.giay_phep_kd ?? '',
    nv_phu_trach: k?.nv_phu_trach ?? '',
    truong_nhom: k?.truong_nhom ?? '',
    nv_phap_ly: k?.nv_phap_ly ?? '',
    thu_muc_drive: k?.thu_muc_drive ?? '',
    ghi_chu: k?.ghi_chu ?? '',
  };
}

export type NhapKhach = ReturnType<typeof tuKhach>;

export const LA_CO = [
  { ma: 'true', nhan: 'Có' },
  { ma: 'false', nhan: 'Không' },
];

/** Trường không áp dụng cho loại khách đang chọn (hệ cũ `AppSales.html:qKh`). */
export function truongAn(
  v: Pick<NhapKhach, 'loai_kh' | 'co_xnk' | 'co_lao_dong' | 'la_doi_tac_gui'>,
): Set<keyof NhapKhach> {
  const loai = v.loai_kh || 'doanh_nghiep';
  const an: (keyof NhapKhach)[] = [];
  if (loai !== 'ca_nhan') an.push('cccd', 'ngay_cap_cccd', 'noi_cap_cccd', 'ten_dn_du_kien');
  if (loai !== 'doanh_nghiep') an.push('chuc_vu_ndd');
  if (v.co_xnk !== 'true') an.push('phu_thu_xnk');
  if (v.co_lao_dong === 'false') an.push('dong_kpcd', 'han_nop_bh');
  if (v.la_doi_tac_gui !== 'true') an.push('dau_moi_dt');
  return new Set(an);
}

export function nhanTheoLoai(loai: string) {
  if (loai === 'ca_nhan') {
    return { ten: 'Họ và tên khách', dia_chi: 'Địa chỉ thường trú', dai_dien: 'Người liên hệ' };
  }
  if (loai === 'ho_kinh_doanh') {
    return { ten: 'Tên hộ kinh doanh', dia_chi: 'Địa chỉ kinh doanh', dai_dien: 'Chủ hộ' };
  }
  return { ten: 'Tên doanh nghiệp / khách', dia_chi: 'Địa chỉ', dai_dien: 'Người đại diện' };
}

export function thanhBody(v: NhapKhach): S['CustomerInput'] {
  const chu = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, hoacNull(x)]));
  return {
    ...chu,
    co_xnk: thanhBool(v.co_xnk),
    co_lao_dong: thanhBool(v.co_lao_dong),
    dong_kpcd: thanhBool(v.dong_kpcd),
    la_doi_tac_gui: v.la_doi_tac_gui === 'true',
    zns_tu_choi: v.zns_tu_choi === 'true',
    phu_thu_xnk: v.phu_thu_xnk.trim() ? Number(v.phu_thu_xnk) : null,
  } as S['CustomerInput'];
}

function boTruongAn(body: object, v: NhapKhach): S['CustomerInput'] {
  const an: Set<string> = truongAn(v);
  return Object.fromEntries(Object.entries(body).filter(([k]) => !an.has(k)));
}

/** Tạo mới: không gửi trường trống (máy chủ tự điền mặc định) và trường đang ẩn. */
export const bodyTao = (v: NhapKhach): S['CustomerInput'] =>
  boTruongAn(Object.fromEntries(Object.entries(thanhBody(v)).filter(([, x]) => x !== null)), v);

/** Sửa: chỉ trường đã đổi; trường đang ẩn không gửi nên dữ liệu cũ được giữ. */
export function bodySua(v: NhapKhach, goc: NhapKhach): S['CustomerInput'] {
  // Đầu mối chính đổi ở thẻ người liên hệ, không đổi từ form sửa.
  const doi: S['CustomerInput'] = thayDoi(thanhBody(v), thanhBody(goc));
  delete doi.lien_he_id;
  return boTruongAn(doi, v);
}

// ── Dịch vụ của khách ───────────────────────────────────────────────────────

export type DongDichVu = S['Customer360']['dich_vu'][number];

export function tuDichVu(d: DongDichVu | undefined) {
  return {
    ma_dv: d?.ma_dv ?? '',
    muc_phi_rieng: d?.muc_phi_rieng?.toString() ?? '',
    giam_gia: d?.giam_gia ?? '',
    ky_thu_phi: d?.ky_thu_phi ?? '',
    tu_ngay: d?.tu_ngay ?? '',
    den_ngay: d?.den_ngay ?? '',
    trang_thai: d ? (d.trang_thai ?? '') : 'dang_dung',
    han_thu_ngay: d?.han_thu_ngay?.toString() ?? '',
    ghi_chu: d?.ghi_chu ?? '',
  };
}

export type NhapDichVu = ReturnType<typeof tuDichVu>;

/** Trường cần `KH_PHI`. */
export const TRUONG_GIA = ['muc_phi_rieng', 'giam_gia', 'ky_thu_phi'] as const;

export function thanhBodyDv(v: NhapDichVu): S['CustomerServiceUpdate'] {
  return {
    muc_phi_rieng: tienHoacNull(v.muc_phi_rieng),
    giam_gia: hoacNull(v.giam_gia),
    ky_thu_phi: (v.ky_thu_phi || null) as S['CustomerServiceUpdate']['ky_thu_phi'],
    tu_ngay: v.tu_ngay || null,
    den_ngay: v.den_ngay || null,
    trang_thai: (v.trang_thai || null) as S['CustomerServiceUpdate']['trang_thai'],
    han_thu_ngay: v.han_thu_ngay ? Number(v.han_thu_ngay) : null,
    ghi_chu: hoacNull(v.ghi_chu),
  };
}

function boGia<T extends object>(body: T, coKhPhi: boolean): T {
  if (coKhPhi) return body;
  const gia: readonly string[] = TRUONG_GIA;
  return Object.fromEntries(Object.entries(body).filter(([k]) => !gia.includes(k))) as T;
}

export function bodyThemDv(v: NhapDichVu, coKhPhi: boolean): S['CustomerServiceCreate'] {
  const co = Object.fromEntries(Object.entries(thanhBodyDv(v)).filter(([, x]) => x !== null));
  return { ...boGia(co, coKhPhi), ma_dv: v.ma_dv };
}

export function bodySuaDv(
  v: NhapDichVu,
  goc: NhapDichVu,
  coKhPhi: boolean,
): S['CustomerServiceUpdate'] {
  return boGia(thayDoi(thanhBodyDv(v), thanhBodyDv(goc)), coKhPhi);
}

/** Kết thúc hôm nay; giữ ngày kết thúc đã qua, và không đặt trước ngày bắt đầu. */
export function bodyKetThuc(
  d: Pick<DongDichVu, 'tu_ngay' | 'den_ngay'>,
  homNay: string,
): S['CustomerServiceUpdate'] {
  if (d.den_ngay && d.den_ngay <= homNay) return { trang_thai: 'ket_thuc' };
  return {
    trang_thai: 'ket_thuc',
    den_ngay: d.tu_ngay && d.tu_ngay > homNay ? d.tu_ngay : homNay,
  };
}
