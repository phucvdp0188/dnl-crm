import type { LoaiTacNhan, MaQuyen, MaVaiTro, PhamVi } from '@dnl/domain';

/** Người dùng đã đăng nhập, nạp lại từ DB ở mỗi request. */
export interface UserActor {
  readonly kind: 'user';
  readonly id: string;
  readonly code: string;
  readonly username: string;
  readonly hoTen: string;
  readonly email: string | null;
  readonly roleId: number;
  readonly roleCode: MaVaiTro;
  readonly roleName: string;
  readonly actorType: LoaiTacNhan;
  readonly phamVi: PhamVi;
  readonly mang: 'tat_ca' | 'ke_toan' | 'phap_ly';
  readonly khachHangId: string | null;
  readonly doiTacId: string | null;
  readonly mustChangePassword: boolean;
  readonly sessionVersion: number;
  readonly permissions: ReadonlySet<MaQuyen>;
}

/**
 * Tác nhân hệ thống cho job và tích hợp (ADR-004 mục 5). Không phải một dòng trong `sys.users`,
 * không mượn vai trò của ai: chỉ có các quyền khai báo trong mã nguồn.
 */
export interface SystemActor {
  readonly kind: 'system';
  readonly name: `system:${string}`;
  readonly permissions: ReadonlySet<MaQuyen>;
}

export type Actor = UserActor | SystemActor;

export function actorName(actor: Actor): string {
  return actor.kind === 'user' ? actor.username : actor.name;
}

export function can(actor: Actor, code: MaQuyen): boolean {
  return actor.permissions.has(code);
}

declare module 'fastify' {
  interface FastifyRequest {
    actor?: UserActor;
  }
}
