/**
 * Nạp dữ liệu từ DB thành đầu vào của domain lương và thù lao (`DuLieuThuLao`). Ánh xạ theo
 * `packages/domain/src/luong.golden.test.ts`.
 *
 * **Id đưa vào domain là mã** (`ND002`, mã dòng đơn), không phải uuid: `keys` của bảng đã chốt và ô chia P3
 * (`ND002=60`) của hệ cũ giữ nguyên được.
 */
import {
  CAU_HINH_3P_MAC_DINH,
  DON_GIA_CONG_DOAN_MAC_DINH,
  KHOAN_MUC_HOA_HONG_GT,
  ma_enum,
  ngay_viet_nam,
  type CachThue,
  type CachTinhLuong,
  type CheDoLuong,
  type CongThang,
  type DongCauHinh3P,
  type DonGiaCongDoan,
  type DuLieuThuLao,
  type MaVaiTro,
  type MangNguoiDung,
  type NguoiTinhLuong,
} from '@dnl/domain';
import { eq, isNotNull, isNull, and } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import {
  baoCao,
  baoGia,
  baoGiaDong,
  bangLuong,
  cauHinh3p,
  cheDoLuong,
  chiTietDon,
  congThang,
  congViec,
  dichVu,
  donGiaCongDoan,
  donHang,
  duAn,
  duAnDongDon,
  khachHang,
  roles,
  thanhToan,
  users,
} from '../db/schema/index.js';

export const so = (v: string | null | undefined) => Number(v ?? 0);
export const soHoacNull = (v: string | null | undefined) =>
  v === null || v === undefined ? null : Number(v);
const ngayCua = (v: Date | null) => (v ? ngay_viet_nam(v) : null);

/** Mã cách tính lương trong DB ↔ giá trị của domain. */
export const CACH_LUONG: Record<string, CachTinhLuong> = {
  luong_3p: '3p',
  cong_doan: 'cong_doan',
  khong_ap_dung: 'khong_ap_dung',
};

export function nhom<T, K>(ds: readonly T[], khoa: (x: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>();
  for (const x of ds) {
    const k = khoa(x);
    const cu = out.get(k);
    if (cu) cu.push(x);
    else out.set(k, [x]);
  }
  return out;
}

const DKKD = /đkkd|thành lập|thay đổi|giải thể/i;

export interface NguoiDung extends NguoiTinhLuong {
  /** `sys.users.id`. */
  uuid: string;
  ho_ten: string;
  dang_lam: boolean;
  quan_ly_truc_tiep: string | null;
}

export interface SoNguoi {
  ds: NguoiDung[];
  theoUuid: ReadonlyMap<string, NguoiDung>;
  theoMa: ReadonlyMap<string, NguoiDung>;
  /** uuid → mã; không có thì `null`. */
  ma: (uuid: string | null | undefined) => string | null;
}

/** Nhân viên công ty (mọi trạng thái: bảng cũ còn nhắc người đã nghỉ). */
export async function napNguoi(tx: DbOrTx): Promise<SoNguoi> {
  const rows = await tx
    .select({
      uuid: users.id,
      code: users.code,
      hoTen: users.hoTen,
      vaiTro: roles.code,
      mang: users.mang,
      status: users.status,
      deletedAt: users.deletedAt,
      quanLy: users.quanLyTrucTiep,
    })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(eq(roles.actorType, 'staff'))
    .orderBy(users.code);
  const ds = rows.map((u): NguoiDung => ({
    id: u.code,
    uuid: u.uuid,
    ten: u.hoTen,
    ho_ten: u.hoTen,
    vai_tro: u.vaiTro as MaVaiTro,
    mang: u.mang as MangNguoiDung,
    dang_lam: u.status === 'hoat_dong' && !u.deletedAt,
    quan_ly_truc_tiep: u.quanLy,
  }));
  const theoUuid = new Map(ds.map((u) => [u.uuid, u]));
  return {
    ds,
    theoUuid,
    theoMa: new Map(ds.map((u) => [u.id, u])),
    ma: (id) => (id ? (theoUuid.get(id)?.id ?? null) : null),
  };
}

export async function napCauHinh3p(tx: DbOrTx) {
  return tx.select().from(cauHinh3p).where(isNull(cauHinh3p.deletedAt)).orderBy(cauHinh3p.code);
}

export const dongCauHinh = (r: typeof cauHinh3p.$inferSelect): DongCauHinh3P => ({
  loai: r.loai as DongCauHinh3P['loai'],
  ma: r.ma,
  ten: r.ten,
  so_tien: soHoacNull(r.soTien),
  dieu_kien: r.dieuKien,
  tinh_theo_cong: r.tinhTheoCong,
  dong_bhxh: r.dongBhxh,
  chiu_thue: r.chiuThue,
  tu_thang: r.tuThang,
  thu_tu: r.thuTu,
  kich_hoat: r.kichHoat,
});

export async function napDonGia(tx: DbOrTx) {
  return tx
    .select()
    .from(donGiaCongDoan)
    .where(isNull(donGiaCongDoan.deletedAt))
    .orderBy(donGiaCongDoan.thuTu, donGiaCongDoan.code);
}

export const dongDonGia = (r: typeof donGiaCongDoan.$inferSelect): DonGiaCongDoan => ({
  id: r.code,
  thu_tu: r.thuTu,
  nhom_hs: r.nhomHs,
  ky_hieu: r.kyHieu,
  loai_da: r.loaiDa,
  cach_tinh: r.cachTinh as DonGiaCongDoan['cach_tinh'],
  cd1: soHoacNull(r.cd1),
  cd2: soHoacNull(r.cd2),
  cd3: soHoacNull(r.cd3),
  cd4: soHoacNull(r.cd4),
  phan_tram_gia_ban: soHoacNull(r.phanTramGiaBan),
  tran_phan_tram: soHoacNull(r.tranPhanTram),
  tu_ngay: r.tuNgay,
  kich_hoat: r.kichHoat,
});

export const dongCheDo = (r: typeof cheDoLuong.$inferSelect, so_: SoNguoi): CheDoLuong => ({
  id: r.code,
  nguoi: so_.ma(r.nhanVienId) ?? '',
  tu_thang: r.tuThang,
  cap_bac: r.capBac,
  luong_cb: soHoacNull(r.luongCb),
  luong_hq: soHoacNull(r.luongHq),
  dinh_muc: r.dinhMuc,
  bhxh_pt: soHoacNull(r.bhxhPt),
  tru_khac: soHoacNull(r.truKhac),
  quy_tet_pt: soHoacNull(r.quyTetPt),
  phan_tram_nhom: soHoacNull(r.phanTramNhom),
  ngay_vao_lam: r.ngayVaoLam,
  che_do_luong: r.cheDoLuong ? (CACH_LUONG[r.cheDoLuong] ?? null) : null,
  bac_p2: r.bacP2,
  thu_viec_den: r.thuViecDen,
  dong_bhxh: r.dongBhxh,
  so_npt: r.soNpt,
  cach_thue: r.cachThue as CachThue | null,
  phu_cap_rieng: r.phuCapRieng,
});

export interface DuLieuLuong {
  nguoi: SoNguoi;
  dl: DuLieuThuLao;
  cau_hinh: readonly DongCauHinh3P[];
  don_gia: readonly DonGiaCongDoan[];
  cong_thang: CongThang[];
  /** Mã dự án → `ops.du_an.id`. */
  id_du_an: ReadonlyMap<string, string>;
}

/** Toàn bộ đầu vào của `tinh_phieu_luong` tại ngày `hom_nay`. */
export async function napLuong(tx: DbOrTx, hom_nay: string): Promise<DuLieuLuong> {
  const nguoi = await napNguoi(tx);
  const chedo = await tx
    .select()
    .from(cheDoLuong)
    .where(isNull(cheDoLuong.deletedAt))
    .orderBy(cheDoLuong.code);

  const khach = await tx
    .select({
      id: khachHang.id,
      code: khachHang.code,
      ten: khachHang.tenDn,
      nvPhapLy: khachHang.nvPhapLy,
    })
    .from(khachHang);
  const kh = new Map(khach.map((k) => [k.id, k]));

  const dons = await tx.select().from(donHang).where(isNull(donHang.deletedAt));
  const don = new Map(dons.map((d) => [d.id, d]));
  const bgs = await tx
    .select({ id: baoGia.id, code: baoGia.code, nguoiLap: baoGia.nguoiLap })
    .from(baoGia)
    .where(isNull(baoGia.deletedAt));
  const bg = new Map(bgs.map((b) => [b.id, b]));
  const bgDong = await tx
    .select({
      baoGiaId: baoGiaDong.baoGiaId,
      thanhTien: baoGiaDong.thanhTien,
      cachBan: baoGiaDong.cachBan,
      tuyChon: baoGiaDong.tuyChon,
    })
    .from(baoGiaDong)
    .orderBy(baoGiaDong.baoGiaId, baoGiaDong.stt);
  const dongBg = nhom(bgDong, (x) => x.baoGiaId);

  const lines = await tx
    .select()
    .from(chiTietDon)
    .where(isNull(chiTietDon.deletedAt))
    .orderBy(chiTietDon.code);
  const line = new Map(lines.map((l) => [l.id, l]));

  const duAns = await tx.select().from(duAn).where(isNull(duAn.deletedAt)).orderBy(duAn.code);
  const chonDong = await tx
    .select({ duAnId: duAnDongDon.duAnId, dong: duAnDongDon.chiTietDonId })
    .from(duAnDongDon)
    .orderBy(duAnDongDon.duAnId, duAnDongDon.stt);
  const dongDuAn = nhom(chonDong, (x) => x.duAnId);
  const maDuAn = new Map(duAns.map((d) => [d.id, d.code]));

  const viecs = await tx
    .select({
      code: congViec.code,
      duAnId: congViec.duAnId,
      tieuDe: congViec.tieuDe,
      congDoanKpi: congViec.congDoanKpi,
      trangThai: congViec.trangThai,
      ngayHoanThanh: congViec.ngayHoanThanh,
      nguoiThucHien: congViec.nguoiThucHien,
      batDau: congViec.batDau,
      createdAt: congViec.createdAt,
      loaiBc: baoCao.loaiBc,
    })
    .from(congViec)
    .leftJoin(baoCao, eq(baoCao.id, congViec.baoCaoId))
    .where(and(isNull(congViec.deletedAt), isNotNull(congViec.duAnId)))
    .orderBy(congViec.code);

  const phieus = await tx
    .select({
      code: thanhToan.code,
      donHangId: thanhToan.donHangId,
      ngayTt: thanhToan.ngayTt,
      soTien: thanhToan.soTien,
      loai: thanhToan.loai,
      doiTuong: thanhToan.doiTuong,
      khoanMuc: thanhToan.khoanMuc,
    })
    .from(thanhToan)
    .where(and(isNull(thanhToan.deletedAt), isNotNull(thanhToan.donHangId)))
    .orderBy(thanhToan.code);

  const dvs = await tx
    .select({ maDv: dichVu.maDv, tenDv: dichVu.tenDv, hoaHongNv: dichVu.hoaHongNv })
    .from(dichVu)
    .where(isNull(dichVu.deletedAt));

  const chot = await tx.select().from(bangLuong).where(isNull(bangLuong.deletedAt));
  const cong = await tx.select().from(congThang).where(isNull(congThang.deletedAt));
  const cauHinh = (await napCauHinh3p(tx)).map(dongCauHinh);
  const donGia = (await napDonGia(tx)).map(dongDonGia);

  const dl: DuLieuThuLao = {
    hom_nay,
    nguoi: nguoi.ds,
    che_do: chedo.map((r) => dongCheDo(r, nguoi)),
    du_an: duAns.map((d) => {
      const k = d.khachHangId ? kh.get(d.khachHangId) : undefined;
      const chon = (dongDuAn.get(d.id) ?? []).flatMap((x) => line.get(x.dong)?.code ?? []);
      return {
        code: d.code,
        ten: d.tenDa ?? '',
        mo_ta: d.moTa,
        loai_da: d.loaiDa,
        ma_kh: k?.code ?? null,
        ma_don: (d.donHangId ? don.get(d.donHangId)?.code : null) ?? null,
        ma_bg: (d.baoGiaId ? bg.get(d.baoGiaId)?.code : null) ?? null,
        dong_don: chon.length ? chon : null,
        gia_tri: soHoacNull(d.giaTri),
        trang_thai: d.trangThai ?? '',
        ngay_ket_thuc: d.ngayKetThuc,
        han_hoan_thanh: d.hanHoanThanh,
        ngay_bat_dau: d.ngayBatDau,
        ngay_tao: ngayCua(d.createdAt),
        ngay_nhan_hs: d.ngayNhanHs,
        ngay_thu_du: d.ngayThuDu,
        quan_ly: nguoi.ma(d.quanLyDa),
        thanh_vien: (d.thanhVien ?? []).flatMap((x) => nguoi.ma(x) ?? []),
        nv_phap_ly_kh: nguoi.ma(k?.nvPhapLy),
        phu_trach_hs: nguoi.ma(d.phuTrachHs),
        khong_tinh_kpi: !!d.khongTinhKpi,
        nhom_hs: d.nhomHs,
        nhom_p3: d.nhomP3,
        thanh_vien_ph: nguoi.ma(d.thanhVienPh),
        so_loi: d.soLoiHs,
        nguoi_chot: nguoi.ma(d.nguoiChot),
        chia_p3: d.chiaP3,
      };
    }),
    viec: viecs.map((c) => ({
      code: c.code,
      ma_du_an: maDuAn.get(c.duAnId!) ?? null,
      tieu_de: c.tieuDe ?? '',
      cong_doan_kpi: c.congDoanKpi,
      trang_thai: c.trangThai ?? '',
      ngay_hoan_thanh: c.ngayHoanThanh,
      nguoi_thuc_hien: nguoi.ma(c.nguoiThucHien),
      bat_dau: c.batDau,
      ngay_tao: ngayCua(c.createdAt),
      bao_cao_dkkd: DKKD.test(c.loaiBc ?? ''),
    })),
    don: dons.map((o) => {
      const k = o.khachHangId ? kh.get(o.khachHangId) : undefined;
      return {
        code: o.code,
        huy: o.trangThai === ma_enum('TT_DON', 'Hủy'),
        hoan_thanh: o.trangThai === ma_enum('TT_DON', 'Hoàn thành'),
        ncc_thu_truc_tiep: o.trangThaiTt === ma_enum('TT_TT_DON', 'NCC thu trực tiếp'),
        don_cu: /\[(DONCU|HHCU)/.test(o.ghiChu ?? ''),
        ma_kh: k?.code ?? null,
        ten_kh: k?.ten ?? null,
        ma_bg: (o.baoGiaId ? bg.get(o.baoGiaId)?.code : null) ?? null,
        tong_tien: so(o.tongTien),
        hoa_hong_ncc: so(o.hoaHongNcc),
        con_lai: so(o.conLai),
        ngay_dang_ky: o.ngayDangKy,
        ngay_tao: ngayCua(o.createdAt),
        ngay_giao: o.ngayGiao,
        nguoi_tao: nguoi.ma(o.createdBy),
        nguoi_phu_trach: nguoi.ma(o.nguoiPhuTrach),
      };
    }),
    dong_don: lines.flatMap((l) => {
      const d = don.get(l.donHangId);
      if (!d) return [];
      return {
        id: l.code,
        ma_don: d.code,
        ma_dv: l.maDv ?? '',
        ten_dv: l.tenDv,
        so_luong: soHoacNull(l.soLuong),
        thanh_tien: so(l.thanhTien),
        tien_vat: so(l.tienVat),
        thanh_tien_nhap: so(l.thanhTienNhap),
        ncc_thu_truc_tiep: l.cachBan === 'gioi_thieu_ncc_thu',
        hhncc: so(l.hhncc),
      };
    }),
    phieu: phieus.flatMap((t) => {
      const d = don.get(t.donHangId!);
      if (!d) return [];
      return {
        code: t.code,
        ma_don: d.code,
        ngay: t.ngayTt ?? '',
        so_tien: so(t.soTien),
        loai: t.loai === 'chi' ? ('chi' as const) : ('thu' as const),
        cua_khach: !t.doiTuong || t.doiTuong === 'khach_hang',
        hoa_hong_gioi_thieu: t.khoanMuc === KHOAN_MUC_HOA_HONG_GT,
      };
    }),
    dich_vu: Object.fromEntries(
      dvs.map((d) => [d.maDv, { ten: d.tenDv ?? d.maDv, hoa_hong_nv: so(d.hoaHongNv) }]),
    ),
    bao_gia: bgs.map((b) => ({
      code: b.code,
      nguoi_lap: nguoi.ma(b.nguoiLap),
      dong: (dongBg.get(b.id) ?? []).map((x) => ({
        thanh_tien: so(x.thanhTien),
        ncc_thu_truc_tiep: x.cachBan === 'gioi_thieu_ncc_thu',
        tuy_chon: x.tuyChon,
      })),
    })),
    chot: chot.map((r) => ({
      nguoi: nguoi.ma(r.nhanVienId) ?? '',
      ky: r.ky,
      phuong_phap: r.phuongPhap === '3p' ? ('3p' as const) : ('cong_doan' as const),
      keys: r.keys,
      dieu_chinh: r.dieuChinh,
    })),
  };

  return {
    nguoi,
    dl,
    cau_hinh: cauHinh.length ? cauHinh : CAU_HINH_3P_MAC_DINH,
    don_gia: donGia.length ? donGia : DON_GIA_CONG_DOAN_MAC_DINH,
    cong_thang: cong.map((r) => ({
      nguoi: nguoi.ma(r.nhanVienId) ?? '',
      ky: r.ky,
      ngay_cong: soHoacNull(r.ngayCong),
      di_tre: soHoacNull(r.diTre),
      so_loi: soHoacNull(r.soLoi),
      ghi_chu: r.ghiChu,
    })),
    id_du_an: new Map(duAns.map((d) => [d.code, d.id])),
  };
}
