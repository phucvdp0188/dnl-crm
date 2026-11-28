/**
 * Quy tắc cơ hội, viết lại `Leads.js:ch_stage_`, `ch_activity_`, `ch_save_`.
 * Mã giai đoạn và hình thức theo `ENUM_NGHIEP_VU.GD_CH`, `LOAI_HDCH`.
 */
import { nhan_enum } from './enum-nghiep-vu.js';
import { LoiNghiepVu } from './loi.js';

export type GiaiDoan = 'moi' | 'tu_van' | 'bao_gia' | 'dam_phan' | 'thang' | 'thua';

/** `Leads.js:CH_DONG`. */
export const GIAI_DOAN_DONG: readonly GiaiDoan[] = ['thang', 'thua'];

export function la_giai_doan_dong(gd: string | null | undefined): boolean {
  return (GIAI_DOAN_DONG as readonly string[]).includes(gd ?? '');
}

/** Hình thức người dùng tự ghi. `doi_giai_doan`, `bao_gia` chỉ do hệ thống ghi. */
export const LOAI_HOAT_DONG_NHAP_TAY = [
  'goi_dien',
  'zalo',
  'gap_truc_tiep',
  'email',
  'ghi_chu',
] as const;
export type LoaiHoatDongNhapTay = (typeof LOAI_HOAT_DONG_NHAP_TAY)[number];

export const DO_DAI_NOI_DUNG_HOAT_DONG = 2000;

const nhan = (gd: string | null) => (gd ? (nhan_enum('GD_CH', gd) ?? gd) : '');

export interface ThayDoiGiaiDoan {
  giai_doan: GiaiDoan;
  ngay_chot: string | null;
  /** Chỉ có khi cần ghi đè. */
  ly_do_thua?: string | null;
  ngay_hen_tiep?: null;
}

/**
 * `Leads.js:ch_stage_`. Cùng giai đoạn: trả null (không làm gì).
 * Thua bắt buộc lý do. Thắng/Thua đặt ngày chốt và xóa hẹn tiếp.
 * Về giai đoạn mở: xóa ngày chốt; mở lại từ Thắng/Thua thì xóa lý do thua.
 */
export function chuyen_giai_doan(p: {
  hien_tai: string | null;
  moi: GiaiDoan;
  ly_do?: string | null;
  ghi_chu?: string | null;
  hom_nay: string;
}): { thay_doi: ThayDoiGiaiDoan; nhat_ky: string } | null {
  if (p.moi === p.hien_tai) return null;
  const thay_doi: ThayDoiGiaiDoan = { giai_doan: p.moi, ngay_chot: null };
  if (p.moi === 'thua') {
    const ly_do = (p.ly_do ?? '').trim();
    if (!ly_do) {
      throw new LoiNghiepVu(
        'ly_do_thua_bat_buoc',
        'Ghi lý do không thành công (giá, khách tự làm, chọn đơn vị khác…).',
      );
    }
    thay_doi.ly_do_thua = ly_do;
    thay_doi.ngay_chot = p.hom_nay;
    thay_doi.ngay_hen_tiep = null;
  } else if (p.moi === 'thang') {
    thay_doi.ngay_chot = p.hom_nay;
    thay_doi.ngay_hen_tiep = null;
  } else if (la_giai_doan_dong(p.hien_tai)) {
    thay_doi.ly_do_thua = null;
  }
  const ghi_chu = (p.ghi_chu ?? '').trim();
  const nhat_ky =
    `${nhan(p.hien_tai)} → ${nhan(p.moi)}` +
    (thay_doi.ly_do_thua ? `. Lý do: ${thay_doi.ly_do_thua}` : '') +
    (ghi_chu ? `. ${ghi_chu}` : '');
  return { thay_doi, nhat_ky };
}

export const NHAT_KY_LIEN_HE_DAU_TIEN = 'Mới → Tư vấn (đã liên hệ khách)';

/** `Leads.js:ch_activity_`: cơ hội Mới có liên hệ đầu tiên (không phải ghi chú) thì sang Tư vấn. */
export function giai_doan_sau_hoat_dong(
  hien_tai: string | null,
  loai: LoaiHoatDongNhapTay,
): GiaiDoan | null {
  return hien_tai === 'moi' && loai !== 'ghi_chu' ? 'tu_van' : null;
}

/** Giai đoạn khi tạo (`ch_save_`): không được tạo thẳng Thắng/Thua. */
export function giai_doan_khi_tao(yeu_cau: GiaiDoan | null | undefined): GiaiDoan {
  return yeu_cau && !la_giai_doan_dong(yeu_cau) ? yeu_cau : 'moi';
}

/** Tên cơ hội mặc định (`ch_save_`): dịch vụ + doanh nghiệp hoặc người liên hệ. */
export function ten_co_hoi_mac_dinh(ten_dich_vu: readonly string[], doi_tuong: string): string {
  return `${ten_dich_vu.length ? ten_dich_vu.join(' + ') : 'Tư vấn dịch vụ'} – ${doi_tuong}`;
}

export type SuKienBaoGia = 'gui' | 'dong_y' | 'yeu_cau_sua' | 'tu_choi' | 'chap_nhan';

export interface ThayDoiTheoSuKien {
  giai_doan?: GiaiDoan;
  ngay_chot?: string;
  ngay_hen_tiep?: null;
}

export interface KetQuaSuKien {
  thay_doi: ThayDoiTheoSuKien;
  loai: 'doi_giai_doan' | 'bao_gia';
  noi_dung: string;
}

function ket_qua(
  cu: string | null,
  thay_doi: ThayDoiTheoSuKien,
  noi_dung: string,
): KetQuaSuKien {
  return {
    thay_doi,
    loai: thay_doi.giai_doan ? 'doi_giai_doan' : 'bao_gia',
    noi_dung:
      noi_dung + (thay_doi.giai_doan ? `. ${nhan(cu)} → ${nhan(thay_doi.giai_doan)}` : ''),
  };
}

const sang_thang = (cu: string | null, hom_nay: string): ThayDoiTheoSuKien =>
  cu === 'thang' ? {} : { giai_doan: 'thang', ngay_chot: hom_nay, ngay_hen_tiep: null };

/** `Leads.js:ch_onQuote_`: báo giá đổi trạng thái thì cập nhật cơ hội. */
export function co_hoi_theo_bao_gia(p: {
  su_kien: SuKienBaoGia;
  giai_doan: string | null;
  ma_bao_gia: string;
  hom_nay: string;
  ten?: string;
  y_kien?: string;
  ma_don?: string | null;
}): KetQuaSuKien {
  const cu = p.giai_doan;
  const duoi = p.y_kien ? `: ${p.y_kien}` : '';
  switch (p.su_kien) {
    case 'gui':
      return ket_qua(
        cu,
        cu === 'moi' || cu === 'tu_van' ? { giai_doan: 'bao_gia' } : {},
        `Gửi báo giá ${p.ma_bao_gia} cho khách duyệt online`,
      );
    case 'dong_y':
      return ket_qua(
        cu,
        !la_giai_doan_dong(cu) && cu !== 'dam_phan' ? { giai_doan: 'dam_phan' } : {},
        `Khách đồng ý báo giá ${p.ma_bao_gia}${p.ten ? ` (${p.ten})` : ''}`,
      );
    case 'yeu_cau_sua':
      return ket_qua(cu, {}, `Khách yêu cầu điều chỉnh báo giá ${p.ma_bao_gia}${duoi}`);
    case 'tu_choi':
      return ket_qua(
        cu,
        {},
        `Khách từ chối báo giá ${p.ma_bao_gia}${duoi} – xem xét chuyển Thua hoặc báo giá lại`,
      );
    case 'chap_nhan':
      return ket_qua(
        cu,
        sang_thang(cu, p.hom_nay),
        `Chấp nhận báo giá ${p.ma_bao_gia}${p.ma_don ? ` → đơn hàng ${p.ma_don}` : ''}`,
      );
  }
}

/** `Leads.js:ch_quote_`: gắn báo giá vào cơ hội đưa Mới, Tư vấn sang Báo giá. */
export function giai_doan_khi_gan_bao_gia(hien_tai: string | null): GiaiDoan | null {
  return hien_tai === 'moi' || hien_tai === 'tu_van' ? 'bao_gia' : null;
}

/** `Leads.js:ch_link_`: gắn đơn hàng hoặc dự án thì cơ hội Thắng (kể cả đang Thua). */
export function co_hoi_khi_gan(p: {
  giai_doan: string | null;
  ma_don?: string | null;
  ma_du_an?: string | null;
  hom_nay: string;
}): KetQuaSuKien {
  const thay_doi = sang_thang(p.giai_doan, p.hom_nay);
  const noi_dung = [
    thay_doi.giai_doan ? `${nhan(p.giai_doan)} → ${nhan('thang')}.` : '',
    p.ma_don ? `Đơn hàng ${p.ma_don}.` : '',
    p.ma_du_an ? `Dự án ${p.ma_du_an}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return { thay_doi, loai: 'doi_giai_doan', noi_dung };
}

/** Nguồn mặc định (`ch_save_`). */
export function nguon_mac_dinh(p: {
  ngt_code: string | null;
  co_khach: boolean;
}): 'gioi_thieu' | 'khach_cu' | null {
  if (p.ngt_code) return 'gioi_thieu';
  return p.co_khach ? 'khach_cu' : null;
}
