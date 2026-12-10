/**
 * Lịch nghĩa vụ năm và hạn nộp tờ khai, viết lại `BangViec.js:lich_due_`, `lich_year_`, `TaxData.js:tk_han_`.
 * Q4 (chốt tạm): mẫu việc vẫn là nguồn hạn duy nhất; lịch chỉ tra cứu và **cảnh báo** khi lệch.
 */
import { cong_ngay, ngay_trong_thang, so_ngay_giua } from './ky.js';
import { ngay_lam_viec_ke_tiep } from './lich-lam-viec.js';

export type ChuKyLich = 'thang' | 'quy' | 'sau_thang' | 'nam' | 'mot_lan';

/** Một dòng `CH_LichNam`. */
export interface DongLich {
  chu_ky: ChuKyLich | null;
  /** Danh sách tháng, ví dụ `"1,4,7,10"`; trống = mặc định theo chu kỳ. */
  thang: string | null;
  /** Danh sách ngày theo thứ tự tháng; `cuối` = ngày cuối tháng. */
  ngay: string | null;
  khong_lui: boolean;
  nam_tu: number | null;
  nam_den: number | null;
}

export interface HanNghiaVu {
  thang: number;
  /** Ngày theo lịch, chưa lùi. */
  goc: string;
  han: string;
  lui: boolean;
}

const THANG_MAC_DINH: Record<ChuKyLich, readonly number[]> = {
  thang: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  quy: [1, 4, 7, 10],
  sau_thang: [6, 12],
  nam: [12],
  mot_lan: [12],
};

/** `lich_due_`: các hạn của một việc trong năm `nam` (hạn có thể đã lùi sang năm sau). */
export function han_nghia_vu(
  dong: DongLich,
  nam: number,
  ngay_le: ReadonlySet<string>,
): HanNghiaVu[] {
  const ck = dong.chu_ky ?? 'nam';
  const tu = dong.nam_tu || 0;
  if (nam < tu || nam > (dong.nam_den || 9999)) return [];
  if (ck === 'mot_lan' && tu && nam !== tu) return [];
  const khai = (dong.thang ?? '')
    .split(/[,;\s]+/)
    .map(Number)
    .filter((x) => x >= 1 && x <= 12);
  const cac_thang = khai.length ? khai : THANG_MAC_DINH[ck];
  const cac_ngay = (dong.ngay ?? '')
    .split(/[,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  return cac_thang.map((thang, i) => {
    const ng = cac_ngay[Math.min(i, cac_ngay.length - 1)] ?? 'cuối';
    const d = /cu[oố]i/i.test(ng) ? 31 : Math.max(Number(ng) || 31, 1);
    const goc = ngay_trong_thang(nam, thang, d);
    const han = dong.khong_lui ? goc : ngay_lam_viec_ke_tiep(goc, ngay_le);
    return { thang, goc, han, lui: han !== goc };
  });
}

/**
 * `lich_year_`: lịch của năm `nam`, gồm cả hạn cuối năm trước bị lùi sang. Dòng đã tắt bị ẩn; sắp theo
 * Pháp luật trước, rồi `thu_tu`, rồi tên.
 */
export function lich_nghia_vu_nam<
  T extends DongLich & {
    kich_hoat: boolean;
    loai: string | null;
    thu_tu: number | null;
    ten_viec: string;
  },
>(
  cac_dong: readonly T[],
  nam: number,
  ngay_le: ReadonlySet<string>,
): { dong: T; ev: HanNghiaVu[] }[] {
  const trong_nam = (e: HanNghiaVu) => e.han.startsWith(`${nam}-`);
  const phap_luat = (t: T) => (t.loai === 'phap_luat' ? 0 : 1);
  return cac_dong
    .filter((r) => r.kich_hoat)
    .map((dong) => ({
      dong,
      ev: [
        ...han_nghia_vu(dong, nam, ngay_le).filter(trong_nam),
        ...han_nghia_vu(dong, nam - 1, ngay_le).filter(trong_nam),
      ],
    }))
    .filter(({ dong, ev }) => {
      const ap_nam =
        dong.chu_ky === 'mot_lan'
          ? nam === dong.nam_tu
          : nam >= (dong.nam_tu || 0) && nam <= (dong.nam_den || 9999);
      return ev.length > 0 || ap_nam;
    })
    .sort(
      (a, b) =>
        phap_luat(a.dong) - phap_luat(b.dong) ||
        (a.dong.thu_tu || 999) - (b.dong.thu_tu || 999) ||
        a.dong.ten_viec.localeCompare(b.dong.ten_viec),
    );
}

/** Loại kỳ của tờ khai trong file XML: tháng, quý, năm (quyết toán), khác. */
export type KieuToKhai = 'M' | 'Q' | 'Y' | (string & {});

const cuoi_thang = (nam: number, thang: number) =>
  ngay_trong_thang(thang > 12 ? nam + 1 : nam, thang > 12 ? thang - 12 : thang, 31);

/**
 * `tk_han_`: hạn nộp tờ khai (chưa gồm gia hạn). Tháng: ngày 20 tháng sau; quý: cuối tháng đầu quý sau;
 * quyết toán đủ 12 tháng: cuối tháng thứ 3 sau năm, giữa năm: +45 ngày; loại khác: +10 ngày. Không đủ dữ
 * liệu → chuỗi rỗng.
 */
export function han_nop_to_khai(
  p: { kieu: KieuToKhai; ky: string; den?: string | null; tu?: string | null },
  ngay_le: ReadonlySet<string>,
): string {
  const { kieu, ky, den, tu } = p;
  let d = '';
  if (kieu === 'M' && /^\d{4}-\d{2}$/.test(ky)) {
    const dau = cuoi_thang(Number(ky.slice(0, 4)), Number(ky.slice(5)) + 1);
    d = `${dau.slice(0, 8)}20`;
  } else if (kieu === 'Q' && /^\d{4}-Q[1-4]$/.test(ky)) {
    d = cuoi_thang(Number(ky.slice(0, 4)), Number(ky.slice(6)) * 3 + 1);
  } else if (kieu === 'Y' && den) {
    const du_nam = tu ? so_ngay_giua(den, tu) >= 360 : den.endsWith('-12-31');
    d = du_nam
      ? cuoi_thang(Number(den.slice(0, 4)), Number(den.slice(5, 7)) + 3)
      : cong_ngay(den, 45);
  } else if (den) d = cong_ngay(den, 10);
  return d ? ngay_lam_viec_ke_tiep(d, ngay_le) : '';
}

/**
 * Q4: cảnh báo khi hạn mà mẫu việc sinh ra không trùng hạn nào của dòng lịch đã gắn trong cùng tháng.
 * Trả null khi khớp hoặc dòng lịch không có hạn ở tháng đó.
 */
export function canh_bao_lech_han(
  han_viec: string,
  dong: DongLich,
  ngay_le: ReadonlySet<string>,
): { han_viec: string; han_lich: string[] } | null {
  const nam = Number(han_viec.slice(0, 4));
  const cung_thang = [nam - 1, nam]
    .flatMap((y) => han_nghia_vu(dong, y, ngay_le))
    .filter((e) => e.han.slice(0, 7) === han_viec.slice(0, 7))
    .map((e) => e.han);
  if (!cung_thang.length || cung_thang.includes(han_viec)) return null;
  return { han_viec, han_lich: cung_thang };
}
