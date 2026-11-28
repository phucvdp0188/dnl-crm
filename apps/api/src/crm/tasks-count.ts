/** Đếm việc mở và quá hạn theo khách (`kh_list_`, `kh_360_`), có lọc mảng như `mang_filter_`. */
import { doan_danh_muc_cv, ngay_viet_nam, thuoc_mang } from '@dnl/domain';
import { and, eq, inArray, isNull, notInArray, or } from 'drizzle-orm';
import type { UserActor } from '../auth/actor.js';
import type { DbOrTx } from '../db/client.js';
import { congViec } from '../db/schema/index.js';
import { mangCuaActor } from '../common/chung.js';

export async function demViec(
  tx: DbOrTx,
  actor: UserActor,
  khachHangIds: string[],
): Promise<Map<string, { mo: number; qua_han: number }>> {
  const out = new Map<string, { mo: number; qua_han: number }>();
  if (!khachHangIds.length) return out;
  const rows = await tx
    .select({
      kh: congViec.khachHangId,
      han: congViec.hanXuLy,
      danhMuc: congViec.danhMuc,
      tieuDe: congViec.tieuDe,
      mau: congViec.mauCongViecCode,
      thucHien: congViec.nguoiThucHien,
      giamSat: congViec.nguoiGiamSat,
      phoiHop: congViec.nguoiPhoiHop,
    })
    .from(congViec)
    .where(
      and(
        inArray(congViec.khachHangId, khachHangIds),
        isNull(congViec.deletedAt),
        eq(congViec.luuTru, false),
        or(isNull(congViec.trangThai), notInArray(congViec.trangThai, ['hoan_thanh', 'huy'])),
      ),
    );
  const mang = mangCuaActor(actor);
  const homNay = ngay_viet_nam();
  for (const v of rows) {
    // Việc giao đích danh luôn hiện, kể cả khác mảng.
    const cuaToi =
      v.thucHien === actor.id || v.giamSat === actor.id || (v.phoiHop ?? []).includes(actor.id);
    const danhMuc = v.danhMuc || doan_danh_muc_cv(v.tieuDe, v.mau);
    if (!cuaToi && !thuoc_mang(mang, 'DanhMucCV', danhMuc)) continue;
    const c = out.get(v.kh!) ?? { mo: 0, qua_han: 0 };
    c.mo++;
    if (v.han && v.han < homNay) c.qua_han++;
    out.set(v.kh!, c);
  }
  return out;
}
