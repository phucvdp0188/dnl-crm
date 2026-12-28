import type { MaQuyen } from '@dnl/domain';
import { can, type UserActor } from '../auth/actor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';

export const XEM_CHIEN_DICH: readonly MaQuyen[] = ['ZNS_CD', 'ZNS_DUYET'];
export const XEM_CAI_DAT: readonly MaQuyen[] = ['CAIDAT', 'ZNS_CD', 'ZNS_DUYET'];

/** Route xem mở cho một trong nhiều quyền; guard chỉ biết "đủ mọi quyền" nên xét ở đây. */
export function canMotTrong(actor: UserActor, ma: readonly MaQuyen[]): void {
  chiNhanVien(actor);
  if (!ma.some((m) => can(actor, m))) {
    throw new ProblemError(403, 'forbidden', `Bạn không có quyền: ${ma.join(' hoặc ')}.`);
  }
}
