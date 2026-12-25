import { LOAI_DE_XUAT_MAC_DINH } from '@dnl/domain';
import { sql } from 'drizzle-orm';
import type { Db } from './client.js';
import { loadLedger, loaiDeXuat } from './schema/index.js';

/**
 * Loại đề xuất mặc định (`Workflow.js:dx_mauMacDinh_`), chỉ khi bảng còn trống. Ghi cả `mig.load_ledger`
 * để ETL ghi đè được bằng định nghĩa thật của công ty thay vì dừng vì trùng mã.
 */
export async function seedLoaiDeXuat(db: Db): Promise<number> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('dnl:seed-loai-de-xuat'))`);
    const [co] = await tx.select({ n: sql<number>`count(*)::int` }).from(loaiDeXuat);
    if (co!.n > 0) return 0;
    await tx.insert(loaiDeXuat).values(
      LOAI_DE_XUAT_MAC_DINH.map((l) => ({
        code: l.code,
        tenLoai: l.ten_loai,
        nhom: l.nhom,
        icon: l.icon,
        moTa: l.mo_ta,
        truong: l.truong,
        luongDuyet: l.luong_duyet,
        cheDo: l.che_do,
        chiHo: l.chi_ho,
        canChi: l.can_chi,
        vaiTamUng: l.vai_tam_ung,
        thuTu: l.thu_tu,
      })),
    );
    await tx
      .insert(loadLedger)
      .values(LOAI_DE_XUAT_MAC_DINH.map((l) => ({ bang: 'ops.loai_de_xuat', code: l.code })))
      .onConflictDoNothing();
    await tx.execute(sql`
      insert into sys.code_sequence as t (bang, tien_to, do_dem, gia_tri_ke)
      values ('ops.loai_de_xuat', 'LDX', 3, ${LOAI_DE_XUAT_MAC_DINH.length + 1})
      on conflict (bang) do update set gia_tri_ke = greatest(t.gia_tri_ke, excluded.gia_tri_ke)`);
    return LOAI_DE_XUAT_MAC_DINH.length;
  });
}
