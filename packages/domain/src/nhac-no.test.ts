import { describe, expect, it } from 'vitest';
import {
  CAU_HINH_NHAC_NO_MAC_DINH,
  EMAIL_DU_TRU,
  chon_moc_nhac,
  doc_cau_hinh_nhac_no,
  han_hieu_luc,
  khoan_qua_han,
  type CongNoQuaHan,
  type KhoanQuaHan,
} from './nhac-no.js';

describe('doc_cau_hinh_nhac_no', () => {
  it('trống, JSON sai, kiểu lạ → mặc định (bat = tắt theo Q14)', () => {
    for (const x of ['', '  ', '{', '"chuỗi"', null, undefined, 7]) {
      expect(doc_cau_hinh_nhac_no(x), String(x)).toEqual(CAU_HINH_NHAC_NO_MAC_DINH);
    }
    expect(CAU_HINH_NHAC_NO_MAC_DINH.bat).toBe(false);
  });

  it('đọc chuỗi JSON của hệ cũ', () => {
    expect(
      doc_cau_hinh_nhac_no(
        '{"bat":"Có","moc":"30,7,15,7","hanDon":20,"kemQR":"Không","toiDaThang":2}',
      ),
    ).toEqual({ bat: true, moc: [7, 15, 30], han_don: 20, kem_qr: false, toi_da_thang: 2 });
  });

  it('nhận object, mảng mốc, khóa snake_case và giá trị boolean', () => {
    const c = doc_cau_hinh_nhac_no({
      bat: true,
      moc: [10, 20],
      han_don: 5,
      kem_qr: false,
      toi_da_thang: 1,
    });
    expect(c).toEqual({ bat: true, moc: [10, 20], han_don: 5, kem_qr: false, toi_da_thang: 1 });
  });

  it('mốc rỗng hoặc toàn giá trị xấu → mốc mặc định', () => {
    expect(doc_cau_hinh_nhac_no('{"moc":"rác,-1,0"}').moc).toEqual([7, 15, 30]);
    expect(doc_cau_hinh_nhac_no('{"moc":[]}').moc).toEqual([7, 15, 30]);
  });

  it('ô Có/Không nhận cả true/false, "1"/"0"; chuỗi lạ giữ mặc định', () => {
    expect(doc_cau_hinh_nhac_no('{"bat":true}').bat).toBe(true);
    expect(doc_cau_hinh_nhac_no('{"bat":"1"}').bat).toBe(true);
    expect(doc_cau_hinh_nhac_no('{"kemQR":"0"}').kem_qr).toBe(false);
    expect(doc_cau_hinh_nhac_no('{"kemQR":false}').kem_qr).toBe(false);
    expect(doc_cau_hinh_nhac_no('{"bat":"đôi khi"}').bat).toBe(false);
    expect(doc_cau_hinh_nhac_no('{"hanDon":"rác"}').han_don).toBe(15);
  });
});

describe('han_hieu_luc', () => {
  it('lấy hạn gia hạn khi muộn hơn hạn thường', () => {
    expect(han_hieu_luc({ han_tt: '2026-10-12', han_gia_han: '2026-12-20' })).toBe('2026-12-20');
    expect(han_hieu_luc({ han_tt: '2026-10-12', han_gia_han: '2026-09-01' })).toBe('2026-10-12');
    expect(han_hieu_luc({ han_tt: '2026-10-12', han_gia_han: '' })).toBe('2026-10-12');
    expect(han_hieu_luc({ han_tt: '', han_gia_han: '2026-12-20' })).toBe('2026-12-20');
    expect(han_hieu_luc({})).toBe('');
  });
});

function cn(p: Partial<CongNoQuaHan> & { id: string }): CongNoQuaHan {
  return {
    ma: p.id,
    khach_hang_id: 'KH001',
    con_lai: 1_000_000,
    han_tt: '2026-10-12',
    trang_thai: 'chua_thu',
    ...p,
  };
}

describe('khoan_qua_han', () => {
  const hom_nay = '2026-12-08';

  it('sắp theo số ngày trễ giảm dần, bỏ khoản trong hạn', () => {
    const ra = khoan_qua_han({
      cong_no: [
        cn({ id: 'CN1', han_tt: '2026-11-10' }),
        cn({ id: 'CN2', han_tt: '2026-10-12' }),
        cn({ id: 'CN3', han_tt: '2027-01-01' }),
      ],
      hom_nay,
    });
    expect(ra.map((x) => x.ma)).toEqual(['CN2', 'CN1']);
    expect(ra[0]!.so_ngay_tre).toBe(57);
  });

  it('cùng số ngày trễ thì theo mã để ổn định', () => {
    const ra = khoan_qua_han({
      cong_no: [cn({ id: 'CN9' }), cn({ id: 'CN1' })],
      hom_nay,
    });
    expect(ra.map((x) => x.ma)).toEqual(['CN1', 'CN9']);
  });

  it('bỏ dòng chờ số liệu, con_lai ≤ 0, không có hạn', () => {
    const ra = khoan_qua_han({
      cong_no: [
        cn({ id: 'CN1', trang_thai: 'cho_so_lieu' }),
        cn({ id: 'CN2', con_lai: 0 }),
        cn({ id: 'CN3', han_tt: null }),
      ],
      hom_nay,
    });
    expect(ra).toEqual([]);
  });

  it('đánh dấu khoản đã gia hạn', () => {
    const ra = khoan_qua_han({
      cong_no: [cn({ id: 'CN1', han_gia_han: '2026-11-01' })],
      hom_nay,
    });
    expect(ra[0]).toMatchObject({ han: '2026-11-01', da_gia_han: true });
  });

  it('lọc theo khách hàng', () => {
    const ra = khoan_qua_han({
      cong_no: [cn({ id: 'CN1' }), cn({ id: 'CN2', khach_hang_id: 'KH002' })],
      hom_nay,
      khach_hang_id: 'KH001',
    });
    expect(ra.map((x) => x.ma)).toEqual(['CN1']);
  });

  it('đơn hàng quá hạn sau ngày giao + han_don ngày', () => {
    const don = {
      id: 'DH1',
      ma: 'DH1',
      khach_hang_id: 'KH001',
      ngay_giao: '2026-10-01',
      ngay_dang_ky: '2026-08-01',
      con_lai: 2_000_000,
    };
    const ra = khoan_qua_han({ cong_no: [], don_hang: [don], hom_nay });
    expect(ra[0]).toMatchObject({ loai: 'don_hang', han: '2026-10-16', da_gia_han: false });

    // Không ngày giao thì dùng ngày đăng ký; không có ngày nào thì bỏ.
    expect(
      khoan_qua_han({ cong_no: [], don_hang: [{ ...don, ngay_giao: null }], hom_nay })[0]!.han,
    ).toBe('2026-08-16');
    expect(
      khoan_qua_han({
        cong_no: [],
        don_hang: [{ ...don, ngay_giao: null, ngay_dang_ky: null }],
        hom_nay,
      }),
    ).toEqual([]);
    // Đơn hủy, đơn đã thu đủ, đơn chưa tới hạn: bỏ.
    expect(khoan_qua_han({ cong_no: [], don_hang: [{ ...don, da_huy: true }], hom_nay })).toEqual(
      [],
    );
    expect(khoan_qua_han({ cong_no: [], don_hang: [{ ...don, con_lai: 0 }], hom_nay })).toEqual([]);
    expect(
      khoan_qua_han({ cong_no: [], don_hang: [{ ...don, ngay_giao: '2026-12-01' }], hom_nay }),
    ).toEqual([]);
    expect(
      khoan_qua_han({
        cong_no: [],
        don_hang: [{ ...don, khach_hang_id: 'KH002' }],
        hom_nay,
        khach_hang_id: 'KH001',
      }),
    ).toEqual([]);
  });
});

describe('chon_moc_nhac', () => {
  const hom_nay = '2026-12-08';
  const bat = { ...CAU_HINH_NHAC_NO_MAC_DINH, bat: true };
  const khoan = (tre: number, con = 1_800_000): KhoanQuaHan => ({
    loai: 'cong_no',
    id: 'CN1',
    ma: 'CN1',
    khach_hang_id: 'KH001',
    han: '2026-10-10',
    con_lai: con,
    so_ngay_tre: tre,
    da_gia_han: false,
  });
  const khach = [{ id: 'KH001', email: 'a@vi-du.invalid' }];

  it('cấu hình tắt: không gửi gì, mọi khách vào danh sách bỏ qua', () => {
    const ra = chon_moc_nhac({ khach, khoan: [khoan(57)], da_gui: [], hom_nay });
    expect(ra.gui).toEqual([]);
    expect(ra.bo_qua).toEqual([{ khach_hang_id: 'KH001', ly_do: 'tat_cau_hinh' }]);
  });

  it('chọn mốc lớn nhất ≤ số ngày trễ', () => {
    const ra = chon_moc_nhac({
      khach,
      khoan: [khoan(57)],
      da_gui: [],
      hom_nay,
      cau_hinh: bat,
    });
    expect(ra.gui).toEqual([
      {
        khach_hang_id: 'KH001',
        moc: 30,
        so_ngay_tre: 57,
        tong_no: 1_800_000,
        so_khoan: 1,
        han_som_nhat: '2026-10-10',
      },
    ]);
  });

  it('bỏ qua: chưa tới mốc, khách ngừng, không email, không có khoản', () => {
    const goi = (
      k: { id: string; email?: string | null; trang_thai?: string | null }[],
      ds: KhoanQuaHan[],
    ) =>
      chon_moc_nhac({ khach: k, khoan: ds, da_gui: [], hom_nay, cau_hinh: bat }).bo_qua[0]!.ly_do;
    expect(goi(khach, [khoan(4)])).toBe('chua_toi_moc');
    expect(goi([{ id: 'KH001', email: 'a@b.invalid', trang_thai: 'ngung' }], [khoan(57)])).toBe(
      'khach_ngung',
    );
    expect(goi([{ id: 'KH001', email: '' }], [khoan(57)])).toBe('khong_co_email');
    expect(goi(khach, [])).toBe('khong_co_khoan_qua_han');
  });

  it('đã gửi mốc ≥ mốc này từ ngày hạn trở đi thì bỏ; mốc nhỏ hơn thì vẫn gửi', () => {
    const da = (moc: number, ngay: string) => [
      { khach_hang_id: 'KH001', tu_dong: true, moc, ngay },
    ];
    const ly_do = (moc: number, ngay: string) =>
      chon_moc_nhac({ khach, khoan: [khoan(57)], da_gui: da(moc, ngay), hom_nay, cau_hinh: bat });
    expect(ly_do(30, '2026-11-10').gui).toEqual([]);
    expect(ly_do(30, '2026-11-10').bo_qua[0]!.ly_do).toBe('da_gui_moc_nay');
    expect(ly_do(7, '2026-10-20').gui).toHaveLength(1);
    // Thư gửi trước ngày hạn (đợt nợ trước) không tính.
    expect(ly_do(30, '2026-09-01').gui).toHaveLength(1);
  });

  it('thư tay không tính vào quy tắc mốc nhưng tính vào số thư tháng', () => {
    const ra = chon_moc_nhac({
      khach,
      khoan: [khoan(57)],
      da_gui: [{ khach_hang_id: 'KH001', tu_dong: false, moc: 30, ngay: '2026-12-01' }],
      hom_nay,
      cau_hinh: bat,
    });
    expect(ra.gui).toHaveLength(1);
  });

  it('đủ số thư tự động trong tháng thì bỏ', () => {
    const da_gui = [1, 2].map((i) => ({
      khach_hang_id: 'KH001',
      tu_dong: true,
      moc: 7,
      ngay: `2026-12-0${i}`,
    }));
    const ra = chon_moc_nhac({
      khach,
      khoan: [khoan(57)],
      da_gui,
      hom_nay,
      cau_hinh: { ...bat, toi_da_thang: 2 },
    });
    expect(ra.bo_qua[0]!.ly_do).toBe('vuot_toi_da_thang');
  });

  it('hết quota email thì bỏ, còn nhiều thì gửi', () => {
    const goi = (quota: number | null) =>
      chon_moc_nhac({
        khach,
        khoan: [khoan(57)],
        da_gui: [],
        hom_nay,
        cau_hinh: bat,
        quota_email: quota,
      });
    expect(goi(EMAIL_DU_TRU).bo_qua[0]!.ly_do).toBe('het_quota_email');
    expect(goi(EMAIL_DU_TRU + 1).gui).toHaveLength(1);
    expect(goi(null).gui).toHaveLength(1);
  });

  it('nhiều khoản: tổng nợ, số khoản và hạn sớm nhất', () => {
    const ra = chon_moc_nhac({
      khach,
      khoan: [
        { ...khoan(57, 1_000_000), id: 'CN1', ma: 'CN1', han: '2026-10-10' },
        { ...khoan(28, 800_000), id: 'CN2', ma: 'CN2', han: '2026-11-10' },
      ],
      da_gui: [],
      hom_nay,
      cau_hinh: bat,
    });
    expect(ra.gui[0]).toMatchObject({
      moc: 30,
      so_ngay_tre: 57,
      tong_no: 1_800_000,
      so_khoan: 2,
      han_som_nhat: '2026-10-10',
    });
  });
});
