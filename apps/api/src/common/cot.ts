/**
 * Đổi tên cột Drizzle (camelCase) ↔ tên trường API (snake_case). Hai bên theo đúng một quy tắc
 * (`ten_dn_du_kien` ↔ `tenDnDuKien`), nên không cần bảng ánh xạ cho từng trường.
 */
const AN = new Set(['deletedAt', 'createdBy', 'updatedBy']);

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/** Giá trị API: số cho cột `numeric`, ISO cho thời điểm; bỏ cột nội bộ. */
export function raApi(row: object, cotSo: readonly string[] = []): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row)
      .filter(([k]) => !AN.has(k))
      .map(([k, v]) => {
        const ten = snake(k);
        if (v instanceof Date) return [ten, v.toISOString()];
        if (cotSo.includes(ten) && v !== null) return [ten, Number(v)];
        return [ten, v];
      }),
  );
}

/** Body đã qua zod → cột Drizzle: bỏ trường không gửi, cột `numeric` đổi sang chuỗi. */
export function vaoCot<T>(input: object, cotSo: readonly string[] = []): Partial<T> {
  return Object.fromEntries(
    Object.entries(input)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [camel(k), cotSo.includes(k) && typeof v === 'number' ? String(v) : v]),
  ) as Partial<T>;
}
