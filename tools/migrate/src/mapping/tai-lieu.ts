import { ENUM_NGHIEP_VU } from '@dnl/domain';
import type { BangConSpec, BangSpec, CotSpec } from './kieu.js';
import { BANG } from './spec.js';

/**
 * Các bảng cột trong `docs/migration-mapping.md` sinh từ spec, nằm giữa
 * `<!-- sinh:<khóa> -->` và `<!-- /sinh -->`. Phần chữ còn lại viết tay.
 * Cập nhật: `pnpm --filter @dnl/migrate gen:docs`. Test `tai-lieu.test.ts` kiểm doc khớp spec.
 */

const o = (s: string | null) => (s === null ? '—' : `\`${s}\``);

function dong_bang(cot: readonly CotSpec[]): string[] {
  return [
    '| Nguồn | Đích | Kiểu đích | Quy tắc |',
    '|---|---|---|---|',
    ...cot.map(([n, d, k, q]) => `| ${o(n)} | ${o(d)} | ${k ?? '—'} | ${o(q)} |`),
  ];
}

function khoi(khoa: string, dong: string[]): string {
  return [`<!-- sinh:${khoa} -->`, ...dong, '<!-- /sinh -->'].join('\n');
}

export function khoi_bang(b: BangSpec): string {
  return khoi(`bang:${b.sheet}`, dong_bang(b.cot));
}

export function khoi_con(c: BangConSpec): string {
  return khoi(`con:${c.dich}`, dong_bang(c.cot));
}

export function khoi_enum(): string {
  const dong = ['| Enum | Mã ← nhãn hệ cũ |', '|---|---|'];
  for (const [ten, e] of Object.entries(ENUM_NGHIEP_VU)) {
    dong.push(`| \`${ten}\` | ${e.ma.map((m) => `\`${m}\` ← ${e.nhan_cua_ma[m]}`).join(' · ')} |`);
  }
  return khoi('enum', dong);
}

/** Mọi khối sinh, theo khóa. */
export function cac_khoi(): Map<string, string> {
  const kq = new Map<string, string>();
  kq.set('enum', khoi_enum());
  for (const b of BANG) {
    kq.set(`bang:${b.sheet}`, khoi_bang(b));
    for (const c of b.con ?? []) kq.set(`con:${c.dich}`, khoi_con(c));
  }
  return kq;
}

const MAU_KHOI = /<!-- sinh:([^ ]+) -->[\s\S]*?<!-- \/sinh -->/g;

/** Thay nội dung các khối sinh trong tài liệu. Khối có trong doc mà spec không có → lỗi. */
export function cap_nhat_tai_lieu(noi_dung: string): string {
  const khoi_moi = cac_khoi();
  const gap = new Set<string>();
  const kq = noi_dung.replace(MAU_KHOI, (_, khoa: string) => {
    const k = khoi_moi.get(khoa);
    if (!k) throw new Error(`Khối "${khoa}" trong tài liệu không có trong spec`);
    gap.add(khoa);
    return k;
  });
  const thieu = [...khoi_moi.keys()].filter((k) => !gap.has(k));
  if (thieu.length) throw new Error(`Tài liệu thiếu khối: ${thieu.join(', ')}`);
  return kq;
}
