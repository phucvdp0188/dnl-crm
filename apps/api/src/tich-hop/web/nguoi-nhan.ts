/** Người nhận khách từ website (`Web.js:web_nguoiNhan_`, W12). Cài đặt `WebNguoiNhan` giữ mã `ND…`. */
import { and, asc, eq, isNull } from 'drizzle-orm';
import { caiDatChu } from '../../common/du-lieu.js';
import type { DbOrTx } from '../../db/client.js';
import { roles, users } from '../../db/schema/index.js';

export const CAI_DAT_NGUOI_NHAN = 'WebNguoiNhan';
export const CAI_DAT_BAT = 'WebBat';

/** Mặc định bật (khi đã có khóa), như hệ cũ: chỉ đúng `Có` mới là bật nếu đã đặt. */
export const webBat = async (tx: DbOrTx): Promise<boolean> =>
  (await caiDatChu(tx, CAI_DAT_BAT, 'Có')) === 'Có';

export interface NguoiNhan {
  id: string;
  ho_ten: string;
}

const dangLam = and(
  isNull(users.deletedAt),
  eq(users.status, 'hoat_dong'),
  eq(roles.actorType, 'staff'),
);

/** Người đã chọn còn hoạt động, không thì Admin đầu tiên, không có thì null. */
export async function nguoiNhanWeb(tx: DbOrTx): Promise<NguoiNhan | null> {
  const chon = () =>
    tx
      .select({ id: users.id, ho_ten: users.hoTen })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId));
  const ma = await caiDatChu(tx, CAI_DAT_NGUOI_NHAN);
  if (ma) {
    const [u] = await chon().where(and(eq(users.code, ma), dangLam));
    if (u) return u;
  }
  const [admin] = await chon()
    .where(and(eq(roles.code, 'AD'), dangLam))
    .orderBy(asc(users.code))
    .limit(1);
  return admin ?? null;
}
