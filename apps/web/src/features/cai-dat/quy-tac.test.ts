import { describe, expect, it } from 'vitest';
import {
  banKeTiep,
  bodyDichVu,
  buocDangCho,
  giaTriTrungMang,
  khacBiet,
  mocNgay,
  khacMacDinh,
  kiemDichVu,
  kiemSauBuoc,
  lyDoKhoaO,
  nhomMauDuAn,
  tachGiaTri,
  thuTuMoi,
  tuDichVu,
  bodyCauHinh,
  bodyQuyTrinh,
  doiCo,
  docMocGiaHan,
  docPhanTram,
  maMoi,
  tabCaiDat,
  truongDaDoi,
  kichThuocThuNho,
  loiOCongTy,
  tongTrongSo,
  tuQuyTrinh,
} from './quy-tac';

const MAC_DINH = {
  duyet_tn: true,
  duyet_gd: false,
  duyet_kh: true,
  xac_nhan_sau_nop: false,
  nop_cq: true,
  cho_chap_nhan: true,
  bat_buoc_file: true,
};

describe('cài đặt', () => {
  it('tab cấu hình Bảng việc, ma trận quyền, nhắc gia hạn, Email, Zalo, Website, ZNS, Khảo sát và Tin đi chỉ hiện khi có CAIDAT', () => {
    expect(tabCaiDat({ permissions: [] }).map((t) => t.ten)).toEqual([
      'Ngày nghỉ',
      'Quy trình duyệt',
    ]);
    expect(tabCaiDat({ permissions: ['CAIDAT'] })).toHaveLength(23);
    // Nhật ký chỉ Admin.
    expect(tabCaiDat({ permissions: ['CAIDAT'] }).map((t) => t.ten)).not.toContain('Nhật ký');
    expect(
      tabCaiDat({ permissions: ['CAIDAT'], vai_tro: { code: 'AD' } }).map((t) => t.ten),
    ).toContain('Nhật ký');
  });

  it('mốc nhắc gia hạn: nhận 0 và 365, bỏ trùng, giảm dần; sai thì null', () => {
    expect(docMocGiaHan(' 0, 30;30 365,7 ')).toEqual([365, 30, 7, 0]);
    expect(docMocGiaHan('1 2 3 4 5 6 7 8 9 10')).toHaveLength(10);
    for (const sai of ['', ' , ', '366', '-1', '1.5', 'a', '1 2 3 4 5 6 7 8 9 10 11']) {
      expect(docMocGiaHan(sai), sai).toBeNull();
    }
  });

  it('bỏ nộp cơ quan thì bỏ chờ chấp nhận; ô trống gửi null', () => {
    const v = doiCo(tuQuyTrinh(MAC_DINH), 'nop_cq', false);
    expect(v).toMatchObject({ nop_cq: false, cho_chap_nhan: false, duyet_tn: true });
    expect(bodyQuyTrinh({ ...v, loai_bc: ' GTGT ' })).toMatchObject({
      loai_bc: 'GTGT',
      ky: null,
      ghi_chu: null,
    });
  });

  it('tổng trọng số chỉ tính nhóm đang bật cộng chất lượng', () => {
    const nhom = [
      { id: 'a', ten: 'A', w: 60, bat: true },
      { id: 'b', ten: 'B', w: 30, bat: false },
    ];
    expect(tongTrongSo({ w_cl: 40, nhom })).toBe(100);
  });

  it('không gửi loại cột; mã mới không trùng', () => {
    const cot = {
      id: 'c1',
      ten: ' Cột ',
      nhom: 'a',
      loai: 'mau' as const,
      bat: true,
      kpi: true,
      duyet: false,
      mau: ['M1'],
    };
    expect(bodyCauHinh({ w_cl: 0, nhom: [], cot: [cot] }).cot[0]).not.toHaveProperty('loai');
    expect(maMoi('c', ['c1', 'c2'])).toBe('c3');
    expect(docPhanTram('250')).toBe(100);
    expect(docPhanTram('')).toBe(0);
  });

  it('bản kế tiếp là tháng nhỏ nhất sau tháng đang sửa', () => {
    const ban = [{ tu_ky: '2027-06' }, { tu_ky: '2027-03' }, { tu_ky: '2027-01' }];
    expect(banKeTiep(ban, '2027-01')).toBe('2027-03');
    expect(banKeTiep(ban, '2027-06')).toBeNull();
  });
});

describe('ma trận quyền (S54)', () => {
  const o = (ma: string, khoa: string[] = []) => ({ ma, khoa });
  it('khóa cứng: nhà cung cấp, Admin với ND_QL/CAIDAT', () => {
    expect(lyDoKhoaO(o('KH_XEM'), 'NCC', false)).toMatch(/Nhà cung cấp/);
    expect(lyDoKhoaO(o('CAIDAT'), 'AD', true)).toMatch(/Admin luôn giữ CAIDAT/);
    expect(lyDoKhoaO(o('ND_QL'), 'AD', true)).toMatch(/ND_QL/);
  });
  it('ND_QL/CAIDAT không cấp lẻ cho vai trò khác, nhưng gỡ ra thì được', () => {
    expect(lyDoKhoaO(o('CAIDAT'), 'QL', false)).toMatch(/chỉ thuộc Admin/);
    expect(lyDoKhoaO(o('CAIDAT'), 'QL', true)).toBeNull();
  });
  it('khách chỉ nhận mã mặc định; ô thường sửa được', () => {
    expect(lyDoKhoaO(o('CN_THU'), 'KH', false)).toMatch(/mặc định của khách/);
    expect(lyDoKhoaO(o('CN_THU'), 'QL', false)).toBeNull();
    expect(lyDoKhoaO(o('KH_XEM'), 'AD', false)).toBeNull();
  });
  it('khacMacDinh', () => {
    const x = { vai_tro: ['QL', 'AD'], mac_dinh: ['AD'] };
    expect(khacMacDinh(x, 'QL')).toBe(true);
    expect(khacMacDinh(x, 'AD')).toBe(false);
    expect(khacMacDinh(x, 'NV')).toBe(false);
  });
});

describe('dịch vụ và giá (S54)', () => {
  it('form trống: đang bán, tick3 trống; body gửi null cho ô trống', () => {
    const f = tuDichVu();
    expect(f.kich_hoat).toBe('co');
    const b = bodyDichVu({
      ...f,
      ten_dv: ' Kế toán thuế ',
      don_gia: '1500000',
      tg_hien_ngay: 'khong',
    });
    expect(b).toMatchObject({
      ten_dv: 'Kế toán thuế',
      don_gia: 1500000,
      kich_hoat: true,
      tg_hien_ngay: false,
      mo_ta: null,
      thoi_han_thang: null,
    });
  });
  it('kiểm: tên, số, khoảng thời gian', () => {
    const f = { ...tuDichVu(), ten_dv: 'A' };
    expect(kiemDichVu(f, null)).toBeNull();
    expect(kiemDichVu({ ...f, ten_dv: ' ' }, null)).toMatch(/tên/);
    expect(kiemDichVu(f, { ma_dv: ' ' })).toMatch(/mã/);
    expect(kiemDichVu({ ...f, don_gia: '1,5' }, null)).toMatch(/Đơn giá/);
    expect(kiemDichVu({ ...f, tg_tu: '5', tg_den: '2' }, null)).toMatch(/Từ/);
  });
});

describe('mẫu dự án và phân mảng (S54)', () => {
  const b = (id: string, thu_tu: number, sau_buoc: string | null, loai_da = 'A') =>
    ({ id, thu_tu, sau_buoc, loai_da }) as never;
  it('nhóm theo loại, xếp theo thứ tự; thứ tự mới', () => {
    const g = nhomMauDuAn([b('1', 2, null), b('2', 1, null), b('3', 1, null, 'B')]);
    expect(g.map((x) => [x.loai_da, x.buoc.map((y) => y.thu_tu)])).toEqual([
      ['A', [1, 2]],
      ['B', [1]],
    ]);
    expect(thuTuMoi(g[0]!.buoc)).toBe(3);
    expect(thuTuMoi([])).toBe(1);
  });
  it('sau_buoc: tham chiếu lạ, vòng, hợp lệ; bước đang bị chờ', () => {
    const khac = [
      { thu_tu: 1, sau_buoc: null },
      { thu_tu: 2, sau_buoc: '1' },
    ];
    expect(kiemSauBuoc({ thu_tu: 3, sau_buoc: '2' }, khac)).toBeNull();
    expect(kiemSauBuoc({ thu_tu: 3, sau_buoc: '9' }, khac)).toMatch(/Không có bước số 9/);
    expect(kiemSauBuoc({ thu_tu: 1, sau_buoc: '2' }, khac)).toMatch(/vòng/);
    expect(buocDangCho({ id: 'x', thu_tu: 1 }, [b('x', 1, null), b('y', 2, '1')])).toHaveLength(1);
  });
  it('giá trị mảng: bỏ trống, trùng; kiểm trùng hai mảng', () => {
    expect(tachGiaTri(' a \n\nb\na ')).toEqual(['a', 'b']);
    expect(giaTriTrungMang(['a', 'b'], ['b', 'c'])).toEqual(['b']);
  });
});

describe('nhật ký (S54)', () => {
  it('khác biệt trước và sau', () => {
    expect(khacBiet({ a: 1, b: 'x' }, { a: 2, b: 'x', c: true })).toEqual([
      { truong: 'a', truoc: '1', sau: '2' },
      { truong: 'c', truoc: '—', sau: 'true' },
    ]);
    expect(khacBiet(null, { a: 1 })).toHaveLength(1);
    expect(khacBiet(null, null)).toEqual([]);
  });
  it('mốc ngày theo giờ Việt Nam', () => {
    expect(mocNgay('2026-12-21', false)).toBe('2026-12-21T00:00:00+07:00');
    expect(mocNgay('2026-12-21', true)).toBe('2026-12-21T23:59:59+07:00');
    expect(mocNgay('', true)).toBeUndefined();
  });
});

describe('thông tin công ty', () => {
  it('chỉ lấy ô đã đổi, bỏ khoảng trắng hai đầu; xóa là chuỗi rỗng', () => {
    expect(truongDaDoi({ a: '1', b: '2', c: '3' }, { a: ' 1 ', b: '', c: ' 4 ' })).toEqual({
      b: '',
      c: '4',
    });
  });

  it('thu nhỏ giữ tỉ lệ, không phóng to', () => {
    expect(kichThuocThuNho(1600, 400, 400)).toEqual({ rong: 400, cao: 100 });
    expect(kichThuocThuNho(100, 50, 400)).toEqual({ rong: 100, cao: 50 });
    expect(kichThuocThuNho(4000, 1, 400)).toEqual({ rong: 400, cao: 1 });
  });

  it('kiểm ô: trống luôn được, số trong khoảng, MST, email, màu', () => {
    expect(loiOCongTy('mst', '')).toBeUndefined();
    expect(loiOCongTy('mst', '0314266498')).toBeUndefined();
    expect(loiOCongTy('mst', '123')).toBeDefined();
    expect(loiOCongTy('han_nop_chung_tu', '32')).toBeDefined();
    expect(loiOCongTy('tam_ung_phan_tram', '0')).toBeUndefined();
    expect(loiOCongTy('email', 'a@b')).toBeDefined();
    expect(loiOCongTy('mau_thuong_hieu', 'xanh')).toBeDefined();
  });
});
