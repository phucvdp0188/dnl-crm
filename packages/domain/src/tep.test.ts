import { describe, expect, it } from 'vitest';
import { id_tep_trong, KICH_THUOC_TEP_TOI_DA, kiem_tep, tham_chieu_tep } from './tep.js';

const ID = '0f8e0b9a-1c2d-4e5f-8a9b-0c1d2e3f4a5b';

describe('kiem_tep', () => {
  it('đặt loại theo đuôi và giữ tên tiếng Việt', () => {
    expect(kiem_tep({ ten_file: 'C:\\x\\Tờ khai (1).PDF', kich_thuoc: 10 })).toEqual({
      ten_file: 'Tờ khai (1).PDF',
      duoi: 'pdf',
      content_type: 'application/pdf',
      content_disposition:
        'inline; filename="T_ khai (1).PDF"; filename*=UTF-8\'\'T%E1%BB%9D%20khai%20%281%29.PDF',
    });
  });

  it('file không phải PDF, ảnh thì tải về', () => {
    expect(kiem_tep({ ten_file: 'a.xml', kich_thuoc: 1 }).content_disposition).toMatch(
      /^attachment;/,
    );
  });

  it('không cho chèn dấu nháy hay xuống dòng vào header', () => {
    const t = kiem_tep({ ten_file: 'a"\r\nX-A: 1;.pdf', kich_thuoc: 1 });
    expect(t.content_disposition).not.toMatch(/[\r\n]/);
    expect(t.content_disposition).toContain('filename="a_X-A: 1_.pdf"');
  });

  it.each(['a.svg', 'a.html', 'a.exe', 'a', '.pdf', 'a.pdf.js', 'a.constructor'])(
    'từ chối %s',
    (ten_file) => {
      expect(() => kiem_tep({ ten_file, kich_thuoc: 1 })).toThrow(/Không nhận loại file/);
    },
  );

  it.each([0, -1, 1.5, KICH_THUOC_TEP_TOI_DA + 1])('từ chối cỡ %s', (kich_thuoc) => {
    expect(() => kiem_tep({ ten_file: 'a.pdf', kich_thuoc })).toThrow(/File/);
  });

  it('nhận đúng cỡ tối đa, từ chối tên quá dài', () => {
    expect(() => kiem_tep({ ten_file: 'a.pdf', kich_thuoc: KICH_THUOC_TEP_TOI_DA })).not.toThrow();
    expect(() => kiem_tep({ ten_file: `${'a'.repeat(200)}.pdf`, kich_thuoc: 1 })).toThrow(
      /Tên file/,
    );
  });
});

describe('id_tep_trong', () => {
  it('lấy id từ nhiều dòng, bỏ link thường và trùng', () => {
    expect(
      id_tep_trong([`https://drive.example/x\n${tham_chieu_tep(ID)}`, tham_chieu_tep(ID), null]),
    ).toEqual([ID]);
  });

  it.each(['tep:abc', 'TEP:' + ID, `tep:${ID}x`])('tham chiếu sai dạng %s thì lỗi', (v) => {
    expect(() => id_tep_trong([v])).toThrow(/không hợp lệ/);
  });
});
