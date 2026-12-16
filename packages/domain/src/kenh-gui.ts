/**
 * Chọn kênh gửi tin cho khách: cửa sổ Zalo, người nhận, kế hoạch gửi, giữ kết nối, mã liên kết.
 * Quy tắc Z20–Z54, Z60–Z61 của `docs/legacy-map-tich-hop.md`; thiết kế ADR-010 mục 4.4.
 *
 * Nguồn: `Zalo.js:zl_window_`, `zl_sync_`, `zl_phone_`, `zl_prefix_`; `ZaloKH.js:zlkh_contacts_`,
 * `zlkh_wants_`, `zlkh_matrix_`, `zlkh_status_`, `zlkh_notify_`, `zlkh_keepAlive_`, `zlkh_onMsg_`;
 * `Leads.js:kh_mailTo_`.
 *
 * Quyết định đã duyệt 2026-12-15: Q13 không có Zalo cho nhân viên; Q14 ZNS chỉ là dự phòng của loại
 * `zns='loi'` khi đã cấu hình mẫu; Q15 bỏ thư gộp; Q16 mã mới sinh ở API (ở đây chỉ đọc mã);
 * Q17 tối đa 5 lần nhắn mã sai; Q18 liên kết theo doanh nghiệp vẫn gửi được, không tạo mới.
 *
 * Hàm thuần: không gọi mạng, không đọc đồng hồ. Thời điểm (`now`) và cấu hình là tham số.
 */
import { cong_ngay, ngay_viet_nam } from './ky.js';
import { viet_tien } from './tien.js';

const GIO = 3_600_000;
const NGAY = 86_400_000;

/* ============ Cửa sổ tương tác (Z20–Z24) ============ */

export interface CauHinhCuaSo {
  /** Số ngày cửa sổ kể từ lần khách nhắn vào OA (`ZaloSoNgay`, 1–30). */
  readonly so_ngay: number;
  /** Biên an toàn trước khi cửa sổ đóng (`ZaloAnToanGio`, 0–72 giờ). */
  readonly an_toan_gio: number;
}

export const CUA_SO_MAC_DINH: CauHinhCuaSo = { so_ngay: 7, an_toan_gio: 12 };

function trong_khoang(gia_tri: unknown, tu: number, den: number, mac_dinh: number): number {
  if (gia_tri === null || gia_tri === undefined || gia_tri === '') return mac_dinh;
  const n = Number(gia_tri);
  return Number.isFinite(n) && n >= tu && n <= den ? n : mac_dinh;
}

/** `zl_save_`: ngoài khoảng cho phép thì hệ cũ từ chối lưu; ở đây dùng mặc định. */
export function chuan_cau_hinh_cua_so(tho: {
  so_ngay?: unknown;
  an_toan_gio?: unknown;
}): CauHinhCuaSo {
  return {
    so_ngay: trong_khoang(tho.so_ngay, 1, 30, CUA_SO_MAC_DINH.so_ngay),
    an_toan_gio: trong_khoang(tho.an_toan_gio, 0, 72, CUA_SO_MAC_DINH.an_toan_gio),
  };
}

export interface LienKetZalo {
  readonly zalo_uid: string | null;
  /** Lần cuối khách nhắn vào OA. */
  readonly zalo_tuong_tac_cuoi: Date | null;
}

export interface CuaSoZalo {
  readonly da_lien_ket: boolean;
  readonly mo: boolean;
  /** Số giờ còn lại sau khi trừ biên an toàn; null khi chưa liên kết hoặc chưa từng nhắn. */
  readonly con_gio: number | null;
  readonly het_luc: Date | null;
}

/** Z20, Z21 (`zl_window_`): mở khi `floor((hết hạn − biên − now) / 1 giờ) > 0`. */
export function cua_so_zalo(
  lk: LienKetZalo | null | undefined,
  now: Date,
  ch: CauHinhCuaSo = CUA_SO_MAC_DINH,
): CuaSoZalo {
  if (!lk?.zalo_uid) return { da_lien_ket: false, mo: false, con_gio: null, het_luc: null };
  if (!lk.zalo_tuong_tac_cuoi) {
    return { da_lien_ket: true, mo: false, con_gio: null, het_luc: null };
  }
  const han = lk.zalo_tuong_tac_cuoi.getTime() + ch.so_ngay * NGAY;
  const con_gio = Math.floor((han - ch.an_toan_gio * GIO - now.getTime()) / GIO);
  return { da_lien_ket: true, mo: con_gio > 0, con_gio, het_luc: new Date(han) };
}

/** Z22 (`zl_sync_`): chỉ tin **khách nhắn vào** mới dời mốc tương tác, và chỉ dời tới. */
export function tuong_tac_moi(
  cu: Date | null,
  tin: { readonly tu_oa: boolean; readonly luc: Date },
): Date | null {
  if (tin.tu_oa) return cu;
  return cu && cu.getTime() >= tin.luc.getTime() ? cu : tin.luc;
}

/** `ZALO_TOKEN_ERR`: mã lỗi token, phải làm mới token rồi thử lại (Z8). */
export const MA_LOI_TOKEN_ZALO: readonly number[] = [-216, -124, -14014, -14011, -14012, -118];

export function la_loi_token_zalo(ma: number): boolean {
  return MA_LOI_TOKEN_ZALO.includes(ma);
}

/**
 * Z23 (`zlkh_notify_`): Zalo **trả** mã lỗi không phải token khi gửi tin tư vấn → coi cửa sổ đã đóng
 * (xóa `zalo_tuong_tac_cuoi`). Lỗi mạng không có mã thì không gọi hàm này.
 */
export function loi_dong_cua_so(ma: number): boolean {
  return ma !== 0 && !la_loi_token_zalo(ma);
}

export interface NguoiZalo extends LienKetZalo {
  readonly ten: string;
}

export interface TrangThaiZaloDoanhNghiep {
  readonly da_lien_ket: boolean;
  readonly mo: boolean;
  readonly con_gio: number | null;
  readonly tuong_tac_cuoi: Date | null;
  readonly het_luc: Date | null;
  readonly ten: string;
  readonly uid: string;
  /** Số người (kể cả liên kết kiểu cũ) đã liên kết / đang mở. */
  readonly so: number;
  readonly so_mo: number;
}

/** Z24 (`zlkh_status_`): trạng thái tốt nhất trong các người liên hệ và liên kết kiểu cũ. */
export function trang_thai_zalo_dn(
  lien_he: readonly NguoiZalo[],
  lien_ket_cu: NguoiZalo | null,
  now: Date,
  ch: CauHinhCuaSo = CUA_SO_MAC_DINH,
): TrangThaiZaloDoanhNghiep {
  let tot: { o: NguoiZalo; w: CuaSoZalo } | null = null;
  let so = 0;
  let so_mo = 0;
  const luc = (o: NguoiZalo) => o.zalo_tuong_tac_cuoi?.getTime() ?? 0;
  const ds = [...lien_he];
  if (lien_ket_cu?.zalo_uid && !lien_he.some((x) => x.zalo_uid === lien_ket_cu.zalo_uid)) {
    ds.push(lien_ket_cu);
  }
  for (const o of ds) {
    const w = cua_so_zalo(o, now, ch);
    if (!w.da_lien_ket) continue;
    so++;
    if (w.mo) so_mo++;
    const hon =
      !tot ||
      (w.mo && (!tot.w.mo || (w.con_gio ?? 0) > (tot.w.con_gio ?? 0))) ||
      (!tot.w.mo && !w.mo && luc(o) > luc(tot.o));
    if (hon) tot = { o, w };
  }
  return {
    da_lien_ket: so > 0,
    mo: tot?.w.mo ?? false,
    con_gio: tot?.w.con_gio ?? null,
    tuong_tac_cuoi: tot?.o.zalo_tuong_tac_cuoi ?? null,
    het_luc: tot?.w.het_luc ?? null,
    ten: tot?.o.ten ?? '',
    uid: tot?.o.zalo_uid ?? '',
    so,
    so_mo,
  };
}

/* ============ Người nhận và loại tin (Z30–Z33) ============ */

export type KenhTin = '' | 'Chỉ Email' | 'Chỉ Zalo';

export interface HoSoLienHe extends LienKetZalo {
  readonly id: string;
  readonly ho_ten: string;
  readonly chuc_danh: string | null;
  readonly email: string | null;
  readonly sdt: string | null;
  readonly zalo_uu_tien_email: boolean;
}

/** Một dòng gắn người liên hệ với doanh nghiệp (`KH_LienHe`, `crm.khach_hang_lien_he`). */
export interface GanLienHe {
  readonly nguoi: HoSoLienHe;
  readonly vai_tro: string | null;
  readonly kenh_tin: string | null;
  /** Loại tin riêng của người này (khóa như hệ cũ: `duyetBC`, `chungTu`…). */
  readonly loai_tin: readonly string[] | null;
  readonly nhan_thong_bao: boolean;
}

export interface NguoiNhanTin extends HoSoLienHe {
  /** Người liên hệ chính của doanh nghiệp. */
  readonly chinh: boolean;
  readonly vai_tro: string;
  readonly kenh_tin: string;
  readonly loai_tin: readonly string[];
  readonly nhan_thong_bao: boolean;
}

/** Z30 (`zlkh_contacts_`): người liên hệ đã gắn cộng người chính; mỗi người một lần (dòng đầu). */
export function gom_nguoi_lien_he(
  gan: readonly GanLienHe[],
  chinh: HoSoLienHe | null,
): NguoiNhanTin[] {
  const ra: NguoiNhanTin[] = [];
  const da = new Set<string>();
  for (const g of gan) {
    if (da.has(g.nguoi.id)) continue;
    da.add(g.nguoi.id);
    ra.push({
      ...g.nguoi,
      chinh: chinh?.id === g.nguoi.id,
      vai_tro: g.vai_tro || g.nguoi.chuc_danh || '',
      kenh_tin: g.kenh_tin ?? '',
      loai_tin: (g.loai_tin ?? []).map((x) => x.trim()).filter(Boolean),
      nhan_thong_bao: g.nhan_thong_bao,
    });
  }
  if (chinh && !da.has(chinh.id)) {
    ra.push({
      ...chinh,
      chinh: true,
      vai_tro: 'Chủ DN',
      kenh_tin: '',
      loai_tin: [],
      nhan_thong_bao: false,
    });
  }
  return ra;
}

export type LoaiTinKhach =
  | 'duyetBC'
  | 'daNop'
  | 'chungTu'
  | 'thanhToan'
  | 'giaHan'
  | 'dichVu'
  | 'chat'
  | 'khac'
  | 'gioiThieu'
  | 'hoaHong'
  | 'doiChieu';

export interface DongBangKenh {
  readonly ten: string;
  /** `kh`: tin cho khách; `dt`: tin cho đối tác. */
  readonly nhom: 'kh' | 'dt';
  /** Vai trò nhận mặc định, cách nhau dấu phẩy. */
  readonly vai_tro: string;
  readonly zalo: boolean;
  /** `song_song`: luôn gửi; `loi`: chỉ khi Zalo và ZNS không gửi được. */
  readonly email: 'khong' | 'song_song' | 'loi';
  readonly zns: 'khong' | 'loi';
  /** Tin gấp. Từ Q15 (bỏ thư gộp) không còn ảnh hưởng giờ gửi. */
  readonly gap: boolean;
}

export type BangKenh = Readonly<Record<LoaiTinKhach, DongBangKenh>>;

function dong(
  ten: string,
  nhom: 'kh' | 'dt',
  vai_tro: string,
  email: DongBangKenh['email'],
  zns: DongBangKenh['zns'],
  gap: boolean,
): DongBangKenh {
  return { ten, nhom, vai_tro, zalo: true, email, zns, gap };
}

/** Z31 (`ZLKH_LOAI`): 11 loại tin × kênh mặc định. */
export const BANG_KENH_MAC_DINH: BangKenh = {
  duyetBC: dong(
    'Đề nghị duyệt báo cáo / tờ khai',
    'kh',
    'Kế toán, Giám đốc',
    'song_song',
    'loi',
    true,
  ),
  daNop: dong('Báo cáo đã nộp thành công', 'kh', 'Giám đốc, Kế toán', 'song_song', 'khong', false),
  chungTu: dong('Chứng từ còn thiếu', 'kh', 'Kế toán', 'song_song', 'khong', false),
  thanhToan: dong(
    'Đề nghị thanh toán / phí đến hạn',
    'kh',
    'Giám đốc, Thủ quỹ, Kế toán',
    'song_song',
    'loi',
    true,
  ),
  giaHan: dong('Gia hạn dịch vụ', 'kh', 'Giám đốc', 'song_song', 'khong', false),
  dichVu: dong('Cập nhật dịch vụ', 'kh', 'Giám đốc, Kế toán', 'song_song', 'khong', true),
  chat: dong('Nhân viên nhắn khách (chat)', 'kh', '', 'loi', 'khong', true),
  khac: dong('Tin khác', 'kh', '', 'loi', 'loi', true),
  gioiThieu: dong('Giới thiệu khách cho đối tác', 'dt', '', 'song_song', 'khong', true),
  hoaHong: dong('Hoa hồng đã chuyển', 'dt', '', 'song_song', 'khong', false),
  doiChieu: dong('Đối chiếu công nợ', 'dt', '', 'song_song', 'khong', false),
};

/** Loại tin không có trong bảng thì coi là `khac`. */
export function chuan_loai_tin(loai: string | null | undefined): LoaiTinKhach {
  return loai && Object.hasOwn(BANG_KENH_MAC_DINH, loai) ? (loai as LoaiTinKhach) : 'khac';
}

function co_khong(gia_tri: unknown, mac_dinh: boolean): boolean {
  if (gia_tri === undefined || gia_tri === null) return mac_dinh;
  return Boolean(gia_tri) && gia_tri !== '0';
}

function cach_email(gia_tri: unknown, mac_dinh: DongBangKenh['email']): DongBangKenh['email'] {
  if (gia_tri === 1 || gia_tri === '1' || gia_tri === true || gia_tri === 'song_song') {
    return 'song_song';
  }
  if (gia_tri === 0 || gia_tri === '0' || gia_tri === false || gia_tri === 'khong') return 'khong';
  return gia_tri === 'loi' ? 'loi' : mac_dinh;
}

/**
 * `zlkh_matrix_`: phủ cài đặt đã lưu (dạng hệ cũ `{ <loai>: { vt, zalo, email, zns, gap } }`, chuỗi
 * JSON hoặc object) lên bảng mặc định. Trống hoặc hỏng → mặc định.
 */
export function bang_kenh(cai_dat: unknown): BangKenh {
  let luu: unknown = cai_dat;
  if (typeof cai_dat === 'string') {
    try {
      luu = JSON.parse(cai_dat || '{}');
    } catch {
      luu = {};
    }
  }
  const o = (luu && typeof luu === 'object' ? luu : {}) as Record<
    string,
    Record<string, unknown> | undefined
  >;
  const ra = {} as Record<LoaiTinKhach, DongBangKenh>;
  for (const k of Object.keys(BANG_KENH_MAC_DINH) as LoaiTinKhach[]) {
    const d = BANG_KENH_MAC_DINH[k];
    const s = o[k] ?? {};
    ra[k] = {
      ten: d.ten,
      nhom: d.nhom,
      vai_tro: s['vt'] !== undefined ? String(s['vt']) : d.vai_tro,
      zalo: co_khong(s['zalo'], d.zalo),
      email: cach_email(s['email'], d.email),
      zns: s['zns'] ? (s['zns'] === 'loi' ? 'loi' : 'khong') : d.zns,
      gap: co_khong(s['gap'], d.gap),
    };
  }
  return ra;
}

/** `zlkh_norm_`. */
function chuan_vai_tro(s: string): string {
  return s.toLowerCase().normalize('NFC').trim();
}

function khop_vai_tro(vai_tro: string, can: readonly string[]): boolean {
  const v = chuan_vai_tro(vai_tro);
  return can.some(
    (x) => v.includes(x) || (x === 'giám đốc' && /chủ dn|chủ doanh nghiệp|đại diện/.test(v)),
  );
}

/**
 * Z32 (`zlkh_wants_`): danh sách loại tin riêng → theo vai trò trong bảng kênh (không ai khớp thì
 * người chính / người 🔔) → loại không có vai trò: người chính, người 🔔, hoặc người duy nhất.
 */
export function nhan_loai_tin(
  ct: NguoiNhanTin,
  loai: LoaiTinKhach,
  bang: BangKenh,
  tat_ca: readonly NguoiNhanTin[],
): boolean {
  if (ct.loai_tin.length) return ct.loai_tin.includes(loai);
  const can = bang[loai].vai_tro.split(/[,;]+/).map(chuan_vai_tro).filter(Boolean);
  if (can.length) {
    if (khop_vai_tro(ct.vai_tro, can)) return true;
    const co_nguoi_khop = tat_ca.some((o) => !o.loai_tin.length && khop_vai_tro(o.vai_tro, can));
    return !co_nguoi_khop && (ct.chinh || ct.nhan_thong_bao);
  }
  return ct.chinh || ct.nhan_thong_bao || tat_ca.length === 1;
}

/** Z32, Z33: người được chọn; không ai được chọn thì gửi người chính. */
export function chon_nguoi_nhan(
  ds: readonly NguoiNhanTin[],
  loai: LoaiTinKhach,
  bang: BangKenh,
): NguoiNhanTin[] {
  const chon = ds.filter((ct) => nhan_loai_tin(ct, loai, bang, ds));
  return chon.length ? chon : ds.filter((ct) => ct.chinh);
}

/**
 * Địa chỉ email cho một loại tin: người được chọn theo loại tin (`chon_nguoi_nhan`), không ai có email thì
 * email hồ sơ doanh nghiệp. Người đặt "Chỉ Zalo" không nhận email; mọi người được chọn đều "Chỉ Zalo" thì
 * không gửi (`chi_zalo`).
 */
export function email_theo_loai_tin(
  ds: readonly NguoiNhanTin[],
  loai: LoaiTinKhach,
  bang: BangKenh,
  email_khach: string | null,
): { den: string[]; chi_zalo: boolean } {
  const chon = chon_nguoi_nhan(ds, loai, bang);
  const nhan = chon.filter((ct) => ct.kenh_tin !== 'Chỉ Zalo');
  if (chon.length && !nhan.length) return { den: [], chi_zalo: true };
  const den = nhan.map((ct) => (ct.email ?? '').trim().toLowerCase()).filter(la_email);
  if (den.length) return { den: [...new Set(den)], chi_zalo: false };
  const ho_so = (email_khach ?? '').trim();
  return { den: ho_so.split(/\s*[,;]\s*/).filter(la_email), chi_zalo: false };
}

/* ============ Kế hoạch gửi (Z40–Z46) ============ */

/** `zlkh_emailOk_`. */
function la_email(e: string): boolean {
  return /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]{2,}$/.test(e);
}

/**
 * `kh_mailTo_`: email người 🔔 → email trên hồ sơ doanh nghiệp → email người chính. Trả địa chỉ
 * hợp lệ (bản cũ trả chuỗi thô rồi nơi gửi lọc; hồ sơ có email sai thì không rơi xuống người chính).
 */
export function email_nhan_cua_khach(
  ds: readonly NguoiNhanTin[],
  email_khach: string | null,
): string[] {
  const nhan = [
    ...new Set(
      ds
        .filter((ct) => ct.nhan_thong_bao)
        .map((ct) => (ct.email ?? '').trim())
        .filter(la_email)
        .map((e) => e.toLowerCase()),
    ),
  ];
  if (nhan.length) return nhan;
  const ho_so = (email_khach ?? '').trim();
  if (ho_so) return ho_so.split(/\s*,\s*/).filter(la_email);
  const chinh = (ds.find((ct) => ct.chinh)?.email ?? '').trim();
  return la_email(chinh) ? [chinh] : [];
}

/** Z41 (`zl_phone_`): số đầu trong ô, chỉ chữ số, về dạng `84…`; không dùng được → `''`. */
export function so_dien_thoai_zns(sdt: string | null | undefined): string {
  const p = (sdt ?? '').split(/[,;/]/)[0]!.replace(/\D/g, '');
  if (p.startsWith('84')) return p;
  if (p.startsWith('0')) return `84${p.slice(1)}`;
  return p.length >= 9 ? `84${p}` : '';
}

/** `tracking_id` của ZNS. */
export function ma_theo_doi_zns(ma_khach: string, now: Date): string {
  return `${ma_khach}_${now.getTime()}`;
}

export interface DauVaoGui {
  readonly loai: string;
  readonly noi_dung: string;
  readonly url?: string;
  /** Chữ trên nút mở `url`. */
  readonly nut?: string;
  readonly khach: {
    readonly ma: string;
    readonly ten: string;
    readonly sdt: string | null;
    readonly email: string | null;
  };
  readonly lien_he: readonly NguoiNhanTin[];
  /** Liên kết kiểu cũ theo doanh nghiệp (Q18). */
  readonly lien_ket_cu: NguoiZalo | null;
  readonly bang: BangKenh;
  readonly zalo_bat: boolean;
  /** Mẫu ZNS đã cấu hình; null = chưa có (Q14). */
  readonly zns: {
    readonly mau_id: string;
    readonly du_lieu: Readonly<Record<string, string>>;
  } | null;
  /** `emailFallback`: người gọi cho phép gửi email. Mặc định true. */
  readonly cho_phep_email?: boolean;
  /** Người gọi đã tự gửi email (`daEmail`). */
  readonly da_gui_email?: boolean;
  readonly now: Date;
  readonly cua_so: CauHinhCuaSo;
}

export interface TinTuVan {
  readonly uid: string;
  /** null: liên kết kiểu cũ. */
  readonly lien_he_id: string | null;
  readonly ten: string;
  readonly noi_dung: string;
  readonly nut: { readonly tieu_de: string; readonly url: string } | null;
}

export interface KeHoachGui {
  readonly loai: LoaiTinKhach;
  readonly nguoi_nhan: readonly NguoiNhanTin[];
  /** Bước đầu: mỗi Zalo uid một tin. */
  readonly tin_zalo: readonly TinTuVan[];
  /** Đã liên kết nhưng cửa sổ đóng. */
  readonly khong_gui_zalo: readonly { readonly lien_he_id: string | null; readonly ten: string }[];
  /** Dự phòng: **chỉ gửi khi không tin tư vấn nào thành công**. */
  readonly zns: {
    readonly sdt: string;
    readonly mau_id: string;
    readonly du_lieu: Readonly<Record<string, string>>;
  } | null;
  /** `ngay`: gọi `email_theo_ket_qua` luôn; `sau_zalo`: chờ kết quả Zalo / ZNS. */
  readonly email_khi: 'ngay' | 'sau_zalo' | 'khong';
}

function du_lieu_zns(dv: DauVaoGui, mau: Readonly<Record<string, string>>) {
  const [nam, thang, ngay] = ngay_viet_nam(dv.now).split('-');
  const bien: Record<string, string> = {
    TenKH: dv.khach.ten,
    MaKH: dv.khach.ma,
    NoiDung: dv.noi_dung.slice(0, 300),
    Link: dv.url ?? '',
    Ngay: `${ngay}/${thang}/${nam}`,
  };
  return Object.fromEntries(
    Object.entries(mau).map(([k, v]) => [
      k,
      String(v).replace(/\{(\w+)\}/g, (ca, ten: string) =>
        Object.hasOwn(bien, ten) ? bien[ten]! : ca,
      ),
    ]),
  );
}

/** Z40, Z41 (`zlkh_notify_`): người nhận, tin tư vấn, ZNS dự phòng và thời điểm quyết định email. */
export function ke_hoach_gui(dv: DauVaoGui): KeHoachGui {
  const loai = chuan_loai_tin(dv.loai);
  const m = dv.bang[loai];
  const nguoi_nhan = chon_nguoi_nhan(dv.lien_he, loai, dv.bang);
  const tin_zalo: TinTuVan[] = [];
  const khong_gui_zalo: { lien_he_id: string | null; ten: string }[] = [];
  const day_du = dv.noi_dung + (dv.url ? `\n${dv.url}` : '');

  if (dv.zalo_bat && m.zalo) {
    const dich: { o: LienKetZalo; lien_he_id: string | null; ten: string }[] = [];
    const da = new Set<string>();
    for (const ct of nguoi_nhan) {
      if (!ct.zalo_uid || ct.kenh_tin === 'Chỉ Email' || ct.zalo_uu_tien_email) continue;
      if (da.has(ct.zalo_uid)) continue;
      da.add(ct.zalo_uid);
      dich.push({ o: ct, lien_he_id: ct.id, ten: ct.ho_ten });
    }
    const cu = dv.lien_ket_cu;
    if (cu?.zalo_uid && !dv.lien_he.some((ct) => ct.zalo_uid)) {
      dich.push({ o: cu, lien_he_id: null, ten: cu.ten });
    }
    for (const d of dich) {
      if (!cua_so_zalo(d.o, dv.now, dv.cua_so).mo) {
        khong_gui_zalo.push({ lien_he_id: d.lien_he_id, ten: d.ten });
        continue;
      }
      tin_zalo.push({
        uid: d.o.zalo_uid!,
        lien_he_id: d.lien_he_id,
        ten: d.ten,
        noi_dung: day_du.slice(0, 2000),
        nut: dv.url && dv.nut ? { tieu_de: dv.nut.slice(0, 35), url: dv.url } : null,
      });
    }
  }

  let zns: KeHoachGui['zns'] = null;
  if (dv.zalo_bat && m.zns === 'loi' && dv.zns?.mau_id) {
    const sdt =
      [...nguoi_nhan, ...dv.lien_he].map((ct) => so_dien_thoai_zns(ct.sdt)).find(Boolean) ||
      so_dien_thoai_zns(dv.khach.sdt);
    if (sdt) zns = { sdt, mau_id: dv.zns.mau_id, du_lieu: du_lieu_zns(dv, dv.zns.du_lieu) };
  }

  let email_khi: KeHoachGui['email_khi'] = 'khong';
  if (dv.cho_phep_email !== false && !dv.da_gui_email) {
    if (m.email === 'song_song') email_khi = 'ngay';
    else if (m.email === 'loi') email_khi = tin_zalo.length || zns ? 'sau_zalo' : 'ngay';
  }

  return { loai, nguoi_nhan, tin_zalo, khong_gui_zalo, zns, email_khi };
}

export interface KetQuaZalo {
  /** Số tin tư vấn gửi được. */
  readonly so_tin_ok: number;
  readonly zns_ok: boolean;
  /** Người liên hệ bị Zalo từ chối (cửa sổ đóng đã có trong kế hoạch). */
  readonly lien_he_loi: readonly string[];
}

export interface EmailCanGui {
  readonly den: readonly string[];
  /** `chi_nguoi_email`: Zalo đã gửi được, chỉ bù cho người "Chỉ Email" / ưu tiên email. */
  readonly che_do: 'ca_nhom' | 'chi_nguoi_email';
}

/**
 * Z42 (`zlkh_notify_`): ai nhận email theo kết quả Zalo. null = không gửi email.
 * Với `email_khi = 'ngay'`, nếu sau đó Zalo từ chối một người "Chỉ Zalo" thì gọi lại với người đó
 * trong `lien_he_loi` và chỉ gửi thêm cho địa chỉ chưa gửi.
 */
export function email_theo_ket_qua(
  dv: DauVaoGui,
  kh: KeHoachGui,
  kq: KetQuaZalo,
): EmailCanGui | null {
  if (dv.cho_phep_email === false || dv.da_gui_email) return null;
  const cach = dv.bang[kh.loai].email;
  const can = cach === 'song_song' || (cach === 'loi' && !kq.so_tin_ok && !kq.zns_ok);
  const chi_email = kh.nguoi_nhan.filter(
    (ct) => ct.kenh_tin === 'Chỉ Email' || ct.zalo_uu_tien_email,
  );
  const chi_bu = !can && cach !== 'khong' && chi_email.length > 0;
  if (!can && !chi_bu) return null;

  const zalo_loi = new Set<string | null>([
    ...kh.khong_gui_zalo.map((x) => x.lien_he_id),
    ...kq.lien_he_loi,
  ]);
  const den: string[] = [];
  for (const ct of chi_bu ? chi_email : kh.nguoi_nhan) {
    const e = (ct.email ?? '').trim();
    if (!la_email(e)) continue;
    if (ct.kenh_tin === 'Chỉ Zalo' && !zalo_loi.has(ct.id) && ct.zalo_uid) continue;
    if (!den.includes(e.toLowerCase())) den.push(e.toLowerCase());
  }
  return {
    den: den.length ? den : email_nhan_cua_khach(dv.lien_he, dv.khach.email),
    che_do: chi_bu ? 'chi_nguoi_email' : 'ca_nhom',
  };
}

/** Z44: tóm tắt kênh đã đi; `ok` khi có ít nhất một kênh. */
export function tom_tat_ket_qua(kq: {
  readonly so_tin_ok: number;
  readonly zns_ok: boolean;
  readonly email_ok: boolean;
  /** Đã định gửi email nhưng không có địa chỉ nào. */
  readonly thieu_email?: boolean;
  readonly loi: readonly string[];
}): { kenh: string; ok: boolean; loi: string; zalo: number } {
  const kenh: string[] = [];
  if (kq.so_tin_ok) {
    kenh.push(`Zalo tư vấn${kq.so_tin_ok > 1 ? ` (${kq.so_tin_ok} người)` : ''}`);
  }
  if (kq.zns_ok) kenh.push('ZNS');
  if (kq.email_ok) kenh.push('Email');
  const loi = [...kq.loi];
  if (kq.thieu_email && !kq.so_tin_ok && !kq.zns_ok) loi.push('Khách chưa có email');
  const ok = kenh.length > 0;
  return {
    kenh: kenh.join(' + '),
    ok,
    loi: loi.join('; ') || (ok ? '' : 'Khách chưa liên kết Zalo, chưa có ZNS/email'),
    zalo: kq.so_tin_ok,
  };
}

/** Z46 (`zl_sync_`): báo nhân viên phụ trách có tin Zalo mới, chống lặp 10 phút cho mỗi khách. */
export function nen_bao_tin_zalo(lan_bao_truoc: Date | null, now: Date): boolean {
  return !lan_bao_truoc || now.getTime() - lan_bao_truoc.getTime() >= 600_000;
}

/* ============ Giữ kết nối (Z50–Z54) ============ */

export interface ViecCuaKhach {
  /** Mã `TT_KH`. */
  readonly trang_thai: string;
  /** Số chứng từ `Chưa nhận` hoặc `Thiếu`. */
  readonly chung_tu_chua_du: number;
  /** Số báo cáo `Chờ KH duyệt`. */
  readonly bao_cao_cho_duyet: number;
  readonly cong_no: readonly { readonly con_lai: number; readonly han: string | null }[];
}

/** Z50 (`zlkh_keepAlive_`): các dòng việc cần khách phản hồi; rỗng = không nhắc. */
export function viec_can_phan_hoi(v: ViecCuaKhach, hom_nay: string): string[] {
  if (v.trang_thai !== 'dang_hop_tac') return [];
  const moc = cong_ngay(hom_nay, 3);
  const no = v.cong_no
    .filter((c) => c.con_lai > 0 && c.han && c.han <= moc)
    .reduce((s, c) => s + c.con_lai, 0);
  const ra: string[] = [];
  if (v.chung_tu_chua_du) ra.push(`• ${v.chung_tu_chua_du} chứng từ chưa nhận`);
  if (v.bao_cao_cho_duyet) {
    ra.push(`• ${v.bao_cao_cho_duyet} báo cáo đang chờ Quý khách duyệt`);
  }
  if (no) ra.push(`• Phí dịch vụ đến hạn: ${viet_tien(no)} đ`);
  return ra;
}

export interface NguoiGiuKetNoi extends LienKetZalo {
  /** Lần cuối gửi tin giữ kết nối. */
  readonly nhac_luc: Date | null;
}

export interface LienHeGiuKetNoi extends NguoiGiuKetNoi {
  readonly id: string;
  readonly kenh_tin: string;
}

export interface NhomGiuKetNoi<L, C> {
  readonly uid: string;
  /** Người liên hệ nhận tin; null khi là liên kết kiểu cũ. */
  readonly lien_he: L | null;
  readonly cu: C | null;
  readonly doanh_nghiep: readonly { readonly ten: string; readonly viec: readonly string[] }[];
}

/** Z51 (`zlkh_keepAlive_`): gom theo Zalo uid, một tin cho mọi doanh nghiệp người đó phụ trách. */
export function gom_giu_ket_noi<L extends LienHeGiuKetNoi, C extends NguoiGiuKetNoi>(
  ds: readonly {
    readonly ten: string;
    readonly viec: readonly string[];
    readonly lien_he: readonly L[];
    readonly lien_ket_cu: C | null;
  }[],
): NhomGiuKetNoi<L, C>[] {
  const theo = new Map<
    string,
    {
      uid: string;
      lien_he: L | null;
      cu: C | null;
      doanh_nghiep: { ten: string; viec: readonly string[] }[];
    }
  >();
  const them = (
    uid: string,
    lien_he: L | null,
    cu: C | null,
    ten: string,
    viec: readonly string[],
  ) => {
    const n = theo.get(uid) ?? { uid, lien_he, cu, doanh_nghiep: [] };
    n.doanh_nghiep.push({ ten, viec });
    theo.set(uid, n);
  };
  for (const dn of ds) {
    if (!dn.viec.length) continue;
    const nhan = dn.lien_he.filter((x) => x.zalo_uid && x.kenh_tin !== 'Chỉ Email');
    for (const x of nhan) them(x.zalo_uid!, x, null, dn.ten, dn.viec);
    const cu = dn.lien_ket_cu;
    if (!nhan.length && cu?.zalo_uid && !dn.lien_he.some((x) => x.zalo_uid)) {
      them(cu.zalo_uid, null, cu, dn.ten, dn.viec);
    }
  }
  return [...theo.values()];
}

/** `zlnv_hm_`: `HH:mm` → phút trong ngày; sai dạng → -1. */
function phut_trong_ngay(s: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(s.trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : -1;
}

/** Z51: chỉ gửi trong khung giờ Việt Nam `[tu, den)`, mặc định 08:00–20:00. */
export function trong_gio_gui(now: Date, tu = '08:00', den = '20:00'): boolean {
  const a = phut_trong_ngay(tu);
  const b = phut_trong_ngay(den);
  const hm = Math.floor((now.getTime() + 7 * GIO) / 60_000) % 1440;
  return hm >= (a < 0 ? 480 : a) && hm < (b < 0 ? 1200 : b);
}

export type LyDoKhongNhac =
  | 'ngoai_cua_so'
  | 'da_gui_hom_nay'
  | 'uu_tien_email'
  | 'chua_toi_moc'
  | 'con_nhieu_gio'
  | 'da_nhac_trong_cua_so';

export type QuyetDinhGiuKetNoi =
  | { readonly gui: false; readonly ly_do: LyDoKhongNhac }
  /** `da_gui`: số tin đã gửi mà khách chưa phản hồi; tin sắp gửi là lần `da_gui + 1`. */
  | { readonly gui: true; readonly da_gui: number };

/**
 * Z52, Z54: người liên hệ được nhắc ở tuổi cửa sổ ≥ 4 / 5 / 6 ngày (mốc 1 / 2 / 3), mỗi mốc một tin;
 * liên kết kiểu cũ một tin mỗi cửa sổ khi còn ≤ 30 giờ. Mỗi ngày tối đa một tin.
 * `lien_he` null = liên kết kiểu cũ. Giờ gửi kiểm riêng bằng `trong_gio_gui`.
 */
export function quyet_dinh_giu_ket_noi(
  nguoi: NguoiGiuKetNoi,
  lien_he: { readonly khong_ph: number | null; readonly uu_tien_email: boolean } | null,
  now: Date,
  ch: CauHinhCuaSo = CUA_SO_MAC_DINH,
): QuyetDinhGiuKetNoi {
  const w = cua_so_zalo(nguoi, now, ch);
  const cuoi = nguoi.zalo_tuong_tac_cuoi;
  if (!w.mo || !cuoi) return { gui: false, ly_do: 'ngoai_cua_so' };
  const nhac = nguoi.nhac_luc;
  if (nhac && ngay_viet_nam(nhac) === ngay_viet_nam(now)) {
    return { gui: false, ly_do: 'da_gui_hom_nay' };
  }
  const da_nhac = !!nhac && nhac.getTime() >= cuoi.getTime();
  if (!lien_he) {
    if (w.con_gio! > 30) return { gui: false, ly_do: 'con_nhieu_gio' };
    if (da_nhac) return { gui: false, ly_do: 'da_nhac_trong_cua_so' };
    return { gui: true, da_gui: 0 };
  }
  if (lien_he.uu_tien_email) return { gui: false, ly_do: 'uu_tien_email' };
  const tuoi = (now.getTime() - cuoi.getTime()) / NGAY;
  const moc = tuoi >= 6 ? 3 : tuoi >= 5 ? 2 : tuoi >= 4 ? 1 : 0;
  const da_gui = da_nhac ? (lien_he.khong_ph ?? 0) : 0;
  if (!moc || da_gui >= moc) return { gui: false, ly_do: 'chua_toi_moc' };
  return { gui: true, da_gui };
}

/** Z52 (`zlkh_keepAlive_`): nội dung tin giữ kết nối, lời mở đầu đổi theo lần. */
export function noi_dung_giu_ket_noi(dv: {
  readonly da_gui: number;
  readonly doanh_nghiep: readonly { readonly ten: string; readonly viec: readonly string[] }[];
  readonly ten_viet_tat: string | null;
  readonly so_ngay: number;
  readonly url: string;
}): string {
  const mo =
    dv.da_gui === 0
      ? `${dv.ten_viet_tat || 'Công ty'} xin thông báo các việc cần Quý khách phản hồi:`
      : dv.da_gui === 1
        ? 'Nhắc lại: các việc dưới đây vẫn đang chờ Quý khách phản hồi:'
        : `Tin cuối trong tuần: Zalo sắp tạm ngừng gửi thông báo cho Quý khách vì quá ${dv.so_ngay} ngày chưa nhắn OA. Các việc đang chờ:`;
  const nhieu = dv.doanh_nghiep.length > 1;
  const than = dv.doanh_nghiep
    .map((x) => (nhieu ? `${x.ten}:\n` : '') + x.viec.join('\n'))
    .join('\n');
  return `${mo}\n${than}\nQuý khách vui lòng trả lời tin nhắn này (ví dụ "OK" hoặc câu hỏi) để tiếp tục nhận thông báo qua Zalo. Xem chi tiết: ${dv.url}`;
}

/** Z53: sau khi gửi được; đủ `uu_tien_sau` (3) tin không phản hồi → chuyển sang ưu tiên email. */
export function sau_khi_gui_giu_ket_noi(
  da_gui: number,
  now: Date,
  uu_tien_sau = 3,
): { nhac_luc: Date; khong_ph: number; uu_tien_email: boolean } {
  return { nhac_luc: now, khong_ph: da_gui + 1, uu_tien_email: da_gui + 1 >= (uu_tien_sau || 3) };
}

/** Z53 (`zlkh_onMsg_`, `zlkh_syncEnd_`): khách nhắn lại OA thì đếm lại từ đầu, bỏ ưu tiên email. */
export function khi_khach_nhan_lai(): { khong_ph: number; uu_tien_email: boolean } {
  return { khong_ph: 0, uu_tien_email: false };
}

/* ============ Mã liên kết (Z60–Z61, Q17) ============ */

/** `zl_prefix_`: tên viết tắt viết hoa, chỉ giữ chữ và số; trống → `DNL`. */
export function tien_to_zalo(ten_viet_tat: string | null | undefined): string {
  return (ten_viet_tat ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'DNL';
}

/**
 * `LH` người liên hệ, `DT` đối tác, `GT` người giới thiệu, `KH` mã cũ theo doanh nghiệp
 * (Q18: nhận diện được nhưng không tạo liên kết mới).
 */
export type LoaiMaLienKet = 'LH' | 'DT' | 'GT' | 'KH';

/**
 * Z60, Z61 (`zlkh_onMsg_`, `zl_sync_`): tìm mã 6 số trong tin khách nhắn; không phân biệt hoa
 * thường, cho phép khoảng trắng, `-`, `:` xen giữa. Mã nhân viên (`-NV-`) không nhận (Q13).
 */
export function doc_ma_lien_ket(
  text: string | null | undefined,
  ten_viet_tat: string | null | undefined,
): { loai: LoaiMaLienKet; ma: string } | null {
  const pre = tien_to_zalo(ten_viet_tat);
  const s = text ?? '';
  const co_loai = new RegExp(`${pre}[\\s\\-:]*(LH|DT|GT)[\\s\\-:]*(\\d{6})`, 'i').exec(s);
  if (co_loai) {
    return { loai: co_loai[1]!.toUpperCase() as LoaiMaLienKet, ma: co_loai[2]! };
  }
  const cu = new RegExp(`${pre}[\\s\\-:]*(\\d{6})`, 'i').exec(s);
  return cu ? { loai: 'KH', ma: cu[1]! } : null;
}

/** Q17: mỗi Zalo uid tối đa 5 lần nhắn mã sai trong 24 giờ (API đếm). */
export const SO_LAN_THU_MA_SAI_TOI_DA = 5;

export function duoc_thu_ma(so_lan_sai_24h: number): boolean {
  return so_lan_sai_24h < SO_LAN_THU_MA_SAI_TOI_DA;
}
