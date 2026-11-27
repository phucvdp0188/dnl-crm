import type { components } from '@dnl/contracts';
import { MA_QUYEN, VAI_TRO } from '@dnl/domain';
import type { UserActor } from './actor.js';

/** Thông tin người dùng hiện tại, tương đương `Auth.js:auth_publicUser_`. */
export type Me = components['schemas']['Me'];

export function toMe(actor: UserActor): Me {
  return {
    id: actor.id,
    code: actor.code,
    username: actor.username,
    ho_ten: actor.hoTen,
    email: actor.email,
    vai_tro: { code: actor.roleCode, ten: VAI_TRO[actor.roleCode] ?? actor.roleName },
    actor_type: actor.actorType,
    mang: actor.mang,
    khach_hang_id: actor.khachHangId,
    doi_tac_id: actor.doiTacId,
    // Giữ thứ tự của danh mục quyền để client hiển thị ổn định.
    permissions: MA_QUYEN.filter((c) => actor.permissions.has(c)),
    must_change_password: actor.mustChangePassword,
  };
}
