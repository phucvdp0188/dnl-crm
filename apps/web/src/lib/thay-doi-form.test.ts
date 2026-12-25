import { describe, expect, it } from 'vitest';
import { truongDoi } from './thay-doi-form';

describe('truongDoi', () => {
  it('chỉ trả trường đã đổi', () => {
    expect(truongDoi({ a: 'x', b: 'y' }, { a: 'x', b: 'z' })).toEqual({ b: 'z' });
  });

  it('mảng dòng so theo nội dung', () => {
    const goc = { ds: [{ ten: 'A' }] };
    expect(truongDoi(goc, { ds: [{ ten: 'A' }] })).toEqual({});
    expect(truongDoi(goc, { ds: [{ ten: 'B' }] })).toEqual({ ds: [{ ten: 'B' }] });
  });
});
