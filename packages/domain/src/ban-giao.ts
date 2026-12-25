/**
 * Bàn giao (menu 26, K23): hồ sơ, chứng từ cho khách (`Handover.js`) và công việc khi nhân viên nghỉ
 * (`StaffOps.js:bgnv_stats_`). Bản 3.16.26. Hàm thuần: người gọi đọc DB rồi đưa dòng vào đây.
 *
 * Khác hệ cũ (C15: tài khoản đăng nhập của khách không đưa vào app): dòng mẫu nguồn
 * `tai_khoan_dang_nhap` thành dòng nhập tay; số liệu bàn giao không có cột tài khoản.
 */
import type { SoLieuNhanVien } from './bao-cao-nv.js';
import { ngay_trong_thang } from './ky.js';

export const CAM_KET_BAN_GIAO_MAC_DINH = [
  '1. Bên giao đã bàn giao đầy đủ các hồ sơ, tài liệu, thiết bị, thông tin tài khoản nêu trên cho Bên nhận tại thời điểm ký biên bản.',
  '2. Bên nhận đã kiểm tra số lượng, tình trạng hồ sơ và đồng ý nhận bàn giao. Kể từ thời điểm bàn giao, Bên nhận chịu trách nhiệm lưu trữ, bảo quản hồ sơ theo quy định của Luật Kế toán (sổ kế toán, báo cáo tài chính năm lưu trữ tối thiểu 10 năm).',
  '3. Đối với tài khoản điện tử và chữ ký số, Bên nhận có trách nhiệm đổi mật khẩu/mã PIN ngay sau khi nhận bàn giao.',
  '4. Bên giao tiếp tục hỗ trợ giải trình với cơ quan thuế đối với các kỳ đã thực hiện theo hợp đồng dịch vụ (nếu có).',
  '5. Biên bản được lập thành 02 bản có giá trị như nhau, mỗi bên giữ 01 bản.',
].join('\n');

export interface MauBanGiao {
  thu_tu: number;
  nhom: string;
  ten_ho_so: string;
  don_vi: string;
  /** Mã `HINH_THUC_HS`. */
  hinh_thuc: string;
  /** Mã `NGUON_BG`; null là dòng nhập tay. */
  nguon: string | null;
  kich_hoat: boolean;
}

const I = 'I. Hồ sơ pháp lý';
const II = 'II. Tờ khai, báo cáo thuế & BHXH đã nộp';
const III = 'III. Sổ sách & báo cáo tài chính';
const IV = 'IV. Chứng từ kế toán';
const V = 'V. Thiết bị, tài khoản & dữ liệu điện tử';
const VI = 'VI. Hồ sơ khác';

const mau = (
  thu_tu: number,
  nhom: string,
  ten_ho_so: string,
  don_vi: string,
  hinh_thuc: string,
  nguon: string | null = null,
): MauBanGiao => ({ thu_tu, nhom, ten_ho_so, don_vi, hinh_thuc, nguon, kich_hoat: true });

/** `bgkh_mauMacDinh_`. */
export const MAU_BAN_GIAO_MAC_DINH: readonly MauBanGiao[] = [
  mau(
    10,
    I,
    'Giấy chứng nhận ĐKDN, thông báo của cơ quan thuế quản lý',
    'bộ',
    'ban_sao',
    'giay_phep_kd',
  ),
  mau(20, I, 'Hợp đồng dịch vụ kế toán / pháp lý đã ký', 'bộ', 'ban_goc', 'hop_dong'),
  mau(
    30,
    II,
    'Tờ khai, báo cáo đã nộp (bản đã ký số + thông báo chấp nhận)',
    'bộ',
    'file_dien_tu',
    'bao_cao_da_nop',
  ),
  mau(
    40,
    III,
    'Sổ Nhật ký chung, Sổ cái, Sổ chi tiết các tài khoản',
    'quyển',
    'ban_goc_file_dien_tu',
  ),
  mau(50, III, 'Bảng cân đối số phát sinh, Báo cáo tài chính năm', 'bộ', 'ban_goc_file_dien_tu'),
  mau(60, III, 'Sổ quỹ tiền mặt, sổ tiền gửi ngân hàng', 'quyển', 'ban_goc'),
  mau(70, III, 'Bảng tính giá thành, định mức, phân bổ CCDC, khấu hao TSCĐ', 'bộ', 'file_dien_tu'),
  mau(
    80,
    IV,
    'Chứng từ khách đã giao (hóa đơn, sổ phụ NH, bảng lương…)',
    'tháng',
    'ban_goc',
    'chung_tu_da_nhan',
  ),
  mau(90, IV, 'Phiếu thu, phiếu chi, phiếu nhập, phiếu xuất kho', 'bộ', 'ban_goc'),
  mau(100, IV, 'Bảng chấm công, bảng lương, hợp đồng lao động', 'bộ', 'ban_goc'),
  mau(110, V, 'Thiết bị chữ ký số (USB token)', 'cái', 'thiet_bi', 'chu_ky_so'),
  mau(120, V, 'Thông tin tài khoản đăng nhập', 'tài khoản', 'file_dien_tu', 'tai_khoan_dang_nhap'),
  mau(130, V, 'Thông tin gói hóa đơn điện tử', 'gói', 'file_dien_tu', 'goi_hoa_don_dien_tu'),
  mau(140, V, 'File dữ liệu phần mềm kế toán (bản sao lưu)', 'file', 'file_dien_tu'),
  mau(150, VI, 'Công văn, thông báo, quyết định của cơ quan thuế / BHXH', 'bộ', 'ban_goc'),
];

/* ───────────────────────── kỳ ───────────────────────── */

const MAU_NGAY = /^\d{4}-\d{2}-\d{2}$/;
const MAU_THANG = /^(\d{4})-(\d{2})$/;
const MAU_QUY = /^(\d{4})-Q([1-4])$/;

/** `ky_start_`: ngày đầu của kỳ (ngày, tháng, quý, năm); chuỗi lạ → `''`. */
export function ngay_dau_ky_bg(ky: string): string {
  let m: RegExpExecArray | null;
  if (MAU_NGAY.test(ky)) return ky;
  if (MAU_THANG.test(ky)) return `${ky}-01`;
  if ((m = MAU_QUY.exec(ky))) return ngay_trong_thang(Number(m[1]), Number(m[2]) * 3 - 2, 1);
  return /^\d{4}$/.test(ky) ? `${ky}-01-01` : '';
}

/** `ky_end_`. */
export function ngay_cuoi_ky_bg(ky: string): string {
  let m: RegExpExecArray | null;
  if (MAU_NGAY.test(ky)) return ky;
  if ((m = MAU_THANG.exec(ky))) return ngay_trong_thang(Number(m[1]), Number(m[2]), 31);
  if ((m = MAU_QUY.exec(ky))) return ngay_trong_thang(Number(m[1]), Number(m[2]) * 3, 31);
  return /^\d{4}$/.test(ky) ? `${ky}-12-31` : '';
}

/** `kyVi_`. */
export function nhan_ky_bg(ky: string): string {
  let m: RegExpExecArray | null;
  if ((m = MAU_THANG.exec(ky))) return `${m[2]}/${m[1]}`;
  if ((m = /^(\d{4})-Q(\d)$/.exec(ky))) return `Q${m[2]}/${m[1]}`;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ky))) return `PS ${m[3]}/${m[2]}/${m[1]}`;
  return ky;
}

/** `kyList_`: liệt kê khi tối đa 4 kỳ, nhiều hơn thì "đầu – cuối (n kỳ)". */
export function gop_ky(ds: readonly (string | null)[]): string {
  const kys = [...new Set(ds.filter((x): x is string => !!x))].sort((a, b) =>
    ngay_dau_ky_bg(a).localeCompare(ngay_dau_ky_bg(b)),
  );
  if (!kys.length) return '';
  if (kys.length <= 4) return kys.map(nhan_ky_bg).join(', ');
  return `${nhan_ky_bg(kys[0]!)} – ${nhan_ky_bg(kys[kys.length - 1]!)} (${kys.length} kỳ)`;
}

/* ───────────────────────── danh mục bàn giao hồ sơ ───────────────────────── */

export interface DongHoSo {
  nhom: string;
  ten_ho_so: string;
  ky_nam: string;
  so_luong: string;
  don_vi: string;
  hinh_thuc: string;
  ghi_chu: string;
}

export interface DuLieuHoSoKhach {
  giay_phep_kd: string | null;
  /** Phiếu báo cáo đã hoàn tất, gồm lưu trữ. */
  bao_cao: readonly { loai_bc: string | null; ky: string | null }[];
  /** Hồ sơ chứng từ đã nhận, gồm lưu trữ. */
  chung_tu: readonly { loai: string; ky: string | null }[];
  /** Chữ ký số văn phòng đang giữ (người giữ không phải khách) hoặc chưa ghi. */
  chu_ky_so: readonly {
    nha_cung_cap: string | null;
    so_serial: string | null;
    den_ngay: string | null;
    nguoi_giu_token: string | null;
  }[];
  hop_dong: readonly {
    so_hd: string | null;
    ma: string;
    loai_hd: string | null;
    tu_ngay: string | null;
    den_ngay: string | null;
  }[];
  /** Gói hóa đơn điện tử còn dùng. */
  goi_hddt: readonly {
    nha_cung_cap: string | null;
    ky_hieu: string | null;
    so_luong: number;
    con_lai: number;
  }[];
}

const ngay_vn = (n: string | null) => (n ? n.split('-').reverse().join('/') : '');

/** `bgkh_suggest_`: danh mục hồ sơ bàn giao của một khách trong khoảng kỳ, theo bộ mẫu. */
export function goi_y_ho_so(
  mau_ds: readonly MauBanGiao[],
  d: DuLieuHoSoKhach,
  tu_ky: string,
  den_ky: string,
  nhan_hinh_thuc: (ma: string) => string,
): DongHoSo[] {
  const tu = ngay_dau_ky_bg(tu_ky) || '0000-01-01';
  const den = ngay_cuoi_ky_bg(den_ky) || '9999-12-31';
  const trong_ky = (ky: string | null) => {
    const s = ngay_dau_ky_bg(ky ?? '');
    return !s || (s >= tu && s <= den);
  };
  const khoang =
    tu_ky || den_ky ? `${nhan_ky_bg(tu_ky) || '…'} – ${nhan_ky_bg(den_ky) || 'nay'}` : '';
  const dang_dung = mau_ds.filter((m) => m.kich_hoat).sort((a, b) => a.thu_tu - b.thu_tu);
  const ra: DongHoSo[] = [];
  const them = (m: MauBanGiao, o: Partial<DongHoSo>) =>
    ra.push({
      nhom: m.nhom,
      ten_ho_so: o.ten_ho_so || m.ten_ho_so,
      ky_nam: o.ky_nam ?? khoang,
      so_luong: o.so_luong ?? '',
      don_vi: o.don_vi || m.don_vi,
      hinh_thuc: o.hinh_thuc || nhan_hinh_thuc(m.hinh_thuc),
      ghi_chu: o.ghi_chu ?? '',
    });
  const theo_loai = <T>(ds: readonly T[], loai: (x: T) => string) => {
    const nhom = new Map<string, T[]>();
    for (const x of ds) nhom.set(loai(x), [...(nhom.get(loai(x)) ?? []), x]);
    return [...nhom.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  };

  for (const m of dang_dung.length ? dang_dung : MAU_BAN_GIAO_MAC_DINH) {
    switch (m.nguon) {
      case 'bao_cao_da_nop':
        for (const [loai, ds] of theo_loai(
          d.bao_cao.filter((b) => trong_ky(b.ky)),
          (b) => b.loai_bc ?? '',
        )) {
          them(m, {
            ten_ho_so: loai,
            ky_nam: gop_ky(ds.map((b) => b.ky)),
            so_luong: String(ds.length),
            ghi_chu: 'Bản đã ký số + thông báo chấp nhận',
          });
        }
        break;
      case 'chung_tu_da_nhan':
        for (const [loai, ds] of theo_loai(
          d.chung_tu.filter((c) => trong_ky(c.ky)),
          (c) => c.loai,
        )) {
          them(m, {
            ten_ho_so: loai,
            ky_nam: gop_ky(ds.map((c) => c.ky)),
            so_luong: String(new Set(ds.map((c) => c.ky)).size),
          });
        }
        break;
      case 'chu_ky_so':
        for (const x of d.chu_ky_so.filter((x) => !/khách/i.test(x.nguoi_giu_token ?? ''))) {
          them(m, {
            ten_ho_so: `USB token chữ ký số ${x.nha_cung_cap ?? ''}${x.so_serial ? ` – serial ${x.so_serial}` : ''}`,
            ky_nam: x.den_ngay ? `Hiệu lực đến ${ngay_vn(x.den_ngay)}` : '',
            so_luong: '1',
            ghi_chu: 'Kèm mã PIN (bàn giao riêng)',
          });
        }
        break;
      case 'hop_dong':
        for (const x of d.hop_dong) {
          them(m, {
            ten_ho_so: `Hợp đồng ${x.so_hd || x.ma} – ${x.loai_hd ?? ''}`,
            ky_nam:
              (x.tu_ngay ? ngay_vn(x.tu_ngay) : '') +
              (x.den_ngay ? ` – ${ngay_vn(x.den_ngay)}` : ''),
            so_luong: '1',
          });
        }
        break;
      case 'giay_phep_kd': {
        const muc = (d.giay_phep_kd ?? '')
          .split('\n')
          .filter(Boolean)
          .map((l) => l.split(' :: ')[0]!);
        if (muc.length) {
          for (const l of muc) {
            them(m, { ten_ho_so: `${m.ten_ho_so} – ${l}`, ky_nam: '', so_luong: '1' });
          }
        } else them(m, { ky_nam: '' });
        break;
      }
      case 'goi_hoa_don_dien_tu':
        for (const x of d.goi_hddt) {
          them(m, {
            ten_ho_so: `Gói hóa đơn điện tử ${x.nha_cung_cap ?? ''} ${x.ky_hieu ?? ''} – gói ${x.so_luong} số`,
            ky_nam: '',
            so_luong: '1',
            ghi_chu: `Còn ${Math.max(0, x.con_lai)} số chưa dùng`,
          });
        }
        break;
      default:
        them(m, {});
    }
  }
  return ra;
}

/** `bgkh_rows_`: bỏ dòng không tên, tối đa 300 dòng, mỗi ô tối đa 400 ký tự. */
export function chuan_dong_ho_so(
  ds: readonly Partial<Record<keyof DongHoSo, unknown>>[],
): DongHoSo[] {
  const o = (v: unknown) =>
    (typeof v === 'string' || typeof v === 'number' ? String(v) : '').slice(0, 400);
  return ds
    .filter((r) => o(r.ten_ho_so).trim())
    .slice(0, 300)
    .map((r) => ({
      nhom: o(r.nhom),
      ten_ho_so: o(r.ten_ho_so),
      ky_nam: o(r.ky_nam),
      so_luong: o(r.so_luong),
      don_vi: o(r.don_vi),
      hinh_thuc: o(r.hinh_thuc),
      ghi_chu: o(r.ghi_chu),
    }));
}

/* ───────────────────────── bàn giao khi nhân viên nghỉ ───────────────────────── */

export interface DongKhachBanGiao {
  ma: string;
  ten: string | null;
  mst: string | null;
  tinh_trang: string | null;
  trang_thai: string | null;
  ky_ke_khai: string | null;
  viec_mo: number;
  bao_cao_dang: number;
  cong_no: number;
  chung_tu_thieu: number;
  token_vp: number;
}

export interface DongPhoiHop {
  ma: string;
  ten_kh: string | null;
  tieu_de: string | null;
  vai_tro: 'Giám sát' | 'Phối hợp';
  nguoi_thuc_hien: string | null;
  han_xu_ly: string | null;
}

export interface SoLieuBanGiao extends SoLieuNhanVien {
  ds_khach: DongKhachBanGiao[];
  ds_phoi_hop: DongPhoiHop[];
}

export interface DuLieuBanGiao {
  /** Khách người bàn giao đang phụ trách. */
  khach: readonly {
    ma: string;
    ten: string | null;
    mst: string | null;
    tinh_trang: string | null;
    trang_thai: string | null;
    ky_ke_khai: string | null;
  }[];
  /** Theo mã khách: số còn lại của từng khoản nợ, số hồ sơ thiếu, số token văn phòng đang giữ. */
  cong_no: ReadonlyMap<string, number>;
  chung_tu_thieu: ReadonlyMap<string, number>;
  token_vp: ReadonlyMap<string, number>;
  /** Việc chưa đóng mà người bàn giao phối hợp hoặc giám sát. */
  viec_lien_quan: readonly {
    ma: string;
    ten_kh: string | null;
    tieu_de: string | null;
    nguoi_giam_sat: string | null;
    ten_nguoi_thuc_hien: string | null;
    han_xu_ly: string | null;
  }[];
}

/** `bgnv_stats_`: số liệu nhân viên cộng danh sách khách và việc phối hợp, giám sát. */
export function thong_ke_ban_giao(nv: string, s: SoLieuNhanVien, d: DuLieuBanGiao): SoLieuBanGiao {
  const dem = (ds: readonly { ma_kh: string | null }[]) => {
    const m = new Map<string, number>();
    for (const x of ds) if (x.ma_kh) m.set(x.ma_kh, (m.get(x.ma_kh) ?? 0) + 1);
    return m;
  };
  const viec = dem(s.ds_dang_mo);
  const phieu = dem(s.ds_bao_cao_dang);
  return {
    ...s,
    ds_khach: d.khach.map((k) => ({
      ...k,
      viec_mo: viec.get(k.ma) ?? 0,
      bao_cao_dang: phieu.get(k.ma) ?? 0,
      cong_no: d.cong_no.get(k.ma) ?? 0,
      chung_tu_thieu: d.chung_tu_thieu.get(k.ma) ?? 0,
      token_vp: d.token_vp.get(k.ma) ?? 0,
    })),
    ds_phoi_hop: d.viec_lien_quan.map((t) => ({
      ma: t.ma,
      ten_kh: t.ten_kh,
      tieu_de: t.tieu_de,
      vai_tro: t.nguoi_giam_sat === nv ? 'Giám sát' : 'Phối hợp',
      nguoi_thuc_hien: t.ten_nguoi_thuc_hien,
      han_xu_ly: t.han_xu_ly,
    })),
  };
}
