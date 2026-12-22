/**
 * Nhập nợ cũ (`Billing.js:debt_oldAnalyze_`, `debt_oldCommit_`): phân tích từng dòng file/dán thành
 * `moi | da_co | trung_file | loi`. Thuần, không I/O; API tra khách và nợ cũ đã có rồi gọi hàm này.
 *
 * Khóa chống trùng giữ như hệ cũ: `khách | kỳ | tổng tiền` của dòng `nguon = no_cu`. Hệ mới thêm unique
 * index một phần cùng khóa ở database, nên chạy lại hay chạy song song cũng không nhân đôi.
 */
import { doc_ky_no_cu, doc_ngay_nhap } from './cong-no.js';
import { doc_tien } from './tien.js';
import type { KyThu } from './ky.js';

export const TOI_DA_DONG_NO_CU = 2000;

export interface DongNoCuVao {
  readonly ten_khach?: unknown;
  readonly mst?: unknown;
  readonly ma_khach?: unknown;
  readonly ky?: unknown;
  readonly so_tien?: unknown;
  readonly da_thu?: unknown;
  readonly dien_giai?: unknown;
  readonly han_tt?: unknown;
}

export interface KhachTraNoCu {
  readonly id: string;
  readonly code: string;
  readonly ten: string | null;
  readonly mst: string | null;
}

export type TrangThaiDongNoCu = 'moi' | 'da_co' | 'trung_file' | 'loi';

export interface DongNoCuKetQua {
  readonly stt: number;
  readonly trang_thai: TrangThaiDongNoCu;
  readonly loi: string | null;
  readonly khach_hang_id: string | null;
  readonly ma_khach_hang: string | null;
  readonly ten_khach_hang: string | null;
  /** `ma | mst | ten` – cách khớp khách. */
  readonly khop_theo: 'ma' | 'mst' | 'ten' | null;
  readonly ky: KyThu | null;
  readonly so_tien: number | null;
  readonly da_thu: number;
  readonly dien_giai: string;
  readonly han_tt: string;
}

export interface KetQuaNoCu {
  readonly ky_mac_dinh: string;
  readonly dong: DongNoCuKetQua[];
  readonly so_moi: number;
  readonly so_da_co: number;
  readonly so_loi: number;
  /** Tổng còn lại (tiền − đã thu) của các dòng `moi`. */
  readonly tong_con_lai_moi: number;
}

/** `Sales.js:imp_nameKey_`: bỏ dấu, bỏ "công ty, TNHH, cổ phần…" để so tên. */
export function khoa_ten_khach(t: unknown): string {
  return String(t ?? '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(
      /\b(cong ty|cty|tnhh|co phan|cp|mtv|mot thanh vien|trach nhiem huu han|dntn|doanh nghiep tu nhan)\b/g,
      ' ',
    )
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** `Sales.js:imp_mst_`: 10, 12, 13 chữ số hoặc `10-3`; bỏ khoảng trắng và dấu chấm. */
export function doc_mst_nhap(t: unknown): string {
  const m = String(t ?? '').replace(/[\s.]/g, '');
  return /^(\d{10}|\d{12}|\d{13}|\d{10}-\d{3})$/.test(m) ? m : '';
}

export const khoa_no_cu = (khach_id: string, ky: string, tong_tien: number): string =>
  `${khach_id}|${ky}|${tong_tien}`;

export function phan_tich_no_cu(p: {
  readonly dong: readonly DongNoCuVao[];
  readonly khach: readonly KhachTraNoCu[];
  /** Khóa `khoa_no_cu` của nợ cũ đã có trong hệ. */
  readonly da_co: ReadonlySet<string>;
  readonly ky_mac_dinh?: unknown;
  readonly han_tt_mac_dinh?: string | null;
  readonly dien_giai_mac_dinh?: string | null;
  readonly hom_nay: string;
}): KetQuaNoCu {
  const theo_ma = new Map<string, KhachTraNoCu>();
  const theo_mst = new Map<string, KhachTraNoCu>();
  const theo_ten = new Map<string, KhachTraNoCu[]>();
  for (const k of p.khach) {
    theo_ma.set(k.code.toUpperCase(), k);
    const m = doc_mst_nhap(k.mst);
    if (m) theo_mst.set(m, k);
    const nk = khoa_ten_khach(k.ten);
    if (nk) theo_ten.set(nk, [...(theo_ten.get(nk) ?? []), k]);
  }
  const ky_doc = doc_ky_no_cu(p.ky_mac_dinh);
  const ky_mac_dinh = ky_doc || String(Number(p.hom_nay.slice(0, 4)) - 1);
  const han_mac_dinh = doc_ngay_nhap(p.han_tt_mac_dinh) ?? p.hom_nay;
  const da_thay = new Set<string>();

  const dong = p.dong.slice(0, TOI_DA_DONG_NO_CU).map((r, i): DongNoCuKetQua => {
    const ten = String(r.ten_khach ?? '').trim();
    const mst_raw = String(r.mst ?? '').trim();
    const ma = String(r.ma_khach ?? '').trim();
    let khach: KhachTraNoCu | null = null;
    let khop: DongNoCuKetQua['khop_theo'] = null;
    let loi: string | null = null;
    if (ma && theo_ma.has(ma.toUpperCase())) {
      khach = theo_ma.get(ma.toUpperCase())!;
      khop = 'ma';
    } else if (doc_mst_nhap(mst_raw) && theo_mst.has(doc_mst_nhap(mst_raw))) {
      khach = theo_mst.get(doc_mst_nhap(mst_raw))!;
      khop = 'mst';
    } else if (ten) {
      const ds = theo_ten.get(khoa_ten_khach(ten)) ?? [];
      if (ds.length === 1) {
        khach = ds[0]!;
        khop = 'ten';
      } else if (ds.length > 1) loi = `Trùng tên ${ds.length} khách – ghi thêm MST hoặc mã khách`;
    }
    const ky_raw =
      r.ky !== undefined && String(r.ky ?? '').trim() !== '' ? doc_ky_no_cu(r.ky) : ky_mac_dinh;
    const ky = ky_raw === '' ? null : (ky_raw as KyThu | null);
    const tien = doc_tien(r.so_tien);
    const da_thu = doc_tien(r.da_thu);
    const han_tt = doc_ngay_nhap(r.han_tt) ?? han_mac_dinh;
    // Thứ tự câu lỗi như hệ cũ; khách ngoài phạm vi không khác khách chưa có (không lộ tồn tại).
    if (!loi && !khach) {
      loi = ten || mst_raw || ma ? 'Chưa có khách này trong app' : 'Thiếu tên, MST hoặc mã khách';
    } else if (!loi && ky === null) loi = `Kỳ "${String(r.ky ?? '')}" không hiểu được`;
    else if (!loi && (tien === null || !(tien > 0))) loi = 'Số tiền không hợp lệ';
    else if (!loi && (da_thu === null || da_thu < 0 || da_thu > (tien ?? 0))) {
      loi = 'Số đã thu không hợp lệ';
    }
    let trang_thai: TrangThaiDongNoCu = 'loi';
    if (!loi && khach && ky && tien) {
      const k = khoa_no_cu(khach.id, ky, tien);
      if (p.da_co.has(k)) trang_thai = 'da_co';
      else if (da_thay.has(k)) trang_thai = 'trung_file';
      else {
        trang_thai = 'moi';
        da_thay.add(k);
      }
    }
    return {
      stt: i + 1,
      trang_thai,
      loi,
      khach_hang_id: khach?.id ?? null,
      ma_khach_hang: khach?.code ?? null,
      ten_khach_hang: khach?.ten ?? null,
      khop_theo: khop,
      ky,
      so_tien: tien,
      da_thu: da_thu ?? 0,
      dien_giai:
        String(r.dien_giai ?? '').trim() || p.dien_giai_mac_dinh?.trim() || 'Nợ cũ chuyển sang',
      han_tt,
    };
  });
  const moi = dong.filter((d) => d.trang_thai === 'moi');
  return {
    ky_mac_dinh,
    dong,
    so_moi: moi.length,
    so_da_co: dong.filter((d) => d.trang_thai === 'da_co' || d.trang_thai === 'trung_file').length,
    so_loi: dong.filter((d) => d.trang_thai === 'loi').length,
    tong_con_lai_moi: moi.reduce((a, d) => a + (d.so_tien ?? 0) - d.da_thu, 0),
  };
}

/** Mẫu CSV tải về cho `GET /v1/receivables:import-old/template` (UTF-8, dấu phẩy). */
export const MAU_NO_CU_CSV =
  'ma_khach,mst,ten_khach,ky,so_tien,da_thu,han_tt,dien_giai\n' +
  'KH0001,,,2024-12,12000000,2000000,2025-01-15,Phí kế toán tháng 12/2024\n' +
  ',0123456789,Công ty ABC,Q4/2024,3000000,0,,Nợ cũ chuyển sang\n';
