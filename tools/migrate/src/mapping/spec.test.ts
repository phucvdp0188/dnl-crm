import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COT_TUY_CHON, SHEET_TUY_CHON, TIEU_DE_SHEET } from '../legacy/sheets.js';
import { phan_tich_quy_tac } from './quy-tac.js';
import { BANG } from './spec.js';
import { cap_nhat_tai_lieu } from './tai-lieu.js';
import { BANG_CHA } from '../lenh/load.js';

describe('spec ánh xạ', () => {
  it.each(BANG.map((b) => [b.sheet, b] as const))(
    '%s: mỗi cột của sheet có đúng một dòng',
    (_, b) => {
      const nguon = b.cot.map(([n]) => n);
      expect([...nguon].sort()).toEqual([...TIEU_DE_SHEET[b.sheet]!].sort());
    },
  );

  it.each(BANG.map((b) => [b.sheet, b] as const))(
    '%s: quy tắc hợp lệ, cột đích không trùng',
    (_, b) => {
      for (const bang of [b, ...(b.con ?? [])]) {
        const dich = bang.cot.map(([, d]) => d).filter((d) => d !== null);
        expect(new Set(dich).size).toBe(dich.length);
        for (const [n, d, k, q] of bang.cot) {
          expect(() => phan_tich_quy_tac(q), `${n}: ${q}`).not.toThrow();
          const qt = phan_tich_quy_tac(q);
          if (['bo', 'tach'].includes(qt.ten)) expect(d, n).toBeNull();
          else expect(k, n).not.toBeNull();
          if (qt.ten === 'tach') expect((b.con ?? []).map((c) => c.dich)).toContain(qt.tham_so);
        }
      }
      expect(b.cot.find(([n]) => n === b.khoa)?.[1]).toBe('code');
    },
  );

  it('có đủ 49 sheet (CH_PhanQuyen xử lý riêng) và 10 bảng con', () => {
    expect(BANG.map((b) => b.sheet).sort()).toEqual(
      Object.keys(TIEU_DE_SHEET)
        .filter((s) => s !== 'CH_PhanQuyen')
        .sort(),
    );
    expect(BANG.flatMap((b) => b.con ?? []).map((c) => c.dich)).toHaveLength(10);
  });
});

describe('docs/migration-mapping.md', () => {
  it('khớp spec (chạy "pnpm --filter @dnl/migrate gen:docs" nếu lệch)', () => {
    const doc = readFileSync(
      fileURLToPath(new URL('../../../../docs/migration-mapping.md', import.meta.url)),
      'utf8',
    );
    expect(cap_nhat_tai_lieu(doc)).toBe(doc);
  });
});

describe('legacy/sheets.ts', () => {
  it('khớp docs/input/headers.csv', () => {
    const csv = readFileSync(
      fileURLToPath(new URL('../../../../docs/input/headers.csv', import.meta.url)),
      'utf8',
    );
    const theo_sheet = new Map<string, string[]>();
    for (const dong of csv.split(/\r?\n/).slice(1)) {
      const m = dong.match(/^([^,]+),\d+,\d+,"?([^"]*)"?$/);
      if (m) theo_sheet.set(m[1]!, m[2]!.split('|'));
    }
    for (const [sheet, cot] of Object.entries(TIEU_DE_SHEET)) {
      // Sheet, cột của mã 3.16.30 chưa có trong `headers.csv`.
      if (SHEET_TUY_CHON.has(sheet)) continue;
      const tuy_chon = COT_TUY_CHON[sheet] ?? [];
      expect(
        cot.filter((c) => !tuy_chon.includes(c)),
        sheet,
      ).toEqual(theo_sheet.get(sheet));
    }
  });
});

describe('thứ tự nạp', () => {
  it('BANG_CHA có đủ mọi bảng đích của spec', () => {
    const thieu = BANG.map((b) => b.dich).filter(
      (d) => !(BANG_CHA as readonly string[]).includes(d),
    );
    expect(thieu).toEqual([]);
  });
});
