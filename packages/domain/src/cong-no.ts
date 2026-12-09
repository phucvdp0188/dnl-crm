/**
 * Công nợ phí dịch vụ: lập phí một tháng, tính lại, trạng thái, phân bổ tiền thu, giảm trừ,
 * đọc kỳ và tiền của nợ cũ (G7–G12 của `docs/golden-test-cong-no.md`).
 *
 * Nguồn: `Billing.js:debt_generate_`, `debt_recalc_`, `debtStatus_`, `cn_tinh_`, `debt_quickPay_`,
 * `cn_adjust_`, `cn_oldKy_`, `cn_quyGroup_`, `debt_view_`.
 * Quyết định: Q6 (chống trùng theo khách + mã dịch vụ + kỳ), Q9 (`con_lai` được âm),
 * Q13 (giảm trừ theo mã quyền `CN_GIAMTRU`, không viết cứng vai trò), Q17 (khách `tam_dung`
 * không có `tam_ngung_no` **vẫn** bị lập phí như hệ cũ).
 *
 * Hàm thuần: không I/O. Phía gọi (lát c) chịu trách nhiệm khóa dòng, cấp mã và ghi.
 */
import { type Ky, type KyQuy, type KyThu, la_ky, loai_ky, ngay_dau_ky, ngay_trong_thang, quy_cua_thang, so_ngay_giua, ky_lien_quan, ky_thu_cua_thang } from './ky.js'; // prettier-ignore
import { LoiNghiepVu } from './loi.js';
import {
  type BoiCanhTinhPhi,
  type DichVuKhach,
  type KetQuaPhi,
  type KhachTinhPhi,
  han_thanh_toan,
  han_thu_quy,
  tinh_phi,
} from './phi-dinh-ky.js';
import { lam_tron_dong } from './tien.js';

/** Trạng thái dòng công nợ (mã enum `TT_CN`). */
export type TrangThaiCongNo = 'cho_so_lieu' | 'chua_thu' | 'thu_mot_phan' | 'da_thu';

/** Nguồn dòng công nợ (mã enum `NGUON_CN`). */
export type NguonCongNo = 'phi_dinh_ky' | 'no_cu' | 'nhap_tay';

export interface KhachLapPhi extends KhachTinhPhi {
  /** Mã enum `TT_KH`. */
  readonly trang_thai?: string | null;
  /** Ngày tạm ngừng dịch vụ do nợ phí (`KhachHang.TamNgungNo`). */
  readonly tam_ngung_no?: string | null;
}

/** Dòng công nợ đã có, phần dùng để chống trùng khi lập phí. */
export interface CongNoDaCo {
  readonly khach_hang_id: string;
  readonly ma_dv?: string | null;
  readonly ky: string;
  readonly kh_dich_vu_id?: string | null;
}

/** Dòng công nợ mới (chưa có `id`, `code`): phía gọi bổ sung cột chuẩn rồi ghi. */
export interface DongCongNoMoi {
  readonly khach_hang_id: string;
  readonly nguon: NguonCongNo;
  readonly kh_dich_vu_id: string;
  readonly ma_dv: string;
  readonly ky: KyThu;
  readonly loai_ky: 'thang' | 'quy' | 'nam';
  readonly ngay_dau_ky: string;
  readonly so_luong_hd: number | null;
  readonly don_gia: number;
  readonly phu_thu: number;
  readonly giam_gia: number;
  readonly so_tien: number;
  readonly thue_vat: string | null;
  readonly tien_vat: number;
  readonly tong_tien: number;
  readonly da_thu_khi_lap: number;
  readonly da_thu: number;
  readonly giam_tru: number;
  readonly con_lai: number;
  readonly han_tt: string;
  readonly trang_thai: TrangThaiCongNo;
  /** `YYYY-Qn` khi khách thu theo quý (thay nhãn "Thu theo Quý" trong `DienGiai`). */
  readonly quy_thu: KyQuy | null;
  readonly ten_dv: string;
  readonly chi_tiet: KetQuaPhi['chi_tiet'];
}

export type LyDoBoQuaLapPhi =
  | 'khach_khong_ton_tai'
  | 'khach_ngung'
  | 'khach_da_thanh_ly'
  | 'khach_tam_ngung_no'
  | 'dich_vu_tam_dung'
  | 'dich_vu_ket_thuc'
  | 'ngoai_hieu_luc'
  | 'chu_ky_khong_lap'
  | 'mot_lan_da_lap'
  | 'da_co_dong_cung_khoa';

export interface KetQuaLapPhi {
  readonly dong: DongCongNoMoi[];
  /** Dịch vụ `mot_lan` vừa lập phí: đóng lại để không thu lại. */
  readonly dich_vu_ket_thuc: { readonly id: string; readonly den_ngay: string }[];
  readonly bo_qua: { readonly kh_dich_vu_id: string; readonly ly_do: LyDoBoQuaLapPhi }[];
  readonly tong_tien: number;
}

/* ===================== G9: trạng thái ===================== */

/**
 * `Billing.js:debtStatus_`: `da` = `da_thu + giam_tru`.
 * `da ≤ 0` → `chua_thu` (hoặc `da_thu` khi tổng tiền 0); `da ≥ tong_tien` → `da_thu`; còn lại `thu_mot_phan`.
 * `cho_so_lieu` do `tinh_phi` đặt, không đi qua công thức này.
 */
export function trang_thai_cong_no(tong_tien: number, da: number): TrangThaiCongNo {
  const d = Number(da) || 0;
  if (d <= 0) return tong_tien > 0 ? 'chua_thu' : 'da_thu';
  return d >= tong_tien ? 'da_thu' : 'thu_mot_phan';
}

/** `Billing.js:cn_tinh_`: `con_lai = tong_tien − da_thu − giam_tru` (có thể âm, Q9). */
export function tinh_dong_cong_no(p: {
  tong_tien: number;
  da_thu: number;
  giam_tru?: number | null;
}): { da_thu: number; con_lai: number; trang_thai: TrangThaiCongNo } {
  const tong = lam_tron_dong(p.tong_tien);
  const da_thu = lam_tron_dong(p.da_thu);
  const giam_tru = lam_tron_dong(p.giam_tru);
  return {
    da_thu,
    con_lai: tong - da_thu - giam_tru,
    trang_thai: trang_thai_cong_no(tong, da_thu + giam_tru),
  };
}

/** Nhãn tuổi nợ (`Billing.js:debt_view_`). */
export type TuoiNo = 'trong_han' | '1_30_ngay' | '31_60_ngay' | 'tren_60_ngay';

export function tuoi_no(p: { con_lai: number; han_tt?: string | null; hom_nay: string }): {
  so_ngay_qua_han: number;
  tuoi_no: TuoiNo;
} {
  const tre = p.con_lai > 0 && p.han_tt ? so_ngay_giua(p.hom_nay, p.han_tt) : 0;
  if (tre <= 0) return { so_ngay_qua_han: 0, tuoi_no: 'trong_han' };
  return {
    so_ngay_qua_han: tre,
    tuoi_no: tre <= 30 ? '1_30_ngay' : tre <= 60 ? '31_60_ngay' : 'tren_60_ngay',
  };
}

/* ===================== G7: lập công nợ một tháng ===================== */

function dong_moi(
  khach: KhachLapPhi,
  dich_vu: DichVuKhach,
  ky: KyThu,
  phi: KetQuaPhi,
  han_tt: string,
  quy_thu: KyQuy | null,
): DongCongNoMoi {
  const trang_thai: TrangThaiCongNo = phi.cho_so_lieu
    ? 'cho_so_lieu'
    : trang_thai_cong_no(phi.tong_tien, 0);
  return {
    khach_hang_id: khach.id,
    nguon: 'phi_dinh_ky',
    kh_dich_vu_id: dich_vu.id,
    ma_dv: dich_vu.ma_dv,
    ky,
    loai_ky: loai_ky(ky)!,
    ngay_dau_ky: ngay_dau_ky(ky),
    so_luong_hd: phi.so_luong_hd,
    don_gia: phi.don_gia,
    phu_thu: phi.phu_thu,
    giam_gia: phi.giam_gia,
    so_tien: phi.so_tien,
    thue_vat: phi.thue_vat,
    tien_vat: phi.tien_vat,
    tong_tien: phi.tong_tien,
    da_thu_khi_lap: 0,
    da_thu: 0,
    giam_tru: 0,
    con_lai: phi.tong_tien,
    han_tt,
    trang_thai,
    quy_thu,
    ten_dv: phi.ten_dv,
    chi_tiet: phi.chi_tiet,
  };
}

/**
 * `Billing.js:debt_generate_` cho tháng `thang`. Thuần: trả danh sách dòng cần tạo, dịch vụ `mot_lan`
 * cần đóng và lý do bỏ qua từng dòng dịch vụ. Phía gọi ghi trong một transaction.
 *
 * Bỏ qua dòng dịch vụ khi: khách không tồn tại / `ngung` / `da_thanh_ly`; khách `tam_dung` **và**
 * `tam_ngung_no ≤ ngày đầu tháng`; dịch vụ `tam_dung`; dịch vụ `ket_thuc` mà `den_ngay` trống hoặc
 * trước đầu tháng; ngoài khoảng hiệu lực; chu kỳ không lập kỳ nào cho tháng này; dịch vụ `mot_lan`
 * đã có dòng phí định kỳ (bất kỳ kỳ nào); đã có dòng cùng khóa `khách | mã dịch vụ | kỳ`
 * (kể cả dòng nhập tay và dòng của dòng dịch vụ khác cùng mã — Q6 giữ hành vi cũ).
 */
export function lap_cong_no_thang(p: {
  thang: Ky;
  khach: readonly KhachLapPhi[];
  dich_vu_khach: readonly DichVuKhach[];
  cong_no_da_co: readonly CongNoDaCo[];
  boi_canh: BoiCanhTinhPhi;
  ngay_le: ReadonlySet<string>;
  chi_khach_hang_id?: string | null;
}): KetQuaLapPhi {
  if (!la_ky(p.thang)) throw new RangeError(`Kỳ tháng không đúng dạng YYYY-MM: ${p.thang}`);
  const dau_thang = `${p.thang}-01`;
  // `Billing.js:debt_generate_` dùng `pEnd = ymd_(y, m, 31)`, và `ymd_` kẹp về ngày cuối tháng
  // thật (tháng 2 → 28/29). Giá trị này vừa để so khoảng hiệu lực, vừa được ghi vào `DenNgay`
  // của dịch vụ "1 lần", nên phải là ngày có thật — lát c ghi vào cột `date`.
  const cuoi_thang = ngay_trong_thang(Number(p.thang.slice(0, 4)), Number(p.thang.slice(5, 7)), 31);
  const han_chung = han_thanh_toan(p.thang, p.ngay_le, p.boi_canh.cau_hinh);

  const khoa_da_co = new Set<string>();
  const dich_vu_da_lap = new Set<string>();
  for (const c of p.cong_no_da_co) {
    khoa_da_co.add(`${c.khach_hang_id}|${c.ma_dv ?? ''}|${c.ky}`);
    if (c.kh_dich_vu_id) dich_vu_da_lap.add(c.kh_dich_vu_id);
  }
  const khach_theo_id = new Map(p.khach.map((k) => [k.id, k]));

  const dong: DongCongNoMoi[] = [];
  const dich_vu_ket_thuc: { id: string; den_ngay: string }[] = [];
  const bo_qua: { kh_dich_vu_id: string; ly_do: LyDoBoQuaLapPhi }[] = [];
  const bo = (id: string, ly_do: LyDoBoQuaLapPhi) => bo_qua.push({ kh_dich_vu_id: id, ly_do });

  for (const s of p.dich_vu_khach) {
    if (p.chi_khach_hang_id && s.khach_hang_id !== p.chi_khach_hang_id) continue;
    const khach = khach_theo_id.get(s.khach_hang_id);
    if (!khach) {
      bo(s.id, 'khach_khong_ton_tai');
      continue;
    }
    if (khach.trang_thai === 'ngung') {
      bo(s.id, 'khach_ngung');
      continue;
    }
    if (khach.trang_thai === 'da_thanh_ly') {
      bo(s.id, 'khach_da_thanh_ly');
      continue;
    }
    // Q17: khách `tam_dung` KHÔNG có `tam_ngung_no` vẫn bị lập phí (giữ hành vi cũ).
    if (khach.trang_thai === 'tam_dung' && khach.tam_ngung_no && khach.tam_ngung_no <= dau_thang) {
      bo(s.id, 'khach_tam_ngung_no');
      continue;
    }
    if (s.trang_thai === 'tam_dung') {
      bo(s.id, 'dich_vu_tam_dung');
      continue;
    }
    if (s.trang_thai === 'ket_thuc' && (!s.den_ngay || s.den_ngay < dau_thang)) {
      bo(s.id, 'dich_vu_ket_thuc');
      continue;
    }
    if ((s.tu_ngay && s.tu_ngay > cuoi_thang) || (s.den_ngay && s.den_ngay < dau_thang)) {
      bo(s.id, 'ngoai_hieu_luc');
      continue;
    }
    const danh_muc =
      p.boi_canh.gia_dich_vu.find((r) => r.ma_dv === s.ma_dv && !r.khach_hang_id && !r.linh_vuc) ?? // prettier-ignore
      p.boi_canh.gia_dich_vu.find((r) => r.ma_dv === s.ma_dv);
    const chu_ky = danh_muc ? danh_muc.chu_ky_thu : 'thang';
    const ky = ky_thu_cua_thang(chu_ky, p.thang);
    if (!ky) {
      bo(s.id, 'chu_ky_khong_lap');
      continue;
    }
    if (chu_ky === 'mot_lan' && dich_vu_da_lap.has(s.id)) {
      bo(s.id, 'mot_lan_da_lap');
      continue;
    }
    const khoa = `${s.khach_hang_id}|${s.ma_dv}|${ky}`;
    if (khoa_da_co.has(khoa)) {
      bo(s.id, 'da_co_dong_cung_khoa');
      continue;
    }
    khoa_da_co.add(khoa);
    dich_vu_da_lap.add(s.id);

    const phi = tinh_phi(p.boi_canh, khach, s, ky);
    const thu_theo_quy = s.ky_thu_phi === 'quy' && la_ky(ky);
    const han_tt = thu_theo_quy
      ? han_thu_quy(s, ky as Ky, p.ngay_le, p.boi_canh.cau_hinh)
      : han_chung;
    dong.push(dong_moi(khach, s, ky, phi, han_tt, thu_theo_quy ? quy_cua_thang(ky as Ky) : null));
    if (chu_ky === 'mot_lan') {
      dich_vu_ket_thuc.push({ id: s.id, den_ngay: s.den_ngay || cuoi_thang });
    }
  }

  return {
    dong,
    dich_vu_ket_thuc,
    bo_qua,
    tong_tien: dong.reduce((a, d) => a + d.tong_tien, 0),
  };
}

/* ===================== G8: tính lại ===================== */

/** Dòng công nợ hiện có, phần cần cho việc tính lại. */
export interface CongNoDeTinhLai {
  readonly id: string;
  readonly khach_hang_id: string;
  readonly ky: KyThu;
  readonly ma_dv?: string | null;
  readonly kh_dich_vu_id?: string | null;
  readonly da_thu: number;
  readonly giam_tru?: number | null;
  readonly trang_thai: TrangThaiCongNo;
  readonly han_tt?: string | null;
}

export interface PatchTinhLai {
  readonly id: string;
  readonly so_luong_hd: number | null;
  readonly don_gia: number;
  readonly phu_thu: number;
  readonly giam_gia: number;
  readonly so_tien: number;
  readonly thue_vat: string | null;
  readonly tien_vat: number;
  readonly tong_tien: number;
  readonly con_lai: number;
  readonly trang_thai: TrangThaiCongNo;
  readonly quy_thu: KyQuy | null;
  readonly ten_dv: string;
  readonly chi_tiet: KetQuaPhi['chi_tiet'];
  /** Chỉ có khi dòng thu theo quý chưa thu đồng nào (hệ cũ đặt lại hạn). */
  readonly han_tt?: string;
}

/**
 * `Billing.js:debt_recalc_(maKH, ky)`: tính lại các dòng **chưa `da_thu`** của khách trong kỳ
 * (kỳ tháng kéo theo quý chứa nó và kỳ năm nếu là tháng 12 — `ky_lien_quan`).
 * Tìm dịch vụ theo `kh_dich_vu_id`; không có thì lấy **dòng dịch vụ đầu tiên cùng `ma_dv`** của khách
 * (nên dòng nhập tay có `ma_dv` cũng bị ghi đè — 🐞 giữ hành vi cũ).
 * `con_lai` có thể âm khi phí mới nhỏ hơn số đã thu (Q9).
 */
export function tinh_lai_cong_no(p: {
  khach: KhachLapPhi;
  ky: KyThu;
  cong_no: readonly CongNoDeTinhLai[];
  dich_vu_khach: readonly DichVuKhach[];
  boi_canh: BoiCanhTinhPhi;
  ngay_le: ReadonlySet<string>;
}): PatchTinhLai[] {
  const cac_ky = new Set<string>(ky_lien_quan(p.ky));
  const ra: PatchTinhLai[] = [];
  for (const c of p.cong_no) {
    if (c.khach_hang_id !== p.khach.id || !cac_ky.has(c.ky) || c.trang_thai === 'da_thu') continue;
    const dich_vu =
      (c.kh_dich_vu_id ? p.dich_vu_khach.find((s) => s.id === c.kh_dich_vu_id) : undefined) ??
      p.dich_vu_khach.find((s) => s.khach_hang_id === p.khach.id && s.ma_dv === c.ma_dv);
    if (!dich_vu) continue;
    const phi = tinh_phi(p.boi_canh, p.khach, dich_vu, c.ky);
    const da = lam_tron_dong(c.da_thu) + lam_tron_dong(c.giam_tru);
    const thu_theo_quy = dich_vu.ky_thu_phi === 'quy' && la_ky(c.ky);
    const patch: PatchTinhLai = {
      id: c.id,
      so_luong_hd: phi.so_luong_hd,
      don_gia: phi.don_gia,
      phu_thu: phi.phu_thu,
      giam_gia: phi.giam_gia,
      so_tien: phi.so_tien,
      thue_vat: phi.thue_vat,
      tien_vat: phi.tien_vat,
      tong_tien: phi.tong_tien,
      con_lai: phi.tong_tien - lam_tron_dong(c.da_thu) - lam_tron_dong(c.giam_tru),
      trang_thai: phi.cho_so_lieu ? 'cho_so_lieu' : trang_thai_cong_no(phi.tong_tien, da),
      quy_thu: thu_theo_quy ? quy_cua_thang(c.ky as Ky) : null,
      ten_dv: phi.ten_dv,
      chi_tiet: phi.chi_tiet,
      ...(thu_theo_quy && !(lam_tron_dong(c.da_thu) > 0)
        ? { han_tt: han_thu_quy(dich_vu, c.ky as Ky, p.ngay_le, p.boi_canh.cau_hinh) }
        : {}),
    };
    ra.push(patch);
  }
  return ra;
}

/* ===================== G10: phân bổ tiền thu ===================== */

export interface CongNoDeThu {
  readonly id: string;
  readonly khach_hang_id: string;
  readonly ky: KyThu;
  readonly han_tt?: string | null;
  readonly con_lai: number;
  readonly trang_thai: TrangThaiCongNo;
}

export interface KetQuaPhanBo {
  readonly so_tien: number;
  readonly phan_bo: { readonly cong_no_id: string; readonly so_tien: number }[];
}

/**
 * `Billing.js:debt_quickPay_` (phần thuần): phân bổ tiền thu cho các dòng công nợ của **một khách**,
 * dòng cũ nhất trước (sắp theo chuỗi `han_tt + ky` tăng dần).
 * Từ chối khi: không chọn dòng nào, ngày thu sau hôm nay, có dòng `cho_so_lieu`, các dòng khác khách,
 * không còn gì phải thu, số tiền ≤ 0 hoặc lớn hơn tổng còn lại.
 */
export function phan_bo_thu(
  dong: readonly CongNoDeThu[],
  so_tien?: number | null,
  ngay?: { readonly ngay_thu?: string | null; readonly hom_nay: string },
): KetQuaPhanBo {
  if (!dong.length) throw new LoiNghiepVu('chua_chon_cong_no', 'Chưa chọn dòng công nợ.');
  if (ngay?.ngay_thu && ngay.ngay_thu > ngay.hom_nay) {
    throw new LoiNghiepVu('ngay_thu_tuong_lai', 'Ngày thu không được sau hôm nay.');
  }
  const khach = dong[0]!.khach_hang_id;
  if (dong.some((d) => d.khach_hang_id !== khach)) {
    throw new LoiNghiepVu(
      'khac_khach_hang',
      'Chỉ thanh toán gộp các dòng công nợ của cùng một khách hàng.',
    );
  }
  if (dong.some((d) => d.trang_thai === 'cho_so_lieu')) {
    throw new LoiNghiepVu('cho_so_lieu', 'Có dòng đang chờ số liệu hóa đơn, chưa thể thu.');
  }
  const con_thu = dong
    .filter((d) => d.con_lai > 0)
    .slice()
    .sort((a, b) => `${a.han_tt ?? ''}${a.ky}`.localeCompare(`${b.han_tt ?? ''}${b.ky}`, 'en'));
  const tong = con_thu.reduce((a, d) => a + d.con_lai, 0);
  if (!tong) {
    throw new LoiNghiepVu('da_thu_du', 'Các dòng đã chọn không còn số tiền phải thu.');
  }
  const tien = so_tien === undefined || so_tien === null ? tong : lam_tron_dong(so_tien);
  if (tien <= 0) throw new LoiNghiepVu('so_tien_khong_hop_le', 'Số tiền thu phải lớn hơn 0.');
  if (tien > tong) {
    throw new LoiNghiepVu(
      'vuot_so_con_lai',
      `Số tiền thu vượt tổng còn phải thu (${tong.toLocaleString('vi-VN')} đ).`,
    );
  }
  let con = tien;
  const phan_bo: { cong_no_id: string; so_tien: number }[] = [];
  for (const d of con_thu) {
    if (con <= 0) break;
    const tra = Math.min(con, d.con_lai);
    con -= tra;
    phan_bo.push({ cong_no_id: d.id, so_tien: tra });
  }
  return { so_tien: tien, phan_bo };
}

/**
 * `Billing.js:cn_quyGroup_`: in đề nghị thanh toán / QR cho **một** dòng của khách thu theo quý thì gom
 * các tháng cùng quý còn phải thu. Chọn nhiều dòng thì giữ nguyên.
 */
export function gom_quy_de_nghi_tt<
  T extends {
    id: string;
    khach_hang_id: string;
    quy_thu?: KyQuy | null;
    con_lai: number;
    trang_thai: TrangThaiCongNo;
  },
>(chon: readonly T[], moi_dong: readonly T[]): T[] {
  if (chon.length !== 1) return [...chon];
  const c = chon[0]!;
  if (!c.quy_thu) return [c];
  const anh_em = moi_dong.filter(
    (x) =>
      x.khach_hang_id === c.khach_hang_id &&
      x.id !== c.id &&
      x.quy_thu === c.quy_thu &&
      x.con_lai > 0 &&
      x.trang_thai !== 'cho_so_lieu',
  );
  return [c, ...anh_em];
}

/* ===================== G11: giảm trừ ===================== */

export type LoaiGiamTru = 'xoa_no' | 'no_dau_ky_da_thu' | 'dieu_chinh_khac';

const LOAI_GIAM_TRU_HOP_LE: readonly LoaiGiamTru[] = [
  'xoa_no',
  'no_dau_ky_da_thu',
  'dieu_chinh_khac',
];

export interface KetQuaGiamTru {
  readonly giam_tru: number;
  readonly loai_giam_tru: LoaiGiamTru | null;
  readonly ly_do_giam_tru: string;
  readonly con_lai: number;
  readonly trang_thai: TrangThaiCongNo;
}

/**
 * `Billing.js:cn_adjust_`: `giam_tru` là **tổng** giảm trừ của dòng (ghi đè, 0 = bỏ giảm trừ),
 * trong `[0, tong_tien − da_thu]`; lý do ≥ 5 ký tự khi > 0; loại ngoài danh sách → `dieu_chinh_khac`.
 * Hệ cũ chặn theo vai trò Admin; hệ mới dùng mã quyền `CN_GIAMTRU` (Q13) nên quyền được kiểm ở tầng API
 * và truyền vào đây bằng `co_quyen`.
 */
export function kiem_giam_tru(p: {
  tong_tien: number;
  da_thu: number;
  trang_thai: TrangThaiCongNo;
  so_tien: number;
  loai?: string | null;
  ly_do?: string | null;
  co_quyen: boolean;
}): KetQuaGiamTru {
  if (!p.co_quyen) {
    throw new LoiNghiepVu(
      'thieu_quyen_giam_tru',
      'Cần quyền giảm trừ công nợ (CN_GIAMTRU) để thực hiện.',
    );
  }
  const tong = lam_tron_dong(p.tong_tien);
  const da_thu = lam_tron_dong(p.da_thu);
  const so = lam_tron_dong(p.so_tien);
  const toi_da = tong - da_thu;
  if (so < 0 || so > toi_da) {
    throw new LoiNghiepVu(
      'giam_tru_ngoai_khoang',
      `Số giảm trừ phải từ 0 đến ${Math.max(0, toi_da).toLocaleString('vi-VN')} đ (tổng tiền trừ số đã thu).`,
    );
  }
  const ly_do = String(p.ly_do ?? '').trim();
  if (so > 0 && ly_do.length < 5) {
    throw new LoiNghiepVu('thieu_ly_do_giam_tru', 'Nhập lý do giảm trừ (tối thiểu 5 ký tự).');
  }
  const loai = LOAI_GIAM_TRU_HOP_LE.includes(p.loai as LoaiGiamTru)
    ? (p.loai as LoaiGiamTru)
    : 'dieu_chinh_khac';
  const tinh = tinh_dong_cong_no({ tong_tien: tong, da_thu, giam_tru: so });
  return {
    giam_tru: so,
    loai_giam_tru: so ? loai : null,
    ly_do_giam_tru: so ? ly_do : '',
    con_lai: tinh.con_lai,
    trang_thai: p.trang_thai === 'cho_so_lieu' ? 'cho_so_lieu' : tinh.trang_thai,
  };
}

/* ===================== G12: nợ cũ ===================== */

function bo_dau(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/**
 * `Billing.js:cn_oldKy_`: đọc kỳ của dòng nợ cũ nhập từ file.
 * Nhận `2024`, `2024-12`, `12/2024`, `Q4/2024`, `Quý 4/2024`, `2024-Q4`, `năm 2024`, `tháng 3/2024`
 * và ngày (lấy tháng). Trống → `''`; không đọc được → `null`.
 */
export function doc_ky_no_cu(gia_tri: unknown): KyThu | '' | null {
  const s = String(gia_tri ?? '').trim();
  if (!s) return '';
  const t = bo_dau(s).replace(/\s+/g, ' ');
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})$/.exec(t))) return m[1] as KyThu;
  if ((m = /^(\d{4})-q([1-4])$/.exec(t))) return `${m[1]}-Q${m[2]}` as KyThu;
  if ((m = /^(?:q|quy) ?([1-4])[/\- ]+(\d{4})$/.exec(t))) return `${m[2]}-Q${m[1]}` as KyThu;
  if ((m = /^(?:nam) (\d{4})$/.exec(t))) return m[1] as KyThu;
  if ((m = /^(?:thang )?(\d{1,2})[/\-.](\d{4})$/.exec(t)) && +m[1]! >= 1 && +m[1]! <= 12) {
    return `${m[2]}-${String(+m[1]!).padStart(2, '0')}` as KyThu;
  }
  if ((m = /^(\d{4})-(\d{1,2})$/.exec(t)) && +m[2]! >= 1 && +m[2]! <= 12) {
    return `${m[1]}-${String(+m[2]!).padStart(2, '0')}` as KyThu;
  }
  const ngay = doc_ngay_nhap(s);
  return ngay ? (ngay.slice(0, 7) as KyThu) : null;
}

/** Số ngày của một tháng; `nam`/`thang` phải là số nguyên, `thang` trong `[1, 12]`. */
function so_ngay_cua_thang(nam: number, thang: number): number {
  return new Date(Date.UTC(nam, thang, 0)).getUTCDate();
}

/**
 * Ghép ngày sau khi đã tách số, **có kiểm hợp lệ**: tháng `1–12` và ngày `1–số ngày của tháng`.
 * Sai thì `null`.
 *
 * Khác có chủ đích (`ngay-nhap-khong-hop-le`): `Sales.js:imp_date_` không kiểm gì, nên
 * `'2024-13-05'` ra `'2024-13-05'` và `cn_oldKy_` biến nó thành kỳ `'2024-13'`. Hệ mới ghi
 * `fin.cong_no.ky` và `han_tt` vào cột có kiểu, nên phải chặn ngay ở domain.
 */
function ngay_hop_le(nam: number, thang: number, ngay: number): string | null {
  if (thang < 1 || thang > 12) return null;
  if (ngay < 1 || ngay > so_ngay_cua_thang(nam, thang)) return null;
  return `${String(nam).padStart(4, '0')}-${String(thang).padStart(2, '0')}-${String(ngay).padStart(2, '0')}`;
}

/**
 * `Sales.js:imp_date_`: `yyyy-MM-dd` (khớp từ đầu chuỗi, nên nhận cả `'2024-03-05 10:00'`),
 * `dd/MM/yyyy` và `dd/MM/yy` (`yy` → `20yy`), và số sê-ri ngày của Sheets (5 chữ số trong
 * khoảng `(20000, 80000)`, mốc 1899-12-30). Trống hoặc không đọc được → `null` (hệ cũ trả `''`).
 */
export function doc_ngay_nhap(gia_tri: unknown): string | null {
  const s = String(gia_tri ?? '').trim();
  if (!s) return null;
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) {
    return ngay_hop_le(+m[1]!, +m[2]!, +m[3]!);
  }
  if ((m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/.exec(s))) {
    const nam = m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!;
    return ngay_hop_le(nam, +m[2]!, +m[1]!);
  }
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n > 20000 && n < 80000) {
      return new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86_400_000)
        .toISOString()
        .slice(0, 10);
    }
  }
  return null;
}
