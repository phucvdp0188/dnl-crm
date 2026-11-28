/** Kiểm response thật theo schema trong `openapi.yaml`: đủ trường, không thừa. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect } from 'vitest';
import { parse } from 'yaml';
import type { Res } from './crm.js';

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

export function expectSchema(name: string, res: Res, status: number) {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(check({ $ref: `#/components/schemas/${name}` }, res.body, name)).toEqual([]);
}
