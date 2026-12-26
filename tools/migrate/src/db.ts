import pg from 'pg';
import type { Issue } from './issue.js';

export function tao_pool(database_url: string | undefined): pg.Pool {
  if (!database_url) throw new Error('Thiếu biến môi trường DATABASE_URL');
  return new pg.Pool({ connectionString: database_url, max: 4 });
}

/** Tên bảng an toàn: `schema.bang` chỉ gồm chữ thường, số, gạch dưới, không bắt đầu bằng số. */
export function ten_bang(ten: string): string {
  if (!/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(ten))
    throw new Error(`Tên bảng không hợp lệ: ${ten}`);
  const [s, b] = ten.split('.');
  return `"${s}"."${b}"`;
}

export const dinh_danh = (ten: string) => `"${ten.replace(/"/g, '""')}"`;

/** Kiểu SQL của từng cột (theo `format_type`), dùng cho `jsonb_to_recordset`. */
export async function kieu_cot(c: pg.ClientBase, bang: string): Promise<Map<string, string>> {
  const [s, b] = bang.split('.');
  const { rows } = await c.query<{ ten: string; kieu: string }>(
    `select a.attname as ten, format_type(a.atttypid, a.atttypmod) as kieu
       from pg_attribute a
       join pg_class c on c.oid = a.attrelid
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = $1 and c.relname = $2 and a.attnum > 0 and not a.attisdropped
      order by a.attnum`,
    [s, b],
  );
  if (rows.length === 0)
    throw new Error(`Không có bảng ${bang}. Chạy "pnpm --filter @dnl/api db:migrate" trước.`);
  return new Map(rows.map((r) => [r.ten, r.kieu]));
}

export async function bat_dau_run(
  pool: pg.Pool,
  lenh: string,
  nguon: Record<string, unknown>,
): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `insert into mig.run (lenh, nguon) values ($1, $2) returning id`,
    [lenh, JSON.stringify(nguon)],
  );
  return rows[0]!.id;
}

export async function ket_thuc_run(
  pool: pg.Pool,
  id: string,
  ket_qua: string,
  tom_tat: unknown,
): Promise<void> {
  await pool.query(
    `update mig.run set ket_thuc = now(), ket_qua = $2, tom_tat = $3 where id = $1`,
    [id, ket_qua, JSON.stringify(tom_tat)],
  );
}

/** Ghi issue bằng kết nối riêng (autocommit) để còn lại khi transaction nạp bị rollback. */
export async function ghi_issue(
  pool: pg.Pool,
  run_id: string,
  ds: readonly Issue[],
): Promise<void> {
  for (let i = 0; i < ds.length; i += 1000) {
    await pool.query(
      `insert into mig.migration_issue (run_id, buoc, muc_do, bang, code, cot, gia_tri, ma_loi, thong_diep)
       select $1, x.buoc, x.muc_do, x.bang, x.code, x.cot, x.gia_tri, x.ma_loi, x.thong_diep
         from jsonb_to_recordset($2::jsonb) as x(buoc text, muc_do text, bang text, code text, cot text,
              gia_tri text, ma_loi text, thong_diep text)`,
      [run_id, JSON.stringify(ds.slice(i, i + 1000))],
    );
  }
}
