import { describe, expect, it, vi } from 'vitest';
import { dichDen, duongDan, HAN_CHO_MS, taoBoDieuHuong } from './push-dieu-huong';

const ID = '3f2b8c1e-0a4d-4e7f-9b21-6c5d8e9f0a1b';

describe('dichDen', () => {
  it('tasks/<uuid> → màn việc', () => {
    expect(dichDen({ loai: 'cv', link: `tasks/${ID}` })).toEqual({ ten: 'viec', id: ID });
    expect(duongDan({ ten: 'viec', id: ID })).toBe(`/viec/${ID}`);
  });
  it('link khác (chưa có màn) hoặc không có link → tab Thông báo', () => {
    expect(dichDen({ loai: 'bg', link: `quotes/${ID}` })).toEqual({ ten: 'thong-bao' });
    expect(dichDen({ loai: 'hd', link: null })).toEqual({ ten: 'thong-bao' });
    expect(duongDan({ ten: 'thong-bao' })).toBe('/(tabs)/thong-bao');
  });
  it.each([
    [`tasks/../../x`],
    ['tasks/abc'],
    [`tasks/${ID}/extra`],
    [`https://evil.vn/tasks/${ID}`],
    [`/tasks/${ID}`],
    [`TASKS/${ID}`],
    [`tasks/${'a'.repeat(36)}`],
  ])('link độc hoặc sai dạng %s không dựng đường dẫn', (link) => {
    expect(dichDen({ loai: 'cv', link })).toEqual({ ten: 'thong-bao' });
  });
  it.each([[null], [undefined], ['x'], [5], [[]], [{}], [{ link: `tasks/${ID}` }], [{ loai: 1 }]])(
    'data không hợp lệ %j → không điều hướng',
    (d) => {
      expect(dichDen(d)).toBeNull();
    },
  );
});

describe('cơ hội', () => {
  it('leads/<uuid> → màn cơ hội', () => {
    const d = dichDen({ loai: 'ch', link: `leads/${ID}` });
    expect(d).toEqual({ ten: 'co-hoi', id: ID });
    expect(duongDan(d!, ['CO_HOI'])).toBe(`/co-hoi/${ID}`);
  });
  it('nhắc hẹn (loai ch, không link) → tab Cơ hội', () => {
    const d = dichDen({ loai: 'ch', link: null });
    expect(d).toEqual({ ten: 'tab-co-hoi' });
    expect(duongDan(d!, ['CO_HOI'])).toBe('/(tabs)/co-hoi');
  });
  it('không có quyền CO_HOI → tab Thông báo', () => {
    expect(duongDan({ ten: 'tab-co-hoi' }, ['KH_XEM'])).toBe('/(tabs)/thong-bao');
    expect(duongDan({ ten: 'co-hoi', id: ID }, [])).toBe('/(tabs)/thong-bao');
  });
  it('link cơ hội sai dạng → không dựng đường dẫn', () => {
    expect(dichDen({ loai: 'cv', link: 'leads/../x' })).toEqual({ ten: 'thong-bao' });
    expect(dichDen({ loai: 'cv', link: `leads/${'a'.repeat(36)}` })).toEqual({ ten: 'thong-bao' });
  });
});

describe('bộ điều hướng chờ phiên', () => {
  const data = { loai: 'cv', link: `tasks/${ID}` };
  it('sẵn sàng: chuyển ngay', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.datSanSang(true);
    b.nhan('a', data);
    expect(chuyen).toHaveBeenCalledWith({ ten: 'viec', id: ID });
  });
  it('chưa sẵn sàng: giữ, vào app thì phát đúng một lần', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.nhan('a', data);
    expect(chuyen).not.toHaveBeenCalled();
    b.datSanSang(true);
    b.datSanSang(true);
    expect(chuyen).toHaveBeenCalledTimes(1);
  });
  it('cùng id không xử lý lặp (listener + lần mở app)', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.datSanSang(true);
    b.nhan('a', data);
    b.nhan('a', data);
    expect(chuyen).toHaveBeenCalledTimes(1);
  });
  it('đăng xuất thì bỏ đích đang chờ', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.datSanSang(false, 'a');
    b.nhan('x', data, 'a');
    b.datSanSang(false, null);
    b.datSanSang(true, 'a');
    expect(chuyen).not.toHaveBeenCalled();
  });
  it('khởi động nguội: đích giữ qua lần datSanSang(false) lúc đang tải', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.nhan('a', data);
    b.datSanSang(false);
    b.datSanSang(true, 'u');
    expect(chuyen).toHaveBeenCalledTimes(1);
  });
  it('người khác đăng nhập sau không nhận đích của người trước', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.datSanSang(false, 'a');
    b.nhan('x', data, 'a');
    b.datSanSang(false, 'b');
    b.datSanSang(true, 'b');
    expect(chuyen).not.toHaveBeenCalled();
  });
  it('đích gắn người: chỉ phát cho đúng người', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.nhan('x', data, 'a');
    b.datSanSang(true, 'b');
    expect(chuyen).not.toHaveBeenCalled();
  });
  it('quá hạn thì bỏ', () => {
    const chuyen = vi.fn();
    let t = 1000;
    const b = taoBoDieuHuong(chuyen, () => t);
    b.nhan('x', data);
    t += HAN_CHO_MS + 1;
    b.datSanSang(true, 'u');
    expect(chuyen).not.toHaveBeenCalled();
  });
  it('trong hạn thì phát', () => {
    const chuyen = vi.fn();
    let t = 1000;
    const b = taoBoDieuHuong(chuyen, () => t);
    b.nhan('x', data);
    t += HAN_CHO_MS - 1;
    b.datSanSang(true, 'u');
    expect(chuyen).toHaveBeenCalledTimes(1);
  });
  it('data lạ bị bỏ', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.datSanSang(true);
    b.nhan('a', { x: 1 });
    expect(chuyen).not.toHaveBeenCalled();
  });
});
