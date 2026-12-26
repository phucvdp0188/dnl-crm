import { describe, expect, it } from 'vitest';
import type { Sheet } from '../io.js';
import { SoIssue } from '../issue.js';
import { an_danh } from './anonymize.js';
import { sinh_du_lieu_gia } from './fake.js';
import { hau_nguon_cu } from './transform.js';

const bo = sinh_du_lieu_gia({ khach: 200, seed: 42 });
// `DeXuat`, `KPI_Chot` được chuyển nguyên sheet.
const sheets = new Map<string, Sheet>(
  (['DeXuat', 'KPI_Chot'] as const)
    .map((ten) => [ten, bo.sheet.get(ten)!] as const)
    .map(([ten, dong]) => [ten, { ten, cot: Object.keys(dong[0]!), dong }]),
);

describe('phiếu chi sinh từ đề xuất, lương', () => {
  it('gắn nguon_cu theo MaTT, phiếu khác để null', () => {
    const phieu = bo.sheet
      .get('ThanhToan')!
      .map((d) => ({ code: d.MaTT }) as Record<string, unknown>);
    hau_nguon_cu(phieu, sheets);
    const dem = (n: string | null) => phieu.filter((p) => p.nguon_cu === n).length;
    expect(dem('de_xuat')).toBe(3);
    expect(dem('kpi')).toBe(2);
    expect(dem(null)).toBe(phieu.length - 5);
  });

  it('ẩn danh chỉ giữ cột mã của sheet tham chiếu', () => {
    const co_cot_la = new Map<string, Sheet>([
      [
        'BanGiaoNV',
        {
          ten: 'BanGiaoNV',
          cot: ['MaBG', 'GhiChu'],
          dong: [{ MaBG: 'BG00001', GhiChu: 'chữ thật' }],
        },
      ],
    ]);
    const kq = an_danh(co_cot_la, 'k'.repeat(32), 'mat-khau-thu', new SoIssue('anonymize'));
    expect(kq.get('BanGiaoNV')!.cot).toEqual(['MaBG']);
    expect(JSON.stringify(kq.get('BanGiaoNV')!.dong)).not.toContain('chữ thật');
  });
});
