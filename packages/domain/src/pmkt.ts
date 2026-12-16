/**
 * Theo dõi nhập liệu phần mềm kế toán: tổng hợp Tháng / Năm / Nhân viên, phần mềm và phân quyền của khách,
 * lần tiếp nhận chứng từ. Viết lại `BangViec.js:pm_month_`, `pm_year_`, `pm_staffTab_`, `pm_softRow_`,
 * `pm_tkCheck_` và `AppCore.html:ctNhan` (bản 3.16.26, chưa đối chiếu 3.16.28/29). Ba tab dùng cùng một
 * hàm trạng thái ô (`o_thang_nhap_lieu`), nên một (khách, tháng) giống nhau ở cả ba.
 */
import { ma_enum } from './enum-nghiep-vu.js';
import { o_thang_nhap_lieu, type BanGhiKhoa, type OThang, type ViecNhapLieu } from './khoa-so.js';
import { cong_ngay } from './ky.js';
import { LoiNghiepVu } from './loi.js';
import { tach_tai_khoan } from './viec-dinh-ky.js';

/** Quá số ngày này sau khi xác nhận mà chưa khóa sổ thì cảnh báo (`PM_CHO_KHOA`). */
export const PMKT_CHO_KHOA_NGAY = 5;
/** `PM_SAO_LUU`, `PM_BQ_SAP`. */
export const PMKT_SAO_LUU_NGAY = 30;
export const PMKT_BAN_QUYEN_SAP_NGAY = 30;

/** Số tệp tối đa mỗi lần tiếp nhận chứng từ (C5, chốt 2026-12-16). */
export const SO_TEP_MOI_LAN_NHAN = 10;
export const NGUON_NHAN_CHUNG_TU = ['truc_tiep', 'zalo', 'email', 'khac'] as const;

/* ============ Ô (khách, tháng) và ba tab ============ */

export interface ViecPmkt extends ViecNhapLieu {
  nguoi_thuc_hien: string | null;
  so_lan_tra_lai: number;
}

export interface OPmkt extends OThang {
  /** Đã xác nhận nhưng chưa khóa sổ. */
  cho_khoa: boolean;
  cho_khoa_qua: boolean;
  /** Ngày gửi duyệt sau hạn, kể cả tháng đã khóa (`pm_year_`). */
  gui_tre: boolean;
}

const ngay10 = (s: string | null | undefined) => (s ?? '').slice(0, 10);
const ngay_gui = (v: ViecPmkt) => ngay10(v.ngay_gui_duyet || v.ngay_hoan_thanh);

export function o_pmkt(viec: ViecPmkt | null, khoa: BanGhiKhoa | null, hom_nay: string): OPmkt {
  const o = o_thang_nhap_lieu(viec, khoa, hom_nay);
  const xac_nhan =
    viec?.trang_thai === 'hoan_thanh' ? ngay10(viec.ngay_duyet || viec.ngay_hoan_thanh) : '';
  const cho_khoa = o.st !== 'khoa' && !!xac_nhan;
  return {
    ...o,
    cho_khoa,
    cho_khoa_qua: cho_khoa && cong_ngay(xac_nhan, PMKT_CHO_KHOA_NGAY) < hom_nay,
    gui_tre: !!viec?.han && !!ngay_gui(viec) && ngay_gui(viec) > viec.han,
  };
}

/** Dòng cần xử lý lên đầu (`pm_month_`). */
export function uu_tien_o(o: OPmkt): number {
  if (o.st === 'over') return 0;
  if (o.st === 'ret' || o.st === 'sua') return 1;
  if (o.cho_khoa_qua) return 2;
  if (o.st === 'wait') return 3;
  if (o.cho_khoa) return 4;
  if (o.st === 'doing' || o.st === 'todo') return 5;
  return o.st === 'khoa' ? 7 : 6;
}

export interface TongNam {
  dung: number;
  tre: number;
  tra_lai: number;
  /** Quá hạn mà chưa hoàn thành, chưa khóa. */
  ton: number;
}

export function tong_nam(
  thang: readonly { viec: ViecPmkt | null; o: OPmkt }[],
  hom_nay: string,
): TongNam {
  const tong = { dung: 0, tre: 0, tra_lai: 0, ton: 0 };
  for (const { viec, o } of thang) {
    if (!viec) continue;
    tong.tra_lai += viec.so_lan_tra_lai;
    if (viec.trang_thai === 'hoan_thanh' || o.st === 'khoa') tong[o.gui_tre ? 'tre' : 'dung'] += 1;
    else if (viec.trang_thai !== 'huy' && viec.han && viec.han < hom_nay) tong.ton += 1;
  }
  return tong;
}

export interface TongNhanVien {
  nhan_vien: string;
  so_khach: number;
  so_hoa_don: number;
  so_viec: number;
  xong: number;
  dung: number;
  tre: number;
  tra_lai: number;
  ton: number;
  cho_khoa: number;
  da_khoa: number;
  /** % đúng hạn trên số việc xong; null khi chưa xong việc nào. */
  ty_le: number | null;
}

/**
 * Tab Nhân viên. `dong`: mỗi khách một dòng của tháng đang xem; `ton`: người làm của các việc quá hạn
 * chưa xong đến hết tháng đó. Việc chờ duyệt tính là đã làm xong (như hệ cũ).
 */
export function tong_nhan_vien(
  dong: readonly {
    nv_phu_trach: string | null;
    viec: ViecPmkt | null;
    o: OPmkt;
    so_hoa_don: number;
  }[],
  ton: readonly string[],
): TongNhanVien[] {
  const theo = new Map<string, TongNhanVien>();
  const lay = (nv: string) => {
    let r = theo.get(nv);
    if (!r) {
      r = {
        nhan_vien: nv,
        so_khach: 0,
        so_hoa_don: 0,
        so_viec: 0,
        xong: 0,
        dung: 0,
        tre: 0,
        tra_lai: 0,
        ton: 0,
        cho_khoa: 0,
        da_khoa: 0,
        ty_le: null,
      };
      theo.set(nv, r);
    }
    return r;
  };
  for (const d of dong) {
    const nv = d.viec ? d.viec.nguoi_thuc_hien : d.nv_phu_trach;
    if (!nv) continue;
    const r = lay(nv);
    const khoa = d.o.st === 'khoa';
    r.so_khach += 1;
    r.so_hoa_don += d.so_hoa_don;
    if (khoa) r.da_khoa += 1;
    const v = d.viec;
    if (!v || v.trang_thai === 'huy') continue;
    r.so_viec += 1;
    r.tra_lai += v.so_lan_tra_lai;
    if (v.trang_thai === 'hoan_thanh' || v.trang_thai === 'cho_duyet' || khoa) {
      r.xong += 1;
      r[d.o.gui_tre ? 'tre' : 'dung'] += 1;
    }
    if (!khoa && v.trang_thai === 'hoan_thanh') r.cho_khoa += 1;
  }
  for (const nv of ton) lay(nv).ton += 1;
  return [...theo.values()].map((r) => ({
    ...r,
    ty_le: r.xong ? Math.round((r.dung * 100) / r.xong) : null,
  }));
}

/** Cột "Kết xuất" cuối năm: đầu mục kết xuất / kết chuyển của việc nhập liệu tháng 12. */
export function ket_xuat_nam(
  viec: { han: string | null; checklist: readonly { noi_dung: string; xong: boolean }[] } | null,
  hom_nay: string,
): 'done' | 'over' | 'doing' | null {
  if (!viec) return null;
  const muc = viec.checklist.filter((c) => /kết xuất|kết chuyển/i.test(c.noi_dung));
  if (muc.length && muc.every((c) => c.xong)) return 'done';
  return viec.han && viec.han < hom_nay ? 'over' : 'doing';
}

export const BAO_CAO_CUOI_NAM = {
  bctc: /báo cáo tài chính/i,
  tndn: /quyết toán.*tndn|quyết toán thuế thu nhập doanh nghiệp/i,
  tncn: /quyết toán.*tncn|quyết toán thuế thu nhập cá nhân/i,
} as const;

export interface PhieuNam {
  id: string;
  loai_bc: string | null;
  trang_thai: string | null;
  han_nop: string | null;
  ngay_nop_cq: string | null;
}

/** Trạng thái một loại quyết toán năm; có nhiều phiếu thì ưu tiên phiếu đã hoàn tất. */
export function bao_cao_cuoi_nam(
  phieu: readonly PhieuNam[],
  loai: keyof typeof BAO_CAO_CUOI_NAM,
  hom_nay: string,
) {
  const ds = phieu.filter((p) => BAO_CAO_CUOI_NAM[loai].test(p.loai_bc ?? ''));
  const p = ds.find((x) => x.trang_thai === ma_enum('TT_BC', 'Hoàn tất')) ?? ds[0];
  if (!p) return null;
  const xong_tt = ['Hoàn tất', 'Đã nộp – chờ chấp nhận', 'Đã chấp nhận'].map((n) =>
    ma_enum('TT_BC', n),
  );
  const xong = xong_tt.includes(p.trang_thai ?? '') || !!p.ngay_nop_cq;
  return {
    st: xong ? 'done' : p.han_nop && p.han_nop < hom_nay ? 'over' : 'doing',
    bao_cao_id: p.id,
    trang_thai: p.trang_thai,
    han_nop: p.han_nop,
  };
}

/* ============ Phần mềm và phân quyền ============ */

export interface PhanMemKhaiBao {
  che_do_kt: string | null;
  tai_khoan: readonly string[];
  /** Năm cột `PQ_*`; "Có" và "Không áp dụng" là đủ. */
  phan_quyen: readonly (string | null)[];
  ngay_sao_luu: string | null;
}

const so_ngay = (tu: string, den: string) =>
  Math.round((Date.parse(den) - Date.parse(tu)) / 86_400_000);

/** `pm_softRow_`: các cảnh báo của một khách. `x` = null khi chưa khai báo. */
export function canh_bao_phan_mem(
  x: PhanMemKhaiBao | null,
  p: { hom_nay: string; han_ban_quyen: string | null; tk_sai: readonly string[] },
): { canh_bao: string[]; so_quyen_thieu: number } {
  const canh: string[] = [];
  const du = [ma_enum('TT_PQ', 'Có'), ma_enum('TT_PQ', 'Không áp dụng')];
  const thieu = x ? x.phan_quyen.filter((v) => !du.includes(v ?? '')).length : 5;
  if (!x) canh.push('Chưa khai báo phần mềm');
  else {
    if (!x.che_do_kt) canh.push('Chưa chọn chế độ kế toán');
    else if (x.che_do_kt === ma_enum('CHE_DO_KT', 'TT 200 (cũ)')) {
      canh.push('Đang theo TT 200 – chuyển sang TT 99 từ năm 2026');
    }
    if (!x.tai_khoan.length) canh.push('Chưa khai báo tài khoản sử dụng');
    else if (p.tk_sai.length) {
      canh.push(`TK không thuộc hệ thống tài khoản: ${p.tk_sai.slice(0, 4).join(', ')}`);
    }
    if (thieu) canh.push(`Thiếu ${thieu} mục phân quyền`);
    if (!x.ngay_sao_luu) canh.push('Chưa ghi ngày sao lưu');
    else if (so_ngay(x.ngay_sao_luu, p.hom_nay) > PMKT_SAO_LUU_NGAY) {
      canh.push(`Quá ${PMKT_SAO_LUU_NGAY} ngày chưa sao lưu`);
    }
  }
  if (p.han_ban_quyen) {
    const n = so_ngay(p.hom_nay, p.han_ban_quyen);
    if (n < 0) canh.push('Bản quyền đã hết hạn');
    else if (n <= PMKT_BAN_QUYEN_SAP_NGAY) canh.push(`Bản quyền còn ${n} ngày`);
  }
  return { canh_bao: canh, so_quyen_thieu: thieu };
}

export interface TaiKhoanKhaiBao {
  tai_khoan: readonly string[];
  tk_doi_chieu: readonly string[];
  tk_chi_tiet: Readonly<Record<string, string>>;
}

/**
 * `pm_tkCheck_`: chuẩn hóa tài khoản khách khai. `danh_muc` là số hiệu đang dùng của chế độ đã chọn
 * (null = chưa chọn chế độ). Tài khoản chi tiết phải thuộc một tài khoản khách đang dùng.
 */
export function kiem_tai_khoan(
  x: TaiKhoanKhaiBao,
  danh_muc: ReadonlySet<string> | null,
): TaiKhoanKhaiBao {
  const tai_khoan = tach_tai_khoan(x.tai_khoan.join(' ')).sort();
  if (tai_khoan.length && !danh_muc) {
    throw new LoiNghiepVu(
      'thieu_che_do_kt',
      'Chọn chế độ kế toán (TT 133 / TT 99) trước khi khai báo tài khoản.',
    );
  }
  const sai = tai_khoan.filter((t) => !danh_muc!.has(t));
  if (sai.length) {
    throw new LoiNghiepVu(
      'tai_khoan_khong_co',
      `Tài khoản không có trong hệ thống: ${sai.join(', ')}.`,
    );
  }
  const tk_chi_tiet = Object.fromEntries(
    Object.entries(x.tk_chi_tiet)
      .map(([k, v]) => [k.trim(), v.trim()] as const)
      .filter(([k, v]) => k && v),
  );
  const lac = Object.keys(tk_chi_tiet).filter(
    (so) =>
      !/^[0-9A-Za-z\-_.]+$/.test(so) ||
      (tai_khoan.length > 0 &&
        !tai_khoan.some(
          (u) =>
            so.startsWith(u) ||
            so.replace(/\D.*$/, '').startsWith(u) ||
            u.startsWith(so.slice(0, 3)),
        )),
  );
  if (lac.length) {
    throw new LoiNghiepVu(
      'tai_khoan_chi_tiet',
      `Tài khoản chi tiết phải thuộc tài khoản khách dùng: ${lac.slice(0, 3).join(', ')}.`,
    );
  }
  return { tai_khoan, tk_doi_chieu: tach_tai_khoan(x.tk_doi_chieu.join(' ')), tk_chi_tiet };
}

/* ============ Báo khách đã nhận chứng từ ============ */

/** Nội dung báo khách (`ctNhan`: "DNL đã nhận chứng từ kỳ …"). */
export function noi_dung_da_nhan_chung_tu(ky: string, loai: readonly string[]) {
  const thang = `${ky.slice(5)}/${ky.slice(0, 4)}`;
  return {
    tieu_de: `DNL đã nhận chứng từ kỳ ${thang}`,
    noi_dung: [
      'Kính gửi Quý khách,',
      `DNL đã nhận chứng từ kỳ ${thang}: ${[...new Set(loai)].join(', ')}.`,
      'Cảm ơn Quý khách!',
    ].join('\n\n'),
  };
}
