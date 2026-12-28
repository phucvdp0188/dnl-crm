/**
 * ZNS: ngân sách, quy tắc trước mỗi tin, mẫu, chiến dịch (menu 07, K35). Nguồn: `ZaloZNS.js` (bản 3.16.30),
 * golden ở `docs/input/golden/zns`. Hàm thuần: không I/O, giờ là `Date`, ngày và tháng tính theo giờ Việt Nam.
 *
 * Cố ý khác hệ cũ (chủ dự án duyệt plan K35a, `docs/handover/S118.md`):
 * - ngân sách tiền bằng 0 là **không chi** (hệ cũ: không giới hạn);
 * - bốn ô tiền mặc định 0 (chủ dự án, 2026-12-28; hệ cũ 1.000.000 / 300.000 / 700.000 / 100.000): chưa đặt ngân sách
 *   thì không chi;
 * - mẫu chưa có đơn giá bị chặn (hệ cũ: gửi và tính 0 đ);
 * - tin đang chờ và tin không rõ kết quả tính như đã chi;
 * - tin OA miễn phí không tính vào giới hạn tin mỗi khách;
 * - lúc duyệt kiểm cả ngân sách tháng; danh sách đã chốt được kiểm lại trước khi gửi; tin lỗi báo người tạo.
 */
import {
  cua_so_zalo,
  la_loi_token_zalo,
  so_dien_thoai_zns,
  trong_gio_gui,
  type CauHinhCuaSo,
} from './kenh-gui.js';
import { cong_ngay, ngay_viet_nam } from './ky.js';
import { LoiNghiepVu } from './loi.js';
import { viet_tien } from './tien.js';

/* ============ Cấu hình ============ */

export interface MauTheoLoai {
  /** `template_id`; rỗng = dùng mẫu chung. */
  readonly mau: string;
  /** Số tin tự động tối đa mỗi khách mỗi tháng cho loại này; 0 = không giới hạn. */
  readonly toi_da: number;
}

export interface CauHinhZns {
  readonly ngan_sach: number;
  readonly tu_dong: number;
  readonly chien_dich: number;
  readonly tran_ngay: number;
  /** Phần trăm ngân sách tháng thì báo; 0 = không báo. */
  readonly canh_bao: number;
  /** Tin gấp (tự động) được vượt ngân sách và trần ngày. */
  readonly vuot_gap: boolean;
  readonly toi_da_khach: number;
  /** Không gửi lại cùng mẫu cho một khách trong số ngày này; 0 = tắt. */
  readonly khong_trung: number;
  readonly gio_tu: string;
  readonly gio_den: string;
  readonly loai_mau: Readonly<Record<string, MauTheoLoai>>;
}

/** `ZNS_MD`, trừ bốn ô tiền bằng 0. */
export const CAU_HINH_ZNS_MAC_DINH: CauHinhZns = {
  ngan_sach: 0,
  tu_dong: 0,
  chien_dich: 0,
  tran_ngay: 0,
  canh_bao: 80,
  vuot_gap: false,
  toi_da_khach: 4,
  khong_trung: 3,
  gio_tu: '08:00',
  gio_den: '20:00',
  loai_mau: {},
};

/** Tên cài đặt trong `sys.cai_dat` (giữ tên của hệ cũ). */
export const TEN_CAI_DAT_ZNS = {
  ngan_sach: 'ZNS_NganSach',
  tu_dong: 'ZNS_TuDong',
  chien_dich: 'ZNS_ChienDich',
  tran_ngay: 'ZNS_TranNgay',
  canh_bao: 'ZNS_CanhBao',
  vuot_gap: 'ZNS_VuotGap',
  toi_da_khach: 'ZNS_ToiDaKH',
  khong_trung: 'ZNS_KhongTrung',
  gio_tu: 'ZNS_GioTu',
  gio_den: 'ZNS_GioDen',
  loai_mau: 'ZNS_LoaiMau',
} as const satisfies Record<keyof CauHinhZns, string>;

const trong = (v: unknown): boolean => v === undefined || v === null || String(v).trim() === '';

/** `zns_cfg_`: thiếu hoặc rỗng → mặc định; không đọc được hoặc âm → 0 (với ô tiền nghĩa là không chi). */
function so_cai_dat(v: unknown, mac_dinh: number): number {
  if (trong(v)) return mac_dinh;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function doc_loai_mau(v: unknown): Record<string, MauTheoLoai> {
  let o: unknown = v;
  if (typeof v === 'string') {
    try {
      o = JSON.parse(v || '{}');
    } catch {
      return {};
    }
  }
  const ra: Record<string, MauTheoLoai> = {};
  if (!o || typeof o !== 'object') return ra;
  for (const [k, x] of Object.entries(o as Record<string, { mau?: unknown; toiDa?: unknown }>)) {
    if (!x || typeof x !== 'object') continue;
    const d = x as { mau?: unknown; toiDa?: unknown; toi_da?: unknown };
    ra[k] = { mau: String(d.mau ?? ''), toi_da: so_cai_dat(d.toiDa ?? d.toi_da, 0) };
  }
  return ra;
}

/** Đọc cấu hình từ các cài đặt `ZNS_*` (khóa là tên cài đặt). */
export function doc_cau_hinh_zns(tho: Readonly<Record<string, unknown>>): CauHinhZns {
  const md = CAU_HINH_ZNS_MAC_DINH;
  const so = (k: keyof typeof TEN_CAI_DAT_ZNS) =>
    so_cai_dat(tho[TEN_CAI_DAT_ZNS[k]], md[k] as number);
  const chu = (k: 'gio_tu' | 'gio_den') =>
    trong(tho[TEN_CAI_DAT_ZNS[k]]) ? md[k] : String(tho[TEN_CAI_DAT_ZNS[k]]).trim();
  return {
    ngan_sach: so('ngan_sach'),
    tu_dong: so('tu_dong'),
    chien_dich: so('chien_dich'),
    tran_ngay: so('tran_ngay'),
    canh_bao: Math.min(so('canh_bao'), 100),
    vuot_gap: String(tho[TEN_CAI_DAT_ZNS.vuot_gap] ?? '').trim() === 'Có',
    toi_da_khach: so('toi_da_khach'),
    khong_trung: so('khong_trung'),
    gio_tu: chu('gio_tu'),
    gio_den: chu('gio_den'),
    loai_mau: doc_loai_mau(tho[TEN_CAI_DAT_ZNS.loai_mau]),
  };
}

const MAU_GIO = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** `zns_save_`: kiểm trước khi lưu. */
export function kiem_cau_hinh_zns(c: CauHinhZns): void {
  const sai = (m: string): never => {
    throw new LoiNghiepVu('cau_hinh_zns_khong_hop_le', m);
  };
  for (const k of [
    'ngan_sach',
    'tu_dong',
    'chien_dich',
    'tran_ngay',
    'canh_bao',
    'toi_da_khach',
    'khong_trung',
  ] as const) {
    if (!Number.isInteger(c[k]) || c[k] < 0) sai(`Số không hợp lệ: ${TEN_CAI_DAT_ZNS[k]}`);
  }
  if (c.canh_bao > 100) sai('Mức cảnh báo tối đa 100%.');
  if (c.tu_dong + c.chien_dich > c.ngan_sach) {
    sai('Tự động + Chiến dịch không được lớn hơn ngân sách tháng.');
  }
  if (!MAU_GIO.test(c.gio_tu) || !MAU_GIO.test(c.gio_den)) {
    sai('Giờ gửi không hợp lệ (dạng 08:00).');
  }
}

/* ============ Chi phí đã dùng ============ */

export type NguonZns = 'tu_dong' | 'chien_dich';
export type TrangThaiTinZns = 'dang_cho' | 'thanh_cong' | 'loi' | 'chan' | 'khong_ro';

export interface TinZns {
  readonly luc: Date;
  readonly nguon: NguonZns;
  readonly trang_thai: TrangThaiTinZns;
  readonly don_gia: number;
  readonly khach_id: string | null;
  readonly mau_id: string;
  /** Loại tin nghiệp vụ của tin tự động. */
  readonly loai_tin: string | null;
  /** Tin OA miễn phí gửi thay ZNS trong chiến dịch. */
  readonly qua_oa: boolean;
}

/** Tin đã hoặc có thể đã đi: tính tiền và tính giới hạn. */
export function tinh_la_da_gui(t: Pick<TinZns, 'trang_thai'>): boolean {
  return (
    t.trang_thai === 'thanh_cong' || t.trang_thai === 'khong_ro' || t.trang_thai === 'dang_cho'
  );
}

export interface DaDungZns {
  readonly thang: number;
  readonly tu_dong: number;
  readonly chien_dich: number;
  readonly ngay: number;
  /** Số tin ZNS có phí trong tháng. */
  readonly so_tin: number;
}

/** `zns_spent_`. */
export function da_dung_zns(ds: readonly TinZns[], now: Date): DaDungZns {
  const ngay = ngay_viet_nam(now);
  const thang = ngay.slice(0, 7);
  const o = { thang: 0, tu_dong: 0, chien_dich: 0, ngay: 0, so_tin: 0 };
  for (const t of ds) {
    if (!tinh_la_da_gui(t) || t.qua_oa) continue;
    const d = ngay_viet_nam(t.luc);
    if (d.slice(0, 7) === thang) {
      o.thang += t.don_gia;
      o[t.nguon] += t.don_gia;
      o.so_tin++;
    }
    if (d === ngay) o.ngay += t.don_gia;
  }
  return o;
}

/* ============ Kiểm trước mỗi tin ============ */

export interface MauZns {
  readonly template_id: string;
  readonly don_gia: number;
  readonly chi_chien_dich: boolean;
}

export type LyDoChanZns =
  | 'thieu_mau'
  | 'du_so_tin_loai'
  | 'ngoai_gio'
  | 'mau_chi_chien_dich'
  | 'mau_chua_co_gia'
  | 'het_ngan_sach_thang'
  | 'het_ngan_sach_phan'
  | 'cham_tran_ngay'
  | 'du_so_tin_khach'
  | 'trung_mau';

export type KetQuaKiemZns =
  | { readonly duoc: true; readonly gia: number }
  | {
      readonly duoc: false;
      readonly ly_do: LyDoChanZns;
      readonly thong_bao: string;
      /** Tự hết sau (giờ gửi, trần ngày): giữ tin chờ thay vì bỏ. */
      readonly hoan: boolean;
      /** `chung`: mọi khách đều bị (tạm dừng chiến dịch); `khach`: chỉ khách này. */
      readonly pham_vi: 'chung' | 'khach';
    };

export interface DauVaoKiemZns {
  readonly nguon: NguonZns;
  /** null khi gửi thử. */
  readonly khach_id: string | null;
  readonly template_id: string;
  readonly mau: MauZns | null;
  readonly gap?: boolean;
  /** Loại tin nghiệp vụ của tin tự động (giới hạn riêng mỗi loại). */
  readonly loai_tin?: string | null;
  readonly cau_hinh: CauHinhZns;
  readonly da_dung: DaDungZns;
  /** Tin của khách này: trong tháng và trong `khong_trung` ngày gần nhất. */
  readonly tin_cua_khach: readonly TinZns[];
  readonly now: Date;
}

/** `zns_allow_`, cùng giới hạn theo loại tin của `zns_auto_`. */
export function kiem_gui_zns(v: DauVaoKiemZns): KetQuaKiemZns {
  const c = v.cau_hinh;
  const chan = (
    ly_do: LyDoChanZns,
    thong_bao: string,
    pham_vi: 'chung' | 'khach' = 'chung',
    hoan = false,
  ): KetQuaKiemZns => ({ duoc: false, ly_do, thong_bao, hoan, pham_vi });

  if (!v.template_id) return chan('thieu_mau', 'Chưa chọn mẫu ZNS cho loại tin này');
  const thang = ngay_viet_nam(v.now).slice(0, 7);
  const cua_khach = v.khach_id
    ? v.tin_cua_khach.filter((t) => t.khach_id === v.khach_id && tinh_la_da_gui(t))
    : [];
  const trong_thang = cua_khach.filter((t) => ngay_viet_nam(t.luc).startsWith(thang));

  if (v.nguon === 'tu_dong' && v.loai_tin) {
    const toi_da = c.loai_mau[v.loai_tin]?.toi_da ?? 0;
    const da = trong_thang.filter((t) => t.nguon === 'tu_dong' && t.loai_tin === v.loai_tin).length;
    if (toi_da && da >= toi_da) {
      return chan('du_so_tin_loai', `Đã đủ ${toi_da} ZNS "${v.loai_tin}" tháng này`, 'khach');
    }
  }
  if (!trong_gio_gui(v.now, c.gio_tu, c.gio_den)) {
    return chan('ngoai_gio', `Ngoài giờ gửi ZNS (${c.gio_tu}–${c.gio_den})`, 'chung', true);
  }
  if (v.mau?.chi_chien_dich && v.nguon !== 'chien_dich') {
    return chan('mau_chi_chien_dich', 'Mẫu chỉ dùng cho chiến dịch');
  }
  const gia = v.mau?.don_gia ?? 0;
  if (gia <= 0) return chan('mau_chua_co_gia', 'Mẫu ZNS chưa có đơn giá');

  const vuot = !!v.gap && c.vuot_gap && v.nguon === 'tu_dong';
  if (!vuot) {
    const sp = v.da_dung;
    const phan = v.nguon === 'chien_dich' ? c.chien_dich : c.tu_dong;
    const da = v.nguon === 'chien_dich' ? sp.chien_dich : sp.tu_dong;
    if (sp.thang + gia > c.ngan_sach) return chan('het_ngan_sach_thang', 'Hết ngân sách ZNS tháng');
    if (da + gia > phan) {
      const ten = v.nguon === 'chien_dich' ? 'chiến dịch' : 'tự động';
      return chan('het_ngan_sach_phan', `Hết ngân sách ZNS ${ten} tháng`);
    }
    if (sp.ngay + gia > c.tran_ngay) {
      return chan('cham_tran_ngay', 'Chạm trần ZNS trong ngày', 'chung', true);
    }
  }
  if (v.khach_id) {
    // Tin OA miễn phí không phải ZNS: không tính vào giới hạn.
    if (c.toi_da_khach && trong_thang.filter((t) => !t.qua_oa).length >= c.toi_da_khach) {
      return chan('du_so_tin_khach', `Khách đã nhận đủ ${c.toi_da_khach} ZNS tháng này`, 'khach');
    }
    if (c.khong_trung) {
      const moc = cong_ngay(ngay_viet_nam(v.now), -c.khong_trung);
      const trung = cua_khach.some(
        (t) => !t.qua_oa && t.mau_id === v.template_id && ngay_viet_nam(t.luc) > moc,
      );
      if (trung) {
        return chan('trung_mau', `Đã gửi mẫu này cho khách trong ${c.khong_trung} ngày`, 'khach');
      }
    }
  }
  return { duoc: true, gia };
}

/* ============ Cảnh báo ngân sách ============ */

/**
 * `zns_warn_`: mức cần báo Admin và Quản lý (một lần mỗi mức mỗi tháng), null nếu không cần.
 * `muc_da_bao` là mức đã báo trong tháng này (0 nếu chưa).
 */
export function muc_canh_bao_zns(
  da_dung_thang: number,
  c: CauHinhZns,
  muc_da_bao: number,
): { muc: number; phan_tram: number } | null {
  if (!c.ngan_sach || !c.canh_bao) return null;
  const phan_tram = Math.floor((da_dung_thang * 100) / c.ngan_sach);
  const muc = phan_tram >= 100 ? 100 : phan_tram >= c.canh_bao ? c.canh_bao : 0;
  if (!muc || muc_da_bao >= muc) return null;
  return { muc, phan_tram };
}

/** Lời cảnh báo của `zns_warn_`; `thang` dạng `YYYY-MM`. */
export function thong_bao_canh_bao_zns(
  cb: { muc: number; phan_tram: number },
  da_dung_thang: number,
  ngan_sach: number,
  thang: string,
): { tieu_de: string; noi_dung: string } {
  const dau = cb.muc >= 100 ? 'Đã hết' : `Đã dùng ${cb.phan_tram}%`;
  return {
    tieu_de: `${dau} ngân sách ZNS tháng ${thang.slice(5)}/${thang.slice(0, 4)}`,
    noi_dung:
      `${viet_tien(da_dung_thang)} / ${viet_tien(ngan_sach)} đ` +
      (cb.muc >= 100 ? ' – ZNS tạm dừng, thông báo chuyển sang email.' : ''),
  };
}

/* ============ Mẫu và tham số ============ */

/** `ZNS_FIELD`: trường CRM ghép được vào tham số mẫu. */
export const TRUONG_ZNS = {
  TenKH: 'Tên doanh nghiệp',
  MaKH: 'Mã khách',
  MST: 'Mã số thuế',
  TenLH: 'Tên người liên hệ',
  NoiDung: 'Nội dung tin (tự động)',
  Link: 'Link',
  Ngay: 'Ngày gửi',
  SoTien: 'Số tiền (tự động)',
  HanTT: 'Hạn (tự động)',
  MaHD: 'Mã hồ sơ / đơn',
  GiaTri: 'Giá trị cố định (chiến dịch)',
} as const;

const GHEP_THEO_TEN: readonly (readonly [RegExp, string])[] = [
  [/ten_kh|customer_name|ten_khach/i, '{TenKH}'],
  [/ma_kh|customer_code/i, '{MaKH}'],
  [/noi_dung|content/i, '{NoiDung}'],
  [/link|url/i, '{Link}'],
  [/ngay|date/i, '{Ngay}'],
  [/tien|amount/i, '{SoTien}'],
  [/han/i, '{HanTT}'],
];

/** `zns_sync_`: giữ ghép đã sửa tay, tham số mới ghép đoán theo tên. */
export function ghep_tham_so_mac_dinh(
  tham_so: readonly string[],
  hien_co: Readonly<Record<string, string>>,
): Record<string, string> {
  const ra: Record<string, string> = { ...hien_co };
  for (const p of tham_so) {
    if (ra[p] !== undefined) continue;
    ra[p] = GHEP_THEO_TEN.find(([r]) => r.test(p))?.[1] ?? '';
  }
  return ra;
}

export type TagZns = 'giao_dich' | 'cham_soc' | 'quang_ba';

/** `zns_sync_`: tag Zalo trả về; rỗng thì giữ tag đang có. Tag quảng bá chỉ dùng cho chiến dịch. */
export function tag_zns(cua_zalo: string, hien_co: TagZns | null): TagZns | null {
  if (cua_zalo === 'PROMOTION' || cua_zalo === '3') return 'quang_ba';
  if (cua_zalo === 'CUSTOMER_CARE' || cua_zalo === '2') return 'cham_soc';
  return cua_zalo ? 'giao_dich' : hien_co;
}

export type BienZns = Readonly<Record<string, string | undefined>>;

/** `zns_data_`: điền biến của tin tự động; biến lạ giữ nguyên, mỗi giá trị tối đa 200 ký tự. */
export function du_lieu_mau_zns(
  ghep: Readonly<Record<string, string>>,
  bien: BienZns,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(ghep).map(([k, v]) => [
      k,
      String(v ?? '')
        .replace(/\{(\w+)\}/g, (x, t: string) => bien[t] ?? x)
        .slice(0, 200),
    ]),
  );
}

/**
 * `zns_cdPreview_`: giá trị nhập cho chiến dịch thay cho ghép của mẫu. `thieu` là tham số còn trống hoặc còn
 * biến chưa điền được: chiến dịch không lưu được. `du_lieu` đã bỏ biến thừa (đúng như lúc gửi).
 */
export function du_lieu_chien_dich(
  ghep: Readonly<Record<string, string>>,
  nhap: Readonly<Record<string, string>>,
  bien: BienZns,
): { du_lieu: Record<string, string>; thieu: string[] } {
  const du_lieu: Record<string, string> = {};
  const thieu: string[] = [];
  for (const k of Object.keys(ghep)) {
    const v = nhap[k]
      ? String(nhap[k])
      : String(ghep[k] ?? '').replace(/\{(\w+)\}/g, (x, t: string) => bien[t] ?? x);
    if (!v.trim() || /\{\w+\}/.test(v)) {
      thieu.push(k);
      du_lieu[k] = v.replace(/\{\w+\}/g, '').trim();
    } else du_lieu[k] = v;
  }
  return { du_lieu, thieu };
}

/** Tin OA miễn phí: `{TenKH}` hoặc `{{TenKH}}`. */
export function noi_dung_oa_zns(mau: string, ten_dn: string): string {
  return mau.replace(/\{\{?TenKH\}?\}/g, () => ten_dn);
}

/* ============ Bộ lọc và người nhận ============ */

export interface BoLocZns {
  /** Mã `TT_KH`; rỗng = mọi trạng thái. Thiếu = đang hợp tác. */
  readonly trang_thai?: readonly string[];
  readonly ke_toan?: boolean;
  readonly loai_kh?: string;
  readonly nv_id?: string;
  readonly co_mst?: boolean;
  /** Loại khách đã nhận tin chiến dịch trong N ngày. */
  readonly khong_nhan_ngay?: number;
  readonly bo_no_qua_han?: boolean;
  readonly oa_mien_phi?: boolean;
}

export const BO_LOC_ZNS_MAC_DINH: BoLocZns = {
  trang_thai: ['dang_hop_tac'],
  khong_nhan_ngay: 30,
};

export interface LienHeZns {
  readonly sdt: string | null;
  readonly la_chinh: boolean;
  readonly zalo_uid: string | null;
  readonly zalo_tuong_tac_cuoi: Date | null;
}

export interface KhachZns {
  readonly id: string;
  readonly trang_thai: string;
  readonly loai_kh: string | null;
  readonly nv_id: string | null;
  readonly mst: string | null;
  readonly sdt: string | null;
  readonly co_dich_vu_ke_toan: boolean;
  readonly tu_choi: boolean;
  /** Lần gần nhất nhận tin chiến dịch thành công. */
  readonly nhan_chien_dich_luc: Date | null;
  readonly no_qua_han: boolean;
  readonly lien_he: readonly LienHeZns[];
}

/** Một dòng của danh sách: đúng một trong `sdt` (ZNS) hoặc `uid` (tin OA miễn phí). */
export interface NguoiNhanZns {
  readonly khach_id: string;
  readonly sdt: string | null;
  readonly uid: string | null;
}

export interface ThongKeNguoiNhan {
  readonly khop: number;
  readonly khong_sdt: number;
  readonly loai_tru: number;
  readonly oa: number;
  readonly zns: number;
}

export interface NguCanhLoc {
  readonly now: Date;
  readonly zalo_bat: boolean;
  readonly cua_so?: CauHinhCuaSo;
}

function khop_trang_thai(k: KhachZns, loc: BoLocZns): boolean {
  const ds = loc.trang_thai ?? ['dang_hop_tac'];
  return !ds.length || ds.includes(k.trang_thai);
}

/** `zns_targets_`. `khach` gồm mọi khách còn hiệu lực. */
export function loc_nguoi_nhan_zns(
  khach: readonly KhachZns[],
  loc: BoLocZns,
  ctx: NguCanhLoc,
): { thong_ke: ThongKeNguoiNhan; danh_sach: NguoiNhanZns[] } {
  const st = { khop: 0, khong_sdt: 0, loai_tru: 0, oa: 0, zns: 0 };
  const danh_sach: NguoiNhanZns[] = [];
  const moc = cong_ngay(ngay_viet_nam(ctx.now), -(loc.khong_nhan_ngay ?? 0));
  for (const k of khach) {
    if (!khop_trang_thai(k, loc)) continue;
    if (loc.ke_toan && !k.co_dich_vu_ke_toan) continue;
    if (loc.loai_kh && k.loai_kh !== loc.loai_kh) continue;
    if (loc.nv_id && k.nv_id !== loc.nv_id) continue;
    if (loc.co_mst && !(k.mst ?? '').trim()) continue;
    st.khop++;
    const moi_nhan =
      !!loc.khong_nhan_ngay &&
      !!k.nhan_chien_dich_luc &&
      ngay_viet_nam(k.nhan_chien_dich_luc) > moc;
    if (k.tu_choi || moi_nhan || (loc.bo_no_qua_han && k.no_qua_han)) {
      st.loai_tru++;
      continue;
    }
    const uid =
      loc.oa_mien_phi && ctx.zalo_bat
        ? k.lien_he.find((l) => l.zalo_uid && cua_so_zalo(l, ctx.now, ctx.cua_so).mo)?.zalo_uid
        : undefined;
    if (uid) {
      st.oa++;
      danh_sach.push({ khach_id: k.id, sdt: null, uid });
      continue;
    }
    const chinh = k.lien_he.find((l) => l.la_chinh) ?? k.lien_he[0];
    const sdt = so_dien_thoai_zns(chinh?.sdt) || so_dien_thoai_zns(k.sdt);
    if (!sdt) {
      st.khong_sdt++;
      continue;
    }
    st.zns++;
    danh_sach.push({ khach_id: k.id, sdt, uid: null });
  }
  return { thong_ke: st, danh_sach };
}

export type LyDoBoNguoiNhan =
  'khong_con_khach' | 'doi_trang_thai' | 'tu_choi' | 'doi_so' | 'dong_cua_so';

/**
 * Kiểm lại một dòng của danh sách đã chốt ngay trước khi gửi (hệ cũ không kiểm). Không bao giờ đổi sang số
 * khác hay thêm người: số đã chốt không còn của khách thì bỏ; cửa sổ OA đã đóng thì bỏ, không chuyển sang
 * ZNS có phí.
 */
export function kiem_lai_nguoi_nhan(
  nguoi: NguoiNhanZns,
  khach: KhachZns | null,
  loc: BoLocZns,
  ctx: NguCanhLoc,
): { duoc: true } | { duoc: false; ly_do: LyDoBoNguoiNhan } {
  const bo = (ly_do: LyDoBoNguoiNhan) => ({ duoc: false as const, ly_do });
  if (!khach) return bo('khong_con_khach');
  if (khach.tu_choi) return bo('tu_choi');
  if (!khop_trang_thai(khach, loc)) return bo('doi_trang_thai');
  if (nguoi.uid) {
    const l = khach.lien_he.find((x) => x.zalo_uid === nguoi.uid);
    return ctx.zalo_bat && l && cua_so_zalo(l, ctx.now, ctx.cua_so).mo
      ? { duoc: true }
      : bo('dong_cua_so');
  }
  const so = [...khach.lien_he.map((l) => l.sdt), khach.sdt].map(so_dien_thoai_zns);
  return nguoi.sdt && so.includes(nguoi.sdt) ? { duoc: true } : bo('doi_so');
}

/* ============ Chiến dịch ============ */

export type TrangThaiChienDich =
  'nhap' | 'cho_duyet' | 'tu_choi' | 'da_duyet' | 'dang_gui' | 'dung' | 'xong';

export type HanhDongChienDich =
  'sua' | 'gui_duyet' | 'duyet' | 'tu_choi' | 'dung' | 'tiep_tuc' | 'xoa' | 'gui_thu';

const QUY_TAC_HANH_DONG: Record<
  HanhDongChienDich,
  {
    quyen: 'ZNS_CD' | 'ZNS_DUYET';
    tu: readonly TrangThaiChienDich[] | null;
    sang: TrangThaiChienDich | null;
    loi: string;
  }
> = {
  sua: {
    quyen: 'ZNS_CD',
    tu: ['nhap', 'tu_choi'],
    sang: 'nhap',
    loi: 'Chiến dịch đã gửi duyệt / đang chạy – không sửa được.',
  },
  gui_duyet: {
    quyen: 'ZNS_CD',
    tu: ['nhap', 'tu_choi'],
    sang: 'cho_duyet',
    loi: 'Chiến dịch không ở trạng thái nháp.',
  },
  duyet: {
    quyen: 'ZNS_DUYET',
    tu: ['cho_duyet'],
    sang: 'da_duyet',
    loi: 'Chiến dịch không ở trạng thái chờ duyệt.',
  },
  tu_choi: {
    quyen: 'ZNS_DUYET',
    tu: ['cho_duyet'],
    sang: 'tu_choi',
    loi: 'Chiến dịch không ở trạng thái chờ duyệt.',
  },
  dung: {
    quyen: 'ZNS_CD',
    tu: ['da_duyet', 'dang_gui'],
    sang: 'dung',
    loi: 'Chiến dịch không chạy.',
  },
  tiep_tuc: {
    quyen: 'ZNS_CD',
    tu: ['dung'],
    sang: 'dang_gui',
    loi: 'Chiến dịch không ở trạng thái dừng.',
  },
  xoa: {
    quyen: 'ZNS_CD',
    tu: ['nhap', 'tu_choi'],
    sang: null,
    loi: 'Chỉ xóa chiến dịch nháp / bị từ chối.',
  },
  gui_thu: { quyen: 'ZNS_CD', tu: null, sang: null, loi: '' },
};

/**
 * `zns_cdSave_`, `zns_cdAct_`: kiểm quyền và trạng thái, trả trạng thái mới (null: xóa hoặc không đổi).
 * Quyền là cờ; người tạo không tự duyệt hay từ chối, trừ Admin.
 */
export function kiem_thao_tac_chien_dich(v: {
  hanh_dong: HanhDongChienDich;
  trang_thai: TrangThaiChienDich;
  co_quyen: (ma: 'ZNS_CD' | 'ZNS_DUYET') => boolean;
  la_nguoi_tao: boolean;
  la_admin: boolean;
}): TrangThaiChienDich | null {
  const q = QUY_TAC_HANH_DONG[v.hanh_dong];
  if (!v.co_quyen(q.quyen)) {
    throw new LoiNghiepVu(
      'khong_co_quyen_zns',
      q.quyen === 'ZNS_CD'
        ? 'Chỉ Quản lý / Admin tạo chiến dịch ZNS.'
        : 'Chỉ Quản lý / Admin duyệt chiến dịch ZNS.',
    );
  }
  if (q.tu && !q.tu.includes(v.trang_thai)) {
    throw new LoiNghiepVu('trang_thai_chien_dich', q.loi);
  }
  if (q.quyen === 'ZNS_DUYET' && v.la_nguoi_tao && !v.la_admin) {
    throw new LoiNghiepVu('tu_duyet', 'Người tạo không tự duyệt chiến dịch của mình.');
  }
  return q.sang;
}

export type LichZns = 'ngay' | 'hen' | 'chia_dot';

/** `zns_cdSave_`: kiểm biểu mẫu chiến dịch. `thieu` lấy từ `du_lieu_chien_dich`. */
export function kiem_chien_dich(v: {
  ten: string;
  mau_da_duyet: boolean | null;
  lich: LichZns;
  moi_ngay: number;
  oa_mien_phi: boolean;
  noi_dung_oa: string;
  thieu: readonly string[];
}): void {
  const sai = (m: string): never => {
    throw new LoiNghiepVu('chien_dich_khong_hop_le', m);
  };
  if (!v.ten.trim()) sai('Nhập tên chiến dịch.');
  if (v.mau_da_duyet === null) sai('Chọn mẫu ZNS (đồng bộ mẫu trong Cài đặt › ZNS).');
  if (!v.mau_da_duyet) sai('Mẫu chưa được Zalo duyệt.');
  if (v.lich === 'chia_dot' && !(v.moi_ngay >= 1)) sai('Nhập số tin mỗi ngày.');
  if (v.oa_mien_phi && !v.noi_dung_oa.trim()) {
    sai('Nhập nội dung tin OA miễn phí (cho khách đang trong cửa sổ 7 ngày).');
  }
  if (v.thieu.length) {
    sai(
      `Nhập giá trị cho tham số: ${v.thieu.join(', ')} (trường CRM không có sẵn cho chiến dịch).`,
    );
  }
}

/** Lúc duyệt: danh sách vừa tính lại phải vừa cả ngân sách chiến dịch lẫn ngân sách tháng. */
export function kiem_ngan_sach_duyet(v: {
  so_tin_zns: number;
  don_gia: number;
  da_dung: DaDungZns;
  cau_hinh: CauHinhZns;
}): { chi_phi: number } {
  if (v.so_tin_zns > 0 && v.don_gia <= 0) {
    throw new LoiNghiepVu('mau_chua_co_gia', 'Mẫu ZNS chưa có đơn giá.');
  }
  const chi_phi = v.so_tin_zns * v.don_gia;
  const thieu = (ten: string, gioi_han: number, da: number): void => {
    if (chi_phi > 0 && da + chi_phi > gioi_han) {
      throw new LoiNghiepVu(
        'khong_du_ngan_sach_zns',
        `Không đủ ngân sách ${ten}: cần ${viet_tien(chi_phi)} đ, còn ${viet_tien(Math.max(gioi_han - da, 0))} đ.`,
      );
    }
  };
  thieu('chiến dịch', v.cau_hinh.chien_dich, v.da_dung.chien_dich);
  thieu('ZNS tháng', v.cau_hinh.ngan_sach, v.da_dung.thang);
  return { chi_phi };
}

/** `zns_cdTick_`: mỗi nhịp 10 phút gửi tối đa chừng này tin, chung cho mọi chiến dịch. */
export const ZNS_TOI_DA_MOI_NHIP = 60;

/**
 * Chiến dịch này được xếp thêm bao nhiêu tin trong nhịp hiện tại. `da_xep_hom_nay` đếm mọi dòng nhật ký của
 * chiến dịch trong ngày; `hen_luc` áp cho lịch hẹn giờ và chia đợt.
 */
export function so_tin_duoc_xep(v: {
  trang_thai: TrangThaiChienDich;
  lich: LichZns;
  hen_luc: Date | null;
  moi_ngay: number;
  da_xep_hom_nay: number;
  da_xep_trong_nhip: number;
  now: Date;
}): number {
  if (v.trang_thai !== 'da_duyet' && v.trang_thai !== 'dang_gui') return 0;
  if (v.lich !== 'ngay' && v.hen_luc && v.hen_luc.getTime() > v.now.getTime()) return 0;
  let n = ZNS_TOI_DA_MOI_NHIP - v.da_xep_trong_nhip;
  if (v.lich === 'chia_dot' && v.moi_ngay) n = Math.min(n, v.moi_ngay - v.da_xep_hom_nay);
  return Math.max(n, 0);
}

/** Chỉ gửi lại khi chắc chắn tin chưa đi (lỗi token); `khong_ro` không bao giờ gửi lại. */
export function gui_lai_zns_duoc(trang_thai: TrangThaiTinZns, ma_loi: number): boolean {
  return trang_thai === 'loi' && la_loi_token_zalo(ma_loi);
}

export interface TongKetChienDich {
  readonly da_gui: number;
  readonly thanh_cong: number;
  readonly loi: number;
  readonly chan: number;
  readonly khong_ro: number;
  readonly dang_cho: number;
  readonly chi_phi: number;
}

/** Số liệu của một chiến dịch từ nhật ký gửi (không kể gửi thử, là dòng không có khách). */
export function tong_ket_chien_dich(ds: readonly TinZns[]): TongKetChienDich {
  const o = { da_gui: 0, thanh_cong: 0, loi: 0, chan: 0, khong_ro: 0, dang_cho: 0, chi_phi: 0 };
  for (const t of ds) {
    // Tiền tính cả tin gửi thử, như hệ cũ.
    if (tinh_la_da_gui(t) && !t.qua_oa) o.chi_phi += t.don_gia;
    if (!t.khach_id) continue;
    o.da_gui++;
    o[t.trang_thai]++;
  }
  return o;
}

/** Danh sách đã được xử lý hết thì chiến dịch xong. */
export function chien_dich_xong(
  danh_sach: readonly Pick<NguoiNhanZns, 'khach_id'>[],
  khach_da_co_dong: ReadonlySet<string>,
): boolean {
  return danh_sach.every((x) => khach_da_co_dong.has(x.khach_id));
}

/** Thông báo cho người tạo khi chiến dịch kết thúc mà có tin lỗi hoặc không rõ; chỉ số đếm. */
export function thong_bao_loi_chien_dich(
  ten: string,
  t: TongKetChienDich,
): { tieu_de: string; noi_dung: string } | null {
  if (!t.loi && !t.khong_ro) return null;
  const y = [`${t.thanh_cong}/${t.da_gui} tin thành công`];
  if (t.loi) y.push(`${t.loi} lỗi`);
  if (t.khong_ro) y.push(`${t.khong_ro} không rõ kết quả`);
  return { tieu_de: `Chiến dịch ZNS có tin lỗi: ${ten}`, noi_dung: y.join(' · ') };
}
