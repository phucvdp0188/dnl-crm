/** Tính số dùng gói HĐĐT theo khách từ Hóa đơn tháng (`hddt_all_`), dùng chung cho API và `jobs:daily`. */
import { tinh_hddt, type SuDungKhach } from '@dnl/domain';
import { and, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import { goiHddt, hoaDonThang } from '../db/schema/index.js';

export type GoiRow = typeof goiHddt.$inferSelect;

function nhom<T>(ds: readonly T[], khoa: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of ds) m.set(khoa(x), [...(m.get(khoa(x)) ?? []), x]);
  return m;
}

export async function suDungTheoKhach(
  tx: DbOrTx,
  khachIds: readonly string[],
): Promise<Map<string, { goi: GoiRow[]; su_dung: SuDungKhach }>> {
  const out = new Map<string, { goi: GoiRow[]; su_dung: SuDungKhach }>();
  if (!khachIds.length) return out;
  const ids = [...khachIds];
  const goi = await tx
    .select()
    .from(goiHddt)
    .where(and(isNull(goiHddt.deletedAt), inArray(goiHddt.khachHangId, ids)));
  const hd = await tx
    .select({
      khach: hoaDonThang.khachHangId,
      ky: hoaDonThang.ky,
      so_dau_ra: hoaDonThang.soHdDauRa,
    })
    .from(hoaDonThang)
    .where(and(isNull(hoaDonThang.deletedAt), inArray(hoaDonThang.khachHangId, ids)));
  const hdKhach = nhom(hd, (h) => h.khach);
  for (const [khach, ds] of nhom(goi, (g) => g.khachHangId)) {
    const su_dung = tinh_hddt(
      ds.map((g) => ({
        id: g.id,
        code: g.code,
        ngay_mua: g.ngayMua,
        so_luong: g.goiSoLuong,
        da_dung_dau_ky: g.soDaDungDauKy,
        ngung: g.trangThai === 'ngung_dung',
      })),
      hdKhach.get(khach) ?? [],
    );
    out.set(khach, { goi: ds, su_dung });
  }
  return out;
}
