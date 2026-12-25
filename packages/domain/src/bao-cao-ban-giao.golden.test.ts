/**
 * Golden K23: so hệ mới với kết quả do **mã cũ** sinh ra (`tools/legacy/golden-bao-cao-ban-giao/sinh.mjs`,
 * chạy `StaffOps.js`, `Handover.js` nguyên văn trong `node:vm`). Test chỉ đọc file JSONL nên chạy được ở CI.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu vector giữ hình dạng của hệ cũ */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  chuan_dong_ho_so,
  gop_ky,
  goi_y_ho_so,
  MAU_BAN_GIAO_MAC_DINH,
  thong_ke_ban_giao,
  type DongHoSo,
  type DuLieuHoSoKhach,
} from './ban-giao.js';
import {
  khoang_ky_nv,
  ky_can_nhac_nv,
  ky_goi_y_nv,
  nhan_ky_nv,
  thong_ke_nhan_vien,
  type DuLieuNhanVien,
  type LoaiKyNv,
  type SoLieuNhanVien,
} from './bao-cao-nv.js';
import { ma_enum, nhan_enum } from './enum-nghiep-vu.js';
import { tinh_hddt } from './hddt.js';

const vectors: any[] = readFileSync(
  new URL('../../../docs/input/golden/bao-cao-ban-giao/vector.jsonl', import.meta.url),
  'utf8',
)
  .trim()
  .split('\n')
  .slice(1)
  .map((l) => JSON.parse(l));
const theo = (ham: string) => vectors.filter((v) => v.ham === ham);

const LOAI: Record<string, LoaiKyNv> = { Tuần: 'tuan', Tháng: 'thang', Quý: 'quy', Năm: 'nam' };
const nhanCu = (l: LoaiKyNv) => Object.keys(LOAI).find((k) => LOAI[k] === l)!;
const rong = (s: unknown) => (s === '' || s === undefined ? null : (s as string));
const ma = (ten: 'TT_CV' | 'TT_BC' | 'TT_KH' | 'DOI_TUONG_TC' | 'LOAI_TC', s: string) =>
  s ? ma_enum(ten, s)! : null;

describe('golden: kỳ báo cáo công việc', () => {
  for (const v of theo('nv_range_')) {
    it(v.id, () => {
      const chay = () => khoang_ky_nv(LOAI[v.args.loai]!, v.args.ky);
      if (v.ket_qua.loi) expect(chay).toThrow(v.ket_qua.loi);
      else expect(chay()).toEqual(v.ket_qua);
    });
  }
  for (const v of theo('nv_kyGoiY_')) {
    it(v.id, () => {
      const cu = v.ket_qua;
      expect(ky_goi_y_nv(v.args.d)).toEqual({
        tuan: cu.Tuần,
        thang: cu.Tháng,
        quy: cu.Quý,
        nam: cu.Năm,
      });
    });
  }
  for (const v of theo('nv_kyText_')) {
    it(v.id, () => expect(nhan_ky_nv(LOAI[v.args.loai]!, v.args.ky)).toBe(v.ket_qua));
  }
  for (const v of theo('bcnv_reminders_')) {
    it(v.id, () => {
      const ds = ky_can_nhac_nv(v.args.ngay, ['tuan', 'thang', 'quy', 'nam']);
      const nhan = ds.map((d) => nhan_ky_nv(d.loai, d.ky)).join(', ');
      expect(nhan ? [`${nhan}.`] : []).toEqual(v.ket_qua);
      expect(ds.every((d) => nhanCu(d.loai))).toBe(true);
    });
  }
});

/** Đổi dữ liệu kiểu hệ cũ sang đầu vào của domain, như API làm khi đọc DB. */
function duLieuNv(d: any, nv: string): DuLieuNhanVien {
  const ten = (id: string) => d.KhachHang.find((k: any) => k.MaKH === id)?.TenDN ?? id;
  const khach = d.KhachHang.filter((k: any) => k.NV_PhuTrach === nv);
  const cua = (id: string) => khach.some((k: any) => k.MaKH === id);
  return {
    viec: d.CongViec.map((t: any) => ({
      ma: t.MaCV,
      ma_kh: rong(t.MaKH),
      ten_kh: ten(t.MaKH),
      tieu_de: t.TieuDe,
      danh_muc: rong(t.DanhMuc),
      nguoi_thuc_hien: t.NguoiThucHien,
      nguoi_phoi_hop: t.NguoiPhoiHop ? t.NguoiPhoiHop.split(',') : [],
      trang_thai: ma('TT_CV', t.TrangThai),
      tien_do: t.TienDo,
      han_xu_ly: rong(t.HanXuLy),
      ngay_tao: rong(t.NgayTao),
      ngay_hoan_thanh: rong(t.NgayHoanThanh),
    })),
    phieu_bao_cao: d.BaoCao.filter((b: any) => b.NguoiLap === nv).map((b: any) => ({
      ma: b.MaBC,
      ma_kh: b.MaKH,
      ten_kh: ten(b.MaKH),
      loai_bc: b.LoaiBC,
      ky: b.Ky,
      han_nop: rong(b.HanNop),
      trang_thai: b.TrangThai === 'Đang lập' ? 'nhap' : ma('TT_BC', b.TrangThai),
      ngay_lap: rong(b.NgayLap),
      ngay_nop_cq: rong(b.NgayNopCQ),
      ngay_xac_nhan: rong(b.NgayXacNhan),
      ngay_chap_nhan: rong(b.NgayChapNhan),
    })),
    khach_trang_thai: khach.map((k: any) => ma('TT_KH', k.TrangThai)),
    thu: d.ThanhToan.filter((t: any) => t.NguoiThu === nv).map((t: any) => ({
      ngay: rong(t.NgayTT),
      so_tien: t.SoTien,
      loai: ma('LOAI_TC', t.Loai),
      doi_tuong: ma('DOI_TUONG_TC', t.DoiTuong),
    })),
    cong_no_con_lai: d.CongNo.filter((c: any) => cua(c.MaKH)).map((c: any) => c.ConLai),
    chung_tu_thieu_ky: d.HoSoChungTu.filter(
      (c: any) => cua(c.MaKH) && ['Chưa nhận', 'Thiếu'].includes(c.TrangThai),
    ).map((c: any) => c.Ky),
  };
}

/** Kết quả cũ đổi sang hình dạng mới; trạng thái việc, phiếu đổi sang mã. */
function soLieuCu(s: any): SoLieuNhanVien {
  const viec = (t: any) => ({
    ma: t.MaCV,
    ma_kh: rong(t.MaKH),
    ten_kh: t.TenKH,
    tieu_de: t.TieuDe,
    danh_muc: t.DanhMuc,
    han_xu_ly: rong(t.HanXuLy),
    ngay_hoan_thanh: rong(t.NgayHoanThanh),
    trang_thai: ma('TT_CV', t.TrangThai),
    tien_do: t.TienDo,
    qua_han: t.QuaHan,
  });
  const cv = s.congViec;
  return {
    tu: s.tu,
    den: s.den,
    tinh_luc: s.tinhLuc,
    khach: { tong: s.khach.tong, dang_hop_tac: s.khach.dangHopTac },
    cong_viec: {
      hoan_thanh: cv.hoanThanh,
      dung_han: cv.dungHan,
      ty_le_dung_han: cv.tyLeDungHan,
      moi_giao: cv.moiGiao,
      dang_mo: cv.dangMo,
      qua_han: cv.quaHan,
      phoi_hop: cv.phoiHop,
      theo_danh_muc: cv.theoDanhMuc,
    },
    bao_cao: { da_nop: s.baoCao.daNop, hoan_tat: s.baoCao.hoanTat, dang_xu_ly: s.baoCao.dangXuLy },
    tai_chinh: {
      da_thu: s.taiChinh.daThu,
      so_phieu_thu: s.taiChinh.soPhieuThu,
      cong_no_con_lai: s.taiChinh.congNoConLai,
    },
    chung_tu_thieu: s.chungTuThieu,
    ds_hoan_thanh: s.dsHoanThanh.map(viec),
    ds_dang_mo: s.dsDangMo.map(viec),
    ds_bao_cao_dang: s.dsBaoCaoDang.map((b: any) => ({
      ma: b.MaBC,
      ma_kh: b.MaKH,
      ten_kh: b.TenKH,
      loai_bc: b.LoaiBC,
      ky: b.Ky,
      han_nop: rong(b.HanNop),
      trang_thai: b.TrangThai === 'Đang lập' ? 'nhap' : ma('TT_BC', b.TrangThai),
    })),
  };
}

describe('golden: số liệu nhân viên (nv_stats_)', () => {
  for (const v of theo('nv_stats_')) {
    it(v.id, () => {
      const { maND, tu, den } = v.args;
      const moi = thong_ke_nhan_vien(maND, duLieuNv(v.du_lieu, maND), tu, den, v.ket_qua.tinhLuc);
      expect(moi).toEqual(soLieuCu(v.ket_qua));
    });
  }
});

describe('golden: số liệu bàn giao (bgnv_stats_)', () => {
  for (const v of theo('bgnv_stats_')) {
    it(v.id, () => {
      const d = v.du_lieu;
      const { maND, tu, den } = v.args;
      const s = thong_ke_nhan_vien(maND, duLieuNv(d, maND), tu, den, v.ket_qua.tinhLuc);
      const cong = (ds: any[], f: (x: any) => number) => {
        const m = new Map<string, number>();
        for (const x of ds) m.set(x.MaKH, (m.get(x.MaKH) ?? 0) + f(x));
        return m;
      };
      const ten = (id: string) => d.KhachHang.find((k: any) => k.MaKH === id)?.TenDN ?? id;
      const tenNv = (id: string) => d.NguoiDung.find((u: any) => u.MaND === id)?.HoTen ?? id;
      const moi = thong_ke_ban_giao(maND, s, {
        khach: d.KhachHang.filter((k: any) => k.NV_PhuTrach === maND).map((k: any) => ({
          ma: k.MaKH,
          ten: k.TenDN,
          mst: k.MST,
          tinh_trang: rong(k.TinhTrang),
          trang_thai: ma('TT_KH', k.TrangThai),
          ky_ke_khai: rong(k.KyKeKhaiThue),
        })),
        cong_no: cong(
          d.CongNo.filter((c: any) => c.ConLai > 0),
          (c) => c.ConLai,
        ),
        chung_tu_thieu: cong(
          d.HoSoChungTu.filter((c: any) => ['Chưa nhận', 'Thiếu'].includes(c.TrangThai)),
          () => 1,
        ),
        token_vp: cong(
          d.ChuKySo.filter((c: any) => !/khách/i.test(c.NguoiGiuToken)),
          () => 1,
        ),
        viec_lien_quan: d.CongViec.filter(
          (t: any) =>
            !['Hoàn thành', 'Hủy'].includes(t.TrangThai) &&
            (t.NguoiPhoiHop.split(',').includes(maND) || t.NguoiGiamSat === maND),
        ).map((t: any) => ({
          ma: t.MaCV,
          ten_kh: ten(t.MaKH),
          tieu_de: t.TieuDe,
          nguoi_giam_sat: rong(t.NguoiGiamSat),
          ten_nguoi_thuc_hien: tenNv(t.NguoiThucHien),
          han_xu_ly: rong(t.HanXuLy),
        })),
      });
      const cu = v.ket_qua;
      // Khác hệ cũ (C15): không còn cột số tài khoản đăng nhập.
      expect(moi.ds_khach).toEqual(
        cu.dsKhach.map((k: any) => ({
          ma: k.MaKH,
          ten: k.TenDN,
          mst: k.MST,
          tinh_trang: rong(k.TinhTrang),
          trang_thai: ma('TT_KH', k.TrangThai),
          ky_ke_khai: rong(k.KyKeKhai),
          viec_mo: k.ViecMo,
          bao_cao_dang: k.BaoCaoDang,
          cong_no: k.CongNo,
          chung_tu_thieu: k.ChungTuThieu,
          token_vp: k.TokenVP,
        })),
      );
      expect(moi.ds_phoi_hop).toEqual(
        cu.dsPhoiHop.map((t: any) => ({
          ma: t.MaCV,
          ten_kh: t.TenKH,
          tieu_de: t.TieuDe,
          vai_tro: t.VaiTro,
          nguoi_thuc_hien: t.NguoiThucHien,
          han_xu_ly: rong(t.HanXuLy),
        })),
      );
    });
  }
});

const nhanHinhThuc = (m: string) => nhan_enum('HINH_THUC_HS', m)!;
const dongCu = (r: any): DongHoSo => ({
  nhom: r.Nhom,
  ten_ho_so: r.TenHoSo,
  ky_nam: r.KyNam,
  so_luong: r.SoLuong,
  don_vi: r.DonVi,
  hinh_thuc: r.HinhThuc,
  ghi_chu: r.GhiChu,
});

describe('golden: danh mục bàn giao hồ sơ', () => {
  it('mẫu mặc định (bgkh_mauMacDinh_)', () => {
    const [v] = theo('bgkh_mauMacDinh_');
    expect(MAU_BAN_GIAO_MAC_DINH).toEqual(
      v.ket_qua.map((m: any) => ({
        thu_tu: m.ThuTu,
        nhom: m.Nhom,
        ten_ho_so: m.TenHoSo,
        don_vi: m.DonVi,
        hinh_thuc: ma_enum('HINH_THUC_HS', m.HinhThuc),
        nguon: m.NguonDuLieu ? ma_enum('NGUON_BG', m.NguonDuLieu) : null,
        kich_hoat: true,
      })),
    );
  });

  for (const v of theo('bgkh_suggest_')) {
    it(v.id, () => {
      const d = v.du_lieu;
      const { maKH } = v.args;
      const cua = (ds: any[]) => ds.filter((x) => x.MaKH === maKH);
      const hddt = tinh_hddt(
        cua(d.HoaDonDienTu).map((g: any) => ({
          id: g.ID,
          code: g.ID,
          ngay_mua: g.NgayMua ?? null,
          so_luong: g.GoiSoLuong,
          da_dung_dau_ky: g.SoDaDungDauKy ?? 0,
          ngung: g.TrangThai === 'Ngừng dùng',
        })),
        cua(d.HoaDonThang).map((h: any) => ({ ky: h.Ky, so_dau_ra: h.SoHD_DauRa })),
      );
      const du_lieu: DuLieuHoSoKhach = {
        giay_phep_kd: d.KhachHang.find((k: any) => k.MaKH === maKH).GiayPhepKD,
        bao_cao: cua(d.BaoCao)
          .filter((b: any) => b.TrangThai === 'Hoàn tất')
          .map((b: any) => ({ loai_bc: b.LoaiBC, ky: b.Ky })),
        chung_tu: cua(d.HoSoChungTu)
          .filter((c: any) => c.TrangThai === 'Đã nhận')
          .map((c: any) => ({ loai: c.LoaiChungTu, ky: c.Ky })),
        chu_ky_so: cua(d.ChuKySo).map((c: any) => ({
          nha_cung_cap: rong(c.NhaCungCap),
          so_serial: rong(c.SoSerial),
          den_ngay: rong(c.DenNgay),
          nguoi_giu_token: rong(c.NguoiGiuToken),
        })),
        hop_dong: cua(d.HopDong).map((h: any) => ({
          so_hd: rong(h.SoHD),
          ma: h.MaHD,
          loai_hd: h.LoaiHD,
          tu_ngay: rong(h.TuNgay),
          den_ngay: rong(h.DenNgay),
        })),
        goi_hddt: cua(d.HoaDonDienTu)
          .filter((g: any) => g.TrangThai !== 'Ngừng dùng')
          .map((g: any) => ({
            nha_cung_cap: g.NhaCungCap,
            ky_hieu: g.KyHieu,
            so_luong: g.GoiSoLuong,
            con_lai: hddt.theo_goi.get(g.ID)!.con_lai!,
          })),
      };
      const moi = goi_y_ho_so([], du_lieu, v.args.tu, v.args.den, nhanHinhThuc);
      // Khác hệ cũ (C15): dòng "tài khoản đăng nhập" thành dòng nhập tay, hệ cũ bỏ trống khi không có tài khoản.
      const tk = 'Thông tin tài khoản đăng nhập';
      expect(moi.filter((r) => r.ten_ho_so !== tk)).toEqual(v.ket_qua.map(dongCu));
      expect(moi.filter((r) => r.ten_ho_so === tk)).toHaveLength(1);
    });
  }

  it('lọc dòng nhập (bgkh_rows_)', () => {
    const [v] = theo('bgkh_rows_');
    const vao = v.args.rows.map((r: any) => ({
      nhom: r.Nhom,
      ten_ho_so: r.TenHoSo,
      so_luong: r.SoLuong,
    }));
    expect(chuan_dong_ho_so(vao)).toEqual(v.ket_qua.map(dongCu));
  });

  for (const v of theo('kyList_')) {
    it(v.id, () => expect(gop_ky(v.args.ds)).toBe(v.ket_qua));
  }
});
