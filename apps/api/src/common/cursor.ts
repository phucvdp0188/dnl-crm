import { z } from 'zod';
import { ProblemError } from './problem.js';

export const pageQuery = {
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().max(200).optional(),
};

/** Cursor là mã của dòng cuối trang trước (mã nghiệp vụ không đổi, không dùng lại). */
export function decodeCursor(cursor: string | undefined): string | undefined {
  if (!cursor) return undefined;
  const code = Buffer.from(cursor, 'base64url').toString('utf8');
  if (!/^[\p{L}\p{N}_.-]{1,64}$/u.test(code)) {
    throw new ProblemError(400, 'validation', 'Dữ liệu không hợp lệ: cursor.');
  }
  return code;
}

/** Nhận `limit + 1` dòng, cắt còn `limit` và trả cursor nếu còn trang sau. */
export function paginate<T extends { code: string }>(
  rows: T[],
  limit: number,
): { rows: T[]; next_cursor: string | null } {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    rows: page,
    next_cursor: rows.length > limit && last ? Buffer.from(last.code).toString('base64url') : null,
  };
}
