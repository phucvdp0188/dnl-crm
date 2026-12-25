/**
 * Đề xuất nội bộ (menu 18). Viết lại `Workflow.js:dx_*` (bản 3.16.26, chưa đối chiếu 3.16.28/29).
 * Quy tắc thuần: danh bạ, ngày, quyền do phía gọi đưa vào. Trạng thái và chế độ duyệt dùng mã của hệ mới.
 *
 * Khác hệ cũ (chủ dự án duyệt 2026-12-25): chi hộ ghi nợ khi đã chi; hoàn ứng nối vào phiếu tạm ứng;
 * không tự xác nhận chi; `DX_CHI` hủy được đề xuất đã duyệt và đảo được phiếu chi.
 */
import { cong_ngay } from './ky.js';
import { ngay_lam_viec_ke_tiep } from './lich-lam-viec.js';
import { LoiNghiepVu } from './loi.js';
import type { MaVaiTro } from './phan-quyen.js';

export type TrangThaiDeXuat =
  'cho_duyet' | 'can_bo_sung' | 'da_duyet' | 'da_chi' | 'tu_choi' | 'da_huy';
export type CheDoDuyet = 'noi_tiep' | 'song_song';
/** Kết quả một cấp duyệt; rỗng là còn chờ. */
export type KetQuaCap = '' | 'duyet' | 'tu_choi' | 'tra_ve' | 'bo_qua';

export type KieuTruong =
  'text' | 'textarea' | 'number' | 'money' | 'date' | 'select' | 'kh' | 'user';

export interface TruongDeXuat {
  k: string;
  t: string;
  type: KieuTruong;
  req?: boolean;
  /** Lựa chọn của `select`, cách nhau bằng xuống dòng hoặc `;`. */
  opts?: string;
  ph?: string;
}

/** `ai`: `QLTT`, `QLTT2`, `ROLE:<mã vai trò>`, `PERM:<mã quyền>`, `ND:<id,id>`. */
export interface CapDuyet {
  ten: string;
  ai: string;
}

export interface ChuyenTiep {
  from: string;
  to: string;
  at: string;
  gc: string;
}

export interface BuocDuyet {
  ten: string;
  ai: string;
  nguoi: string[];
  kq: KetQuaCap;
  gc: string;
  by?: string;
  at?: string;
  fw?: ChuyenTiep[];
}

/** Loại đề xuất đóng vai gì trong cặp tạm ứng – hoàn ứng. */
export type VaiTamUng = 'tam_ung' | 'hoan_ung' | null;
export const TRU_TAM_UNG = 'Trừ vào tạm ứng';

/** Một tài khoản nhân viên. Phía gọi không đưa khách hàng, nhà cung cấp vào danh bạ. */
export interface NguoiDanhBa {
  id: string;
  vai_tro: MaVaiTro;
  quyen: ReadonlySet<string>;
  quan_ly_truc_tiep: string | null;
  hoat_dong: boolean;
}

const duy_nhat = (a: readonly (string | null | undefined)[]): string[] => [
  ...new Set(a.filter((x): x is string => !!x)),
];

/** `dx_resolve_`: người duyệt của một cấp, theo người đề xuất. */
export function nguoi_duyet_cua(
  ai: string,
  nguoi_de_xuat: string,
  danh_ba: readonly NguoiDanhBa[],
): string[] {
  const ma = ai.trim();
  const theo_id = new Map(danh_ba.map((u) => [u.id, u]));
  const con_lam = danh_ba.filter((u) => u.hoat_dong);
  const req = theo_id.get(nguoi_de_xuat);
  let out: (string | null | undefined)[] = [];
  if (ma === 'QLTT') out = [req?.quan_ly_truc_tiep];
  else if (ma === 'QLTT2') {
    out = [theo_id.get(req?.quan_ly_truc_tiep ?? '')?.quan_ly_truc_tiep];
  } else if (ma.startsWith('ROLE:')) {
    out = con_lam.filter((u) => u.vai_tro === ma.slice(5)).map((u) => u.id);
  } else if (ma.startsWith('PERM:')) {
    out = con_lam.filter((u) => u.vai_tro !== 'AD' && u.quyen.has(ma.slice(5))).map((u) => u.id);
  } else if (ma.startsWith('ND:')) out = ma.slice(3).split(/[,;\s]+/);
  const kq = duy_nhat(out).filter((id) => theo_id.get(id)?.hoat_dong);
  return kq.length > 1 ? kq.filter((id) => id !== nguoi_de_xuat) : kq;
}

const TEN_CAP: Readonly<Record<string, string>> = {
  QLTT: 'Quản lý trực tiếp',
  QLTT2: 'Cấp trên của quản lý trực tiếp',
  'ROLE:QL': 'Ban giám đốc / Quản lý',
  'ROLE:AD': 'Quản trị hệ thống',
  'PERM:DX_CHI': 'Kế toán / thủ quỹ (quyền chi tiền)',
};

/**
 * `dx_buildSteps_`: bỏ qua cấp không có người hoặc chỉ có chính người đề xuất; không còn cấp nào thì
 * Quản lý, rồi Admin. Vẫn không có ai thì đề xuất được duyệt ngay.
 *
 * Khác hệ cũ (chủ dự án chốt 2026-12-25): người đề xuất là Quản lý duy nhất thì chuyển Admin. Hệ cũ
 * chỉ hỏi Admin khi không có Quản lý nào, nên đề xuất đó tự duyệt.
 */
export function dung_cap_duyet(
  luong: readonly CapDuyet[],
  nguoi_de_xuat: string,
  danh_ba: readonly NguoiDanhBa[],
): BuocDuyet[] {
  const buoc: BuocDuyet[] = luong.map((f) => {
    const ng = nguoi_duyet_cua(f.ai, nguoi_de_xuat, danh_ba);
    const bo = !ng.length || (ng.length === 1 && ng[0] === nguoi_de_xuat);
    return {
      ten: f.ten || TEN_CAP[f.ai] || 'Duyệt',
      ai: f.ai,
      nguoi: ng,
      kq: bo ? 'bo_qua' : '',
      gc: !bo
        ? ''
        : ng.length
          ? 'Người đề xuất là người duyệt cấp này'
          : 'Chưa có người duyệt cho cấp này',
    };
  });
  if (!buoc.some((s) => !s.kq)) {
    const nguoi_khac = (ai: string) =>
      nguoi_duyet_cua(ai, nguoi_de_xuat, danh_ba).filter((x) => x !== nguoi_de_xuat);
    let adm = nguoi_khac('ROLE:QL');
    if (!adm.length) adm = nguoi_khac('ROLE:AD');
    if (adm.length) {
      buoc.push({ ten: TEN_CAP['ROLE:QL']!, ai: 'ROLE:QL', nguoi: adm, kq: '', gc: '' });
    }
  }
  return buoc;
}

/** Các cấp đang mở: song song là mọi cấp còn chờ, nối tiếp là cấp chờ đầu tiên. */
function cap_dang_mo(che_do: CheDoDuyet, buoc: readonly BuocDuyet[]): BuocDuyet[] {
  const mo = buoc.filter((s) => !s.kq);
  return che_do === 'song_song' ? mo : mo.slice(0, 1);
}

/** `dx_pending_`. */
export function nguoi_dang_cho(
  trang_thai: TrangThaiDeXuat,
  che_do: CheDoDuyet,
  buoc: readonly BuocDuyet[],
): string[] {
  if (trang_thai !== 'cho_duyet') return [];
  return duy_nhat(cap_dang_mo(che_do, buoc).flatMap((s) => s.nguoi));
}

export interface DangDuyet {
  trang_thai: TrangThaiDeXuat;
  che_do: CheDoDuyet;
  nguoi_tao: string;
  buoc: readonly BuocDuyet[];
}

export type ThaoTacDuyet =
  | { act: 'duyet'; ghi_chu?: string }
  | { act: 'tu_choi' | 'tra_ve'; ghi_chu: string }
  | { act: 'chuyen'; den: string; ghi_chu?: string };

export interface KetQuaDuyet {
  buoc: BuocDuyet[];
  /** `da_duyet`: đã đủ cấp, phía gọi làm phần kết thúc (`dx_finish_`). */
  trang_thai: TrangThaiDeXuat;
  nguoi_duyet: string[];
  cap: string;
}

/** `dx_act_`: duyệt, từ chối, trả về, chuyển tiếp. */
export function xu_ly_duyet(
  d: DangDuyet,
  nguoi: string,
  thao_tac: ThaoTacDuyet,
  luc: string,
  danh_ba: readonly NguoiDanhBa[],
): KetQuaDuyet {
  if (d.trang_thai !== 'cho_duyet') {
    throw new LoiNghiepVu('khong_cho_duyet', 'Đề xuất không còn chờ duyệt.');
  }
  const buoc = d.buoc.map((s) => ({ ...s, nguoi: [...s.nguoi], fw: s.fw && [...s.fw] }));
  const step = cap_dang_mo(d.che_do, buoc).find((s) => s.nguoi.includes(nguoi));
  if (!step) throw new LoiNghiepVu('khong_cho_ban', 'Đề xuất này không chờ bạn duyệt.');
  const gc = (thao_tac.ghi_chu ?? '').trim().slice(0, 1000);
  let trang_thai: TrangThaiDeXuat = 'cho_duyet';

  if (thao_tac.act === 'chuyen') {
    const to = danh_ba.find((u) => u.id === thao_tac.den && u.hoat_dong);
    if (!to || to.id === nguoi || to.id === d.nguoi_tao) {
      throw new LoiNghiepVu('nguoi_nhan_chuyen', 'Chọn người nhận chuyển tiếp hợp lệ.');
    }
    step.nguoi = duy_nhat([...step.nguoi.filter((x) => x !== nguoi), to.id]);
    step.fw = [...(step.fw ?? []), { from: nguoi, to: to.id, at: luc, gc }];
  } else {
    if (thao_tac.act !== 'duyet' && !gc) {
      throw new LoiNghiepVu(
        'thieu_ly_do',
        thao_tac.act === 'tu_choi' ? 'Ghi lý do từ chối.' : 'Ghi nội dung cần bổ sung.',
      );
    }
    step.kq = thao_tac.act;
    step.by = nguoi;
    step.at = luc;
    step.gc = gc;
    if (thao_tac.act === 'tu_choi') trang_thai = 'tu_choi';
    else if (thao_tac.act === 'tra_ve') trang_thai = 'can_bo_sung';
    else if (!buoc.some((s) => !s.kq)) trang_thai = 'da_duyet';
  }
  return {
    buoc,
    trang_thai,
    nguoi_duyet: nguoi_dang_cho(trang_thai, d.che_do, buoc),
    cap: step.ten,
  };
}

/** `dx_get_.quyen.huy`: chỉ người đề xuất, khi chưa cấp nào duyệt. */
export function duoc_rut(d: DangDuyet, nguoi: string): boolean {
  return (
    d.nguoi_tao === nguoi &&
    (d.trang_thai === 'cho_duyet' || d.trang_thai === 'can_bo_sung') &&
    !d.buoc.some((s) => s.kq === 'duyet')
  );
}

/** `dx_people_`: người được báo khi có trao đổi. */
export function nguoi_lien_quan(nguoi_tao: string, buoc: readonly BuocDuyet[]): string[] {
  return duy_nhat([
    nguoi_tao,
    ...buoc.flatMap((s) => [s.by, ...(s.kq !== 'bo_qua' ? s.nguoi : [])]),
  ]);
}

/** `dx_canSee_`. `xem_nguoi_tao`: có `DX_XEM` và người đề xuất trong phạm vi quản lý. */
export function duoc_xem(
  d: { nguoi_tao: string; trang_thai: TrangThaiDeXuat; buoc: readonly BuocDuyet[] },
  u: { id: string; la_admin: boolean; xem_nguoi_tao: boolean; dx_chi: boolean },
): boolean {
  if (u.la_admin || d.nguoi_tao === u.id || u.xem_nguoi_tao) return true;
  if (u.dx_chi && (d.trang_thai === 'da_duyet' || d.trang_thai === 'da_chi')) return true;
  return d.buoc.some(
    (s) => s.nguoi.includes(u.id) || s.by === u.id || !!s.fw?.some((f) => f.from === u.id),
  );
}

export type GiaTriBieuMau = string | number;

export interface BieuMauSach {
  du_lieu: Record<string, GiaTriBieuMau>;
  so_tien: number | null;
  ma_kh: string | null;
  tu_ngay: string | null;
  den_ngay: string | null;
  /** Mã khách và nhân viên đã nhập, để phía gọi kiểm tồn tại và phạm vi. */
  khach: string[];
  nhan_vien: { truong: string; id: string }[];
}

function ngay_hop_le(v: string): boolean {
  const t = Date.parse(`${v}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(t) && new Date(t).toISOString().startsWith(v)
  );
}

/** `dx_clean_`: chuẩn hóa theo định nghĩa trường; khóa lạ bị bỏ. */
export function chuan_bieu_mau(
  truong: readonly TruongDeXuat[],
  du_lieu: Readonly<Record<string, unknown>>,
): BieuMauSach {
  const ra: BieuMauSach = {
    du_lieu: {},
    so_tien: null,
    ma_kh: null,
    tu_ngay: null,
    den_ngay: null,
    khach: [],
    nhan_vien: [],
  };
  for (const f of truong) {
    const tho = du_lieu[f.k];
    if (tho !== undefined && tho !== null && !['string', 'number'].includes(typeof tho)) {
      throw new LoiNghiepVu('gia_tri_truong', `"${f.t}" không hợp lệ.`);
    }
    let v: GiaTriBieuMau = (tho as GiaTriBieuMau | null | undefined) ?? '';
    if (f.type === 'number' || f.type === 'money') {
      // Số tiền gửi dạng số phải là số nguyên: bỏ dấu chấm của "1000.5" sẽ thành gấp mười.
      if (f.type === 'money' && typeof v === 'number' && !Number.isInteger(v)) {
        throw new LoiNghiepVu('so_tien_le', `"${f.t}" phải là số nguyên đồng.`);
      }
      const raw = String(v).replace(/[^\d,.-]/g, '');
      if (raw === '') v = '';
      else {
        v = Number(f.type === 'money' ? raw.replace(/[.,]/g, '') : raw.replace(',', '.'));
        if (Number.isNaN(v) || v < 0 || v > Number.MAX_SAFE_INTEGER) {
          throw new LoiNghiepVu('so_khong_am', `"${f.t}" phải là số không âm.`);
        }
      }
    } else if (f.type === 'date') {
      v = String(v).slice(0, 10);
      if (v && !ngay_hop_le(v)) {
        throw new LoiNghiepVu('ngay_khong_hop_le', `"${f.t}" chưa đúng ngày.`);
      }
    } else if (f.type === 'select') {
      v = String(v).trim();
      const opts = String(f.opts ?? '')
        .split(/\r?\n|;/)
        .map((x) => x.trim())
        .filter(Boolean);
      if (v && opts.length && !opts.includes(v)) {
        throw new LoiNghiepVu('lua_chon_khong_hop_le', `"${f.t}": lựa chọn không hợp lệ.`);
      }
    } else if (f.type === 'kh' || f.type === 'user') {
      v = String(v).trim();
      if (v && f.type === 'kh') ra.khach.push(v);
      if (v && f.type === 'user') ra.nhan_vien.push({ truong: f.t, id: v });
    } else {
      v = String(v)
        .trim()
        .slice(0, f.type === 'textarea' ? 3000 : 300);
    }
    if (f.req && v === '') throw new LoiNghiepVu('thieu_truong', `Nhập "${f.t}".`);
    ra.du_lieu[f.k] = v;
    // `DX_MAP`: bốn trường được đưa ra cột riêng.
    if (f.k === 'SoTien') ra.so_tien = v === '' ? null : Number(v);
    if (f.k === 'MaKH') ra.ma_kh = String(v) || null;
    if (f.k === 'TuNgay') ra.tu_ngay = String(v) || null;
    if (f.k === 'DenNgay') ra.den_ngay = String(v) || null;
  }
  if (ra.tu_ngay && ra.den_ngay && ra.den_ngay < ra.tu_ngay) {
    throw new LoiNghiepVu('khoang_ngay', '"Đến ngày" phải sau "Từ ngày".');
  }
  return ra;
}

/** `dx_save_`: loại chi hộ bắt buộc khách và số tiền. */
export function kiem_chi_ho(chi_ho: boolean, b: Pick<BieuMauSach, 'ma_kh' | 'so_tien'>): void {
  if (!chi_ho) return;
  if (!b.ma_kh) throw new LoiNghiepVu('thieu_khach', 'Chọn khách hàng được chi hộ.');
  if (!(Number(b.so_tien) > 0)) {
    throw new LoiNghiepVu('thieu_so_tien', 'Nhập số tiền chi hộ.');
  }
}

const tien_vn = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ngay_vn = (s: string) => s.split('-').reverse().join('/');

/** `dx_title_`. */
export function tieu_de_de_xuat(p: {
  ten_loai: string;
  so_tien: number | null;
  ten_khach: string | null;
  tu_ngay: string | null;
  den_ngay: string | null;
  ho_ten: string;
}): string {
  const bits = [p.ten_loai];
  if (p.so_tien) bits.push(`${tien_vn(p.so_tien)} đ`);
  if (p.ten_khach) bits.push(p.ten_khach);
  if (p.tu_ngay) {
    const den = p.den_ngay && p.den_ngay !== p.tu_ngay ? ` – ${ngay_vn(p.den_ngay)}` : '';
    bits.push(ngay_vn(p.tu_ngay) + den);
  }
  return `${bits.join(' · ')} – ${p.ho_ten}`;
}

/** `dx_finish_`: có thu lại khách không (chọn "Không" ở "Thu lại của khách" thì không tạo nợ). */
export function co_thu_lai(d: {
  chi_ho: boolean;
  ma_kh: string | null;
  so_tien: number | null;
  du_lieu: Readonly<Record<string, unknown>>;
}): boolean {
  return (
    d.chi_ho && !!d.ma_kh && Number(d.so_tien) > 0 && String(d.du_lieu.ThuLai || 'Có') !== 'Không'
  );
}

/** `dx_needPay_`, đọc cấu hình đã chụp lúc gửi. */
export function can_chi_tien(d: {
  can_chi: boolean;
  so_tien: number | null;
  trang_thai: TrangThaiDeXuat;
}): boolean {
  return d.trang_thai === 'da_duyet' && d.can_chi && Number(d.so_tien) > 0;
}

/** Loại cần chi thì ghi nợ chi hộ khi đã chi; không cần chi thì ghi khi duyệt. */
export const luc_ghi_no = (can_chi: boolean): 'duyet' | 'chi' => (can_chi ? 'chi' : 'duyet');

/** `dx_finish_`: diễn giải khoản nợ chi hộ. */
export function dien_giai_chi_ho(
  ma_dx: string,
  du_lieu: Readonly<Record<string, unknown>>,
): string {
  const noi_dung = du_lieu.NoiDung ? `: ${String(du_lieu.NoiDung)}` : '';
  return `Chi hộ ${String(du_lieu.LoaiPhi || 'lệ phí')}${noi_dung} (đề xuất ${ma_dx})`;
}

/** `dx_finish_`: hạn thu khoản chi hộ. Chưa đặt `HanThanhToanDonNgay` thì 7 ngày. */
export function han_thu_chi_ho(
  hom_nay: string,
  so_ngay: unknown,
  ngay_le: ReadonlySet<string>,
): string {
  return ngay_lam_viec_ke_tiep(cong_ngay(hom_nay, Number(so_ngay) || 7), ngay_le);
}

/** Xác nhận chi: người có `DX_CHI`, không phải chính người đề xuất. */
export function kiem_nguoi_chi(d: { nguoi_tao: string }, nguoi: string): void {
  if (d.nguoi_tao === nguoi) {
    throw new LoiNghiepVu(
      'tu_xac_nhan_chi',
      'Không tự xác nhận chi đề xuất của mình. Nhờ người khác có quyền chi tiền.',
    );
  }
}

/** Phiếu hoàn ứng phải chọn phiếu tạm ứng khi nhận bằng cách trừ vào tạm ứng. */
export function can_chon_tam_ung(
  vai: VaiTamUng,
  du_lieu: Readonly<Record<string, unknown>>,
): boolean {
  return vai === 'hoan_ung' && du_lieu.HinhThuc === TRU_TAM_UNG;
}

/** Tạm ứng còn dư = số đã chi trừ phần đã trừ vào hoàn ứng và phần đã thu lại. */
export function con_du_tam_ung(
  so_tien: number,
  quyet_toan: readonly { tru: number; thu: number }[],
): number {
  return quyet_toan.reduce((a, q) => a - q.tru - q.thu, so_tien);
}

export interface QuyetToan {
  /** Trừ vào tạm ứng: không lập phiếu. */
  tru: number;
  /** Phiếu chi phần vượt tạm ứng. */
  chi: number;
  /** Phiếu thu phần tạm ứng thừa, chỉ khi quyết toán hết. */
  thu: number;
}

export function quyet_toan_tam_ung(p: {
  so_tien: number;
  con_du: number;
  het: boolean;
}): QuyetToan {
  if (!(p.con_du > 0)) {
    throw new LoiNghiepVu('tam_ung_het', 'Phiếu tạm ứng này đã được quyết toán hết.');
  }
  const tru = Math.min(p.so_tien, p.con_du);
  return { tru, chi: p.so_tien - tru, thu: p.het ? p.con_du - tru : 0 };
}

export interface LoaiDeXuatMacDinh {
  code: string;
  ten_loai: string;
  nhom: 'nhan_su' | 'tai_chinh' | 'hanh_chinh' | 'nghiep_vu' | 'khac';
  icon: string;
  mo_ta: string;
  truong: TruongDeXuat[];
  luong_duyet: CapDuyet[];
  che_do: CheDoDuyet;
  chi_ho: boolean;
  can_chi: boolean;
  vai_tam_ung: VaiTamUng;
  thu_tu: number;
}

const F = (
  k: string,
  t: string,
  type: KieuTruong = 'text',
  req = false,
  opts?: string,
  ph?: string,
): TruongDeXuat => ({ k, t, type, ...(req && { req }), ...(opts && { opts }), ...(ph && { ph }) });

const QL: CapDuyet = { ten: 'Quản lý trực tiếp', ai: 'QLTT' };
const GD: CapDuyet = { ten: 'Ban giám đốc', ai: 'ROLE:QL' };

/**
 * `dx_mauMacDinh_`: bảy loại của mã cũ. `LDX008` (điều chỉnh sổ) chỉ có trong sheet của công ty, chưa biết
 * định nghĩa: đây là bản tạm, ETL ghi đè bằng định nghĩa thật.
 */
export const LOAI_DE_XUAT_MAC_DINH: readonly LoaiDeXuatMacDinh[] = [
  {
    code: 'LDX001',
    ten_loai: 'Nghỉ phép',
    nhom: 'nhan_su',
    icon: '🌴',
    mo_ta: 'Xin nghỉ phép năm, nghỉ ốm, việc riêng. Nhớ ghi người nhận bàn giao việc.',
    truong: [
      F(
        'LoaiNghi',
        'Loại nghỉ',
        'select',
        true,
        'Phép năm\nNghỉ ốm\nViệc riêng có lương\nKhông lương',
      ),
      F('TuNgay', 'Từ ngày', 'date', true),
      F('DenNgay', 'Đến ngày', 'date', true),
      F('SoNgay', 'Số ngày nghỉ', 'number', true, undefined, 'VD 1 hoặc 0.5'),
      F('BanGiao', 'Người nhận bàn giao việc', 'user'),
      F('LyDo', 'Lý do', 'textarea', true),
    ],
    luong_duyet: [QL, GD],
    che_do: 'noi_tiep',
    chi_ho: false,
    can_chi: false,
    vai_tam_ung: null,
    thu_tu: 1,
  },
  {
    code: 'LDX002',
    ten_loai: 'Tạm ứng',
    nhom: 'tai_chinh',
    icon: '💵',
    mo_ta:
      'Tạm ứng tiền để thực hiện công việc; sau khi chi xong lập đề nghị thanh toán / hoàn ứng.',
    truong: [
      F('SoTien', 'Số tiền tạm ứng (đ)', 'money', true),
      F('MucDich', 'Mục đích', 'textarea', true),
      F('NgayCan', 'Ngày cần tiền', 'date'),
      F('HinhThuc', 'Hình thức nhận', 'select', true, 'Chuyển khoản\nTiền mặt'),
      F('STK', 'Số tài khoản nhận (nếu chuyển khoản)'),
    ],
    luong_duyet: [QL, GD],
    che_do: 'noi_tiep',
    chi_ho: false,
    can_chi: true,
    vai_tam_ung: 'tam_ung',
    thu_tu: 2,
  },
  {
    code: 'LDX003',
    ten_loai: 'Đề nghị chi hộ lệ phí cho khách',
    nhom: 'nghiep_vu',
    icon: '🏛',
    mo_ta:
      'Nộp hộ lệ phí nhà nước cho khách (ĐKKD, công bố, môn bài, khắc dấu…). Đã chi thì ghi công nợ thu lại của khách.',
    truong: [
      F('MaKH', 'Khách hàng', 'kh', true),
      F(
        'LoaiPhi',
        'Loại lệ phí',
        'select',
        true,
        'Lệ phí đăng ký kinh doanh\nPhí công bố thông tin\nLệ phí môn bài\nPhí khắc dấu\nPhí chữ ký số / hóa đơn điện tử\nLệ phí công chứng, chứng thực\nPhí bưu chính, vận chuyển hồ sơ\nKhác',
      ),
      F('SoTien', 'Số tiền (đ)', 'money', true),
      F('NoiDung', 'Nội dung / số hồ sơ', 'text', true),
      F('NgayNop', 'Ngày nộp', 'date'),
      F('ThuLai', 'Thu lại của khách', 'select', true, 'Có\nKhông'),
    ],
    luong_duyet: [QL],
    che_do: 'noi_tiep',
    chi_ho: true,
    can_chi: true,
    vai_tam_ung: null,
    thu_tu: 3,
  },
  {
    code: 'LDX004',
    ten_loai: 'Thanh toán / hoàn ứng chi phí',
    nhom: 'tai_chinh',
    icon: '🧾',
    mo_ta:
      'Thanh toán chi phí đã chi (xăng xe, gửi hồ sơ, văn phòng phẩm…) hoặc hoàn ứng. Đính kèm hóa đơn, chứng từ.',
    truong: [
      F('SoTien', 'Số tiền (đ)', 'money', true),
      F('NoiDung', 'Nội dung chi', 'textarea', true),
      F('MaKH', 'Khách hàng liên quan (nếu có)', 'kh'),
      F('HinhThuc', 'Hình thức nhận', 'select', true, `Chuyển khoản\nTiền mặt\n${TRU_TAM_UNG}`),
    ],
    luong_duyet: [QL, GD],
    che_do: 'noi_tiep',
    chi_ho: false,
    can_chi: true,
    vai_tam_ung: 'hoan_ung',
    thu_tu: 4,
  },
  {
    code: 'LDX005',
    ten_loai: 'Mua sắm',
    nhom: 'hanh_chinh',
    icon: '🛒',
    mo_ta: 'Đề xuất mua thiết bị, văn phòng phẩm, phần mềm…',
    truong: [
      F('HangMuc', 'Hạng mục cần mua', 'textarea', true),
      F('SoLuong', 'Số lượng', 'number'),
      F('SoTien', 'Số tiền dự kiến (đ)', 'money', true),
      F('LyDo', 'Lý do', 'textarea'),
    ],
    luong_duyet: [QL, GD],
    che_do: 'noi_tiep',
    chi_ho: false,
    can_chi: true,
    vai_tam_ung: null,
    thu_tu: 5,
  },
  {
    code: 'LDX006',
    ten_loai: 'Công tác / đi nộp hồ sơ',
    nhom: 'nghiep_vu',
    icon: '🚗',
    mo_ta: 'Đi công tác, đi nộp / nhận hồ sơ tại cơ quan nhà nước, gặp khách.',
    truong: [
      F('NoiDen', 'Nơi đến', 'text', true),
      F('TuNgay', 'Từ ngày', 'date', true),
      F('DenNgay', 'Đến ngày', 'date'),
      F('MaKH', 'Khách hàng liên quan', 'kh'),
      F('MucDich', 'Mục đích', 'textarea', true),
      F('SoTien', 'Chi phí dự kiến (đ)', 'money'),
    ],
    luong_duyet: [QL],
    che_do: 'noi_tiep',
    chi_ho: false,
    can_chi: false,
    vai_tam_ung: null,
    thu_tu: 6,
  },
  {
    code: 'LDX007',
    ten_loai: 'Đề xuất khác',
    nhom: 'khac',
    icon: '📝',
    mo_ta: 'Các đề xuất, kiến nghị khác.',
    truong: [
      F('NoiDung', 'Nội dung đề xuất', 'textarea', true),
      F('SoTien', 'Số tiền (nếu có)', 'money'),
    ],
    luong_duyet: [QL],
    che_do: 'noi_tiep',
    chi_ho: false,
    can_chi: false,
    vai_tam_ung: null,
    thu_tu: 9,
  },
  {
    code: 'LDX008',
    ten_loai: 'Đề nghị điều chỉnh sổ',
    nhom: 'nghiep_vu',
    icon: '📒',
    mo_ta: 'Đề nghị điều chỉnh sổ sách của kỳ đã làm.',
    truong: [
      F('Ky', 'Kỳ cần điều chỉnh', 'text', true, undefined, 'VD 2026-11'),
      F('MaKH', 'Khách hàng (nếu có)', 'kh'),
      F('NoiDung', 'Nội dung điều chỉnh', 'textarea', true),
      F('LyDo', 'Lý do', 'textarea', true),
    ],
    luong_duyet: [QL],
    che_do: 'noi_tiep',
    chi_ho: false,
    can_chi: false,
    vai_tam_ung: null,
    thu_tu: 7,
  },
];
