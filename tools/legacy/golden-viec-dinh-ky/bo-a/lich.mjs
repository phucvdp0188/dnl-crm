// G5–G6: lịch nghĩa vụ (`lich_due_`, `lich_year_`) và hạn nộp tờ khai (`tk_han_`).
import { kb, mau, ngay_le, NHAN_VIEN, nguoi } from './chung.mjs';

const LE = [
  ngay_le('2026-04-30'),
  ngay_le('2026-05-01'),
  ngay_le('2026-12-31'),
  ngay_le('2027-01-01'),
  ngay_le('2026-09-02 00:00:00', 'Quốc khánh (lưu kèm giờ)'),
  ngay_le('2026-09-07', 'Nghỉ bù'),
];

const dong = (o = {}) => ({
  ID: 'LN0001',
  Loai: 'Pháp luật',
  TenViec: 'Nghĩa vụ thử',
  ChuKy: 'Tháng',
  Thang: '',
  Ngay: '20',
  KhongLui: '',
  NamTu: '',
  NamDen: '',
  KichHoat: 'Có',
  ...o,
});

const g5 = (id, mo_ta, o, nam) =>
  kb(id, mo_ta, 'lich_due_', { CH_DanhMuc: LE }, { dong: dong(o), nam }, (c, a) => c.lich_due_(a.dong, a.nam));

const G5 = [
  g5('G5-01', 'Hằng tháng ngày 20', {}, 2026),
  g5('G5-02', 'Quý, tháng mặc định, ngày cuối', { ChuKy: 'Quý', Ngay: 'cuối' }, 2026),
  g5('G5-03', '6 tháng', { ChuKy: '6 tháng', Ngay: '30' }, 2026),
  g5('G5-04', 'Năm mặc định tháng 12, ngày 31 là lễ → sang năm sau', { ChuKy: 'Năm', Ngay: '31' }, 2026),
  g5('G5-05', 'Không lùi ngày', { ChuKy: 'Năm', Ngay: '31', KhongLui: 'Có' }, 2026),
  g5('G5-06', 'Nhiều tháng, ít ngày hơn: ngày cuối lặp lại', { ChuKy: 'Năm', Thang: '1, 4; 7', Ngay: '15,30' }, 2026),
  g5('G5-07', 'Ngày trống → cuối tháng', { ChuKy: 'Quý', Ngay: '' }, 2028),
  g5('G5-08', 'Ngày quá lớn kẹp cuối tháng 2', { ChuKy: 'Năm', Thang: '2', Ngay: '31' }, 2028),
  g5('G5-09', 'Ngày 0 hoặc chữ → cuối tháng', { ChuKy: 'Năm', Thang: '3,6', Ngay: '0,abc' }, 2026),
  g5('G5-10', 'Một lần đúng năm', { ChuKy: 'Một lần', NamTu: 2026, Thang: '4', Ngay: '30' }, 2026),
  g5('G5-11', 'Một lần khác năm', { ChuKy: 'Một lần', NamTu: 2026, Thang: '4' }, 2027),
  g5('G5-12', 'Trước NamTu', { NamTu: 2027 }, 2026),
  g5('G5-13', 'Sau NamDen', { NamDen: 2025 }, 2026),
  g5('G5-14', 'Ngày lễ lưu kèm giờ vẫn được nhận (đường đọc của lịch), kèm nghỉ bù', { ChuKy: 'Năm', Thang: '9', Ngay: '2' }, 2026),
  g5('G5-15', 'Tháng ngoài 1–12 bị bỏ → dùng mặc định', { ChuKy: 'Quý', Thang: '13, 0' }, 2026),
  g5('G5-16', 'Chu kỳ trống = Năm', { ChuKy: '', Ngay: '10' }, 2026),
];

const g5y = (id, mo_ta, rows, nam) =>
  kb(
    id,
    mo_ta,
    'lich_year_',
    { CH_DanhMuc: LE, CH_LichNam: rows, CH_MauCongViec: [mau('M01')], NguoiDung: NHAN_VIEN },
    { nam, user: nguoi('ND001') },
    (c, a) => c.lich_year_(a.user, { nam: a.nam }).items.map((x) => ({ ID: x.ID, ev: x.ev })),
  );
const G5Y = [
  g5y('G5-17', 'Hạn 31/12 năm trước lùi sang năm nay', [dong({ ChuKy: 'Năm', Ngay: '31' })], 2027),
  g5y('G5-18', 'Ẩn dòng đã tắt, sắp Pháp luật trước rồi thứ tự', [
    dong({ ID: 'LN0001', Loai: 'Quản lý DNL', ThuTu: 1 }),
    dong({ ID: 'LN0002', ThuTu: 5, ChuKy: 'Năm' }),
    dong({ ID: 'LN0003', ThuTu: 2, ChuKy: 'Năm' }),
    dong({ ID: 'LN0004', KichHoat: 'Không' }),
    dong({ ID: 'LN0005', NamDen: 2025, ChuKy: 'Năm' }),
  ], 2027),
];

const g6 = (id, mo_ta, kieu, ky, den, tu) =>
  kb(id, mo_ta, 'tk_han_', { CH_DanhMuc: LE }, { kieu, ky, den, tu }, (c, a) => c.tk_han_(a.kieu, a.ky, a.den, a.tu));
const G6 = [
  g6('G6-01', 'Tháng: ngày 20 tháng sau', 'M', '2026-11', '2026-11-30', '2026-11-01'),
  g6('G6-02', 'Tháng 12 sang năm sau', 'M', '2026-12', '2026-12-31', '2026-12-01'),
  g6('G6-03', 'Tháng: kỳ sai định dạng → theo ngày đến + 10', 'M', '11/2026', '2026-11-30', ''),
  g6('G6-04', 'Quý 1: cuối tháng 4 là lễ → lùi', 'Q', '2026-Q1', '2026-03-31', '2026-01-01'),
  g6('G6-05', 'Quý 4: cuối tháng 1 rơi Chủ nhật', 'Q', '2026-Q4', '2026-12-31', '2026-10-01'),
  g6('G6-06', 'Năm đủ 12 tháng', 'Y', '2026', '2026-12-31', '2026-01-01'),
  g6('G6-07', 'Năm nhuận: cuối tháng 3', 'Y', '2028', '2028-12-31', '2028-01-01'),
  g6('G6-08', 'Quyết toán giữa năm: +45 ngày', 'Y', '2026', '2026-06-30', '2026-01-01'),
  g6('G6-09', 'Năm tài chính lệch đủ 12 tháng', 'Y', '2026', '2026-06-30', '2025-07-01'),
  g6('G6-10', 'Không có ngày bắt đầu, kết thúc 31/12', 'Y', '2026', '2026-12-31', ''),
  g6('G6-11', 'Không có ngày bắt đầu, kết thúc giữa năm', 'Y', '2026', '2026-09-30', ''),
  g6('G6-12', 'Loại khác: +10 ngày', 'L', '', '2026-12-25', ''),
  g6('G6-13', 'Không đủ dữ liệu → rỗng', 'Q', '2026-Q5', '', ''),
];

export const KICH_BAN_LICH = [...G5, ...G5Y, ...G6];
