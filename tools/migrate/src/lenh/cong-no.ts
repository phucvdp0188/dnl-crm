/**
 * Cột dẫn xuất của module phí định kỳ và công nợ (ADR-007): những giá trị không có cột nguồn
 * 1-1 nên không khai được trong `mapping/spec.ts` (xử lý riêng như `chuyen_nguoi_dung`).
 *
 * Nguyên tắc: **chép nguyên số của hệ cũ, không tính lại** (ADR-005, ADR-007 mục 7).
 * Chỗ duy nhất phải sửa số là khi dòng nguồn phá ràng buộc `tong_tien = so_tien + tien_vat`
 * (xem `vet_tong_tien`), và khi nguồn có hai dòng cùng khóa chống trùng.
 */
import { ENUM_CONG_NO } from '@dnl/domain';
import { loai_ky_thu, ngay_dau_ky } from '../chuan-hoa.js';
import { BO_DONG, type SoIssue } from '../issue.js';
import { id_cua_ma } from '../uuid.js';
import type { Dong } from '../io.js';
import type { NguCanh } from '../mapping/quy-tac.js';

export type BanGhi = Record<string, unknown>;

const BANG_KH_DICH_VU = 'crm.kh_dich_vu';

/** `[DVK00012]`, `[NOCU]` ở đầu `CongNo.DienGiai` (`Billing.js:debt_generate_`, `debt_oldCommit_`). */
const MAU_TIEN_TO = /^\s*\[([A-Za-z]+[0-9]*)\]\s*/;
/** Nhãn " · Thu theo Quý 2/2026" (`Billing.js:QUY_TAG`, `quyVi_`). */
const MAU_QUY = /\s*·?\s*Thu theo Qu[ýy]\s*([1-4])\s*\/\s*(\d{4})\s*$/u;

const so = (v: unknown): bigint => {
  if (v === null || v === undefined || v === '') return 0n;
  const s = String(v);
  return /^-?\d+$/.test(s) ? BigInt(s) : BigInt(Math.round(Number(s) || 0));
};
const chuoi_tien = (v: bigint) => String(v);

function canh_bao(
  issues: SoIssue,
  sheet: string,
  code: string,
  cot: string,
  gia_tri: string,
  ma_loi: string,
  thong_diep: string,
) {
  issues.them({ muc_do: 'canh_bao', bang: sheet, code, cot, gia_tri, ma_loi, thong_diep });
}

/* ======== CH_BacThang ======== */

/**
 * Chuẩn hóa một dòng bậc thang. `DenSoHD = 0` hoặc trống nghĩa là "trở lên" (`priceTier_` bước 2);
 * vượt mức chỉ áp khi cả `MoiThemHD` và `PhiThem` dương (bước 6).
 * `chi_khi_khong_hd` đặt tạm theo dòng, `hau_bac_thang` xét cả khung mới chốt.
 */
export function chuyen_bac_thang(ban_ghi: BanGhi, thu_tu: number): void {
  ban_ghi.thu_tu = thu_tu;
  const tu = Math.max(0, Number(ban_ghi.tu_so_hd ?? 0) || 0);
  const den = Number(ban_ghi.den_so_hd ?? 0) || 0;
  ban_ghi.tu_so_hd = tu;
  ban_ghi.den_so_hd = den > 0 ? den : null;
  ban_ghi.muc_phi = chuoi_tien(so(ban_ghi.muc_phi));
  const moi_them = Number(ban_ghi.moi_them_hd ?? 0) || 0;
  const phi_them = so(ban_ghi.phi_them);
  if (moi_them > 0 && phi_them > 0n) {
    ban_ghi.moi_them_hd = moi_them;
    ban_ghi.phi_them = chuoi_tien(phi_them);
  } else {
    ban_ghi.moi_them_hd = null;
    ban_ghi.phi_them = null;
  }
  // Dòng `0–0` của hệ cũ (cả hai cột không dương).
  ban_ghi.chi_khi_khong_hd = tu === 0 && den <= 0;
}

/**
 * Bậc "không có hóa đơn": dòng `0–0` **chỉ khi khung còn bậc khác có `TuSoHD > 0`**
 * (`priceTier_` bước 3). Khung = cùng `ma_dv` + `khach_hang_id` + `linh_vuc` (cách `bestMatch_`
 * nhóm dòng). Khung chỉ có một dòng `0–0` thì đó là bậc duy nhất, áp cho mọi số hóa đơn.
 */
export function hau_bac_thang(ds: BanGhi[]): void {
  const khung = new Map<string, BanGhi[]>();
  for (const b of ds) {
    const k = `${String(b.ma_dv)}|${String(b.khach_hang_id ?? '')}|${String(b.linh_vuc ?? '')}`;
    const g = khung.get(k) ?? [];
    g.push(b);
    khung.set(k, g);
  }
  for (const g of khung.values()) {
    const co_bac_duong = g.some((b) => Number(b.tu_so_hd) > 0);
    for (const b of g) {
      if (!co_bac_duong) b.chi_khi_khong_hd = false;
    }
  }
}

/* ======== HoaDonThang ======== */

/** `Billing.js:hd_khongPS_` ghi chuỗi `GhiChu = 'Không phát sinh'`; hệ mới dùng cột riêng. */
export function chuyen_hoa_don_thang(ban_ghi: BanGhi): void {
  ban_ghi.so_hd_dau_vao = Math.max(0, Number(ban_ghi.so_hd_dau_vao ?? 0) || 0);
  ban_ghi.so_hd_dau_ra = Math.max(0, Number(ban_ghi.so_hd_dau_ra ?? 0) || 0);
  const gc = String(ban_ghi.ghi_chu ?? '');
  ban_ghi.khong_phat_sinh = /không phát sinh/i.test(gc.normalize('NFC'));
}

/* ======== CongNo ======== */

/** Trạng thái suy từ số tiền (`Billing.js:debtStatus_`), chỉ dùng khi nguồn không ghi. */
export function trang_thai_tu_so(tong_tien: bigint, da_thu: bigint, giam_tru: bigint): string {
  const da = da_thu + giam_tru;
  if (da <= 0n) return tong_tien > 0n ? 'chua_thu' : 'da_thu';
  return da >= tong_tien ? 'da_thu' : 'thu_mot_phan';
}

/**
 * Tiền tố và nhãn trong `DienGiai` thành cột có khóa (ADR-007 mục 3.3), kỳ thành
 * `loai_ky` + `ngay_dau_ky`, và các cột tiền về `not null`.
 */
export function chuyen_cong_no(ban_ghi: BanGhi, dong: Dong, ctx: NguCanh, luu_tru: boolean): void {
  const ky = String(ban_ghi.ky);
  ban_ghi.loai_ky = loai_ky_thu(ky);
  ban_ghi.ngay_dau_ky = ngay_dau_ky(ky);
  ban_ghi.luu_tru = luu_tru;
  ban_ghi.gia_han_lan = Math.max(0, Number(ban_ghi.gia_han_lan ?? 0) || 0);

  // Diễn giải: tiền tố `[DVK…]` / `[NOCU]` và nhãn thu theo quý.
  let dien_giai = String(ban_ghi.dien_giai ?? '');
  let nguon = 'nhap_tay';
  let kh_dich_vu_id: string | null = null;
  const tien_to = MAU_TIEN_TO.exec(dien_giai);
  if (tien_to) {
    const ma = tien_to[1]!;
    if (ma.toUpperCase() === 'NOCU') {
      nguon = 'no_cu';
      dien_giai = dien_giai.slice(tien_to[0].length);
    } else if (ctx.ma_hop_le(BANG_KH_DICH_VU).has(ma)) {
      nguon = 'phi_dinh_ky';
      kh_dich_vu_id = id_cua_ma(BANG_KH_DICH_VU, ma);
      dien_giai = dien_giai.slice(tien_to[0].length);
    } else if (/^DVK\d+$/i.test(ma)) {
      canh_bao(
        ctx.issues,
        ctx.sheet,
        ctx.code,
        'DienGiai',
        ma,
        'dvk_mo_coi',
        'Không có dịch vụ khách của mã trong DienGiai, ghi nguồn "nhập tay"',
      );
      dien_giai = dien_giai.slice(tien_to[0].length);
    }
  }
  const quy = MAU_QUY.exec(dien_giai);
  ban_ghi.quy_thu = quy ? `${quy[2]}-Q${quy[1]}` : null;
  if (quy) dien_giai = dien_giai.slice(0, quy.index);
  ban_ghi.nguon = nguon;
  ban_ghi.kh_dich_vu_id = kh_dich_vu_id;
  const dg = dien_giai.trim();
  ban_ghi.dien_giai = dg === '' ? null : dg;

  // Loại giảm trừ từ tiền tố của `LyDoGiamTru` ("<loại>: <lý do> (<họ tên>, dd/MM/yyyy)").
  const ly_do = String(ban_ghi.ly_do_giam_tru ?? '');
  const i = ly_do.indexOf(':');
  const nhan_loai = i < 0 ? '' : ly_do.slice(0, i).trim().normalize('NFC');
  ban_ghi.loai_giam_tru =
    ENUM_CONG_NO.LOAI_GIAM_TRU.ma_cua_nhan[nhan_loai] ??
    (so(ban_ghi.giam_tru) > 0n ? 'dieu_chinh_khac' : null);
  ban_ghi.giam_tru_boi = null;
  ban_ghi.giam_tru_luc = null;

  // Tiền: not null, mặc định 0. `da_thu_khi_lap` tính ở `hau_cong_no` (cần phân bổ phiếu thu).
  for (const c of [
    'don_gia',
    'phu_thu',
    'giam_gia',
    'so_tien',
    'tien_vat',
    'tong_tien',
    'da_thu',
    'giam_tru',
  ]) {
    ban_ghi[c] = chuoi_tien(so(ban_ghi[c]));
  }
  ban_ghi.da_thu_khi_lap = '0';
  vet_tong_tien(ban_ghi, dong, ctx);

  const tong = so(ban_ghi.tong_tien);
  const da_thu = so(ban_ghi.da_thu);
  const giam_tru = so(ban_ghi.giam_tru);
  if (ban_ghi.trang_thai == null) {
    const suy = trang_thai_tu_so(tong, da_thu, giam_tru);
    canh_bao(
      ctx.issues,
      ctx.sheet,
      ctx.code,
      'TrangThai',
      String(dong.TrangThai ?? ''),
      'trang_thai_cn_thieu',
      `Nguồn không ghi trạng thái, suy từ số tiền: ${suy}`,
    );
    ban_ghi.trang_thai = suy;
  }
}

/**
 * CHECK `tong_tien = so_tien + tien_vat` (hệ cũ tính lại khi lưu, `Api.js:622`). Dòng nguồn sửa
 * tay có thể lệch: giữ `tong_tien` và `so_tien` của nguồn (hai số khách nhìn thấy), điều chỉnh
 * `tien_vat` cho khớp và ghi cảnh báo.
 */
function vet_tong_tien(ban_ghi: BanGhi, dong: Dong, ctx: NguCanh): void {
  const so_tien = so(ban_ghi.so_tien);
  const tien_vat = so(ban_ghi.tien_vat);
  const tong = so(ban_ghi.tong_tien);
  if (so_tien + tien_vat === tong) return;
  ban_ghi.tien_vat = chuoi_tien(tong - so_tien);
  canh_bao(
    ctx.issues,
    ctx.sheet,
    ctx.code,
    'TienVAT',
    String(dong.TienVAT ?? ''),
    'lech_tong_tien_cn',
    `TongTien (${tong}) ≠ SoTien + TienVAT (${so_tien + tien_vat}); giữ TongTien, đặt TienVAT = ${tong - so_tien}`,
  );
}

/* ======== NhacNo, DoiChieuCN, GiaHanTT, RuiRoNo ======== */

export function chuyen_nhac_no(ban_ghi: BanGhi, dong: Dong): void {
  const goc = String(dong.Loai ?? '').trim();
  ban_ghi.loai = ban_ghi.loai ?? 'khac';
  ban_ghi.loai_goc = ban_ghi.loai === 'khac' && goc !== 'Khác' && goc !== '' ? goc : null;
}

export function chuyen_doi_chieu(ban_ghi: BanGhi): void {
  for (const c of ['dau_ky', 'phat_sinh', 'da_thu', 'cuoi_ky']) {
    ban_ghi[c] = chuoi_tien(so(ban_ghi[c]));
  }
  ban_ghi.nhac_lan = Math.max(0, Number(ban_ghi.nhac_lan ?? 0) || 0);
  ban_ghi.trang_thai = ban_ghi.trang_thai ?? 'nhap';
}

export function chuyen_gia_han(ban_ghi: BanGhi): void {
  ban_ghi.so_tien = chuoi_tien(so(ban_ghi.so_tien));
  ban_ghi.lan = Math.max(1, Number(ban_ghi.lan ?? 1) || 1);
  ban_ghi.trang_thai = ban_ghi.trang_thai ?? 'cho_duyet';
}

export function chuyen_rui_ro(ban_ghi: BanGhi, dong: Dong, ctx: NguCanh): void {
  const muc = Number(ban_ghi.muc ?? 0) || 0;
  if (muc < 1 || muc > 3) {
    canh_bao(
      ctx.issues,
      ctx.sheet,
      ctx.code,
      'Muc',
      String(dong.Muc ?? ''),
      'muc_rui_ro_la',
      'Mức ngoài 1–3, đặt về 1',
    );
  }
  ban_ghi.muc = Math.min(3, Math.max(1, muc || 1));
  ban_ghi.trang_thai = ban_ghi.trang_thai ?? 'dang_xu_ly';
}

/* ======== Các bước sau khi đã chuyển hết các sheet ======== */

/**
 * `da_thu_khi_lap` = phần `DaThu` **không có phiếu thu** (nợ cũ nhập kèm số đã thu).
 * Phân bổ vượt `DaThu` thì để 0 và cảnh báo `phan_bo_vuot` (ADR-007 mục 7).
 */
export function hau_da_thu_khi_lap(cong_no: BanGhi[], phan_bo: BanGhi[], issues: SoIssue): void {
  const tong_phan_bo = new Map<string, bigint>();
  for (const p of phan_bo) {
    const id = p.cong_no_id;
    if (typeof id !== 'string') continue;
    tong_phan_bo.set(id, (tong_phan_bo.get(id) ?? 0n) + so(p.so_tien));
  }
  for (const c of cong_no) {
    const da_thu = so(c.da_thu);
    const pb = tong_phan_bo.get(String(c.id)) ?? 0n;
    const con = da_thu - pb;
    c.da_thu_khi_lap = chuoi_tien(con > 0n ? con : 0n);
    if (con < 0n) {
      canh_bao(
        issues,
        'CongNo',
        String(c.code),
        'DaThu',
        String(da_thu),
        'phan_bo_vuot',
        `Phân bổ phiếu thu (${pb}) lớn hơn DaThu (${da_thu}); da_thu_khi_lap = 0`,
      );
    }
  }
}

/**
 * Khóa chống trùng lập phí của hệ mới là partial unique `(khach_hang_id, ma_dv, ky)` trên dòng
 * `phi_dinh_ky` (Q6). Hệ cũ có thể sinh trùng khi lập lại tháng đã lưu trữ (🐞, Q19): giữ nguyên
 * mọi số của dòng sau nhưng đổi `nguon` sang `nhap_tay` để không mất dữ liệu.
 */
export function hau_trung_lap_phi(cong_no: BanGhi[], issues: SoIssue): void {
  const da_co = new Set<string>();
  for (const c of cong_no) {
    if (c.nguon !== 'phi_dinh_ky') continue;
    const k = `${String(c.khach_hang_id)}|${String(c.ma_dv ?? '')}|${String(c.ky)}`;
    if (!da_co.has(k)) {
      da_co.add(k);
      continue;
    }
    c.nguon = 'nhap_tay';
    canh_bao(
      issues,
      'CongNo',
      String(c.code),
      'Ky',
      String(c.ky),
      'trung_khoa_lap_phi',
      'Đã có dòng phí định kỳ cùng khách + mã dịch vụ + kỳ; ghi nguồn "nhập tay"',
    );
  }
}

/**
 * Từ S57 hệ mới có partial unique `(khach_hang_id, ky, tong_tien)` trên dòng nợ cũ chưa lưu trữ
 * (`cong_no_no_cu_uq`, khóa `khách|kỳ|tổng tiền` của `Billing.js:debt_oldAnalyze_`). Hệ cũ chặn trùng
 * khi nhập nên hiếm khi trùng; nếu export có, dòng sau giữ nguyên mọi số, chỉ đổi `nguon` sang `nhap_tay`.
 */
export function hau_trung_no_cu(cong_no: BanGhi[], issues: SoIssue): void {
  const da_co = new Set<string>();
  for (const c of cong_no) {
    if (c.nguon !== 'no_cu' || c.luu_tru === true) continue;
    const k = `${String(c.khach_hang_id)}|${String(c.ky)}|${String(c.tong_tien)}`;
    if (!da_co.has(k)) {
      da_co.add(k);
      continue;
    }
    c.nguon = 'nhap_tay';
    canh_bao(
      issues,
      'CongNo',
      String(c.code),
      'Ky',
      String(c.ky),
      'trung_khoa_no_cu',
      'Đã có dòng nợ cũ cùng khách + kỳ + tổng tiền; ghi nguồn "nhập tay"',
    );
  }
}

/** Unique `(khach_hang_id, ky)` của `hoa_don_thang` (hệ cũ chặn ở `Api.js:618`): giữ dòng đầu. */
export function hau_trung_hoa_don_thang(
  ds: BanGhi[],
  issues: SoIssue,
): { giu: BanGhi[]; so_bo: number } {
  const da_co = new Set<string>();
  const giu: BanGhi[] = [];
  let so_bo = 0;
  for (const b of ds) {
    const k = `${String(b.khach_hang_id)}|${String(b.ky)}`;
    if (da_co.has(k)) {
      so_bo++;
      issues.them({
        muc_do: 'loi',
        bang: 'HoaDonThang',
        code: String(b.code),
        cot: 'Ky',
        gia_tri: String(b.ky),
        ma_loi: BO_DONG,
        thong_diep: 'Đã có dòng của khách này trong kỳ, giữ dòng đầu',
      });
      continue;
    }
    da_co.add(k);
    giu.push(b);
  }
  return { giu, so_bo };
}

/**
 * Một hồ sơ rủi ro đang mở cho mỗi khách (`rr_case_`, partial unique của hệ mới).
 * Nguồn có nhiều hồ sơ mở cùng khách thì giữ hồ sơ mới nhất đang mở, các hồ sơ cũ hơn được
 * **đóng** (`da_giai_quyet`) để không mất dòng nào.
 */
export function hau_rui_ro_trung(ds: BanGhi[], issues: SoIssue): void {
  const theo_khach = new Map<string, BanGhi[]>();
  for (const b of ds) {
    if (b.trang_thai === 'da_giai_quyet') continue;
    const k = String(b.khach_hang_id);
    const g = theo_khach.get(k) ?? [];
    g.push(b);
    theo_khach.set(k, g);
  }
  const moc = (b: BanGhi) => String(b.ngay_len_muc ?? b.ngay_vao ?? '') + String(b.code);
  for (const g of theo_khach.values()) {
    if (g.length < 2) continue;
    const giu = [...g].sort((a, b) => (moc(a) < moc(b) ? 1 : -1))[0]!;
    for (const b of g) {
      if (b === giu) continue;
      b.trang_thai = 'da_giai_quyet';
      b.ngay_dong = b.ngay_dong ?? b.ngay_len_muc ?? b.ngay_vao ?? null;
      canh_bao(
        issues,
        'RuiRoNo',
        String(b.code),
        'TrangThai',
        'đang mở',
        'rui_ro_trung_ho_so',
        `Khách đã có hồ sơ rủi ro đang mở (${String(giu.code)}); đóng hồ sơ này`,
      );
    }
  }
}
