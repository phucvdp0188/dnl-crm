/**
 * `Projects.js:da_onDoneDon_`: dự án hoàn thành thì đơn gắn với nó hoàn thành, nếu đơn còn mở,
 * mọi dự án khác của đơn đã đóng và mọi dòng dịch vụ pháp lý của đơn đều đã có dự án.
 * Thiếu dự án cho dòng pháp lý thì chỉ nhắc người phụ trách đơn.
 * Hệ cũ đóng vai Admin để lưu đơn; ở đây là quy tắc có chủ đích của việc đóng dự án, người đóng
 * dự án ghi vào nhật ký, không cần DH_SUA.
 */
import { chi_thuoc_mang, don_da_dong, ngay_viet_nam } from '@dnl/domain';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { guiThongBao } from '../common/thong-bao.js';
import type { DbOrTx } from '../db/client.js';
import { donHang, duAn, duAnDongDon } from '../db/schema/index.js';
import { capNhatDon, danhMucTheoMa, dongCuaDon } from './don-hang-ghi.js';

export async function hoanThanhDonTheoDuAn(
  tx: DbOrTx,
  audit: AuditService,
  actor: UserActor,
  d: { id: string; code: string; donHangId: string | null },
  ctx: RequestContext,
): Promise<void> {
  if (!d.donHangId) return;
  const [don] = await tx
    .select()
    .from(donHang)
    .where(and(eq(donHang.id, d.donHangId), isNull(donHang.deletedAt)))
    .for('update');
  if (!don || don_da_dong(don.trangThai)) return;

  const duAnCuaDon = await tx
    .select({ id: duAn.id, trangThai: duAn.trangThai })
    .from(duAn)
    .where(
      and(
        eq(duAn.donHangId, don.id),
        isNull(duAn.deletedAt),
        sql`${duAn.trangThai} is distinct from 'huy'`,
      ),
    );
  if (duAnCuaDon.some((x) => x.id !== d.id && !['hoan_thanh', 'huy'].includes(x.trangThai ?? ''))) {
    return;
  }

  // Dự án gắn đơn mà không chọn dòng thì nhận mọi dòng còn lại (`da_donIdx_`).
  const ids = duAnCuaDon.map((x) => x.id);
  const chon = ids.length
    ? await tx
        .select({ duAnId: duAnDongDon.duAnId, dong: duAnDongDon.chiTietDonId })
        .from(duAnDongDon)
        .where(inArray(duAnDongDon.duAnId, ids))
    : [];
  const nhanHet = ids.some((id) => !chon.some((c) => c.duAnId === id));
  const daCo = new Set(chon.map((c) => c.dong));
  const dong = await dongCuaDon(tx, don.id);
  const nhom = await danhMucTheoMa(
    tx,
    dong.map((l) => l.maDv ?? ''),
  );
  const thieu = nhanHet
    ? 0
    : dong.filter(
        (l) =>
          l.cachBan !== 'gioi_thieu_ncc_thu' &&
          chi_thuoc_mang('NhomDV', nhom.get(l.maDv ?? '')?.[0]?.nhomDv ?? null) === 'phap_ly' &&
          !daCo.has(l.id),
      ).length;
  const nguoi = [don.nguoiPhuTrach ?? don.createdBy];
  if (thieu) {
    await guiThongBao(tx, {
      den: nguoi,
      nguoiGui: null,
      loai: 'da',
      tieuDe: `Kiểm tra hoàn thành đơn ${don.code}`,
      noiDung: `Các dự án của đơn đã xong nhưng còn ${thieu} dịch vụ pháp lý chưa có dự án.`,
      link: `orders/${don.id}`,
    });
    return;
  }
  await capNhatDon(tx, audit, {
    actor,
    cur: don,
    patch: { trangThai: 'hoan_thanh', ngayGiao: don.ngayGiao ?? ngay_viet_nam() },
    action: 'don_hang.hoan_thanh_theo_du_an',
    ctx,
  });
  await guiThongBao(tx, {
    den: nguoi.filter((u) => u !== actor.id),
    nguoiGui: actor.id,
    loai: 'da',
    tieuDe: `Đơn ${don.code} đã hoàn thành`,
    noiDung: `Mọi dự án của đơn đã xong (dự án ${d.code}).`,
    link: `orders/${don.id}`,
  });
}
