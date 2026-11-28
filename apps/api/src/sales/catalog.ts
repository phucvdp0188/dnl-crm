/** Danh mục cho form: dịch vụ (soạn báo giá), nhân viên (chọn người phụ trách), mẫu dự án. */
import { ENUM_NGHIEP_VU } from '@dnl/domain';
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { UserActor } from '../auth/actor.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { raApi } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { parseBody } from '../common/problem.js';
import { DB, type Db } from '../db/client.js';
import { dichVu, mauDuAn, roles, users } from '../db/schema/index.js';
import { sanitize } from '../serialize/sanitize.js';

const ServiceQuery = z.object({
  nhom_dv: z.enum(ENUM_NGHIEP_VU.NHOM_DV.ma as [string, ...string[]]).optional(),
});

@Controller()
export class CatalogController {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Dòng giá chung đang kích hoạt; giá riêng theo khách, lĩnh vực lấy qua `quotes:price`. */
  @Get('services')
  @RequirePermission('HD_XEM')
  async services(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    chiNhanVien(actor);
    const q = parseBody(ServiceQuery, query);
    const rows = await this.db
      .select()
      .from(dichVu)
      .where(
        and(
          isNull(dichVu.deletedAt),
          isNull(dichVu.khachHangId),
          isNull(dichVu.linhVuc),
          eq(dichVu.kichHoat, true),
          q.nhom_dv ? eq(dichVu.nhomDv, q.nhom_dv) : undefined,
        ),
      )
      .orderBy(asc(dichVu.maDv));
    return {
      rows: sanitize(
        actor,
        'dich_vu',
        rows.map((r) => ({
          ma_dv: r.maDv,
          ten_dv: r.tenDv,
          nhom_dv: r.nhomDv,
          cach_tinh_phi: r.cachTinhPhi,
          chu_ky_thu: r.chuKyThu,
          don_gia: r.donGia === null ? null : Number(r.donGia),
          thue_vat_ban: r.thueVatBan,
          dvt: r.dvt,
          mo_ta: r.moTa,
          cach_ban: r.cachBan,
          don_gia_nhap: r.donGiaNhap === null ? null : Number(r.donGiaNhap),
          doi_tac_code: r.doiTacCode,
        })),
      ),
    };
  }

  /** Nhân viên đang hoạt động: chỉ tên và vai trò, không có thông tin liên lạc. */
  @Get('users')
  @Authenticated()
  async users(@CurrentActor() actor: UserActor) {
    chiNhanVien(actor);
    const rows = await this.db
      .select({
        id: users.id,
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
