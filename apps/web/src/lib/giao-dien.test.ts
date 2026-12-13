import { describe, expect, it } from 'vitest';
import { doc_giao_dien } from './giao-dien';

describe('doc_giao_dien', () => {
  it('chỉ nhận mẫu đã biết, còn lại về mẫu chính', () => {
    expect(doc_giao_dien('gh')).toBe('gh');
    expect(doc_giao_dien('a')).toBe('a');
    expect(doc_giao_dien(null)).toBe('a');
    expect(doc_giao_dien('xyz')).toBe('a');
  });
});
