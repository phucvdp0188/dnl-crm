import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import {
  banNhap,
  bodyCaiDat,
  bodyGui,
  bodyMauEmail,
  chenBien,
  ketQuaGui,
  lyDoKhoaGui,
  mauCoEmail,
  tuCaiDat,
  tuMauEmail,
} from './quy-tac';

const TT = {
  den: 'a@vi-du.test',
  tieu_de: 'Tiêu đề',
  noi_dung: 'Nội dung',
  bat_gui: true,
  chan: false,
  canh_bao: '',
  thieu_so_no: false,
} as S['TaskEmailStatus'];

describe('soạn và gửi', () => {
  it('ô chưa sửa theo bản nháp mới, ô đã sửa giữ nguyên', () => {
    expect(banNhap({ ...TT, tieu_de: 'Nhắc lại' }, { noi_dung: 'Tôi sửa' })).toEqual({
      den: 'a@vi-du.test',
      tieu_de: 'Nhắc lại',
      noi_dung: 'Tôi sửa',
    });
  });

  it('khóa khi kênh tắt, bị chặn, hoặc thiếu số nợ mà chưa sửa nội dung', () => {
    expect(lyDoKhoaGui(TT, TT.noi_dung)).toBeNull();
    expect(lyDoKhoaGui({ ...TT, bat_gui: false }, 'x')).toMatch(/chưa bật/);
    expect(lyDoKhoaGui({ ...TT, chan: true, canh_bao: 'Đạt giới hạn' }, 'x')).toBe('Đạt giới hạn');
    expect(lyDoKhoaGui({ ...TT, thieu_so_no: true }, ' Nội dung ')).toMatch(/khoản nợ/);
    expect(lyDoKhoaGui({ ...TT, thieu_so_no: true }, 'Đã sửa')).toBeNull();
  });

  it('body: bỏ người nhận trống, xac_nhan theo việc đã xác nhận', () => {
    const v = { den: ' ', tieu_de: ' A ', noi_dung: ' B ' };
    expect(bodyGui(v, false)).toEqual({ tieu_de: 'A', noi_dung: 'B', xac_nhan: false });
    expect(bodyGui({ ...v, den: 'a@b.vn' }, true)).toEqual({
      den: 'a@b.vn',
      tieu_de: 'A',
      noi_dung: 'B',
      xac_nhan: true,
    });
  });

  it('hàng rào chặn không được báo là đã gửi', () => {
    const r = {
      id: 'x',
      lan: 1,
      ok: false,
      ket_qua: 'Lỗi: hàng rào không cho gửi tới địa chỉ này',
    };
    expect(ketQuaGui(r)).toMatchObject({
      tot: false,
      cau: expect.stringMatching(/không được gửi/),
    });
    expect(ketQuaGui({ ...r, ok: true, ket_qua: 'Đang gửi' }).tot).toBe(true);
  });
});

describe('mẫu việc và cài đặt', () => {
  it('chỉ mẫu đang dùng, bật gửi và có nội dung mới gửi hàng loạt được', () => {
    const m = { kich_hoat: true, email_kh_che_do: 'nhan_vien', email_kh_noi_dung: 'x' } as const;
    expect(
      mauCoEmail([
        m,
        { ...m, kich_hoat: false },
        { ...m, email_kh_che_do: 'khong' },
        { ...m, email_kh_noi_dung: ' ' },
        { ...m, email_kh_noi_dung: null },
      ]),
    ).toEqual([m]);
  });

  it('form mẫu trống gửi chế độ không và null; không đổi thì không gửi trường nào', () => {
    const v = tuMauEmail();
    expect(bodyMauEmail(v)).toEqual({
      email_kh_che_do: 'khong',
      email_kh_ngay_gui: null,
      email_kh_tieu_de: null,
      email_kh_noi_dung: null,
    });
    expect(thayDoi(bodyMauEmail(v), bodyMauEmail(v))).toEqual({});
  });

  it('chèn biến tại con trỏ, không có con trỏ thì ở cuối', () => {
    expect(chenBien('ab', 1, 'MST')).toBe('a{{MST}}b');
    expect(chenBien('ab', null, 'MST')).toBe('ab{{MST}}');
    expect(chenBien('ab', 99, 'MST')).toBe('ab{{MST}}');
  });

  it('cài đặt: ngoài khoảng hoặc không phải số nguyên thì null', () => {
    const v = tuCaiDat({
      tu_dong: false,
      toi_da_thang: 3,
      cach_ngay: 0,
      tu_dong_moi_ngay: 40,
      giu_lai: 20,
    } as S['TaskEmailSettings']);
    expect(bodyCaiDat(v)).toMatchObject({ toi_da_thang: 3, cach_ngay: 0 });
    for (const sai of ['', '0', '32', '1.5', '-1']) {
      expect(bodyCaiDat({ ...v, toi_da_thang: sai }), sai).toBeNull();
    }
  });
});
