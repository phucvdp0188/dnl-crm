/**
 * Thẻ `[WEB:ref]` trong `CoHoi.GhiChu` → `crm.web_lead` (S7-M3 lát c, ADR-010 mục 5, W21, W32), để một form đã
 * gửi bên hệ cũ không tạo cơ hội thứ hai bên hệ mới. Thẻ được bỏ khỏi ghi chú. Chạy sau khi mọi sheet đã chuyển.
 */
import { tach_the_ref_web } from '@dnl/domain';
import type { SoIssue } from '../issue.js';
import { id_cua_ma } from '../uuid.js';
import type { BanGhi } from './transform.js';

export function hau_web_lead(bang: Map<string, BanGhi[]>, issues: SoIssue): void {
  const da_co = new Set<string>();
  const leads: BanGhi[] = [];
  const co_hoi = [...(bang.get('crm.co_hoi') ?? [])].sort((a, b) =>
    String(a.code).localeCompare(String(b.code)),
  );
  for (const c of co_hoi) {
    const { ref, ghi_chu } = tach_the_ref_web(c.ghi_chu as string | null);
    if (!ref.length) continue;
    c.ghi_chu = ghi_chu || null;
    const nguon = /^Nguồn: (.+)$/m.exec(ghi_chu)?.[1] ?? null;
    let thu = 0;
    for (const tho of ref) {
      const r = tho.trim();
      if (!r) continue;
      if (da_co.has(r)) {
        issues.them({
          muc_do: 'canh_bao',
          bang: 'CoHoi',
          code: String(c.code),
          cot: 'GhiChu',
          ma_loi: 'web_ref_trung',
          thong_diep: 'Thẻ website lặp ở nhiều cơ hội; giữ cơ hội có mã nhỏ hơn',
        });
        continue;
      }
      da_co.add(r);
      thu++;
      const code = `WL-${String(c.code)}${thu > 1 ? `-${thu}` : ''}`;
      leads.push({
        id: id_cua_ma('crm.web_lead', code),
        code,
        ref: r,
        co_hoi_id: c.id,
        lien_he_id: c.lien_he_id ?? null,
        nguon,
        luc: c.created_at ?? null,
        created_at: c.created_at ?? null,
      });
    }
  }
  bang.set('crm.web_lead', leads);
}
