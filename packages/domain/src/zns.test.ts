/** K35: phần cố ý khác hệ cũ và phần hệ cũ không có (golden ở `zns.golden.test.ts`). */
import { describe, expect, it } from 'vitest';
import {
  CAU_HINH_ZNS_MAC_DINH as MAC_DINH,
  chien_dich_xong,
  da_dung_zns,
  doc_cau_hinh_zns,
  ghep_tham_so_mac_dinh,
  gui_lai_zns_duoc,
  kiem_cau_hinh_zns,
  kiem_chien_dich,
  kiem_gui_zns,
  kiem_lai_nguoi_nhan,
  kiem_ngan_sach_duyet,
  noi_dung_oa_zns,
  so_tin_duoc_xep,
  tag_zns,
  thong_bao_loi_chien_dich,
  tong_ket_chien_dich,
  type DauVaoKiemZns,
  type KhachZns,
  type TinZns,
} from './zns.js';

/** Cấu hình đã đặt ngân sách; mặc định là 0 (không chi). */
const MD = {
  ...MAC_DINH,
  ngan_sach: 1_000_000,
  tu_dong: 300_000,
  chien_dich: 700_000,
  tran_ngay: 100_000,
};
const NOW = new Date('2026-12-26T10:00:00+07:00');
const CHUA_DUNG = { thang: 0, tu_dong: 0, chien_dich: 0, ngay: 0, so_tin: 0 };
const tin = (o: Partial<TinZns> = {}): TinZns => ({
  luc: NOW,
  nguon: 'chien_dich',
  trang_thai: 'thanh_cong',
  don_gia: 300,
  khach_id: 'K1',
  mau_id: '900',
  loai_tin: null,
  qua_oa: false,
  ...o,
});
const vao = (o: Partial<DauVaoKiemZns> = {}): DauVaoKiemZns => ({
  nguon: 'chien_dich',
  khach_id: 'K1',
  template_id: '100',
  mau: { template_id: '100', don_gia: 300, chi_chien_dich: false },
  cau_hinh: MD,
  da_dung: CHUA_DUNG,
  tin_cua_khach: [],
  now: NOW,
  ...o,
});
const ly_do = (o: Partial<DauVaoKiemZns>) => {
  const r = kiem_gui_zns(vao(o));
  return r.duoc ? null : r.ly_do;
};

describe('cấu hình', () => {
  it('thiếu hoặc rỗng lấy mặc định, bốn ô tiền bằng 0', () => {
    expect(doc_cau_hinh_zns({})).toEqual(MAC_DINH);
    expect(doc_cau_hinh_zns({ ZNS_NganSach: ' ' }).ngan_sach).toBe(0);
    expect(MAC_DINH).toMatchObject({ ngan_sach: 0, tu_dong: 0, chien_dich: 0, tran_ngay: 0 });
  });

  it('chưa ai đặt ngân sách thì không chi, cả tự động lẫn chiến dịch', () => {
    const cau_hinh = doc_cau_hinh_zns({});
    for (const nguon of ['tu_dong', 'chien_dich'] as const) {
      expect(ly_do({ nguon, cau_hinh })).toBe('het_ngan_sach_thang');
    }
    expect(() =>
      kiem_ngan_sach_duyet({ so_tin_zns: 1, don_gia: 300, cau_hinh, da_dung: CHUA_DUNG }),
    ).toThrow();
  });

  it('không đọc được hoặc âm thì thành 0 (không chi)', () => {
    expect(doc_cau_hinh_zns({ ZNS_NganSach: '1tr', ZNS_TuDong: '-1' })).toMatchObject({
      ngan_sach: 0,
      tu_dong: 0,
    });
  });

  it('đọc loại tin → mẫu của hệ cũ, JSON hỏng thì trống', () => {
    expect(
      doc_cau_hinh_zns({ ZNS_LoaiMau: '{"thanh_toan":{"mau":"100","toiDa":2}}' }).loai_mau,
    ).toEqual({ thanh_toan: { mau: '100', toi_da: 2 } });
    expect(doc_cau_hinh_zns({ ZNS_LoaiMau: '{' }).loai_mau).toEqual({});
  });

  it('kiểm khi lưu', () => {
    expect(() => kiem_cau_hinh_zns(MD)).not.toThrow();
    expect(() => kiem_cau_hinh_zns({ ...MD, tu_dong: 300_001 })).toThrow('không được lớn hơn');
    expect(() => kiem_cau_hinh_zns({ ...MD, canh_bao: 101 })).toThrow('100%');
    expect(() => kiem_cau_hinh_zns({ ...MD, gio_tu: '8h' })).toThrow('Giờ gửi');
    expect(() => kiem_cau_hinh_zns({ ...MD, tran_ngay: 1.5 })).toThrow('ZNS_TranNgay');
  });
});

describe('khác hệ cũ: ngân sách 0 là không chi', () => {
  it.each([
    ['ngan_sach', 'het_ngan_sach_thang'],
    ['chien_dich', 'het_ngan_sach_phan'],
    ['tran_ngay', 'cham_tran_ngay'],
  ] as const)('%s = 0', (k, mong) => {
    expect(ly_do({ cau_hinh: { ...MD, [k]: 0 } })).toBe(mong);
  });

  it('phần tự động = 0', () => {
    expect(ly_do({ nguon: 'tu_dong', cau_hinh: { ...MD, tu_dong: 0 } })).toBe('het_ngan_sach_phan');
  });

  it('số tin mỗi khách và số ngày không trùng = 0 vẫn là không giới hạn', () => {
    const ds = [1, 2, 3, 4, 5].map(() => tin({ mau_id: '100' }));
    expect(
      ly_do({ tin_cua_khach: ds, cau_hinh: { ...MD, toi_da_khach: 0, khong_trung: 0 } }),
    ).toBeNull();
  });
});

describe('khác hệ cũ: mẫu chưa có đơn giá', () => {
  it('chặn cả khi mẫu chưa đồng bộ', () => {
    expect(ly_do({ mau: null })).toBe('mau_chua_co_gia');
    expect(ly_do({ mau: { template_id: '100', don_gia: 0, chi_chien_dich: false } })).toBe(
      'mau_chua_co_gia',
    );
    expect(ly_do({ template_id: '' })).toBe('thieu_mau');
  });
});

describe('khác hệ cũ: tin chưa rõ và đang chờ tính như đã chi', () => {
  it('cộng vào ngân sách và giới hạn; lỗi, chặn, OA thì không', () => {
    const ds = [
      tin({ trang_thai: 'dang_cho' }),
      tin({ trang_thai: 'khong_ro' }),
      tin({ trang_thai: 'loi' }),
      tin({ trang_thai: 'chan' }),
      tin({ qua_oa: true, don_gia: 0 }),
    ];
    expect(da_dung_zns(ds, NOW)).toMatchObject({ thang: 600, ngay: 600, so_tin: 2 });
    expect(ly_do({ tin_cua_khach: ds, cau_hinh: { ...MD, toi_da_khach: 2, khong_trung: 0 } })).toBe(
      'du_so_tin_khach',
    );
  });

  it('tin OA miễn phí không tính vào giới hạn 4 tin', () => {
    const oa = [1, 2, 3, 4].map(() => tin({ qua_oa: true, don_gia: 0 }));
    expect(ly_do({ tin_cua_khach: oa })).toBeNull();
  });
});

describe('giới hạn theo loại tin tự động (zns_auto_)', () => {
  const cau_hinh = { ...MD, loai_mau: { thanh_toan: { mau: '100', toi_da: 1 } } };
  const da = [tin({ nguon: 'tu_dong', loai_tin: 'thanh_toan' })];

  it('chặn đúng loại, riêng khách đó', () => {
    const r = kiem_gui_zns(
      vao({ nguon: 'tu_dong', loai_tin: 'thanh_toan', cau_hinh, tin_cua_khach: da }),
    );
    expect(r).toMatchObject({ duoc: false, ly_do: 'du_so_tin_loai', pham_vi: 'khach' });
    expect(
      ly_do({ nguon: 'tu_dong', loai_tin: 'bao_cao', cau_hinh, tin_cua_khach: da }),
    ).toBeNull();
  });

  it('hết tiền là chuyện chung, hết giờ thì hoãn', () => {
    expect(kiem_gui_zns(vao({ cau_hinh: { ...MD, ngan_sach: 0 } }))).toMatchObject({
      pham_vi: 'chung',
      hoan: false,
    });
    expect(kiem_gui_zns(vao({ now: new Date('2026-12-26T22:00:00+07:00') }))).toMatchObject({
      pham_vi: 'chung',
      hoan: true,
    });
  });
});

describe('khác hệ cũ: duyệt kiểm cả chiến dịch và tháng', () => {
  const duyet = (da_dung: Partial<typeof CHUA_DUNG>, so_tin_zns = 10, don_gia = 300) =>
    kiem_ngan_sach_duyet({
      so_tin_zns,
      don_gia,
      cau_hinh: MD,
      da_dung: { ...CHUA_DUNG, ...da_dung },
    });

  it('vừa đủ thì qua', () => {
    expect(duyet({ chien_dich: 697_000, thang: 997_000 })).toEqual({ chi_phi: 3000 });
  });

  it('thiếu phần chiến dịch hoặc thiếu tổng tháng thì chặn', () => {
    expect(() => duyet({ chien_dich: 698_000 })).toThrow('chiến dịch: cần 3.000 đ, còn 2.000 đ');
    expect(() => duyet({ thang: 998_000 })).toThrow('ZNS tháng: cần 3.000 đ, còn 2.000 đ');
  });

  it('chỉ có tin OA thì không cần tiền; mẫu chưa có giá thì chặn', () => {
    expect(duyet({ thang: 2_000_000 }, 0, 0)).toEqual({ chi_phi: 0 });
    expect(() => duyet({}, 1, 0)).toThrow('đơn giá');
  });
});

const khach = (o: Partial<KhachZns> = {}): KhachZns => ({
  id: 'K1',
  trang_thai: 'dang_hop_tac',
  loai_kh: null,
  nv_id: null,
  mst: null,
  sdt: '0900000001',
  co_dich_vu_ke_toan: false,
  tu_choi: false,
  nhan_chien_dich_luc: null,
  no_qua_han: false,
  lien_he: [
    {
      sdt: '0911111111',
      la_chinh: true,
      zalo_uid: 'u1',
      zalo_tuong_tac_cuoi: new Date('2026-12-25T10:00:00+07:00'),
    },
  ],
  ...o,
});

describe('khác hệ cũ: kiểm lại danh sách đã chốt trước khi gửi', () => {
  const zns = { khach_id: 'K1', sdt: '84911111111', uid: null };
  const oa = { khach_id: 'K1', sdt: null, uid: 'u1' };
  const kiem = (n: typeof zns | typeof oa, k: KhachZns | null, now = NOW) => {
    const r = kiem_lai_nguoi_nhan(n, k, {}, { now, zalo_bat: true });
    return r.duoc ? null : r.ly_do;
  };

  it('gửi khi không đổi gì', () => {
    expect(kiem(zns, khach())).toBeNull();
    expect(kiem(oa, khach())).toBeNull();
  });

  it('bỏ người đã từ chối, đổi trạng thái, đổi số, không còn', () => {
    expect(kiem(zns, khach({ tu_choi: true }))).toBe('tu_choi');
    expect(kiem(zns, khach({ trang_thai: 'ngung' }))).toBe('doi_trang_thai');
    expect(kiem(zns, khach({ lien_he: [] }))).toBe('doi_so');
    expect(kiem(zns, null)).toBe('khong_con_khach');
  });

  it('cửa sổ OA đã đóng thì bỏ, không chuyển sang ZNS', () => {
    expect(kiem(oa, khach(), new Date('2027-01-05T10:00:00+07:00'))).toBe('dong_cua_so');
  });
});

describe('đợt gửi (zns_cdTick_)', () => {
  const xep = (o: Partial<Parameters<typeof so_tin_duoc_xep>[0]> = {}) =>
    so_tin_duoc_xep({
      trang_thai: 'da_duyet',
      lich: 'ngay',
      hen_luc: null,
      moi_ngay: 0,
      da_xep_hom_nay: 0,
      da_xep_trong_nhip: 0,
      now: NOW,
      ...o,
    });
  const mai = new Date('2026-12-27T08:00:00+07:00');

  it('tối đa 60 tin mỗi nhịp', () => {
    expect(xep()).toBe(60);
    expect(xep({ trang_thai: 'dang_gui', da_xep_trong_nhip: 55 })).toBe(5);
  });

  it('chỉ chiến dịch đã duyệt hoặc đang gửi', () => {
    expect(xep({ trang_thai: 'dung' })).toBe(0);
    expect(xep({ trang_thai: 'cho_duyet' })).toBe(0);
  });

  it('hẹn giờ và chia đợt', () => {
    expect(xep({ lich: 'hen', hen_luc: mai })).toBe(0);
    expect(xep({ lich: 'ngay', hen_luc: mai })).toBe(60);
    expect(xep({ lich: 'chia_dot', moi_ngay: 10, da_xep_hom_nay: 8 })).toBe(2);
    expect(xep({ lich: 'chia_dot', moi_ngay: 10, da_xep_hom_nay: 12 })).toBe(0);
  });
});

describe('khác hệ cũ: tin lỗi', () => {
  it('chỉ gửi lại khi chắc chắn chưa đi', () => {
    expect(gui_lai_zns_duoc('loi', -216)).toBe(true);
    expect(gui_lai_zns_duoc('loi', -108)).toBe(false);
    expect(gui_lai_zns_duoc('khong_ro', -216)).toBe(false);
  });

  it('tổng kết và thông báo người tạo chỉ có số đếm', () => {
    const t = tong_ket_chien_dich([
      tin(),
      tin({ trang_thai: 'loi' }),
      tin({ trang_thai: 'khong_ro' }),
      tin({ khach_id: null }),
    ]);
    expect(t).toMatchObject({ da_gui: 3, thanh_cong: 1, loi: 1, khong_ro: 1, chi_phi: 900 });
    expect(thong_bao_loi_chien_dich('Tết', t)).toEqual({
      tieu_de: 'Chiến dịch ZNS có tin lỗi: Tết',
      noi_dung: '1/3 tin thành công · 1 lỗi · 1 không rõ kết quả',
    });
    expect(thong_bao_loi_chien_dich('Tết', tong_ket_chien_dich([tin()]))).toBeNull();
  });

  it('xong khi mọi người trong danh sách đã có dòng', () => {
    const ds = [{ khach_id: 'K1' }, { khach_id: 'K2' }];
    expect(chien_dich_xong(ds, new Set(['K1']))).toBe(false);
    expect(chien_dich_xong(ds, new Set(['K1', 'K2', 'K3']))).toBe(true);
  });
});

describe('mẫu và biểu mẫu', () => {
  it('ghép tham số mới theo tên, giữ ghép đã sửa', () => {
    expect(ghep_tham_so_mac_dinh(['ten_kh', 'so_tien', 'han_tt', 'la'], { ten_kh: 'DNL' })).toEqual(
      { ten_kh: 'DNL', so_tien: '{SoTien}', han_tt: '{HanTT}', la: '' },
    );
  });

  it('tag', () => {
    expect(tag_zns('PROMOTION', null)).toBe('quang_ba');
    expect(tag_zns('CUSTOMER_CARE', null)).toBe('cham_soc');
    expect(tag_zns('TRANSACTION', null)).toBe('giao_dich');
    expect(tag_zns('', 'cham_soc')).toBe('cham_soc');
  });

  it('tin OA điền tên doanh nghiệp', () => {
    expect(noi_dung_oa_zns('Chào {{TenKH}} và {TenKH}', 'A$&')).toBe('Chào A$& và A$&');
  });

  it('kiểm chiến dịch', () => {
    const tot = {
      ten: 'Tết',
      mau_da_duyet: true,
      lich: 'ngay' as const,
      moi_ngay: 0,
      oa_mien_phi: false,
      noi_dung_oa: '',
      thieu: [],
    };
    expect(() => kiem_chien_dich(tot)).not.toThrow();
    expect(() => kiem_chien_dich({ ...tot, ten: ' ' })).toThrow('tên');
    expect(() => kiem_chien_dich({ ...tot, mau_da_duyet: null })).toThrow('Chọn mẫu');
    expect(() => kiem_chien_dich({ ...tot, mau_da_duyet: false })).toThrow('chưa được Zalo');
    expect(() => kiem_chien_dich({ ...tot, lich: 'chia_dot' })).toThrow('số tin mỗi ngày');
    expect(() => kiem_chien_dich({ ...tot, oa_mien_phi: true })).toThrow('OA miễn phí');
    expect(() => kiem_chien_dich({ ...tot, thieu: ['link'] })).toThrow('link');
  });
});
