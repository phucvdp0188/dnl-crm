import { describe, expect, it } from 'vitest';
import {
  banKeTiep,
  bodyCauHinh,
  bodyQuyTrinh,
  doiCo,
  docMocGiaHan,
  docPhanTram,
  maMoi,
  tabCaiDat,
  tongTrongSo,
  tuQuyTrinh,
} from './quy-tac';

const MAC_DINH = {
  duyet_tn: true,
  duyet_gd: false,
  duyet_kh: true,
  xac_nhan_sau_nop: false,
  nop_cq: true,
  cho_chap_nhan: true,
  bat_buoc_file: true,
};

describe('cài đặt', () => {
  it('tab cấu hình Bảng việc, ma trận quyền, nhắc gia hạn, Zalo và Tin đi chỉ hiện khi có CAIDAT', () => {
    expect(tabCaiDat({ permissions: [] }).map((t) => t.ten)).toEqual([
      'Ngày nghỉ',
      'Quy trình duyệt',
    ]);
    expect(tabCaiDat({ permissions: ['CAIDAT'] })).toHaveLength(7);
  });

  it('mốc nhắc gia hạn: nhận 0 và 365, bỏ trùng, giảm dần; sai thì null', () => {
    expect(docMocGiaHan(' 0, 30;30 365,7 ')).toEqual([365, 30, 7, 0]);
    expect(docMocGiaHan('1 2 3 4 5 6 7 8 9 10')).toHaveLength(10);
    for (const sai of ['', ' , ', '366', '-1', '1.5', 'a', '1 2 3 4 5 6 7 8 9 10 11']) {
      expect(docMocGiaHan(sai), sai).toBeNull();
    }
  });

  it('bỏ nộp cơ quan thì bỏ chờ chấp nhận; ô trống gửi null', () => {
    const v = doiCo(tuQuyTrinh(MAC_DINH), 'nop_cq', false);
    expect(v).toMatchObject({ nop_cq: false, cho_chap_nhan: false, duyet_tn: true });
    expect(bodyQuyTrinh({ ...v, loai_bc: ' GTGT ' })).toMatchObject({
      loai_bc: 'GTGT',
      ky: null,
      ghi_chu: null,
    });
  });

  it('tổng trọng số chỉ tính nhóm đang bật cộng chất lượng', () => {
    const nhom = [
      { id: 'a', ten: 'A', w: 60, bat: true },
      { id: 'b', ten: 'B', w: 30, bat: false },
    ];
    expect(tongTrongSo({ w_cl: 40, nhom })).toBe(100);
  });

  it('không gửi loại cột; mã mới không trùng', () => {
    const cot = {
      id: 'c1',
      ten: ' Cột ',
      nhom: 'a',
      loai: 'mau' as const,
      bat: true,
      kpi: true,
      duyet: false,
      mau: ['M1'],
    };
    expect(bodyCauHinh({ w_cl: 0, nhom: [], cot: [cot] }).cot[0]).not.toHaveProperty('loai');
    expect(maMoi('c', ['c1', 'c2'])).toBe('c3');
    expect(docPhanTram('250')).toBe(100);
    expect(docPhanTram('')).toBe(0);
  });

  it('bản kế tiếp là tháng nhỏ nhất sau tháng đang sửa', () => {
    const ban = [{ tu_ky: '2027-06' }, { tu_ky: '2027-03' }, { tu_ky: '2027-01' }];
    expect(banKeTiep(ban, '2027-01')).toBe('2027-03');
    expect(banKeTiep(ban, '2027-06')).toBeNull();
  });
});
