/**
 * Nạp dữ liệu cho các hàm thuần phí định kỳ (`@dnl/domain` `phi-dinh-ky.ts`, `cong-no.ts`):
 * danh mục giá, bậc thang, hóa đơn tháng, dịch vụ khách, khách, cài đặt, ngày lễ.
 * Chỉ đọc; phía gọi giữ transaction và khóa.
 */
import {
  doc_giam_gia_quy,
  doc_phan_tram,
  type BoiCanhTinhPhi,
  type CauHinhPhi,
  type DichVuKhach,
  type DongBacThang,
  type DongGiaDichVu,
  type HoaDonThang,
  type Ky,
  type KhachLapPhi,
} from '@dnl/domain';
import { and, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { caiDatChu, ngayLe } from '../common/du-lieu.js';
import type { DbOrTx } from '../db/client.js';
import { bacThang, dichVu, hoaDonThang, khachHang, khDichVu } from '../db/schema/index.js';

const so = (v: string | null) => (v === null ? null : Number(v));
const thuTu = (v: number | null) => (v === null ? {} : { thu_tu: v });

/** Số nguyên từ cài đặt; trống hoặc không đọc được → null (domain dùng mặc định của hệ cũ). */
function soNguyen(v: string): number | null {
  if (!v.trim()) return null;
  const n = Number(v.trim());
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/** Cài đặt dùng khi tính phí và hạn (`Billing.js`, `Db.js:setting_`), tên giữ như hệ cũ. */
export async function cauHinhPhi(tx: DbOrTx): Promise<CauHinhPhi> {
  return {
    phu_thu_xnk_mac_dinh: doc_phan_tram(await caiDatChu(tx, 'PhuThuXNK_MacDinh')),
    han_thanh_toan_ngay: soNguyen(await caiDatChu(tx, 'HanThanhToanNgay')),
    han_thu_quy_ngay: soNguyen(await caiDatChu(tx, 'HanThuQuyNgay')),
  };
}

/** Cài đặt `LapPhiTuDong` (Q11): job lập phí chỉ chạy khi bật rõ ràng; thiếu hoặc lạ = tắt. */
export async function lapPhiTuDongBat(tx: DbOrTx): Promise<boolean> {
  const v = (await caiDatChu(tx, 'LapPhiTuDong')).toLowerCase();
  return ['true', '1', 'có', 'co', 'bật', 'bat', 'on', 'yes'].includes(v);
}

export function raKhach(k: typeof khachHang.$inferSelect): KhachLapPhi {
  return {
    id: k.id,
    linh_vuc: k.linhVuc,
    thue_vat: k.thueVat,
    co_xnk: k.coXnk ?? false,
    // numeric(5,2) "1.10" → 110 (phần trăm × 100); null = chưa nhập, 0 = miễn (Q7).
    phu_thu_xnk: k.phuThuXnk === null ? null : doc_phan_tram(k.phuThuXnk),
    trang_thai: k.trangThai,
    tam_ngung_no: k.tamNgungNo,
  };
}

export function raDichVuKhach(s: typeof khDichVu.$inferSelect): DichVuKhach {
  return {
    id: s.id,
    khach_hang_id: s.khachHangId,
    ma_dv: s.maDv,
    trang_thai: s.trangThai,
    tu_ngay: s.tuNgay,
    den_ngay: s.denNgay,
    muc_phi_rieng: so(s.mucPhiRieng),
    ky_thu_phi: s.kyThuPhi,
    giam_gia: doc_giam_gia_quy(s.giamGia),
    han_thu_ngay: s.hanThuNgay,
  };
}

export function raGiaDichVu(r: typeof dichVu.$inferSelect): DongGiaDichVu {
  return {
    ma_dv: r.maDv,
    ten_dv: r.tenDv,
    khach_hang_id: r.khachHangId,
    linh_vuc: r.linhVuc,
    cach_tinh_phi: r.cachTinhPhi,
    nhom_dv: r.nhomDv,
    chu_ky_thu: r.chuKyThu,
    don_gia: so(r.donGia),
    kich_hoat: r.kichHoat,
    ...thuTu(r.thuTu),
  };
}

export function raBacThang(r: typeof bacThang.$inferSelect): DongBacThang {
  return {
    ma_dv: r.maDv,
    khach_hang_id: r.khachHangId,
    linh_vuc: r.linhVuc,
    tu_so_hd: r.tuSoHd,
    den_so_hd: r.denSoHd,
    chi_khi_khong_hd: r.chiKhiKhongHd,
    muc_phi: Number(r.mucPhi),
    moi_them_hd: r.moiThemHd,
    phi_them: so(r.phiThem),
    ...thuTu(r.thuTu),
  };
}

/** Thứ tự dòng như sheet cũ: theo mã (`length(code), code`). */
const theoMa = (code: AnyPgColumn) => [sql`length(${code})`, code];

export interface BoiCanhLapPhi {
  khach: KhachLapPhi[];
  dich_vu_khach: DichVuKhach[];
  boi_canh: BoiCanhTinhPhi;
  ngay_le: ReadonlySet<string>;
}

/**
 * Bối cảnh tính phí cho một tháng (hoặc kỳ quý, năm chứa tháng đó).
 * `khachIds = null`: mọi khách. Hóa đơn tháng nạp từ đầu năm trước đến hết năm sau của `thang`
 * (đủ cho kỳ quý, năm và nhánh "Bằng phí tháng 12").
 */
export async function napBoiCanh(
  tx: DbOrTx,
  thang: Ky,
  khachIds: readonly string[] | null,
): Promise<BoiCanhLapPhi> {
  if (khachIds && !khachIds.length) {
    return {
      khach: [],
      dich_vu_khach: [],
      boi_canh: { gia_dich_vu: [], bac_thang: [], hoa_don_thang: [], dich_vu_khach: [] },
      ngay_le: new Set(),
    };
  }
  const nam = Number(thang.slice(0, 4));
  const loc = (col: AnyPgColumn) => (khachIds ? inArray(col, [...khachIds]) : undefined);

  const khach = await tx
    .select()
    .from(khachHang)
    .where(and(isNull(khachHang.deletedAt), loc(khachHang.id)));
  const dvk = await tx
    .select()
    .from(khDichVu)
    .where(and(isNull(khDichVu.deletedAt), loc(khDichVu.khachHangId)))
    .orderBy(...theoMa(khDichVu.code));
  const gia = await tx
    .select()
    .from(dichVu)
    .where(isNull(dichVu.deletedAt))
    .orderBy(...theoMa(dichVu.code));
  const bac = await tx
    .select()
    .from(bacThang)
    .where(isNull(bacThang.deletedAt))
    .orderBy(...theoMa(bacThang.code));
  const hdt = await tx
    .select()
    .from(hoaDonThang)
    .where(
      and(
        isNull(hoaDonThang.deletedAt),
        loc(hoaDonThang.khachHangId),
        gte(hoaDonThang.ky, `${nam - 1}-01`),
        lte(hoaDonThang.ky, `${nam + 1}-12`),
      ),
    );

  const dich_vu_khach = dvk.map(raDichVuKhach);
  return {
    khach: khach.map(raKhach),
    dich_vu_khach,
    boi_canh: {
      gia_dich_vu: gia.map(raGiaDichVu),
      bac_thang: bac.map(raBacThang),
      hoa_don_thang: hdt.map((h): HoaDonThang => ({
        khach_hang_id: h.khachHangId,
        ky: h.ky as Ky,
        so_hd_dau_vao: h.soHdDauVao,
        so_hd_dau_ra: h.soHdDauRa,
        to_khai_xnk: h.toKhaiXnk,
      })),
      dich_vu_khach,
      cau_hinh: await cauHinhPhi(tx),
    },
    ngay_le: await ngayLe(tx),
  };
}
