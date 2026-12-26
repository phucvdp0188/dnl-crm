/**
 * Khảo sát mức hài lòng của khách (menu 14). Port từ `Manage.js` mục "C4. KHẢO SÁT HÀI LÒNG" (bản 3.16.30,
 * chỉ đọc): `KS_MD`, `KS_TC`, `ks_mail_`, `ks_answer_`, `ks_daily_`, `ks_list_`; "dịch vụ kế toán đang dùng"
 * theo `Portal.js:kh_keToan_` và `Tasks.js:kh_activeServices_`. Hàm thuần, không I/O; golden ở
 * `docs/input/golden/khao-sat`.
 */
import { cong_ngay } from './ky.js';

export const TIEU_CHI_KHAO_SAT = [
  'Chất lượng / độ chính xác',
  'Đúng hạn',
  'Thái độ, phản hồi',
  'Tư vấn, hỗ trợ',
] as const;
export type TieuChiKhaoSat = (typeof TIEU_CHI_KHAO_SAT)[number];

export interface CauHinhKhaoSat {
  /** Công tắc tự gửi. */
  bat: boolean;
  sau_ho_so: boolean;
  tre_ngay: number;
  dinh_ky_thang: number;
  /** Điểm từ ngưỡng này trở xuống thì cần xử lý. */
  nguong: number;
  nguong_nps: number;
  han_ngay: number;
  tieu_de: string;
  loi_moi: string;
}

export const CAU_HINH_KHAO_SAT_MAC_DINH: CauHinhKhaoSat = {
  bat: false,
  sau_ho_so: true,
  tre_ngay: 3,
  dinh_ky_thang: 6,
  nguong: 3,
  nguong_nps: 6,
  han_ngay: 30,
  tieu_de: 'Mời Quý khách đánh giá dịch vụ {TenCongTy}',
  loi_moi:
    'Kính gửi Quý khách {TenKH},\n{TenCongTy} rất mong nhận được đánh giá của Quý khách về dịch vụ {DichVu}. Khảo sát chỉ mất khoảng 1 phút; mọi góp ý giúp chúng tôi phục vụ tốt hơn.',
};

/** Số nguyên trong khoảng; ngoài khoảng, 0 hoặc không đọc được thì lấy mặc định (hệ cũ `Number(x) || md`). */
function so_trong(x: unknown, min: number, max: number, md: number): number {
  const n = Math.round(Number(x));
  return Number.isFinite(n) && n !== 0 ? Math.min(max, Math.max(min, n)) : md;
}

/**
 * Cài đặt `KhaoSat_CauHinh`: JSON giữ nguyên khóa của hệ cũ (`bat`, `sauHoSo`, `treNgay`…) để ETL chuyển
 * thẳng. JSON hỏng hoặc thiếu khóa → mặc định.
 */
export function doc_cau_hinh_khao_sat(gia_tri: unknown): CauHinhKhaoSat {
  let o: Record<string, unknown> = {};
  if (typeof gia_tri === 'string' && gia_tri.trim()) {
    try {
      const j: unknown = JSON.parse(gia_tri);
      if (j && typeof j === 'object') o = j as Record<string, unknown>;
    } catch {
      o = {};
    }
  } else if (gia_tri && typeof gia_tri === 'object') {
    o = gia_tri as Record<string, unknown>;
  }
  const md = CAU_HINH_KHAO_SAT_MAC_DINH;
  const co = (x: unknown, m: boolean) =>
    x === undefined || x === null || x === '' ? m : String(x).normalize('NFC') === 'Có';
  const chu = (x: unknown, m: string) => (typeof x === 'string' && x !== '' ? x : m);
  return {
    bat: co(o['bat'], md.bat),
    sau_ho_so: co(o['sauHoSo'], md.sau_ho_so),
    tre_ngay: so_trong(o['treNgay'], 1, 30, md.tre_ngay),
    dinh_ky_thang: so_trong(o['dinhKyThang'], 1, 60, md.dinh_ky_thang),
    nguong: so_trong(o['nguong'], 1, 5, md.nguong),
    nguong_nps: so_trong(o['nguongNPS'], 1, 10, md.nguong_nps),
    han_ngay: so_trong(o['hanNgay'], 1, 365, md.han_ngay),
    tieu_de: chu(o['tieuDe'], md.tieu_de),
    loi_moi: chu(o['loiMoi'], md.loi_moi),
  };
}

export function ghi_cau_hinh_khao_sat(c: CauHinhKhaoSat): string {
  return JSON.stringify({
    bat: c.bat ? 'Có' : 'Không',
    sauHoSo: c.sau_ho_so ? 'Có' : 'Không',
    treNgay: c.tre_ngay,
    dinhKyThang: c.dinh_ky_thang,
    nguong: c.nguong,
    nguongNPS: c.nguong_nps,
    hanNgay: c.han_ngay,
    tieuDe: c.tieu_de,
    loiMoi: c.loi_moi,
  });
}

/** `ks_answer_`: điểm thấp, hoặc NPS thấp kèm điểm ≤ 3. */
export function khao_sat_thap(
  diem: number,
  nps: number | null,
  cfg: Pick<CauHinhKhaoSat, 'nguong' | 'nguong_nps'>,
): boolean {
  return diem <= cfg.nguong || (nps !== null && nps <= cfg.nguong_nps && diem <= 3);
}

/** Chỉ giữ tiêu chí đã biết với điểm 1–5. */
export function chuan_tieu_chi(vao: Readonly<Record<string, unknown>>): Record<string, number> {
  const ra: Record<string, number> = {};
  for (const t of TIEU_CHI_KHAO_SAT) {
    const v = Math.round(Number(vao[t]) || 0);
    if (v >= 1 && v <= 5) ra[t] = v;
  }
  return ra;
}

export interface DongThongKeKhaoSat {
  diem: number | null;
  nps: number | null;
  tieu_chi: Readonly<Record<string, number>> | null;
  trang_thai: string;
}

export interface ThongKeKhaoSat {
  gui: number;
  tra_loi: number;
  ty_le_tra_loi: number;
  diem_tb: number | null;
  /** % người chấm 9–10 trừ % người chấm 0–6. */
  nps: number | null;
  can_xu_ly: number;
  tieu_chi: { ten: string; diem: number }[];
}

const mot_so = (x: number) => Math.round(x * 10) / 10;

export function thong_ke_khao_sat(rows: readonly DongThongKeKhaoSat[]): ThongKeKhaoSat {
  const tl = rows.filter((r) => (r.diem ?? 0) > 0);
  const nps = tl.flatMap((r) => (r.nps === null ? [] : [r.nps]));
  const ung = nps.filter((n) => n >= 9).length;
  const che = nps.filter((n) => n <= 6).length;
  const tc = new Map<string, { s: number; n: number }>();
  for (const r of tl) {
    for (const [ten, diem] of Object.entries(r.tieu_chi ?? {})) {
      const o = tc.get(ten) ?? { s: 0, n: 0 };
      tc.set(ten, { s: o.s + Number(diem), n: o.n + 1 });
    }
  }
  const thu_tu = (t: string) => {
    const i = (TIEU_CHI_KHAO_SAT as readonly string[]).indexOf(t);
    return i < 0 ? TIEU_CHI_KHAO_SAT.length : i;
  };
  return {
    gui: rows.length,
    tra_loi: tl.length,
    ty_le_tra_loi: rows.length ? Math.round((tl.length / rows.length) * 100) : 0,
    diem_tb: tl.length ? mot_so(tl.reduce((a, r) => a + r.diem!, 0) / tl.length) : null,
    nps: nps.length ? Math.round(((ung - che) / nps.length) * 100) : null,
    can_xu_ly: rows.filter((r) => r.trang_thai === 'can_xu_ly').length,
    tieu_chi: [...tc]
      .sort((a, b) => thu_tu(a[0]) - thu_tu(b[0]))
      .map(([ten, o]) => ({ ten, diem: mot_so(o.s / o.n) })),
  };
}

export interface DichVuKeToanKhach {
  tam_dung: boolean;
  tu_ngay: string | null;
  den_ngay: string | null;
}

/**
 * `kh_keToan_` phần đang dùng: dịch vụ kế toán không tạm dừng, đã bắt đầu, chưa kết thúc trước đầu tháng.
 * `tu_ngay` là ngày sớm nhất (null nếu có dịch vụ không ghi ngày, như hệ cũ).
 */
export function ke_toan_dang_dung(
  dich_vu: readonly DichVuKeToanKhach[],
  hom_nay: string,
): { dang: boolean; tu_ngay: string | null } {
  const dau_thang = `${hom_nay.slice(0, 8)}01`;
  const dang = dich_vu.filter(
    (s) =>
      !s.tam_dung &&
      (!s.tu_ngay || s.tu_ngay <= hom_nay) &&
      (!s.den_ngay || s.den_ngay >= dau_thang),
  );
  const tu = dang.map((s) => s.tu_ngay ?? '').sort()[0];
  return { dang: dang.length > 0, tu_ngay: tu || null };
}

export type LoaiKhaoSat = 'sau_ho_so' | 'dinh_ky';

export interface PhieuDaCo {
  khach: string;
  loai: LoaiKhaoSat;
  /** Mã dự án (sau hồ sơ) hoặc tháng `YYYY-MM` (định kỳ). */
  nguon: string;
  /** Ngày gửi, không có thì ngày trả lời (giờ Việt Nam). */
  ngay: string | null;
}

export interface KhachKhaoSat {
  id: string;
  dang_hop_tac: boolean;
  dich_vu_ke_toan: readonly DichVuKeToanKhach[];
}

export interface DuAnXong {
  ma: string;
  khach: string;
  ngay_ket_thuc: string | null;
}

export interface KhaoSatCanGui {
  khach: string;
  loai: LoaiKhaoSat;
  nguon: string;
}

/**
 * `ks_daily_`: sau hồ sơ (dự án hoàn thành từ `tre_ngay` đến 30 ngày trước, mỗi dự án một lần), rồi định kỳ
 * (khách kế toán, lần gửi định kỳ trước đã quá `dinh_ky_thang` × 30,4 ngày và dùng dịch vụ từ trước mốc đó).
 * Chỉ khách đang hợp tác.
 */
export function chon_khao_sat_tu_dong(p: {
  hom_nay: string;
  cfg: Pick<CauHinhKhaoSat, 'sau_ho_so' | 'tre_ngay' | 'dinh_ky_thang'>;
  da_co: readonly PhieuDaCo[];
  du_an: readonly DuAnXong[];
  khach: readonly KhachKhaoSat[];
}): KhaoSatCanGui[] {
  const khoa = (x: { loai: string; nguon: string; khach: string }) =>
    `${x.loai}|${x.nguon}|${x.khach}`;
  const da = new Set(p.da_co.map(khoa));
  const cuoi = new Map<string, string>();
  for (const k of p.da_co) {
    if (k.loai !== 'dinh_ky') continue;
    const ngay = k.ngay ?? p.hom_nay;
    if (ngay > (cuoi.get(k.khach) ?? '')) cuoi.set(k.khach, ngay);
  }
  const theo_id = new Map(p.khach.map((k) => [k.id, k]));
  const ra: KhaoSatCanGui[] = [];

  if (p.cfg.sau_ho_so) {
    const tu = cong_ngay(p.hom_nay, -30);
    const den = cong_ngay(p.hom_nay, -p.cfg.tre_ngay);
    for (const d of p.du_an) {
      const nk = d.ngay_ket_thuc;
      const x = { khach: d.khach, loai: 'sau_ho_so' as const, nguon: d.ma };
      if (!nk || nk > den || nk < tu || da.has(khoa(x))) continue;
      if (!theo_id.get(d.khach)?.dang_hop_tac) continue;
      da.add(khoa(x));
      ra.push(x);
    }
  }

  const moc = cong_ngay(p.hom_nay, -Math.round(p.cfg.dinh_ky_thang * 30.4));
  for (const k of p.khach) {
    if (!k.dang_hop_tac) continue;
    const truoc = cuoi.get(k.id);
    if (truoc && truoc > moc) continue;
    const kt = ke_toan_dang_dung(k.dich_vu_ke_toan, p.hom_nay);
    if (!kt.dang || (kt.tu_ngay && kt.tu_ngay > moc)) continue;
    ra.push({ khach: k.id, loai: 'dinh_ky', nguon: p.hom_nay.slice(0, 7) });
  }
  return ra;
}

/** `ks_mail_`: tiêu đề và lời mời đã điền biến. */
export function dien_thu_khao_sat(
  cfg: Pick<CauHinhKhaoSat, 'tieu_de' | 'loi_moi'>,
  p: { loai: LoaiKhaoSat; nguon: string; ten_khach: string; ten_cong_ty: string },
): { tieu_de: string; loi_moi: string } {
  const dv = p.loai === 'sau_ho_so' ? `hồ sơ ${p.nguon}` : 'kế toán – thuế';
  const dien = (s: string) =>
    s
      .replace(/\{TenKH\}/g, () => p.ten_khach)
      .replace(/\{TenCongTy\}/g, () => p.ten_cong_ty)
      .replace(/\{DichVu\}/g, () => dv);
  return { tieu_de: dien(cfg.tieu_de), loi_moi: dien(cfg.loi_moi) };
}
