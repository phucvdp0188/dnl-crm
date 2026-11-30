import { describe, expect, it } from 'vitest';
import { docPdf, LOI_NHAN_PDF } from './tai-tep';

describe('docPdf', () => {
  it('trả nội dung PDF', async () => {
    const tep = await docPdf(async () => new Response('%PDF-1.3'));
    expect(await tep.text()).toBe('%PDF-1.3');
  });

  it('bị ngắt, 204 hoặc rỗng thì báo tiếng Việt', async () => {
    const ca = [
      () => Promise.reject(new TypeError('Failed to fetch')),
      async () => new Response(null, { status: 204 }),
      async () => new Response(''),
    ];
    for (const goi of ca) await expect(docPdf(goi)).rejects.toThrow(LOI_NHAN_PDF);
  });

  it('lỗi của API giữ nguyên câu của máy chủ', async () => {
    const goi = async () => Response.json({ detail: 'Không tìm thấy báo giá.' }, { status: 404 });
    await expect(docPdf(goi)).rejects.toThrow('Không tìm thấy báo giá.');
  });
});
