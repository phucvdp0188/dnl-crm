/**
 * Golden K18: so hệ mới với kết quả do **mã cũ** sinh ra (`tools/legacy/golden-hoa-hong/sinh.mjs`, chạy `Sales.js`,
 * `Leads.js` nguyên văn trong `node:vm`). Test chỉ đọc file JSONL nên chạy được ở CI. Bảng đọc được:
 * `docs/golden-test-hoa-hong.md`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu vector giữ hình dạng của hệ cũ */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  chia_hoa_hong_theo_dong,
  cong_no_doi_tac,
  don_cho_hoa_hong_ncc,
  phan_bo_hoa_hong_ncc,
  type DongDoiTac,
  type PhieuDoiTac,
} from './doi-tac.js';
import { muc_hoa_hong_ncc, tinh_don, tinh_dong_don } from './don-hang.js';
import { ma_enum, nhan_enum } from './enum-nghiep-vu.js';
import {
  co_so_hoa_hong,
  gom_chot_hoa_hong,
  tim_ngt_theo_sdt,
  type DonCoNgt,
  type PhieuTinhHoaHong,
} from './hoa-hong.js';

const GT = 'Giới thiệu – NCC thu trực tiếp';
const KM = 'Hoa hồng giới thiệu';
const vectors: any[] = readFileSync(
  new URL('../../../docs/input/golden/hoa-hong/vector.jsonl', import.meta.url),
  'utf8',
)
  .trim()
  .split('\n')
  .slice(1)
  .map((l) => JSON.parse(l));
const theo = (ham: string) => vectors.filter((v) => v.ham === ham);
const so = (v: unknown) => Number(v) || 0;
const loai = (t: any) => (t.Loai === 'Chi' ? 'chi' : 'thu');
const doiTuong = (v: string) => (v ? (ma_enum('DOI_TUONG_TC', v) ?? null) : null);

/** `dt_ctx_`: dòng của đơn chưa hủy, phiếu tách theo khoản mục. */
function duLieuDoiTac(d: any) {
  const don = new Map<string, any>(d.DonHang.map((x: any) => [x.MaDon, x]));
  const dong: (DongDoiTac & { id: string })[] = d.ChiTietDon.filter(
    (l: any) => l.MaDT === 'DT001' && don.get(l.MaDon)?.TrangThai !== 'Hủy',
  ).map((l: any) => ({
    id: l.ID,
    don: l.MaDon,
    ngay: don.get(l.MaDon).NgayDangKy,
    thanh_tien: so(l.ThanhTien),
    tien_vat: so(l.TienVAT),
    thanh_tien_nhap: so(l.ThanhTienNhap),
    ncc_thu: l.CachBan === GT,
    hhncc: so(l.HHNCC),
    ncc_da_thu: l.NCCDaThu || null,
  }));
  const phieu = (km: boolean): PhieuDoiTac[] =>
    d.ThanhToan.filter((t: any) => t.DoiTuong === 'Đối tác' && (t.KhoanMuc === KM) === km).map(
      (t: any) => ({
        loai: loai(t),
        so_tien: so(t.SoTien),
        ngay: t.NgayTT,
        don: t.MaDon || null,
      }),
    );
  return { dong, phieu: phieu(false), phieu_hh: phieu(true) };
}

function duLieuHoaHong(d: any) {
  const don = new Map<string, DonCoNgt>(
    d.DonHang.filter((x: any) => x.MaNGT).map((x: any) => [
      x.MaDon,
      {
        ngt_code: x.MaNGT,
        khach: x.MaKH,
        tong_tien: so(x.TongTien),
        tong_tien_hang: so(x.TongTienHang),
        ty_le_hh: so(x.TyLeHH),
        hoa_hong_ncc: so(x.HoaHongNCC),
        hhngt_gt: so(x.HHNGT_GT),
      },
    ]),
  );
  const phieu: PhieuTinhHoaHong[] = d.ThanhToan.map((t: any) => ({
    ma: t.MaTT,
    ngay: t.NgayTT,
    loai: loai(t),
    so_tien: so(t.SoTien),
    doi_tuong: doiTuong(t.DoiTuong),
    khoan_muc: t.KhoanMuc || null,
    don: t.MaDon || null,
  }));
  return { don, phieu };
}

const veCu = (k: ReturnType<typeof co_so_hoa_hong>[number]) => ({
  t: k.phieu,
  d: k.don,
  ngt: k.ngt_code,
  kh: k.khach,
  ngay: k.ngay,
  base: k.co_so,
  tyLe: k.ty_le,
  hh: k.hoa_hong,
  daChot: k.da_chot ?? '',
  ...(k.phan_ncc ? { gt: true } : {}),
});

const bo = (o: object, ...khoa: string[]) =>
  Object.fromEntries(Object.entries(o).filter(([k]) => !khoa.includes(k)));

describe('golden hoa hồng, đối tác (mã cũ 3.16.26)', () => {
  it.each(theo('don_calc_'))('don_calc_ $id: $mo_ta', (v) => {
    const { don: d, dong, hh_nhan } = v.args;
    const ngt = v.du_lieu.NguoiGioiThieu[0];
    const t = tinh_don({
      trang_thai: d.TrangThai === 'Hủy' ? 'huy' : 'dang_xu_ly',
      co_nguoi_gioi_thieu: !!d.MaNGT,
      ty_le_hh: so(d.TyLeHH),
      hhngt_gt: so(d.HHNGT_GT),
      hhngt_gt_tay: d.HHNGT_GT_Tay === 'Có',
      hhgt_kieu: ngt?.HHGT_Kieu ? ma_enum('HHGT_KIEU', ngt.HHGT_Kieu)! : null,
      hhgt_muc: so(ngt?.HHGT_Muc),
      dong: dong.map((l: any) => ({
        ncc_thu: l.CachBan === GT,
        thanh_tien: so(l.ThanhTien),
        tien_vat: so(l.TienVAT),
        thanh_tien_nhap: so(l.ThanhTienNhap),
        hhncc: so(l.HHNCC),
        ncc_da_thu: !!l.NCCDaThu,
      })),
      da_thu: 0,
      hh_da_nhan: hh_nhan,
    });
    const c = v.ket_qua;
    expect({
      ...t,
      trang_thai_tt: nhan_enum('TT_TT_DON', t.trang_thai_tt),
      tt_hoa_hong_ncc: t.tt_hoa_hong_ncc ? nhan_enum('TT_HHNCC', t.tt_hoa_hong_ncc) : '',
    }).toEqual({
      tong_tien_hang: c.TongTienHang,
      tien_vat: c.TienVAT,
      tong_tien: c.TongTien,
      tong_gia_nhap: c.TongGiaNhap,
      hoa_hong: c.HoaHong,
      loi_nhuan: c.LoiNhuan,
      da_thu: c.DaThu,
      con_lai: c.ConLai,
      trang_thai_tt: c.TrangThaiTT,
      gia_tri_gt: c.GiaTriGT,
      hoa_hong_ncc: c.HoaHongNCC,
      hhncc_da_xn: c.HHNCCDaXN,
      hhncc_da_nhan: c.HHNCCDaNhan,
      tt_hoa_hong_ncc: c.TTHoaHongNCC,
      hhngt_gt: c.HHNGT_GT,
    });
  });

  it.each(theo('hh_base_'))('hh_base_ $id: $mo_ta', (v) => {
    const ra = co_so_hoa_hong({
      ...duLieuHoaHong(v.du_lieu),
      da_chot: new Map(),
      tu: v.args.tuNgay,
      den: v.args.denNgay,
    });
    expect(ra.map(veCu)).toEqual(v.ket_qua);
  });

  it.each(theo('hh_close_'))('hh_close_ $id: $mo_ta', (v) => {
    const dl = duLieuHoaHong(v.du_lieu);
    const daChot = new Map<string, string>();
    let ma = 0;
    const ra = v.args.buoc.map((p: any) => {
      try {
        const khoan = co_so_hoa_hong({ ...dl, da_chot: daChot, tu: p.tuNgay, den: p.denNgay });
        return gom_chot_hoa_hong({ khoan, ngt_code: p.maNGT, dieu_chinh: p.dieuChinh }).map((b) => {
          const MaHH = `HH${String(++ma).padStart(5, '0')}`;
          for (const k of b.khoan) daChot.set(k.phieu, MaHH);
          return {
            Ky: p.ky || p.denNgay.slice(0, 7),
            TuNgay: p.tuNgay,
            DenNgay: p.denNgay,
            MaNGT: b.ngt_code,
            SoDon: b.so_don,
            DoanhThuDaThu: b.doanh_thu_da_thu,
            SoTienTinh: b.so_tien_tinh,
            DieuChinh: b.dieu_chinh,
            SoTien: b.so_tien,
            TrangThai: 'Chưa chi',
            NguoiChot: 'ND001',
            GhiChu: '',
            MaHH,
          };
        });
      } catch (e) {
        return { loi: (e as Error).message };
      }
    });
    expect(ra).toEqual(v.ket_qua.map((b: any) => (b.loi ? b : b.map((x: any) => bo(x, 'ChiTiet'))))); // prettier-ignore
  });

  it.each(theo('dt_debt_'))('dt_debt_ $id: $mo_ta', (v) => {
    const t = cong_no_doi_tac({
      cong_no_dau_ky: v.du_lieu.DoiTac[0].CongNoDauKy,
      ...duLieuDoiTac(v.du_lieu),
      tu: v.args.tu,
      den: v.args.den,
    });
    const c = v.ket_qua;
    expect(t).toEqual({
      dau_ky: c.DauKy,
      phat_sinh: c.PhatSinh,
      da_tra: c.DaTra,
      con_lai: c.ConLai,
      hh_dau_ky: c.HHDauKy,
      hh_phat_sinh: c.HHPhatSinh,
      hh_da_nhan: c.HHDaNhan,
      hh_con_lai: c.HHConLai,
    });
  });

  it.each(theo('gt_open_'))('gt_open_ $id: $mo_ta', (v) => {
    const d = duLieuDoiTac(v.du_lieu);
    expect(
      don_cho_hoa_hong_ncc(d.dong, d.phieu_hh).map((b) => ({
        MaDon: b.don,
        Ngay: b.ngay,
        XacNhan: b.xac_nhan,
        ChoXN: b.cho_xac_nhan,
        Nhan: b.da_nhan,
        ConLai: b.con_lai,
      })),
    ).toEqual(v.ket_qua.map((x: any) => bo(x, 'MaKH', 'TenKH')));
  });

  it.each(theo('gt_history_'))('gt_history_ $id: $mo_ta', (v) => {
    const d = duLieuDoiTac(v.du_lieu);
    const NHAN: Record<string, string> = {
      cho_ncc_xac_nhan: 'Chờ NCC xác nhận',
      da_nhan: 'Đã nhận hoa hồng',
      nhan_mot_phan: 'Nhận một phần',
      cho_nhan_hoa_hong: 'Chờ nhận hoa hồng',
    };
    const ra = chia_hoa_hong_theo_dong(d.dong, d.phieu_hh).map((l) => ({
      ID: l.id,
      DaNhan: l.da_nhan,
      NgayNhan: l.ngay_nhan ?? '',
      TinhTrang: NHAN[l.tinh_trang],
    }));
    const xep = (a: { ID: string }, b: { ID: string }) => a.ID.localeCompare(b.ID);
    expect([...ra].sort(xep)).toEqual([...v.ket_qua].sort(xep));
  });

  it.each(theo('gt_receive_'))('gt_receive_ $id: $mo_ta', (v) => {
    const d = duLieuDoiTac(v.du_lieu);
    let ra: unknown;
    try {
      ra = phan_bo_hoa_hong_ncc({
        so_tien: v.args.soTien,
        don_cho: don_cho_hoa_hong_ncc(d.dong, d.phieu_hh),
        don: v.args.maDon,
        cho_phep_du: v.args.choPhepDu,
        ten_doi_tac: v.du_lieu.DoiTac[0].TenDT,
      }).map((r) => ({ MaDon: r.don ?? '', SoTien: r.so_tien }));
    } catch (e) {
      ra = { loi: (e as Error).message };
    }
    expect(ra).toEqual(v.ket_qua);
  });

  it.each(theo('lk_ngtByPhone_'))('lk_ngtByPhone_ $id: $mo_ta', (v) => {
    const ra = tim_ngt_theo_sdt(
      v.du_lieu.NguoiGioiThieu.map((n: any) => ({ code: n.MaNGT, sdt: n.SDT })),
      new Set<string>(v.du_lieu.LienHe.map((l: any) => l.MaNGT)),
      v.args.sdt,
    );
    expect(ra?.code ?? null).toBe(v.ket_qua);
  });

  it.each(theo('don_save_'))('don_save_ $id: $mo_ta', (v) => {
    const { nhap, cu, dich_vu, doi_tac } = v.args;
    const muc = muc_hoa_hong_ncc({
      nhap,
      giu: cu?.ncc === 'DT001' ? cu.muc : null,
      dich_vu,
      doi_tac,
    });
    const tinh = () =>
      tinh_dong_don({
        so_luong: 1,
        don_gia: 1_000_000,
        don_gia_nhap: 0,
        thue_vat: null,
        ncc_thu: true,
        hhncc_muc: muc,
      });
    if (v.ket_qua.loi) expect(tinh).toThrow();
    else expect([muc ?? '', tinh().hhncc]).toEqual([v.ket_qua.HHNCC_Muc, v.ket_qua.HHNCC]);
  });

  it('đủ vector', () => expect(vectors).toHaveLength(37));
});
