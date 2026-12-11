/**
 * Bộ ghi `.xlsx` tối thiểu, không phụ thuộc thư viện: gói zip kiểu "stored" (không nén) với vài phần XML.
 * Chữ ghi dạng `inlineStr` nên Excel không bao giờ hiểu một ô là công thức (`=`, `+`, `-`, `@` ở đầu).
 * Số tiền là số thật (định dạng `#,##0`); mã, MST, SĐT truyền vào dạng chuỗi nên giữ số 0 đầu.
 */

export type GiaTriO = string | number | null | undefined;
export interface OXlsx {
  v: GiaTriO;
  /** Chữ đậm (tiêu đề, dòng tổng). */
  dam?: boolean;
  /** Số hiển thị có ngăn nghìn. */
  tien?: boolean;
}
export type O = GiaTriO | OXlsx;

export interface TrangTinh {
  ten: string;
  hang: O[][];
  /** Số cột đầu giữ cố định khi cuộn (mặc định 0). */
  coDinhCot?: number;
  /** Số hàng đầu giữ cố định khi cuộn (mặc định 0). */
  coDinhHang?: number;
}

const ENC = new TextEncoder();

let BANG_CRC: Uint32Array | null = null;
export function crc32(b: Uint8Array): number {
  if (!BANG_CRC) {
    BANG_CRC = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      BANG_CRC[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = BANG_CRC[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Ký tự XML 1.0 không được phép (điều khiển trừ tab, xuống dòng) bị bỏ; còn lại được thoát. */
export function thoatXml(s: string): string {
  let kq = '';
  for (const k of s) {
    const m = k.codePointAt(0)!;
    // Điều khiển trừ tab, xuống dòng, về đầu dòng; và U+FFFE, U+FFFF.
    if ((m < 0x20 && m !== 9 && m !== 10 && m !== 13) || m === 0xfffe || m === 0xffff) continue;
    kq += k === '&' ? '&amp;' : k === '<' ? '&lt;' : k === '>' ? '&gt;' : k === '"' ? '&quot;' : k;
  }
  return kq;
}

/** `0 → A`, `25 → Z`, `26 → AA`. */
export function tenCot(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Tên sheet: tối đa 31 ký tự, không có `[]:*?/\`, không rỗng, không trùng (không phân biệt hoa thường). */
export function tenSheetHopLe(ten: string, daCo: string[]): string {
  const goc =
    ten
      .replace(/[[\]:*?/\\]/g, ' ')
      .trim()
      .slice(0, 31) || 'Sheet';
  let t = goc;
  for (let n = 2; daCo.some((x) => x.toLowerCase() === t.toLowerCase()); n++) {
    const duoi = ` (${n})`;
    t = goc.slice(0, 31 - duoi.length) + duoi;
  }
  return t;
}

function chuanHoa(o: O): OXlsx {
  return o !== null && typeof o === 'object' ? o : { v: o };
}

function xmlTrang(t: TrangTinh): string {
  const chuan = t.hang.map((h) => h.map(chuanHoa));
  const soCot = Math.max(1, ...chuan.map((h) => h.length));
  const rong: number[] = Array.from({ length: soCot }, () => 8);
  for (const h of chuan)
    h.forEach((o, i) => {
      const dai = o.v === null || o.v === undefined ? 0 : String(o.v).length;
      rong[i] = Math.min(60, Math.max(rong[i]!, dai + 2));
    });
  const cot = rong
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');
  const hang = chuan
    .map((h, r) => {
      const o = h
        .map((c, i) => {
          if (c.v === null || c.v === undefined || c.v === '') return '';
          const ref = `${tenCot(i)}${r + 1}`;
          const kieu = c.dam ? (c.tien ? 3 : 1) : c.tien ? 2 : 0;
          const s = kieu ? ` s="${kieu}"` : '';
          if (typeof c.v === 'number' && Number.isFinite(c.v))
            return `<c r="${ref}"${s}><v>${c.v}</v></c>`;
          return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${thoatXml(String(c.v))}</t></is></c>`;
        })
        .join('');
      return `<row r="${r + 1}">${o}</row>`;
    })
    .join('');
  const cd = t.coDinhCot ?? 0;
  const ch = t.coDinhHang ?? 0;
  const khung =
    cd || ch
      ? `<sheetViews><sheetView workbookViewId="0"><pane${cd ? ` xSplit="${cd}"` : ''}${ch ? ` ySplit="${ch}"` : ''} topLeftCell="${tenCot(cd)}${ch + 1}" activePane="${cd && ch ? 'bottomRight' : cd ? 'topRight' : 'bottomLeft'}" state="frozen"/></sheetView></sheetViews>`
      : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${khung}<cols>${cot}</cols><sheetData>${hang}</sheetData></worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

interface TepZip {
  ten: string;
  du_lieu: Uint8Array;
}

function ghiZip(teps: TepZip[]): Uint8Array {
  const phan: Uint8Array[] = [];
  const muc: Uint8Array[] = [];
  let vitri = 0;
  const u16 = (v: DataView, o: number, n: number) => v.setUint16(o, n, true);
  const u32 = (v: DataView, o: number, n: number) => v.setUint32(o, n, true);
  // Ngày giờ DOS cố định (2024-01-01 00:00): file giống nhau cho dữ liệu giống nhau.
  const gio = 0;
  const ngay = ((2024 - 1980) << 9) | (1 << 5) | 1;
  for (const t of teps) {
    const ten = ENC.encode(t.ten);
    const crc = crc32(t.du_lieu);
    const dau = new Uint8Array(30 + ten.length);
    const v = new DataView(dau.buffer);
    u32(v, 0, 0x04034b50);
    u16(v, 4, 20);
    u16(v, 6, 0x0800); // tên UTF-8
    u16(v, 8, 0); // stored
    u16(v, 10, gio);
    u16(v, 12, ngay);
    u32(v, 14, crc);
    u32(v, 18, t.du_lieu.length);
    u32(v, 22, t.du_lieu.length);
    u16(v, 26, ten.length);
    dau.set(ten, 30);
    const m = new Uint8Array(46 + ten.length);
    const w = new DataView(m.buffer);
    u32(w, 0, 0x02014b50);
    u16(w, 4, 20);
    u16(w, 6, 20);
    u16(w, 8, 0x0800);
    u16(w, 12, gio);
    u16(w, 14, ngay);
    u32(w, 16, crc);
    u32(w, 20, t.du_lieu.length);
    u32(w, 24, t.du_lieu.length);
    u16(w, 28, ten.length);
    u32(w, 42, vitri);
    m.set(ten, 46);
    phan.push(dau, t.du_lieu);
    muc.push(m);
    vitri += dau.length + t.du_lieu.length;
  }
  const kichMuc = muc.reduce((n, m) => n + m.length, 0);
  const cuoi = new Uint8Array(22);
  const c = new DataView(cuoi.buffer);
  u32(c, 0, 0x06054b50);
  u16(c, 8, teps.length);
  u16(c, 10, teps.length);
  u32(c, 12, kichMuc);
  u32(c, 16, vitri);
  const tat = [...phan, ...muc, cuoi];
  const kq = new Uint8Array(tat.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of tat) {
    kq.set(p, o);
    o += p.length;
  }
  return kq;
}

export function taoXlsx(trang: TrangTinh[]): Uint8Array {
  if (!trang.length) throw new Error('Cần ít nhất một sheet');
  const ten: string[] = [];
  for (const t of trang) ten.push(tenSheetHopLe(t.ten, ten));
  const x = (s: string): TepZip['du_lieu'] => ENC.encode(s);
  const dau = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const teps: TepZip[] = [
    {
      ten: '[Content_Types].xml',
      du_lieu: x(
        `${dau}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${trang
          .map(
            (_, i) =>
              `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
          )
          .join('')}</Types>`,
      ),
    },
    {
      ten: '_rels/.rels',
      du_lieu: x(
        `${dau}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ),
    },
    {
      ten: 'xl/workbook.xml',
      du_lieu: x(
        `${dau}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${ten
          .map((t, i) => `<sheet name="${thoatXml(t)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
          .join('')}</sheets></workbook>`,
      ),
    },
    {
      ten: 'xl/_rels/workbook.xml.rels',
      du_lieu: x(
        `${dau}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${trang
          .map(
            (_, i) =>
              `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
          )
          .join(
            '',
          )}<Relationship Id="rId${trang.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      ),
    },
    { ten: 'xl/styles.xml', du_lieu: x(STYLES) },
    ...trang.map((t, i) => ({ ten: `xl/worksheets/sheet${i + 1}.xml`, du_lieu: x(xmlTrang(t)) })),
  ];
  return ghiZip(teps);
}

export const KIEU_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
