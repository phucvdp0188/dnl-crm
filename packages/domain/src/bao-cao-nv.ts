/**
 * Báo cáo công việc định kỳ của nhân viên (menu 25, K23). Viết lại `StaffOps.js` (bản 3.16.26):
 * kỳ (`nv_range_`, `isoWeek_`, `nv_kyGoiY_`, `nv_kyText_`), số liệu (`nv_stats_`), ngày nhắc (`bcnv_reminders_`).
 * Hàm thuần: người gọi đọc DB rồi đưa dòng vào đây.
 */
import { cong_ngay, so_ngay_giua, ngay_trong_thang } from './ky.js';
import { LoiNghiepVu } from './loi.js';

export type LoaiKyNv = 'tuan' | 'thang' | 'quy' | 'nam';

export interface KhoangKyNv {
  ky: string;
  tu: string;
  den: string;
}

const hai = (n: number) => String(n).padStart(2, '0');

/** Thứ trong tuần, thứ hai = 0. */
const thu_tu_thu_hai = (ngay: string) => (new Date(`${ngay}T00:00:00Z`).getUTCDay() + 6) % 7;

/** `isoWeekStart_`. */
function dau_tuan_iso(nam: number, tuan: number): string {
  const j4 = `${nam}-01-04`;
  return cong_ngay(j4, -thu_tu_thu_hai(j4) + (tuan - 1) * 7);
}

/** `isoWeek_`: tuần ISO dạng `yyyy-Www`. */
export function ky_tuan(ngay: string): string {
  const thu_nam = cong_ngay(ngay, 3 - thu_tu_thu_hai(ngay));
  const nam = Number(thu_nam.slice(0, 4));
  const tuan = Math.floor(so_ngay_giua(thu_nam, dau_tuan_iso(nam, 1)) / 7) + 1;
  return `${nam}-W${hai(tuan)}`;
}

const NHAN_LOAI: Record<LoaiKyNv, string> = {
  tuan: 'Tuần',
  thang: 'Tháng',
  quy: 'Quý',
  nam: 'Năm',
};

/** `nv_range_`: Tuần 2026-W40 | Tháng 2026-09 | Quý 2026-Q3 | Năm 2026. */
export function khoang_ky_nv(loai: LoaiKyNv, ky_nhap: string): KhoangKyNv {
  const ky = ky_nhap.trim().toUpperCase();
  let m: RegExpMatchArray | null;
  if (loai === 'tuan' && (m = ky.match(/^(\d{4})-W(\d{1,2})$/))) {
    const tuan = Number(m[2]);
    if (tuan >= 1 && tuan <= 53) {
      const tu = dau_tuan_iso(Number(m[1]), tuan);
      return { ky: `${m[1]}-W${hai(tuan)}`, tu, den: cong_ngay(tu, 6) };
    }
  }
  if (loai === 'thang' && (m = ky.match(/^(\d{4})-(\d{2})$/))) {
    const [nam, thang] = [Number(m[1]), Number(m[2])];
    if (thang >= 1 && thang <= 12) {
      return { ky, tu: ngay_trong_thang(nam, thang, 1), den: ngay_trong_thang(nam, thang, 31) };
    }
  }
  if (loai === 'quy' && (m = ky.match(/^(\d{4})-Q([1-4])$/))) {
    const [nam, q] = [Number(m[1]), Number(m[2])];
    return {
      ky,
      tu: ngay_trong_thang(nam, q * 3 - 2, 1),
      den: ngay_trong_thang(nam, q * 3, 31),
    };
  }
  if (loai === 'nam' && /^\d{4}$/.test(ky)) return { ky, tu: `${ky}-01-01`, den: `${ky}-12-31` };
  throw new LoiNghiepVu(
    'ky_khong_hop_le',
    `Kỳ "${ky}" không đúng với loại kỳ ${NHAN_LOAI[loai]}. Ví dụ: Tuần 2026-W40, Tháng 2026-09, Quý 2026-Q3, Năm 2026.`,
  );
}

/** `nv_kyText_`. */
export function nhan_ky_nv(loai: LoaiKyNv, ky: string): string {
  let m: RegExpExecArray | null;
  if (loai === 'tuan' && (m = /^(\d{4})-W(\d{2})$/.exec(ky))) return `Tuần ${Number(m[2])}/${m[1]}`;
  if (loai === 'thang' && (m = /^(\d{4})-(\d{2})$/.exec(ky))) return `Tháng ${m[2]}/${m[1]}`;
  if (loai === 'quy' && (m = /^(\d{4})-Q(\d)$/.exec(ky))) return `Quý ${m[2]}/${m[1]}`;
  return `Năm ${ky}`;
}

/** `nv_kyGoiY_`: kỳ hiện tại rồi kỳ trước của từng loại. */
export function ky_goi_y_nv(ngay: string): Record<LoaiKyNv, [string, string]> {
  const nam = Number(ngay.slice(0, 4));
  const thang = Number(ngay.slice(5, 7));
  const q = Math.ceil(thang / 3);
  const [nam_t, thang_t] = thang === 1 ? [nam - 1, 12] : [nam, thang - 1];
  return {
    tuan: [ky_tuan(ngay), ky_tuan(cong_ngay(ngay, -7))],
    thang: [`${nam}-${hai(thang)}`, `${nam_t}-${hai(thang_t)}`],
    quy: [`${nam}-Q${q}`, q === 1 ? `${nam - 1}-Q4` : `${nam}-Q${q - 1}`],
    nam: [String(nam), String(nam - 1)],
  };
}

/** `bcnv_reminders_`: hôm nay phải nhắc kỳ nào, theo các loại bắt buộc. */
export function ky_can_nhac_nv(
  ngay: string,
  bat_buoc: readonly LoaiKyNv[],
): { loai: LoaiKyNv; ky: string }[] {
  const thu = new Date(`${ngay}T00:00:00Z`).getUTCDay();
  const ngay_so = Number(ngay.slice(8, 10));
  const thang = Number(ngay.slice(5, 7));
  const goi_y = ky_goi_y_nv(ngay);
  const ds: { loai: LoaiKyNv; ky: string }[] = [];
  if (bat_buoc.includes('tuan') && (thu === 1 || thu === 3)) {
    ds.push({ loai: 'tuan', ky: goi_y.tuan[1] });
  }
  const dau_ky = ngay_so === 1 || ngay_so === 3;
  if (bat_buoc.includes('thang') && dau_ky) ds.push({ loai: 'thang', ky: goi_y.thang[1] });
  if (bat_buoc.includes('quy') && [1, 4, 7, 10].includes(thang) && dau_ky) {
    ds.push({ loai: 'quy', ky: goi_y.quy[1] });
  }
  if (bat_buoc.includes('nam') && thang === 1 && (ngay_so === 2 || ngay_so === 5)) {
    ds.push({ loai: 'nam', ky: goi_y.nam[1] });
  }
  return ds;
}

/* ───────────────────────── số liệu ───────────────────────── */

export interface ViecNv {
  ma: string;
  ma_kh: string | null;
  ten_kh: string | null;
  tieu_de: string | null;
  danh_muc: string | null;
  nguoi_thuc_hien: string | null;
  nguoi_phoi_hop: readonly string[];
  trang_thai: string | null;
  tien_do: number | null;
  han_xu_ly: string | null;
  ngay_tao: string | null;
  ngay_hoan_thanh: string | null;
}

export interface PhieuBcNv {
  ma: string;
  ma_kh: string | null;
  ten_kh: string | null;
  loai_bc: string | null;
  ky: string | null;
  han_nop: string | null;
  trang_thai: string | null;
  ngay_lap: string | null;
  ngay_nop_cq: string | null;
  ngay_xac_nhan: string | null;
  ngay_chap_nhan: string | null;
}

export interface DuLieuNhanVien {
  /** Việc người đó thực hiện hoặc phối hợp, gồm cả việc đã lưu trữ. */
  viec: readonly ViecNv[];
  /** Phiếu báo cáo người đó lập, gồm cả lưu trữ. */
  phieu_bao_cao: readonly PhieuBcNv[];
  /** Trạng thái các khách người đó phụ trách. */
  khach_trang_thai: readonly (string | null)[];
  /** Phiếu thu người đó thu (mọi ngày); lọc khoảng ở đây. */
  thu: readonly {
    ngay: string | null;
    so_tien: number;
    loai: string | null;
    doi_tuong: string | null;
  }[];
  /** Số còn lại của từng khoản công nợ thuộc khách phụ trách. */
  cong_no_con_lai: readonly number[];
  /** Kỳ (`YYYY-MM`) của từng hồ sơ chứng từ chưa nhận hoặc thiếu thuộc khách phụ trách. */
  chung_tu_thieu_ky: readonly string[];
}

export interface DongViecNv {
  ma: string;
  ma_kh: string | null;
  ten_kh: string | null;
  tieu_de: string | null;
  danh_muc: string;
  han_xu_ly: string | null;
  ngay_hoan_thanh: string | null;
  trang_thai: string | null;
  tien_do: number;
  qua_han: boolean;
}

export interface DongPhieuBcNv {
  ma: string;
  ma_kh: string | null;
  ten_kh: string | null;
  loai_bc: string | null;
  ky: string | null;
  han_nop: string | null;
  trang_thai: string | null;
}

export interface SoLieuNhanVien {
  tu: string;
  den: string;
  tinh_luc: string;
  khach: { tong: number; dang_hop_tac: number };
  cong_viec: {
    hoan_thanh: number;
    dung_han: number;
    ty_le_dung_han: number | null;
    moi_giao: number;
    dang_mo: number;
    qua_han: number;
    phoi_hop: number;
    theo_danh_muc: Record<string, number>;
  };
  bao_cao: { da_nop: number; hoan_tat: number; dang_xu_ly: number };
  tai_chinh: { da_thu: number; so_phieu_thu: number; cong_no_con_lai: number };
  chung_tu_thieu: number;
  ds_hoan_thanh: DongViecNv[];
  ds_dang_mo: DongViecNv[];
  ds_bao_cao_dang: DongPhieuBcNv[];
}

const so_sanh = (a: string | null, b: string | null) => (a ?? '').localeCompare(b ?? '');

/** `nv_stats_`: số liệu công việc của một nhân viên trong khoảng `[tu, den]`. */
export function thong_ke_nhan_vien(
  nv: string,
  d: DuLieuNhanVien,
  tu: string,
  den: string,
  tinh_luc: string,
): SoLieuNhanVien {
  const trong = (ngay: string | null) => !!ngay && ngay >= tu && ngay <= den;
  const chinh = d.viec.filter((t) => t.nguoi_thuc_hien === nv && t.trang_thai !== 'huy');
  const xong = chinh.filter((t) => t.trang_thai === 'hoan_thanh' && trong(t.ngay_hoan_thanh));
  const dung_han = xong.filter((t) => !t.han_xu_ly || t.ngay_hoan_thanh! <= t.han_xu_ly);
  const moi = chinh.filter((t) => trong(t.ngay_tao));
  const mo = chinh.filter(
    (t) =>
      (t.ngay_tao ?? '') <= den &&
      !(t.trang_thai === 'hoan_thanh' && (t.ngay_hoan_thanh ?? '') <= den),
  );
  const qua_han = mo.filter((t) => t.han_xu_ly && t.han_xu_ly < den);
  const phoi_hop = d.viec.filter(
    (t) =>
      t.nguoi_phoi_hop.includes(nv) &&
      (trong(t.ngay_hoan_thanh) || !['hoan_thanh', 'huy'].includes(t.trang_thai ?? '')),
  );
  const theo_danh_muc: Record<string, number> = {};
  for (const t of xong) {
    const c = t.danh_muc || 'Khác';
    theo_danh_muc[c] = (theo_danh_muc[c] ?? 0) + 1;
  }
  const phieu = d.phieu_bao_cao;
  const dang = phieu.filter((b) => b.trang_thai !== 'hoan_tat' && (b.ngay_lap ?? '') <= den);
  const thu = d.thu.filter(
    (t) => trong(t.ngay) && t.loai !== 'chi' && (!t.doi_tuong || t.doi_tuong === 'khach_hang'),
  );
  const dong = (t: ViecNv): DongViecNv => ({
    ma: t.ma,
    ma_kh: t.ma_kh,
    ten_kh: t.ten_kh,
    tieu_de: t.tieu_de,
    danh_muc: t.danh_muc ?? '',
    han_xu_ly: t.han_xu_ly,
    ngay_hoan_thanh: t.ngay_hoan_thanh,
    trang_thai: t.trang_thai,
    tien_do: t.tien_do ?? 0,
    qua_han: !!(t.han_xu_ly && t.han_xu_ly < den && t.trang_thai !== 'hoan_thanh'),
  });
  const tong = (ds: readonly number[]) => ds.reduce((a, n) => a + n, 0);
  return {
    tu,
    den,
    tinh_luc,
    khach: {
      tong: d.khach_trang_thai.length,
      dang_hop_tac: d.khach_trang_thai.filter((t) => t === 'dang_hop_tac').length,
    },
    cong_viec: {
      hoan_thanh: xong.length,
      dung_han: dung_han.length,
      ty_le_dung_han: xong.length ? Math.round((dung_han.length * 100) / xong.length) : null,
      moi_giao: moi.length,
      dang_mo: mo.length,
      qua_han: qua_han.length,
      phoi_hop: phoi_hop.length,
      theo_danh_muc,
    },
    bao_cao: {
      da_nop: phieu.filter((b) => trong(b.ngay_nop_cq)).length,
      hoan_tat: phieu.filter(
        (b) =>
          b.trang_thai === 'hoan_tat' &&
          trong(b.ngay_xac_nhan || b.ngay_chap_nhan || b.ngay_nop_cq),
      ).length,
      dang_xu_ly: dang.length,
    },
    tai_chinh: {
      da_thu: tong(thu.map((t) => t.so_tien)),
      so_phieu_thu: thu.length,
      cong_no_con_lai: tong(d.cong_no_con_lai.filter((n) => n > 0)),
    },
    chung_tu_thieu: d.chung_tu_thieu_ky.filter((ky) => ky <= den.slice(0, 7)).length,
    ds_hoan_thanh: [...xong]
      .sort((a, b) => so_sanh(a.ngay_hoan_thanh, b.ngay_hoan_thanh))
      .slice(-150)
      .map(dong),
    ds_dang_mo: [...mo]
      .sort((a, b) => so_sanh(a.han_xu_ly, b.han_xu_ly))
      .slice(0, 200)
      .map(dong),
    ds_bao_cao_dang: dang.slice(0, 100).map((b) => ({
      ma: b.ma,
      ma_kh: b.ma_kh,
      ten_kh: b.ten_kh,
      loai_bc: b.loai_bc,
      ky: b.ky,
      han_nop: b.han_nop,
      trang_thai: b.trang_thai,
    })),
  };
}
