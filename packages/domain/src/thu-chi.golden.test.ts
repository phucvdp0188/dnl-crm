/**
 * Golden K20: so sổ thu chi và lãi lỗ với kết quả do **mã cũ** sinh ra (`tools/legacy/golden-thu-chi/sinh.mjs`,
 * chạy `Manage.js`, `Sales.js` nguyên văn trong `node:vm`). Test chỉ đọc file JSONL nên chạy được ở CI.
 * Bảng đọc được: `docs/golden-test-lai-lo.md`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu vector giữ hình dạng của hệ cũ */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ma_enum } from './enum-nghiep-vu.js';
import { bao_cao_lai_lo, type PhieuLaiLo, type TongLaiLo } from './lai-lo.js';
import {
  kiem_sua_phieu_don,
  nguon_phieu,
  NHAN_NGUON_PHIEU,
  phan_bo_lai,
  ghi_chu_sua_phieu,
} from './thu-chi.js';

const vectors: any[] = readFileSync(
  new URL('../../../docs/input/golden/thu-chi/vector.jsonl', import.meta.url),
  'utf8',
)
  .trim()
  .split('\n')
  .slice(1)
  .map((l) => JSON.parse(l));
const theo = (ham: string) => vectors.filter((v) => v.ham === ham);
const so = (v: unknown) => Number(v) || 0;

function phieu(d: any, t: any): PhieuLaiLo {
  const xuat = (bang: string) => (d[bang] ?? []) as any[];
  const nguonCu = xuat('DeXuat').some((x) => x.MaTT === t.MaTT)
    ? 'de_xuat'
    : xuat('KPI_Chot').some((x) => x.MaTT1 === t.MaTT || x.MaTT2 === t.MaTT)
      ? 'kpi'
      : null;
  return {
    ngay: t.NgayTT,
    loai: t.Loai === 'Chi' ? 'chi' : 'thu',
    so_tien: so(t.SoTien),
    doi_tuong: t.DoiTuong ? ma_enum('DOI_TUONG_TC', t.DoiTuong)! : null,
    khoan_muc: t.KhoanMuc || null,
    ghi_chu: t.GhiChu || null,
    co_don: !!t.MaDon,
    co_phan_bo: !!t.DanhSachCN,
    co_khach: !!t.MaKH,
    nguon_cu: nguonCu,
    la_chi_hoa_hong: xuat('HoaHong').some((h) => h.MaPhieuChi === t.MaTT),
  };
}

function chayBaoCao(d: any, p: any) {
  const nhom = new Map((d.CH_DichVu as any[]).map((x) => [x.MaDV, x.NhomDV || null]));
  const don = new Map(
    (d.DonHang as any[]).filter((x) => x.TrangThai !== 'Hủy').map((x) => [x.MaDon, x]),
  );
  return bao_cao_lai_lo({
    tu: p.tu,
    den: p.den,
    so_sanh: p.soSanh,
    hom_nay: '2026-12-24',
    cong_no: (d.CongNo as any[]).map((c) => ({
      nguon: String(c.DienGiai).startsWith('[NOCU]') ? 'no_cu' : 'phi_dinh_ky',
      so_tien: so(c.SoTien),
      ky: c.Ky,
      nhom: nhom.get(c.MaDV) ?? null,
    })),
    dong_don: (d.ChiTietDon as any[])
      .filter((l) => don.has(l.MaDon))
      .map((l) => ({
        ngay: don.get(l.MaDon).NgayDangKy,
        ncc_thu: l.CachBan === 'Giới thiệu – NCC thu trực tiếp',
        thanh_tien: so(l.ThanhTien),
        thanh_tien_nhap: so(l.ThanhTienNhap),
        nhom: nhom.get(l.MaDV) ?? null,
      })),
    phieu: (d.ThanhToan as any[]).map((t) => phieu(d, t)),
  });
}

const tongCu = ({ bienLN, ...x }: any): TongLaiLo => ({ ...x, bien_ln: bienLN });
const dongCu = (ds: any[]) => ds.map(({ soSanh, ...x }) => ({ ...x, so_sanh: soSanh }));

describe('pl_report_', () => {
  it.each(theo('pl_report_'))('$id – $mo_ta', ({ du_lieu, args, ket_qua }) => {
    if (ket_qua.loi) {
      expect(() => chayBaoCao(du_lieu, args)).toThrow('Chọn tối đa 24 tháng.');
      return;
    }
    const r = chayBaoCao(du_lieu, args);
    expect(r).toEqual({
      tu: ket_qua.tu,
      den: ket_qua.den,
      thang: ket_qua.thang,
      thang_so_sanh: ket_qua.soSanhThang,
      kieu_so_sanh: ket_qua.kieuSoSanh,
      doanh_thu: dongCu(ket_qua.doanhThu),
      chi_phi: dongCu(ket_qua.chiPhi),
      theo_thang: ket_qua.theoThang.map(tongCu),
      tong: tongCu(ket_qua.tong),
      tong_so_sanh: tongCu(ket_qua.tongSoSanh),
      ghi_chu: ket_qua.ghiChu,
    });
  });
});

describe('tc_source_', () => {
  it.each(theo('tc_source_'))('$id – $mo_ta', ({ du_lieu, ket_qua }) => {
    const ra = (du_lieu.ThanhToan as any[]).map((t) => {
      const n = nguon_phieu(phieu(du_lieu, t));
      return { MaTT: t.MaTT, loai: n ? NHAN_NGUON_PHIEU[n] : null };
    });
    // Khác hệ cũ (đã duyệt): phiếu hoa hồng NCC gắn đơn là nguồn hoa hồng, không phải "Đơn hàng".
    const mongDoi = ket_qua.map((x: any, i: number) =>
      du_lieu.ThanhToan[i].KhoanMuc === 'Hoa hồng giới thiệu'
        ? { MaTT: x.MaTT, loai: 'Hoa hồng giới thiệu NCC' }
        : x,
    );
    expect(ra).toEqual(mongDoi);
  });
});

describe('tc_fix_', () => {
  const sua = theo('tc_save_');

  it.each(sua)('$id – $mo_ta', ({ du_lieu, args, ket_qua }) => {
    const t = du_lieu.ThanhToan.find((x: any) => x.MaTT === args.MaTT);
    const chay = () => {
      const doi = args.SoTien !== t.SoTien;
      const ghiChu = ghi_chu_sua_phieu({
        ghi_chu: t.GhiChu,
        luc: '2026-12-24 10:00',
        nguoi: 'Quản lý',
        tien_cu: t.SoTien,
        tien_moi: args.SoTien,
        ngay_cu: t.NgayTT,
        ngay_moi: t.NgayTT,
        ly_do: args.LyDo ?? null,
      });
      let phanBo = t.DanhSachCN;
      const congNo = new Map<string, number>(du_lieu.CongNo.map((c: any) => [c.MaCN, c.DaThu]));
      if (t.MaDon && doi) {
        const daThu = du_lieu.ThanhToan.filter((x: any) => x.MaDon === t.MaDon).reduce(
          (a: number, x: any) => a + (x.Loai === 'Chi' ? -1 : 1) * x.SoTien,
          0,
        );
        kiem_sua_phieu_don({
          loai: t.Loai === 'Chi' ? 'chi' : 'thu',
          da_thu: daThu,
          tong_tien: du_lieu.DonHang[0].TongTien,
          cu: t.SoTien,
          moi: args.SoTien,
        });
      }
      if (t.DanhSachCN && doi) {
        const cu = t.DanhSachCN.split(', ').map((x: string) => x.split(':'));
        const moi = phan_bo_lai(
          cu.map(([id, tien]: string[]) => {
            const c = du_lieu.CongNo.find((y: any) => y.MaCN === id);
            return { id: id!, tien_cu: Number(tien), con_lai: c.ConLai };
          }),
          args.SoTien,
        );
        for (const [id, tien] of cu) congNo.set(id, congNo.get(id)! - Number(tien));
        for (const x of moi) congNo.set(x.id, congNo.get(x.id)! + x.so_tien);
        phanBo = moi.map((x) => `${x.id}:${x.so_tien}`).join(', ');
      }
      return {
        SoTien: args.SoTien,
        DanhSachCN: phanBo,
        ghi_chu: String(ghiChu).replace(/\[Sửa \S+ \S+ /, '['),
        cong_no: [...congNo],
      };
    };
    if (ket_qua.loi) {
      // Câu chữ khác chút ("xóa" thành "hủy"); so cùng bị chặn.
      expect(chay).toThrow();
      return;
    }
    expect(chay()).toEqual(ket_qua);
  });
});

describe('tc_delete_', () => {
  it('hủy phiếu thu đơn khi phiếu hoàn lớn hơn phần còn lại bị chặn, như hệ cũ', () => {
    const v = theo('tc_delete_').find((x) => x.id === 'huy-thu-don')!;
    expect(v.ket_qua.loi).toBeTruthy();
    expect(() =>
      kiem_sua_phieu_don({
        loai: 'thu',
        da_thu: 400_000,
        tong_tien: 1_000_000,
        cu: 600_000,
        moi: 0,
      }),
    ).toThrow('Đơn đã có phiếu hoàn tiền');
  });

  it('hủy phiếu hoàn thì được', () => {
    expect(() =>
      kiem_sua_phieu_don({
        loai: 'chi',
        da_thu: 400_000,
        tong_tien: 1_000_000,
        cu: 200_000,
        moi: 0,
      }),
    ).not.toThrow();
  });
});
