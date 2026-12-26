/**
 * Golden K25 (KPI kế toán, màn Hiệu suất): so hệ mới với kết quả do **mã cũ** sinh ra
 * (`tools/legacy/golden-kpi/sinh.mjs`, chạy `Manage.js`, `Workflow.js` nguyên văn trong `node:vm`). Điểm Bảng
 * việc (`bv_kpi_`) là đầu vào cho sẵn: đã có golden riêng từ K03–K05.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu vector giữ hình dạng của hệ cũ */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ma_enum, nhan_enum } from './enum-nghiep-vu.js';
import {
  co_hieu_suat_bao_cao,
  khoang_hieu_suat,
  tinh_hieu_suat,
  type DuLieuHieuSuat,
} from './hieu-suat.js';
import {
  he_so_kho,
  KPI_KE_TOAN_MAC_DINH,
  muc_thuong_chuan,
  tinh_kpi_ke_toan,
  type CauHinhKpiKeToan,
  type MucThuong,
} from './kpi-ke-toan.js';
import type { MaVaiTro } from './phan-quyen.js';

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
const KE_TOAN = doc('ke-toan.jsonl');
const HIEU_SUAT = doc('hieu-suat.jsonl');

const VAI_TRO: Record<string, MaVaiTro> = {
  Admin: 'AD',
  'Quản lý': 'QL',
  'Trưởng nhóm': 'TN',
  'Nhân viên': 'NV',
};
const VAI_TRO_CU = Object.fromEntries(Object.entries(VAI_TRO).map(([k, v]) => [v, k]));
const MANG = (v: string) => (v === 'Kế toán' ? 'ke_toan' : v === 'Pháp lý' ? 'phap_ly' : 'tat_ca');
const MANG_CU = { ke_toan: 'Kế toán', phap_ly: 'Pháp lý', tat_ca: 'Tất cả' };
const chuoi = (v: unknown) => (v === undefined || v === null || v === '' ? null : String(v));
const so_hoac_null = (v: unknown) =>
  v === undefined || v === null || v === '' ? null : Number(v) || 0;
const nguoi = (w: any, id: string) => {
  const u = w.NguoiDung.find((x: any) => x.MaND === id);
  return { id, vai_tro: u ? VAI_TRO[u.VaiTro]! : null };
};

/* ---------- KPI kế toán ---------- */

/** `mg_cfg_`: giá trị đã đặt đè lên mặc định, ô rỗng bỏ qua. */
function cai_dat(w: any, ten: string): any {
  const d = (w.CH_DanhMuc ?? []).find((x: any) => x.GiaTri.startsWith(`${ten}=`));
  return d ? JSON.parse(d.GiaTri.slice(ten.length + 1)) : {};
}

function cau_hinh(w: any): CauHinhKpiKeToan {
  const c = Object.fromEntries(
    Object.entries(cai_dat(w, 'KPIKT_CauHinh')).filter(([, v]) => v !== ''),
  ) as any;
  const m = KPI_KE_TOAN_MAC_DINH;
  const so = (k: string, mac_dinh: number) => (k in c ? Number(c[k]) : mac_dinh);
  return {
    don_gia_kh: so('donGiaKH', m.don_gia_kh),
    don_gia_hd: so('donGiaHD', m.don_gia_hd),
    dinh_muc_hd: so('dinhMucHD', m.dinh_muc_hd),
    ty_le: {
      A: so('tyLeA', m.ty_le.A),
      B: so('tyLeB', m.ty_le.B),
      C: so('tyLeC', m.ty_le.C),
      D: so('tyLeD', m.ty_le.D),
    },
    ap_bat: c.apBat === 'Có',
    // `apDiem` để trống trong cài đặt: hệ cũ lấy mặc định.
    ap_diem: so('apDiem', m.ap_diem),
    ap_them: so('apThem', m.ap_them),
    muc: { NV: so('mucNV', m.muc.NV), TN: so('mucTN', m.muc.TN), QL: so('mucQL', m.muc.QL) },
    hs: {
      dv: so('hsDV', m.hs.dv),
      tm: so('hsTM', m.hs.tm),
      sx: so('hsSX', m.hs.sx),
      xnk: so('hsXNK', m.hs.xnk),
      ld: so('hsLD', m.hs.ld),
    },
    ap_dung_tu: c.apDungTu ?? m.ap_dung_tu,
  };
}

const muc_rieng = (w: any): MucThuong[] =>
  Object.entries(cai_dat(w, 'KPIKT_MucThuong')).flatMap(([id, ds]) =>
    (ds as any[]).map((x) => ({ nguoi: id, tu: x.tu, muc: x.muc })),
  );

const khach = (k: any) => ({
  ma_kh: k.MaKH,
  ten: k.TenDN,
  nv_phu_trach: chuoi(k.NV_PhuTrach),
  trang_thai: ma_enum('TT_KH', k.TrangThai) ?? 'khac',
  linh_vuc: ma_enum('LINH_VUC', k.LinhVuc) ?? null,
  co_xnk: k.CoXNK === 'Có',
  co_lao_dong: k.CoLaoDong === 'Có',
  dung_ke_toan: k.MaKH !== 'KH09', // như stub `kh_keToan_` của script sinh
});

const hoa_don = (w: any) =>
  w.HoaDonThang.map((h: any) => ({
    ma_kh: h.MaKH,
    ky: h.Ky,
    so_vao: so_hoac_null(h.SoHD_DauVao),
    so_ra: so_hoac_null(h.SoHD_DauRa),
  }));

describe('golden KPI kế toán (mã cũ)', () => {
  const w = (v: any) => KE_TOAN.the_gioi.get(v.the_gioi);
  const theo = (ham: string) => KE_TOAN.vectors.filter((v) => v.ham === ham);

  it.each(theo('kk_compute2_'))('$id: $mo_ta', (v) => {
    const [bv, nv, ky] = v.args;
    const cfg = cau_hinh(w(v));
    const p = tinh_kpi_ke_toan({
      cfg,
      nguoi: nguoi(w(v), nv),
      ky,
      khach: w(v).KhachHang.map(khach),
      hoa_don: hoa_don(w(v)),
      muc_rieng: muc_rieng(w(v)),
      diem: {
        diem: bv.diem,
        xep_loai: bv.xepLoai,
        nhom: bv.coBan.nhom.map((g: any) => ({ ...g, ds_tre: g.dsTre })),
        so_tra_ve: bv.coBan.chatLuong.traVe,
        ds_tra_ve: bv.coBan.chatLuong.ds,
      },
    });
    const cu = v.ket_qua;
    expect({
      ky: p.ky,
      nv: p.nguoi,
      soKH: p.so_kh,
      khach: p.khach.map((k) => ({
        MaKH: k.ma_kh,
        TenDN: k.ten,
        soHD: k.so_hd,
        heSo: k.he_so,
        linhVuc: k.linh_vuc ? nhan_enum('LINH_VUC', k.linh_vuc) : '',
      })),
      heSo: p.he_so,
      soHD: p.so_hd,
      diem: p.diem,
      xepLoai: p.xep_loai,
      mucChuan: p.muc_chuan,
      tyLe: p.ty_le,
      baoCao: {
        tong: p.bao_cao.tong,
        dung: p.bao_cao.dung,
        tre: p.bao_cao.tre,
        chuaNop: 0,
        tyLe: p.bao_cao.ty_le,
        dsTre: p.bao_cao.ds_tre,
      },
      traVe: p.tra_ve,
      viec: { tong: p.viec.tong, dung: p.viec.dung, tyLe: p.viec.ty_le },
      thuLaoDong: p.dong.map((d) => [d.ten, d.dien_giai, d.tien]),
      thuLao: p.thu_lao,
    }).toEqual({
      ky: cu.ky,
      nv: cu.nv,
      soKH: cu.soKH,
      khach: cu.khach,
      heSo: cu.heSo,
      soHD: cu.soHD,
      diem: cu.diem,
      xepLoai: cu.xepLoai,
      mucChuan: cu.mucChuan,
      tyLe: cu.tyLe,
      baoCao: cu.baoCao,
      traVe: cu.traVe,
      viec: cu.viec,
      thuLaoDong: cu.thuLaoDong,
      thuLao: cu.thuLao,
    });
  });

  it.each(theo('kk_mucChuan_'))('$id: $mo_ta', (v) => {
    const [nv, ky] = v.args;
    expect(muc_thuong_chuan(muc_rieng(w(v)), nguoi(w(v), nv), ky, cau_hinh(w(v)))).toEqual(
      v.ket_qua,
    );
  });

  it.each(theo('kk_heSo_'))('$id: $mo_ta', (v) => {
    expect(he_so_kho(khach(v.args[0]), cau_hinh(w(v)))).toBe(v.ket_qua);
  });

  it('cài đặt mặc định khớp `KK_MD`', () => {
    const [v] = theo('kk_cfg_');
    const cu = v!.ket_qua;
    expect(cau_hinh({ CH_DanhMuc: [{ GiaTri: `KPIKT_CauHinh=${JSON.stringify(cu)}` }] })).toEqual(
      KPI_KE_TOAN_MAC_DINH,
    );
  });
});

/* ---------- Hiệu suất ---------- */

const TT_BC: Record<string, string> = {
  'Hoàn tất': 'hoan_tat',
  Nháp: 'nhap',
  Hủy: 'huy',
  'Không chấp nhận': 'khong_chap_nhan',
};

function du_lieu(w: any, hom_nay: string): DuLieuHieuSuat {
  return {
    hom_nay,
    nguoi: w.NguoiDung.map((u: any) => ({
      id: u.MaND,
      ten: u.HoTen,
      vai_tro: VAI_TRO[u.VaiTro]!,
      mang: MANG(u.Mang),
      dang_lam: u.TrangThai !== 'Khóa',
    })),
    viec: w.CongViec.map((c: any) => ({
      code: c.MaCV,
      nguoi_thuc_hien: chuoi(c.NguoiThucHien),
      danh_muc: chuoi(c.DanhMuc),
      trang_thai: ma_enum('TT_CV', c.TrangThai)!,
      han: chuoi(c.HanXuLy),
      ngay_hoan_thanh: chuoi(c.NgayHoanThanh),
      bat_dau: chuoi(c.BatDau),
      ngay_tao: chuoi(c.NgayTao),
      cho_viec: String(c.ChoViec ?? '')
        .split(/[,;\s]+/)
        .filter(Boolean),
    })),
    khach: w.KhachHang.map((k: any) => ({
      ma_kh: k.MaKH,
      trang_thai: ma_enum('TT_KH', k.TrangThai) ?? 'khac',
      nv_phu_trach: chuoi(k.NV_PhuTrach),
      nv_phap_ly: chuoi(k.NV_PhapLy),
    })),
    hoa_don: hoa_don(w),
    bao_cao: w.BaoCao.map((b: any) => ({
      code: b.MaBC,
      nguoi_lap: chuoi(b.NguoiLap),
      trang_thai: TT_BC[b.TrangThai] ?? b.TrangThai,
      loai: b.LoaiBC,
      ngay_lap: chuoi(b.NgayLap),
    })),
    lich_su: w.BaoCao_LichSu.map((h: any) => ({
      ma_bc: h.MaBC,
      luc: h.ThoiGian,
      ...co_hieu_suat_bao_cao(h.HanhDong),
    })),
    de_xuat: w.DeXuat.map((d: any) => ({
      code: d.MaDX,
      ten_loai: d.TenLoai,
      nguoi_tao: d.NguoiTao,
      nguoi_duyet: String(d.NguoiDuyet)
        .split(/[,;\s]+/)
        .filter(Boolean),
      cho_duyet: d.TrangThai === 'Chờ duyệt',
      moc: [
        d.NgayTao,
        ...(d.Buoc ? JSON.parse(d.Buoc) : []).flatMap((b: any) => [
          b.at,
          ...(b.fw ?? []).map((f: any) => f.at),
        ]),
      ].filter(Boolean),
    })),
  };
}

describe('golden màn Hiệu suất (mã cũ)', () => {
  it.each(HIEU_SUAT.vectors)('$id', (v) => {
    const w = HIEU_SUAT.the_gioi.get(v.the_gioi);
    const [ma_nv, p] = v.args;
    const u = w.NguoiDung.find((x: any) => x.MaND === ma_nv);
    const dl = du_lieu(w, v.hom_nay);
    const la_admin = u.VaiTro === 'Admin';
    const cap_duoi = w.NguoiDung.filter((x: any) => x.QuanLyTrucTiep === ma_nv).map(
      (x: any) => x.MaND,
    );
    const kq = tinh_hieu_suat(
      dl,
      {
        id: ma_nv,
        la_admin,
        // Ma trận trong dữ liệu: HQ_XEM cho trưởng nhóm, quản lý.
        xem_nhom: u.VaiTro !== 'Nhân viên',
        pham_vi: new Set([ma_nv, ...cap_duoi]),
      },
      khoang_hieu_suat(p._per, v.hom_nay, p.tuNgay, p.denNgay),
      p.nv,
    );
    const ten_nguoi = (id: string) => dl.nguoi.find((x) => x.id === id)?.ten ?? id;
    const TT_CU = Object.fromEntries(Object.entries(TT_BC).map(([nhan, ma]) => [ma, nhan]));
    expect({
      tu: kq.tu,
      den: kq.den,
      xemNhom: kq.xem_nhom,
      hoaDonKy: kq.hoa_don_ky,
      tong: {
        xong: kq.tong.xong,
        tyLe: kq.tong.ty_le,
        dangMo: kq.tong.dang_mo,
        quaHan: kq.tong.qua_han,
        tgTB: kq.tong.tg_tb,
        choBuoc: kq.tong.cho_buoc,
      },
      nhanVien: kq.nhan_vien.map((r) => ({
        MaND: r.nguoi,
        HoTen: r.ten,
        VaiTro: VAI_TRO_CU[r.vai_tro],
        Mang: MANG_CU[r.mang],
        xong: r.xong,
        dungHan: r.dung_han,
        tre: r.tre,
        dangMo: r.dang_mo,
        quaHan: r.qua_han,
        khach: r.khach,
        khachPL: r.khach_pl,
        hoaDon: r.hoa_don,
        bcTraVe: r.bc_tra_ve,
        bcXong: r.bc_xong,
        dxCho: r.dx_cho,
        tyLe: r.ty_le,
        tgTB: r.tg_tb,
      })),
      danhMuc: kq.danh_muc.map((c) => ({
        DanhMuc: c.danh_muc,
        xong: c.xong,
        dungHan: c.dung_han,
        dangMo: c.dang_mo,
        quaHan: c.qua_han,
        tyLe: c.ty_le,
        tgTB: c.tg_tb,
      })),
      diemTac: kq.diem_tac.map((s) => ({
        Buoc:
          s.loai === 'bao_cao'
            ? (TT_CU[s.khoa] ?? s.khoa)
            : `Đề xuất chờ ${ten_nguoi(s.khoa)} duyệt`,
        Loai: s.loai === 'bao_cao' ? 'Báo cáo' : 'Đề xuất',
        so: s.so,
        lauNhat: s.lau_nhat,
        vd: s.vi_du,
        tbNgay: s.tb_ngay,
      })),
      xuHuong: kq.xu_huong.map((x) => ({ Ky: x.ky, xong: x.xong, tyLe: x.ty_le })),
      dsNhanVien: kq.ds_nhan_vien.map((x) => ({ MaND: x.id, HoTen: x.ten })),
    }).toEqual(v.ket_qua);
  });
});
