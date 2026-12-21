import { describe, expect, it } from 'vitest';
import { LoiApi } from './api';
import type { S } from './kieu';
import {
  docMatKhauTam,
  gocFormSua,
  gocFormTao,
  suaDuocDayDu,
  thanhBodySua,
  thanhBodyTao,
  viLoi,
} from './nguoi-dung';

const tk = (p: Partial<S['UserAccount']> = {}): S['UserAccount'] => ({
  id: '11111111-1111-4111-8111-111111111111',
  code: 'ND001',
  version: 3,
  username: 'a',
  ho_ten: 'An',
  sdt: null,
  email: null,
  vai_tro: 'NV',
  mang: 'ke_toan',
  khach_hang_id: null,
  doi_tac_id: null,
  quan_ly_truc_tiep: null,
  ten_quan_ly: null,
  status: 'hoat_dong',
  must_change_password: false,
  last_login_at: null,
  created_at: null,
  updated_at: null,
  ...p,
});

describe('viLoi', () => {
  it.each(['chi_admin', 'tu_doi_vai_tro', 'vuot_quyen', 'ngoai_mang'])('dịch %s', (code) => {
    const e = viLoi(new LoiApi(403, code, 'raw'));
    expect(e?.message).not.toBe('raw');
    expect(e?.message).toMatch(/[ạảãàáâăêôơư]/);
  });
  it('giữ nguyên mã khác, status khác và null', () => {
    const a = new LoiApi(403, 'khac', 'raw');
    expect(viLoi(a)).toBe(a);
    const b = new LoiApi(409, 'chi_admin', 'raw');
    expect(viLoi(b)).toBe(b);
    expect(viLoi(null)).toBeNull();
  });
  it('ngoai_mang nhắc chọn đúng mảng', () => {
    expect(viLoi(new LoiApi(403, 'ngoai_mang', ''))?.message).toMatch(/mảng/);
  });
});

describe('thanhBodyTao', () => {
  it('rỗng → null, cắt khoảng trắng, mặc định mảng người tạo', () => {
    const v = { ...gocFormTao('phap_ly'), username: ' thu.nv ', ho_ten: ' Thử ' };
    expect(thanhBodyTao(v)).toEqual({
      username: 'thu.nv',
      ho_ten: 'Thử',
      sdt: null,
      email: null,
      vai_tro: 'NV',
      mang: 'phap_ly',
      quan_ly_truc_tiep: null,
    });
  });
  it('Admin luôn mảng tất cả', () => {
    expect(thanhBodyTao({ ...gocFormTao('ke_toan'), vai_tro: 'AD' }).mang).toBe('tat_ca');
  });
});

describe('thanhBodySua', () => {
  it('không đổi gì thì rỗng', () => {
    const g = gocFormSua(tk());
    expect(thanhBodySua({ ...g }, g)).toEqual({});
  });
  it('chỉ gửi trường đổi; xóa SĐT thành null', () => {
    const g = gocFormSua(tk({ sdt: '0901' }));
    expect(thanhBodySua({ ...g, sdt: '', ho_ten: 'Bình' }, g)).toEqual({
      ho_ten: 'Bình',
      sdt: null,
    });
  });
  it('đổi sang Admin kéo theo mảng tất cả', () => {
    const g = gocFormSua(tk());
    expect(thanhBodySua({ ...g, vai_tro: 'AD' }, g)).toEqual({ vai_tro: 'AD', mang: 'tat_ca' });
  });
  it('KH, NCC chỉ sửa họ tên, SĐT, email', () => {
    const g = gocFormSua(tk({ vai_tro: 'KH', mang: 'tat_ca' }));
    expect(suaDuocDayDu('KH')).toBe(false);
    expect(suaDuocDayDu('NCC')).toBe(false);
    expect(suaDuocDayDu('QL')).toBe(true);
    expect(thanhBodySua({ ...g, mang: 'phap_ly', quan_ly: 'x', email: 'a@b.vn' }, g)).toEqual({
      email: 'a@b.vn',
    });
  });
});

describe('docMatKhauTam', () => {
  it('có mật khẩu → hiện; null → bản gửi lại', () => {
    expect(docMatKhauTam({ user: tk(), mat_khau_tam: 'abc' })).toEqual({
      loai: 'moi',
      mat_khau: 'abc',
    });
    expect(docMatKhauTam({ user: tk(), mat_khau_tam: null })).toEqual({ loai: 'gui_lai' });
  });
});
