import { describe, expect, it } from 'vitest';
import type { Sheet } from '../io.js';
import { SoIssue } from '../issue.js';
import { an_danh } from './anonymize.js';
import { sinh_du_lieu_gia } from './fake.js';
import { hau_nguon_cu } from './transform.js';

const bo = sinh_du_lieu_gia({ khach: 200, seed: 42 });
// `DeXuat` được chuyển nguyên sheet, `KPI_Chot` chỉ đọc cột mã.
const sheets = new Map<string, Sheet>(
  [...bo.tham_chieu, ['DeXuat', bo.sheet.get('DeXuat')!] as const].map(([ten, dong]) => [
    ten,
    { ten, cot: Object.keys(dong[0]!), dong },
  ]),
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
    const co_luong = new Map<string, Sheet>([
      [
        'KPI_Chot',
        {
          ten: 'KPI_Chot',
          cot: ['ID', 'ThucLinh', 'MaTT1', 'MaTT2'],
          dong: [{ ID: 'KC00001', ThucLinh: '12000000', MaTT1: 'PT000001', MaTT2: '' }],
        },
      ],
    ]);
    const kq = an_danh(co_luong, 'k'.repeat(32), 'mat-khau-thu', new SoIssue('anonymize'));
    expect(kq.get('KPI_Chot')!.cot).toEqual(['ID', 'MaTT1', 'MaTT2']);
    expect(JSON.stringify(kq.get('KPI_Chot')!.dong)).not.toContain('12000000');
  });
});
