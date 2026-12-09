import { describe, expect, it } from 'vitest';
import { doc_ngay_le } from './lich-lam-viec.js';
import { LoiNghiepVu } from './loi.js';
import type { CongNoQuaHan } from './nhac-no.js';
import {
  CAU_HINH_RUI_RO_MAC_DINH,
  cong_ngay_lam_viec,
  de_nghi_gia_han,
  doc_cau_hinh_rui_ro,
  han_buoc_rui_ro,
  quet_rui_ro,
  so_thang_tron,
  truong_nhom_phu_trach,
  type KhoanGiaHan,
} from './rui-ro-no.js';

const KHONG_LE = doc_ngay_le([]);

describe('doc_cau_hinh_rui_ro', () => {
  it('trống, JSON sai, kiểu lạ → mặc định (bat = tắt theo Q16)', () => {
    for (const x of ['', '   ', '{', 'null', null, undefined, 42]) {
      expect(doc_cau_hinh_rui_ro(x), String(x)).toEqual(CAU_HINH_RUI_RO_MAC_DINH);
    }
    expect(CAU_HINH_RUI_RO_MAC_DINH.bat).toBe(false);
  });

  it('đọc "Có"/"Không" của hệ cũ và khóa camelCase', () => {
    const c = doc_cau_hinh_rui_ro(
      '{"bat":"Có","m1":2,"m2":5,"m3":9,"nguong":300000,"han1":3,"hanTB2":20,"guiTB":"Không","taoViec":"Không","loHen":3,"nguongGD":5000000,"ngayGD":45,"toiDaLan":1}',
    );
    expect(c).toMatchObject({
      bat: true,
      m1: 2,
      m2: 5,
      m3: 9,
      nguong: 300_000,
      han1: 3,
      han_tb2: 20,
      gui_tb: false,
      tao_viec: false,
      lo_hen: 3,
      nguong_gd: 5_000_000,
      ngay_gd: 45,
      toi_da_lan: 1,
    });
  });

  it('nhận object, khóa snake_case và giá trị boolean', () => {
    const c = doc_cau_hinh_rui_ro({ bat: true, han_tb2: 7, gui_tb: false, han2: 0 });
    expect(c.bat).toBe(true);
    expect(c.han_tb2).toBe(7);
    expect(c.gui_tb).toBe(false);
    // Giá trị ≤ 0 hoặc không đọc được rơi về mặc định.
    expect(c.han2).toBe(CAU_HINH_RUI_RO_MAC_DINH.han2);
  });

  it('chuỗi lạ ở ô Có/Không giữ mặc định', () => {
    expect(doc_cau_hinh_rui_ro('{"bat":"có thể"}').bat).toBe(false);
    expect(doc_cau_hinh_rui_ro('{"guiTB":"1"}').gui_tb).toBe(true);
    expect(doc_cau_hinh_rui_ro('{"guiTB":"0"}').gui_tb).toBe(false);
  });
});

describe('so_thang_tron', () => {
  it('trừ 1 khi ngày của "den" nhỏ hơn ngày của "tu"', () => {
    expect(so_thang_tron('2026-01-15', '2026-07-14')).toBe(5);
    expect(so_thang_tron('2026-01-15', '2026-07-15')).toBe(6);
    expect(so_thang_tron('2026-01-31', '2026-02-28')).toBe(0);
    expect(so_thang_tron('2025-11-10', '2026-12-10')).toBe(13);
  });

  it('khoảng âm → 0', () => {
    expect(so_thang_tron('2026-12-08', '2026-01-01')).toBe(0);
  });
});

describe('cong_ngay_lam_viec và han_buoc_rui_ro', () => {
  it('bỏ cuối tuần và ngày lễ', () => {
    const le = doc_ngay_le(['2026-12-10']);
    expect(cong_ngay_lam_viec('2026-12-08', 7, le)).toBe('2026-12-18');
    expect(cong_ngay_lam_viec('2026-12-08', 15, le)).toBe('2026-12-30');
  });

  it('số ngày ≤ 0 → chính ngày đó', () => {
    expect(cong_ngay_lam_viec('2026-12-08', 0, KHONG_LE)).toBe('2026-12-08');
    expect(cong_ngay_lam_viec('2026-12-08', -3, KHONG_LE)).toBe('2026-12-08');
  });

  it('hạn bước theo mức', () => {
    expect(han_buoc_rui_ro(1, '2026-12-08', KHONG_LE)).toBe('2026-12-17');
    expect(han_buoc_rui_ro(2, '2026-12-08', KHONG_LE)).toBe('2026-12-29');
    expect(han_buoc_rui_ro(3, '2026-12-08', KHONG_LE)).toBe('2026-12-17');
    expect(
      han_buoc_rui_ro(1, '2026-12-08', KHONG_LE, { ...CAU_HINH_RUI_RO_MAC_DINH, han1: 1 }),
    ).toBe('2026-12-09');
  });
});

function cn(p: Partial<CongNoQuaHan> & { id: string }): CongNoQuaHan {
  return {
    ma: p.id,
    khach_hang_id: 'KH001',
    con_lai: 1_000_000,
    han_tt: '2026-06-08',
    trang_thai: 'chua_thu',
    ...p,
  };
}

describe('quet_rui_ro', () => {
  const hom_nay = '2026-12-08';
  const bat = { ...CAU_HINH_RUI_RO_MAC_DINH, bat: true };

  it('dưới ngưỡng thì bỏ khách', () => {
    const ra = quet_rui_ro({ cong_no: [cn({ id: 'CN1', con_lai: 499_999 })], hom_nay, cau_hinh: bat }); // prettier-ignore
    expect(ra.size).toBe(0);
  });

  it('bỏ dòng chờ số liệu, con_lai ≤ 0 và dòng chưa tới hạn', () => {
    const ra = quet_rui_ro({
      cong_no: [
        cn({ id: 'CN1', trang_thai: 'cho_so_lieu' }),
        cn({ id: 'CN2', con_lai: 0 }),
        cn({ id: 'CN3', han_tt: '2027-01-01' }),
        cn({ id: 'CN4', han_tt: null }),
      ],
      hom_nay,
      cau_hinh: bat,
    });
    expect(ra.size).toBe(0);
  });

  it('hạn gia hạn muộn hơn đẩy khoản ra khỏi diện quá hạn', () => {
    const ra = quet_rui_ro({
      cong_no: [cn({ id: 'CN1', han_gia_han: '2027-01-05' })],
      hom_nay,
      cau_hinh: bat,
    });
    expect(ra.size).toBe(0);
  });

  it('mức theo số tháng và lỡ hẹn đẩy mức 1 lên 2', () => {
    const mot_muc = (han: string) =>
      quet_rui_ro({ cong_no: [cn({ id: 'CN1', han_tt: han })], hom_nay, cau_hinh: bat }).get(
        'KH001',
      )!.muc;
    expect(mot_muc('2026-11-08')).toBe(0);
    expect(mot_muc('2026-08-08')).toBe(1);
    expect(mot_muc('2026-06-08')).toBe(2);
    expect(mot_muc('2025-12-08')).toBe(3);

    const voi_hen = (hen: (string | null)[]) =>
      quet_rui_ro({
        cong_no: [cn({ id: 'CN1', han_tt: '2026-08-08' })],
        hen_tra: hen.map((h) => ({ khach_hang_id: 'KH001', hen_tra: h })),
        hom_nay,
        cau_hinh: bat,
      }).get('KH001')!;
    expect(voi_hen(['2026-09-01']).muc).toBe(1);
    expect(voi_hen(['2026-09-01', '2026-09-01']).lo_hen).toBe(1);
    expect(voi_hen(['2026-09-01', '2026-10-01']).muc).toBe(2);
    // Hẹn trước hạn sớm nhất hoặc sau hôm nay không tính là lỡ hẹn.
    expect(voi_hen(['2026-01-01', '2027-01-01', null]).lo_hen).toBe(0);
  });

  it('gom nhiều khoản: tổng, số khoản, nợ sớm nhất', () => {
    const ho_so = quet_rui_ro({
      cong_no: [
        cn({ id: 'CN1', han_tt: '2026-09-08', con_lai: 300_000 }),
        cn({ id: 'CN2', han_tt: '2026-07-08', con_lai: 400_000 }),
      ],
      hom_nay,
      cau_hinh: bat,
    }).get('KH001')!;
    expect(ho_so).toMatchObject({
      tong_no: 700_000,
      so_khoan: 2,
      no_som_nhat: '2026-07-08',
      so_thang: 5,
      muc: 1,
    });
  });

  it('dùng cấu hình mặc định khi không truyền', () => {
    expect(quet_rui_ro({ cong_no: [cn({ id: 'CN1' })], hom_nay }).size).toBe(1);
  });
});

describe('truong_nhom_phu_trach', () => {
  const nguoi_dung = [
    { id: 'ND002', quan_ly_id: 'ND003' },
    { id: 'ND003', quan_ly_id: 'ND009' },
  ];

  it('ưu tiên trưởng nhóm của khách', () => {
    expect(
      truong_nhom_phu_trach({ id: 'KH001', truong_nhom_id: 'ND005', nv_phu_trach_id: 'ND002' }, 'ND002', nguoi_dung), // prettier-ignore
    ).toBe('ND005');
  });

  it('không có thì lấy quản lý trực tiếp của NV phụ trách', () => {
    expect(
      truong_nhom_phu_trach({ id: 'KH001', nv_phu_trach_id: 'ND002' }, 'ND001', nguoi_dung),
    ).toBe('ND003');
  });

  it('người đề nghị chính là ứng viên thì lên một cấp', () => {
    expect(
      truong_nhom_phu_trach({ id: 'KH001', nv_phu_trach_id: 'ND002' }, 'ND003', nguoi_dung),
    ).toBe('ND009');
  });

  it('không có NV phụ trách và không có cây → null', () => {
    expect(truong_nhom_phu_trach({ id: 'KH001' }, 'ND002', [])).toBeNull();
    expect(
      truong_nhom_phu_trach({ id: 'KH001', nv_phu_trach_id: 'ND002' }, 'ND002', []),
    ).toBeNull();
  });
});

describe('de_nghi_gia_han', () => {
  const khach = { id: 'KH001', truong_nhom_id: 'ND003', nv_phu_trach_id: 'ND002' };
  const khoan = (p: Partial<KhoanGiaHan> = {}): KhoanGiaHan => ({
    id: 'CN1',
    ma: 'CN1',
    khach_hang_id: 'KH001',
    con_lai: 1_000_000,
    han_tt: '2026-11-10',
    gia_han_lan: 0,
    ...p,
  });
  const chung = {
    khach,
    han_moi: '2026-12-31',
    thoa_thuan: 'Khách cam kết trả trước 31/12',
    nguoi_de_nghi_id: 'ND002',
    hom_nay: '2026-12-08',
    nguoi_dung: [{ id: 'ND002', quan_ly_id: 'ND003' }],
  };

  it('đúng ngưỡng và đúng số ngày kéo thì ở cấp Trưởng nhóm', () => {
    const ra = de_nghi_gia_han({ ...chung, khoan: [khoan({ con_lai: 10_000_000 })] });
    expect(ra).toMatchObject({
      cap_duyet: 'truong_nhom',
      so_tien: 10_000_000,
      lan: 1,
      han_cu: '2026-11-10',
      so_ngay_keo: 23,
      nguoi_duyet_du_kien: 'ND003',
    });
  });

  it('vượt ngưỡng tiền, vượt số ngày hoặc vượt số lần → Giám đốc', () => {
    expect(de_nghi_gia_han({ ...chung, khoan: [khoan({ con_lai: 10_000_001 })] }).cap_duyet).toBe(
      'giam_doc',
    );
    expect(de_nghi_gia_han({ ...chung, han_moi: '2027-03-01', khoan: [khoan()] }).cap_duyet).toBe(
      'giam_doc',
    );
    expect(de_nghi_gia_han({ ...chung, khoan: [khoan({ gia_han_lan: 2 })] }).cap_duyet).toBe(
      'giam_doc',
    );
  });

  it('không tìm được trưởng nhóm thì lên Giám đốc', () => {
    const ra = de_nghi_gia_han({
      ...chung,
      khach: { id: 'KH001' },
      nguoi_dung: [],
      khoan: [khoan()],
    });
    expect(ra.cap_duyet).toBe('giam_doc');
    expect(ra.nguoi_duyet_du_kien).toBeNull();
  });

  it('hạn cũ đã qua thì tính số ngày kéo từ hôm nay', () => {
    const ra = de_nghi_gia_han({ ...chung, khoan: [khoan({ han_tt: '2026-10-01' })] });
    expect(ra.so_ngay_keo).toBe(23);
  });

  it('không hạn cũ vẫn chấp nhận', () => {
    const ra = de_nghi_gia_han({ ...chung, khoan: [khoan({ han_tt: null })] });
    expect(ra.han_cu).toBe('');
  });

  it('từ chối các trường hợp không hợp lệ', () => {
    const nem = (p: Parameters<typeof de_nghi_gia_han>[0], ma: string) => {
      try {
        de_nghi_gia_han(p);
        throw new Error(`không ném: ${ma}`);
      } catch (e) {
        expect(e, ma).toBeInstanceOf(LoiNghiepVu);
        expect((e as LoiNghiepVu).ma, ma).toBe(ma);
      }
    };
    nem({ ...chung, khoan: [] }, 'chua_chon_cong_no');
    nem({ ...chung, khoan: [khoan({ khach_hang_id: 'KH002' })] }, 'khac_khach_hang');
    nem({ ...chung, khoan: [khoan({ con_lai: 0 })] }, 'khoan_da_thu_du');
    nem({ ...chung, khoan: [khoan()], dang_cho_duyet: new Set(['CN1']) }, 'dang_cho_duyet');
    nem({ ...chung, khoan: [khoan()], thoa_thuan: 'ngắn' }, 'thieu_thoa_thuan');
    nem({ ...chung, khoan: [khoan()], han_moi: '2026-11-01' }, 'han_moi_khong_hop_le');
    nem({ ...chung, khoan: [khoan()], han_moi: '2026-12-08' }, 'han_moi_khong_hop_le');
  });
});
