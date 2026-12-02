import { describe, expect, it } from 'vitest';
import { doiThuLaiSau, lay, LoiApi, thanhLoi, thongDiepLoi } from './loi-api';

const ok = (data: unknown) => ({ data, response: new Response('{}', { status: 200 }) });
const loi = (status: number, error: unknown, headers?: HeadersInit) => ({
  error,
  response: new Response('{}', { status, headers }),
});

describe('thanhLoi', () => {
  it('ưu tiên detail, rồi title, rồi câu mặc định', () => {
    expect(thanhLoi({ code: 'x', detail: 'Chi tiết', title: 'T' }, 400).message).toBe('Chi tiết');
    expect(thanhLoi({ title: 'T' }, 400).message).toBe('T');
    expect(thanhLoi(null, 500).message).toBe('Máy chủ trả lỗi 500. Vui lòng thử lại.');
    expect(thanhLoi({}, 400).code).toBe('loi');
  });
});

describe('lay', () => {
  it('trả data khi thành công', async () => {
    expect(await lay(Promise.resolve(ok({ a: 1 })))).toEqual({ a: 1 });
  });

  it('ném LoiApi theo RFC 7807 khi lỗi', async () => {
    const e = (await lay(
      Promise.resolve(loi(404, { code: 'not_found', detail: 'Không tìm thấy.' })),
    ).catch((x: unknown) => x)) as LoiApi;
    expect(e).toBeInstanceOf(LoiApi);
    expect([e.status, e.code, e.message]).toEqual([404, 'not_found', 'Không tìm thấy.']);
  });

  it('mất mạng thành lỗi mat_ket_noi tiếng Việt', async () => {
    const e = (await lay(Promise.reject(new TypeError('Network request failed'))).catch(
      (x: unknown) => x,
    )) as LoiApi;
    expect([e.status, e.code]).toEqual([0, 'mat_ket_noi']);
    expect(e.message).toContain('Không kết nối được máy chủ');
  });

  it('đọc Retry-After', async () => {
    const e = (await lay(
      Promise.resolve(loi(429, { code: 'login_locked' }, { 'retry-after': '120' })),
    ).catch((x: unknown) => x)) as LoiApi;
    expect(e.thuLaiSau).toBe(120);
    expect(doiThuLaiSau(new Response(null, { headers: { 'retry-after': 'abc' } }))).toBeUndefined();
  });
});

describe('thongDiepLoi', () => {
  it('LoiApi thì lấy message; lỗi lạ thì câu chung', () => {
    expect(thongDiepLoi(new LoiApi(403, 'forbidden', 'Bạn không có quyền.'))).toBe(
      'Bạn không có quyền.',
    );
    expect(thongDiepLoi(new Error('boom'))).toBe('Đã xảy ra lỗi. Vui lòng thử lại.');
  });
});
