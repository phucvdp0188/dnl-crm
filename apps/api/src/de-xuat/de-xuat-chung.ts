/** Phần dùng chung của đề xuất: danh bạ, quyền xem, ghi nợ chi hộ, dòng trao đổi hệ thống. */
import {
  co_thu_lai,
  dien_giai_chi_ho,
  duoc_xem,
  han_thu_chi_ho,
  loai_ky,
  ngay_dau_ky,
  ngay_viet_nam,
  quyen_hieu_luc,
  trang_thai_cong_no,
  type MaQuyen,
  type MaVaiTro,
  type NguoiDanhBa,
} from '@dnl/domain';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { notFound } from '../common/chung.js';
import { caiDatChu, ngayLe } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import type { DbOrTx } from '../db/client.js';
import {
  congNo,
  deXuat,
  deXuatBinhLuan,
  rolePermissions,
  roles,
  userPermissions,
  users,
} from '../db/schema/index.js';
import type { ScopeService } from '../scope/scope.service.js';

export type DeXuat = typeof deXuat.$inferSelect;

export const linkDeXuat = (id: string) => `requests/${id}`;

/** Tài khoản nhân viên, quyền hiệu lực (vai trò cộng ghi đè riêng). */
export async function danhBa(tx: DbOrTx): Promise<NguoiDanhBa[]> {
  const ds = await tx
    .select({
      id: users.id,
      roleId: users.roleId,
      vaiTro: roles.code,
      quanLy: users.quanLyTrucTiep,
      status: users.status,
    })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(isNull(users.deletedAt), eq(roles.actorType, 'staff')));
  const theoVaiTro = await tx.select().from(rolePermissions);
  const rieng = await tx.select().from(userPermissions);
  return ds.map((u) => ({
    id: u.id,
    vai_tro: u.vaiTro as MaVaiTro,
    quyen: quyen_hieu_luc(
      new Set(
        theoVaiTro.filter((p) => p.roleId === u.roleId).map((p) => p.permissionCode as MaQuyen),
      ),
      rieng
        .filter((p) => p.userId === u.id)
        .map((p) => ({ ma: p.permissionCode, hieu_luc: p.hieuLuc })),
    ),
    quan_ly_truc_tiep: u.quanLy,
    hoat_dong: u.status === 'hoat_dong',
  }));
}

/** `dx_canSee_`. */
export async function xemDuoc(
  tx: DbOrTx,
  scope: ScopeService,
  actor: UserActor,
  d: DeXuat,
): Promise<boolean> {
  const xem_nguoi_tao =
    can(actor, 'DX_XEM') &&
    !!d.nguoiTao &&
    (await scope.userIdsInScope(actor, tx)).includes(d.nguoiTao);
  return duoc_xem(
    { nguoi_tao: d.nguoiTao ?? '', trang_thai: d.trangThai as never, buoc: d.buoc },
    {
      id: actor.id,
      la_admin: actor.roleCode === 'AD',
      xem_nguoi_tao,
      dx_chi: can(actor, 'DX_CHI'),
    },
  );
}

const khongThay = () => notFound('Không tìm thấy đề xuất hoặc bạn không có quyền.');

/** Đề xuất người gọi được thấy; `lock` để khóa dòng đến hết transaction. */
export async function timDeXuat(
  tx: DbOrTx,
  scope: ScopeService,
  actor: UserActor,
  id: string,
  lock = false,
): Promise<DeXuat> {
  const q = tx
    .select()
    .from(deXuat)
    .where(and(eq(deXuat.id, id), isNull(deXuat.deletedAt)));
  const [row] = await (lock ? q.for('update') : q);
  if (!row || !(await xemDuoc(tx, scope, actor, row))) throw khongThay();
  return row;
}

/** Khóa dòng, kiểm quyền xem rồi kiểm phiên bản `If-Match`. */
export async function khoaDeXuat(
  tx: DbOrTx,
  scope: ScopeService,
  actor: UserActor,
  id: string,
  version: number,
): Promise<DeXuat> {
  const row = await timDeXuat(tx, scope, actor, id, true);
  if (row.version !== version) throw versionConflict();
  return row;
}

export async function ghiDeXuat(
  tx: DbOrTx,
  audit: AuditService,
  actor: UserActor,
  cur: DeXuat,
  doi: Partial<typeof deXuat.$inferInsert>,
  action: string,
  ctx: RequestContext,
  them?: object,
): Promise<DeXuat> {
  const [row] = await tx
    .update(deXuat)
    .set({ ...doi, version: cur.version + 1, updatedBy: actor.id, updatedAt: new Date() })
    .where(eq(deXuat.id, cur.id))
    .returning();
  await audit.record(
    {
      actor,
      action,
      entity: 'ops.de_xuat',
      entityId: cur.id,
      before: cur,
      after: them ? { ...row, ...them } : row,
      ctx,
    },
    tx,
  );
  return row!;
}

/** `cmt_sys_`: dòng ghi lại việc đã làm trong phần trao đổi. `nguoi` null là hệ thống. */
export async function ghiTraoDoi(
  tx: DbOrTx,
  deXuatId: string,
  nguoi: string | null,
  noiDung: string,
): Promise<void> {
  await tx.insert(deXuatBinhLuan).values({
    code: await nextCode(tx, 'ops.de_xuat_binh_luan'),
    deXuatId,
    luc: new Date(),
    nguoi,
    noiDung,
    createdBy: nguoi,
    updatedBy: nguoi,
  });
}

export const tienVn = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** `dx_finish_`: ghi khoản nợ chi hộ nếu phải thu lại và chưa ghi. Trả null nếu không ghi. */
export async function ghiNoChiHo(
  tx: DbOrTx,
  audit: AuditService,
  actor: UserActor,
  d: DeXuat,
  ctx: RequestContext,
): Promise<{ id: string; code: string; soTien: number } | null> {
  const soTien = Math.round(Number(d.soTien));
  if (
    d.congNoId ||
    !co_thu_lai({ chi_ho: d.chiHo, ma_kh: d.khachHangId, so_tien: soTien, du_lieu: d.duLieu })
  ) {
    return null;
  }
  const homNay = ngay_viet_nam();
  const ky = homNay.slice(0, 7);
  const [row] = await tx
    .insert(congNo)
    .values({
      code: await nextCode(tx, 'fin.cong_no'),
      khachHangId: d.khachHangId!,
      nguon: 'nhap_tay',
      ky,
      loaiKy: loai_ky(ky)!,
      ngayDauKy: ngay_dau_ky(ky),
      donGia: String(soTien),
      soTien: String(soTien),
      thueVat: 'kct',
      tongTien: String(soTien),
      hanTt: han_thu_chi_ho(homNay, await caiDatChu(tx, 'HanThanhToanDonNgay'), await ngayLe(tx)),
      trangThai: trang_thai_cong_no(soTien, 0),
      dienGiai: dien_giai_chi_ho(d.code, d.duLieu),
      createdBy: actor.id,
      updatedBy: actor.id,
    })
    .returning();
  await audit.record(
    {
      actor,
      action: 'cong_no.chi_ho',
      entity: 'fin.cong_no',
      entityId: row!.id,
      after: row,
      ctx,
    },
    tx,
  );
  return { id: row!.id, code: row!.code, soTien };
}

/** Xóa mềm khoản nợ chi hộ; chặn khi đã thu hoặc đã giảm trừ. */
export async function huyNoChiHo(
  tx: DbOrTx,
  audit: AuditService,
  actor: UserActor,
  congNoId: string,
  ctx: RequestContext,
): Promise<void> {
  const [cn] = await tx.select().from(congNo).where(eq(congNo.id, congNoId)).for('update');
  if (!cn || cn.deletedAt) return;
  const [pb] = await tx
    .execute<{ n: number }>(
      sql`
    select count(*)::int as n from fin.phan_bo_thanh_toan pb
    join fin.thanh_toan t on t.id = pb.thanh_toan_id and t.deleted_at is null
    where pb.cong_no_id = ${congNoId}`,
    )
    .then((r) => r.rows);
  if (Number(cn.daThu) > 0 || Number(cn.giamTru) > 0 || pb!.n > 0) {
    throw new ProblemError(
      409,
      'no_da_thu',
      `Khoản chi hộ ${cn.code} đã thu hoặc giảm trừ, không hủy được.`,
    );
  }
  const [sau] = await tx
    .update(congNo)
    .set({ deletedAt: new Date(), version: cn.version + 1, updatedBy: actor.id })
    .where(eq(congNo.id, congNoId))
    .returning();
  await audit.record(
    {
      actor,
      action: 'cong_no.huy_chi_ho',
      entity: 'fin.cong_no',
      entityId: congNoId,
      before: cn,
      after: sau,
      ctx,
    },
    tx,
  );
}
