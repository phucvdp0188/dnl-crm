/**
 * S7-CN lát e-API: đối chiếu, nhắc nợ, gia hạn, rủi ro nợ và hai bước job (`nhac_no`, `rui_ro_no`).
 * Dữ liệu giả; ngày tính theo hôm nay để không phụ thuộc đồng hồ.
 */
import { cong_ngay, ngay_viet_nam } from '@dnl/domain';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditLog,
  congNo,
  congViec,
  doiChieu,
  donHang,
  giaHanTt,
  khachHang,
  nhacNo,
  publicLink,
  ruiRoNo,
} from '../src/db/schema/index.js';
import { HopThuGia } from '../src/cong-no/email-sender.js';
import { guiTinCho } from '../src/tich-hop/hang-doi/tin-di.worker.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
const HOM_NAY = ngay_viet_nam();
const lui = (n: number) => cong_ngay(HOM_NAY, -n);
let seq = 0;

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};

const taoNo = async (khachId: string, tong: number, han: string, maDv: string | null = null) => {
  const [r] = await w.tdb.db
    .insert(congNo)
    .values({
      code: `CNV${String(++seq).padStart(5, '0')}`,
      khachHangId: khachId,
      nguon: 'no_cu',
      maDv,
      ky: '2026-04',
      loaiKy: 'thang',
      ngayDauKy: '2026-04-01',
      soTien: String(tong),
      tongTien: String(tong),
      hanTt: han,
      trangThai: 'chua_thu',
    })
    .returning();
  return r!;
};
const doiNo = async (id: string) =>
  (await w.tdb.db.select().from(congNo).where(eq(congNo.id, id)))[0]!;
const cong = (method: 'GET' | 'POST', url: string, body?: object) =>
  w.call(null, method, url, { key: null, ...(body ? { body } : {}) });
const tokenCua = (link: string) => link.split('/doi-chieu/')[1]!;

/** Chờ đến khi có một giao dịch đang đứng đợi khóa (yêu cầu song song đã tới chỗ bị chặn). */
const choBiKhoa = async () => {
  for (let i = 0; i < 100; i++) {
    const r = await w.tdb.db.execute<{
      n: number;
    }>(sql`select count(*)::int as n from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'`);
    if (r.rows[0]!.n > 0) return;
    await new Promise((x) => setTimeout(x, 50));
  }
  throw new Error('Không thấy giao dịch nào đợi khóa');
};
const nhatKy = (action: string, entityId: string) =>
  w.tdb.db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.action, action), eq(auditLog.entityId, entityId)));
const taoKhach = async (code: string, them: Partial<typeof khachHang.$inferInsert> = {}) =>
  (
    await w.tdb.db
      .insert(khachHang)
      .values({ code, tenDn: `Khách ${code}`, nvPhuTrach: w.id.NV1!, ...them })
      .returning({ id: khachHang.id })
  )[0]!.id;

let no1: { id: string; version: number };
let no2: { id: string; version: number };

beforeAll(async () => {
  w = await createCrmWorld();
  const db = w.tdb.db;
  await db.update(khachHang).set({ email: 'k1@example.test' }).where(eq(khachHang.id, w.kh.K1!));
  no1 = await taoNo(w.kh.K1!, 1_000_000, lui(40));
  no2 = await taoNo(w.kh.K1!, 500_000, lui(100));
  await taoNo(w.kh.K2!, 700_000, lui(20));
});
afterAll(async () => {
  await w.close();
});

describe('sổ chi tiết', () => {
  it('QL xem được; NV ngoài phạm vi 404; mảng bị giới hạn 403; khách hàng 403', async () => {
    const r = await w.call('QL', 'GET', `/v1/customers/${w.kh.K1}/ledger`);
    expectSchema('Ledger', r, 200);
    expect(r.body.dong.length).toBeGreaterThanOrEqual(2);
    expect((await w.call('NV1', 'GET', `/v1/customers/${w.kh.K3}/ledger`)).status).toBe(404);
    const pl = await w.call('PL', 'GET', `/v1/customers/${w.kh.K1}/ledger`);
    expect(pl.status).toBe(403);
    expect(pl.body.code).toBe('can_mang_tat_ca');
    expect((await w.call('KHA', 'GET', `/v1/customers/${w.kh.K1}/ledger`)).status).toBe(403);
  });
});

describe('biên bản đối chiếu', () => {
  let dc: { id: string; version: number; code: string };

  it('xem trước không ghi; lập cần CN_LAP và Idempotency-Key; gửi lại cùng key không tạo thêm', async () => {
    const xt = await w.call('QL', 'POST', '/v1/reconciliations:preview', {
      body: { khach_hang_id: w.kh.K1 },
      key: null,
    });
    expectSchema('ReconciliationPreview', xt, 200);
    expect(xt.body.cuoi_ky).toBe(1_500_000);

    expect((await w.call('NV1', 'POST', '/v1/reconciliations', { body: { khach_hang_id: w.kh.K1 } })).status).toBe(403); // prettier-ignore
    expect((await w.call('QL', 'POST', '/v1/reconciliations', { body: { khach_hang_id: w.kh.K1 }, key: null })).status).toBe(400); // prettier-ignore
    expect((await w.call('PL', 'POST', '/v1/reconciliations', { body: { khach_hang_id: w.kh.K1 } })).status).toBe(403); // prettier-ignore

    const key = 'dc-create-key-0001';
    const r1 = await w.call('QL', 'POST', '/v1/reconciliations', { body: { khach_hang_id: w.kh.K1 }, key }); // prettier-ignore
    expectSchema('ReconciliationDetail', r1, 201);
    expect(r1.headers.etag).toBe(`"${r1.body.version}"`);
    expect(r1.body).toMatchObject({ trang_thai: 'nhap', cuoi_ky: 1_500_000 });
    const r2 = await w.call('QL', 'POST', '/v1/reconciliations', { body: { khach_hang_id: w.kh.K1 }, key }); // prettier-ignore
    expect(r2.headers['idempotency-replayed']).toBe('true');
    expect(r2.body.id).toBe(r1.body.id);
    dc = r1.body;

    const ds = ok(await w.call('QL', 'GET', `/v1/reconciliations?khach_hang_id=${w.kh.K1}`));
    expectSchema('ReconciliationPage', { status: 200, body: ds, headers: {} }, 200);
    expect(ds.rows).toHaveLength(1);
    expect((await w.call('NV2', 'GET', `/v1/reconciliations/${dc.id}`)).status).toBe(404);
    expect((await w.call('PL', 'GET', `/v1/reconciliations/${dc.id}`)).status).toBe(403);
  });

  it('PDF nội bộ', async () => {
    const res = await w.app.inject({
      method: 'GET',
      url: `/v1/reconciliations/${dc.id}/pdf`,
      headers: { authorization: `Bearer ${w.token.QL}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('chưa gửi: khách không xem được; gửi cần If-Match; trang công khai không lộ trường nội bộ', async () => {
    const url = `/v1/reconciliations/${dc.id}:send`;
    expect((await w.call('QL', 'POST', url, { body: { kenh: 'zalo_tay' } })).status).toBe(428);
    expect((await w.call('QL', 'POST', url, { body: { kenh: 'zalo_tay' }, version: dc.version + 5 })).status).toBe(409); // prettier-ignore
    expect((await w.call('NV1', 'POST', url, { body: { kenh: 'zalo_tay' }, version: dc.version })).status).toBe(403); // prettier-ignore

    const g = await w.call('QL', 'POST', url, { body: { kenh: 'zalo_tay' }, version: dc.version });
    expectSchema('ReconciliationSendResult', g, 200);
    expect(g.body.doi_chieu.trang_thai).toBe('da_gui');
    expect(g.body.link).toMatch(/\/doi-chieu\/[A-Za-z0-9_-]{43}$/);
    expect(g.body.noi_dung_mau).toContain(g.body.link);
    const [luu] = await w.tdb.db.select().from(publicLink).where(eq(publicLink.doiTuongId, dc.id));
    expect(luu!.tokenHash).not.toContain(tokenCua(g.body.link));

    const tk = tokenCua(g.body.link);
    const xem = await cong('GET', `/v1/public/reconciliations/${tk}`);
    expectSchema('PublicReconciliation', xem, 200);
    expect(xem.headers['cache-control']).toContain('no-store');
    const json = JSON.stringify(xem.body);
    for (const cam of ['khach_hang_id', 'nguoi_lap', w.kh.K1!, w.id.QL!]) {
      expect(json).not.toContain(cam);
    }
    const pdf = await w.app.inject({ method: 'GET', url: `/v1/public/reconciliations/${tk}/pdf` });
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    // Gửi lại: link cũ bị thu hồi.
    const g2 = await w.call('QL', 'POST', url, {
      body: { kenh: 'email' },
      version: g.body.doi_chieu.version,
    });
    expect(g2.status).toBe(200);
    expect((await cong('GET', `/v1/public/reconciliations/${tk}`)).status).toBe(404);
    expect((await cong('GET', `/v1/public/reconciliations/${tokenCua(g2.body.link)}`)).status).toBe(200); // prettier-ignore
    dc = { ...dc, version: g2.body.doi_chieu.version };
    (dc as { token?: string }).token = tokenCua(g2.body.link);
  });

  it('hai yêu cầu đồng ý cùng lúc: cùng kết quả; quyết định khác sau đó 409', async () => {
    const tk = (dc as { token?: string }).token!;
    const url = `/v1/public/reconciliations/${tk}:respond`;
    const body = { quyet_dinh: 'dong_y', ten: 'Kế toán trưởng khách' };
    const [a, b] = await Promise.all([cong('POST', url, body), cong('POST', url, body)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.trang_thai).toBe('khach_dong_y');
    expect(b.body.trang_thai).toBe('khach_dong_y');
    const khac = await cong('POST', url, { quyet_dinh: 'chenh_lech', y_kien: 'Khác' });
    expect(khac.status).toBe(409);
    expect(khac.body.code).toBe('doi_chieu_da_phan_hoi');
    const sau = ok(await w.call('QL', 'GET', `/v1/reconciliations/${dc.id}`));
    expect(sau).toMatchObject({
      trang_thai: 'khach_dong_y',
      kh_ten: 'Kế toán trưởng khách (qua link)',
    });
    // Báo NV phụ trách (khách K1) trong app.
    const tb = await w.call('NV1', 'GET', '/v1/notifications');
    expect(JSON.stringify(tb.body)).toContain(dc.code);
    const [a1] = await nhatKy('doi_chieu.khach_dong_y', dc.id);
    expect(a1!.after).toMatchObject({ kh_ten: 'Kế toán trưởng khách (qua link)' });

    // Đã phản hồi vẫn hết hạn theo link.
    await w.tdb.db.update(publicLink).set({ hetHan: '2020-01-01' }).where(eq(publicLink.doiTuongId, dc.id)); // prettier-ignore
    for (const r of [
      await cong('GET', `/v1/public/reconciliations/${tk}`),
      await cong('POST', url, body),
    ]) {
      expect(r.status).toBe(410);
    }
  });

  it('báo chênh lệch cần ý kiến hoặc số tiền; xử lý chỉ khi có chênh lệch; gửi lại biên bản đã chốt cần gui_lai', async () => {
    const tao = await w.call('QL', 'POST', '/v1/reconciliations', {
      body: { khach_hang_id: w.kh.K2 },
    });
    expect(tao.status).toBe(201);
    const id = tao.body.id as string;
    const gui = await w.call('QL', 'POST', `/v1/reconciliations/${id}:send`, {
      body: { kenh: 'ghi_nhan' },
      version: tao.body.version,
    });
    const url = `/v1/public/reconciliations/${tokenCua(gui.body.link)}:respond`;
    expect((await cong('POST', url, { quyet_dinh: 'chenh_lech' })).status).toBe(400);
    const cl = await cong('POST', url, { quyet_dinh: 'chenh_lech', so_tien: 600_000, y_kien: 'Đã trả 100k' }); // prettier-ignore
    expect(cl.body.trang_thai).toBe('co_chenh_lech');

    const ct = ok(await w.call('QL', 'GET', `/v1/reconciliations/${id}`));
    const xl = `/v1/reconciliations/${id}:resolve`;
    expect((await w.call('QL', 'POST', xl, { body: { xu_ly: '' }, version: ct.version })).status).toBe(400); // prettier-ignore
    const r = await w.call('QL', 'POST', xl, { body: { xu_ly: 'Đã đối soát, khách đúng' }, version: ct.version }); // prettier-ignore
    expectSchema('ReconciliationDetail', r, 200);
    expect(r.body.trang_thai).toBe('da_xu_ly');
    const lai = await w.call('QL', 'POST', xl, { body: { xu_ly: 'x' }, version: r.body.version });
    expect(lai.status).toBe(409);

    const guiLai = `/v1/reconciliations/${id}:send`;
    const chot = await w.call('QL', 'POST', guiLai, { body: { kenh: 'email' }, version: r.body.version }); // prettier-ignore
    expect(chot.status).toBe(409);
    expect(chot.body.code).toBe('doi_chieu_da_chot');
    const mo = await w.call('QL', 'POST', guiLai, { body: { kenh: 'email', gui_lai: true }, version: r.body.version }); // prettier-ignore
    expect(mo.status).toBe(200);
    expect(mo.body.doi_chieu).toMatchObject({ trang_thai: 'da_gui', kh_ten: null, xu_ly: null });
    const gl = await nhatKy('doi_chieu.gui_lai', id);
    expect(gl.at(-1)!.before).toMatchObject({
      trang_thai: 'da_xu_ly',
      kh_so_tien: 600_000,
      kh_y_kien: 'Đã trả 100k',
      xu_ly: 'Đã đối soát, khách đúng',
    });
  });

  it('link bị thu hồi trong lúc phản hồi đang đợi khóa: 404, không ghi', async () => {
    const tao = ok(await w.call('QL', 'POST', '/v1/reconciliations', { body: { khach_hang_id: w.kh.K2 } }), 201); // prettier-ignore
    const gui = await w.call('QL', 'POST', `/v1/reconciliations/${tao.id}:send`, {
      body: { kenh: 'zalo_tay' },
      version: tao.version,
    });
    const url = `/v1/public/reconciliations/${tokenCua(gui.body.link)}:respond`;
    let dang!: Promise<Res>;
    await w.tdb.db.transaction(async (tx) => {
      await tx.select().from(doiChieu).where(eq(doiChieu.id, tao.id)).for('update');
      dang = cong('POST', url, { quyet_dinh: 'dong_y' });
      await choBiKhoa();
      await tx.update(publicLink).set({ thuHoiLuc: new Date() }).where(eq(publicLink.doiTuongId, tao.id)); // prettier-ignore
    });
    expect((await dang).status).toBe(404);
    const [sau] = await w.tdb.db.select().from(doiChieu).where(eq(doiChieu.id, tao.id));
    expect(sau!.trangThai).toBe('da_gui');
  });

  it('sổ chi tiết: đơn không có ngày đăng ký lấy ngày tạo theo giờ Việt Nam', async () => {
    const khach = await taoKhach('KH9200');
    await w.tdb.db.insert(donHang).values({
      code: 'DHV9200',
      khachHangId: khach,
      tongTien: '100000',
      createdAt: new Date('2026-01-01T18:00:00Z'),
    });
    const r = ok(await w.call('QL', 'GET', `/v1/customers/${khach}/ledger`));
    expect(JSON.stringify(r.dong)).toContain('2026-01-02');
    expect(JSON.stringify(r.dong)).not.toContain('2026-01-01');
  });

  it('token sai: 404; link quá hạn: 410', async () => {
    expect((await cong('GET', `/v1/public/reconciliations/${'a'.repeat(43)}`)).status).toBe(404);
    expect((await cong('GET', '/v1/public/reconciliations/ngan')).status).toBe(404);
    const tao = await w.call('QL', 'POST', '/v1/reconciliations', {
      body: { khach_hang_id: w.kh.K3 },
    });
    const gui = await w.call('QL', 'POST', `/v1/reconciliations/${tao.body.id}:send`, {
      body: { kenh: 'zalo_tay' },
      version: tao.body.version,
    });
    const tk = tokenCua(gui.body.link);
    await w.tdb.db.update(publicLink).set({ hetHan: '2020-01-01' }).where(eq(publicLink.doiTuongId, tao.body.id)); // prettier-ignore
    expect((await cong('GET', `/v1/public/reconciliations/${tk}`)).status).toBe(410);
    expect((await cong('POST', `/v1/public/reconciliations/${tk}:respond`, { quyet_dinh: 'dong_y' })).status).toBe(410); // prettier-ignore
  });
});

describe('nhắc nợ', () => {
  it('hàng đợi: QL thấy K1, K2; NV1 chỉ K1; mảng bị giới hạn 403', async () => {
    const r = await w.call('QL', 'GET', '/v1/dunning/queue');
    expectSchema('DunningQueue', r, 200);
    const ids = r.body.rows.map((x: { khach_hang_id: string }) => x.khach_hang_id);
    expect(ids).toEqual(expect.arrayContaining([w.kh.K1, w.kh.K2]));
    expect(r.body.rows[0].khach_hang_id).toBe(w.kh.K1); // trễ lớn nhất lên đầu
    const nv = ok(await w.call('NV1', 'GET', '/v1/dunning/queue'));
    expect(nv.rows.map((x: { khach_hang_id: string }) => x.khach_hang_id)).toEqual([w.kh.K1]);
    expect((await w.call('PL', 'GET', '/v1/dunning/queue')).status).toBe(403);
  });

  it('gửi tay: trả nội dung mẫu và ghi nhật ký; ngoài phạm vi 403; không nợ 400', async () => {
    const url = `/v1/customers/${w.kh.K1}/dunning:send`;
    const r = await w.call('NV1', 'POST', url);
    expectSchema('DunningSendResult', r, 200);
    expect(r.body).toMatchObject({ co_email: true, email: 'k1@example.test', tong_no: 1_500_000 });
    expect(r.body.noi_dung_mau).toContain('1.500.000');
    expect((await w.call('NV2', 'POST', url)).status).toBe(403);
    expect((await w.call('NV3', 'POST', `/v1/customers/${w.kh.K3}/dunning:send`)).status).toBe(400); // prettier-ignore
    expect((await w.call('NV1', 'POST', url, { key: null })).status).toBe(400);
    const ls = ok(await w.call('NV1', 'GET', `/v1/customers/${w.kh.K1}/dunning-log`));
    expectSchema('DunningHistory', { status: 200, body: ls, headers: {} }, 200);
    expect(ls.rows.some((x: { loai: string }) => x.loai === 'gui_tay')).toBe(true);
  });

  it('ghi nhật ký gọi điện/hẹn trả: hẹn quá khứ 400; chỉ thêm', async () => {
    const url = `/v1/customers/${w.kh.K1}/dunning-log`;
    const body = {
      loai: 'goi_dien',
      ghi_chu: 'Khách hẹn trả cuối tuần',
      hen_tra: cong_ngay(HOM_NAY, 3),
    };
    const r = await w.call('NV1', 'POST', url, { body });
    expectSchema('DunningLogEntry', r, 201);
    expect(r.body).toMatchObject({ loai: 'goi_dien', ket_qua: 'Hẹn trả', hen_tra: body.hen_tra });
    expect((await w.call('NV1', 'POST', url, { body: { ...body, hen_tra: lui(2) } })).status).toBe(
      400,
    );
    expect((await w.call('NV2', 'POST', url, { body })).status).toBe(403);
    expect((await w.call('NV1', 'POST', url, { body: { loai: 'khac' } })).status).toBe(400);
  });

  it('cấu hình: mặc định tắt; chỉ CAIDAT sửa; mốc được sắp xếp', async () => {
    const g = await w.call('AD', 'GET', '/v1/settings/dunning');
    expectSchema('DunningConfig', g, 200);
    expect(g.body.bat).toBe(false);
    expect((await w.call('QL', 'GET', '/v1/settings/dunning')).status).toBe(403);
    expect((await w.call('QL', 'PUT', '/v1/settings/dunning', { body: g.body })).status).toBe(403);
    const p = await w.call('AD', 'PUT', '/v1/settings/dunning', {
      body: { ...g.body, bat: true, moc: [30, 7, 15, 7] },
    });
    expectSchema('DunningConfig', p, 200);
    expect(p.body).toMatchObject({ bat: true, moc: [7, 15, 30] });
    expect((await w.call('AD', 'PUT', '/v1/settings/dunning', { body: { ...g.body, moc: [] } })).status).toBe(400); // prettier-ignore
    await w.call('AD', 'PUT', '/v1/settings/dunning', { body: { ...g.body, bat: false } });
  });
});

describe('job nhắc nợ tự động', () => {
  const hop = new HopThuGia();
  const batNhacNo = (bat: boolean) =>
    w.call('AD', 'PUT', '/v1/settings/dunning', {
      body: { bat, moc: [7, 15, 30], han_don: 30, kem_qr: false, toi_da_thang: 3 },
    });

  it('bật mà chưa có cổng gửi: không ghi "Đã gửi", mốc còn nguyên', async () => {
    const dem = async () =>
      (await w.tdb.db.select().from(nhacNo).where(eq(nhacNo.loai, 'tu_dong'))).length;
    const truoc = await dem();
    ok(await batNhacNo(true));
    const r = await chayHangNgay(w.tdb.db, HOM_NAY);
    expect(r).toMatchObject({ nhac_no_bat: true, nhac_no_da_xep: 0, nhac_no_loi: false });
    expect(await dem()).toBe(truoc);
    ok(await batNhacNo(false));
  });

  it('tắt mặc định: không gửi, không ghi; bật: gửi đúng một thư cho khách có email, chạy lại không gửi trùng', async () => {
    const truoc = (await w.tdb.db.select().from(nhacNo).where(eq(nhacNo.loai, 'tu_dong'))).length;
    const tat = await chayHangNgay(w.tdb.db, HOM_NAY, { email: hop });
    expect(tat).toMatchObject({ nhac_no_bat: false, nhac_no_da_xep: 0, nhac_no_loi: false });
    expect(hop.daGui).toHaveLength(0);

    ok(await batNhacNo(true));
    const r1 = await chayHangNgay(w.tdb.db, HOM_NAY, { email: hop });
    expect(r1).toMatchObject({ nhac_no_bat: true, nhac_no_da_xep: 1, nhac_no_loi: false });
    expect(hop.daGui).toHaveLength(0);
    await guiTinCho(w.tdb.db, hop);
    expect(hop.daGui.map((t) => t.den)).toEqual(['k1@example.test']);
    const ghi = await w.tdb.db.select().from(nhacNo).where(eq(nhacNo.loai, 'tu_dong'));
    expect(ghi.length - truoc).toBe(1);
    expect(ghi.at(-1)).toMatchObject({ ketQua: 'Đã gửi', khachHangId: w.kh.K1 });
    expect(hop.daGui[0]!.html).toContain('<p>Kính gửi');

    const r2 = await chayHangNgay(w.tdb.db, HOM_NAY, { email: hop });
    expect(r2.nhac_no_da_xep).toBe(0);
    await guiTinCho(w.tdb.db, hop);
    expect(hop.daGui).toHaveLength(1);

    // Thông báo trong app cho người phụ trách.
    const tb = await w.call('NV1', 'GET', '/v1/notifications');
    expect(JSON.stringify(tb.body)).toContain('Đã nhắc nợ tự động');
  });

  it('lỗi gửi: nhật ký ghi Lỗi gửi, cờ lỗi bật, ngày sau không gửi lại trùng mốc; bước khác vẫn chạy', async () => {
    const [k] = await w.tdb.db.select({ id: khachHang.id }).from(khachHang).where(eq(khachHang.id, w.kh.K2!)); // prettier-ignore
    await w.tdb.db
      .update(khachHang)
      .set({ email: 'k2@example.test' })
      .where(eq(khachHang.id, k!.id));
    hop.xoa();
    hop.gayLoi = true;
    const r = await chayHangNgay(w.tdb.db, HOM_NAY, { email: hop });
    expect(r.nhac_no_da_xep).toBe(1);
    expect((await guiTinCho(w.tdb.db, hop)).loi).toBe(1);
    const ghi = await w.tdb.db.select().from(nhacNo).where(and(eq(nhacNo.khachHangId, w.kh.K2!), eq(nhacNo.loai, 'tu_dong'))); // prettier-ignore
    // K2 trễ 20 ngày: mốc 7 và 15 đã qua nên gửi mốc cao nhất ≤ 20 (một thư).
    expect(ghi.length).toBeGreaterThanOrEqual(1);
    expect(ghi.every((g) => g.ketQua?.startsWith('Lỗi gửi'))).toBe(true);
    hop.xoa();
    const lai = await chayHangNgay(w.tdb.db, HOM_NAY, { email: hop });
    expect(lai.nhac_no_da_xep).toBe(0);
  });

  it('cổng email ném lỗi giữa chừng: bước nhắc nợ lỗi nhưng bước rủi ro vẫn chạy', async () => {
    ok(await batNhacNo(true));
    const hong = new HopThuGia();
    Object.defineProperty(hong, 'gioiHanNgay', {
      get: () => {
        throw new Error('cổng hỏng');
      },
    });
    ok(
      await w.call('AD', 'PUT', '/v1/settings/debt-risk', {
        body: { ...(await w.call('AD', 'GET', '/v1/settings/debt-risk')).body, bat: false },
      }),
    );
    const r = await chayHangNgay(w.tdb.db, HOM_NAY, { email: hong });
    expect(r.nhac_no_loi).toBe(true);
    expect(r.rui_ro_bat).toBe(false);
    expect(r.rui_ro_loi).toBe(false);
    ok(await batNhacNo(false));
  });
});

describe('gia hạn thanh toán', () => {
  let gh: { id: string; version: number };
  const body = (ids: string[], han: string) => ({
    khach_hang_id: w.kh.K1,
    cong_no_ids: ids,
    han_moi: han,
    thoa_thuan: 'Khách xin thêm thời gian',
  });

  it('đề nghị: ngoài phạm vi 403; thiếu key 400; hai đề nghị đồng thời cho cùng dòng chỉ một thành công (400 dang_cho_duyet)', async () => {
    const han = cong_ngay(HOM_NAY, 10);
    expect((await w.call('NV2', 'POST', '/v1/payment-extensions', { body: body([no1.id], han) })).status).toBe(403); // prettier-ignore
    expect((await w.call('NV1', 'POST', '/v1/payment-extensions', { body: body([no1.id], han), key: null })).status).toBe(400); // prettier-ignore
    const [a, b] = await Promise.all([
      w.call('NV1', 'POST', '/v1/payment-extensions', { body: body([no1.id], han) }),
      w.call('TN1', 'POST', '/v1/payment-extensions', { body: body([no1.id], han) }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 400]);
    const thanhCong = a.status === 201 ? a : b;
    expectSchema('PaymentExtension', thanhCong, 201);
    expect(thanhCong.body.trang_thai).toBe('cho_duyet');
    gh = thanhCong.body;
    expect((a.status === 400 ? a : b).body.code).toBe('dang_cho_duyet');
  });

  it('duyệt: cần If-Match; người không đủ quyền 403; QL duyệt cập nhật hạn gia hạn của dòng', async () => {
    const url = `/v1/payment-extensions/${gh.id}:approve`;
    expect((await w.call('QL', 'POST', url, { body: {} })).status).toBe(428);
    expect((await w.call('QL', 'POST', url, { body: {}, version: gh.version + 3 })).status).toBe(
      409,
    );
    expect((await w.call('NV2', 'POST', url, { body: {}, version: gh.version })).status).toBe(404);
    const r = await w.call('QL', 'POST', url, { body: { y_kien: 'Đồng ý' }, version: gh.version });
    expectSchema('PaymentExtension', r, 200);
    expect(r.body.trang_thai).toBe('da_duyet');
    const dong = await doiNo(no1.id);
    expect(dong.hanGiaHan).toBe(cong_ngay(HOM_NAY, 10));
    expect(dong.giaHanLan).toBe(1);
    const again = await w.call('QL', 'POST', url, { body: {}, version: r.body.version });
    expect(again.status).toBe(409);
  });

  it('từ chối cần lý do; hủy bởi người đề nghị; người khác không hủy được', async () => {
    const han = cong_ngay(HOM_NAY, 20);
    const tao = await w.call('NV1', 'POST', '/v1/payment-extensions', {
      body: body([no2.id], han),
    });
    expect(tao.status).toBe(201);
    const id = tao.body.id as string;
    const tc = `/v1/payment-extensions/${id}:reject`;
    expect((await w.call('QL', 'POST', tc, { body: {}, version: tao.body.version })).status).toBe(
      400,
    );
    const huy = `/v1/payment-extensions/${id}:cancel`;
    expect((await w.call('TN2', 'POST', huy, { version: tao.body.version })).status).toBe(404);
    const r = await w.call('NV1', 'POST', huy, { version: tao.body.version });
    expect(r.status).toBe(200);
    expect(r.body.trang_thai).toBe('huy');
    // Dòng được giải phóng: đề nghị mới được phép; QL từ chối.
    const moi = await w.call('NV1', 'POST', '/v1/payment-extensions', {
      body: body([no2.id], han),
    });
    expect(moi.status).toBe(201);
    const tu = await w.call('QL', 'POST', `/v1/payment-extensions/${moi.body.id}:reject`, {
      body: { y_kien: 'Không đồng ý' },
      version: moi.body.version,
    });
    expect(tu.body.trang_thai).toBe('tu_choi');
    expect((await doiNo(no2.id)).hanGiaHan).toBeNull();
  });

  it('duyệt khóa dòng công nợ trước dòng đề nghị (không deadlock với thu, giảm trừ)', async () => {
    const khach = await taoKhach('KH9201');
    const no = await taoNo(khach, 800_000, lui(10));
    const tao = ok(
      await w.call('NV1', 'POST', '/v1/payment-extensions', {
        body: { ...body([no.id], cong_ngay(HOM_NAY, 10)), khach_hang_id: khach },
      }),
      201,
    );
    let dang!: Promise<Res>;
    await w.tdb.db.transaction(async (tx) => {
      // Như `pay`: giữ dòng công nợ rồi mới chạm đề nghị.
      await tx.select().from(congNo).where(eq(congNo.id, no.id)).for('update');
      dang = w.call('QL', 'POST', `/v1/payment-extensions/${tao.id}:approve`, {
        body: {},
        version: tao.version,
      });
      await choBiKhoa();
      await tx.select().from(giaHanTt).where(eq(giaHanTt.id, tao.id)).for('update', { noWait: true }); // prettier-ignore
    });
    expect((await dang).status).toBe(200);
  });

  it('danh sách và chi tiết theo phạm vi', async () => {
    const r = await w.call('NV1', 'GET', '/v1/payment-extensions');
    expectSchema('PaymentExtensionPage', r, 200);
    expect(r.body.rows.length).toBeGreaterThanOrEqual(2);
    expect((await w.call('NV2', 'GET', `/v1/payment-extensions/${gh.id}`)).status).toBe(404);
    const ct = await w.call('NV1', 'GET', `/v1/payment-extensions/${gh.id}`);
    expect(ct.headers.etag).toMatch(/^"\d+"$/);
  });
});

describe('khách rủi ro nợ phí', () => {
  let kRR: string;
  let cs: { id: string; version: number };
  const cauHinh = async (bat: boolean) => {
    const g = ok(await w.call('AD', 'GET', '/v1/settings/debt-risk'));
    return w.call('AD', 'PUT', '/v1/settings/debt-risk', {
      body: { ...g, bat, m1: 3, m2: 6, m3: 9, nguong: 0 },
    });
  };

  beforeAll(async () => {
    const [k] = await w.tdb.db
      .insert(khachHang)
      .values({
        code: 'KH9100',
        tenDn: 'Khách rủi ro',
        nvPhuTrach: w.id.NV1!,
        email: 'rr@example.test',
      })
      .returning({ id: khachHang.id });
    kRR = k!.id;
    await taoNo(kRR, 2_000_000, lui(130)); // ~4 tháng: mức 1
  });

  it('cấu hình mặc định tắt; chỉ CAIDAT sửa; mốc phải tăng dần', async () => {
    const g = await w.call('AD', 'GET', '/v1/settings/debt-risk');
    expectSchema('DebtRiskConfig', g, 200);
    expect(g.body.bat).toBe(false);
    expect((await w.call('QL', 'GET', '/v1/settings/debt-risk')).status).toBe(403);
    expect((await w.call('AD', 'PUT', '/v1/settings/debt-risk', { body: { ...g.body, m1: 5, m2: 4, m3: 9 } })).status).toBe(400); // prettier-ignore
    ok(await cauHinh(true));
  });

  it('mở hồ sơ: khách ngoài diện 409; ngoài phạm vi; hai yêu cầu đồng thời chỉ một hồ sơ', async () => {
    expect((await w.call('QL', 'POST', '/v1/debt-risk', { body: { khach_hang_id: w.kh.K3 } })).status).toBe(409); // prettier-ignore
    expect((await w.call('NV2', 'POST', '/v1/debt-risk', { body: { khach_hang_id: kRR } })).status).toBe(403); // prettier-ignore
    expect((await w.call('PL', 'POST', '/v1/debt-risk', { body: { khach_hang_id: kRR } })).status).toBe(403); // prettier-ignore
    const [a, b] = await Promise.all([
      w.call('QL', 'POST', '/v1/debt-risk', { body: { khach_hang_id: kRR } }),
      w.call('NV1', 'POST', '/v1/debt-risk', { body: { khach_hang_id: kRR } }),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.id).toBe(b.body.id);
    expectSchema('DebtRiskCaseDetail', a, 201);
    expect(a.body).toMatchObject({ muc: 1, trang_thai: 'dang_xu_ly' });
    const dem = await w.tdb.db.select().from(ruiRoNo).where(eq(ruiRoNo.khachHangId, kRR));
    expect(dem).toHaveLength(1);
    cs = a.body;
  });

  it('danh sách và chi tiết; thông báo nợ lần 1; kết quả cần If-Match và ngày hẹn', async () => {
    const ds = await w.call('QL', 'GET', '/v1/debt-risk');
    expectSchema('DebtRiskList', ds, 200);
    expect(ds.body.dem.muc_1).toBeGreaterThanOrEqual(1);
    expect((await w.call('PL', 'GET', '/v1/debt-risk')).status).toBe(403);
    expect((await w.call('NV2', 'GET', `/v1/debt-risk/${cs.id}`)).status).toBe(404);

    const tb = await w.call('NV1', 'POST', `/v1/debt-risk/${cs.id}:notice`, { body: { lan: 1 } });
    expectSchema('DebtRiskNoticeResult', tb, 200);
    expect(tb.body).toMatchObject({ co_email: true, email: 'rr@example.test' });
    expect((await w.call('NV1', 'POST', `/v1/debt-risk/${cs.id}:notice`, { body: { lan: 3 } })).status).toBe(400); // prettier-ignore

    const url = `/v1/debt-risk/${cs.id}:result`;
    const ct = ok(await w.call('NV1', 'GET', `/v1/debt-risk/${cs.id}`));
    const b = { ket_qua: 'hen_tra', ghi_chu: 'Hẹn trả tuần sau', hen_tra: cong_ngay(HOM_NAY, 7) };
    expect((await w.call('NV1', 'POST', url, { body: b })).status).toBe(428);
    expect((await w.call('NV1', 'POST', url, { body: b, version: ct.version + 4 })).status).toBe(
      409,
    );
    expect((await w.call('NV1', 'POST', url, { body: { ...b, hen_tra: undefined }, version: ct.version })).status).toBe(400); // prettier-ignore
    const r = await w.call('NV1', 'POST', url, { body: b, version: ct.version });
    expectSchema('DebtRiskCaseDetail', r, 200);
    expect(r.body.nhat_ky.length).toBeGreaterThanOrEqual(2);
    cs = r.body;
  });

  it('trình tạm ngừng: NV không có CN_LAP 403; Giám đốc duyệt: khách tạm dừng; khôi phục', async () => {
    const pr = `/v1/debt-risk/${cs.id}:propose-suspension`;
    expect((await w.call('NV1', 'POST', pr, { body: { ly_do: 'Nợ lâu' }, version: cs.version })).status).toBe(403); // prettier-ignore
    const de = await w.call('TN1', 'POST', pr, { body: { ly_do: 'Nợ lâu' }, version: cs.version });
    expectSchema('DebtRiskCaseDetail', de, 200);
    expect(de.body).toMatchObject({ muc: 3, trang_thai: 'cho_gd_duyet_tam_ngung' });

    const qd = `/v1/debt-risk/${cs.id}:decide-suspension`;
    expect((await w.call('TN1', 'POST', qd, { body: { duyet: true }, version: de.body.version })).status).toBe(403); // prettier-ignore
    expect((await w.call('QL', 'POST', qd, { body: { duyet: false }, version: de.body.version })).status).toBe(400); // prettier-ignore
    const [a, b] = await Promise.all([
      w.call('QL', 'POST', qd, { body: { duyet: true }, version: de.body.version }),
      w.call('AD', 'POST', qd, {
        body: { duyet: false, ly_do: 'Chờ thêm' },
        version: de.body.version,
      }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(a.status === 200 ? a : b).toBeDefined();
    const [k] = await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, kRR));
    const duocDuyet = a.status === 200 && a.body.ho_so.trang_thai === 'da_tam_ngung';
    if (duocDuyet) {
      expect(k).toMatchObject({ trangThai: 'tam_dung', tamNgungNo: HOM_NAY });
      const hs = a.body.ho_so;
      expectSchema('DebtRiskDecideResult', a, 200);
      const kp = `/v1/debt-risk/${cs.id}:restore`;
      expect((await w.call('TN1', 'POST', kp, { body: {}, version: hs.version })).status).toBe(403);
      const kq = await w.call('QL', 'POST', kp, {
        body: { ghi_chu: 'Khách đã trả' },
        version: hs.version,
      });
      expect(kq.body.trang_thai).toBe('da_giai_quyet');
      const [k2] = await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, kRR));
      expect(k2).toMatchObject({ trangThai: 'dang_hop_tac', tamNgungNo: null });
    } else {
      expect(k!.trangThai).not.toBe('tam_dung');
    }
  });

  it('thu đủ nợ quá hạn tự đóng hồ sơ trong cùng giao dịch', async () => {
    const [k] = await w.tdb.db
      .insert(khachHang)
      .values({ code: 'KH9101', tenDn: 'Khách trả nợ', nvPhuTrach: w.id.NV1! })
      .returning({ id: khachHang.id });
    const no = await taoNo(k!.id, 3_000_000, lui(130));
    const mo = ok(
      await w.call('QL', 'POST', '/v1/debt-risk', { body: { khach_hang_id: k!.id } }),
      201,
    );
    const tra = await w.call('NV1', 'POST', '/v1/receivable-payments', {
      body: { khach_hang_id: k!.id, cong_no_ids: [no.id] },
    });
    expect(tra.status, JSON.stringify(tra.body)).toBe(201);
    const ct = ok(await w.call('QL', 'GET', `/v1/debt-risk/${mo.id}`));
    expect(ct.trang_thai).toBe('da_giai_quyet');
    expect(ct.nhat_ky[0].noi_dung).toContain('tự đóng');
  });
});

describe('job rủi ro nợ phí', () => {
  it('tắt mặc định; bật: mở hồ sơ, tạo việc; chạy lại không đổi gì; thanh toán đóng hồ sơ', async () => {
    const [k] = await w.tdb.db
      .insert(khachHang)
      .values({ code: 'KH9102', tenDn: 'Khách job', nvPhuTrach: w.id.NV2!, truongNhom: w.id.TN1! })
      .returning({ id: khachHang.id });
    const no = await taoNo(k!.id, 4_000_000, lui(200)); // > 6 tháng
    const hop = new HopThuGia();
    const g = ok(await w.call('AD', 'GET', '/v1/settings/debt-risk'));
    ok(await w.call('AD', 'PUT', '/v1/settings/debt-risk', { body: { ...g, bat: false } }));
    const tat = await chayHangNgay(w.tdb.db, HOM_NAY, { email: hop });
    expect(tat).toMatchObject({ rui_ro_bat: false, rui_ro_da_xu_ly: 0, rui_ro_loi: false });
    expect(
      await w.tdb.db.select().from(ruiRoNo).where(eq(ruiRoNo.khachHangId, k!.id)),
    ).toHaveLength(0);

    ok(await w.call('AD', 'PUT', '/v1/settings/debt-risk', { body: { ...g, bat: true, m1: 3, m2: 6, m3: 9, nguong: 0, gui_tb: true, tao_viec: true } })); // prettier-ignore
    const r1 = await chayHangNgay(w.tdb.db, HOM_NAY, { email: hop });
    expect(r1).toMatchObject({ rui_ro_bat: true, rui_ro_loi: false });
    expect(r1.rui_ro_da_xu_ly).toBeGreaterThanOrEqual(1);
    const cs = await w.tdb.db.select().from(ruiRoNo).where(eq(ruiRoNo.khachHangId, k!.id));
    expect(cs).toHaveLength(1);
    expect(cs[0]!.muc).toBe(2);
    const viec = await w.tdb.db.select().from(congViec).where(eq(congViec.khachHangId, k!.id));
    expect(viec.length).toBeGreaterThanOrEqual(1);

    const soViec = viec.length;
    const r2 = await chayHangNgay(w.tdb.db, HOM_NAY, { email: hop });
    expect(r2.rui_ro_da_xu_ly).toBe(0);
    expect((await w.tdb.db.select().from(congViec).where(eq(congViec.khachHangId, k!.id))).length).toBe(soViec); // prettier-ignore
    expect(
      await w.tdb.db.select().from(ruiRoNo).where(eq(ruiRoNo.khachHangId, k!.id)),
    ).toHaveLength(1);

    // Thu đủ: hồ sơ đóng và việc hệ thống còn mở bị hủy.
    ok(await w.call('QL', 'POST', '/v1/receivable-payments', { body: { khach_hang_id: k!.id, cong_no_ids: [no.id] } }), 201); // prettier-ignore
    const sau = await w.tdb.db.select().from(ruiRoNo).where(eq(ruiRoNo.khachHangId, k!.id));
    expect(sau[0]!.trangThai).toBe('da_giai_quyet');
    const conMo = await w.tdb.db
      .select()
      .from(congViec)
      .where(
        and(
          eq(congViec.khachHangId, k!.id),
          sql`${congViec.trangThai} not in ('hoan_thanh','huy')`,
        ),
      );
    expect(conMo).toHaveLength(0);

    ok(await w.call('AD', 'PUT', '/v1/settings/debt-risk', { body: { ...g, bat: false } }));
  });

  it('chưa có cổng gửi: mở hồ sơ, không ghi thông báo nợ; trả đủ khi đã tạm ngừng thì đóng việc, hủy gia hạn', async () => {
    const khach = await taoKhach('KH9103', { email: 'kh9103@example.test' });
    const no = await taoNo(khach, 5_000_000, lui(130));
    const g = ok(await w.call('AD', 'GET', '/v1/settings/debt-risk'));
    ok(await w.call('AD', 'PUT', '/v1/settings/debt-risk', { body: { ...g, bat: true, m1: 3, m2: 6, m3: 9, nguong: 0, gui_tb: true, tao_viec: true } })); // prettier-ignore
    const r = await chayHangNgay(w.tdb.db, HOM_NAY);
    expect(r).toMatchObject({ rui_ro_bat: true, rui_ro_loi: false });
    expect(await w.tdb.db.select().from(nhacNo).where(eq(nhacNo.khachHangId, khach))).toHaveLength(0); // prettier-ignore
    const [hs] = await w.tdb.db.select().from(ruiRoNo).where(eq(ruiRoNo.khachHangId, khach));
    const ct = ok(await w.call('QL', 'GET', `/v1/debt-risk/${hs!.id}`));
    expect(JSON.stringify(ct.nhat_ky)).toContain('chưa gửi thông báo nợ lần 1');

    const gh = ok(
      await w.call('NV1', 'POST', '/v1/payment-extensions', {
        body: {
          khach_hang_id: khach,
          cong_no_ids: [no.id],
          han_moi: cong_ngay(HOM_NAY, 10),
          thoa_thuan: 'Xin thêm hạn',
        },
      }),
      201,
    );
    await w.tdb.db.update(ruiRoNo).set({ trangThai: 'da_tam_ngung' }).where(eq(ruiRoNo.id, hs!.id));

    // Số đếm theo toàn bộ kết quả lọc, không theo trang.
    const khac = await taoKhach('KH9104');
    await taoNo(khac, 1_000_000, lui(130));
    ok(await w.call('QL', 'POST', '/v1/debt-risk', { body: { khach_hang_id: khac } }), 201);
    const du = ok(await w.call('QL', 'GET', '/v1/debt-risk'));
    const mot = ok(await w.call('QL', 'GET', '/v1/debt-risk?limit=1'));
    expect(du.rows.length).toBeGreaterThanOrEqual(2);
    expect(mot.rows).toHaveLength(1);
    expect(mot.dem).toEqual(du.dem);

    ok(await w.call('QL', 'POST', '/v1/receivable-payments', { body: { khach_hang_id: khach, cong_no_ids: [no.id] } }), 201); // prettier-ignore
    const [sau] = await w.tdb.db.select().from(ruiRoNo).where(eq(ruiRoNo.id, hs!.id));
    expect(sau).toMatchObject({ trangThai: 'da_tam_ngung', buocTiep: 'Khôi phục dịch vụ (khách đã trả)' }); // prettier-ignore
    const viec = await w.tdb.db.select().from(congViec).where(eq(congViec.khachHangId, khach));
    expect(viec.length).toBeGreaterThanOrEqual(1);
    expect(viec.every((v) => v.trangThai === 'huy')).toBe(true);
    const [ghSau] = await w.tdb.db.select().from(giaHanTt).where(eq(giaHanTt.id, gh.id));
    expect(ghSau!.trangThai).toBe('huy');

    ok(await w.call('AD', 'PUT', '/v1/settings/debt-risk', { body: { ...g, bat: false } }));
  });
});
