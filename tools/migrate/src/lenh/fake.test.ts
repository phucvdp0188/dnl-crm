import { ENUM_NGHIEP_VU, trang_thai_thanh_toan } from '@dnl/domain';
import { describe, expect, it } from 'vitest';
import { trang_thai_tu_so } from './cong-no.js';
import { sinh_du_lieu_gia } from './fake.js';

describe.each([
  [40, 42],
  [40, 3],
  [200, 42],
])('đơn và phiếu giả (khach=%i, seed=%i)', (khach, seed) => {
  const bo = sinh_du_lieu_gia({ khach, seed });
  const don = bo.sheet.get('DonHang')!;
  const phieu = bo.sheet.get('ThanhToan')!;
  // `Sales.js:don_daThu_`: chỉ phiếu của khách, thu cộng, chi trừ.
  const da_thu = new Map<string, number>();
  for (const p of phieu) {
    if (!p.MaDon || p.DoiTuong !== 'Khách hàng') continue;
    const so = (p.Loai === 'Chi' ? -1 : 1) * Number(p.SoTien);
    da_thu.set(p.MaDon, (da_thu.get(p.MaDon) ?? 0) + so);
  }

  it('DaThu, ConLai, TrangThaiTT khớp phiếu và công thức (`Sales.js:don_calc_`)', () => {
    const lech = don.filter((d) => {
      const tong = Number(d.TongTien);
      const thu = da_thu.get(d.MaDon!) ?? 0;
      const tt = trang_thai_thanh_toan(tong, thu);
      return (
        Number(d.DaThu) !== thu ||
        Number(d.ConLai) !== (d.TrangThai === 'Hủy' ? 0 : tong - thu) ||
        d.TrangThaiTT !== ENUM_NGHIEP_VU.TT_TT_DON.nhan_cua_ma[tt]
      );
    });
    expect(lech.map((d) => d.MaDon)).toEqual([]);
  });

  // e2e của web (`apps/web/e2e/luong-pilot.spec.ts`) dựng dữ liệu bằng chính bộ giả này và chờ đúng
  // 6 bước của loại dự án đầu tiên, mỗi bước một tên. Đổi `fake` mà bước bị lặp tên thì e2e đỏ với
  // "strict mode violation", nên khóa bằng test ở đây.
  it('mẫu dự án: mỗi loại không lặp tên việc, loại đầu đủ 6 bước đúng thứ tự', () => {
    const mda = bo.sheet.get('CH_MauDuAn')!;
    const theo_loai = new Map<string, string[]>();
    for (const m of mda) {
      const ds = theo_loai.get(m.LoaiDA!) ?? [];
      ds[Number(m.ThuTu) - 1] = m.TenViec!;
      theo_loai.set(m.LoaiDA!, ds);
    }
    for (const [loai, ds] of theo_loai) expect(new Set(ds).size, loai).toBe(ds.length);
    expect([...theo_loai.values()][0]).toEqual([
      'Nhận hồ sơ',
      'Soạn hồ sơ',
      'Ký hồ sơ',
      'Nộp cơ quan',
      'Nhận kết quả',
      'Bàn giao khách',
    ]);
  });

  it('đơn hủy không giữ tiền; không đơn nào thu vượt; không phiếu 0 đồng', () => {
    for (const d of don) {
      const thu = da_thu.get(d.MaDon!) ?? 0;
      if (d.TrangThai === 'Hủy') expect(thu, d.MaDon).toBe(0);
      expect(thu, d.MaDon).toBeLessThanOrEqual(Number(d.TongTien));
    }
    expect(phieu.filter((p) => Number(p.SoTien) <= 0).map((p) => p.MaTT)).toEqual([]);
  });

  it('có đủ ba trạng thái thanh toán', () => {
    expect(new Set(don.map((d) => d.TrangThaiTT))).toEqual(
      new Set(['Chưa thanh toán', 'Thanh toán một phần', 'Đã thanh toán']),
    );
  });
});

describe.each([
  [40, 42],
  [200, 42],
])('công nợ giả (khach=%i, seed=%i)', (khach, seed) => {
  const bo = sinh_du_lieu_gia({ khach, seed });
  const cn = [...bo.sheet.get('CongNo')!, ...bo.sheet.get('CongNo_LT')!];
  const phieu = bo.sheet.get('ThanhToan')!;

  it('TongTien = SoTien + TienVAT và ConLai = TongTien − DaThu − GiamTru', () => {
    const lech = cn.filter(
      (d) =>
        Number(d.TongTien) !== Number(d.SoTien) + Number(d.TienVAT) ||
        Number(d.ConLai) !== Number(d.TongTien) - Number(d.DaThu) - Number(d.GiamTru || 0),
    );
    expect(lech.map((d) => d.MaCN)).toEqual([]);
  });

  it('TrangThai suy từ số tiền (`Billing.js:debtStatus_`)', () => {
    const lech = cn.filter((d) => {
      if (d.TrangThai === 'Chờ số liệu') return false;
      const suy = trang_thai_tu_so(BigInt(d.TongTien!), BigInt(d.DaThu!), BigInt(d.GiamTru || '0'));
      return d.TrangThai !== ENUM_NGHIEP_VU.TT_CN.nhan_cua_ma[suy];
    });
    expect(lech.map((d) => d.MaCN)).toEqual([]);
  });

  it('phân bổ phiếu thu trỏ vào khoản của chính khách và không vượt tổng tiền', () => {
    const cua = new Map(cn.map((d) => [d.MaCN!, d]));
    const thu_theo_cn = new Map<string, number>();
    for (const p of phieu) {
      if (!p.DanhSachCN) continue;
      let tong = 0;
      for (const phan of p.DanhSachCN.split(',')) {
        const [ma_cn, so] = phan.split(':').map((x) => x.trim());
        const d = cua.get(ma_cn!);
        expect(d, ma_cn).toBeDefined();
        expect(d!.MaKH, ma_cn).toBe(p.MaKH);
        tong += Number(so);
        thu_theo_cn.set(ma_cn!, (thu_theo_cn.get(ma_cn!) ?? 0) + Number(so));
      }
      expect(tong, p.MaTT).toBeLessThanOrEqual(Number(p.SoTien));
    }
    for (const [ma_cn, so] of thu_theo_cn) {
      expect(so, ma_cn).toBeLessThanOrEqual(Number(cua.get(ma_cn)!.DaThu));
    }
  });

  it('đủ ba dạng kỳ, đủ ba nguồn, và sheet lưu trữ chỉ có khoản đã thu', () => {
    const ky = cn.map((d) => d.Ky!);
    expect(ky.some((k) => /^\d{4}-\d{2}$/.test(k))).toBe(true);
    expect(ky.some((k) => /^\d{4}-Q[1-4]$/.test(k))).toBe(true);
    expect(ky.some((k) => /^\d{4}$/.test(k))).toBe(true);
    const dg = cn.map((d) => d.DienGiai ?? '');
    expect(dg.some((x) => x.startsWith('[DVK'))).toBe(true);
    expect(dg.some((x) => x.startsWith('[NOCU]'))).toBe(true);
    expect(dg.some((x) => /Thu theo Quý [1-4]\/\d{4}$/.test(x))).toBe(true);
    expect(cn.some((d) => d.TrangThai === 'Chờ số liệu')).toBe(true);
    expect(bo.sheet.get('CongNo_LT')!.every((d) => d.TrangThai === 'Đã thu')).toBe(true);
  });

  it('bậc thang: có dòng 0–0, bậc "trở lên" và bậc vượt mức', () => {
    const bt = bo.sheet.get('CH_BacThang')!;
    expect(bt.some((d) => d.TuSoHD === '0' && d.DenSoHD === '0')).toBe(true);
    expect(bt.some((d) => d.DenSoHD === '')).toBe(true);
    expect(bt.some((d) => Number(d.MoiThemHD) > 0 && Number(d.PhiThem) > 0)).toBe(true);
  });
});
