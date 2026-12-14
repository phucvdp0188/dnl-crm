import { and, eq, like, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ngay_viet_nam } from '@dnl/domain';
import { caiDat, chuKySo, congViec, dichVuCoHan } from '../src/db/schema/index.js';
import { nhacGiaHan } from '../src/gia-han-dich-vu/viec-nhac.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';

let w: CrmWorld;

const HOM_NAY = ngay_viet_nam();
const lech = (n: number, goc = HOM_NAY) => {
  const d = new Date(`${goc}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const loi = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
  return r.body;
};
const taoCks = async (who: string, kh: string, body: object = {}) =>
  ok(
    await w.call(who, 'POST', '/v1/digital-signatures', {
      body: {
        khach_hang_id: kh,
        nha_cung_cap: 'NCC test',
        so_serial: `SR-${Math.random().toString(36).slice(2, 10)}`,
        goi_nam: 'nam_1',
        tu_ngay: lech(-340),
        ...body,
      },
    }),
    201,
  );
const taoDv = async (who: string, kh: string, body: object = {}) =>
  ok(
    await w.call(who, 'POST', '/v1/term-services', {
      body: { khach_hang_id: kh, ten_dv: 'Phần mềm kế toán', den_ngay: lech(20), ...body },
    }),
    201,
  );

beforeAll(async () => {
  w = await createCrmWorld();
}, 120_000);
afterAll(async () => {
  await w.close();
});

describe('chữ ký số', () => {
  it('tạo tự tính hạn = từ ngày + gói − 1 ngày, mã CKS#####', async () => {
    const c = await taoCks('QL', w.kh.K1!, { tu_ngay: '2026-01-15', goi_nam: 'nam_2' });
    expect(c.code).toMatch(/^CKS\d{5}$/);
    expect(c.den_ngay).toBe('2028-01-14');
    expect(c.trang_thai_sd).toBe('dang_dung');
    expect(c.trang_thai_lh).toBe('chua_lien_he');
  });

  it('tình trạng và số ngày còn lại theo hôm nay', async () => {
    const sap = await taoCks('QL', w.kh.K1!, { tu_ngay: lech(-340), goi_nam: 'nam_1' });
    expect(sap.tinh_trang).toBe('sap_het_han');
    expect(sap.con_lai).toBe(24);
    const het = await taoCks('QL', w.kh.K1!, { tu_ngay: lech(-400), goi_nam: 'nam_1' });
    expect(het.tinh_trang).toBe('het_han');
    expect(het.con_lai).toBeLessThan(0);
  });

  it('quyền và phạm vi khách', async () => {
    const c = await taoCks('QL', w.kh.K1!);
    ok(await w.call('NV1', 'GET', `/v1/digital-signatures/${c.id}`));
    loi(await w.call('NV2', 'GET', `/v1/digital-signatures/${c.id}`), 404);
    loi(await w.call('KHA', 'GET', `/v1/digital-signatures/${c.id}`), 403);
    loi(await w.call(null, 'GET', `/v1/digital-signatures/${c.id}`), 401);
    const ds = ok(await w.call('NV2', 'GET', '/v1/digital-signatures?limit=100'));
    expect(ds.rows.some((r: { id: string }) => r.id === c.id)).toBe(false);
    // NV2 không tạo được cho khách K1 (ngoài phạm vi)
    const r = await w.call('NV2', 'POST', '/v1/digital-signatures', {
      body: { khach_hang_id: w.kh.K1, nha_cung_cap: 'x', tu_ngay: lech(-1), goi_nam: 'nam_1' },
    });
    expect([403, 404]).toContain(r.status);
  });

  it('PATCH cần If-Match, sai phiên bản 409, sửa ngày tính lại hạn', async () => {
    const c = await taoCks('QL', w.kh.K1!, { tu_ngay: '2026-03-01', goi_nam: 'nam_1' });
    loi(
      await w.call('QL', 'PATCH', `/v1/digital-signatures/${c.id}`, { body: { ghi_chu: 'a' } }),
      428,
    );
    loi(
      await w.call('QL', 'PATCH', `/v1/digital-signatures/${c.id}`, {
        body: { ghi_chu: 'a' },
        version: c.version + 5,
      }),
      409,
    );
    const m = ok(
      await w.call('QL', 'PATCH', `/v1/digital-signatures/${c.id}`, {
        body: { goi_nam: 'nam_3', den_ngay: null },
        version: c.version,
      }),
    );
    expect(m.den_ngay).toBe('2029-02-28');
  });

  it('gia hạn cùng chứng thư: ghi đè hạn, đẩy lịch sử, đóng việc nhắc', async () => {
    const c = await taoCks('QL', w.kh.K1!, { tu_ngay: lech(-350), goi_nam: 'nam_1' });
    const kq = ok(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:renew`, {
        body: { cach: 'cung', goi_nam: 'nam_2' },
        version: c.version,
      }),
    );
    expect(kq.id).toBe(c.id);
    expect(kq.den_ngay > c.den_ngay).toBe(true);
    expect(kq.lich_su.length).toBe(1);
    expect(kq.trang_thai_lh).toBe('chua_lien_he');
  });

  it('gia hạn cấp mới: bản cũ da_thay_the, bản mới đang dùng, chuỗi thay thế', async () => {
    const c = await taoCks('QL', w.kh.K1!, { tu_ngay: lech(-350) });
    const kq = ok(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:renew`, {
        body: { cach: 'moi', so_serial: 'SERIAL-MOI', goi_nam: 'nam_1' },
        version: c.version,
      }),
    );
    expect(kq.id).not.toBe(c.id);
    expect(kq.so_serial).toBe('SERIAL-MOI');
    expect(kq.thay_the).toBe(c.id);
    expect(kq.trang_thai_sd).toBe('dang_dung');
    const cu = ok(await w.call('QL', 'GET', `/v1/digital-signatures/${c.id}`));
    expect(cu.trang_thai_sd).toBe('da_thay_the');
    expect(cu.thay_bang_id).toBe(kq.id);
    expect(cu.chuoi_thay_the.map((x: { id: string }) => x.id)).toContain(kq.id);
    // bản đã thay thế không gia hạn lại được
    loi(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:renew`, {
        body: { cach: 'cung' },
        version: cu.version,
      }),
      409,
    );
  });

  it('ngừng cần lý do, dùng lại, ngừng hàng loạt', async () => {
    const c = await taoCks('QL', w.kh.K1!);
    loi(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:stop`, {
        body: {},
        version: c.version,
      }),
      400,
    );
    const n = ok(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:stop`, {
        body: { ly_do: 'Khách đổi nhà cung cấp' },
        version: c.version,
      }),
    );
    expect(n.trang_thai_sd).toBe('ngung_su_dung');
    expect(n.trang_thai_lh).toBe('khong_gia_han');
    const l = ok(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:resume`, { version: n.version }),
    );
    expect(l.trang_thai_sd).toBe('dang_dung');

    const a = await taoCks('QL', w.kh.K1!, { tu_ngay: lech(-500) });
    const b = await taoCks('QL', w.kh.K2!, { tu_ngay: lech(-500) });
    const rv = ok(await w.call('QL', 'GET', '/v1/digital-signatures:review?ngay=30'));
    const ids = rv.rows.map((r: { id: string }) => r.id);
    expect(ids).toEqual(expect.arrayContaining([a.id, b.id]));
    const h = ok(
      await w.call('QL', 'POST', '/v1/digital-signatures:bulk-stop', {
        body: { ids: [a.id, b.id], hanh_dong: 'ngung', ly_do: 'Rà soát' },
      }),
    );
    expect(h.so_ban_ghi).toBe(2);
    const sau = ok(await w.call('QL', 'GET', `/v1/digital-signatures/${a.id}`));
    expect(sau.trang_thai_sd).toBe('ngung_su_dung');
  });

  it('xóa mềm cần If-Match', async () => {
    const c = await taoCks('QL', w.kh.K1!);
    loi(await w.call('QL', 'DELETE', `/v1/digital-signatures/${c.id}`), 428);
    ok(await w.call('QL', 'DELETE', `/v1/digital-signatures/${c.id}`, { version: c.version }), 204);
    loi(await w.call('QL', 'GET', `/v1/digital-signatures/${c.id}`), 404);
  });

  it('Idempotency-Key: gửi lại cùng khóa không tạo thêm', async () => {
    const key = 'f4a1d8c0-1111-4222-8333-444455556666';
    const body = {
      khach_hang_id: w.kh.K3,
      nha_cung_cap: 'NCC',
      so_serial: 'IDEM-1',
      tu_ngay: lech(-10),
      goi_nam: 'nam_1',
    };
    const a = ok(await w.call('QL', 'POST', '/v1/digital-signatures', { body, key }), 201);
    const b = await w.call('QL', 'POST', '/v1/digital-signatures', { body, key });
    expect(b.body.id).toBe(a.id);
  });
});

describe('dịch vụ có thời hạn', () => {
  it('tạo, ẩn doi_tac_code khi thiếu GIA_NHAP, lọc phạm vi', async () => {
    const d = await taoDv('QL', w.kh.K1!, { doi_tac_code: 'DT0001', ma_dv: 'DVX' });
    expect(d.code).toMatch(/^DVH\d{5}$/);
    expect(d.con_lai).toBe(20);
    const nv = ok(await w.call('NV1', 'GET', `/v1/term-services/${d.id}`));
    expect('doi_tac_code' in nv).toBe(false);
    const ql = ok(await w.call('QL', 'GET', `/v1/term-services/${d.id}`));
    expect(ql.doi_tac_code).toBe('DT0001');
    loi(await w.call('NV2', 'GET', `/v1/term-services/${d.id}`), 404);
  });

  it('sửa đổi hạn, xóa; thiếu tên dịch vụ báo 400', async () => {
    loi(
      await w.call('QL', 'POST', '/v1/term-services', {
        body: { khach_hang_id: w.kh.K1, den_ngay: lech(5) },
      }),
      400,
    );
    const d = await taoDv('QL', w.kh.K1!);
    const m = ok(
      await w.call('QL', 'PATCH', `/v1/term-services/${d.id}`, {
        body: { den_ngay: lech(200) },
        version: d.version,
      }),
    );
    expect(m.den_ngay).toBe(lech(200));
    ok(await w.call('QL', 'DELETE', `/v1/term-services/${d.id}`, { version: m.version }), 204);
  });
});

describe('danh sách nhắc gia hạn và liên hệ', () => {
  it('gom hai loại, sắp theo ngày còn lại, thống kê, quyền GH_XEM', async () => {
    const c = await taoCks('QL', w.kh.K2!, { tu_ngay: lech(-360) });
    const d = await taoDv('QL', w.kh.K2!, { den_ngay: lech(3) });
    const r = ok(await w.call('QL', 'GET', '/v1/renewals?days=60&limit=200'));
    const refs = r.rows.map((x: { id: string }) => x.id);
    expect(refs).toEqual(expect.arrayContaining([c.id, d.id]));
    const con = r.rows.map((x: { con_lai: number }) => x.con_lai);
    expect([...con].sort((a, b) => a - b)).toEqual(con);
    expect(r.thong_ke.d7).toBeGreaterThanOrEqual(1);
    loi(await w.call('KHA', 'GET', '/v1/renewals'), 403);
    const nv2 = ok(await w.call('NV2', 'GET', '/v1/renewals?days=60&limit=200'));
    expect(nv2.rows.every((x: { khach_hang_id: string }) => x.khach_hang_id === w.kh.K2)).toBe(
      true,
    );
    const nv1 = ok(await w.call('NV1', 'GET', '/v1/renewals?days=60&limit=200'));
    expect(nv1.rows.some((x: { id: string }) => x.id === c.id)).toBe(false);
  });

  it('ghi nhận liên hệ: đã gia hạn đóng việc nhắc, không gia hạn ngừng dịch vụ', async () => {
    const d = await taoDv('QL', w.kh.K3!, { den_ngay: lech(10) });
    const a = ok(
      await w.call('QL', 'POST', `/v1/term-services/${d.id}:contact`, {
        body: { trang_thai_lh: 'da_goi', kenh: 'Gọi điện', ghi_chu: 'Hẹn tuần sau' },
        version: d.version,
      }),
    );
    expect(a.loai).toBe('dv');
    const sau = ok(await w.call('QL', 'GET', `/v1/term-services/${d.id}`));
    expect(sau.trang_thai_lh).toBe('da_goi');
    expect(sau.kenh_nhac_cuoi).toBe('Gọi điện');
    expect(sau.ghi_chu).toContain('Hẹn tuần sau');
    const b = ok(
      await w.call('QL', 'POST', `/v1/term-services/${d.id}:contact`, {
        body: { trang_thai_lh: 'khong_gia_han' },
        version: sau.version,
      }),
    );
    expect(b.version).toBeGreaterThan(sau.version);
    const ngung = ok(await w.call('QL', 'GET', `/v1/term-services/${d.id}`));
    expect(ngung.trang_thai).toBe('ngung');
  });
});

describe('job nhắc gia hạn', () => {
  it('mặc định tắt; bật thì tạo việc một lần mỗi ID@DenNgay và chạy lại không nhân đôi', async () => {
    const c = await taoCks('QL', w.kh.K1!, { tu_ngay: lech(-345) });
    const d = await taoDv('QL', w.kh.K1!, { den_ngay: lech(7), ten_dv: 'Hosting' });

    const tat = await chayHangNgay(w.tdb.db, HOM_NAY);
    expect(tat.nhac_gia_han_bat).toBe(false);
    const dem = async () =>
      (
        await w.tdb.db
          .select({ n: sql<number>`count(*)::int` })
          .from(congViec)
          .where(like(congViec.ky, '%@%'))
      )[0]!.n;
    expect(await dem()).toBe(0);

    await w.tdb.db
      .insert(caiDat)
      .values({ code: 'CD9901', ten: 'NhacGiaHanTuDong', giaTri: 'true' });
    const bat = await chayHangNgay(w.tdb.db, HOM_NAY);
    expect(bat.nhac_gia_han_bat).toBe(true);
    expect(bat.nhac_gia_han_loi).toBe(false);
    const viec = await w.tdb.db
      .select()
      .from(congViec)
      .where(and(like(congViec.ky, '%@%'), eq(congViec.khachHangId, w.kh.K1!)));
    const ky = viec.map((v) => v.ky);
    expect(ky).toEqual(
      expect.arrayContaining([`${c.code}@${c.den_ngay}`, `${d.code}@${d.den_ngay}`]),
    );
    const truoc = await dem();
    await chayHangNgay(w.tdb.db, HOM_NAY);
    expect(await dem()).toBe(truoc);
    const x = viec.find((v) => v.ky === `${d.code}@${d.den_ngay}`)!;
    expect(x.nguoiThucHien).toBe(w.id.NV1);
    expect(x.hanXuLy).toBe(lech(-3, d.den_ngay));
  });

  it('cài đặt: CAIDAT, kiểm giá trị, mặc định như cũ, đổi thì job theo', async () => {
    const macDinh = { moc_nhac: [60, 30, 15, 7, 0], nguong_tao_viec: 30 };
    const duong = '/v1/settings/renewals';
    loi(await w.call(null, 'GET', duong), 401);
    loi(await w.call('QL', 'GET', duong), 403);
    loi(await w.call('NV1', 'PUT', duong, { body: macDinh }), 403);
    expect(ok(await w.call('AD', 'GET', duong))).toEqual(macDinh);
    for (const sai of [
      { moc_nhac: [], nguong_tao_viec: 30 },
      { moc_nhac: [-1], nguong_tao_viec: 30 },
      { moc_nhac: [366], nguong_tao_viec: 30 },
      { moc_nhac: [1.5], nguong_tao_viec: 30 },
      { moc_nhac: Array.from({ length: 11 }, (_, i) => i), nguong_tao_viec: 30 },
      { moc_nhac: [30], nguong_tao_viec: 0 },
      { moc_nhac: [30], nguong_tao_viec: 366 },
      { moc_nhac: [30] },
      { ...macDinh, la: 1 },
    ]) {
      loi(await w.call('AD', 'PUT', duong, { body: sai }), 400);
    }

    // Còn 40 ngày (ngoài ngưỡng cũ) và 90 ngày (ngoài cửa sổ cũ).
    const a = await taoDv('QL', w.kh.K1!, { den_ngay: lech(40), ten_dv: 'Tên miền' });
    const b = await taoDv('QL', w.kh.K1!, { den_ngay: lech(90), ten_dv: 'Email' });
    const viecCua = async (d: { code: string; den_ngay: string }) =>
      (
        await w.tdb.db
          .select()
          .from(congViec)
          .where(eq(congViec.ky, `${d.code}@${d.den_ngay}`))
      ).length;
    const mocCua = async (d: { code: string; den_ngay: string }, moc: number) =>
      (
        await w.tdb.db.execute(
          sql`select 1 from sys.thong_bao where khoa_trung like ${`%gh:${d.code}:${d.den_ngay}:moc${moc}%`}`,
        )
      ).rows.length;

    await chayHangNgay(w.tdb.db, HOM_NAY);
    expect([await viecCua(a), await viecCua(b), await mocCua(b, 90)]).toEqual([0, 0, 0]);

    const moi = ok(
      await w.call('AD', 'PUT', duong, { body: { moc_nhac: [0, 90, 90], nguong_tao_viec: 45 } }),
    );
    expect(moi).toEqual({ moc_nhac: [90, 0], nguong_tao_viec: 45 });
    expect(ok(await w.call('AD', 'GET', duong))).toEqual(moi);
    await chayHangNgay(w.tdb.db, HOM_NAY);
    expect([await viecCua(a), await viecCua(b), await mocCua(b, 90)]).toEqual([1, 0, 1]);

    // Giá trị hỏng trong database (sửa tay, ETL) đọc thành mặc định.
    await w.tdb.db.update(caiDat).set({ giaTri: 'hỏng' }).where(eq(caiDat.ten, 'GH_MocNhac'));
    await w.tdb.db.update(caiDat).set({ giaTri: '-3' }).where(eq(caiDat.ten, 'GH_NguongTaoViec'));
    expect(ok(await w.call('AD', 'GET', duong))).toEqual(macDinh);
  });

  it('kỳ sau khi gia hạn, đổi hạn vẫn được nhắc', async () => {
    const soViec = async (code: string, den_ngay: string) =>
      (
        await w.tdb.db
          .select()
          .from(congViec)
          .where(eq(congViec.ky, `${code}@${den_ngay}`))
      ).length;
    const daLienHe = async (loai: 'digital-signatures' | 'term-services', x: Res['body']) => {
      ok(
        await w.call('QL', 'POST', `/v1/${loai}/${x.id}:contact`, {
          body: { trang_thai_lh: 'da_gia_han' },
          version: x.version,
        }),
      );
      return ok(await w.call('QL', 'GET', `/v1/${loai}/${x.id}`));
    };

    // Gia hạn cùng chứng thư: tới gần hạn mới phải có việc và thông báo theo mốc.
    const c = await taoCks('QL', w.kh.K1!, { tu_ngay: lech(-350) });
    const moi = ok(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:renew`, {
        body: { cach: 'cung', goi_nam: 'nam_1' },
        version: c.version,
      }),
    );
    await nhacGiaHan(w.tdb.db, lech(-7, moi.den_ngay));
    expect(await soViec(c.code, moi.den_ngay)).toBe(1);
    const moc = await w.tdb.db.execute(
      sql`select 1 from sys.thong_bao where khoa_trung = ${`gh:${c.code}:${moi.den_ngay}:moc7`}`,
    );
    expect(moc.rows.length).toBe(1);

    // Sửa hạn chữ ký số, đổi hạn dịch vụ: trạng thái liên hệ của hạn cũ không còn đúng.
    for (const loai of ['digital-signatures', 'term-services'] as const) {
      const x = await daLienHe(
        loai,
        loai === 'term-services'
          ? await taoDv('QL', w.kh.K1!, { den_ngay: lech(50) })
          : await taoCks('QL', w.kh.K1!, { tu_ngay: lech(-320) }),
      );
      expect(x.trang_thai_lh).toBe('da_gia_han');
      const sua = ok(
        await w.call('QL', 'PATCH', `/v1/${loai}/${x.id}`, {
          body: { den_ngay: lech(400) },
          version: x.version,
        }),
      );
      expect(sua.trang_thai_lh).toBe('chua_lien_he');
      await nhacGiaHan(w.tdb.db, lech(390));
      expect(await soViec(sua.code, sua.den_ngay)).toBe(1);
    }

    // Dữ liệu chuyển từ hệ cũ còn ghi `da_gia_han`: chữ ký số vẫn tạo việc (`cks_reminders_`), dịch vụ thì không
    // (`gh_tasks_`).
    const cu = await taoCks('QL', w.kh.K1!, { tu_ngay: lech(-345) });
    const dv = await taoDv('QL', w.kh.K1!, { den_ngay: lech(20) });
    await w.tdb.db.update(chuKySo).set({ trangThaiLh: 'da_gia_han' }).where(eq(chuKySo.id, cu.id));
    await w.tdb.db
      .update(dichVuCoHan)
      .set({ trangThaiLh: 'da_gia_han' })
      .where(eq(dichVuCoHan.id, dv.id));
    await nhacGiaHan(w.tdb.db, HOM_NAY);
    expect([await soViec(cu.code, cu.den_ngay), await soViec(dv.code, dv.den_ngay)]).toEqual([
      1, 0,
    ]);
  });

  it('bảng có dữ liệu như mong đợi (kiểm bằng truy vấn trực tiếp)', async () => {
    const n = await w.tdb.db.select({ n: sql<number>`count(*)::int` }).from(chuKySo);
    const m = await w.tdb.db.select({ n: sql<number>`count(*)::int` }).from(dichVuCoHan);
    expect(n[0]!.n).toBeGreaterThan(5);
    expect(m[0]!.n).toBeGreaterThan(2);
  });
});
