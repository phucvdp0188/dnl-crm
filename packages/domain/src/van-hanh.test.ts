import { describe, expect, it } from 'vitest';
import { co_hoi_khi_gan, co_hoi_theo_bao_gia, giai_doan_khi_gan_bao_gia } from './co-hoi.js';
import {
  kiem_buoc_truoc,
  kiem_hoan_thanh,
  lich_buoc_vua_mo,
  tach_checklist,
  tien_do_checklist,
  trang_thai_sau_tick,
} from './cong-viec.js';
import { kiem_hoan_thanh_du_an, sinh_viec_tu_mau, tien_do_du_an, type BuocMau } from './du-an.js';
import {
  den_ngay_mac_dinh,
  kiem_kich_hoat_hop_dong,
  loai_hop_dong_theo_dich_vu,
  so_hop_dong_ke_tiep,
  trang_thai_theo_han,
} from './hop-dong.js';
import {
  cong_thang,
  doc_ngay_le,
  ngay_hoan_thanh_du_kien,
  ngay_lam_viec_ke_tiep,
} from './lich-lam-viec.js';

const LE = doc_ngay_le(['2026-09-01', '2/9/2026', 'không phải ngày']);

describe('ngày làm việc (Db.js:nextWorkday_, Docs.js:tg_end_)', () => {
  it('đọc ngày lễ hai dạng, bỏ giá trị lạ', () => {
    expect([...LE]).toEqual(['2026-09-01', '2026-09-02']);
  });

  it('lùi sang ngày làm việc kế tiếp', () => {
    expect(ngay_lam_viec_ke_tiep('2026-08-31', LE)).toBe('2026-08-31');
    expect(ngay_lam_viec_ke_tiep('2026-09-01', LE)).toBe('2026-09-03');
    // 2026-11-28 là thứ Bảy.
    expect(ngay_lam_viec_ke_tiep('2026-11-28', LE)).toBe('2026-11-30');
  });

  it('cộng tháng kẹp cuối tháng', () => {
    expect(cong_thang('2026-01-31', 1)).toBe('2026-02-28');
    expect(cong_thang('2026-11-30', 3)).toBe('2027-02-28');
  });

  it('ngày hoàn thành theo ba đơn vị', () => {
    expect(ngay_hoan_thanh_du_kien('2026-11-28', 3, 'ngay', LE)).toBe('2026-11-30');
    expect(ngay_hoan_thanh_du_kien('2026-11-15', 1, 'thang', LE)).toBe('2026-12-14');
    expect(ngay_hoan_thanh_du_kien('2026-11-28', 3, 'ngay_lam_viec', LE)).toBe('2026-12-02');
    expect(ngay_hoan_thanh_du_kien('2026-11-27', 0, 'ngay_lam_viec', LE)).toBe('2026-11-27');
  });
});

describe('hợp đồng (Business.js:nextContractNo_, contract_refresh_)', () => {
  it('số kế tiếp trong năm, chung một bộ đếm cho hai ký hiệu', () => {
    const co = ['007/2026/HĐDV-DNL', '012/2026/HĐPL-DNL', '099/2025/HĐDV-DNL', null, 'tay'];
    expect(so_hop_dong_ke_tiep(co, 'dich_vu_ke_toan', '2026')).toBe('013/2026/HĐDV-DNL');
    expect(
      so_hop_dong_ke_tiep(co, 'dich_vu_phap_ly_dkkd', '2027', {
        phap_ly: 'PL',
        ten_viet_tat: 'AB',
      }),
    ).toBe('001/2027/PL-AB');
    expect(so_hop_dong_ke_tiep(['999/2026/X'], 'khac', '2026')).toBe('1000/2026/HĐDV-DNL');
  });

  it('loại theo nhóm dịch vụ và ngày kết thúc mặc định', () => {
    expect(loai_hop_dong_theo_dich_vu(['phap_ly', 'phap_ly'])).toBe('dich_vu_phap_ly_dkkd');
    expect(loai_hop_dong_theo_dich_vu(['phap_ly', 'thue'])).toBe('dich_vu_ke_toan');
    expect(loai_hop_dong_theo_dich_vu(['san_pham_so'])).toBe('khac');
    expect(loai_hop_dong_theo_dich_vu([])).toBe('khac');
    expect(den_ngay_mac_dinh('2026-01-01', 'dich_vu_ke_toan')).toBe('2026-12-31');
    expect(den_ngay_mac_dinh('2026-01-01', 'khac')).toBe('2026-03-02');
  });

  it('trạng thái theo hạn', () => {
    const hom_nay = '2026-11-28';
    expect(trang_thai_theo_han('hieu_luc', '2026-11-27', hom_nay)).toBe('het_han');
    expect(trang_thai_theo_han('hieu_luc', '2026-12-28', hom_nay)).toBe('sap_het_han');
    expect(trang_thai_theo_han('sap_het_han', '2027-06-01', hom_nay)).toBe('hieu_luc');
    expect(trang_thai_theo_han('hieu_luc', '2027-06-01', hom_nay)).toBeNull();
    expect(trang_thai_theo_han('nhap', '2020-01-01', hom_nay)).toBeNull();
    expect(trang_thai_theo_han('hieu_luc', null, hom_nay)).toBeNull();
  });

  it('kích hoạt: đủ dữ liệu thì qua, thiếu thì báo mọi lỗi', () => {
    const du = {
      trang_thai: 'nhap',
      co_khach: true,
      so_hd: '001/2026/HĐDV-DNL',
      trung_so: false,
      ngay_ky: '2026-11-28',
      tu_ngay: '2026-11-28',
      den_ngay: '2027-11-27',
      gia_tri: 0,
      hom_nay: '2026-11-28',
    };
    expect(() => kiem_kich_hoat_hop_dong(du)).not.toThrow();
    expect(() => kiem_kich_hoat_hop_dong({ ...du, trang_thai: 'hieu_luc' })).toThrow('Nháp');
    expect(() =>
      kiem_kich_hoat_hop_dong({
        ...du,
        co_khach: false,
        so_hd: ' ',
        ngay_ky: '2026-12-01',
        tu_ngay: '2027-01-01',
        den_ngay: '2026-12-31',
        gia_tri: null,
      }),
    ).toThrow(
      'chưa có khách hàng; chưa có số hợp đồng; ngày ký ở tương lai; từ ngày sau đến ngày; chưa có giá trị',
    );
    expect(() =>
      kiem_kich_hoat_hop_dong({ ...du, trung_so: true, ngay_ky: null, tu_ngay: null }),
    ).toThrow('bị trùng; chưa có ngày ký; chưa đủ');
    expect(() =>
      kiem_kich_hoat_hop_dong({ ...du, tu_ngay: '2025-01-01', den_ngay: '2025-12-31' }),
    ).toThrow('quá ngày');
  });
});

describe('công việc (Tasks.js, Workflow.js)', () => {
  const truoc = [{ code: 'CV000001', tieu_de: 'Soạn hồ sơ', trang_thai: 'dang_lam' }];

  it('bước chờ bị khóa đến khi bước trước đóng', () => {
    expect(() => kiem_buoc_truoc('dang_lam', truoc)).toThrow('CV000001');
    expect(() => kiem_buoc_truoc('huy', truoc)).not.toThrow();
    expect(() =>
      kiem_buoc_truoc('hoan_thanh', [{ ...truoc[0]!, trang_thai: 'huy' }]),
    ).not.toThrow();
  });

  it('checklist', () => {
    expect(tien_do_checklist([])).toBeNull();
    expect(tien_do_checklist([{ xong: true }, { xong: false }, { xong: false }])).toBe(33);
    expect(() => kiem_hoan_thanh([{ xong: false }])).toThrow('1 đầu mục');
    expect(() => kiem_hoan_thanh([{ xong: true }])).not.toThrow();
    expect(tach_checklist(['1. Nộp hồ sơ\n- Nhận kết quả', '', '• Bàn giao'])).toEqual([
      'Nộp hồ sơ',
      'Nhận kết quả',
      'Bàn giao',
    ]);
    expect(trang_thai_sau_tick('chua_bat_dau', true)).toBe('dang_lam');
    expect(trang_thai_sau_tick('chua_bat_dau', false)).toBeNull();
    expect(() => trang_thai_sau_tick('hoan_thanh', true)).toThrow('đã đóng');
  });

  it('lịch bước vừa mở không vượt hạn dự án', () => {
    const p = { hom_nay: '2026-11-27', ngay_le: LE };
    expect(lich_buoc_vua_mo({ ...p, so_ngay_buoc: null, han_du_an: null })).toEqual({
      bat_dau: '2026-11-27',
    });
    expect(lich_buoc_vua_mo({ ...p, so_ngay_buoc: 2, han_du_an: null }).han_xu_ly).toBe(
      '2026-11-30',
    );
    expect(lich_buoc_vua_mo({ ...p, so_ngay_buoc: 9, han_du_an: '2026-12-01' }).han_xu_ly).toBe(
      '2026-12-01',
    );
    expect(lich_buoc_vua_mo({ ...p, so_ngay_buoc: 9, han_du_an: '2026-01-01' }).han_xu_ly).toBe(
      '2026-11-27',
    );
  });
});

describe('dự án (Projects.js:da_genTasks_)', () => {
  const buoc = (x: Partial<BuocMau>): BuocMau => ({
    thu_tu: 1,
    ten_viec: 'Việc',
    danh_muc: null,
    bat_dau_sau: 0,
    so_ngay: 1,
    sau_buoc: null,
    cong_doan_kpi: null,
    giao_cho: 'quan_ly_du_an',
    checklist: null,
    ...x,
  });

  it('phân người, hạn theo ngày làm việc, phụ thuộc bước', () => {
    const viec = sinh_viec_tu_mau(
      [
        buoc({ thu_tu: 1, giao_cho: 'thanh_vien_lan_luot', so_ngay: 2, checklist: ['a', 'b'] }),
        buoc({ thu_tu: 2, giao_cho: 'thanh_vien_lan_luot', sau_buoc: '1, 2', bat_dau_sau: 3 }),
        buoc({ thu_tu: 3, giao_cho: 'nv_phap_ly_phu_trach_khach', sau_buoc: '1;2' }),
        buoc({ thu_tu: 4, giao_cho: 'nv_ke_toan_phu_trach_khach', so_ngay: 30 }),
        buoc({ thu_tu: null, ten_viec: null, giao_cho: null, so_ngay: null, bat_dau_sau: null }),
      ],
      {
        ngay_bat_dau: '2026-11-27',
        han_hoan_thanh: '2026-12-10',
        quan_ly: 'ql',
        thanh_vien: ['ql', 'a', 'b'],
        nv_ke_toan: null,
        nv_phap_ly: 'pl',
        ngay_le: LE,
      },
    );
    expect(viec.map((v) => v.nguoi_thuc_hien)).toEqual(['a', 'b', 'pl', 'ql', 'ql']);
    expect(viec.map((v) => v.han_xu_ly)).toEqual([
      '2026-11-30',
      '2026-11-30',
      '2026-11-27',
      '2026-12-10',
      '2026-11-27',
    ]);
    expect(viec.map((v) => v.cho)).toEqual([[], [0], [0, 1], [], []]);
    expect(viec[0]).toMatchObject({ nguoi_giam_sat: 'ql', checklist: ['a', 'b'] });
    expect(viec[3]!.nguoi_giam_sat).toBeNull();
    expect(viec[4]).toMatchObject({ danh_muc: 'Khác', so_ngay_buoc: 1, tieu_de: '' });
  });

  it('không có thành viên thì quản lý nhận việc lần lượt', () => {
    const [v] = sinh_viec_tu_mau([buoc({ giao_cho: 'thanh_vien_lan_luot' })], {
      ngay_bat_dau: '2026-11-27',
      han_hoan_thanh: null,
      quan_ly: 'ql',
      thanh_vien: [],
      nv_ke_toan: null,
      nv_phap_ly: null,
      ngay_le: LE,
    });
    expect(v!.nguoi_thuc_hien).toBe('ql');
  });

  it('tiến độ và điều kiện hoàn thành', () => {
    expect(tien_do_du_an('moi', [])).toBe(0);
    expect(tien_do_du_an('hoan_thanh', ['huy'])).toBe(100);
    expect(tien_do_du_an('dang_thuc_hien', ['hoan_thanh', 'dang_lam', 'huy'])).toBe(50);
    expect(() => kiem_hoan_thanh_du_an(['dang_lam'], false)).toThrow('1 việc');
    expect(() => kiem_hoan_thanh_du_an(['dang_lam'], true)).not.toThrow();
    expect(() => kiem_hoan_thanh_du_an(['huy', 'hoan_thanh'], false)).not.toThrow();
  });
});

describe('cơ hội theo báo giá (Leads.js:ch_onQuote_, ch_quote_, ch_link_)', () => {
  const p = { ma_bao_gia: 'BG00001', hom_nay: '2026-11-28' };

  it('gửi: Mới/Tư vấn sang Báo giá', () => {
    expect(co_hoi_theo_bao_gia({ ...p, su_kien: 'gui', giai_doan: 'moi' })).toMatchObject({
      thay_doi: { giai_doan: 'bao_gia' },
      loai: 'doi_giai_doan',
      noi_dung: 'Gửi báo giá BG00001 cho khách duyệt online. Mới → Báo giá',
    });
    expect(co_hoi_theo_bao_gia({ ...p, su_kien: 'gui', giai_doan: 'dam_phan' }).loai).toBe(
      'bao_gia',
    );
  });

  it('đồng ý: cơ hội mở sang Đàm phán; sửa, từ chối chỉ ghi nhật ký', () => {
    const dongY = { ...p, su_kien: 'dong_y' as const, ten: 'An' };
    expect(co_hoi_theo_bao_gia({ ...dongY, giai_doan: 'bao_gia' }).thay_doi).toEqual({
      giai_doan: 'dam_phan',
    });
    expect(co_hoi_theo_bao_gia({ ...dongY, giai_doan: 'thua' }).thay_doi).toEqual({});
    for (const su_kien of ['yeu_cau_sua', 'tu_choi'] as const) {
      const kq = co_hoi_theo_bao_gia({ ...p, su_kien, giai_doan: 'bao_gia', y_kien: 'giá' });
      expect(kq.thay_doi).toEqual({});
      expect(kq.noi_dung).toContain('giá');
    }
  });

  it('chấp nhận: Thắng, đã Thắng thì giữ nguyên', () => {
    const cn = { ...p, su_kien: 'chap_nhan' as const, ma_don: 'DH000001' };
    expect(co_hoi_theo_bao_gia({ ...cn, giai_doan: 'dam_phan' }).thay_doi).toEqual({
      giai_doan: 'thang',
      ngay_chot: '2026-11-28',
      ngay_hen_tiep: null,
    });
    expect(co_hoi_theo_bao_gia({ ...cn, giai_doan: 'thang' }).thay_doi).toEqual({});
  });

  it('gắn báo giá, đơn, dự án', () => {
    expect(giai_doan_khi_gan_bao_gia('tu_van')).toBe('bao_gia');
    expect(giai_doan_khi_gan_bao_gia('dam_phan')).toBeNull();
    expect(
      co_hoi_khi_gan({ giai_doan: 'thua', ma_du_an: 'DA0001', hom_nay: '2026-11-28' }),
    ).toMatchObject({ thay_doi: { giai_doan: 'thang' }, noi_dung: 'Thua → Thắng. Dự án DA0001.' });
    expect(
      co_hoi_khi_gan({ giai_doan: 'thang', ma_don: 'DH000001', hom_nay: '2026-11-28' }).noi_dung,
    ).toBe('Đơn hàng DH000001.');
  });
});
