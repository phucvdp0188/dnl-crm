/**
 * Báo cáo lãi lỗ. Viết lại `Manage.js:pl_months_`, `pl_shift_`, `pl_kyMonths_`, `pl_group_`, `pl_collect_`,
 * `pl_sum_`, `pl_totals_`, `pl_report_` (bản 3.16.26, chưa đối chiếu 3.16.28/29).
 */
import { KHOAN_MUC_HOA_HONG_GT } from './don-hang.js';
import { LoiNghiepVu } from './loi.js';
import { NHAN_NGUON_PHIEU, nguon_phieu, type PhieuNguon } from './thu-chi.js';

export const SO_THANG_TOI_DA = 24;

export const GHI_CHU_LAI_LO =
  'Doanh thu ghi nhận theo kỳ phí (chưa VAT; phí quý / năm chia đều cho các tháng) và theo ngày đơn hàng; hoàn tiền khách là giảm trừ doanh thu; giá vốn = giá nhập dòng đơn; chi phí lấy từ Sổ thu chi theo khoản mục (bỏ khoản trả NCC đã tính giá vốn). Nợ cũ nhập tay không tính vào doanh thu.';

const NHOM = ['Kế toán', 'Thuế', 'Bảo hiểm', 'Pháp lý', 'Sản phẩm số', 'Khác'];

export interface CongNoLaiLo {
  /** `no_cu` không tính doanh thu. */
  nguon: string | null;
  so_tien: number;
  /** `YYYY-MM`, `YYYY-Qn` hoặc `YYYY`. */
  ky: string;
  /** Nhãn nhóm dịch vụ; null → "Khác". */
  nhom: string | null;
}

export interface DongDonLaiLo {
  /** `NgayDangKy` của đơn. Đơn hủy, đơn đã xóa: phía gọi không đưa vào. */
  ngay: string | null;
  /** NCC thu trực tiếp: công ty chỉ nhận hoa hồng (tính ở phiếu thu). */
  ncc_thu: boolean;
  thanh_tien: number;
  thanh_tien_nhap: number;
  nhom: string | null;
}

export interface PhieuLaiLo extends PhieuNguon {
  ngay: string | null;
  loai: string | null;
  so_tien: number;
  co_khach: boolean;
}

export interface TongLaiLo {
  dt: number;
  giam: number;
  thuan: number;
  gv: number;
  gop: number;
  cp: number;
  ln: number;
  thu: number;
  chi: number;
  /** % lợi nhuận trên doanh thu thuần, một chữ số lẻ. */
  bien_ln: number;
}

export interface DongLaiLo {
  ten: string;
  thang: number[];
  tong: number;
  so_sanh: number;
}

export interface BaoCaoLaiLo {
  tu: string;
  den: string;
  thang: string[];
  thang_so_sanh: string[];
  kieu_so_sanh: 'nam' | 'truoc';
  doanh_thu: DongLaiLo[];
  chi_phi: DongLaiLo[];
  theo_thang: TongLaiLo[];
  tong: TongLaiLo;
  tong_so_sanh: TongLaiLo;
  ghi_chu: string;
}

interface Thang {
  dt: Map<string, number>;
  giam: number;
  gv: number;
  cp: Map<string, number>;
  thu: number;
  chi: number;
}

const trong = (): Thang => ({
  dt: new Map(),
  giam: 0,
  gv: 0,
  cp: new Map(),
  thu: 0,
  chi: 0,
});
const cong = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
/** `+ 0` để không ra `-0`. */
const tron = (n: number) => Math.round(n) + 0;

const dang = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;

/** `pl_shift_`. */
function doi_thang(ky: string, n: number): string {
  const t = Number(ky.slice(0, 4)) * 12 + Number(ky.slice(5, 7)) - 1 + n;
  return dang(Math.floor(t / 12), (t % 12) + 1);
}

/** `pl_kyMonths_`: tháng ghi nhận của một kỳ công nợ; quý, năm chia đều. */
export function thang_ghi_nhan(ky: string): string[] {
  let m: RegExpExecArray | null;
  if (/^\d{4}-\d{2}$/.test(ky)) return [ky];
  if ((m = /^(\d{4})-Q([1-4])$/.exec(ky))) {
    const y = Number(m[1]);
    const q = Number(m[2]);
    return [1, 2, 3].map((i) => dang(y, (q - 1) * 3 + i));
  }
  if ((m = /^(\d{4})$/.exec(ky))) {
    const y = Number(m[1]);
    return Array.from({ length: 12 }, (_, i) => dang(y, i + 1));
  }
  if ((m = /^(\d{4}-\d{2})-\d{2}$/.exec(ky))) return [m[1]!];
  return [];
}

/** Khoảng tháng của báo cáo và kỳ so sánh. `den` mặc định tháng này, `tu` mặc định tháng 1 cùng năm. */
export function khoang_lai_lo(p: {
  tu?: string | null;
  den?: string | null;
  so_sanh?: 'nam' | 'truoc' | null;
  hom_nay: string;
}) {
  let den = p.den || p.hom_nay.slice(0, 7);
  let tu = p.tu || `${den.slice(0, 4)}-01`;
  if (tu > den) [tu, den] = [den, tu];
  const thang: string[] = [];
  for (let k = tu; k <= den && thang.length <= SO_THANG_TOI_DA; k = doi_thang(k, 1)) thang.push(k);
  if (thang.length > SO_THANG_TOI_DA) {
    throw new LoiNghiepVu('qua_nhieu_thang', `Chọn tối đa ${SO_THANG_TOI_DA} tháng.`);
  }
  const kieu: 'nam' | 'truoc' = p.so_sanh === 'truoc' ? 'truoc' : 'nam';
  const lui = kieu === 'truoc' ? thang.length : 12;
  return { tu, den, thang, kieu, thang_so_sanh: thang.map((k) => doi_thang(k, -lui)) };
}

/** `pl_collect_`. */
function gom(
  cacThang: readonly string[],
  cong_no: readonly CongNoLaiLo[],
  dong_don: readonly DongDonLaiLo[],
  phieu: readonly PhieuLaiLo[],
): Map<string, Thang> {
  const set = new Map(cacThang.map((k) => [k, trong()]));

  // Phí dịch vụ định kỳ: công nợ, chưa VAT, bỏ nợ cũ nhập tay.
  for (const c of cong_no) {
    if (c.nguon === 'no_cu' || !c.so_tien) continue;
    const ms = thang_ghi_nhan(c.ky);
    for (const k of ms) {
      const o = set.get(k);
      if (o) cong(o.dt, c.nhom || 'Khác', c.so_tien / ms.length);
    }
  }

  // Đơn hàng: tiền hàng chưa VAT theo nhóm dịch vụ; giá vốn = thành tiền nhập.
  for (const l of dong_don) {
    const o = set.get((l.ngay ?? '').slice(0, 7));
    if (!o || l.ncc_thu) continue;
    cong(o.dt, l.nhom || 'Khác', l.thanh_tien);
    o.gv += l.thanh_tien_nhap;
  }

  // Sổ thu chi.
  for (const t of phieu) {
    const o = set.get((t.ngay ?? '').slice(0, 7));
    if (!o) continue;
    const v = t.so_tien;
    const khach = (t.doi_tuong || 'khach_hang') === 'khach_hang';
    if (t.loai === 'chi') {
      o.chi += v;
      // Hoàn tiền đơn cho khách → giảm trừ doanh thu.
      if (t.co_don && khach) {
        o.giam += v;
        continue;
      }
      // Trả NCC: đã tính ở giá vốn đơn hàng.
      if (t.doi_tuong === 'doi_tac' && !t.khoan_muc) continue;
      const nguon = nguon_phieu(t);
      const ten =
        t.khoan_muc ||
        (nguon ? NHAN_NGUON_PHIEU[nguon] : '') ||
        (t.doi_tuong === 'nhan_vien' ? 'Chi cho nhân viên' : 'Chưa phân loại');
      cong(o.cp, ten, v);
    } else {
      o.thu += v;
      // Nhân viên nộp lại tạm ứng thừa: giảm chi phí đã tính lúc chi, không phải doanh thu (khác hệ cũ).
      if (nguon_phieu(t) === 'de_xuat') {
        cong(o.cp, NHAN_NGUON_PHIEU.de_xuat, -v);
        continue;
      }
      if (t.khoan_muc === KHOAN_MUC_HOA_HONG_GT) {
        cong(o.dt, 'Hoa hồng từ NCC', v);
        continue;
      }
      // Tiền khách trả: đã tính ở doanh thu ghi nhận.
      if (t.co_don || t.co_phan_bo || (khach && t.co_khach)) continue;
      cong(o.dt, `Thu khác${t.khoan_muc ? ` – ${t.khoan_muc}` : ''}`, v);
    }
  }
  return set;
}

/** `pl_sum_`. */
function cong_thang(set: ReadonlyMap<string, Thang>, cacThang: readonly string[]): Thang {
  const o = trong();
  for (const k of cacThang) {
    const x = set.get(k);
    if (!x) continue;
    for (const [a, v] of x.dt) cong(o.dt, a, v);
    for (const [a, v] of x.cp) cong(o.cp, a, v);
    o.giam += x.giam;
    o.gv += x.gv;
    o.thu += x.thu;
    o.chi += x.chi;
  }
  return o;
}

/** `pl_totals_`. */
function tong_cong(x: Thang): TongLaiLo {
  let dt = 0;
  for (const v of x.dt.values()) dt += v;
  let cp = 0;
  for (const v of x.cp.values()) cp += v;
  const thuan = dt - x.giam;
  const gop = thuan - x.gv;
  return {
    dt: tron(dt),
    giam: tron(x.giam),
    thuan: tron(thuan),
    gv: tron(x.gv),
    gop: tron(gop),
    cp: tron(cp),
    ln: tron(gop - cp),
    thu: tron(x.thu),
    chi: tron(x.chi),
    bien_ln: thuan ? Math.round(((gop - cp) / thuan) * 1000) / 10 + 0 : 0,
  };
}

/** `pl_report_`. */
export function bao_cao_lai_lo(p: {
  tu?: string | null;
  den?: string | null;
  so_sanh?: 'nam' | 'truoc' | null;
  hom_nay: string;
  cong_no: readonly CongNoLaiLo[];
  dong_don: readonly DongDonLaiLo[];
  phieu: readonly PhieuLaiLo[];
}): BaoCaoLaiLo {
  const k = khoang_lai_lo(p);
  const set = gom([...k.thang, ...k.thang_so_sanh], p.cong_no, p.dong_don, p.phieu);
  const nay = cong_thang(set, k.thang);
  const truoc = cong_thang(set, k.thang_so_sanh);

  const dong = (khoa: 'dt' | 'cp'): DongLaiLo[] =>
    [...new Set([...nay[khoa].keys(), ...truoc[khoa].keys()])]
      .map((ten) => ({
        ten,
        thang: k.thang.map((m) => tron(set.get(m)![khoa].get(ten) ?? 0)),
        tong: tron(nay[khoa].get(ten) ?? 0),
        so_sanh: tron(truoc[khoa].get(ten) ?? 0),
      }))
      .sort((a, b) => b.tong - a.tong);
  const thuTu = (ten: string) => (NHOM.indexOf(ten) < 0 ? 99 : NHOM.indexOf(ten));

  return {
    tu: k.tu,
    den: k.den,
    thang: k.thang,
    thang_so_sanh: k.thang_so_sanh,
    kieu_so_sanh: k.kieu,
    doanh_thu: dong('dt').sort((a, b) => thuTu(a.ten) - thuTu(b.ten) || b.tong - a.tong),
    chi_phi: dong('cp'),
    theo_thang: k.thang.map((m) => tong_cong(set.get(m)!)),
    tong: tong_cong(nay),
    tong_so_sanh: tong_cong(truoc),
    ghi_chu: GHI_CHU_LAI_LO,
  };
}
