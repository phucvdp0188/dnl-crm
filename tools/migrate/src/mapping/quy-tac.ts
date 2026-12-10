import { ma_enum, ma_loai_nhac_no, ENUM_NGHIEP_VU, type TenEnum } from '@dnl/domain';
import {
  chuan_chuoi_so,
  chuan_co_khong,
  chuan_ky_thang,
  chuan_ky_thu,
  chuan_ngay,
  chuan_so_le,
  chuan_so_nguyen,
  chuan_thoi_diem,
  chuan_tien,
  tach_danh_sach,
  type KetQuaChuan,
  type LoaiChuoiSo,
} from '../chuan-hoa.js';
import type { SoIssue } from '../issue.js';
import { id_cua_ma } from '../uuid.js';
import type { CotSpec } from './kieu.js';

/**
 * Quy tắc chuyển một ô (cột "Quy tắc" trong docs/migration-mapping.md).
 * Hậu tố `!` = bắt buộc: thiếu hoặc mồ côi thì bỏ cả dòng (lỗi). Không có `!` thì để null (cảnh báo).
 */
export interface QuyTac {
  ten: string;
  tham_so?: string;
  bat_buoc: boolean;
}

export const QUY_TAC_HOP_LE = new Set([
  'giu',
  'chu_thuong',
  'chuoi_so',
  'ngay',
  'thoi_diem',
  'tien',
  'phan_tram',
  'so',
  'enum',
  'co_khong',
  'mot_la_true',
  'danh_muc',
  'json',
  'fk',
  'ds_ma',
  'ma_dv',
  'ds_ma_dv',
  'ds_chuoi',
  'dong',
  'ma_ngoai',
  'bo',
  'tach',
  // Phí định kỳ và công nợ (S7-CN)
  'ky_thu',
  'ky_thang',
  'so_blank',
  'phan_tram_xnk',
  'loai_nhac_no',
  'dien_giai_cn',
  // Việc định kỳ, báo cáo thuế (S7-M2)
  'ds_file',
  'ds_so_hieu',
  'tk_chi_tiet',
  // riêng NguoiDung
  'mat_khau',
  'salt',
  'vai_tro',
  'mang',
  'trang_thai_nd',
]);

export function phan_tich_quy_tac(s: string): QuyTac {
  const bat_buoc = s.endsWith('!');
  const than = bat_buoc ? s.slice(0, -1) : s;
  const i = than.indexOf(':');
  const ten = i < 0 ? than : than.slice(0, i);
  const tham_so = i < 0 ? undefined : than.slice(i + 1);
  if (!QUY_TAC_HOP_LE.has(ten)) throw new Error(`Quy tắc không biết: ${s}`);
  if (ten === 'enum' && !(tham_so! in ENUM_NGHIEP_VU)) throw new Error(`Enum không biết: ${s}`);
  return { ten, tham_so, bat_buoc };
}

export interface NguCanh {
  /** Sheet nguồn (ghi vào issue). */
  sheet: string;
  code: string;
  issues: SoIssue;
  /** Mã hợp lệ của bảng đích (`schema.bang`) để kiểm khóa ngoại. */
  ma_hop_le(bang: string): ReadonlySet<string>;
  /** Mọi MaDV có trong CH_DichVu. */
  ma_dv: ReadonlySet<string>;
}

/** Giá trị hệ cũ ghi vào cột người dùng khi việc không do người nào làm (`Tasks.js`, `Web.js`, `Reports.js`). */
const TAC_NHAN_HE_THONG = new Set(['HỆ THỐNG', 'WEBSITE', 'KHÁCH HÀNG']);

/** Cột người dùng chứa tác nhân hệ thống: ghi nhận ở mức thông tin, giá trị để trống. */
function la_tac_nhan_he_thong(ctx: NguCanh, bang: string, cot: string, ma: string): boolean {
  if (bang !== 'sys.users' || !TAC_NHAN_HE_THONG.has(ma.normalize('NFC'))) return false;
  ctx.issues.them({
    muc_do: 'thong_tin',
    bang: ctx.sheet,
    code: ctx.code,
    cot,
    gia_tri: ma,
    ma_loi: 'tac_nhan_he_thong',
    thong_diep: 'Do hệ cũ tự ghi, không phải người dùng; để trống',
  });
  return true;
}

/** Kết quả: giá trị đã chuyển, hoặc `bo_dong` (lý do) khi dòng không nạp được. */
export interface KetQuaCot {
  gia_tri: unknown;
  bo_dong?: string;
}

function canh_bao(ctx: NguCanh, cot: string, raw: string, ma_loi: string, thong_diep: string) {
  ctx.issues.them({
    muc_do: 'canh_bao',
    bang: ctx.sheet,
    code: ctx.code,
    cot,
    gia_tri: raw,
    ma_loi,
    thong_diep,
  });
}

function tu_ket_qua<T>(
  ctx: NguCanh,
  cot: string,
  raw: string,
  r: KetQuaChuan<T>,
  mo_ta: string,
): T | null {
  if (r.gia_tri === undefined) {
    canh_bao(ctx, cot, raw, 'sai_dinh_dang', `Không đọc được ${mo_ta}, để trống`);
    return null;
  }
  if (r.canh_bao) canh_bao(ctx, cot, raw, r.canh_bao, `Đã sửa ${mo_ta}`);
  return r.gia_tri;
}

/** Chuyển một ô theo spec. Quy tắc riêng của NguoiDung và `tach`/`bo` xử lý ở transform. */
export function chuyen_o(spec: CotSpec, raw: string, ctx: NguCanh): KetQuaCot {
  const [nguon, , kieu, qt_chuoi] = spec;
  const qt = phan_tich_quy_tac(qt_chuoi);
  const s = raw ?? '';
  const rong = s.trim() === '';

  if (rong && qt.bat_buoc) return { gia_tri: null, bo_dong: `Thiếu ${nguon}` };

  switch (qt.ten) {
    case 'giu':
    case 'ma_ngoai':
    case 'danh_muc':
      return { gia_tri: rong ? null : s };
    case 'chu_thuong':
      return { gia_tri: rong ? null : s.trim().toLowerCase() };
    case 'chuoi_so':
      return {
        gia_tri: tu_ket_qua(
          ctx,
          nguon,
          s,
          chuan_chuoi_so(s, qt.tham_so as LoaiChuoiSo),
          qt.tham_so!,
        ),
      };
    case 'ngay': {
      const v = tu_ket_qua(ctx, nguon, s, chuan_ngay(s), 'ngày');
      // NgayTao (date) → created_at (timestamptz): 00:00 giờ Việt Nam
      return { gia_tri: v && kieu === 'timestamptz' ? `${v}T00:00:00+07:00` : v };
    }
    case 'thoi_diem':
      return { gia_tri: tu_ket_qua(ctx, nguon, s, chuan_thoi_diem(s), 'thời điểm') };
    case 'tien':
      return { gia_tri: tu_ket_qua(ctx, nguon, s, chuan_tien(s), 'số tiền') };
    case 'phan_tram':
      return { gia_tri: tu_ket_qua(ctx, nguon, s, chuan_so_le(s, 2, 1000), 'phần trăm') };
    case 'so':
      if (kieu === 'integer') {
        return { gia_tri: tu_ket_qua(ctx, nguon, s, chuan_so_nguyen(s), 'số') };
      }
      return { gia_tri: tu_ket_qua(ctx, nguon, s, chuan_so_le(s, 2, 1e10), 'số') };
    case 'enum': {
      if (rong) return { gia_tri: null };
      const m = ma_enum(qt.tham_so as TenEnum, s);
      if (m === undefined) {
        canh_bao(ctx, nguon, s, 'enum_la', `Giá trị không có trong ${qt.tham_so}, để trống`);
        return { gia_tri: null };
      }
      return { gia_tri: m };
    }
    case 'co_khong': {
      const mac_dinh = qt.tham_so === undefined ? null : qt.tham_so === 'true';
      const r = chuan_co_khong(s, mac_dinh);
      if (r.gia_tri === undefined) {
        canh_bao(ctx, nguon, s, 'co_khong_la', 'Không phải Có/Không, lấy mặc định');
        return { gia_tri: mac_dinh };
      }
      return { gia_tri: r.gia_tri };
    }
    case 'json': {
      if (rong) return { gia_tri: null };
      try {
        return { gia_tri: JSON.parse(s) as unknown };
      } catch {
        canh_bao(ctx, nguon, s, 'json_loi', 'JSON hỏng, giữ nguyên chuỗi');
        return { gia_tri: s };
      }
    }
    case 'fk': {
      if (rong) return { gia_tri: null };
      const ma = s.trim();
      const [bang, ma_loi = 'mo_coi'] = qt.tham_so!.split(':') as [string, string?];
      if (ctx.ma_hop_le(bang).has(ma)) return { gia_tri: id_cua_ma(bang, ma) };
      if (!qt.bat_buoc && la_tac_nhan_he_thong(ctx, bang, nguon, s.trim()))
        return { gia_tri: null };
      if (qt.bat_buoc) return { gia_tri: null, bo_dong: `${nguon}=${ma} không có trong ${bang}` };
      canh_bao(ctx, nguon, ma, ma_loi, `Không có ${ma} trong ${bang}, để trống`);
      return { gia_tri: null };
    }
    case 'ds_ma': {
      const bang = qt.tham_so!;
      const hop_le = ctx.ma_hop_le(bang);
      const ids: string[] = [];
      for (const ma of tach_danh_sach(s)) {
        if (hop_le.has(ma)) ids.push(id_cua_ma(bang, ma));
        else canh_bao(ctx, nguon, ma, 'mo_coi', `Không có ${ma} trong ${bang}, bỏ khỏi danh sách`);
      }
      return { gia_tri: rong ? null : ids };
    }
    case 'ma_dv': {
      if (rong) return { gia_tri: null };
      const ma = s.trim();
      if (!ctx.ma_dv.has(ma)) canh_bao(ctx, nguon, ma, 'ma_dv_la', 'MaDV không có trong CH_DichVu');
      return { gia_tri: ma };
    }
    case 'ds_ma_dv': {
      if (rong) return { gia_tri: null };
      const ds = tach_danh_sach(s);
      for (const ma of ds) {
        if (!ctx.ma_dv.has(ma))
          canh_bao(ctx, nguon, ma, 'ma_dv_la', 'MaDV không có trong CH_DichVu');
      }
      return { gia_tri: ds };
    }
    case 'ky_thu':
    case 'ky_thang': {
      const r = qt.ten === 'ky_thu' ? chuan_ky_thu(s) : chuan_ky_thang(s);
      if (r.gia_tri === undefined) {
        const thong_diep = 'Kỳ không đọc được';
        if (qt.bat_buoc) return { gia_tri: null, bo_dong: `${nguon}=${s}: ${thong_diep}` };
        canh_bao(ctx, nguon, s, 'ky_la', `${thong_diep}, để trống`);
        return { gia_tri: null };
      }
      return { gia_tri: tu_ket_qua(ctx, nguon, s, r, 'kỳ') };
    }
    case 'so_blank': {
      // `Db.js:NUM_BLANK`: ô trống khác 0 (ToKhaiXNK trống = theo hồ sơ khách).
      if (rong) return { gia_tri: null };
      return { gia_tri: tu_ket_qua(ctx, nguon, s, chuan_so_nguyen(s), 'số') };
    }
    case 'phan_tram_xnk': {
      // Q7: khách ghi 0% nghĩa là miễn phụ thu, không rơi về mức mặc định như hệ cũ.
      const r = tu_ket_qua(ctx, nguon, s, chuan_so_le(s, 2, 1000), 'phần trăm');
      if (r !== null && Number(r) === 0) {
        ctx.issues.them({
          muc_do: 'thong_tin',
          bang: ctx.sheet,
          code: ctx.code,
          cot: nguon,
          gia_tri: s,
          ma_loi: 'phu_thu_xnk_0',
          thong_diep: 'Hệ cũ coi 0% là chưa nhập (lấy mức mặc định); để trống để số không đổi (Q7)',
        });
        return { gia_tri: null };
      }
      return { gia_tri: r };
    }
    case 'loai_nhac_no': {
      if (rong) return { gia_tri: null };
      const m = ma_loai_nhac_no(s);
      if (m === null) {
        canh_bao(ctx, nguon, s, 'loai_nhac_no_la', 'Loại nhắc nợ lạ, ghi "Khác" và giữ chuỗi gốc');
        return { gia_tri: 'khac' };
      }
      return { gia_tri: m };
    }
    case 'dien_giai_cn':
      // Tiền tố `[DVK…]`, `[NOCU]` và nhãn "Thu theo Quý" tách ở `chuyen_cong_no`.
      return { gia_tri: rong ? null : s };
    case 'ds_file': {
      // Cột kiểu `f`: mỗi file một dòng, dữ liệu cũ hơn nối bằng dấu phẩy trước URL.
      const ds = s
        .split(/[\r\n]+|[,;]\s*(?=https?:\/\/)/)
        .map((x) => x.trim())
        .filter((x) => x !== '');
      return { gia_tri: ds.length ? ds : null };
    }
    case 'ds_so_hieu': {
      const ds = tach_danh_sach(s);
      return { gia_tri: ds.length ? ds : null };
    }
    case 'tk_chi_tiet': {
      // "Số hiệu = Tên", mỗi dòng một tài khoản.
      const kq: Record<string, string> = {};
      for (const dong of s.split(/\r?\n/)) {
        if (dong.trim() === '') continue;
        const m = dong.match(/^\s*([0-9A-Za-z.]+)\s*[=:]\s*(.*)$/);
        if (m) kq[m[1]!] = m[2]!.trim();
        else canh_bao(ctx, nguon, dong, 'sai_dinh_dang', 'Dòng không có dạng "Số hiệu = Tên", bỏ');
      }
      return { gia_tri: Object.keys(kq).length ? kq : null };
    }
    case 'ds_chuoi':
      return {
        gia_tri: rong
          ? null
          : s
              .split(',')
              .map((x) => x.trim())
              .filter((x) => x !== ''),
      };
    case 'dong':
      return {
        gia_tri: rong
          ? null
          : s
              .split(/\r?\n/)
              .map((x) => x.replace(/^\s*[-•*+]\s*/, '').trim())
              .filter((x) => x !== ''),
      };
    default:
      throw new Error(`Quy tắc ${qt.ten} phải xử lý riêng (${nguon})`);
  }
}
