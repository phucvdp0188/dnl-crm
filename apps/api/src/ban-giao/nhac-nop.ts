/**
 * Nhắc nhân viên nộp báo cáo công việc kỳ trước (`StaffOps.js:bcnv_reminders_`): thông báo trong app
 * (Q2), ngày đầu kỳ mới và nhắc lại sau hai ngày; người đã gửi thì thôi.
 */
import { ky_can_nhac_nv, nhan_ky_nv } from '@dnl/domain';
import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { guiThongBao } from '../common/thong-bao.js';
import type { DbOrTx } from '../db/client.js';
import { baoCaoNv, roles, users } from '../db/schema/index.js';
import { docBatBuoc } from './mau-ban-giao.service.js';

/** Trả số thông báo mới; chạy lại trong ngày không thêm. */
export async function nhacNopBaoCaoNv(tx: DbOrTx, homNay: string): Promise<number> {
  const den_han = ky_can_nhac_nv(homNay, await docBatBuoc(tx));
  if (!den_han.length) return 0;
  const da_gui = new Set(
    (
      await tx
        .select({ nv: baoCaoNv.nhanVienId, loai: baoCaoNv.loaiKy, ky: baoCaoNv.ky })
        .from(baoCaoNv)
        .where(
          and(
            isNull(baoCaoNv.deletedAt),
            ne(baoCaoNv.trangThai, 'nhap'),
            inArray(
              baoCaoNv.ky,
              den_han.map((d) => d.ky),
            ),
          ),
        )
    ).map((r) => `${r.nv}|${r.loai}|${r.ky}`),
  );
  const nhan = await tx
    .select({ id: users.id })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(
      and(
        isNull(users.deletedAt),
        eq(users.status, 'hoat_dong'),
        inArray(roles.code, ['NV', 'TN']),
      ),
    )
    .orderBy(users.code);
  let n = 0;
  for (const u of nhan) {
    const thieu = den_han.filter((d) => !da_gui.has(`${u.id}|${d.loai}|${d.ky}`));
    if (!thieu.length) continue;
    n += await guiThongBao(tx, {
      den: [u.id],
      nguoiGui: null,
      loai: 'nhac',
      tieuDe: 'Nhắc nộp báo cáo công việc',
      noiDung: `Bạn chưa gửi báo cáo công việc: ${thieu.map((d) => nhan_ky_nv(d.loai, d.ky)).join(', ')}.`,
      link: '/staff-reports',
      khoaTrung: `bcnv_nhac:${homNay}`,
    });
  }
  return n;
}
