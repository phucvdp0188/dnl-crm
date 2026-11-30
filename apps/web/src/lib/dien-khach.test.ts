import { describe, expect, it } from 'vitest';
import { dienTrong, goiYTuKhach } from './dien-khach';

type Nguon = Parameters<typeof goiYTuKhach>[0];
const nguon = (khach: object, lien_he: object[] = []) =>
  ({ khach_hang: khach, lien_he }) as unknown as Nguon;

describe('goiYTuKhach', () => {
  const khach = {
    ten_dn: 'Công ty Thử',
    mst: '0100000000',
    dia_chi: null,
    nguoi_dai_dien: 'Đại Diện',
    sdt: '0900000001',
    email: null,
    thue_vat: 'vat_8',
  };

  it('ưu tiên liên hệ chính', () => {
    const lh = [
      { la_chinh: false, ho_ten: 'Phụ', sdt: '0900000002', email: null },
      { la_chinh: true, ho_ten: 'Chính', sdt: '0900000003', email: 'c@example.test' },
    ];
    expect(goiYTuKhach(nguon(khach, lh))).toMatchObject({
      ten_khach: 'Công ty Thử',
      mst: '0100000000',
      dia_chi: '',
      nguoi_lien_he: 'Chính',
      sdt: '0900000003',
      email: 'c@example.test',
      thue_vat: 'vat_8',
    });
  });

  it('không có liên hệ chính thì lấy người đại diện', () => {
    expect(goiYTuKhach(nguon(khach))).toMatchObject({
      nguoi_lien_he: 'Đại Diện',
      sdt: '0900000001',
      email: '',
    });
  });
});

describe('dienTrong', () => {
  it('giữ chữ người dùng gõ, thay giá trị đã tự điền của khách trước', () => {
    const lan1 = dienTrong(
      { ten: '', sdt: 'tự gõ', mst: '' },
      {},
      { ten: 'A', sdt: '1', mst: '9' },
    );
    expect(lan1).toEqual({ ten: 'A', sdt: 'tự gõ', mst: '9' });
    const lan2 = dienTrong(lan1, { ten: 'A', sdt: '1', mst: '9' }, { ten: 'B', sdt: '2', mst: '' });
    expect(lan2).toEqual({ ten: 'B', sdt: 'tự gõ', mst: '' });
    expect(dienTrong(lan2, { ten: 'B', sdt: '2', mst: '' }, {})).toEqual({
      ten: '',
      sdt: 'tự gõ',
      mst: '',
    });
  });
});
