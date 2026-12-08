/** Gắn đơn hàng, dự án vào cơ hội (`:link`). Quy tắc theo `co_hoi_khi_gan` của @dnl/domain. */
import { nhan_enum } from '@dnl/domain';
import type { S } from '../../lib/kieu';

export function thanhBodyGan(v: { don: string; duAn: string }): S['LeadLink'] {
  return { ...(v.don ? { don_hang_id: v.don } : {}), ...(v.duAn ? { du_an_id: v.duAn } : {}) };
}

export function kiemGan(v: { don: string; duAn: string }): string | null {
  return v.don || v.duAn ? null : 'Chọn đơn hàng hoặc dự án để gắn.';
}

/** Hậu quả nói trước khi gắn: cơ hội sang Thắng (kể cả đang Thua). */
export function hauQuaGan(giaiDoan: string | null): string {
  if (giaiDoan === 'thang') return 'Cơ hội đã Thắng, giai đoạn giữ nguyên; chỉ ghi thêm liên kết.';
  const tu = giaiDoan ? (nhan_enum('GD_CH', giaiDoan) ?? giaiDoan) : 'chưa có giai đoạn';
  return `Cơ hội sẽ chuyển từ "${tu}" sang "Thắng"${giaiDoan === 'thua' ? ' (kể cả đang Thua)' : ''}. Không có nút hoàn lại trên web.`;
}
