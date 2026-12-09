import { describe, expect, it } from 'vitest';
import {
  doc_ky_no_cu,
  doc_ngay_nhap,
  gom_quy_de_nghi_tt,
  kiem_giam_tru,
  lap_cong_no_thang,
  phan_bo_thu,
  tinh_dong_cong_no,
  tinh_lai_cong_no,
  trang_thai_cong_no,
  tuoi_no,
  type CongNoDeThu,
  type KhachLapPhi,
} from './cong-no.js';
import { doc_ngay_le } from './lich-lam-viec.js';
import { LoiNghiepVu } from './loi.js';
import type { BoiCanhTinhPhi, DichVuKhach } from './phi-dinh-ky.js';

const KHONG_LE = doc_ngay_le([]);
const HOM_NAY = '2026-12-08';

describe('trang_thai_cong_no và tinh_dong_cong_no', () => {
  it('tổng 0 coi như đã thu; giảm trừ cộng vào phần đã trả', () => {
    expect(trang_thai_cong_no(0, 0)).toBe('da_thu');
    expect(trang_thai_cong_no(1_000_000, 0)).toBe('chua_thu');
    expect(trang_thai_cong_no(1_000_000, 400_000)).toBe('thu_mot_phan');
    expect(trang_thai_cong_no(1_000_000, 1_000_000)).toBe('da_thu');
    expect(trang_thai_cong_no(1_000_000, 1_200_000)).toBe('da_thu');
    expect(trang_thai_cong_no(0, 500_000)).toBe('da_thu');
    expect(trang_thai_cong_no(1_000_000, Number.NaN)).toBe('chua_thu');
  });

  it('con_lai được âm khi đã thu nhiều hơn tổng (Q9)', () => {
    expect(tinh_dong_cong_no({ tong_tien: 1_000_000, da_thu: 1_500_000 })).toEqual({
      da_thu: 1_500_000,
      con_lai: -500_000,
      trang_thai: 'da_thu',
    });
    expect(tinh_dong_cong_no({ tong_tien: 1_000_000, da_thu: 300_000, giam_tru: 200_000 })).toEqual(
      { da_thu: 300_000, con_lai: 500_000, trang_thai: 'thu_mot_phan' },
    );
    expect(tinh_dong_cong_no({ tong_tien: 1_000_000, da_thu: 0, giam_tru: null }).con_lai).toBe(
      1_000_000,
    );
  });
});

describe('tuoi_no', () => {
  it('bốn nhãn tuổi nợ', () => {
    const t = (han: string | null, con = 1_000_000) =>
      tuoi_no({ con_lai: con, han_tt: han, hom_nay: HOM_NAY });
    expect(t('2027-01-01')).toEqual({ so_ngay_qua_han: 0, tuoi_no: 'trong_han' });
    expect(t('2026-11-20')).toEqual({ so_ngay_qua_han: 18, tuoi_no: '1_30_ngay' });
    expect(t('2026-10-20')).toEqual({ so_ngay_qua_han: 49, tuoi_no: '31_60_ngay' });
    expect(t('2026-08-20')).toEqual({ so_ngay_qua_han: 110, tuoi_no: 'tren_60_ngay' });
    expect(t(null).tuoi_no).toBe('trong_han');
    expect(t('2026-08-20', 0).tuoi_no).toBe('trong_han');
  });
});

describe('phan_bo_thu', () => {
  const dong = (p: Partial<CongNoDeThu> & { id: string }): CongNoDeThu => ({
    khach_hang_id: 'KH001',
    ky: '2026-09',
    han_tt: '2026-10-12',
    con_lai: 1_000_000,
    trang_thai: 'chua_thu',
    ...p,
  });

  it('phân bổ dòng cũ nhất trước (hạn rồi kỳ)', () => {
    const ra = phan_bo_thu(
      [
        dong({ id: 'CN2', ky: '2026-10' }),
        dong({ id: 'CN1', ky: '2026-09' }),
        dong({ id: 'CN0', han_tt: '2026-09-10', ky: '2026-08' }),
      ],
      1_500_000,
    );
    expect(ra.phan_bo).toEqual([
      { cong_no_id: 'CN0', so_tien: 1_000_000 },
      { cong_no_id: 'CN1', so_tien: 500_000 },
    ]);
  });

  it('hạn trống xếp lên trước', () => {
    const ra = phan_bo_thu([dong({ id: 'CN1' }), dong({ id: 'CN0', han_tt: null })], 1_000_000);
    expect(ra.phan_bo[0]!.cong_no_id).toBe('CN0');
  });

  it('không truyền số tiền thì thu hết phần còn lại', () => {
    const ra = phan_bo_thu([dong({ id: 'CN1' }), dong({ id: 'CN2' })]);
    expect(ra.so_tien).toBe(2_000_000);
    expect(ra.phan_bo).toHaveLength(2);
  });

  it('bỏ dòng đã thu đủ khỏi phân bổ', () => {
    const ra = phan_bo_thu([dong({ id: 'CN1', con_lai: 0 }), dong({ id: 'CN2' })], 1_000_000);
    expect(ra.phan_bo).toEqual([{ cong_no_id: 'CN2', so_tien: 1_000_000 }]);
  });

  it('từ chối các trường hợp không hợp lệ', () => {
    const nem = (goi: () => unknown, ma: string) => {
      try {
        goi();
        throw new Error(`không ném: ${ma}`);
      } catch (e) {
        expect(e, ma).toBeInstanceOf(LoiNghiepVu);
        expect((e as LoiNghiepVu).ma, ma).toBe(ma);
      }
    };
    nem(() => phan_bo_thu([]), 'chua_chon_cong_no');
    nem(
      () => phan_bo_thu([dong({ id: 'CN1' }), dong({ id: 'CN2', khach_hang_id: 'KH002' })]),
      'khac_khach_hang',
    );
    nem(() => phan_bo_thu([dong({ id: 'CN1', trang_thai: 'cho_so_lieu' })]), 'cho_so_lieu');
    nem(() => phan_bo_thu([dong({ id: 'CN1', con_lai: 0 })]), 'da_thu_du');
    nem(() => phan_bo_thu([dong({ id: 'CN1' })], 0), 'so_tien_khong_hop_le');
    nem(() => phan_bo_thu([dong({ id: 'CN1' })], -1), 'so_tien_khong_hop_le');
    nem(() => phan_bo_thu([dong({ id: 'CN1' })], 2_000_000), 'vuot_so_con_lai');
    nem(
      () =>
        phan_bo_thu([dong({ id: 'CN1' })], 1_000_000, {
          ngay_thu: '2026-12-09',
          hom_nay: HOM_NAY,
        }),
      'ngay_thu_tuong_lai',
    );
  });

  it('ngày thu bằng hôm nay hoặc để trống thì chấp nhận', () => {
    expect(
      phan_bo_thu([dong({ id: 'CN1' })], 1_000_000, { ngay_thu: HOM_NAY, hom_nay: HOM_NAY })
        .so_tien,
    ).toBe(1_000_000);
    expect(
      phan_bo_thu([dong({ id: 'CN1' })], 1_000_000, { ngay_thu: null, hom_nay: HOM_NAY }).so_tien,
    ).toBe(1_000_000);
  });
});

describe('gom_quy_de_nghi_tt', () => {
  const d = (id: string, quy: string | null, con = 500_000) => ({
    id,
    khach_hang_id: 'KH001',
    quy_thu: quy as `${number}-Q${number}` | null,
    con_lai: con,
    trang_thai: 'chua_thu' as const,
  });

  it('chọn một dòng thu theo quý thì gom các tháng cùng quý còn phải thu', () => {
    const moi = [
      d('CN1', '2026-Q3'),
      d('CN2', '2026-Q3'),
      d('CN3', '2026-Q3', 0),
      d('CN4', '2026-Q4'),
      { ...d('CN5', '2026-Q3'), trang_thai: 'cho_so_lieu' as const },
      { ...d('CN6', '2026-Q3'), khach_hang_id: 'KH002' },
    ];
    expect(gom_quy_de_nghi_tt([moi[0]!], moi).map((x) => x.id)).toEqual(['CN1', 'CN2']);
  });

  it('không thu theo quý, hoặc chọn nhiều dòng, thì giữ nguyên', () => {
    const moi = [d('CN1', null), d('CN2', '2026-Q3'), d('CN3', '2026-Q3')];
    expect(gom_quy_de_nghi_tt([moi[0]!], moi).map((x) => x.id)).toEqual(['CN1']);
    expect(gom_quy_de_nghi_tt([moi[1]!, moi[2]!], moi).map((x) => x.id)).toEqual(['CN2', 'CN3']);
    expect(gom_quy_de_nghi_tt([], moi)).toEqual([]);
  });
});

describe('kiem_giam_tru (Q13)', () => {
  const chung = { tong_tien: 1_000_000, da_thu: 400_000, trang_thai: 'thu_mot_phan' as const };

  it('cần quyền CN_GIAMTRU', () => {
    expect(() =>
      kiem_giam_tru({ ...chung, so_tien: 100_000, ly_do: 'Xóa nợ cũ', co_quyen: false }),
    ).toThrow(LoiNghiepVu);
  });

  it('ghi đè tổng giảm trừ, 0 nghĩa là bỏ giảm trừ', () => {
    expect(
      kiem_giam_tru({ ...chung, so_tien: 600_000, loai: 'xoa_no', ly_do: 'Khách đã giải thể', co_quyen: true }), // prettier-ignore
    ).toEqual({
      giam_tru: 600_000,
      loai_giam_tru: 'xoa_no',
      ly_do_giam_tru: 'Khách đã giải thể',
      con_lai: 0,
      trang_thai: 'da_thu',
    });
    expect(kiem_giam_tru({ ...chung, so_tien: 0, co_quyen: true })).toEqual({
      giam_tru: 0,
      loai_giam_tru: null,
      ly_do_giam_tru: '',
      con_lai: 600_000,
      trang_thai: 'thu_mot_phan',
    });
  });

  it('loại ngoài danh sách rơi về điều chỉnh khác', () => {
    expect(
      kiem_giam_tru({ ...chung, so_tien: 1, loai: 'Xóa nợ không thu được', ly_do: 'Lý do dài', co_quyen: true }).loai_giam_tru, // prettier-ignore
    ).toBe('dieu_chinh_khac');
    expect(
      kiem_giam_tru({ ...chung, so_tien: 1, loai: null, ly_do: 'Lý do dài', co_quyen: true }).loai_giam_tru, // prettier-ignore
    ).toBe('dieu_chinh_khac');
  });

  it('dòng chờ số liệu giữ nguyên trạng thái', () => {
    expect(
      kiem_giam_tru({
        tong_tien: 0,
        da_thu: 0,
        trang_thai: 'cho_so_lieu',
        so_tien: 0,
        co_quyen: true,
      }).trang_thai,
    ).toBe('cho_so_lieu');
  });

  it('từ chối số ngoài khoảng và lý do quá ngắn', () => {
    expect(() => kiem_giam_tru({ ...chung, so_tien: 600_001, ly_do: 'Lý do dài', co_quyen: true })).toThrow(LoiNghiepVu); // prettier-ignore
    expect(() => kiem_giam_tru({ ...chung, so_tien: -1, co_quyen: true })).toThrow(LoiNghiepVu);
    expect(() => kiem_giam_tru({ ...chung, so_tien: 100_000, ly_do: 'abc', co_quyen: true })).toThrow(LoiNghiepVu); // prettier-ignore
    expect(() => kiem_giam_tru({ ...chung, so_tien: 100_000, ly_do: null, co_quyen: true })).toThrow(LoiNghiepVu); // prettier-ignore
    // Đã thu hết thì không còn gì để giảm trừ.
    expect(() =>
      kiem_giam_tru({
        tong_tien: 1_000_000,
        da_thu: 1_000_000,
        trang_thai: 'da_thu',
        so_tien: 1,
        ly_do: 'Lý do dài',
        co_quyen: true,
      }),
    ).toThrow(LoiNghiepVu);
  });
});

describe('doc_ky_no_cu và doc_ngay_nhap', () => {
  it('đọc mọi dạng kỳ của file nợ cũ', () => {
    expect(doc_ky_no_cu('2024')).toBe('2024');
    expect(doc_ky_no_cu('2024-12')).toBe('2024-12');
    expect(doc_ky_no_cu('2024-1')).toBe('2024-01');
    expect(doc_ky_no_cu('12/2024')).toBe('2024-12');
    expect(doc_ky_no_cu('Q4/2024')).toBe('2024-Q4');
    expect(doc_ky_no_cu('Quý 4/2024')).toBe('2024-Q4');
    expect(doc_ky_no_cu('2024-Q4')).toBe('2024-Q4');
    expect(doc_ky_no_cu('năm 2024')).toBe('2024');
    expect(doc_ky_no_cu('tháng 3/2024')).toBe('2024-03');
    expect(doc_ky_no_cu('15/03/2024')).toBe('2024-03');
    expect(doc_ky_no_cu('')).toBe('');
    expect(doc_ky_no_cu(null)).toBe('');
    expect(doc_ky_no_cu('2024-13')).toBeNull();
    expect(doc_ky_no_cu('rác')).toBeNull();
  });

  it('đọc ngày nhập tay', () => {
    expect(doc_ngay_nhap('2024-3-5')).toBe('2024-03-05');
    expect(doc_ngay_nhap('15/03/2024')).toBe('2024-03-15');
    expect(doc_ngay_nhap('15-03-2024')).toBe('2024-03-15');
    expect(doc_ngay_nhap('15.03.2024')).toBe('2024-03-15');
    expect(doc_ngay_nhap('rác')).toBeNull();
    expect(doc_ngay_nhap('')).toBeNull();
    expect(doc_ngay_nhap(null)).toBeNull();
  });

  // `imp_date_` khớp từ **đầu** chuỗi (không có `$`), nên ô ngày-giờ của Sheets vẫn đọc được;
  // năm hai chữ số thành `20yy`; số sê-ri ngày của Sheets tính từ mốc 1899-12-30.
  it('đọc được ngày kèm giờ, năm hai chữ số và số sê-ri của Sheets', () => {
    expect(doc_ngay_nhap('2024-03-05 10:00')).toBe('2024-03-05');
    expect(doc_ngay_nhap('2024-03-05T10:00:00.000Z')).toBe('2024-03-05');
    expect(doc_ngay_nhap('15/03/24')).toBe('2024-03-15');
    expect(doc_ngay_nhap('45000')).toBe('2023-03-15');
    // Ngoài khoảng (20000, 80000) thì không phải ngày.
    expect(doc_ngay_nhap('19999')).toBeNull();
    expect(doc_ngay_nhap('80001')).toBeNull();
  });

  // `khac-co-chu-dich.md` dòng `ngay-nhap-khong-hop-le`: hệ cũ không kiểm gì, `2024-13-05` ra
  // kỳ `2024-13`. Hệ mới ghi vào cột có kiểu nên phải chặn.
  it('chặn tháng ngoài 1–12 và ngày không có trong tháng', () => {
    for (const x of ['2024-13-05', '2024-00-10', '2024-02-30', '2024-04-31', '31/02/2024']) {
      expect(doc_ngay_nhap(x), x).toBeNull();
      expect(doc_ky_no_cu(x), x).toBeNull();
    }
    // Ngày 29/02 của năm nhuận vẫn hợp lệ.
    expect(doc_ngay_nhap('2024-02-29')).toBe('2024-02-29');
    expect(doc_ngay_nhap('2023-02-29')).toBeNull();
  });
});

/* ===================== lập phí: các nhánh bỏ qua ===================== */

const KHACH: KhachLapPhi = { id: 'KH001', thue_vat: 'vat_8', trang_thai: 'dang_hop_tac' };

function boi_canh(chu_ky = 'thang', dich_vu_khach: DichVuKhach[] = []): BoiCanhTinhPhi {
  return {
    gia_dich_vu: [
      {
        ma_dv: 'KT01',
        ten_dv: 'Kế toán thuế',
        cach_tinh_phi: 'co_dinh',
        nhom_dv: 'ke_toan',
        chu_ky_thu: chu_ky,
        don_gia: 1_000_000,
        kich_hoat: true,
      },
    ],
    bac_thang: [],
    hoa_don_thang: [],
    dich_vu_khach,
    cau_hinh: { han_thanh_toan_ngay: 10 },
  };
}

function dv(p: Partial<DichVuKhach> = {}): DichVuKhach {
  return {
    id: 'DVK00001',
    khach_hang_id: 'KH001',
    ma_dv: 'KT01',
    trang_thai: 'dang_dung',
    tu_ngay: '2020-01-01',
    ...p,
  };
}

describe('lap_cong_no_thang: lý do bỏ qua', () => {
  const chay = (p: {
    khach?: KhachLapPhi[];
    dich_vu?: DichVuKhach[];
    da_co?: { khach_hang_id: string; ma_dv?: string | null; ky: string; kh_dich_vu_id?: string }[];
    chu_ky?: string;
    thang?: string;
    chi_khach?: string | null;
  }) => {
    const dich_vu = p.dich_vu ?? [dv()];
    return lap_cong_no_thang({
      thang: (p.thang ?? '2026-09') as `${number}-${number}`,
      khach: p.khach ?? [KHACH],
      dich_vu_khach: dich_vu,
      cong_no_da_co: p.da_co ?? [],
      boi_canh: boi_canh(p.chu_ky, dich_vu),
      ngay_le: KHONG_LE,
      chi_khach_hang_id: p.chi_khach ?? null,
    });
  };

  it('kỳ tháng sai định dạng thì ném', () => {
    expect(() => chay({ thang: '2026-9' })).toThrow(RangeError);
  });

  it('một dòng hợp lệ tạo đúng một dòng công nợ', () => {
    const ra = chay({});
    expect(ra.dong).toHaveLength(1);
    expect(ra.dong[0]).toMatchObject({
      ky: '2026-09',
      loai_ky: 'thang',
      ngay_dau_ky: '2026-09-01',
      tong_tien: 1_080_000,
      con_lai: 1_080_000,
      han_tt: '2026-10-12',
      trang_thai: 'chua_thu',
      quy_thu: null,
    });
    expect(ra.tong_tien).toBe(1_080_000);
    expect(ra.dich_vu_ket_thuc).toEqual([]);
  });

  it.each([
    ['khach_khong_ton_tai', { khach: [] }],
    ['khach_ngung', { khach: [{ ...KHACH, trang_thai: 'ngung' }] }],
    ['khach_da_thanh_ly', { khach: [{ ...KHACH, trang_thai: 'da_thanh_ly' }] }],
    [
      'khach_tam_ngung_no',
      { khach: [{ ...KHACH, trang_thai: 'tam_dung', tam_ngung_no: '2026-08-01' }] },
    ],
    ['dich_vu_tam_dung', { dich_vu: [dv({ trang_thai: 'tam_dung' })] }],
    ['dich_vu_ket_thuc', { dich_vu: [dv({ trang_thai: 'ket_thuc', den_ngay: null })] }],
    ['ngoai_hieu_luc', { dich_vu: [dv({ tu_ngay: '2026-10-01' })] }],
    ['ngoai_hieu_luc', { dich_vu: [dv({ den_ngay: '2026-08-31' })] }],
    ['chu_ky_khong_lap', { chu_ky: 'quy', thang: '2026-08' }],
    ['chu_ky_khong_lap', { chu_ky: 'goi' }],
    ['da_co_dong_cung_khoa', { da_co: [{ khach_hang_id: 'KH001', ma_dv: 'KT01', ky: '2026-09' }] }],
    [
      'mot_lan_da_lap',
      {
        chu_ky: 'mot_lan',
        da_co: [
          { khach_hang_id: 'KH001', ma_dv: 'KT01', ky: '2026-08', kh_dich_vu_id: 'DVK00001' },
        ],
      },
    ],
  ])('bỏ qua với lý do %s', (ly_do, p) => {
    const ra = chay(p as Parameters<typeof chay>[0]);
    expect(ra.dong).toEqual([]);
    expect(ra.bo_qua.map((x) => x.ly_do)).toContain(ly_do);
  });

  it('Q17: khách Tạm dừng không có ngày tạm ngừng nợ vẫn bị lập phí', () => {
    expect(chay({ khach: [{ ...KHACH, trang_thai: 'tam_dung' }] }).dong).toHaveLength(1);
    // Ngày tạm ngừng sau đầu tháng cũng vẫn lập.
    expect(
      chay({ khach: [{ ...KHACH, trang_thai: 'tam_dung', tam_ngung_no: '2026-09-15' }] }).dong,
    ).toHaveLength(1);
  });

  it('dịch vụ 1 lần được đóng lại sau khi lập', () => {
    const ra = chay({ chu_ky: 'mot_lan' });
    expect(ra.dich_vu_ket_thuc).toEqual([{ id: 'DVK00001', den_ngay: '2026-09-30' }]);
    const co_han = chay({ chu_ky: 'mot_lan', dich_vu: [dv({ den_ngay: '2026-09-20' })] });
    expect(co_han.dich_vu_ket_thuc).toEqual([{ id: 'DVK00001', den_ngay: '2026-09-20' }]);
  });

  // `pEnd = ymd_(y, m, 31)` của hệ cũ kẹp về ngày cuối tháng thật; giá trị này được ghi vào
  // cột `date` nên không được là ngày không tồn tại.
  it('ngày đóng dịch vụ 1 lần là ngày cuối tháng thật, kể cả tháng ngắn', () => {
    for (const [thang, cuoi] of [
      ['2026-02', '2026-02-28'],
      ['2024-02', '2024-02-29'],
      ['2026-04', '2026-04-30'],
      ['2026-12', '2026-12-31'],
    ] as const) {
      const ra = chay({ chu_ky: 'mot_lan', thang });
      expect(ra.dich_vu_ket_thuc, thang).toEqual([{ id: 'DVK00001', den_ngay: cuoi }]);
    }
  });

  it('dịch vụ Kết thúc còn den_ngay trong tháng vẫn được lập', () => {
    expect(
      chay({ dich_vu: [dv({ trang_thai: 'ket_thuc', den_ngay: '2026-09-20' })] }).dong,
    ).toHaveLength(1);
  });

  it('chu kỳ quý và năm lập ở tháng cuối kỳ', () => {
    expect(chay({ chu_ky: 'quy', thang: '2026-09' }).dong[0]!.ky).toBe('2026-Q3');
    expect(chay({ chu_ky: 'nam', thang: '2026-12' }).dong[0]!.ky).toBe('2026');
    expect(chay({ chu_ky: 'nam', thang: '2026-09' }).dong).toEqual([]);
  });

  it('khách thu theo quý: hạn riêng và nhãn quý', () => {
    const ra = chay({ dich_vu: [dv({ ky_thu_phi: 'quy' })] });
    expect(ra.dong[0]).toMatchObject({ quy_thu: '2026-Q3', han_tt: '2026-10-12' });
  });

  it('chỉ lập cho một khách khi truyền chi_khach_hang_id', () => {
    const ra = chay({
      khach: [KHACH, { ...KHACH, id: 'KH002' }],
      dich_vu: [dv(), dv({ id: 'DVK00002', khach_hang_id: 'KH002' })],
      chi_khach: 'KH002',
    });
    expect(ra.dong.map((x) => x.khach_hang_id)).toEqual(['KH002']);
    expect(ra.bo_qua).toEqual([]);
  });

  it('dịch vụ không có trong danh mục coi như chu kỳ tháng', () => {
    const dich_vu = [dv({ ma_dv: 'XX99' })];
    const ra = lap_cong_no_thang({
      thang: '2026-09',
      khach: [KHACH],
      dich_vu_khach: dich_vu,
      cong_no_da_co: [],
      boi_canh: boi_canh('thang', dich_vu),
      ngay_le: KHONG_LE,
    });
    expect(ra.dong).toHaveLength(1);
    expect(ra.dong[0]!.tong_tien).toBe(0);
  });
});

describe('tinh_lai_cong_no', () => {
  const dich_vu = [dv()];
  const chung = {
    khach: KHACH,
    dich_vu_khach: dich_vu,
    boi_canh: boi_canh('thang', dich_vu),
    ngay_le: KHONG_LE,
  };

  it('tính lại dòng chưa thu của kỳ tháng, kỳ quý và kỳ năm liên quan', () => {
    const ra = tinh_lai_cong_no({
      ...chung,
      ky: '2026-12',
      cong_no: [
        { id: 'CN1', khach_hang_id: 'KH001', ky: '2026-12', ma_dv: 'KT01', da_thu: 0, trang_thai: 'chua_thu' }, // prettier-ignore
        { id: 'CN2', khach_hang_id: 'KH001', ky: '2026-Q4', ma_dv: 'KT01', da_thu: 0, trang_thai: 'chua_thu' }, // prettier-ignore
        { id: 'CN3', khach_hang_id: 'KH001', ky: '2026', ma_dv: 'KT01', da_thu: 0, trang_thai: 'chua_thu' }, // prettier-ignore
        { id: 'CN4', khach_hang_id: 'KH001', ky: '2026-11', ma_dv: 'KT01', da_thu: 0, trang_thai: 'chua_thu' }, // prettier-ignore
      ],
    });
    expect(ra.map((x) => x.id)).toEqual(['CN1', 'CN2', 'CN3']);
  });

  it('kỳ quý chỉ kéo theo chính nó', () => {
    const ra = tinh_lai_cong_no({
      ...chung,
      ky: '2026-Q3',
      cong_no: [
        { id: 'CN1', khach_hang_id: 'KH001', ky: '2026-Q3', ma_dv: 'KT01', da_thu: 0, trang_thai: 'chua_thu' }, // prettier-ignore
        { id: 'CN2', khach_hang_id: 'KH001', ky: '2026-09', ma_dv: 'KT01', da_thu: 0, trang_thai: 'chua_thu' }, // prettier-ignore
      ],
    });
    expect(ra.map((x) => x.id)).toEqual(['CN1']);
  });

  it('bỏ dòng đã thu, dòng khách khác và dòng không tìm được dịch vụ', () => {
    const ra = tinh_lai_cong_no({
      ...chung,
      ky: '2026-09',
      cong_no: [
        { id: 'CN1', khach_hang_id: 'KH001', ky: '2026-09', ma_dv: 'KT01', da_thu: 0, trang_thai: 'da_thu' }, // prettier-ignore
        { id: 'CN2', khach_hang_id: 'KH002', ky: '2026-09', ma_dv: 'KT01', da_thu: 0, trang_thai: 'chua_thu' }, // prettier-ignore
        { id: 'CN3', khach_hang_id: 'KH001', ky: '2026-09', ma_dv: 'XX99', da_thu: 0, trang_thai: 'chua_thu' }, // prettier-ignore
      ],
    });
    expect(ra).toEqual([]);
  });

  it('tìm dịch vụ theo kh_dich_vu_id trước, rồi theo mã dịch vụ', () => {
    const hai = [dv(), dv({ id: 'DVK00002', muc_phi_rieng: 2_000_000 })];
    const ra = tinh_lai_cong_no({
      ...chung,
      dich_vu_khach: hai,
      boi_canh: boi_canh('thang', hai),
      ky: '2026-09',
      cong_no: [
        { id: 'CN1', khach_hang_id: 'KH001', ky: '2026-09', kh_dich_vu_id: 'DVK00002', da_thu: 0, trang_thai: 'chua_thu' }, // prettier-ignore
      ],
    });
    expect(ra[0]!.tong_tien).toBe(2_160_000);
  });

  it('con_lai âm khi phí mới nhỏ hơn số đã thu (Q9)', () => {
    const ra = tinh_lai_cong_no({
      ...chung,
      ky: '2026-09',
      cong_no: [
        { id: 'CN1', khach_hang_id: 'KH001', ky: '2026-09', ma_dv: 'KT01', da_thu: 2_000_000, giam_tru: 0, trang_thai: 'thu_mot_phan' }, // prettier-ignore
      ],
    });
    expect(ra[0]).toMatchObject({ tong_tien: 1_080_000, con_lai: -920_000, trang_thai: 'da_thu' });
  });

  it('dòng thu theo quý chưa thu đồng nào thì đặt lại hạn; đã thu thì giữ hạn cũ', () => {
    const quy = [dv({ ky_thu_phi: 'quy' })];
    const goi = (da_thu: number) =>
      tinh_lai_cong_no({
        ...chung,
        dich_vu_khach: quy,
        boi_canh: boi_canh('thang', quy),
        ky: '2026-09',
        cong_no: [
          { id: 'CN1', khach_hang_id: 'KH001', ky: '2026-09', ma_dv: 'KT01', da_thu, trang_thai: 'chua_thu' }, // prettier-ignore
        ],
      })[0]!;
    expect(goi(0).han_tt).toBe('2026-10-12');
    expect(goi(100_000).han_tt).toBeUndefined();
    expect(goi(0).quy_thu).toBe('2026-Q3');
  });
});
