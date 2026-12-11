import { describe, expect, it, vi } from 'vitest';
import { LoiApi } from './api';
import type { S } from './kieu';
import { coTep, gopTep, tachTep, taiTep, type ViecTaiTep } from './tai-len';

const ID = '0b7f4a52-6f0e-4c1e-9d3a-2f6f6f0f0a11';
const REF = `tep:${ID}`;
const THONG_TIN = { id: ID, tham_chieu: REF } as S['FileInfo'];
const file = new File(['%PDF-gia'], 'to-khai.pdf');
const p = { loai: 'chung_tu' as const, doiTuongId: ID, file, khoa: 'khoa-chon-file' };

const viec = (sua: Partial<ViecTaiTep> = {}) => ({
  khaiBao: vi.fn<ViecTaiTep['khaiBao']>(async () => ({
    file: THONG_TIN,
    tai_len: { method: 'PUT', url: 'http://kho/x', headers: { 'if-none-match': '*' }, het_han: '' },
  })),
  gui: vi.fn<ViecTaiTep['gui']>(async () => new Response(null, { status: 200 })),
  hoanTat: vi.fn<ViecTaiTep['hoanTat']>(async () => THONG_TIN),
  ...sua,
});
const chuaThay = async () => {
  throw new LoiApi(409, 'tep_chua_tai', 'Chưa nhận được nội dung file, hãy tải lại.');
};

describe('taiTep', () => {
  it('khai báo, PUT đúng header không kèm cookie, rồi xác nhận', async () => {
    const v = viec();
    await expect(taiTep(p, v)).resolves.toBe(THONG_TIN);
    expect(v.khaiBao).toHaveBeenCalledWith(
      { loai: 'chung_tu', doi_tuong_id: ID, ten_file: 'to-khai.pdf', kich_thuoc: file.size },
      'khoa-chon-file',
    );
    expect(v.gui).toHaveBeenCalledWith('http://kho/x', {
      method: 'PUT',
      headers: { 'if-none-match': '*' },
      body: file,
      credentials: 'omit',
    });
    expect(v.hoanTat).toHaveBeenCalledWith(ID);
  });

  it('file không hỗ trợ hoặc rỗng: báo lỗi, không gọi máy chủ', async () => {
    const v = viec();
    await expect(taiTep({ ...p, file: new File(['x'], 'a.exe') }, v)).rejects.toThrow(
      'Không nhận loại file này',
    );
    await expect(taiTep({ ...p, file: new File([], 'a.pdf') }, v)).rejects.toThrow('File rỗng');
    expect(v.khaiBao).not.toHaveBeenCalled();
  });

  it('mất mạng khi PUT: báo lỗi rõ; thử lại dùng đúng khóa cũ', async () => {
    const v = viec({
      gui: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
      hoanTat: vi.fn(chuaThay),
    });
    await expect(taiTep(p, v)).rejects.toThrow('Mất kết nối khi đang tải file lên');
    await expect(taiTep(p, v)).rejects.toThrow('Mất kết nối');
    expect(vi.mocked(v.khaiBao).mock.calls.map((c) => c[1])).toEqual([
      'khoa-chon-file',
      'khoa-chon-file',
    ]);
  });

  it('kho đã nhận nhưng mất phản hồi (hoặc từ chối ghi đè): vẫn xong', async () => {
    const mat = viec({
      gui: vi.fn(async () => {
        throw new TypeError('mất phản hồi');
      }),
    });
    await expect(taiTep(p, mat)).resolves.toBe(THONG_TIN);
    const daCo = viec({ gui: vi.fn(async () => new Response(null, { status: 412 })) });
    await expect(taiTep(p, daCo)).resolves.toBe(THONG_TIN);
  });

  it('kho từ chối và chưa có nội dung: nói rõ mã lỗi', async () => {
    const v = viec({
      gui: vi.fn(async () => new Response(null, { status: 403 })),
      hoanTat: vi.fn(chuaThay),
    });
    await expect(taiTep(p, v)).rejects.toThrow('Kho file từ chối (lỗi 403)');
  });
});

describe('tách và ghép trường file', () => {
  it('giữ nguyên phần link đang gõ, kể cả dòng trống ở cuối', () => {
    for (const link of ['', 'https://a.vn/1', 'https://a.vn/1\n', '\n']) {
      expect(tachTep(gopTep([REF], link))).toEqual({ tep: [REF], link });
    }
  });

  it('chỉ tham chiếu đúng dạng mới tách ra', () => {
    expect(tachTep(`tep:sai\n ${REF} `)).toEqual({ tep: [REF], link: 'tep:sai' });
  });

  it('cỡ file', () => {
    expect(coTep(12)).toBe('12 B');
    expect(coTep(20_480)).toBe('20 KB');
    expect(coTep(1.5 * 1024 * 1024)).toBe('1,5 MB');
  });
});
