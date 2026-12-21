import { sql } from 'drizzle-orm';
import { nextCode } from '../common/code-sequence.js';
import type { DbOrTx } from '../db/client.js';

/**
 * Hai bảng cấu hình này từng chỉ do ETL ghi, nên bộ đếm có thể chậm hơn mã đang có: bỏ qua mã đã bị chiếm
 * (như mã người dùng, ADR-004 bổ sung S5e).
 */
export async function maChuaDung(
  tx: DbOrTx,
  bang: 'sys.danh_muc' | 'sys.quy_trinh_duyet' | 'sys.mang_nghiep_vu',
): Promise<string> {
  for (;;) {
    const ma = await nextCode(tx, bang);
    const res = await tx.execute(sql`select 1 from ${sql.raw(bang)} where code = ${ma} limit 1`);
    if (!res.rows.length) return ma;
  }
}

/** Mã dòng dịch vụ (`G0001`): bỏ qua mã đã bị chiếm (ETL đặt bộ đếm theo mã lớn nhất, nhưng có thể chậm). */
export async function maChuaDungDichVu(tx: DbOrTx): Promise<string> {
  for (;;) {
    const ma = await nextCode(tx, 'sales.dich_vu');
    const res = await tx.execute(sql`select 1 from sales.dich_vu where code = ${ma} limit 1`);
    if (!res.rows.length) return ma;
  }
}

export async function maChuaDungMauDuAn(tx: DbOrTx): Promise<string> {
  for (;;) {
    const ma = await nextCode(tx, 'ops.mau_du_an');
    const res = await tx.execute(sql`select 1 from ops.mau_du_an where code = ${ma} limit 1`);
    if (!res.rows.length) return ma;
  }
}
