import { describe, expect, it } from 'vitest';
import { an_chuoi, an_du_lieu_su_kien } from './an-du-lieu.js';

describe('an_chuoi', () => {
  it('ẩn email, SĐT, MST, CCCD', () => {
    expect(an_chuoi('a.b@x.vn gọi 0912345678 hoặc +84912345678')).toBe(
      '[đã ẩn] gọi [đã ẩn] hoặc [đã ẩn]',
    );
    expect(an_chuoi('MST 0312345678 chi nhánh 0312345678001 CCCD 012345678901')).toBe(
      'MST [đã ẩn] chi nhánh [đã ẩn] CCCD [đã ẩn]',
    );
  });
  it('che token trang và API công khai, giữ phần còn lại của đường dẫn', () => {
    expect(an_chuoi('/doi-chieu/abc.DEF-1 và /bao-gia/t1?x=1')).toBe(
      '/doi-chieu/:token và /bao-gia/:token?x=1',
    );
    expect(an_chuoi('POST /v1/public/reconciliations/xyz_0912345678:respond')).toBe(
      'POST /v1/public/reconciliations/:token:respond',
    );
    expect(an_chuoi('http://api/v1/public/quotes/q9/pdf')).toBe(
      'http://api/v1/public/quotes/:token/pdf',
    );
    expect(an_chuoi('/duyet-bao-cao/bimat9 POST /v1/public/reports/bimat8:decide')).toBe(
      '/duyet-bao-cao/:token POST /v1/public/reports/:token:decide',
    );
    expect(an_chuoi('/reconciliations/123 /v1/quotes/9')).toBe('/reconciliations/123 /v1/quotes/9');
  });
  it('che chữ ký presigned URL của kho file', () => {
    expect(
      an_chuoi('https://x.example/b/k.pdf?X-Amz-Credential=AK%2F1&X-Amz-Signature=ab12 loi'),
    ).toBe('https://x.example/b/k.pdf?X-Amz-Credential=[đã ẩn]&X-Amz-Signature=[đã ẩn] loi');
  });
  it('bỏ query của callback OAuth', () => {
    expect(an_chuoi('GET /v1/integrations/zalo/oauth/callback?code=bimat1&state=bimat2 lỗi')).toBe(
      'GET /v1/integrations/zalo/oauth/callback?[đã ẩn] lỗi',
    );
  });
  it('giữ số ngắn và dài hơn', () => {
    expect(an_chuoi('đơn 12345 tổng 1234567890123456')).toBe('đơn 12345 tổng 1234567890123456');
  });
});

describe('an_du_lieu_su_kien', () => {
  const goc = {
    message: 'lỗi khách 0912345678',
    request: {
      url: 'https://crm/v1/leads?q=0312345678#x',
      method: 'POST',
      headers: { authorization: 'Bearer abc', cookie: 'dnl_rt=1' },
      cookies: { dnl_rt: '1' },
      data: { mat_khau: 'x', ten: 'Nguyễn A' },
      query_string: 'q=1',
    },
    user: { id: 7, email: 'a@b.vn', ip_address: '1.2.3.4' },
    extra: { password: 'p', token: 't', ghi_chu: 'mail a@b.vn', sau: [{ secret: 's' }] },
    exception: { values: [{ value: 'CCCD 012345678901 sai' }] },
  };

  it('bỏ header, cookie, body, query; chỉ giữ url sạch và method', () => {
    const ra = an_du_lieu_su_kien(goc) as typeof goc;
    expect(ra.request).toEqual({ url: 'https://crm/v1/leads', method: 'POST' });
  });
  it('giữ mỗi id người dùng', () => {
    expect((an_du_lieu_su_kien(goc) as { user: unknown }).user).toEqual({ id: '7' });
    expect(an_du_lieu_su_kien({ user: { email: 'a@b.vn' } })).not.toHaveProperty('user');
  });
  it('ẩn khóa bí mật và quét chuỗi lồng nhau, không sửa bản gốc', () => {
    const ra = JSON.stringify(an_du_lieu_su_kien(goc));
    for (const roi of ['0912345678', 'a@b.vn', '012345678901', '"p"', '"t"', '"s"', 'Bearer']) {
      expect(ra).not.toContain(roi);
    }
    expect(goc.message).toContain('0912345678');
  });
  it('ẩn token báo giá công khai trong url', () => {
    const ra = an_du_lieu_su_kien({ request: { url: 'https://crm/bao-gia/abcDEF123?x=1' } });
    expect((ra as { request: { url: string } }).request.url).toBe('https://crm/bao-gia/:token');
  });
  it('che token công khai ở url, breadcrumb và thông điệp lỗi', () => {
    const ra = JSON.stringify(
      an_du_lieu_su_kien({
        message: 'lỗi tại /v1/public/reconciliations/bimat1:respond',
        request: { url: 'https://api/v1/public/quotes/bimat2' },
        breadcrumbs: [{ data: { url: '/v1/public/reconciliations/bimat3/pdf' } }],
        transaction: '/doi-chieu/bimat4',
      }),
    );
    expect(ra).not.toContain('bimat');
  });
  it('che token ở ngữ cảnh lỗi phía server của Next (captureRequestError)', () => {
    const ra = an_du_lieu_su_kien({
      contexts: { nextjs: { request_path: '/khao-sat/bimat5', router_path: '/khao-sat/[token]' } },
    });
    expect(ra.contexts.nextjs.request_path).toBe('/khao-sat/:token');
  });
  it('chịu được null và cấu trúc sâu', () => {
    let s: unknown = 'x';
    for (let i = 0; i < 20; i++) s = { s };
    expect(() => an_du_lieu_su_kien({ a: null, b: s })).not.toThrow();
  });
});
