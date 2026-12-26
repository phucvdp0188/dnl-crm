/**
 * Golden K25 (lương 3P, thù lao công đoạn): so hệ mới với kết quả do **mã cũ** sinh ra
 * (`tools/legacy/golden-kpi/sinh.mjs`, chạy `Kpi.js` nguyên văn trong `node:vm`). Dữ liệu vector giữ hình dạng
 * hệ cũ: test đổi sang đầu vào domain, tính, rồi đổi kết quả ngược lại để so **mọi cột**.
 * Bảng đọc được: `docs/golden-test-kpi.md`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu vector giữ hình dạng của hệ cũ */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ma_enum } from './enum-nghiep-vu.js';
import {
  CAU_HINH_3P_MAC_DINH,
  che_do_ap_dung,
  doc_chia_p3,
  doc_phu_cap_rieng,
  nguoi_huong_3p,
  nhom_p3_tu_dong,
  cau_hinh_3p,
  thang_tham_nien,
  thue_luy_tien,
  tinh_luong_3p,
  tinh_phieu_luong,
  type CongThang,
  type DongCauHinh3P,
  type Phieu3P,
} from './luong-3p.js';
import type { MaVaiTro } from './phan-quyen.js';
import {
  DON_GIA_CONG_DOAN_MAC_DINH,
  ho_so_kpi,
  tien_cong_doan,
  tinh_thu_lao_cong_doan,
  type DonGiaCongDoan,
  type DuLieuThuLao,
  type PhieuCongDoan,
} from './thu-lao-cong-doan.js';

function doc(ten: string) {
  const dong: any[] = readFileSync(
    new URL(`../../../docs/input/golden/kpi/${ten}`, import.meta.url),
    'utf8',
  )
    .trim()
    .split('\n')
    .slice(1)
    .map((l) => JSON.parse(l));
  return {
    the_gioi: new Map<string, any>(
      dong.filter((l) => l.du_lieu).map((l) => [l.the_gioi, l.du_lieu]),
    ),
    vectors: dong.filter((l) => l.ham),
  };
}
const BA_P = doc('luong-3p.jsonl');
const CONG_DOAN = doc('cong-doan.jsonl');

/* ---------- hệ cũ → domain ---------- */

const chuoi = (v: unknown) => (v === undefined || v === null || v === '' ? null : String(v));
const so = (v: unknown) => Number(v) || 0;
const so_hoac_null = (v: unknown) =>
  v === undefined || v === null || v === '' ? null : Number(v) || 0;
const co_khong = (v: unknown) => (v === 'Có' ? true : v === 'Không' ? false : null);
const tach = (v: unknown) =>
  String(v ?? '')
    .split(/[,;\s]+/)
    .filter(Boolean);
const json = (v: unknown, mac_dinh: any) => (v ? JSON.parse(String(v)) : mac_dinh);

const VAI_TRO: Record<string, MaVaiTro> = {
  Admin: 'AD',
  'Quản lý': 'QL',
  'Trưởng nhóm': 'TN',
  'Nhân viên': 'NV',
};
const MANG = (v: string) => (v === 'Kế toán' ? 'ke_toan' : v === 'Pháp lý' ? 'phap_ly' : 'tat_ca');
const CACH_LUONG: Record<string, '3p' | 'cong_doan' | 'khong_ap_dung'> = {
  '3P': '3p',
  'Công đoạn': 'cong_doan',
  'Không áp dụng': 'khong_ap_dung',
};
const CACH_THUE: Record<string, 'luy_tien' | 'khau_tru_10' | 'khong_khau_tru'> = {
  'Lũy tiến': 'luy_tien',
  'Khấu trừ 10%': 'khau_tru_10',
  'Không khấu trừ': 'khong_khau_tru',
};

function du_lieu(w: any, hom_nay: string): DuLieuThuLao {
  const kh = new Map<string, any>((w.KhachHang ?? []).map((k: any) => [k.MaKH, k]));
  const bc = new Map<string, any>((w.BaoCao ?? []).map((b: any) => [b.MaBC, b]));
  return {
    hom_nay,
    nguoi: w.NguoiDung.map((u: any) => ({
      id: u.MaND,
      ten: u.HoTen,
      vai_tro: VAI_TRO[u.VaiTro]!,
      mang: MANG(u.Mang),
    })),
    che_do: w.NV_CheDo.map((r: any) => ({
      id: r.ID,
      nguoi: r.MaND,
      tu_thang: chuoi(r.TuThang),
      cap_bac: chuoi(r.CapBac),
      luong_cb: so_hoac_null(r.LuongCB),
      luong_hq: so_hoac_null(r.LuongHQ),
      dinh_muc: so_hoac_null(r.DinhMuc),
      bhxh_pt: so_hoac_null(r.BHXH_PT),
      tru_khac: so_hoac_null(r.TruKhac),
      quy_tet_pt: so_hoac_null(r.QuyTet_PT),
      phan_tram_nhom: so_hoac_null(r.PhanTramNhom),
      ngay_vao_lam: chuoi(r.NgayVaoLam),
      che_do_luong: CACH_LUONG[r.CheDoLuong] ?? null,
      bac_p2: chuoi(r.BacP2),
      thu_viec_den: chuoi(r.ThuViecDen),
      dong_bhxh: co_khong(r.DongBHXH),
      so_npt: so_hoac_null(r.SoNPT),
      cach_thue: CACH_THUE[r.CachThue] ?? null,
      phu_cap_rieng: chuoi(r.PhuCapRieng),
    })),
    du_an: w.DuAn.map((d: any) => ({
      code: d.MaDA,
      ten: d.TenDA,
      mo_ta: chuoi(d.MoTa),
      loai_da: chuoi(d.LoaiDA),
      ma_kh: chuoi(d.MaKH),
      ma_don: chuoi(d.MaDon),
      ma_bg: chuoi(d.MaBG),
      dong_don: d.DongDon ? json(d.DongDon, []) : null,
      gia_tri: so_hoac_null(d.GiaTri),
      trang_thai: ma_enum('TT_DA', d.TrangThai)!,
      ngay_ket_thuc: chuoi(d.NgayKetThuc),
      han_hoan_thanh: chuoi(d.HanHoanThanh),
      ngay_bat_dau: chuoi(d.NgayBatDau),
      ngay_tao: chuoi(d.NgayTao),
      ngay_nhan_hs: chuoi(d.NgayNhanHS),
      ngay_thu_du: chuoi(d.NgayThuDu),
      quan_ly: chuoi(d.QuanLyDA),
      thanh_vien: tach(d.ThanhVien),
      nv_phap_ly_kh: chuoi(kh.get(d.MaKH)?.NV_PhapLy),
      phu_trach_hs: chuoi(d.PhuTrachHS),
      khong_tinh_kpi: d.KhongTinhKPI === 'Có',
      nhom_hs: chuoi(d.NhomHS),
      nhom_p3: chuoi(d.NhomP3),
      thanh_vien_ph: chuoi(d.ThanhVienPH),
      so_loi: so_hoac_null(d.SoLoiHS),
      nguoi_chot: chuoi(d.NguoiChot),
      chia_p3: chuoi(d.ChiaP3),
    })),
    viec: w.CongViec.map((c: any) => ({
      code: c.MaCV,
      ma_du_an: chuoi(c.MaDA),
      tieu_de: c.TieuDe ?? '',
      cong_doan_kpi: chuoi(c.CongDoanKPI),
      trang_thai: ma_enum('TT_CV', c.TrangThai)!,
      ngay_hoan_thanh: chuoi(c.NgayHoanThanh),
      nguoi_thuc_hien: chuoi(c.NguoiThucHien),
      bat_dau: chuoi(c.BatDau),
      ngay_tao: chuoi(c.NgayTao),
      bao_cao_dkkd: /đkkd|thành lập|thay đổi|giải thể/i.test(bc.get(c.MaBC)?.LoaiBC ?? ''),
    })),
    don: w.DonHang.map((o: any) => ({
      code: o.MaDon,
      huy: o.TrangThai === 'Hủy',
      hoan_thanh: o.TrangThai === 'Hoàn thành',
      ncc_thu_truc_tiep: o.TrangThaiTT === 'NCC thu trực tiếp',
      don_cu: /\[(DONCU|HHCU)/.test(o.GhiChu ?? ''),
      ma_kh: chuoi(o.MaKH),
      ten_kh: kh.get(o.MaKH)?.TenDN ?? null,
      ma_bg: chuoi(o.MaBG),
      tong_tien: so(o.TongTien),
      hoa_hong_ncc: so(o.HoaHongNCC),
      con_lai: so(o.ConLai),
      ngay_dang_ky: chuoi(o.NgayDangKy),
      ngay_tao: chuoi(o.NgayTao),
      ngay_giao: chuoi(o.NgayGiao),
      nguoi_tao: chuoi(o.NguoiTao),
      nguoi_phu_trach: chuoi(o.NguoiPhuTrach),
    })),
    dong_don: w.ChiTietDon.map((l: any) => ({
      id: l.ID,
      ma_don: l.MaDon,
      ma_dv: l.MaDV,
      ten_dv: chuoi(l.TenDV),
      so_luong: so_hoac_null(l.SoLuong),
      thanh_tien: so(l.ThanhTien),
      tien_vat: so(l.TienVAT),
      thanh_tien_nhap: so(l.ThanhTienNhap),
      ncc_thu_truc_tiep: l.CachBan === 'Giới thiệu – NCC thu trực tiếp',
      hhncc: so(l.HHNCC),
    })),
    phieu: w.ThanhToan.map((t: any) => ({
      code: t.MaTT,
      ma_don: chuoi(t.MaDon),
      ngay: t.NgayTT,
      so_tien: so(t.SoTien),
      loai: t.Loai === 'Chi' ? ('chi' as const) : ('thu' as const),
      cua_khach: !t.DoiTuong || t.DoiTuong === 'Khách hàng',
      hoa_hong_gioi_thieu: t.KhoanMuc === 'Hoa hồng giới thiệu',
    })),
    dich_vu: Object.fromEntries(
      w.CH_DichVu.map((d: any) => [d.MaDV, { ten: d.TenDV, hoa_hong_nv: so(d.HoaHongNV) }]),
    ),
    bao_gia: (w.BaoGia ?? []).map((b: any) => ({
      code: b.MaBG,
      nguoi_lap: chuoi(b.NguoiLap),
      dong: json(b.ChiTiet, []).map((x: any) => ({
        thanh_tien: so(x.ThanhTien),
        ncc_thu_truc_tiep: x.CachBan === 'Giới thiệu – NCC thu trực tiếp',
        tuy_chon: !!x.TuyChon,
      })),
    })),
    chot: w.KPI_Chot.map((r: any) => {
      const x = json(r.DuLieu, {});
      return {
        nguoi: r.MaND,
        ky: r.Ky,
        phuong_phap: x.CheDoLuong === '3P' ? ('3p' as const) : ('cong_doan' as const),
        keys: x.keys ?? [],
        dieu_chinh: json(r.DieuChinh, []).map((d: any) => ({
          ten: d.ten,
          so_tien: so(d.soTien),
          dot: Number(d.dot) === 2 ? (2 as const) : (1 as const),
        })),
      };
    }),
  };
}

const LOAI_3P: Record<string, DongCauHinh3P['loai']> = {
  'Tham số': 'tham_so',
  'Bậc P2': 'bac_p2',
  'Phụ cấp': 'phu_cap',
  'Nhóm P3': 'nhom_p3',
  'Thưởng chốt': 'thuong_chot',
};
const cau_hinh = (rows: any[]): DongCauHinh3P[] =>
  rows.map((r) => ({
    loai: LOAI_3P[r.Loai]!,
    ma: r.Ma ?? '',
    ten: r.Ten ?? '',
    so_tien: so_hoac_null(r.SoTien),
    dieu_kien: String(r.DieuKien ?? ''),
    tinh_theo_cong: co_khong(r.TinhTheoCong),
    dong_bhxh: co_khong(r.DongBHXH),
    chiu_thue: co_khong(r.ChiuThue),
    tu_thang: chuoi(r.TuThang),
    thu_tu: so_hoac_null(r.ThuTu),
    kich_hoat: r.KichHoat !== 'Không',
  }));

const don_gia = (r: any): DonGiaCongDoan => ({
  id: r.ID,
  thu_tu: so_hoac_null(r.ThuTu),
  nhom_hs: r.NhomHS,
  ky_hieu: r.KyHieu ?? '',
  loai_da: r.LoaiDA ?? '',
  cach_tinh: r.CachTinh === '% giá bán' ? 'phan_tram' : 'co_dinh',
  cd1: so_hoac_null(r.CD1),
  cd2: so_hoac_null(r.CD2),
  cd3: so_hoac_null(r.CD3),
  cd4: so_hoac_null(r.CD4),
  phan_tram_gia_ban: so_hoac_null(r.PhanTramGiaBan),
  tran_phan_tram: so_hoac_null(r.TranPhanTram),
  tu_ngay: chuoi(r.TuNgay),
  kich_hoat: r.KichHoat !== 'Không',
});

const cong_thang = (rows: any[]): CongThang[] =>
  rows.map((r) => ({
    nguoi: r.MaND,
    ky: r.Ky,
    ngay_cong: so_hoac_null(r.NgayCong),
    di_tre: so_hoac_null(r.DiTre),
    so_loi: so_hoac_null(r.SoLoi),
    ghi_chu: chuoi(r.GhiChu),
  }));

/* ---------- domain → hệ cũ ---------- */

const CACH_THUE_CU = { luy_tien: 'Lũy tiến', khau_tru_10: 'Khấu trừ 10%', khong_khau_tru: 'Không khấu trừ' }; // prettier-ignore
const VAI_3P = { chinh: 'Chính', phoi_hop: 'Phối hợp', tu_van_chot: 'Tư vấn – chốt', phu_trach_don: 'Phụ trách đơn' }; // prettier-ignore
const LOAI_TREO = { du_an: 'Dự án', tu_van_chot: 'Tư vấn – chốt', don_le: 'Đơn lẻ' };
const ngay_cu = (x: { ngay_xong: string; ngay_thu: string }) => ({
  NgayXong: x.ngay_xong,
  NgayThu: x.ngay_thu,
});

function phieu_3p_cu(p: Phieu3P, ten_nguoi: (id: string) => string) {
  const t = p.tong;
  return {
    Ky: p.ky,
    MaND: p.nguoi,
    HoTen: p.ten,
    CheDoLuong: '3P',
    ThuNghiem: p.thu_nghiem,
    CheDo: {
      ID: p.che_do.id,
      CapBac: p.che_do.cap_bac,
      Bac: p.che_do.bac,
      BacGoiY: p.che_do.bac_goi_y,
      NangBac: p.che_do.nang_bac,
      ThamNien: p.che_do.tham_nien,
      NgayVaoLam: p.che_do.ngay_vao_lam,
      ThuViec: p.che_do.thu_viec,
      DongBHXH: p.che_do.dong_bhxh,
      CachThue: CACH_THUE_CU[p.che_do.cach_thue],
      SoNPT: p.che_do.so_npt,
      coCheDo: p.che_do.co_che_do,
      DinhMuc: 0,
    },
    cong: {
      Chuan: p.cong.chuan,
      NgayCong: p.cong.ngay_cong,
      DiTre: p.cong.di_tre,
      SoLoiTay: p.cong.so_loi_tay,
      SoLoiDA: p.cong.so_loi_du_an,
      SoLoi: p.cong.so_loi,
      chuaNhap: p.cong.chua_nhap,
      GhiChu: p.cong.ghi_chu,
    },
    p3: p.p3.map((x) => ({
      MaDA: x.ma_da,
      TenDA: x.ten,
      MaDon: x.ma_don,
      NhomP3: x.nhom_p3,
      NhomTuDong: x.nhom_tu_dong,
      VaiTro: VAI_3P[x.vai_tro],
      TyLe: x.ty_le,
      PhanViec: x.phan_viec,
      DonGia: x.don_gia,
      Tien: x.tien,
      ...ngay_cu(x),
      ngay: x.ngay,
      SoLoi: x.so_loi,
      NguoiKhac: x.nguoi_khac.map(ten_nguoi).join(', '),
      canhBao: x.canh_bao,
    })),
    tvChot: p.tu_van_chot.map((x) => ({
      MaDA: x.ma_da,
      TenDA: x.ten,
      MaDon: x.ma_don,
      NhomP3: x.nhom_p3,
      DoanhThu: x.doanh_thu,
      Tien: x.tien,
      ...ngay_cu(x),
      ngay: x.ngay,
    })),
    donLe: p.don_le.map((x) => ({
      MaDon: x.ma_don,
      MaKH: x.ma_kh,
      TenKH: x.ten_kh,
      TenDV: x.ten_dv,
      DoanhThu: x.doanh_thu,
      TyLe: x.ty_le,
      Tien: x.tien,
      ...ngay_cu(x),
      ngay: x.ngay,
    })),
    treo: p.treo.map((x) => ({
      Loai: LOAI_TREO[x.loai],
      Ma: x.ma,
      Ten: x.ten,
      NhomP3: x.nhom_p3 ?? undefined,
      VaiTro: VAI_3P[x.vai_tro],
      TyLe: x.ty_le,
      PhanViec: x.phan_viec ?? undefined,
      Tien: x.tien,
      TrangThai:
        x.trang_thai === 'xong_cho_thu'
          ? 'Xong – chờ khách trả đủ'
          : `Khách đã trả – chờ xong ${x.loai === 'don_le' ? 'đơn' : 'dự án'}`,
      ...ngay_cu(x),
      MaDon: x.ma_don,
      ConNo: x.con_no ?? '',
    })),
    chuaNhom: p.chua_nhom.map((x) => ({ MaDA: x.ma_da, TenDA: x.ten, Chinh: x.chinh, xong: x.xong })), // prettier-ignore
    phuCap: p.phu_cap.map((x) => ({
      Ma: x.ma,
      Ten: x.ten,
      Muc: x.muc,
      MucChung: x.muc_chung,
      Rieng: x.rieng,
      Tien: x.tien,
      ChiuThue: x.chiu_thue,
      DongBHXH: x.dong_bhxh,
    })),
    pcAll: p.phu_cap_tat_ca.map((x) => ({ Ma: x.ma, Ten: x.ten, MucChung: x.muc_chung, Muc: x.muc })), // prettier-ignore
    dieuChinh: p.dieu_chinh.map((x) => ({ ten: x.ten, soTien: x.so_tien, dot: x.dot })),
    soHS: p.so_hs,
    vuot: 0,
    rows: [],
    upsell: [],
    held: [],
    tong: {
      p1: t.p1,
      p1Muc: t.p1_muc,
      p2: t.p2,
      p2Muc: t.p2_muc,
      phuCap: t.phu_cap,
      chuyenCan: t.chuyen_can,
      p3: t.p3,
      chot: t.chot,
      donLe: t.don_le,
      kpiThuong: t.kpi_thuong,
      kpiTru: t.kpi_tru,
      dieuChinh: t.dieu_chinh,
      gross: t.gross,
      bhxhBase: t.bhxh_base,
      bhxh: t.bhxh,
      ctBHXH: t.ct_bhxh,
      mienThue: t.mien_thue,
      tnct: t.tnct,
      giamTru: t.giam_tru,
      tntt: t.tntt,
      thue: t.thue,
      net: t.net,
      treoSum: t.treo,
      dot1: t.dot1,
      dot2: t.dot2,
      quyTet: t.quy_tet,
      // Cột của phiếu công đoạn mà hệ cũ điền 0 trên phiếu 3P.
      cd13: 0,
      cd4: 0,
      upsell: 0,
      thuongNhom: 0,
      heldSum: t.treo,
      truKhac: 0,
      dt: 0,
      laiGop: 0,
    },
    keys: p.keys,
  };
}

function phieu_cd_cu(p: PhieuCongDoan) {
  const c = p.che_do;
  const t = p.tong;
  return {
    Ky: p.ky,
    MaND: p.nguoi,
    HoTen: p.ten,
    CheDo: {
      CapBac: c.cap_bac,
      LuongCB: c.luong_cb,
      LuongHQ: c.luong_hq,
      DinhMuc: c.dinh_muc,
      BHXH_PT: c.bhxh_pt,
      TruKhac: c.tru_khac,
      QuyTet_PT: c.quy_tet_pt,
      PhanTramNhom: c.phan_tram_nhom,
      coCheDo: c.co_che_do,
    },
    soHS: p.so_hs,
    vuot: p.vuot,
    rows: p.ho_so.map((h) => ({
      MaDA: h.ma_da,
      TenDA: h.ten,
      MaKH: h.ma_kh,
      NhomHS: h.nhom_hs,
      NhomTuDong: h.nhom_tu_dong,
      NgayNhan: h.ngay_nhan,
      ThuTu: h.thu_tu,
      Vuot: h.vuot,
      TrangThai: nhan_da(h.trang_thai),
      KhongTinh: h.khong_tinh,
      cd: h.cong_doan.map((s) =>
        s
          ? { tien: s.tien, tra: s.tra, ngay: s.ngay, trongDM: s.trong_dm, tuDong: s.tu_dong, giu: s.giu } // prettier-ignore
          : null,
      ),
      dt: h.dt,
      dtChinh: h.dt_chinh,
      von: h.von,
      vat: h.vat,
      laiGop: h.lai_gop,
      thuDu: h.thu_du,
      tong: h.tong,
      canhBao: h.canh_bao,
      tyLe: h.ty_le,
    })),
    upsell: p.up_sell.map((x) => ({
      MaDA: x.ma_da,
      TenDA: x.ten_da,
      TenDV: x.ten_dv,
      SoLuong: x.so_luong,
      HoaHong: x.hoa_hong,
      ngay: x.ngay,
    })),
    held: p.giu.map((x) => ({
      MaDA: x.ma_da,
      TenDA: x.ten,
      NhomHS: x.nhom_hs,
      tien: x.tien,
      MaDon: x.ma_don,
      conNo: x.con_no ?? '',
    })),
    tong: {
      cd13: t.cd13,
      cd4: t.cd4,
      upsell: t.up_sell,
      thuongNhom: t.thuong_nhom,
      dsNhom: t.ds_nhom,
      heldSum: t.giu,
      cdTrongDinhMuc: t.cd_trong_dinh_muc,
      dieuChinh: t.dieu_chinh,
      gross: t.gross,
      bhxh: t.bhxh,
      truKhac: t.tru_khac,
      net: t.net,
      dot1: t.dot1,
      dot2: t.dot2,
      quyTet: t.quy_tet,
      dt: t.dt,
      laiGop: t.lai_gop,
    },
    dieuChinh: p.dieu_chinh.map((x) => ({ ten: x.ten, soTien: x.so_tien, dot: x.dot })),
    keys: p.keys,
  };
}

const NHAN_DA: Record<string, string> = {
  moi: 'Mới',
  dang_thuc_hien: 'Đang thực hiện',
  cho_khach: 'Chờ khách',
  tam_dung: 'Tạm dừng',
  hoan_thanh: 'Hoàn thành',
  huy: 'Hủy',
};
const nhan_da = (ma: string) => NHAN_DA[ma]!;

/** Cả nhóm cấp dưới, như `scopeUsers_`. */
function pham_vi(w: any, id: string): Set<string> {
  const u = w.NguoiDung.find((x: any) => x.MaND === id);
  if (u?.VaiTro === 'Admin') return new Set(w.NguoiDung.map((x: any) => x.MaND));
  const s = new Set([id]);
  for (let them = true; them;) {
    them = false;
    for (const x of w.NguoiDung) {
      if (!s.has(x.MaND) && s.has(x.QuanLyTrucTiep)) {
        s.add(x.MaND);
        them = true;
      }
    }
  }
  return s;
}

/* ---------- so sánh ---------- */

describe('golden lương 3P (mã cũ)', () => {
  const w = (v: any) => BA_P.the_gioi.get(v.the_gioi);
  const dl = (v: any) => du_lieu(w(v), v.hom_nay);
  const ten_nguoi = (v: any) => (id: string) =>
    w(v).NguoiDung.find((u: any) => u.MaND === id)?.HoTen ?? id;
  const theo = (ham: string) => BA_P.vectors.filter((v) => v.ham === ham);

  it.each(theo('l3p_ap_'))('$id', (v) => {
    const [nv, ky] = v.args;
    const kq = che_do_ap_dung(dl(v), cau_hinh(w(v).CH_Luong3P), nv, ky);
    expect(kq ?? '').toBe(v.ket_qua);
  });

  it.each(theo('l3p_compute_'))('$id: $mo_ta', (v) => {
    const [nguoi, ky, thu_nghiem] = v.args;
    const p = tinh_luong_3p({
      dl: dl(v),
      cau_hinh: cau_hinh(w(v).CH_Luong3P),
      cong_thang: cong_thang(w(v).L3P_CongThang),
      nguoi,
      ky,
      thu_nghiem,
    });
    expect(phieu_3p_cu(p, ten_nguoi(v))).toEqual(v.ket_qua);
  });

  it.each(theo('kpi_compute_'))('$id: $mo_ta', (v) => {
    const [nguoi, ky] = v.args;
    const p = tinh_phieu_luong({
      dl: dl(v),
      cau_hinh: cau_hinh(w(v).CH_Luong3P),
      cong_thang: cong_thang(w(v).L3P_CongThang),
      don_gia: (w(v).CH_ThuLaoPL ?? []).map(don_gia),
      nguoi,
      ky,
      pham_vi: pham_vi(w(v), nguoi),
    });
    if (p.phuong_phap === '3p') {
      expect(phieu_3p_cu(p, ten_nguoi(v))).toEqual(v.ket_qua);
      return;
    }
    const { thu_3p, ...cd } = p;
    // Bảng chạy thử không giữ `keys`.
    const thu = thu_3p && { ...phieu_3p_cu(thu_3p, ten_nguoi(v)), keys: undefined };
    expect({ ...phieu_cd_cu(cd), thu3P: thu }).toEqual(v.ket_qua);
  });

  it.each(theo('l3p_staffIds_'))('$id', (v) => {
    expect(nguoi_huong_3p(dl(v), cau_hinh(w(v).CH_Luong3P))).toEqual(v.ket_qua);
  });

  it.each(theo('l3p_thue_'))('$id', (v) => {
    expect(thue_luy_tien(v.args[0], v.args[1])).toBe(v.ket_qua);
  });

  it.each(theo('l3p_thangTN_'))('$id', (v) => {
    expect(thang_tham_nien(v.args[0] || null, v.args[1])).toBe(v.ket_qua);
  });

  it.each(theo('l3p_parseChia_'))('$id', (v) => {
    expect(doc_chia_p3(v.args[0])).toEqual(v.ket_qua);
  });

  it.each(theo('l3p_pcRieng_'))('$id', (v) => {
    expect(doc_phu_cap_rieng(v.args[0])).toEqual(v.ket_qua);
  });

  it.each(theo('l3p_nhomAuto_'))('$id', (v) => {
    const { nhom } = cau_hinh_3p(cau_hinh(w(v).CH_Luong3P), '');
    const d = { ten: v.args[0], mo_ta: null, loai_da: null, ma_don: null };
    expect(nhom_p3_tu_dong({ dong_don: [] }, nhom, d)).toBe(v.ket_qua);
  });

  it('cấu hình mặc định khớp `l3p_mau_`', () => {
    const [v] = theo('l3p_mau_');
    expect(CAU_HINH_3P_MAC_DINH).toEqual(cau_hinh(v!.ket_qua));
  });
});

describe('golden thù lao công đoạn (mã cũ)', () => {
  const w = (v: any) => CONG_DOAN.the_gioi.get(v.the_gioi);
  const dl = (v: any) => du_lieu(w(v), v.hom_nay);
  const bang_gia = (v: any) => w(v).CH_ThuLaoPL.map(don_gia);
  const theo = (ham: string) => CONG_DOAN.vectors.filter((v) => v.ham === ham);

  it.each(theo('kpi_computeCD_'))('$id: $mo_ta', (v) => {
    const [nguoi, ky] = v.args;
    const p = tinh_thu_lao_cong_doan({
      dl: dl(v),
      don_gia: bang_gia(v),
      nguoi,
      ky,
      pham_vi: pham_vi(w(v), nguoi),
    });
    expect(phieu_cd_cu(p)).toEqual(v.ket_qua);
  });

  it.each(theo('kpi_files_'))('$id: $mo_ta', (v) => {
    const kq = ho_so_kpi(dl(v), bang_gia(v)).map((f) => ({
      MaDA: f.ma_da,
      TenDA: f.ten,
      MaKH: f.ma_kh,
      LoaiDA: w(v).DuAn.find((d: any) => d.MaDA === f.ma_da).LoaiDA,
      TrangThai: nhan_da(f.trang_thai),
      MaDon: f.ma_don,
      NhomHS: f.nhom_hs,
      NhomTuDong: f.nhom_tu_dong,
      NgayNhan: f.ngay_nhan,
      Owner: f.chu,
      KhongTinh: f.khong_tinh,
      stages: Object.fromEntries(
        f.cong_doan.map((s, i) => [
          i + 1,
          // Công đoạn chưa xong, hệ cũ không ghi ngày và người.
          s.xong
            ? { xong: true, ngay: s.ngay, nguoi: s.nguoi, n: s.n, tuDong: s.tu_dong }
            : { xong: false, n: s.n },
        ]),
      ),
      amt: f.tien,
      rate: f.don_gia,
      thuDu: f.thu_du,
      hhDu: f.thu_du_hhncc,
      dt: f.dt,
      dtChinh: f.dt_chinh,
      von: f.von,
      vat: f.vat,
      upsell: f.up_sell.map((x) => ({
        ID: x.id,
        TenDV: x.ten_dv,
        SoLuong: x.so_luong,
        HoaHong: x.hoa_hong,
        ThanhTien: x.thanh_tien,
        gt: x.gt,
      })),
      dong: f.dong.map((x) => ({
        TenDV: x.ten_dv,
        ThanhTien: x.thanh_tien,
        Nhap: x.nhap,
        UpSell: x.up_sell,
        GT: x.gt,
      })),
      NguoiLapDon: f.nguoi_lap_don,
      tran: f.tran,
    }));
    // Hệ cũ chỉ ghi `tuDong`, `gt` khi đúng.
    const gon = (x: unknown) =>
      JSON.parse(JSON.stringify(x, (k, val) => ((k === 'tuDong' || k === 'gt' || k === 'GT') && !val ? undefined : val))); // prettier-ignore
    expect(gon(kq)).toEqual(gon(v.ket_qua));
  });

  it.each(theo('kpi_mauMacDinh_'))('$id: $mo_ta', (v) => {
    const mau = v.ket_qua.map((r: any, i: number) =>
      don_gia({ ...r, ID: `TL${String(i + 1).padStart(3, '0')}` }),
    );
    expect(DON_GIA_CONG_DOAN_MAC_DINH).toEqual(mau);
  });

  it.each(theo('kpi_amounts_'))('$id', (v) => {
    const [rate, ban] = v.args;
    expect(tien_cong_doan(rate ? don_gia(rate) : null, ban)).toEqual(v.ket_qua);
  });

  it('phủ đủ vector', () => {
    const ham = new Set(CONG_DOAN.vectors.map((v) => v.ham));
    expect([...ham].sort()).toEqual(['kpi_amounts_', 'kpi_computeCD_', 'kpi_files_', 'kpi_mauMacDinh_']); // prettier-ignore
  });
});
