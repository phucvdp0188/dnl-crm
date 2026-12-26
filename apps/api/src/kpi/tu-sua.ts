/** Không tự sửa đầu vào lương của mình (ADR-004 bổ sung S107): dùng cho thẻ KPI và màn dự án. */
import { co_phan_luong, ngay_viet_nam } from '@dnl/domain';
import type { UserActor } from '../auth/actor.js';
import { ProblemError } from '../common/problem.js';
import type { DbOrTx } from '../db/client.js';
import { napLuong, type DuLieuLuong } from './du-lieu.js';

export const coPhan = (data: DuLieuLuong, maDa: string, nguoi: string) =>
  co_phan_luong(data.dl, data.don_gia, data.cau_hinh, maDa, nguoi);

/**
 * Gọi một lần trước và một lần sau khi ghi trong cùng transaction: lần sau chặn việc tự thêm mình
 * (lỗi ném ra thì transaction rollback).
 */
export async function kiemTuSua(
  tx: DbOrTx,
  actor: UserActor,
  maDa: string,
  data?: DuLieuLuong,
): Promise<void> {
  if (actor.roleCode === 'AD') return;
  if (coPhan(data ?? (await napLuong(tx, ngay_viet_nam())), maDa, actor.code)) {
    throw new ProblemError(
      403,
      'forbidden',
      'Bạn có phần lương, thù lao trên hồ sơ này nên không tự sửa được thông tin tính lương. Nhờ quản lý cấp trên hoặc Admin ghi.',
    );
  }
}
