import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { bangXuatHan, bangXuatLichNam } from './xuat';
import { cacHan, hanTrongKhoang, khoangThang, namCan } from './quy-tac';

type Dong = S['ComplianceCalendar']['rows'][number];

const dong = (code: string, han: [number, string, string][]) =>
  ({
    id: code,
    code,
    ten_viec: `Việc ${code}`,
    loai: 'phap_luat',
    chu_ky: 'thang',
    mang: 'ke_toan',
    ap_dung: null,
    can_cu: null,
    huong_dan: null,
    khong_lui: false,
    ngay_ra_soat: null,
    ten_nguoi_ra_soat: null,
    han: han.map(([thang, goc, h]) => ({ thang, goc, han: h, lui: goc !== h })),
  }) as unknown as Dong;

const gia_tri = (o: unknown) => (o !== null && typeof o === 'object' ? (o as { v: unknown }).v : o);

describe('Excel lịch nghĩa vụ', () => {
  it('bảng năm: hạn cuối tháng năm nhuận vào đúng cột; lùi sang năm sau ghi đủ năm', () => {
    const t = bangXuatLichNam(2028, [
      dong('L1', [
        [2, '2028-02-29', '2028-02-29'],
        [4, '2028-04-30', '2028-05-02'],
        [12, '2028-12-31', '2029-01-02'],
      ]),
    ]);
    const [dau, d, cuoi] = t.hang.map((h) => h.map(gia_tri));
    const cot = (ten: string) => d![dau!.indexOf(ten)];
    expect(cot('T2')).toBe('29/02');
    expect(cot('T4')).toBe('');
    expect(cot('T5')).toBe('02/05');
    expect(cot('T1')).toBe('02/01/2029');
    expect(cot('T12')).toBe('');
    expect(cuoi).toEqual(['Số việc', 1]);
  });

  it('theo tháng: chỉ hạn trong khoảng, đủ ngày tháng năm, gồm hạn lùi từ năm trước', () => {
    const rows = [
      dong('L1', [
        [2, '2028-02-29', '2028-02-29'],
        [3, '2028-03-31', '2028-03-31'],
      ]),
    ];
    const [tu, den] = khoangThang(2028, 2);
    expect([tu, den]).toEqual(['2028-02-01', '2028-02-29']);
    const ds = hanTrongKhoang(cacHan(rows), tu, den);
    const t = bangXuatHan(ds, new Set(), new Map());
    expect(t.hang).toHaveLength(3);
    expect(t.hang[1]!.map(gia_tri).slice(0, 2)).toEqual(['29/02/2028', '29/02/2028']);
    expect(namCan(...khoangThang(2029, 1))).toEqual([2028, 2029]);
  });
});
