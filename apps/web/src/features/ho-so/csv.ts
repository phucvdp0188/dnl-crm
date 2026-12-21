/**
 * Đọc và ghi CSV cho nhập hàng loạt (menu 22). Nhận dấu phẩy hoặc chấm phẩy (Excel Việt Nam xuất `;`),
 * ô đặt trong ngoặc kép, `""` là một dấu ngoặc, ô có xuống dòng, BOM đầu file.
 */
export function docCsv(van: string): string[][] {
  const t = van.replace(/^\uFEFF/, '');
  const dau = lanhDau(t);
  const hang: string[][] = [];
  let dong: string[] = [];
  let o = '';
  let trongNgoac = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (trongNgoac) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          o += '"';
          i++;
        } else trongNgoac = false;
      } else o += c;
    } else if (c === '"' && o === '') trongNgoac = true;
    else if (c === dau) {
      dong.push(o);
      o = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      dong.push(o);
      o = '';
      hang.push(dong);
      dong = [];
    } else o += c;
  }
  if (o !== '' || dong.length) {
    dong.push(o);
    hang.push(dong);
  }
  return hang.filter((h) => h.some((x) => x.trim() !== ''));
}

/** Dấu ngăn cột: đếm ngoài ngoặc kép ở dòng đầu, `;` thắng khi nhiều hơn `,`. */
function lanhDau(t: string): ',' | ';' {
  let phay = 0;
  let cham = 0;
  let ngoac = false;
  for (const c of t) {
    if (c === '"') ngoac = !ngoac;
    else if (!ngoac) {
      if (c === '\n' || c === '\r') break;
      if (c === ',') phay++;
      else if (c === ';') cham++;
    }
  }
  return cham > phay ? ';' : ',';
}

/** Bảng chữ → danh sách bản ghi theo tên cột (không phân biệt hoa thường, bỏ khoảng trắng đầu cuối). */
export function bangThanhBanGhi(hang: string[][]): {
  cot: string[];
  dong: Record<string, string>[];
} {
  const [dau, ...thanh] = hang;
  const cot = (dau ?? []).map((c) => c.trim().toLowerCase());
  return {
    cot,
    dong: thanh.map((h) => Object.fromEntries(cot.map((c, i) => [c, (h[i] ?? '').trim()]))),
  };
}

/** Ô văn bản an toàn khi mở bằng Excel: ô bắt đầu bằng `= + - @` được thêm dấu nháy đơn. */
const anToan = (v: string) => (/^[=+\-@]/.test(v) ? `'${v}` : v);

export function taoCsv(hang: string[][]): string {
  return (
    '\uFEFF' +
    hang
      .map((h) =>
        h
          .map((v) => {
            const s = anToan(v);
            return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(','),
      )
      .join('\r\n')
  );
}
