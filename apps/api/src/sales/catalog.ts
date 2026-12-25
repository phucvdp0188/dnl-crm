/** Danh mục cho form: nhân viên (chọn người phụ trách), mẫu dự án. */
import { Controller, Get, Inject } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { UserActor } from '../auth/actor.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { raApi } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db } from '../db/client.js';
import { mauDuAn, roles, users } from '../db/schema/index.js';

@Controller()
export class CatalogController {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Nhân viên đang hoạt động: mã, tên và vai trò, không có tên đăng nhập hay thông tin liên lạc. */
  @Get('users')
  @Authenticated()
  async users(@CurrentActor() actor: UserActor) {
    chiNhanVien(actor);
    const rows = await this.db
      .select({
        id: users.id,
        code: users.code,
        ho_ten: users.hoTen,
        vai_tro: roles.code,
        mang: users.mang,
        quan_ly_truc_tiep: users.quanLyTrucTiep,
      })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(
        and(isNull(users.deletedAt), eq(users.status, 'hoat_dong'), eq(roles.actorType, 'staff')),
      )
      .orderBy(asc(users.hoTen), asc(users.id));
    return { rows };
  }

  @Get('project-templates')
  @RequirePermission('DA_XEM')
  async projectTemplates(@CurrentActor() actor: UserActor) {
    chiNhanVien(actor);
    const rows = await this.db
      .select()
      .from(mauDuAn)
      .where(and(isNull(mauDuAn.deletedAt), eq(mauDuAn.kichHoat, true)))
      .orderBy(asc(mauDuAn.loaiDa), asc(mauDuAn.thuTu), asc(mauDuAn.code));
    return {
      rows: rows.map((r) => {
        const o = raApi(r);
        return {
          code: o.code,
          loai_da: o.loai_da,
          thu_tu: o.thu_tu,
          ten_viec: o.ten_viec,
          danh_muc: o.danh_muc,
          bat_dau_sau: o.bat_dau_sau,
          so_ngay: o.so_ngay,
          sau_buoc: o.sau_buoc,
          giao_cho: o.giao_cho,
          checklist: o.checklist,
        };
      }),
    };
  }
}
