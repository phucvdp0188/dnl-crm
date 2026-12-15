import { describe, expect, it } from 'vitest';
import { dung_thu } from './mau-thu.js';

describe('khung thư', () => {
  it('bản chữ giữ nguyên nội dung; bản HTML chia đoạn, escape mọi giá trị', () => {
    const noi_dung = 'Kính gửi <b>A & B</b>,\n\n- Phí "tháng"\n- Nợ cũ';
    const { text, html } = dung_thu({ ten_cong_ty: 'Công ty <X>', noi_dung });
    expect(text).toBe(noi_dung);
    expect(html).toContain('<p>Kính gửi &lt;b&gt;A &amp; B&lt;/b&gt;,</p>');
    expect(html).toContain('<p>- Phí &quot;tháng&quot;<br>- Nợ cũ</p>');
    expect(html).toContain('Công ty &lt;X&gt;');
    expect(html).not.toContain('<b>');
  });

  it('nút chỉ nhận link http(s)', () => {
    const co = dung_thu({
      ten_cong_ty: '',
      noi_dung: 'x',
      nut: { chu: 'Xem', url: 'https://example.com/a?b=1&c="d"' },
    });
    expect(co.text).toContain('Xem: https://example.com/a?b=1&c="d"');
    expect(co.html).toContain('href="https://example.com/a?b=1&amp;c=&quot;d&quot;"');
    const khong = dung_thu({
      ten_cong_ty: '',
      noi_dung: 'x',
      nut: { chu: 'Xem', url: 'javascript:alert(1)' },
    });
    expect(khong.html).not.toContain('<a ');
    expect(khong.text).toBe('x');
  });
});
