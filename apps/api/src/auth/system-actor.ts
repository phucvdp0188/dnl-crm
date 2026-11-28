import { la_ma_quyen, type MaQuyen } from '@dnl/domain';
import type { SystemActor } from './actor.js';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Set không sửa được (Object.freeze không chặn được Set.add). */
const sealed = new WeakSet<object>();
class FrozenSet<T> extends Set<T> {
  constructor(values: Iterable<T>) {
    super(values); // Set gọi this.add trong constructor, nên dùng WeakSet thay vì field riêng.
    sealed.add(this);
  }
  override add(value: T): this {
    if (sealed.has(this)) throw new TypeError('Quyền của system actor không sửa được');
    return super.add(value);
  }
  override delete(): boolean {
    throw new TypeError('Quyền của system actor không sửa được');
  }
  override clear(): void {
    throw new TypeError('Quyền của system actor không sửa được');
  }
}

/**
 * Khai báo tác nhân hệ thống cho một job, ví dụ `defineSystemActor('cong-no-thang', ['CN_LAP'])`.
 * Thay cho cách cũ tạo bản sao user với VaiTro=Admin (`Links.js:link_sys_`, `Sales.js:gh_daily_`, `Web.js:WEB_SYS`).
 * Quyền cố định trong mã nguồn và đông cứng; mọi thao tác ghi audit với `actor_type = system`.
 */
export function defineSystemActor(job: string, permissions: readonly MaQuyen[]): SystemActor {
  if (!NAME.test(job)) throw new Error(`Tên job không hợp lệ: ${job}`);
  for (const p of permissions) if (!la_ma_quyen(p)) throw new Error(`Mã quyền không tồn tại: ${p}`);
  return Object.freeze({
    kind: 'system' as const,
    name: `system:${job}` as const,
    permissions: new FrozenSet(permissions) as ReadonlySet<MaQuyen>,
  });
}
