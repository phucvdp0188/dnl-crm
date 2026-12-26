/**
 * K30 menu 36 và phần thiếu của menu 33: sức khỏe hệ thống, kiểm dữ liệu, đối chiếu tệp, cảnh báo sao lưu.
 * Dữ liệu giả, S3 giả.
 */
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { congNo, donHang, khachHang, tepTin, thongBao, users } from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { ghiSaoLuu } from '../src/suc-khoe/trang-thai.js';
import { cauHinhKhoTuEnv, urlKy } from '../src/tep/kho-file.js';
import { createKhachHang, createUser } from './support/factory.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';
import { TEST_S3_ENV } from './support/test-env.js';

let w: CrmWorld;
beforeAll(async () => {
  w = await createCrmWorld(TEST_S3_ENV);
});
afterAll(async () => {
  await w.close();
});

const BI_MAT = [TEST_S3_ENV.FILE_S3_SECRET_ACCESS_KEY, TEST_S3_ENV.FILE_S3_ACCESS_KEY_ID];
// So cả `host:cổng`, không so riêng số cổng: "7070" có thể nằm ngẫu nhiên trong UUID, dấu thời gian.
const KHO_TEP = new URL(TEST_S3_ENV.FILE_S3_ENDPOINT).host;
const khongBiMat = (body: unknown) => {
  const s = JSON.stringify(body);
  for (const b of [...BI_MAT, 'postgres://', 'postgresql://', 'redis://', KHO_TEP]) {
    expect(s).not.toContain(b);
  }
};
const xem = async (url: string) => {
  const r = await w.call('AD', 'GET', url);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r;
};
const canhBaoCua = async (ai: string) =>
  (await w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id[ai]!))).filter(
    (t) => t.link === 'system-health',
  );
/** Ảnh chụp các bảng nghiệp vụ, để chắc việc kiểm không đổi gì. */
const anhChup = async () => {
  const r = await w.tdb.db.execute<{ x: string }>(sql`
    select md5(coalesce((select string_agg(t::text, '|' order by t.id) from crm.khach_hang t), '') ||
               coalesce((select string_agg(t::text, '|' order by t.id) from fin.cong_no t), '') ||
               coalesce((select string_agg(t::text, '|' order by t.id) from sales.don_hang t), '') ||
               coalesce((select string_agg(t::text, '|' order by t.id) from sys.file t), '')) as x`);
  return r.rows[0]!.x;
};

it('chỉ Admin xem được', async () => {
  for (const url of [
    '/v1/system-health',
    '/v1/system-health/data-checks',
    '/v1/system-health/file-checks',
  ]) {
    for (const ai of ['QL', 'TN1', 'NV1', 'KHA', 'NCC']) {
      expect((await w.call(ai, 'GET', url)).status, `${ai} ${url}`).toBe(403);
    }
    expect((await w.call(null, 'GET', url)).status, url).toBe(401);
  }
});

describe('tổng quan và sao lưu', () => {
  it('chưa ghi nhận gì thì không báo; job ghi lần chạy của nó', async () => {
    const truoc = await xem('/v1/system-health');
    expectSchema('SystemHealth', truoc, 200);
    expect(truoc.body).toMatchObject({
      redis: 'ok',
      job_hang_ngay: { lan_cuoi: null, qua_han: false, buoc_loi: [] },
      kho_tep: true,
      sentry: false,
      sao_luu: { db: { trang_thai: 'chua_ghi_nhan' }, tep: { trang_thai: 'chua_ghi_nhan' } },
    });
    expect(truoc.body.database.so_migration).toBeGreaterThan(30);
    khongBiMat(truoc.body);

    const job = await chayHangNgay(w.tdb.db);
    expect(job).toMatchObject({ canh_bao_sao_luu: 0, canh_bao_sao_luu_loi: false });
    const sau = await xem('/v1/system-health');
    expect(sau.body.job_hang_ngay.lan_cuoi).not.toBeNull();
    expect(sau.body.job_hang_ngay.buoc_loi).toEqual([]);
  });

  it('sao lưu lỗi hoặc quá hạn thì báo Admin một lần mỗi ngày', async () => {
    await ghiSaoLuu(w.tdb.db, 'db', 'ok', new Date(Date.now() - 40 * 3_600_000));
    await ghiSaoLuu(w.tdb.db, 'tep', 'ok');
    await ghiSaoLuu(w.tdb.db, 'tep', 'loi');
    const r = await xem('/v1/system-health');
    expectSchema('SystemHealth', r, 200);
    expect(r.body.sao_luu.db.trang_thai).toBe('qua_han');
    expect(r.body.sao_luu.tep).toMatchObject({ trang_thai: 'loi', ket_qua: 'loi' });
    expect(r.body.sao_luu.tep.thanh_cong_cuoi).not.toBeNull();

    expect((await chayHangNgay(w.tdb.db)).canh_bao_sao_luu).toBe(2);
    expect((await chayHangNgay(w.tdb.db)).canh_bao_sao_luu).toBe(0);
    expect((await canhBaoCua('AD')).map((t) => t.tieuDe).sort()).toEqual([
      'Sao lưu cơ sở dữ liệu quá hạn hơn 36 giờ',
      'Sao lưu tệp đính kèm bị lỗi',
    ]);
    expect(await canhBaoCua('QL')).toHaveLength(0);
  });
});

describe('kiểm dữ liệu', () => {
  it('báo dữ liệu sai, không lộ giá trị CCCD, MST, SĐT, không sửa gì', async () => {
    const db = w.tdb.db;
    const khoa = await createUser(db, { username: 'khoa', role: 'NV', status: 'khoa' });
    await createKhachHang(db, { code: 'KH9101' });
    await createKhachHang(db, { code: 'KH9102', nvPhuTrach: khoa });
    await db
      .update(khachHang)
      .set({ cccd: '12345678901', mst: '312345678', sdt: '912345678' })
      .where(eq(khachHang.id, w.kh.K1!));
    await db.insert(congNo).values({
      code: 'CN9001',
      khachHangId: w.kh.K1!,
      nguon: 'nhap_tay',
      ky: '2026-01',
      loaiKy: 'thang',
      ngayDauKy: '2026-01-01',
      soTien: '1000000',
      tongTien: '1000000',
      daThu: '2000000',
      trangThai: 'da_thu',
    });
    await db.insert(donHang).values({ code: 'DH9001', khachHangId: w.kh.K2! });
    await db
      .update(khachHang)
      .set({ ghiChu: 'tep:00000000-0000-4000-8000-000000000000' })
      .where(eq(khachHang.id, w.kh.K3!));

    const truoc = await anhChup();
    const r = await xem('/v1/system-health/data-checks');
    expectSchema('DataChecks', r, 200);
    const theo = new Map<string, { so: number; vi_du: { ma: string }[] }>(
      r.body.nhom.map((n: { ma: string }) => [n.ma, n]),
    );
    const ma = (k: string) => theo.get(k)?.vi_du.map((v) => v.ma);
    expect(ma('kh_chua_co_nguoi')).toEqual(['KH9101']);
    expect(ma('kh_giao_tai_khoan_khoa')).toEqual(['KH9102']);
    for (const k of ['cccd_mat_so_0', 'mst_mat_so_0', 'sdt_mat_so_0']) {
      expect(ma(k), k).toEqual(['KH9001']);
    }
    expect(ma('cong_no_da_thu_lech')).toEqual(['CN9001']);
    expect(ma('cong_no_thu_vuot')).toEqual(['CN9001']);
    expect(ma('don_khong_dong')).toEqual(['DH9001']);
    expect(ma('tep_khong_hop_le')).toEqual(['KH9003']);
    expect(theo.get('it_admin')?.so).toBe(1);
    const s = JSON.stringify(r.body);
    for (const v of ['12345678901', '312345678', '912345678']) expect(s).not.toContain(v);
    khongBiMat(r.body);
    expect(await anhChup()).toBe(truoc);

    await createUser(db, { username: 'ad2', role: 'AD' });
    const sau = await xem('/v1/system-health/data-checks');
    expect(sau.body.nhom.map((n: { ma: string }) => n.ma)).not.toContain('it_admin');
    await db.update(users).set({ status: 'khoa' }).where(eq(users.username, 'ad2'));
  });
});

describe('đối chiếu tệp với kho', () => {
  it('báo tệp mất và lệch kích thước, chia lô theo cursor', async () => {
    const c = cauHinhKhoTuEnv(TEST_S3_ENV)!;
    const noiDung = 'noi dung gia';
    const dat = async (khoa: string) => {
      const res = await fetch(await urlKy(c, 'PUT', khoa, 60), { method: 'PUT', body: noiDung });
      expect(res.status).toBe(200);
    };
    const run = Date.now().toString(36);
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const dong = (n: number, kichThuoc = noiDung.length) => ({
      id: id(n),
      khachHangId: w.kh.K1!,
      loai: 'chung_tu' as const,
      doiTuongId: w.kh.K1!,
      khoa: `kiem/${run}/${n}`,
      tenGoc: `tep-${n}.pdf`,
      contentType: 'application/pdf',
      kichThuoc,
      trangThai: 'san_sang' as const,
    });
    // 101 tệp: tệp 1 đúng, tệp 2 lệch kích thước, còn lại không có object.
    await w.tdb.db
      .insert(tepTin)
      .values([dong(1), dong(2, 999), ...Array.from({ length: 99 }, (_, i) => dong(i + 3))]);
    await dat(`kiem/${run}/1`);
    await dat(`kiem/${run}/2`);

    const truoc = await anhChup();
    const mot = await xem('/v1/system-health/file-checks');
    expectSchema('FileChecks', mot, 200);
    expect(mot.body.so_da_kiem).toBe(100);
    expect(mot.body.next_cursor).toBe(id(100));
    expect(mot.body.loi).toHaveLength(99);
    expect(mot.body.loi[0]).toMatchObject({ id: id(2), loi: 'lech_kich_thuoc' });
    expect(mot.body.loi[1]).toMatchObject({ id: id(3), loi: 'mat' });
    khongBiMat(mot.body);

    const hai = await xem(`/v1/system-health/file-checks?cursor=${mot.body.next_cursor}`);
    expect(hai.body).toMatchObject({ so_da_kiem: 1, next_cursor: null });
    expect((await w.call('AD', 'GET', '/v1/system-health/file-checks?cursor=abc')).status).toBe(
      400,
    );
    expect(await anhChup()).toBe(truoc);
  });
});
