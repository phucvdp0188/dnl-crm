import { sql } from 'drizzle-orm';
import { nextCode } from '../common/code-sequence.js';
import type { DbOrTx } from '../db/client.js';

/**
 * Hai bảng cấu hình này từng chỉ do ETL ghi, nên bộ đếm có thể chậm hơn mã đang có: bỏ qua mã đã bị chiếm
 * (như mã người dùng, ADR-004 bổ sung S5e).
 */
export async function maChuaDung(
  tx: DbOrTx,
  bang: 'sys.danh_muc' | 'sys.quy_trinh_duyet',
): Promise<string> {
  for (;;) {
    const ma = await nextCode(tx, bang);
    const res = await tx.execute(sql`select 1 from ${sql.raw(bang)} where code = ${ma} limit 1`);
    if (!res.rows.length) return ma;
  }
}
