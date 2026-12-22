/**
 * S57 / K16: email gia hạn hàng loạt (chỉ xếp hàng đợi, hộp thư giả) và hồi quy lỗi S24. Dữ liệu giả.
 */
import { ngay_viet_nam } from '@dnl/domain';
import { and, eq, like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { caiDat, congViec, khachHang, tinDi } from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
const HOM_NAY = ngay_viet_nam();
const lech = (n: number) => {
  const d = new Date(`${HOM_NAY}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const taoCks = async (kh: string, tuNgay = lech(-340)) =>
  ok(
    await w.call('QL', 'POST', '/v1/digital-signatures', {
      body: {
        khach_hang_id: kh,
        nha_cung_cap: 'NCC test',
        so_serial: `SR-${Math.random().toString(36).slice(2, 10)}`,
        goi_nam: 'nam_1',
        tu_ngay: tuNgay,
      },
    }),
    201,
  );
const taoDv = async (kh: string, denNgay = lech(20)) =>
  ok(
    await w.call('QL', 'POST', '/v1/term-services', {
      body: { khach_hang_id: kh, ten_dv: 'Phần mềm kế toán', den_ngay: denNgay },
    }),
    201,
  );

beforeAll(async () => {
  w = await createCrmWorld({ EMAIL_CHE_DO: 'gia' });
  await w.tdb.db
    .update(khachHang)
    .set({ email: 'khach1@example.net' })
    .where(eq(khachHang.id, w.kh.K1!));
}, 120_000);
afterAll(async () => {
  await w.close();
});

describe('email gia hạn hàng loạt', () => {
  it('kết quả từng dòng; chỉ xếp hàng đợi; ghi nhận liên hệ; gửi lại cùng ngày không nhân đôi', async () => {
    const cks = await taoCks(w.kh.K1!);
    const dv = await taoDv(w.kh.K1!);
    const khongEmail = await taoCks(w.kh.K2!);
    const body = {
      muc: [
        { loai: 'cks', id: cks.id },
        { loai: 'dv', id: dv.id },
        { loai: 'cks', id: khongEmail.id },
        { loai: 'cks', id: '00000000-0000-4000-8000-000000000001' },
      ],
      loi_nhan: 'Mời anh chị liên hệ để gia hạn.',
    };
    const res = await w.call('QL', 'POST', '/v1/renewals:send-email', { body });
    expectSchema('RenewalEmailResult', res, 200);
    expect(res.body.kenh_email_bat).toBe(true);
    expect(
      res.body.ket_qua.map((r: { trang_thai: string; ly_do: string | null }) => [
        r.trang_thai,
        r.ly_do,
      ]),
    ).toEqual([
      ['da_xep', null],
      ['da_xep', null],
      ['khong_gui', 'khong_co_email'],
      ['loi', 'khong_tim_thay'],
    ]);
    const hang = await w.tdb.db.select().from(tinDi).where(eq(tinDi.loai, 'gia_han'));
    expect(hang).toHaveLength(2);
    const sau = ok(await w.call('QL', 'GET', `/v1/digital-signatures/${cks.id}`));
    expect(sau.trang_thai_lh).toBe('da_gui_email');
    expect(sau.kenh_nhac_cuoi).toBe('Email');
    expect(sau.lan_nhac_cuoi).toBeTruthy();
    const chua = ok(await w.call('QL', 'GET', `/v1/digital-signatures/${khongEmail.id}`));
    expect(chua.trang_thai_lh).toBe('chua_lien_he');

    const lai = ok(
      await w.call('QL', 'POST', '/v1/renewals:send-email', {
        body: { muc: [{ loai: 'cks', id: cks.id }] },
      }),
    );
    expect(lai.ket_qua[0]).toMatchObject({ trang_thai: 'khong_gui', ly_do: 'da_xep_hom_nay' });
    expect(await w.tdb.db.select().from(tinDi).where(eq(tinDi.loai, 'gia_han'))).toHaveLength(2);
  });

  it('phạm vi và quyền: NV2 gửi cho khách K1 báo không tìm thấy; NV1 không có TK_SUA hoặc KH bị chặn', async () => {
    const cks = await taoCks(w.kh.K1!, lech(-300));
    const r = ok(
      await w.call('NV2', 'POST', '/v1/renewals:send-email', {
        body: { muc: [{ loai: 'cks', id: cks.id }] },
      }),
    );
    expect(r.ket_qua[0]).toMatchObject({ trang_thai: 'loi', ly_do: 'khong_tim_thay' });
    expect(
      (await w.call('KHA', 'POST', '/v1/renewals:send-email', { body: { muc: [] } })).status,
    ).toBe(403);
    expect(
      (await w.call(null, 'POST', '/v1/renewals:send-email', { body: { muc: [] } })).status,
    ).toBe(401);
  });
});

describe('hồi quy lỗi S24', () => {
  it(':resume đặt lại chua_lien_he; :stop thiếu lý do bị từ chối', async () => {
    const c = await taoCks(w.kh.K1!);
    const ver = async () =>
      (await ok(await w.call('QL', 'GET', `/v1/digital-signatures/${c.id}`))).version as number;
    ok(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:contact`, {
        body: { trang_thai_lh: 'khong_gia_han' },
        version: c.version,
      }),
    );
    const thieu = await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:stop`, {
      body: {},
      version: await ver(),
    });
    expect(thieu.status).toBe(400);
    expect(JSON.stringify(thieu.body)).toContain('ly_do');
    ok(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:stop`, {
        body: { ly_do: 'Khách đổi nhà cung cấp' },
        version: await ver(),
      }),
    );
    const l = ok(
      await w.call('QL', 'POST', `/v1/digital-signatures/${c.id}:resume`, { version: await ver() }),
    );
    expect(l.trang_thai_lh).toBe('chua_lien_he');
  });

  it('PATCH dịch vụ sang ngung đóng việc nhắc đang mở', async () => {
    await w.tdb.db
      .insert(caiDat)
      .values({ code: 'CD9902', ten: 'NhacGiaHanTuDong', giaTri: 'true' });
    const d = await taoDv(w.kh.K1!, lech(5));
    await chayHangNgay(w.tdb.db, HOM_NAY);
    const viec = () =>
      w.tdb.db
        .select()
        .from(congViec)
        .where(and(like(congViec.ky, `${d.code}@%`), eq(congViec.khachHangId, w.kh.K1!)));
    const truoc = await viec();
    expect(truoc).toHaveLength(1);
    expect(truoc[0]!.trangThai).not.toBe('huy');
    ok(
      await w.call('QL', 'PATCH', `/v1/term-services/${d.id}`, {
        body: { trang_thai: 'ngung' },
        version: d.version,
      }),
    );
    expect((await viec())[0]!.trangThai).toBe('huy');
  });
});
