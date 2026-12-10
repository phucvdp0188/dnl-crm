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

  it('công nợ khách được lưu và nạp lại (gắn người dùng như dữ liệu khách)', async () => {
    const kho = khoHangDoiBoNho();
    const a = taoCacheOffline({ kho, nguoiHienTai: () => 'u1' });
    const qc = new QueryClient();
    const key = ['cong-no', 'khach', 'k1'];
    await qc.prefetchQuery({
      queryKey: key,
      queryFn: async () => ({ rows: [], tong: { so_dong: 0 } }),
    });
    await a.ghiNgay(qc);
    const qc2 = new QueryClient();
    expect(await a.khoiPhuc(qc2)).toBe(true);
    expect(qc2.getQueryData(key)).toEqual({ rows: [], tong: { so_dong: 0 } });
    const b = taoCacheOffline({ kho, nguoiHienTai: () => 'u2' });
    expect(await b.khoiPhuc(new QueryClient())).toBe(false);
  });

  it('người khác đăng nhập thì không nạp dữ liệu của người trước', async () => {
    const kho = khoHangDoiBoNho();
    await taoCacheOffline({ kho, nguoiHienTai: () => 'u1' }).ghiNgay(await qcCoDuLieu());
    const qc = new QueryClient();
    expect(await taoCacheOffline({ kho, nguoiHienTai: () => 'u2' }).khoiPhuc(qc)).toBe(false);
    expect(qc.getQueryData(['viec', 'cua-toi'])).toBeUndefined();
  });

  it('quá 24 giờ hoặc file hỏng thì bỏ qua', async () => {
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

describe('ghi tuần tự', () => {
  it('xóa chờ lần ghi đang bay: ghi chậm không ghi đè lên bản đã xóa', async () => {
    const goc = khoHangDoiBoNho();
    let mo: () => void = () => undefined;
    const cho = new Promise<void>((r) => (mo = r));
    const kho = {
      doc: goc.doc,
      ghi: async (s: string) => {
        if (s !== '') await cho; // lần ghi dữ liệu bị giữ lại
        await goc.ghi(s);
      },
    };
    const c = taoCacheOffline({ kho, nguoiHienTai: () => 'u1' });
    const qc = await qcCoDuLieu();
    const g = c.ghiNgay(qc);
    const x = c.xoa();
    mo();
    await Promise.all([g, x]);
    expect(goc.gia_tri()).toBe('');
  });

  it('ghi đã xếp hàng sau khi đăng xuất thì không ghi gì', async () => {
    const goc = khoHangDoiBoNho();
    let nguoi: string | null = 'u1';
    const c = taoCacheOffline({ kho: goc, nguoiHienTai: () => nguoi });
    const qc = await qcCoDuLieu();
    const g = c.ghiNgay(qc);
    nguoi = null;
    await g;
    expect(goc.gia_tri()).toBeNull();
  });
});
