import { describe, expect, it } from 'vitest';
import { hauQuaGan, kiemGan, thanhBodyGan } from './gan';

describe('gắn đơn, dự án vào cơ hội', () => {
  it('body chỉ có phần đã chọn', () => {
    expect(thanhBodyGan({ don: 'd1', duAn: '' })).toEqual({ don_hang_id: 'd1' });
    expect(thanhBodyGan({ don: '', duAn: 'p1' })).toEqual({ du_an_id: 'p1' });
    expect(thanhBodyGan({ don: 'd1', duAn: 'p1' })).toEqual({ don_hang_id: 'd1', du_an_id: 'p1' });
  });
  it('phải chọn ít nhất một', () => {
    expect(kiemGan({ don: '', duAn: '' })).toMatch(/Chọn/);
    expect(kiemGan({ don: 'd1', duAn: '' })).toBeNull();
  });
  it('nói rõ hậu quả theo giai đoạn', () => {
    expect(hauQuaGan('tu_van')).toContain('sang "Thắng"');
    expect(hauQuaGan('thua')).toContain('kể cả đang Thua');
    expect(hauQuaGan('thang')).toContain('giữ nguyên');
  });
});
