/**
 * Nạp danh mục tài khoản TT 133 / TT 99 (`BangViec.js:pm_tkSeed_`). Lệnh riêng, **không** nằm trong
 * `db:seed`: chạy trước `load` sẽ trùng mã với dữ liệu chuyển sang và làm ETL dừng. Chỉ nạp chế độ
 * đang trống, nên chạy lại an toàn và không đè danh mục công ty đã sửa.
 */
import { sql } from 'drizzle-orm';
import { khoaGhi } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import type { Db } from './client.js';
import { TK_133, TK_99 } from './he-thong-tk.data.js';
import { heThongTk } from './schema/index.js';

const NHOM: Record<string, string> = {
  '1': 'Tài sản',
  '2': 'Tài sản',
  '3': 'Nợ phải trả',
  '4': 'Vốn chủ sở hữu',
  '5': 'Doanh thu',
  '6': 'Chi phí',
  '7': 'Thu nhập khác',
  '8': 'Chi phí khác',
  '9': 'Xác định kết quả',
  '0': 'Ngoài bảng',
};

export async function seedHeThongTk(db: Db): Promise<{ tt_133: number; tt_99: number }> {
  return db.transaction(async (tx) => {
    await khoaGhi(tx, 'sys.he_thong_tk');
    const them = { tt_133: 0, tt_99: 0 };
    for (const [cheDo, ds] of [
      ['tt_133', TK_133],
      ['tt_99', TK_99],
    ] as const) {
      // Đếm cả dòng đã xóa: công ty xóa hết thì không nạp lại.
      const [co] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(heThongTk)
        .where(sql`${heThongTk.cheDo} = ${cheDo}`);
      if (co!.n) continue;
      for (const [i, [soHieu, ten]] of ds.entries()) {
        const cap = soHieu.length <= 3 ? 1 : soHieu.length === 4 ? 2 : 3;
        await tx.insert(heThongTk).values({
          code: await nextCode(tx, 'sys.he_thong_tk'),
          cheDo,
          soHieu,
          cap,
          tkCha: cap === 1 ? null : soHieu.slice(0, cap === 2 ? 3 : 4),
          ten,
          nhom: NHOM[soHieu[0]!] ?? null,
          thuTu: i + 1,
        });
      }
      them[cheDo] = ds.length;
    }
    return them;
  });
}
