import { LOAI_DE_XUAT_MAC_DINH } from '@dnl/domain';
import { describe, expect, it } from 'vitest';
import {
  cacHop,
  docBieuMau,
  giaTriBanDau,
  gopNguoiDuyet,
  hienGiaTri,
  maTruong,
  tachNguoiDuyet,
  tieuDeTuDat,
  xemTruocQuyetToan,
} from './quy-tac';

const loai = (code: string) => LOAI_DE_XUAT_MAC_DINH.find((l) => l.code === code)!;

describe('đọc biểu mẫu', () => {
  it('tiền gõ có dấu chấm thành số nguyên', () => {
    const l = loai('LDX002');
    const kq = docBieuMau(l, {
      ...giaTriBanDau(l.truong),
      SoTien: '1.500.000',
      MucDich: 'Đi nộp hồ sơ',
      HinhThuc: 'Tiền mặt',
    });
    expect(kq.du_lieu?.SoTien).toBe(1_500_000);
  });

  it('báo đúng câu lỗi của domain khi thiếu trường bắt buộc, tiền sai, hoặc chi hộ không có khách', () => {
    const l = loai('LDX002');
    expect(docBieuMau(l, giaTriBanDau(l.truong)).loi).toBe('Nhập "Số tiền tạm ứng (đ)".');
    expect(docBieuMau(l, { ...giaTriBanDau(l.truong), SoTien: '12.5' }).loi).toContain('nguyên');
    const chiHo = loai('LDX003');
    expect(docBieuMau(chiHo, giaTriBanDau(chiHo.truong)).loi).toBe('Nhập "Khách hàng".');
  });

  it('điền lại form từ du_lieu đã gửi', () => {
    const l = loai('LDX002');
    expect(giaTriBanDau(l.truong, { SoTien: 2_000_000, MucDich: 'x' })).toMatchObject({
      SoTien: '2.000.000',
      MucDich: 'x',
      NgayCan: '',
    });
  });
});

it('tiêu đề tự dựng thì bỏ trống khi gửi lại, tiêu đề tự đặt thì giữ', () => {
  const p = {
    ten_loai: 'Tạm ứng',
    so_tien: 500_000,
    ten_khach: null,
    tu_ngay: null,
    den_ngay: null,
    ten_nguoi_tao: 'Nguyễn Văn A',
  };
  expect(tieuDeTuDat({ ...p, tieu_de: 'Tạm ứng · 500.000 đ – Nguyễn Văn A' })).toBe('');
  expect(tieuDeTuDat({ ...p, tieu_de: 'Tạm ứng đi Bình Dương' })).toBe('Tạm ứng đi Bình Dương');
});

it('hiện giá trị theo kiểu trường', () => {
  expect(hienGiaTri({ k: 'D', type: 'date' }, { D: '2026-12-25' }, {})).toBe('25/12/2026');
  expect(hienGiaTri({ k: 'K', type: 'kh' }, { K: 'id' }, { K: 'Công ty giả' })).toBe('Công ty giả');
  expect(hienGiaTri({ k: 'T', type: 'text' }, { T: '' }, {})).toBeNull();
});

it('hộp theo quyền', () => {
  expect(cacHop(['DX_TAO']).map((h) => h.ma)).toEqual(['cho', 'gui', 'xuly']);
  expect(cacHop(['DX_CHI', 'DX_XEM']).map((h) => h.ma)).toEqual([
    'cho',
    'gui',
    'xuly',
    'chi',
    'tat',
  ]);
});

it('xem trước quyết toán tạm ứng', () => {
  expect(xemTruocQuyetToan(300, 500, false)).toEqual({ tru: 300, chi: 0, thu: 0 });
  expect(xemTruocQuyetToan(300, 500, true)).toEqual({ tru: 300, chi: 0, thu: 200 });
  expect(xemTruocQuyetToan(800, 500, true)).toEqual({ tru: 500, chi: 300, thu: 0 });
});

it('mã trường không dấu, không trùng', () => {
  expect(maTruong('Lý do đề nghị', [])).toBe('LyDoDeNghi');
  expect(maTruong('Lý do', ['LyDo'])).toBe('LyDo2');
  expect(maTruong('123', [])).toBe('Truong');
});

it('tách, gộp người duyệt', () => {
  expect(tachNguoiDuyet('ROLE:QL')).toEqual({ kieu: 'ROLE', ma: 'QL' });
  expect(gopNguoiDuyet('QLTT', 'bỏ')).toBe('QLTT');
  expect(gopNguoiDuyet('ND', 'a,b')).toBe('ND:a,b');
});
