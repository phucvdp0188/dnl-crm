import { describe, expect, it } from 'vitest';
import {
  TOI_DA_DONG_DOI_CHIEU,
  doi_chieu,
  sap_so,
  so_chi_tiet,
  type CongNoSo,
  type DongSo,
} from './doi-chieu.js';

const HOM_NAY = '2026-12-08';

function cn(p: Partial<CongNoSo> & { ma: string }): CongNoSo {
  return {
    id: p.ma,
    nguon: 'phi_dinh_ky',
    ky: '2026-09',
    tong_tien: 1_000_000,
    da_thu: 0,
    ...p,
  };
}

describe('so_chi_tiet', () => {
  it('phiếu của đối tác (hoa hồng NCC gắn đơn) không vào sổ của khách', () => {
    const phieu = {
      ma: 'PT000001',
      loai: 'thu' as const,
      ngay: '2026-10-01',
      so_tien: 100_000,
      don_hang_id: 'DH1',
      doi_tuong: 'doi_tac',
    };
    expect(so_chi_tiet({ cong_no: [], phieu: [phieu], hom_nay: HOM_NAY })).toEqual([]);
    const khach = { ...phieu, doi_tuong: 'khach_hang' };
    expect(so_chi_tiet({ cong_no: [], phieu: [khach], hom_nay: HOM_NAY })).toHaveLength(1);
  });

  it('ngày phát sinh là ngày đầu kỳ; kỳ quý và kỳ năm lấy đầu quý, 01/01', () => {
    const ra = so_chi_tiet({
      cong_no: [
        cn({ ma: 'CN1', ky: '2026-09' }),
        cn({ ma: 'CN2', ky: '2026-Q3' }),
        cn({ ma: 'CN3', ky: '2026' }),
      ],
      phieu: [],
      hom_nay: HOM_NAY,
    });
    expect(ra.map((x) => [x.ma, x.ngay])).toEqual([
      ['CN3', '2026-01-01'],
      ['CN2', '2026-07-01'],
      ['CN1', '2026-09-01'],
    ]);
  });

  it('kỳ không đọc được rơi về hạn thanh toán, rồi về hôm nay', () => {
    const ra = so_chi_tiet({
      cong_no: [
        cn({ ma: 'CN1', ky: 'rác', han_tt: '2026-11-30', nguon: 'no_cu' }),
        cn({ ma: 'CN2', ky: 'rác', han_tt: null, nguon: 'nhap_tay' }),
      ],
      phieu: [],
      hom_nay: HOM_NAY,
    });
    expect(ra.find((x) => x.ma === 'CN1')!.ngay).toBe('2026-11-30');
    expect(ra.find((x) => x.ma === 'CN2')!.ngay).toBe(HOM_NAY);
    expect(ra.map((x) => x.nhan.kieu)).toEqual(['no_cu', 'nhap_tay']);
  });

  it('dòng tổng tiền 0 không vào sổ nhưng phần đã thu vẫn vào', () => {
    const ra = so_chi_tiet({
      cong_no: [cn({ ma: 'CN1', tong_tien: 0, da_thu: 500_000 })],
      phieu: [],
      hom_nay: HOM_NAY,
    });
    expect(ra).toHaveLength(1);
    expect(ra[0]).toMatchObject({ loai: 'tt', tien: 500_000 });
    expect(ra[0]!.nhan).toEqual({ kieu: 'da_thu_khi_lap', cong_no_id: 'CN1' });
  });

  it('Q10: giảm trừ là một dòng phía thanh toán', () => {
    const ra = so_chi_tiet({
      cong_no: [cn({ ma: 'CN1', giam_tru: 400_000, loai_giam_tru: 'xoa_no' })],
      phieu: [],
      hom_nay: HOM_NAY,
    });
    expect(ra).toHaveLength(2);
    expect(ra[1]!.nhan).toEqual({
      kieu: 'giam_tru',
      cong_no_id: 'CN1',
      loai_giam_tru: 'xoa_no',
    });
    // Không khai loại thì nhãn để null.
    const ra2 = so_chi_tiet({
      cong_no: [cn({ ma: 'CN1', giam_tru: 1 })],
      phieu: [],
      hom_nay: HOM_NAY,
    });
    expect(ra2[1]!.nhan).toMatchObject({ loai_giam_tru: null });
  });

  it('phiếu 0 đồng, phiếu không gắn gì bị bỏ; phiếu Chi gắn đơn nằm phía PS', () => {
    const ra = so_chi_tiet({
      cong_no: [],
      phieu: [
        { ma: 'PT1', ngay: '2026-09-01', loai: 'thu', so_tien: 0 },
        { ma: 'PT2', ngay: '2026-09-02', loai: 'thu', so_tien: 100_000 },
        { ma: 'PT3', ngay: '2026-09-03', loai: 'chi', so_tien: 50_000, don_hang_id: 'DH1' },
        { ma: 'PT4', ngay: '2026-09-04', loai: 'thu', so_tien: 70_000, don_hang_id: 'DH1' },
      ],
      hom_nay: HOM_NAY,
    });
    expect(ra.map((x) => [x.ma, x.loai])).toEqual([
      ['PT3', 'ps'],
      ['PT4', 'tt'],
    ]);
    expect(ra[0]!.nhan).toMatchObject({ kieu: 'hoan_don', don_hang_id: 'DH1', hinh_thuc: '' });
    expect(ra[1]!.nhan).toMatchObject({ kieu: 'thu_don' });
  });

  it('đơn hàng: bỏ đơn hủy và đơn tổng tiền ≤ 0; phần đã thu không phiếu thành dòng TT', () => {
    const ra = so_chi_tiet({
      cong_no: [],
      phieu: [],
      don_hang: [
        { ma: 'DH1', ngay: '2026-08-05', tong_tien: 2_000_000, da_thu: 500_000 },
        { ma: 'DH2', ngay: '2026-08-05', tong_tien: 1_000_000, da_thu: 0, da_huy: true },
        { ma: 'DH3', ngay: '2026-08-05', tong_tien: 0, da_thu: 0 },
      ],
      hom_nay: HOM_NAY,
    });
    expect(ra.map((x) => [x.ma, x.loai, x.tien])).toEqual([
      ['DH1', 'ps', 2_000_000],
      ['DH1', 'tt', 500_000],
    ]);
    expect(ra[1]!.nhan).toEqual({ kieu: 'da_thu_khi_lap_don', don_hang_id: 'DH1' });
  });

  it('phiếu thu có phân bổ công nợ trừ vào phần "đã thu khi lập"', () => {
    const ra = so_chi_tiet({
      cong_no: [cn({ ma: 'CN1', da_thu: 1_000_000 })],
      phieu: [
        {
          ma: 'PT1',
          ngay: '2026-09-10',
          loai: 'thu',
          so_tien: 1_000_000,
          phan_bo: [{ cong_no_ma: 'CN1', so_tien: 1_000_000 }],
        },
      ],
      hom_nay: HOM_NAY,
    });
    expect(ra.filter((x) => x.loai === 'tt').map((x) => x.ma)).toEqual(['PT1']);
  });
});

describe('sap_so', () => {
  it('cùng ngày thì PS trước TT, sau đó giữ thứ tự đưa vào', () => {
    const d = (ma: string, ngay: string, loai: 'ps' | 'tt'): DongSo => ({
      ngay,
      loai,
      ma,
      tien: 1,
      nhan: { kieu: 'nhap_tay', dien_giai: '' },
    });
    const ra = sap_so([
      d('B', '2026-09-02', 'tt'),
      d('A', '2026-09-01', 'tt'),
      d('C', '2026-09-02', 'ps'),
      d('D', '2026-09-02', 'tt'),
    ]);
    expect(ra.map((x) => x.ma)).toEqual(['A', 'C', 'B', 'D']);
  });
});

describe('doi_chieu', () => {
  const dong = so_chi_tiet({
    cong_no: [cn({ ma: 'CN1', ky: '2026-08' }), cn({ ma: 'CN2', ky: '2026-09' })],
    phieu: [
      {
        ma: 'PT1',
        ngay: '2026-09-10',
        loai: 'thu',
        so_tien: 1_000_000,
        phan_bo: [{ cong_no_ma: 'CN1', so_tien: 1_000_000 }],
      },
    ],
    hom_nay: HOM_NAY,
  });

  it('không có "từ": mọi dòng vào trong kỳ', () => {
    const ra = doi_chieu({ dong, hom_nay: HOM_NAY });
    expect(ra).toMatchObject({
      tu: '',
      den: HOM_NAY,
      dau_ky: 0,
      phat_sinh: 2_000_000,
      da_thu: 1_000_000,
      cuoi_ky: 1_000_000,
      bi_cat: false,
    });
  });

  it('dòng trước "từ" cộng vào đầu kỳ (PS cộng, TT trừ)', () => {
    const ra = doi_chieu({ dong, tu: '2026-09-01', den: HOM_NAY, hom_nay: HOM_NAY });
    expect(ra).toMatchObject({ dau_ky: 1_000_000, phat_sinh: 1_000_000, da_thu: 1_000_000 });
    const sau = doi_chieu({ dong, tu: '2026-10-01', den: HOM_NAY, hom_nay: HOM_NAY });
    expect(sau).toMatchObject({ dau_ky: 1_000_000, phat_sinh: 0, da_thu: 0, cuoi_ky: 1_000_000 });
  });

  it('tu > den thì đổi chỗ; dòng sau "den" bị bỏ', () => {
    const ra = doi_chieu({ dong, tu: HOM_NAY, den: '2026-09-01', hom_nay: HOM_NAY });
    expect(ra.tu).toBe('2026-09-01');
    expect(ra.den).toBe(HOM_NAY);
    const cat = doi_chieu({ dong, den: '2026-08-31', hom_nay: HOM_NAY });
    expect(cat).toMatchObject({ phat_sinh: 1_000_000, da_thu: 0 });
  });

  it('cuối kỳ âm khi khách trả trước', () => {
    const ra = doi_chieu({
      dong: so_chi_tiet({
        cong_no: [cn({ ma: 'CN1', tong_tien: 0, da_thu: 500_000 })],
        phieu: [],
        hom_nay: HOM_NAY,
      }),
      hom_nay: HOM_NAY,
    });
    expect(ra.cuoi_ky).toBe(-500_000);
  });

  it(`giữ tối đa ${TOI_DA_DONG_DOI_CHIEU} dòng mỗi phía và báo bị cắt`, () => {
    const nhieu = Array.from({ length: TOI_DA_DONG_DOI_CHIEU + 5 }, (_, i) =>
      cn({ ma: `CN${i}`, ky: '2026-09', tong_tien: 1000, da_thu: 1000 }),
    );
    const ra = doi_chieu({
      dong: so_chi_tiet({ cong_no: nhieu, phieu: [], hom_nay: HOM_NAY }),
      hom_nay: HOM_NAY,
    });
    expect(ra.ps).toHaveLength(TOI_DA_DONG_DOI_CHIEU);
    expect(ra.tt).toHaveLength(TOI_DA_DONG_DOI_CHIEU);
    expect(ra.bi_cat).toBe(true);
    // Số tổng vẫn tính trên mọi dòng, không chỉ dòng được giữ.
    expect(ra.phat_sinh).toBe((TOI_DA_DONG_DOI_CHIEU + 5) * 1000);
    expect(ra.da_thu).toBe((TOI_DA_DONG_DOI_CHIEU + 5) * 1000);
  });
});
