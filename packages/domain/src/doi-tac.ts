/**
 * Đối tác (nhà cung cấp): công nợ phải trả và hoa hồng giới thiệu NCC trả công ty. Viết lại `Sales.js:dt_debt_`,
 * `dt_data_`, `gt_open_`, `gt_receive_`, `gt_history_` (bản 3.16.26, chưa đối chiếu 3.16.28/29).
 * Người gọi chỉ đưa dòng đơn **chưa hủy** (`dt_ctx_`). Ngày trống so như chuỗi rỗng, như hệ cũ.
 */
import { LoiNghiepVu } from './loi.js';

export interface DongDoiTac {
  /** `ma_don` của đơn chứa dòng. */
  don: string;
  /** `NgayDangKy` của đơn. */
  ngay: string | null;
  thanh_tien: number;
  tien_vat: number;
  thanh_tien_nhap: number;
  /** Dòng "Giới thiệu – NCC thu trực tiếp". */
  ncc_thu: boolean;
  hhncc: number;
  /** Ngày NCC xác nhận khách đã trả. */
  ncc_da_thu: string | null;
}

export interface PhieuDoiTac {
  loai: string | null;
  so_tien: number;
  ngay: string | null;
  /** Mã đơn; phiếu trả trước không gắn đơn. */
  don?: string | null;
}

export interface CongNoDoiTac {
  dau_ky: number;
  phat_sinh: number;
  da_tra: number;
  con_lai: number;
  hh_dau_ky: number;
  hh_phat_sinh: number;
  hh_da_nhan: number;
  hh_con_lai: number;
}

const dau = (loai: string | null, duong: string) => (loai === duong ? 1 : -1);

/**
 * `dt_debt_`. `phieu` là phiếu trả đối tác (chi cộng, thu trừ: đối tác hoàn tiền); `phieu_hh` là phiếu khoản mục
 * "Hoa hồng giới thiệu" (thu cộng, chi trừ). Như hệ cũ, `NgayDauKy` của đối tác không tham gia.
 */
export function cong_no_doi_tac(p: {
  cong_no_dau_ky: number;
  dong: readonly DongDoiTac[];
  phieu: readonly PhieuDoiTac[];
  phieu_hh: readonly PhieuDoiTac[];
  tu?: string | null;
  den?: string | null;
}): CongNoDoiTac {
  const tu = p.tu || '';
  const den = p.den || '';
  let ps0 = 0;
  let ps = 0;
  let tr0 = 0;
  let tr = 0;
  let hp0 = 0;
  let hp = 0;
  let hn0 = 0;
  let hn = 0;
  const cong = (
    ngay: string,
    v: number,
    truoc: (v: number) => void,
    trong: (v: number) => void,
  ) => {
    if (tu && ngay < tu) truoc(v);
    else if (!den || ngay <= den) trong(v);
  };
  for (const l of p.dong) {
    cong(l.ngay ?? '', l.thanh_tien_nhap || 0, (v) => (ps0 += v), (v) => (ps += v)); // prettier-ignore
    if (l.ncc_thu && l.ncc_da_thu) {
      cong(l.ncc_da_thu.slice(0, 10), l.hhncc || 0, (v) => (hp0 += v), (v) => (hp += v)); // prettier-ignore
    }
  }
  for (const t of p.phieu) {
    cong(t.ngay ?? '', dau(t.loai, 'chi') * (t.so_tien || 0), (v) => (tr0 += v), (v) => (tr += v)); // prettier-ignore
  }
  for (const t of p.phieu_hh) {
    cong(t.ngay ?? '', dau(t.loai, 'thu') * (t.so_tien || 0), (v) => (hn0 += v), (v) => (hn += v)); // prettier-ignore
  }
  const dau_ky = (p.cong_no_dau_ky || 0) + ps0 - tr0;
  return {
    dau_ky,
    phat_sinh: ps,
    da_tra: tr,
    con_lai: dau_ky + ps - tr,
    hh_dau_ky: hp0 - hn0,
    hh_phat_sinh: hp,
    hh_da_nhan: hn,
    hh_con_lai: hp0 - hn0 + hp - hn,
  };
}

/** `dt_data_`: giá trị phát sinh theo tháng, 12 tháng gần nhất có số. */
export function phat_sinh_theo_thang(dong: readonly DongDoiTac[]) {
  const m = new Map<string, number>();
  for (const l of dong) {
    const ky = (l.ngay ?? '').slice(0, 7);
    m.set(ky, (m.get(ky) ?? 0) + (l.thanh_tien_nhap || 0));
  }
  return [...m.keys()]
    .sort()
    .slice(-12)
    .map((ky) => ({ ky, gia_tri: m.get(ky)! }));
}

export interface DonChoHoaHong {
  don: string;
  ngay: string | null;
  /** NCC đã xác nhận khách trả. */
  xac_nhan: number;
  cho_xac_nhan: number;
  da_nhan: number;
  con_lai: number;
}

/** `gt_open_`: đơn còn hoa hồng phải thu hoặc còn chờ NCC xác nhận, cũ trước. */
export function don_cho_hoa_hong_ncc(
  dong: readonly DongDoiTac[],
  phieu_hh: readonly PhieuDoiTac[],
): DonChoHoaHong[] {
  const m = new Map<string, DonChoHoaHong>();
  for (const l of dong) {
    if (!l.ncc_thu) continue;
    let b = m.get(l.don);
    if (!b) {
      b = { don: l.don, ngay: l.ngay, xac_nhan: 0, cho_xac_nhan: 0, da_nhan: 0, con_lai: 0 };
      m.set(l.don, b);
    }
    if (l.ncc_da_thu) b.xac_nhan += l.hhncc || 0;
    else b.cho_xac_nhan += l.hhncc || 0;
  }
  for (const t of phieu_hh) {
    const b = t.don ? m.get(t.don) : undefined;
    if (b) b.da_nhan += dau(t.loai, 'thu') * (t.so_tien || 0);
  }
  return [...m.values()]
    .map((b) => ({ ...b, con_lai: b.xac_nhan - b.da_nhan }))
    .filter((b) => b.con_lai > 0 || b.cho_xac_nhan > 0)
    .sort((a, b) => `${a.ngay ?? ''}${a.don}`.localeCompare(`${b.ngay ?? ''}${b.don}`));
}

/**
 * `gt_receive_`: phân bổ tiền hoa hồng nhận được vào đơn cũ trước. Phần dư chỉ ghi khi `cho_phep_du`
 * (một phiếu "nhận trước", không gắn đơn).
 */
export function phan_bo_hoa_hong_ncc(p: {
  so_tien: number;
  don_cho: readonly DonChoHoaHong[];
  don?: string | null;
  cho_phep_du?: boolean;
  ten_doi_tac: string;
}): { don: string | null; so_tien: number }[] {
  const tien = Math.round(p.so_tien || 0);
  if (tien <= 0) {
    throw new LoiNghiepVu('so_tien_khong_hop_le', 'Nhập số tiền hoa hồng nhận được.');
  }
  let con = tien;
  const ra: { don: string | null; so_tien: number }[] = [];
  for (const b of p.don_cho) {
    if (con <= 0) break;
    if (b.con_lai <= 0 || (p.don && b.don !== p.don)) continue;
    const v = Math.min(con, b.con_lai);
    con -= v;
    ra.push({ don: b.don, so_tien: v });
  }
  if (con > 0) {
    if (!p.cho_phep_du) {
      throw new LoiNghiepVu(
        'vuot_hoa_hong_con_lai',
        `Số tiền lớn hơn hoa hồng còn phải thu (${(tien - con).toLocaleString('vi-VN')} đ). Kiểm tra lại, hoặc xác nhận thêm các đơn khách đã thanh toán NCC.`,
      );
    }
    ra.push({ don: null, so_tien: con });
  }
  if (!ra.length) {
    throw new LoiNghiepVu(
      'khong_co_hoa_hong',
      `Không có đơn nào còn hoa hồng phải thu từ ${p.ten_doi_tac}.`,
    );
  }
  return ra;
}

export type TinhTrangHoaHongDong =
  'cho_ncc_xac_nhan' | 'da_nhan' | 'nhan_mot_phan' | 'cho_nhan_hoa_hong';

/**
 * `gt_history_`: tiền nhận theo đơn được chia cho các dòng đã xác nhận, dòng xác nhận trước được trả trước.
 * `dong` theo thứ tự mã dòng. Trả về theo thứ tự đầu vào, kèm số đã nhận và ngày nhận đủ.
 */
export function chia_hoa_hong_theo_dong<T extends DongDoiTac>(
  dong: readonly T[],
  phieu_hh: readonly PhieuDoiTac[],
): (T & { da_nhan: number; ngay_nhan: string | null; tinh_trang: TinhTrangHoaHongDong })[] {
  const theoDon = new Map<string, T[]>();
  for (const l of dong) if (l.ncc_thu) theoDon.set(l.don, [...(theoDon.get(l.don) ?? []), l]);
  const nhan = new Map<T, { da_nhan: number; ngay_nhan: string | null }>();
  for (const [don, ds] of theoDon) {
    const phieu = phieu_hh
      .filter((t) => t.don === don)
      .map((t) => ({
        ngay: (t.ngay ?? '').slice(0, 10),
        tien: dau(t.loai, 'thu') * (t.so_tien || 0),
      }))
      .sort((a, b) => a.ngay.localeCompare(b.ngay));
    let pi = 0;
    let con = 0;
    let ngayCuoi = '';
    const xep = [...ds].sort((a, b) =>
      (a.ncc_da_thu || '9999').localeCompare(b.ncc_da_thu || '9999'),
    );
    for (const l of xep) {
      const hh = l.hhncc || 0;
      let got = 0;
      let ngay = '';
      if (l.ncc_da_thu) {
        while (got < hh && (con > 0 || pi < phieu.length)) {
          if (con <= 0) {
            con = phieu[pi]!.tien;
            ngayCuoi = phieu[pi]!.ngay;
            pi++;
            continue;
          }
          const v = Math.min(con, hh - got);
          got += v;
          con -= v;
          ngay = ngayCuoi;
        }
      }
      nhan.set(l, { da_nhan: got, ngay_nhan: got >= hh && hh > 0 ? ngay || null : null });
    }
  }
  return dong
    .filter((l) => l.ncc_thu)
    .map((l) => {
      const n = nhan.get(l)!;
      const hh = l.hhncc || 0;
      return {
        ...l,
        ...n,
        tinh_trang: !l.ncc_da_thu
          ? 'cho_ncc_xac_nhan'
          : n.da_nhan >= hh
            ? 'da_nhan'
            : n.da_nhan > 0
              ? 'nhan_mot_phan'
              : 'cho_nhan_hoa_hong',
      };
    });
}
