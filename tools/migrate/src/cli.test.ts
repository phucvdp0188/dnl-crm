import { describe, expect, it } from 'vitest';
import { chay } from './chay.js';
import { la_ket_qua, phan_tich } from './cli.js';

describe('chay', () => {
  it('in cách dùng khi thiếu lệnh', async () => {
    expect(await chay([])).toMatchObject({ ma_thoat: 1 });
  });

  it('từ chối lệnh lạ', async () => {
    expect((await chay(['xoa-het'])).thong_bao).toContain('Lệnh không hợp lệ');
  });

  it('báo thiếu tham số bắt buộc', async () => {
    const r = await chay(['extract']);
    expect(r.ma_thoat).toBe(1);
    expect(r.thong_bao).toContain('Thiếu --in');
  });

  it('export-since chưa cài (S8), không giả vờ thành công', async () => {
    expect((await chay(['export-since'])).ma_thoat).toBe(2);
  });

  it('từ chối ghi dữ liệu vào trong repo', async () => {
    const r = await chay(['fake', '--out', 'tmp-du-lieu', '--khach', '5']);
    expect(r.ma_thoat).toBe(1);
    expect(r.thong_bao).toContain('nằm trong repo');
  });
});

describe('phan_tich', () => {
  it('tách cờ và giá trị', () => {
    const p = phan_tich(['load', '--in', 'a', '--cho-phep-du-lieu-that']);
    expect(la_ket_qua(p)).toBe(false);
    if (!la_ket_qua(p)) {
      expect(p.co.get('in')).toBe('a');
      expect(p.co.get('cho-phep-du-lieu-that')).toBe(true);
    }
  });
});
