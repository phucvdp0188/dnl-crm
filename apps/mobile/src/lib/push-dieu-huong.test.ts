import { describe, expect, it, vi } from 'vitest';
import { dichDen, duongDan, taoBoDieuHuong } from './push-dieu-huong';

const ID = '3f2b8c1e-0a4d-4e7f-9b21-6c5d8e9f0a1b';

describe('dichDen', () => {
  it('tasks/<uuid> → màn việc', () => {
    expect(dichDen({ loai: 'cv', link: `tasks/${ID}` })).toEqual({ ten: 'viec', id: ID });
    expect(duongDan({ ten: 'viec', id: ID })).toBe(`/viec/${ID}`);
  });
  it('link khác (chưa có màn) hoặc không có link → tab Thông báo', () => {
    expect(dichDen({ loai: 'bg', link: `quotes/${ID}` })).toEqual({ ten: 'thong-bao' });
    expect(dichDen({ loai: 'ch', link: null })).toEqual({ ten: 'thong-bao' });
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
  it('ra khỏi phiên thì bỏ đích đang chờ', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.nhan('a', data);
    b.datSanSang(false);
    b.datSanSang(true);
    expect(chuyen).not.toHaveBeenCalled();
  });
  it('data lạ bị bỏ', () => {
    const chuyen = vi.fn();
    const b = taoBoDieuHuong(chuyen);
    b.datSanSang(true);
    b.nhan('a', { x: 1 });
    expect(chuyen).not.toHaveBeenCalled();
  });
});
