/** Ma trận vai trò × mã quyền đang dùng (`sys.role_permissions`). Chỉ xem. */
import { MA_QUYEN, MA_VAI_TRO, type MaVaiTro } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import type { UserActor } from '../auth/actor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db } from '../db/client.js';
import { permissions, rolePermissions, roles } from '../db/schema/index.js';

/** Theo thứ tự của danh mục trong mã; mục lạ xếp cuối. */
const thuTu = (ds: readonly string[], x: string) => {
  const i = ds.indexOf(x);
  return i < 0 ? ds.length : i;
};

@Injectable()
export class MaTranQuyenService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async get(actor: UserActor) {
    chiNhanVien(actor);
    const vaiTro = (await this.db.select().from(roles)).sort(
      (a, b) => thuTu(MA_VAI_TRO, a.code) - thuTu(MA_VAI_TRO, b.code),
    );
    const quyen = (await this.db.select().from(permissions)).sort(
      (a, b) => thuTu(MA_QUYEN, a.code) - thuTu(MA_QUYEN, b.code),
    );
    const gan = await this.db.select().from(rolePermissions);
    const co = new Set(gan.map((g) => `${g.roleId}:${g.permissionCode}`));
    return {
      vai_tro: vaiTro.map((v) => ({
        ma: v.code as MaVaiTro,
        ten: v.ten,
        loai: v.actorType,
        pham_vi: v.phamVi,
      })),
      quyen: quyen.map((q) => ({
        ma: q.code,
        mo_ta: q.moTa,
        vai_tro: vaiTro.filter((v) => co.has(`${v.id}:${q.code}`)).map((v) => v.code),
      })),
    };
  }
}
