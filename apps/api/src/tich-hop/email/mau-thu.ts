/**
 * Khung thư dùng chung (ADR-010 mục 3.3): tên công ty, nội dung, nút, chân thư; bản HTML và bản chữ song song.
 * Mọi giá trị đều được escape, nên nội dung lấy từ dữ liệu khách không chèn được thẻ hay link.
 */
export interface MauThu {
  ten_cong_ty: string;
  /** Chữ thuần: đoạn cách nhau bằng một dòng trống, gồm cả lời chào. */
  noi_dung: string;
  /** Chỉ nhận link `http(s)`. */
  nut?: { chu: string; url: string };
}

const KY_TU: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escape_html = (s: string): string => s.replace(/[&<>"']/g, (c) => KY_TU[c]!);

export function dung_thu(m: MauThu): { text: string; html: string } {
  const nut = m.nut && /^https?:\/\//i.test(m.nut.url) ? m.nut : undefined;
  const doan = m.noi_dung
    .split(/\n{2,}/)
    .map((d) => `<p>${escape_html(d).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
  const ten = escape_html(m.ten_cong_ty);
  return {
    text: nut ? `${m.noi_dung}\n\n${nut.chu}: ${nut.url}` : m.noi_dung,
    html: [
      '<!doctype html>',
      '<html lang="vi"><head><meta charset="utf-8"></head>',
      '<body style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.5">',
      '<div style="max-width:600px;margin:0 auto;padding:16px">',
      ten ? `<p style="font-size:18px;font-weight:bold">${ten}</p>` : '',
      doan,
      nut
        ? `<p><a href="${escape_html(nut.url)}" style="background:#1d4ed8;color:#ffffff;padding:10px 16px;text-decoration:none;border-radius:6px">${escape_html(nut.chu)}</a></p>`
        : '',
      ten ? `<p style="font-size:12px;color:#6b7280">${ten}</p>` : '',
      '</div></body></html>',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}
