import ExcelJS from 'exceljs';
import type { Dong, Sheet } from './io.js';

/** Dữ liệu cần để ghi workbook giả (xem `lenh/fake.ts`). */
export interface DuLieuXlsx {
  sheet: Map<string, Dong[]>;
  cot_so: Map<string, Set<string>>;
  o_so_hoa: Array<{ sheet: string; code: string; cot: string }>;
}

/**
 * Ghi workbook giống bản tải về từ Google Sheets: cột kiểu `n` là ô số, cột khác là chuỗi
 * (hệ cũ đặt định dạng `@` cho mọi cột không phải số, `Db.js:db_formats_`).
 */
export async function ghi_xlsx(
  file: string,
  du_lieu: DuLieuXlsx,
  tieu_de: (sheet: string) => readonly string[],
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  for (const [ten, ds] of du_lieu.sheet) {
    const ws = wb.addWorksheet(ten);
    const cot = tieu_de(ten);
    ws.addRow([...cot]);
    const so = du_lieu.cot_so.get(ten) ?? new Set<string>();
    const so_hoa = new Set(
      du_lieu.o_so_hoa.filter((o) => o.sheet === ten).map((o) => `${o.code}|${o.cot}`),
    );
    const khoa = cot[0]!;
    for (const d of ds) {
      ws.addRow(
        cot.map((c) => {
          const v = d[c] ?? '';
          if (v === '') return null;
          if (so.has(c) || so_hoa.has(`${d[khoa]}|${c}`)) {
            const n = Number(v);
            return Number.isFinite(n) ? n : v;
          }
          return v;
        }),
      );
    }
  }
  await wb.xlsx.writeFile(file);
}

const p2 = (n: number) => String(n).padStart(2, '0');

/**
 * Ô Date của Excel không có múi giờ: ExcelJS trả Date mà các trường UTC chính là giờ ghi trên ô.
 * Ngày không có giờ → `yyyy-MM-dd` (như `db_norm_`), có giờ → `yyyy-MM-dd HH:mm:ss`.
 */
export function chuoi_ngay_excel(d: Date): string {
  const ngay = `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const s = d.getUTCSeconds();
  return h || m || s ? `${ngay} ${p2(h)}:${p2(m)}:${p2(s)}` : ngay;
}

/** Số không dùng ký hiệu mũ, giữ đủ chữ số. */
export function chuoi_so(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e21) return BigInt(n).toString();
  return n.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 });
}

export interface OSoTrongCotChuoi {
  sheet: string;
  dong: number;
  /** Giá trị cột đầu (mã của dòng). */
  ma: string;
  cot: string;
  gia_tri: string;
}

/** Đổi giá trị ô ExcelJS thành chuỗi. Trả thêm cờ `la_so` khi ô là số. */
export function chuoi_o(v: ExcelJS.CellValue): { s: string; la_so: boolean; la_ngay: boolean } {
  if (v === null || v === undefined) return { s: '', la_so: false, la_ngay: false };
  if (typeof v === 'string') return { s: v, la_so: false, la_ngay: false };
  if (typeof v === 'number') return { s: chuoi_so(v), la_so: true, la_ngay: false };
  if (typeof v === 'boolean') return { s: v ? 'TRUE' : 'FALSE', la_so: false, la_ngay: false };
  if (v instanceof Date) return { s: chuoi_ngay_excel(v), la_so: false, la_ngay: true };
  if (typeof v === 'object') {
    if ('richText' in v)
      return { s: v.richText.map((r) => r.text).join(''), la_so: false, la_ngay: false };
    if ('error' in v) return { s: '', la_so: false, la_ngay: false };
    if ('formula' in v || 'sharedFormula' in v) {
      const r = (v as { result?: ExcelJS.CellValue }).result;
      return chuoi_o(r ?? null);
    }
    if ('hyperlink' in v) {
      const h = v as { text?: unknown; hyperlink: string };
      return {
        s: typeof h.text === 'string' && h.text ? h.text : h.hyperlink,
        la_so: false,
        la_ngay: false,
      };
    }
  }
  return { s: String(v as unknown), la_so: false, la_ngay: false };
}

/** Đọc các sheet có tên trong `can_doc` (thiếu thì bỏ qua). Mọi ô thành chuỗi. */
export async function doc_xlsx(
  file: string,
  can_doc: readonly string[],
): Promise<{ sheet: Map<string, Sheet>; o_so: OSoTrongCotChuoi[]; o_ngay: OSoTrongCotChuoi[] }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const sheet = new Map<string, Sheet>();
  const o_so: OSoTrongCotChuoi[] = [];
  const o_ngay: OSoTrongCotChuoi[] = [];
  for (const ten of can_doc) {
    const ws = wb.getWorksheet(ten);
    if (!ws) continue;
    const dau = ws.getRow(1);
    const cot: string[] = [];
    dau.eachCell({ includeEmpty: true }, (c, i) => {
      cot[i - 1] = chuoi_o(c.value).s.trim();
    });
    const dong: Dong[] = [];
    ws.eachRow({ includeEmpty: false }, (r, so_dong) => {
      if (so_dong === 1) return;
      const d: Dong = {};
      let co_gia_tri = false;
      const ma = chuoi_o(r.getCell(1).value).s;
      cot.forEach((c, i) => {
        if (!c) return;
        const o = chuoi_o(r.getCell(i + 1).value);
        d[c] = o.s;
        if (o.s.trim() !== '') co_gia_tri = true;
        if (o.la_so) o_so.push({ sheet: ten, dong: so_dong, ma, cot: c, gia_tri: o.s });
        if (o.la_ngay) o_ngay.push({ sheet: ten, dong: so_dong, ma, cot: c, gia_tri: o.s });
      });
      if (co_gia_tri) dong.push(d);
    });
    sheet.set(ten, { ten, cot: cot.filter(Boolean), dong });
  }
  return { sheet, o_so, o_ngay };
}
