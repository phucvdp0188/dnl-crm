import { describe, expect, it } from 'vitest';
import { thayDoi } from '../../lib/thay-doi';
import {
  bodyChungTu,
  doiFileChungTu,
  bodyLich,
  bodyMau,
  bodySinh,
  docNgayHan,
  docThang,
  kiemChungTu,
  kiemLich,
  moTaHan,
  tabViecDinhKy,
  tuChungTu,
  tuLich,
  tuMau,
  congNgay,
  khoangThang,
  lyDoHan,
  namCan,
} from './quy-tac';

const me = (code: string, mang: string, permissions: string[]) =>
  ({ vai_tro: { code }, mang, permissions }) as Parameters<typeof tabViecDinhKy>[0];
const tab = (...a: Parameters<typeof me>) => tabViecDinhKy(me(...a)).map((t) => t.ten);

describe('tab theo quyền và mảng', () => {
  it('Admin thấy cả năm tab dù cột mảng ghi gì', () => {
    expect(tab('AD', 'phap_ly', ['CAIDAT', 'KH_XEM'])).toEqual([
      'Lịch nghĩa vụ',
      'Mẫu việc',
      'Sinh việc',
      'Chứng từ',
      'Nhận chứng từ',
    ]);
  });

  it('mảng Pháp lý không thấy chứng từ; giới hạn mảng không sinh việc', () => {
    expect(tab('NV', 'phap_ly', ['CAIDAT', 'KH_XEM'])).toEqual(['Lịch nghĩa vụ', 'Mẫu việc']);
    expect(tab('NV', 'ke_toan', ['CAIDAT', 'KH_XEM'])).toEqual([
      'Lịch nghĩa vụ',
      'Mẫu việc',
      'Chứng từ',
      'Nhận chứng từ',
    ]);
  });

  it('không có quyền thì chỉ còn hai tab đọc', () => {
    expect(tab('NV', 'tat_ca', [])).toEqual(['Lịch nghĩa vụ', 'Mẫu việc']);
  });
});

describe('form mẫu việc', () => {
  it('giữ nguyên form thì không gửi trường nào', () => {
    const goc = tuMau();
    expect(thayDoi(bodyMau(goc), bodyMau(goc))).toEqual({});
  });

  it('chỉ gửi trường đã đổi; đổi chu kỳ thì gỡ cờ chứng từ', () => {
    const goc = { ...tuMau(), ten_viec: 'A', han_ngay: '20', sinh_ho_so_chung_tu: true };
    const moi = { ...goc, chu_ky: 'quy' as const, han_ngay: '' };
    expect(thayDoi(bodyMau(moi), bodyMau(goc))).toEqual({
      chu_ky: 'quy',
      han_ngay: null,
      sinh_ho_so_chung_tu: false,
    });
  });

  it('mô tả hạn', () => {
    const m = { han_ngay: 20, han_cong_thang: 1, thang_sinh: null };
    expect(moTaHan({ ...m, chu_ky: 'thang' })).toBe('ngày 20, cộng 1 tháng');
    expect(moTaHan({ ...m, chu_ky: 'su_vu' })).toBe('20 ngày xử lý');
  });
});

describe('form lịch nghĩa vụ', () => {
  it('đọc tháng và ngày hạn', () => {
    expect(docThang('1, 4;7 10')).toEqual([1, 4, 7, 10]);
    expect(docThang('13')).toBeNull();
    expect(docNgayHan('5, Cuối')).toEqual(['5', 'cuoi']);
    expect(docNgayHan('32')).toBeNull();
    expect(docNgayHan('')).toBeNull();
  });

  it('báo lỗi ô sai, body không đụng tới kich_hoat', () => {
    const v = { ...tuLich(), ten_viec: 'Nộp tờ khai', ngay: 'cuối' };
    expect(kiemLich(v)).toBeNull();
    expect(kiemLich({ ...v, thang: '0' })).toMatch(/Tháng hạn/);
    expect(bodyLich(v)).toMatchObject({ ngay: ['cuoi'], thang: [], mang: null });
    expect(bodyLich(v)).not.toHaveProperty('kich_hoat');
  });
});

describe('sinh việc và chứng từ', () => {
  it('bộ lọc trống không gửi', () => {
    expect(
      bodySinh({ ngay: '2027-03-05', boQua: false, mau: [], khach: [], nhanVien: '' }),
    ).toEqual({ ngay: '2027-03-05' });
  });

  it('link file: mỗi dòng một đường dẫn http', () => {
    const v = { ...tuChungTu(), link_file: ' https://a.vn/1 \n\nhttp://a.vn/2 ' };
    expect(kiemChungTu(v)).toBeNull();
    expect(bodyChungTu(v).link_file).toBe('https://a.vn/1\nhttp://a.vn/2');
    expect(kiemChungTu({ ...v, link_file: 'ftp://x' })).toMatch(/http/);
    const tep = 'tep:0b7f4a52-6f0e-4c1e-9d3a-2f6f6f0f0a11';
    expect(kiemChungTu({ ...v, link_file: `${tep}\nhttps://a.vn/1` })).toBeNull();
    expect(kiemChungTu({ ...v, link_file: 'tep:sai' })).toMatch(/http/);
    // Thêm file thì chọn sẵn Đã nhận; bỏ file hay gõ link thì không đổi tình trạng.
    expect(doiFileChungTu(tuChungTu(), tep).trang_thai).toBe('da_nhan');
    expect(doiFileChungTu(tuChungTu(), 'https://a.vn/1').trang_thai).toBe('chua_nhan');
    const khac = { ...tuChungTu(), trang_thai: 'khong_phat_sinh' as const };
    expect(doiFileChungTu(khac, tep).trang_thai).toBe('khong_phat_sinh');
  });
});

describe('lịch nghĩa vụ: chế độ xem và lý do lùi hạn', () => {
  const le = new Set(['2027-09-02', '2027-09-03']);
  const ten = new Map([['2027-09-02', 'Quốc khánh']]);
  const x = (goc: string, han: string, khong_lui = false) => ({ goc, han, viec: { khong_lui } });

  it('kể từng ngày nghỉ đã nhảy qua', () => {
    expect(lyDoHan(x('2027-09-02', '2027-09-06'), le, ten)).toBe(
      '02/09 là Quốc khánh, 03/09 là ngày lễ, 04/09 là thứ Bảy, 05/09 là Chủ nhật',
    );
    expect(lyDoHan(x('2027-09-07', '2027-09-07'), le, ten)).toBeNull();
  });

  it('lịch nội bộ không lùi thì nói rõ khi rơi vào ngày nghỉ', () => {
    expect(lyDoHan(x('2027-09-05', '2027-09-05', true), le, ten)).toBe(
      'Không lùi theo quy tắc riêng (Chủ nhật)',
    );
    expect(lyDoHan(x('2027-09-07', '2027-09-07', true), le, ten)).toBeNull();
  });

  it('khoảng qua năm mới tải đủ các năm, kể cả hạn lùi từ năm trước', () => {
    expect(khoangThang(2027, 2)).toEqual(['2027-02-01', '2027-02-28']);
    expect(namCan('2026-12-20', '2027-01-19')).toEqual([2026, 2027]);
    expect(namCan('2027-01-01', '2027-01-31')).toEqual([2026, 2027]);
    expect(namCan('2027-06-01', '2027-06-30')).toEqual([2027]);
    expect(congNgay('2026-12-20', 30)).toBe('2027-01-19');
  });
});
