import { describe, expect, it } from 'vitest';
import { an_token } from './an-token';

describe('an_token', () => {
  it('che token trang và API công khai ở mọi độ sâu', () => {
    expect(
      an_token({
        request: { url: 'https://a.test/doi-chieu/abc.DEF-1' },
        breadcrumbs: [{ data: { url: '/v1/public/reconciliations/xyz:respond', status: 200 } }],
        to: '/bao-gia/t1?x=1',
        api: 'http://localhost:3001/v1/public/quotes/q9/pdf',
      }),
    ).toEqual({
      request: { url: 'https://a.test/doi-chieu/:token' },
      breadcrumbs: [{ data: { url: '/v1/public/reconciliations/:token:respond', status: 200 } }],
      to: '/bao-gia/:token?x=1',
      api: 'http://localhost:3001/v1/public/quotes/:token/pdf',
    });
  });
  it('không đụng đường dẫn khác', () => {
    expect(an_token('/reconciliations/123')).toBe('/reconciliations/123');
  });
});
