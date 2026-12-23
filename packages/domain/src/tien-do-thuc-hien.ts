/**
 * Tiến độ thực hiện dự kiến in trên báo giá, xác nhận đơn, hợp đồng, phụ lục (S71).
 * Viết lại `Docs.js:tg_of_`, `tg_text_`, `tg_range_`, `tg_mocMacDinh_`, `tg_plan_`, `tg_fromBG_`,
 * `tg_ctx_`, `tg_block_` (golden: `docs/input/golden/van-ban`). Thuần, không I/O.
 */
import { cong_ngay } from './ky.js';
import { la_ngay_lam_viec, ngay_hoan_thanh_du_kien, type DonViThoiGian } from './lich-lam-viec.js';

const ngay_vn = (n: string) => n.split('-').reverse().join('/');

/** Thời gian của một dòng dịch vụ. `den = 0` nghĩa là chưa khai. */
export interface ThoiGianDv {
  tu: number;
  den: number;
  don_vi: DonViThoiGian;
  /** Có in ngày dự kiến không (chế độ "Theo từng dịch vụ"). */
  hien: boolean;
  ghi_chu: string;
  /** Mã enum `CHU_KY_THU`: dịch vụ định kỳ không khai thời gian vẫn có dòng riêng. */
  chu_ky: string | null;
}

export interface NguonThoiGian {
  tg_tu?: number | null;
  tg_den?: number | null;
  tg_don_vi?: string | null;
  tg_hien_ngay?: boolean | string | null;
  tg_ghi_chu?: string | null;
  chu_ky_thu?: string | null;
}

const DON_VI = new Set<string>(['ngay_lam_viec', 'ngay', 'thang']);

/** `tg_of_`: dòng báo giá đã chỉnh (`tg_set`) dùng số của dòng, còn lại theo danh mục dịch vụ. */
export function thoi_gian_cua(
  dong: (NguonThoiGian & { tg_set?: boolean | null }) | null,
  danh_muc: NguonThoiGian | null,
): ThoiGianDv {
  const x = dong ?? {};
  const c = danh_muc ?? {};
  const src: NguonThoiGian = dong?.tg_set ? dong : c;
  const tu = Number(src.tg_tu) || 0;
  const den = Number(src.tg_den) || tu;
  return {
    tu: tu || den,
    den,
    don_vi: DON_VI.has(src.tg_don_vi ?? '') ? (src.tg_don_vi as DonViThoiGian) : 'ngay_lam_viec',
    hien: src.tg_hien_ngay === true || src.tg_hien_ngay === 'Có',
    ghi_chu: String(src.tg_ghi_chu ?? ''),
    chu_ky: x.chu_ky_thu || c.chu_ky_thu || null,
  };
}

const TEN_DON_VI: Record<DonViThoiGian, string> = {
  thang: 'tháng',
  ngay: 'ngày',
  ngay_lam_viec: 'ngày làm việc',
};

/** `tg_text_`: "5 – 7 ngày làm việc". */
export function mo_ta_thoi_gian(tu: number, den: number, don_vi: DonViThoiGian): string {
  let a = Number(tu) || 0;
  const b = Number(den) || a;
  if (!a || a > b) a = b;
  return `${a && a < b ? `${a} – ` : ''}${b} ${TEN_DON_VI[don_vi]}`;
}

/** `tg_range_`: một ngày hoặc "từ – đến" (dd/MM/yyyy). */
export const khoang_ngay = (a: string, b: string) =>
  a === b || !a ? ngay_vn(b) : `${ngay_vn(a)} – ${ngay_vn(b)}`;

/** `tg_mocMacDinh_`: ngày làm việc kế tiếp sau ngày văn bản. */
export function moc_mac_dinh(ngay: string, ngay_le: ReadonlySet<string>): string {
  let d = cong_ngay(ngay, 1);
  for (let g = 0; !la_ngay_lam_viec(d, ngay_le) && g < 40; g++) d = cong_ngay(d, 1);
  return d;
}

export interface TuyChonTienDo {
  /** Mã `TG_CACH`. */
  cach: string;
  /** Mã `TG_HIEN`. */
  hien: string;
  moc: string;
}

/** `tg_fromBG_` (phần tùy chọn): lấy theo báo giá, mốc ghi tay chỉ dùng khi muộn hơn. */
export function tuy_chon_tien_do(
  bg: {
    tg_cach?: string | null;
    tg_hien_ngay?: string | null;
    tg_moc_ngay?: string | null;
  } | null,
  moc_md: string,
  giu_moc: boolean,
): TuyChonTienDo {
  const o: TuyChonTienDo = { cach: 'song_song', hien: 'theo_tung_dich_vu', moc: moc_md };
  if (!bg) return o;
  o.cach = bg.tg_cach || o.cach;
  o.hien = bg.tg_hien_ngay || o.hien;
  if (bg.tg_moc_ngay && (giu_moc || bg.tg_moc_ngay > o.moc)) o.moc = bg.tg_moc_ngay;
  return o;
}

export interface DongTienDo {
  ten: string;
  text: string;
  tu_ngay: string | null;
  den_ngay: string | null;
  hien: boolean;
  ghi_chu: string;
  dinh_ky: boolean;
}

export interface KeHoachTienDo {
  dong: DongTienDo[];
  /** Số dòng có thời gian (không tính dòng định kỳ). */
  so_co_han: number;
  tong: {
    tu_ngay: string;
    den_ngay: string;
    text: string;
    tu: number;
    den: number;
    don_vi: DonViThoiGian | null;
    hien: boolean;
  } | null;
  moc: string;
  lan_luot: boolean;
}

const DINH_KY: Record<string, string> = {
  thang: 'Thực hiện hằng tháng',
  quy: 'Thực hiện hằng quý',
  nam: 'Thực hiện hằng năm',
};

/** `tg_plan_`. */
export function lap_tien_do(
  dich_vu: readonly { ten: string; tg: ThoiGianDv }[],
  opt: TuyChonTienDo,
  ngay_le: ReadonlySet<string>,
): KeHoachTienDo {
  const lan_luot = opt.cach === 'lan_luot';
  const dong: DongTienDo[] = [];
  const co_han: (DongTienDo & ThoiGianDv)[] = [];
  let pTu = '';
  let pDen = '';
  for (const x of dich_vu) {
    const t = x.tg;
    if (!(t.den > 0)) {
      const text = t.chu_ky ? DINH_KY[t.chu_ky] : undefined;
      if (text) {
        dong.push({
          ten: x.ten,
          text,
          tu_ngay: null,
          den_ngay: null,
          hien: false,
          ghi_chu: t.ghi_chu,
          dinh_ky: true,
        });
      }
      continue;
    }
    const sTu = lan_luot && pTu ? cong_ngay(pTu, 1) : opt.moc;
    const sDen = lan_luot && pDen ? cong_ngay(pDen, 1) : opt.moc;
    const eTu = ngay_hoan_thanh_du_kien(sTu, t.tu, t.don_vi, ngay_le);
    const eDen = ngay_hoan_thanh_du_kien(sDen, t.den, t.don_vi, ngay_le);
    const hien =
      opt.hien === 'hien_ngay_cu_the' ? true : opt.hien === 'chi_ghi_thoi_gian' ? false : t.hien;
    const r: DongTienDo = {
      ten: x.ten,
      text: mo_ta_thoi_gian(t.tu, t.den, t.don_vi),
      tu_ngay: eTu,
      den_ngay: eDen,
      hien,
      ghi_chu: t.ghi_chu,
      dinh_ky: false,
    };
    dong.push(r);
    co_han.push({ ...t, ...r });
    pTu = eTu;
    pDen = eDen;
  }
  let tong: KeHoachTienDo['tong'] = null;
  if (co_han.length) {
    const lon_nhat = (ds: string[]) => ds.sort().at(-1)!;
    const u = co_han[0]!.don_vi;
    const cung = co_han.every((r) => r.don_vi === u);
    const so = (k: 'tu' | 'den') =>
      lan_luot ? co_han.reduce((a, r) => a + r[k], 0) : Math.max(...co_han.map((r) => r[k]));
    tong = {
      tu_ngay: lon_nhat(co_han.map((r) => r.tu_ngay!)),
      den_ngay: lon_nhat(co_han.map((r) => r.den_ngay!)),
      text: cung ? mo_ta_thoi_gian(so('tu'), so('den'), u) : '',
      tu: cung ? so('tu') : 0,
      den: cung ? so('den') : 0,
      don_vi: cung ? u : null,
      hien:
        opt.hien === 'hien_ngay_cu_the'
          ? true
          : opt.hien === 'chi_ghi_thoi_gian'
            ? false
            : co_han.every((r) => r.hien),
    };
  }
  return { dong, so_co_han: co_han.length, tong, moc: opt.moc, lan_luot };
}

/** `tg_ctx_`: hai câu điều khoản thời gian mà mẫu dùng. */
export function dieu_khoan_thoi_gian(co_tien_do: boolean, ngay_vb: string) {
  if (!co_tien_do) {
    return {
      DieuKhoanThoiGian:
        'Thời gian thực hiện được tính từ khi Bên mua cung cấp đủ hồ sơ và thanh toán khoản tạm ứng.',
      DieuKhoanThoiGianHD: `Thời hạn thực hiện: theo thỏa thuận của hai bên, tính từ ngày ${ngay_vb} và khi Bên A đã cung cấp đầy đủ hồ sơ, thông tin cần thiết và thanh toán khoản tạm ứng.`,
    };
  }
  return {
    DieuKhoanThoiGian:
      'Thời gian thực hiện nêu tại mục Tiến độ thực hiện dự kiến được tính từ khi Bên mua cung cấp đủ hồ sơ và thanh toán khoản tạm ứng; không bao gồm thời gian cơ quan nhà nước yêu cầu bổ sung hồ sơ và các ngày nghỉ lễ.',
    DieuKhoanThoiGianHD:
      'Thời hạn thực hiện dự kiến theo bảng dưới đây, tính từ khi Bên A đã cung cấp đầy đủ hồ sơ, thông tin cần thiết và thanh toán khoản tạm ứng; thời gian xử lý của cơ quan nhà nước (nếu có) và các ngày nghỉ lễ không tính vào thời hạn này:',
  };
}

export interface KhoiTienDo {
  /** Câu gọn thay cho bảng khi mọi dịch vụ cùng thời gian, làm song song. */
  gon: { nhan: string; noi_dung: string } | null;
  dong: { ten: string; thoi_gian: string; du_kien: string; ghi_chu: string }[];
  ket: { nhan: string; noi_dung: string } | null;
}

/** `tg_block_`: nội dung khối `[TIEN_DO_THUC_HIEN]`; null khi không có gì để in. */
export function khoi_tien_do(p: KeHoachTienDo, ben: 'Bên A' | 'Quý khách'): KhoiTienDo | null {
  if (!p.dong.length) return null;
  const t = p.tong;
  const gion =
    p.dong.length > 1 &&
    !p.lan_luot &&
    p.dong.every((r) => r.text && r.text === p.dong[0]!.text && !r.ghi_chu && !r.hien);
  const sau = `kể từ khi ${ben} cung cấp đủ hồ sơ và thanh toán tạm ứng.`;
  if (gion && t && !t.hien) {
    return {
      gon: {
        nhan: 'Dự kiến hoàn thành toàn bộ:',
        noi_dung: `trong vòng ${t.text || p.dong[0]!.text} (${p.dong.length} dịch vụ thực hiện cùng lúc) ${sau}`,
      },
      dong: [],
      ket: null,
    };
  }
  let ket: KhoiTienDo['ket'] = null;
  if (t && (p.so_co_han > 1 || t.hien)) {
    const lan = p.lan_luot && p.so_co_han > 1 ? ' (các dịch vụ thực hiện lần lượt)' : '';
    if (t.hien) {
      ket = {
        nhan: `Dự kiến hoàn thành${p.so_co_han > 1 ? ' toàn bộ' : ''}:`,
        noi_dung: `${t.text ? `${t.text}${lan}, ` : ''}khoảng ${khoang_ngay(t.tu_ngay, t.den_ngay)}, nếu ${ben} cung cấp đủ hồ sơ và thanh toán tạm ứng trước ngày ${ngay_vn(p.moc)}.`,
      };
    } else if (t.text) {
      ket = { nhan: 'Dự kiến hoàn thành toàn bộ:', noi_dung: `trong vòng ${t.text}${lan} ${sau}` };
    }
  }
  return {
    gon: null,
    dong: p.dong.map((r) => ({
      ten: r.ten,
      thoi_gian: r.text,
      du_kien: r.hien && r.den_ngay ? `Dự kiến xong: ${khoang_ngay(r.tu_ngay!, r.den_ngay)}` : '',
      ghi_chu: r.ghi_chu,
    })),
    ket,
  };
}
