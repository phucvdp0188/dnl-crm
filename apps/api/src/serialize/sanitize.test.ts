import { AN_COT_GIA_NHAP, MA_TRAN_MAC_DINH, THUOC_TINH_VAI_TRO, type MaVaiTro } from '@dnl/domain';
import { getTableColumns } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { UserActor } from '../auth/actor.js';
import { defineSystemActor } from '../auth/system-actor.js';
import { baoGiaDong, chiTietDon, dichVu, donHang as bangDonHang } from '../db/schema/index.js';
import { sanitize } from './sanitize.js';
import { stripSecrets } from './strip-secrets.js';

function actor(role: MaVaiTro): UserActor {
  return {
    kind: 'user',
    id: 'u',
    code: 'ND001',
    username: 'u',
    hoTen: 'U',
    email: null,
    roleId: 1,
    roleCode: role,
    roleName: role,
    actorType: THUOC_TINH_VAI_TRO[role].loai,
    phamVi: THUOC_TINH_VAI_TRO[role].pham_vi,
    mang: 'tat_ca',
    khachHangId: null,
    doiTacId: null,
    mustChangePassword: false,
    sessionVersion: 1,
    permissions: MA_TRAN_MAC_DINH[role],
  };
}

const donHang = { id: 'd1', tong_tien: 1000, tong_gia_nhap: 600, loi_nhuan: 400, hoa_hong: 50 };
const khachHang = {
  id: 'k1',
  ten: 'Cty A',
  ghi_chu: 'nội bộ',
  thu_muc_drive: 'x',
  password_hash: 'h',
};
const baoGia = { id: 'b1', kh_token: 't', nguoi_lap: 'u2', tong_tien: 1 };

describe('sanitize (Auth.js:sanitize_)', () => {
  it('Quản lý và Admin có GIA_NHAP: thấy giá nhập', () => {
    for (const r of ['QL', 'AD'] as const) {
      expect(sanitize(actor(r), 'don_hang', donHang)).toEqual(donHang);
    }
  });

  it('Nhân viên, Trưởng nhóm, Khách: không thấy giá nhập, lợi nhuận, hoa hồng', () => {
    for (const r of ['NV', 'TN', 'KH'] as const) {
      expect(sanitize(actor(r), 'don_hang', donHang)).toEqual({ id: 'd1', tong_tien: 1000 });
    }
    expect(sanitize(actor('NV'), 'bao_gia_dong', [{ id: 1, hhncc_muc: 5 }])).toEqual([{ id: 1 }]);
  });

  it('Khách không thấy cột nội bộ; nhân viên thấy', () => {
    expect(sanitize(actor('KH'), 'khach_hang', khachHang)).toEqual({ id: 'k1', ten: 'Cty A' });
    expect(sanitize(actor('NV'), 'khach_hang', khachHang)).toEqual({
      id: 'k1',
      ten: 'Cty A',
      ghi_chu: 'nội bộ',
      thu_muc_drive: 'x',
    });
    expect(sanitize(actor('KH'), 'bao_gia', baoGia)).toEqual({ id: 'b1', tong_tien: 1 });
    expect(sanitize(actor('QL'), 'bao_gia', baoGia)).toEqual({
      id: 'b1',
      nguoi_lap: 'u2',
      tong_tien: 1,
    });
  });

  it('mọi cột ẩn theo giá nhập đều có thật trong schema', () => {
    const bang = {
      dich_vu: dichVu,
      don_hang: bangDonHang,
      chi_tiet_don: chiTietDon,
      bao_gia_dong: baoGiaDong,
    };
    for (const [ten, t] of Object.entries(bang)) {
      const cot = Object.values(getTableColumns(t)).map((c) => c.name);
      for (const an of AN_COT_GIA_NHAP[ten]!) expect(cot, `${ten}.${an}`).toContain(an);
    }
  });

  it('cột bí mật luôn bị bỏ, kể cả với Admin và system actor', () => {
    expect(sanitize(actor('AD'), 'khach_hang', khachHang)).not.toHaveProperty('password_hash');
    const sys = defineSystemActor('test', ['GIA_NHAP']);
    expect(sanitize(sys, 'don_hang', donHang)).toEqual(donHang);
    expect(sanitize(sys, 'x', { a: 1, token_hash: 'h' })).toEqual({ a: 1 });
  });
});

describe('stripSecrets (lưới an toàn cho mọi response)', () => {
  it('xóa sâu cả camelCase và snake_case', () => {
    expect(
      stripSecrets({
        user: {
          id: 1,
          passwordHash: 'x',
          password_salt: 'y',
          nested: [{ tokenHash: 'z', ok: true }],
        },
        refresh_token: 'r',
      }),
    ).toEqual({ user: { id: 1, nested: [{ ok: true }] } });
  });

  it('cho phép khóa được khai báo', () => {
    expect(stripSecrets({ refresh_token: 'r' }, new Set(['refresh_token']))).toEqual({
      refresh_token: 'r',
    });
  });

  it('giữ nguyên Date và giá trị nguyên thủy', () => {
    const d = new Date(0);
    expect(stripSecrets({ d, n: 1, s: 'a', z: null })).toEqual({ d, n: 1, s: 'a', z: null });
    expect(stripSecrets('x')).toBe('x');
  });
});
