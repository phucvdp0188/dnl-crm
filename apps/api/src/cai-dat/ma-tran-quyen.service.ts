/**
 * Ma trận vai trò × mã quyền (`sys.role_permissions`). Xem: `CAIDAT`. Sửa: chỉ vai trò Admin (C7, S53).
 * Luật chống leo thang nằm ở `@dnl/domain` `kiem_sua_ma_tran`; hiệu lực ngay vì `ActorLoader` nạp
 * quyền theo vai trò ở mỗi request.
 */
import {
  kiem_sua_ma_tran,
  la_ma_quyen,
  LoiNghiepVu,
  MA_QUYEN,
  MA_TRAN_MAC_DINH,
  MA_VAI_TRO,
  o_ma_tran_khoa,
  ma_cho_phep_vai_tro,
  type MaQuyen,
  type MaVaiTro,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { ActorLoader } from '../auth/actor-loader.service.js';
import { khoaGhi } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { DB, type Db } from '../db/client.js';
import { permissions, rolePermissions, roles } from '../db/schema/index.js';

export const MaTranBody = z.strictObject({ co: z.boolean() });

/** Theo thứ tự của danh mục trong mã; mục lạ xếp cuối. */
const thuTu = (ds: readonly string[], x: string) => {
  const i = ds.indexOf(x);
  return i < 0 ? ds.length : i;
};

@Injectable()
export class MaTranQuyenService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly loader: ActorLoader,
  ) {}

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
      quyen: quyen.map((q) => {
        const ma = q.code as MaQuyen;
        const hop = la_ma_quyen(q.code);
        return {
          ma: q.code,
          mo_ta: q.moTa,
          vai_tro: vaiTro.filter((v) => co.has(`${v.id}:${q.code}`)).map((v) => v.code),
          /** Vai trò mà ô này không đổi được (Admin giữ mã quản trị, nhà cung cấp luôn trống, mã ngoài danh sách của khách). */
          khoa: hop
            ? vaiTro
                .filter(
                  (v) =>
                    o_ma_tran_khoa(v.code as MaVaiTro, ma) ||
                    !ma_cho_phep_vai_tro(v.code as MaVaiTro, ma),
                )
                .map((v) => v.code)
            : vaiTro.map((v) => v.code),
          mac_dinh: hop ? MA_VAI_TRO.filter((v) => MA_TRAN_MAC_DINH[v].has(ma)) : [],
        };
      }),
    };
  }

  async set(
    actor: UserActor,
    ma: string,
    vaiTro: string,
    co: boolean,
    ctx: RequestContext,
  ): Promise<{ ma: string; vai_tro: MaVaiTro; co: boolean }> {
    if (!la_ma_quyen(ma)) {
      throw new ProblemError(404, 'not_found', `Không có mã quyền ${ma}.`);
    }
    const vt = MA_VAI_TRO.find((v) => v === vaiTro);
    if (!vt) throw new ProblemError(404, 'not_found', `Không có vai trò ${vaiTro}.`);
    return this.db.transaction(async (tx) => {
      // Cùng khóa với quản lý tài khoản: không để đổi vai trò Admin và đổi ma trận chen nhau.
      await khoaGhi(tx, 'nguoi_dung');
      const u = await this.loader.findById(actor.id, tx);
      if (!u || u.status !== 'hoat_dong' || u.sessionVersion !== actor.sessionVersion) {
        throw new ProblemError(401, 'unauthenticated', 'Chưa đăng nhập hoặc phiên đã hết hạn.');
      }
      try {
        kiem_sua_ma_tran({ nguoi_lam: u.roleCode as MaVaiTro, vai_tro: vt, ma, co });
      } catch (e) {
        if (!(e instanceof LoiNghiepVu)) throw e;
        throw new ProblemError(e.ma === 'chi_admin' ? 403 : 400, e.ma, e.message);
      }
      const [vtRow] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.code, vt));
      if (!vtRow) throw new ProblemError(404, 'not_found', `Chưa seed vai trò ${vt}.`);
      const khoa = and(
        eq(rolePermissions.roleId, vtRow.id),
        eq(rolePermissions.permissionCode, ma),
      );
      const [cu] = await tx.select().from(rolePermissions).where(khoa);
      if (co && !cu) {
        await tx.insert(rolePermissions).values({ roleId: vtRow.id, permissionCode: ma });
      } else if (!co && cu) {
        await tx.delete(rolePermissions).where(khoa);
      }
      if (!!cu !== co) {
        await this.audit.record(
          {
            actor,
            action: 'role.quyen',
            entity: 'sys.role_permissions',
            entityId: `${vt}:${ma}`,
            before: { vai_tro: vt, ma, co: !!cu },
            after: { vai_tro: vt, ma, co },
            ctx,
          },
          tx,
        );
      }
      return { ma, vai_tro: vt, co };
    });
  }
}
