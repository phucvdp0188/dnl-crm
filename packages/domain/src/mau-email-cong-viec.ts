/**
 * Email gửi khách theo công việc: biến mẫu, điền mẫu, chống gửi trùng.
 * Quy tắc E31–E34 của `docs/legacy-map-tich-hop.md`; thiết kế ADR-010 mục 3.3.
 *
 * Nguồn: `MailKH.js:MK_VARS`, `mk_ctx0_`, `mk_fill_`, `mk_html_`, `mk_key_`, `mk_logs_`, `mk_rule_`,
 * `mk_status_`; `Handover.js:kyVi_`; `Templates.js:viDate_`.
 *
 * Hàm thuần: không gửi thư, không đọc dữ liệu, không đọc đồng hồ.
 */
import { ngay_viet_nam, so_ngay_giua } from './ky.js';

/* ============ Biến mẫu (E31) ============ */

/** `MK_VARS`: tên biến `{{…}}` và nhãn trên màn hình sửa mẫu. */
export const BIEN_MAU_EMAIL = [
  ['TenKH', 'Tên khách'],
  ['MST', 'Mã số thuế'],
  ['NguoiDaiDien', 'Người đại diện'],
  ['TenViec', 'Tên công việc'],
  ['Ky', 'Kỳ (09/2026, Q3/2026…)'],
  ['Thang', 'Tháng gửi'],
  ['HanXuLy', 'Hạn của công việc'],
  ['ChecklistConLai', 'Các mục checklist chưa xong (danh sách)'],
  ['ChungTuChuaNhan', 'Chứng từ kỳ này chưa nhận (danh sách)'],
  ['NVPhuTrach', 'NV phụ trách'],
  ['SDTNV', 'ĐT nhân viên'],
  ['EmailNV', 'Email nhân viên'],
  ['TenCongTy', 'Tên công ty'],
  ['SDTCongTy', 'ĐT công ty'],
  ['LinkCongKhach', 'Link cổng khách hàng'],
  ['LanGui', 'Lần gửi trong tháng'],
  ['LoaiNo', 'Thông báo nộp: loại (thuế / bảo hiểm xã hội)'],
  ['NoCanNop', 'Thông báo nộp: các khoản cần nộp (danh sách)'],
  ['TongNo', 'Thông báo nộp: tổng số tiền'],
  ['HanNop', 'Thông báo nộp: hạn nộp sớm nhất'],
  ['SoKhoanNo', 'Thông báo nộp: số khoản'],
  ['ThongTinNop', 'Thông báo nộp: cơ quan & tài khoản nộp tiền (lấy ở tab Cơ quan quản lý)'],
] as const;

export type TenBienMau = (typeof BIEN_MAU_EMAIL)[number][0];
export type DuLieuMau = Readonly<Record<TenBienMau, string>>;

export type BienThongBaoNop = Partial<
  Record<'LoaiNo' | 'NoCanNop' | 'TongNo' | 'HanNop' | 'SoKhoanNo' | 'ThongTinNop', string>
>;

/** `kyVi_`: `2026-09` → `09/2026`, `2026-Q3` → `Q3/2026`, ngày → `PS dd/MM/yyyy`. */
export function ky_hien_thi(ky: string | null | undefined): string {
  const s = ky ?? '';
  let m;
  if ((m = /^(\d{4})-(\d{2})$/.exec(s))) return `${m[2]}/${m[1]}`;
  if ((m = /^(\d{4})-Q(\d)$/.exec(s))) return `Q${m[2]}/${m[1]}`;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) return `PS ${m[3]}/${m[2]}/${m[1]}`;
  return s;
}

function ngay_hien_thi(ngay: string | null): string {
  return ngay ? ngay.split('-').reverse().join('/') : '';
}

export interface NguonDuLieuMau {
  readonly khach: {
    readonly ten: string | null;
    readonly mst: string | null;
    readonly nguoi_dai_dien: string | null;
  };
  readonly cong_viec: {
    readonly tieu_de: string | null;
    readonly ky: string | null;
    readonly han_xu_ly: string | null;
    readonly checklist: readonly { readonly ten: string; readonly xong: boolean }[];
  };
  /** Chứng từ của khách **đúng kỳ của việc** (mã `TT_CT`). */
  readonly chung_tu: readonly { readonly loai: string; readonly trang_thai: string }[];
  /** Người thực hiện việc, không có thì nhân viên phụ trách khách. */
  readonly nhan_vien: {
    readonly ho_ten: string | null;
    readonly sdt: string | null;
    readonly email: string | null;
  } | null;
  readonly cong_ty: { readonly ten: string | null; readonly sdt: string | null };
  readonly link_cong_khach: string | null;
  /** Ngày gửi `yyyy-MM-dd` (giờ Việt Nam). */
  readonly hom_nay: string;
  readonly lan: number;
  /** Biến nhóm "thông báo nộp", do module công nợ thuế / BHXH tính (`bs_noCtx_`). */
  readonly thong_bao_nop?: BienThongBaoNop;
}

/** E31 (`mk_ctx0_`): giá trị các biến; thiếu dữ liệu thì chuỗi rỗng. */
export function du_lieu_mau_email(v: NguonDuLieuMau): DuLieuMau {
  const cv = v.cong_viec;
  const checklist = cv.checklist.filter((i) => !i.xong).map((i) => `- ${i.ten}`);
  const chung_tu = cv.ky
    ? v.chung_tu
        .filter((c) => c.trang_thai === 'chua_nhan' || c.trang_thai === 'thieu')
        .map((c) => `- ${c.loai}${c.trang_thai === 'thieu' ? ' (còn thiếu)' : ''}`)
    : [];
  return {
    TenKH: v.khach.ten ?? '',
    MST: v.khach.mst ?? '',
    NguoiDaiDien: v.khach.nguoi_dai_dien ?? '',
    // tên việc sinh tự động có đuôi " – <kỳ>"
    TenViec: (cv.tieu_de ?? '').replace(/\s+–\s+\d{4}-[\dQ-]+$/, ''),
    Ky: ky_hien_thi(cv.ky),
    Thang: `${v.hom_nay.slice(5, 7)}/${v.hom_nay.slice(0, 4)}`,
    HanXuLy: ngay_hien_thi(cv.han_xu_ly),
    ChecklistConLai: checklist.join('\n'),
    ChungTuChuaNhan: chung_tu.join('\n'),
    NVPhuTrach: v.nhan_vien?.ho_ten ?? '',
    SDTNV: v.nhan_vien?.sdt ?? '',
    EmailNV: v.nhan_vien?.email ?? '',
    TenCongTy: v.cong_ty.ten ?? '',
    SDTCongTy: v.cong_ty.sdt ?? '',
    LinkCongKhach: v.link_cong_khach ?? '',
    LanGui: String(v.lan || 1),
    LoaiNo: '',
    NoCanNop: '',
    TongNo: '',
    HanNop: '',
    SoKhoanNo: '',
    ThongTinNop: '',
    ...v.thong_bao_nop,
  };
}

/* ============ Điền mẫu (E31) ============ */

/**
 * `mk_fill_`: thay `{{Bien}}`. Dòng bắt đầu `?{{Bien}} ` chỉ in khi biến có dữ liệu; `?{{Bien}}[…]`
 * giữa dòng giữ đoạn trong ngoặc khi có dữ liệu; dòng chỉ còn biến trống thì bỏ; gộp dòng trống.
 */
export function dien_mau_email(
  mau: string | null | undefined,
  du_lieu: Readonly<Record<string, string>>,
): string {
  const lay = (k: string) => (Object.hasOwn(du_lieu, k) ? String(du_lieu[k] ?? '') : '');
  const ra: string[] = [];
  for (const tho of (mau ?? '').split(/\r?\n/)) {
    let dong = tho.replace(/\s+$/, '');
    const dk = /^\?\{\{(\w+)\}\}\s*/.exec(dong);
    if (dk) {
      if (!lay(dk[1]!).trim()) continue;
      dong = dong.slice(dk[0].length);
    }
    dong = dong
      .replace(/\?\{\{(\w+)\}\}\[([^\]]*)\]/g, (_m, k: string, doan: string) =>
        lay(k).trim() ? doan : '',
      )
      .replace(/\{\{(\w+)\}\}/g, (_m, k: string) => lay(k));
    if (tho.trim() && !dong.trim()) continue;
    ra.push(dong);
  }
  return ra
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const KY_TU_HTML: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** `mk_html_`: văn bản thuần → HTML (đoạn, gạch đầu dòng, **đậm**, link). Mọi giá trị được escape. */
export function mau_email_sang_html(van_ban: string | null | undefined): string {
  const trong_dong = (s: string) =>
    s
      .replace(/[&<>"']/g, (c) => KY_TU_HTML[c]!)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  const html: string[] = [];
  let ds: string[] = [];
  const dong_danh_sach = () => {
    if (!ds.length) return;
    const muc = ds.map((x) => `<li style="margin:2px 0">${trong_dong(x)}</li>`).join('');
    html.push(`<ul style="margin:4px 0 10px 18px;padding:0">${muc}</ul>`);
    ds = [];
  };
  for (const l of (van_ban ?? '').split(/\r?\n/)) {
    const m = /^\s*[-•]\s+(.*)$/.exec(l);
    if (m) {
      ds.push(m[1]!);
      continue;
    }
    dong_danh_sach();
    if (l.trim()) html.push(`<p style="margin:0 0 10px">${trong_dong(l)}</p>`);
  }
  dong_danh_sach();
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1f2937;max-width:640px">${html.join('')}</div>`;
}

const NOI_DUNG_TRONG =
  'Kính gửi Quý khách {{TenKH}},\n\n\nTrân trọng,\n{{NVPhuTrach}}?{{SDTNV}}[ – ĐT: {{SDTNV}}]\n{{TenCongTy}}';

/**
 * `mk_status_`: bản nháp lần gửi tiếp theo. Mẫu trống thì dùng tiêu đề và khung mặc định; từ lần 2
 * thêm "Nhắc lại (lần N): " (E34).
 */
export function ban_nhap_email(
  mau: { readonly tieu_de: string | null; readonly noi_dung: string | null } | null,
  du_lieu: DuLieuMau,
  lan: number,
): { tieu_de: string; noi_dung: string } {
  let tieu_de = mau?.tieu_de
    ? dien_mau_email(mau.tieu_de, du_lieu)
    : `${du_lieu.TenViec || 'Thông báo'}${du_lieu.Ky ? ` kỳ ${du_lieu.Ky}` : ''} – ${du_lieu.TenKH}`;
  if (lan >= 2) tieu_de = `Nhắc lại (lần ${lan}): ${tieu_de}`;
  return { tieu_de, noi_dung: dien_mau_email(mau?.noi_dung || NOI_DUNG_TRONG, du_lieu) };
}

/* ============ Chống gửi trùng (E32–E34) ============ */

export interface ViecGuiEmail {
  readonly id: string;
  readonly khach_hang_id: string;
  /** Mã mẫu công việc; null = việc tạo tay. */
  readonly mau_code: string | null;
}

/** Một dòng `ops.cong_viec_email_kh`. */
export interface LanGuiEmail {
  readonly cong_viec_id: string;
  readonly khach_hang_id: string;
  readonly mau_code: string | null;
  /** `YYYY-MM`. */
  readonly thang: string;
  readonly luc: Date;
  /** `Đã gửi` hoặc `Lỗi: …`. */
  readonly ket_qua: string | null;
}

/** `mk_key_`: cùng khách + cùng mẫu việc; việc không có mẫu thì theo chính việc đó. */
export function khoa_chong_trung_email(
  x: Pick<LanGuiEmail, 'cong_viec_id' | 'khach_hang_id' | 'mau_code'>,
): string {
  return x.mau_code ? `${x.khach_hang_id}|${x.mau_code}` : `CV|${x.cong_viec_id}`;
}

/** E32 (`mk_logs_`): các lần gửi **thành công** cùng khóa trong tháng, cũ trước. */
export function lich_su_cung_viec<T extends LanGuiEmail>(
  ds: readonly T[],
  cv: ViecGuiEmail,
  thang: string,
): T[] {
  const khoa = khoa_chong_trung_email({
    cong_viec_id: cv.id,
    khach_hang_id: cv.khach_hang_id,
    mau_code: cv.mau_code,
  });
  return ds
    .filter(
      (r) =>
        r.thang === thang &&
        khoa_chong_trung_email(r) === khoa &&
        !(r.ket_qua ?? '').startsWith('Lỗi'),
    )
    .sort((a, b) => a.luc.getTime() - b.luc.getTime());
}

export interface CauHinhEmailCongViec {
  /** `EmailCV_ToiDaThang`. */
  readonly toi_da_thang: number;
  /** `EmailCV_CachNgay`. */
  readonly cach_ngay: number;
}

export const CAU_HINH_EMAIL_CONG_VIEC_MAC_DINH: CauHinhEmailCongViec = {
  toi_da_thang: 3,
  cach_ngay: 3,
};

export interface QuyTacGuiEmail {
  readonly da_gui: number;
  readonly lan_tiep: number;
  readonly toi_da: number;
  /** Đã đạt giới hạn và người gửi không được vượt. */
  readonly chan: boolean;
  readonly vuot: boolean;
  /** Lần gần nhất chưa đủ `cach_ngay` ngày. */
  readonly gan_day: boolean;
  readonly canh_bao: string;
}

function gio_viet_nam(luc: Date): string {
  return new Date(luc.getTime() + 7 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
}

/**
 * E34 (`mk_rule_`): `lich_su` là kết quả `lich_su_cung_viec`. `duoc_vuot` = Quản lý / Admin.
 */
export function quy_tac_gui_email(
  lich_su: readonly { readonly luc: Date }[],
  now: Date,
  duoc_vuot: boolean,
  ch: CauHinhEmailCongViec = CAU_HINH_EMAIL_CONG_VIEC_MAC_DINH,
): QuyTacGuiEmail {
  const n = lich_su.length;
  const cuoi = lich_su[n - 1]?.luc;
  const so_ngay = cuoi ? Math.max(0, so_ngay_giua(ngay_viet_nam(now), ngay_viet_nam(cuoi))) : null;
  const gan_day = so_ngay !== null && so_ngay < ch.cach_ngay;
  const vuot = n >= ch.toi_da_thang;
  let canh_bao = '';
  if (vuot) {
    canh_bao =
      `Đã gửi ${n}/${ch.toi_da_thang} lần trong tháng – đạt giới hạn.` +
      (duoc_vuot ? ' Quản lý có thể xác nhận gửi vượt.' : ' Liên hệ quản lý nếu cần gửi thêm.');
  } else if (cuoi && gan_day) {
    const khi = so_ngay === 0 ? 'hôm nay' : `${so_ngay} ngày trước`;
    canh_bao = `Lần gần nhất mới gửi ${khi} (${gio_viet_nam(cuoi)}). Nên chờ khách phản hồi trước khi nhắc lại.`;
  } else if (cuoi) {
    canh_bao = `Tháng này đã gửi ${n} lần (gần nhất ${gio_viet_nam(cuoi)}).`;
  }
  return {
    da_gui: n,
    lan_tiep: n + 1,
    toi_da: ch.toi_da_thang,
    chan: vuot && !duoc_vuot,
    vuot,
    gan_day,
    canh_bao,
  };
}

export type QuyetDinhGuiEmail = 'gui' | 'bo_qua' | 'chan' | 'can_xac_nhan';

/**
 * E33, E34 (`mk_sendCore_`): tự động chỉ gửi lần 1 trong tháng (`bo_qua` nếu đã gửi); gửi tay lần 2
 * trở đi phải xác nhận; đạt giới hạn thì chặn trừ người được vượt.
 */
export function quyet_dinh_gui_email(
  qt: QuyTacGuiEmail,
  kieu: 'thu_cong' | 'tu_dong',
  xac_nhan: boolean,
): QuyetDinhGuiEmail {
  if (kieu === 'tu_dong') return qt.da_gui ? 'bo_qua' : 'gui';
  if (qt.chan) return 'chan';
  return qt.da_gui && !xac_nhan ? 'can_xac_nhan' : 'gui';
}
