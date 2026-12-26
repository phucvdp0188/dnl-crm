/**
 * KPI và thù lao nhân viên kế toán (K25, menu 21). Viết lại `Manage.js:kk_heSo_`, `kk_mucChuan_`,
 * `kk_compute2_` (bản 3.16.30): thù lao = phụ cấp khối lượng theo độ khó khách + phụ cấp hóa đơn + thưởng
 * theo xếp loại. Điểm và xếp loại lấy từ `bang-viec.ts` (`diem_bang_viec`, `kpi_thang`).
 *
 * Không port công thức trước 2026-11 (`kk_compute_`): tháng cũ đã chốt là bản chụp.
 */
import type { MaVaiTro } from './phan-quyen.js';
import { viet_tien } from './tien.js';

export interface CauHinhKpiKeToan {
  don_gia_kh: number;
  don_gia_hd: number;
  dinh_muc_hd: number;
  ty_le: { A: number; B: number; C: number; D: number };
  ap_bat: boolean;
  ap_diem: number;
  ap_them: number;
  muc: { NV: number; TN: number; QL: number };
  hs: { dv: number; tm: number; sx: number; xnk: number; ld: number };
  /** Công thức này áp dụng từ tháng. */
  ap_dung_tu: string;
}

/** `KK_MD`. */
export const KPI_KE_TOAN_MAC_DINH: CauHinhKpiKeToan = {
  don_gia_kh: 0,
  don_gia_hd: 0,
  dinh_muc_hd: 0,
  ty_le: { A: 100, B: 85, C: 60, D: 0 },
  ap_bat: false,
  ap_diem: 97,
  ap_them: 10,
  muc: { NV: 3000000, TN: 5000000, QL: 6000000 },
  hs: { dv: 1, tm: 1.2, sx: 1.5, xnk: 0.3, ld: 0.2 },
  ap_dung_tu: '2026-11',
};

export interface KhachKeToan {
  ma_kh: string;
  ten: string;
  nv_phu_trach: string | null;
  trang_thai: string | null;
  linh_vuc: string | null;
  co_xnk: boolean;
  co_lao_dong: boolean;
  /** `kh_keToan_`: đang dùng dịch vụ kế toán tại ngày cuối tháng. */
  dung_ke_toan: boolean;
}

export interface MucThuong {
  nguoi: string;
  tu: string;
  muc: number;
}

const SAN_XUAT: readonly string[] = ['san_xuat', 'gia_cong', 'xay_dung', 'thi_cong'];

/** `kk_heSo_`: hệ số độ khó của khách. */
export function he_so_kho(
  k: Pick<KhachKeToan, 'linh_vuc' | 'co_xnk' | 'co_lao_dong'>,
  cfg: Pick<CauHinhKpiKeToan, 'hs'>,
): number {
  const lv = k.linh_vuc ?? '';
  let h = lv.startsWith('thuong_mai') ? cfg.hs.tm : SAN_XUAT.includes(lv) ? cfg.hs.sx : cfg.hs.dv;
  if (k.co_xnk || lv === 'thuong_mai_co_xnk') h += cfg.hs.xnk;
  if (k.co_lao_dong) h += cfg.hs.ld;
  return Math.round((h || 1) * 100) / 100;
}

/** `kk_mucChuan_`: mức thưởng KPI chuẩn tại tháng `ky`; không có mức riêng thì theo vai trò. */
export function muc_thuong_chuan(
  lich_su: readonly MucThuong[],
  nguoi: { id: string; vai_tro: MaVaiTro | null },
  ky: string,
  cfg: Pick<CauHinhKpiKeToan, 'muc'>,
): { muc: number; tu: string; rieng: boolean } {
  const h = lich_su
    .filter((x) => x.nguoi === nguoi.id && x.tu <= ky)
    .sort((a, b) => b.tu.localeCompare(a.tu))[0];
  if (h) return { muc: h.muc, tu: h.tu, rieng: true };
  const { QL, TN, NV } = cfg.muc;
  return {
    muc: nguoi.vai_tro === 'QL' ? QL : nguoi.vai_tro === 'TN' ? TN : NV,
    tu: '',
    rieng: false,
  };
}

export interface NhomDiemKeToan {
  id: string;
  ok: number;
  fail: number;
  diem: number | null;
  ds_tre?: readonly string[];
}

export interface DiemKeToan {
  /** Điểm sau phần quản lý (`kpi_thang`). */
  diem: number;
  xep_loai: 'A' | 'B' | 'C' | 'D';
  /** Nhóm việc của chính người này (`diem_bang_viec`). */
  nhom: readonly NhomDiemKeToan[];
  so_tra_ve: number;
  ds_tra_ve: readonly string[];
}

export interface DongThuLao {
  ten: string;
  dien_giai: string;
  tien: number;
}

export interface PhieuKpiKeToan {
  ky: string;
  nguoi: string;
  so_kh: number;
  khach: { ma_kh: string; ten: string; so_hd: number; he_so: number; linh_vuc: string }[];
  he_so: number;
  so_hd: number;
  diem: number;
  xep_loai: DiemKeToan['xep_loai'];
  muc_chuan: { muc: number; tu: string; rieng: boolean };
  ty_le: number;
  /** Việc nhóm thuế. */
  bao_cao: { tong: number; dung: number; tre: number; ty_le: number; ds_tre: string[] };
  /** Việc nhóm phát sinh. */
  viec: { tong: number; dung: number; ty_le: number };
  tra_ve: { so: number; ds: string[] };
  dong: DongThuLao[];
  thu_lao: number;
}

export interface ThamSoKpiKeToan {
  cfg: CauHinhKpiKeToan;
  nguoi: { id: string; vai_tro: MaVaiTro | null };
  ky: string;
  khach: readonly KhachKeToan[];
  hoa_don: readonly { ma_kh: string; ky: string; so_vao: number | null; so_ra: number | null }[];
  muc_rieng: readonly MucThuong[];
  diem: DiemKeToan;
}

/** `kk_compute2_`. */
export function tinh_kpi_ke_toan(p: ThamSoKpiKeToan): PhieuKpiKeToan {
  const { cfg, ky, diem } = p;
  const khs = p.khach.filter(
    (k) => k.nv_phu_trach === p.nguoi.id && k.trang_thai === 'dang_hop_tac' && k.dung_ke_toan,
  );
  const cua_toi = new Set(khs.map((k) => k.ma_kh));
  let so_hd = 0;
  const hd_theo_kh = new Map<string, number>();
  for (const h of p.hoa_don) {
    if (!cua_toi.has(h.ma_kh) || h.ky !== ky) continue;
    const n = (h.so_vao ?? 0) + (h.so_ra ?? 0);
    so_hd += n;
    hd_theo_kh.set(h.ma_kh, n);
  }
  let tong_he_so = 0;
  const khach = khs.map((k) => {
    const h = he_so_kho(k, cfg);
    tong_he_so += h;
    return { ma_kh: k.ma_kh, ten: k.ten, so_hd: hd_theo_kh.get(k.ma_kh) ?? 0, he_so: h, linh_vuc: k.linh_vuc ?? '' }; // prettier-ignore
  });
  const he_so = Math.round(tong_he_so * 100) / 100;
  const muc = muc_thuong_chuan(p.muc_rieng, p.nguoi, ky, cfg);
  const ty_le = cfg.ty_le[diem.xep_loai] || 0;
  const vuot_a = cfg.ap_bat && diem.diem >= (cfg.ap_diem || 97) && !diem.so_tra_ve;
  const hd_vuot = Math.max(0, so_hd - cfg.dinh_muc_hd * khs.length);

  const dong: DongThuLao[] = [
    {
      ten: 'Phụ cấp khối lượng',
      dien_giai: `${khs.length} khách · tổng hệ số độ khó ${he_so} × ${viet_tien(cfg.don_gia_kh)}`,
      tien: Math.round(he_so * cfg.don_gia_kh),
    },
    {
      ten: 'Phụ cấp hóa đơn',
      dien_giai: `${hd_vuot} HĐ${cfg.dinh_muc_hd ? ` (vượt định mức ${cfg.dinh_muc_hd} HĐ/khách)` : ''} × ${viet_tien(cfg.don_gia_hd)}`,
      tien: hd_vuot * cfg.don_gia_hd,
    },
    {
      ten: 'Thưởng KPI',
      dien_giai: `Loại ${diem.xep_loai} · ${ty_le}% × mức chuẩn ${viet_tien(muc.muc)}${muc.rieng ? '' : ' (theo vai trò)'}`,
      tien: Math.round((muc.muc * ty_le) / 100),
    },
  ];
  if (vuot_a) {
    dong.push({
      ten: 'Thưởng vượt A+',
      dien_giai: `≥ ${cfg.ap_diem} điểm, không bị trả về · ${cfg.ap_them}% × mức chuẩn`,
      tien: Math.round((muc.muc * cfg.ap_them) / 100),
    });
  }

  const nhom = (id: string) => diem.nhom.find((g) => g.id === id);
  const thue = nhom('thue');
  const ps = nhom('ps');
  return {
    ky,
    nguoi: p.nguoi.id,
    so_kh: khs.length,
    khach,
    he_so,
    so_hd,
    diem: diem.diem,
    xep_loai: diem.xep_loai,
    muc_chuan: muc,
    ty_le,
    bao_cao: {
      tong: (thue?.ok ?? 0) + (thue?.fail ?? 0),
      dung: thue?.ok ?? 0,
      tre: thue?.fail ?? 0,
      ty_le: thue?.diem ?? 100,
      ds_tre: [...(thue?.ds_tre ?? [])],
    },
    viec: { tong: (ps?.ok ?? 0) + (ps?.fail ?? 0), dung: ps?.ok ?? 0, ty_le: ps?.diem ?? 100 },
    tra_ve: { so: diem.so_tra_ve, ds: [...diem.ds_tra_ve] },
    dong,
    thu_lao: Math.max(
      0,
      dong.reduce((a, x) => a + x.tien, 0),
    ),
  };
}
