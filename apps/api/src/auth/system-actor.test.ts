import { describe, expect, it } from 'vitest';
import type { MaQuyen } from '@dnl/domain';
import { can } from './actor.js';
import { defineSystemActor } from './system-actor.js';

describe('defineSystemActor', () => {
  it('chỉ có các quyền khai báo trong mã nguồn', () => {
    const job = defineSystemActor('cong-no-thang', ['CN_LAP', 'CN_XEM']);
    expect(job.name).toBe('system:cong-no-thang');
    expect(can(job, 'CN_LAP')).toBe(true);
    expect(can(job, 'ND_QL')).toBe(false);
    expect(can(job, 'CAIDAT')).toBe(false);
  });

  it('không thêm quyền được sau khi tạo', () => {
    const job = defineSystemActor('nhac-no', ['CN_XEM']);
    expect(Object.isFrozen(job)).toBe(true);
    expect(() => (job.permissions as Set<MaQuyen>).add('ND_QL')).toThrow();
    expect(can(job, 'ND_QL')).toBe(false);
  });

  it('từ chối tên job hoặc mã quyền lạ', () => {
    expect(() => defineSystemActor('Admin Copy', [])).toThrow();
    expect(() => defineSystemActor('x', ['ADMIN' as MaQuyen])).toThrow();
  });
});
