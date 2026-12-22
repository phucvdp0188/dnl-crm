import { describe, expect, it } from 'vitest';
import { SoIssue } from '../issue.js';
import type { BanGhi } from './transform.js';
import { hau_web_lead } from './web-lead-du-lieu.js';

describe('CoHoi.GhiChu → crm.web_lead', () => {
  const co_hoi = (code: string, ghi_chu: string | null): BanGhi => ({
    id: `id-${code}`,
    code,
    ghi_chu,
    lien_he_id: null,
    created_at: '2026-12-01T00:00:00Z',
  });

  it('tách thẻ, bỏ khỏi ghi chú, mã lead theo mã cơ hội', () => {
    const c = co_hoi('CH1', 'Nguồn: trang liên hệ\nCần tư vấn\n[WEB:a1]\n[WEB:a2]');
    const bang = new Map<string, BanGhi[]>([['crm.co_hoi', [c, co_hoi('CH2', null)]]]);
    hau_web_lead(bang, new SoIssue('transform'));
    expect(c.ghi_chu).toBe('Nguồn: trang liên hệ\nCần tư vấn');
    expect(bang.get('crm.web_lead')!.map((l) => [l.code, l.ref, l.co_hoi_id, l.nguon])).toEqual([
      ['WL-CH1', 'a1', 'id-CH1', 'trang liên hệ'],
      ['WL-CH1-2', 'a2', 'id-CH1', 'trang liên hệ'],
    ]);
  });

  it('ref lặp: giữ cơ hội có mã nhỏ hơn, ghi cảnh báo', () => {
    const issues = new SoIssue('transform');
    const bang = new Map<string, BanGhi[]>([
      ['crm.co_hoi', [co_hoi('CH9', '[WEB:x]'), co_hoi('CH3', '[WEB:x]')]],
    ]);
    hau_web_lead(bang, issues);
    expect(bang.get('crm.web_lead')!.map((l) => l.code)).toEqual(['WL-CH3']);
    expect(issues.ds.map((i) => i.ma_loi)).toEqual(['web_ref_trung']);
  });
});
