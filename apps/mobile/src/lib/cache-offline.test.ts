import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { taoCacheOffline, TUOI_TOI_DA_MS } from './cache-offline';
import { khoHangDoiBoNho } from './hang-doi';

async function qcCoDuLieu() {
  const qc = new QueryClient();
  await qc.prefetchQuery({ queryKey: ['viec', 'cua-toi'], queryFn: async () => ({ rows: [1] }) });
  await qc.prefetchQuery({ queryKey: ['khac'], queryFn: async () => 'bi_mat' });
  return qc;
}

describe('bộ nhớ đệm đọc offline', () => {
  it('lưu rồi nạp lại cho cùng người dùng; chỉ nhóm đọc được phép', async () => {
    const kho = khoHangDoiBoNho();
    const a = taoCacheOffline({ kho, nguoiHienTai: () => 'u1' });
    await a.ghiNgay(await qcCoDuLieu());
    expect(kho.gia_tri()).not.toContain('bi_mat');

    const qc2 = new QueryClient();
    expect(await a.khoiPhuc(qc2)).toBe(true);
    expect(qc2.getQueryData(['viec', 'cua-toi'])).toEqual({ rows: [1] });
    expect(qc2.getQueryData(['khac'])).toBeUndefined();
  });

  it('người khác đăng nhập thì không nạp dữ liệu của người trước', async () => {
    const kho = khoHangDoiBoNho();
    await taoCacheOffline({ kho, nguoiHienTai: () => 'u1' }).ghiNgay(await qcCoDuLieu());
    const qc = new QueryClient();
    expect(await taoCacheOffline({ kho, nguoiHienTai: () => 'u2' }).khoiPhuc(qc)).toBe(false);
    expect(qc.getQueryData(['viec', 'cua-toi'])).toBeUndefined();
  });

  it('quá 7 ngày hoặc file hỏng thì bỏ qua', async () => {
    const kho = khoHangDoiBoNho();
    let t = 0;
    const c = taoCacheOffline({ kho, nguoiHienTai: () => 'u1', bayGio: () => t });
    await c.ghiNgay(await qcCoDuLieu());
    t = TUOI_TOI_DA_MS + 1;
    expect(await c.khoiPhuc(new QueryClient())).toBe(false);
    await kho.ghi('{hỏng');
    expect(await c.khoiPhuc(new QueryClient())).toBe(false);
  });

  it('xóa khi đăng xuất', async () => {
    const kho = khoHangDoiBoNho();
    const c = taoCacheOffline({ kho, nguoiHienTai: () => 'u1' });
    await c.ghiNgay(await qcCoDuLieu());
    await c.xoa();
    expect(await c.khoiPhuc(new QueryClient())).toBe(false);
    expect(kho.gia_tri()).toBe('');
  });

  it('chưa đăng nhập: không ghi, không nạp', async () => {
    const kho = khoHangDoiBoNho();
    const c = taoCacheOffline({ kho, nguoiHienTai: () => null });
    await c.ghiNgay(await qcCoDuLieu());
    expect(kho.gia_tri()).toBeNull();
    expect(await c.khoiPhuc(new QueryClient())).toBe(false);
  });
});
