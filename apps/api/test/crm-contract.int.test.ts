/** Response thật của API CRM phải khớp schema trong `openapi.yaml`: đủ trường, không thừa. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { baoGia, donHang, duAn, hopDong, khDichVu } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
  const db = w.tdb.db;
  const K1 = w.kh.K1!;
  await db.insert(khDichVu).values({ code: 'DVK00001', khachHangId: K1, maDv: 'KT01' });
  await db.insert(hopDong).values({ code: 'HD0001', khachHangId: K1 });
  await db.insert(baoGia).values({ code: 'BG00001', khachHangId: K1 });
  await db.insert(donHang).values({ code: 'DH000001', khachHangId: K1 });
  await db.insert(duAn).values({ code: 'DA0001', khachHangId: K1 });
});

afterAll(() => w?.close());

describe('response khớp openapi.yaml', () => {
  it('liên hệ', async () => {
    const tao = await w.call('NV1', 'POST', '/v1/contacts', {
      body: { ho_ten: 'A', sdt: '0933000001' },
    });
    expectSchema('Contact', tao, 201);
    const url = `/v1/contacts/${tao.body.id}`;
    expectSchema('ContactPage', await w.call('NV1', 'GET', '/v1/contacts'), 200);
    expectSchema(
      'Contact',
      await w.call('NV1', 'PATCH', url, { body: { ghi_chu: 'x' }, version: 1 }),
      200,
    );
    await w.call('NV1', 'POST', '/v1/leads', {
      body: { lien_he_id: tao.body.id, khach_hang_id: w.kh.K1 },
    });
    const ct = await w.call('NV1', 'GET', url);
    expectSchema('ContactDetail', ct, 200);
    expect(ct.body.co_hoi).toHaveLength(1);
  });

  it('cơ hội', async () => {
    const tao = await w.call('NV1', 'POST', '/v1/leads', {
      body: { lien_he: { ho_ten: 'B', sdt: '0933000002' }, ten_dn_moi: 'Cty B' },
    });
    expectSchema('Lead', tao, 201);
    const url = `/v1/leads/${tao.body.id}`;
    expectSchema('LeadBoard', await w.call('NV1', 'GET', '/v1/leads'), 200);
    expectSchema(
      'Lead',
      await w.call('NV1', 'PATCH', url, { body: { ghi_chu: 'x' }, version: 1 }),
      200,
    );
    expectSchema(
      'Lead',
      await w.call('NV1', 'POST', `${url}:move-stage`, { body: { giai_doan: 'bao_gia' } }),
      200,
    );
    expectSchema(
      'LeadDetail',
      await w.call('NV1', 'POST', `${url}/activities`, {
        body: { loai: 'email', noi_dung: 'Gửi thư' },
      }),
      201,
    );
    expectSchema('ConvertResult', await w.call('NV1', 'POST', `${url}:convert`, { body: {} }), 200);
    expectSchema('LeadDetail', await w.call('NV1', 'GET', url), 200);
  });

  it('khách hàng', async () => {
    const tao = await w.call('TN1', 'POST', '/v1/customers', {
      body: { ten_dn: 'C', phu_thu_xnk: 12.5 },
    });
    expectSchema('Customer', tao, 201);
    expectSchema(
      'Customer',
      await w.call('TN1', 'PATCH', `/v1/customers/${tao.body.id}`, {
        body: { dia_chi: 'x' },
        version: 1,
      }),
      200,
    );
    for (const who of ['AD', 'KHA']) {
      expectSchema('CustomerPage', await w.call(who, 'GET', '/v1/customers'), 200);
      expectSchema('Customer360', await w.call(who, 'GET', `/v1/customers/${w.kh.K1}`), 200);
    }
  });

  it('lỗi theo RFC 7807', async () => {
    expectSchema('Problem', await w.call('NV1', 'GET', `/v1/customers/${w.kh.K3}`), 404);
    expectSchema('Problem', await w.call('NV1', 'POST', '/v1/leads', { body: {}, key: null }), 400);
  });
});
