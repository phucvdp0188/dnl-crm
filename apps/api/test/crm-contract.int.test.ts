/** Response thật của API CRM phải khớp schema trong `openapi.yaml`: đủ trường, không thừa. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { baoGia, donHang, duAn, hopDong, khDichVu } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';

interface Schema {
  $ref?: string;
  type?: string | string[];
  enum?: unknown[];
  allOf?: Schema[];
  oneOf?: Schema[];
  required?: string[];
  properties?: Record<string, Schema>;
  additionalProperties?: boolean | Schema;
  items?: Schema;
}

const require = createRequire(import.meta.url);
const spec = parse(readFileSync(require.resolve('@dnl/contracts/openapi.yaml'), 'utf8')) as {
  components: { schemas: Record<string, Schema> };
};

function resolve(s: Schema): Schema {
  if (s.$ref) return resolve(spec.components.schemas[s.$ref.split('/').at(-1)!]!);
  if (!s.allOf) return s;
  const parts = s.allOf.map(resolve);
  return {
    type: 'object',
    required: parts.flatMap((p) => p.required ?? []),
    properties: Object.assign({}, ...parts.map((p) => p.properties)) as Record<string, Schema>,
  };
}

function typeOf(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

/** Bộ kiểm tối giản: đủ cho tập từ khóa mà phần CRM dùng. Trả danh sách lỗi. */
function check(schema: Schema, value: unknown, at: string): string[] {
  const s = resolve(schema);
  if (s.oneOf) {
    return s.oneOf.some((o) => check(o, value, at).length === 0) ? [] : [`${at}: không khớp oneOf`];
  }
  const types = s.type === undefined ? [] : [s.type].flat();
  const t = typeOf(value);
  if (types.length && !types.includes(t) && !(t === 'integer' && types.includes('number'))) {
    return [`${at}: kiểu ${t}, cần ${types.join('|')}`];
  }
  if (s.enum && !s.enum.includes(value)) return [`${at}: ${String(value)} ngoài enum`];
  if (t === 'array') {
    return (value as unknown[]).flatMap((v, i) => check(s.items ?? {}, v, `${at}[${i}]`));
  }
  if (t !== 'object') return [];
  const obj = value as Record<string, unknown>;
  const errors = (s.required ?? []).filter((k) => !(k in obj)).map((k) => `${at}.${k}: thiếu`);
  for (const [k, v] of Object.entries(obj)) {
    const prop = s.properties?.[k];
    if (prop) errors.push(...check(prop, v, `${at}.${k}`));
    else if (typeof s.additionalProperties === 'object') {
      errors.push(...check(s.additionalProperties, v, `${at}.${k}`));
    } else errors.push(`${at}.${k}: không có trong hợp đồng`);
  }
  return errors;
}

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

function expectSchema(name: string, res: Res, status: number) {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(check({ $ref: `#/components/schemas/${name}` }, res.body, name)).toEqual([]);
}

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
