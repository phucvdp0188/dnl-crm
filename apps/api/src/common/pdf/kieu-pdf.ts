/**
 * Kiểu trình bày chung của mọi PDF (S77, kiểu "Thanh lịch"): font, màu, đầu trang công ty, bảng,
 * khối khách, chân trang, chữ ký. Chỉ trình bày; chữ và số tiền do từng mẫu cung cấp.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import pdfmake from 'pdfmake';
import type {
  Column,
  Content,
  CustomTableLayout,
  TableCell,
  TDocumentDefinitions,
} from 'pdfmake/interfaces.js';
import type { DbOrTx } from '../../db/client.js';
import { caiDatChu } from '../du-lieu.js';

const require = createRequire(import.meta.url);
const FONT_DIR = join(dirname(require.resolve('pdfmake/package.json')), 'fonts', 'Roboto');

pdfmake.setFonts({
  Roboto: {
    normal: join(FONT_DIR, 'Roboto-Regular.ttf'),
    bold: join(FONT_DIR, 'Roboto-Medium.ttf'),
    italics: join(FONT_DIR, 'Roboto-Italic.ttf'),
    bolditalics: join(FONT_DIR, 'Roboto-MediumItalic.ttf'),
  },
});
// Không tải URL, chỉ đọc file font; logo đi vào dưới dạng data URL.
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((path) => path.startsWith(FONT_DIR));

/** `navy`, `pri`, `ink`, `line`, `bg` chép từ `packages/ui-tokens` (có test đối chiếu). */
export const MAU = {
  navy: '#0A1F3D',
  pri: '#1D5BD6',
  ink: '#0F1A2B',
  line: '#E6EAF0',
  bg: '#F4F6FA',
  /** Chữ phụ và đường kẻ trong bảng: xám trung tính, in đen trắng vẫn thấy. */
  xam: '#5B6472',
  vien: '#C5CCD8',
} as const;

export const mau_hop_le = (s: string): string => (/^#[0-9a-f]{6}$/i.test(s) ? s : MAU.pri);

const LOGO_TOI_DA = 400_000;

/** Cài đặt `LogoCongTy`: data URL PNG hoặc JPEG. Giá trị khác (link cũ, hỏng) thì không in. */
export function logo_hop_le(s: string): string | null {
  const gon = s.trim();
  if (gon.length > LOGO_TOI_DA) return null;
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(gon);
  if (!m) return null;
  const dau = Buffer.from(m[2]!.slice(0, 16), 'base64').toString('hex');
  return dau.startsWith(m[1] === 'png' ? '89504e470d0a1a0a' : 'ffd8ff') ? gon : null;
}

export const docLogo = async (tx: DbOrTx) => logo_hop_le(await caiDatChu(tx, 'LogoCongTy'));

/** Thông tin công ty ở đầu trang; khóa chưa cài thì chuỗi rỗng và không in dòng đó. */
export interface CongTyPdf {
  ten: string;
  dia_chi: string;
  mst: string;
  sdt: string;
  email: string;
  website: string;
  dai_dien: string;
  mau: string;
  logo: string | null;
}

export async function docCongTyPdf(tx: DbOrTx): Promise<CongTyPdf> {
  const c = (ten: string) => caiDatChu(tx, ten);
  return {
    ten: await c('TenCongTy'),
    dia_chi: (await c('DiaChiCongTy')) || (await c('VanPhongGiaoDich')),
    mst: await c('MSTCongTy'),
    sdt: await c('SDTCongTy'),
    email: await c('EmailCongTy'),
    website: await c('WebsiteCongTy'),
    dai_dien: await c('NguoiDaiDienCongTy'),
    mau: mau_hop_le(await c('MauThuongHieu')),
    logo: await docLogo(tx),
  };
}

export const tien = (n: number | null | undefined) => (n ?? 0).toLocaleString('vi-VN');
export const ngayVn = (n: string | null) => (n ? n.split('-').reverse().join('/') : '');

/* ───────────────────────── khối ───────────────────────── */

export const anhLogo = (logo: string, rong = 74): Content => ({
  image: logo,
  fit: [rong, 52],
  width: rong,
});

/** Logo, tên và liên hệ bên trái; `phai` (tiêu đề, số, ngày) bên phải; vạch màu bên dưới. */
export function dauTrangCongTy(ct: CongTyPdf, phai?: Content): Content[] {
  const lienHe = [
    ct.dia_chi,
    [ct.mst ? `MST: ${ct.mst}` : '', ct.sdt ? `ĐT: ${ct.sdt}` : ''].filter(Boolean).join('  ·  '),
    [ct.email, ct.website].filter(Boolean).join('  ·  '),
  ].filter(Boolean);
  const cot: Column[] = [
    ...(ct.logo ? [anhLogo(ct.logo)] : []),
    {
      width: '*',
      stack: [
        { text: ct.ten.toUpperCase(), bold: true, fontSize: 12.5, color: MAU.navy },
        ...lienHe.map((text): Content => ({
          text,
          fontSize: 8.2,
          color: MAU.xam,
          margin: [0, 1.5, 0, 0],
        })),
      ],
    },
    ...(phai ? [{ width: 'auto', stack: [phai] }] : []),
  ];
  return [{ columns: cot, columnGap: 12 }, vachMau(ct.mau)];
}

export const vachMau = (mau: string, rong = 515): Content => ({
  canvas: [{ type: 'line', x1: 0, y1: 0, x2: rong, y2: 0, lineWidth: 1.8, lineColor: mau }],
  margin: [0, 10, 0, 14],
});

/** Tiêu đề lớn và bảng nhãn–giá trị ở góc phải đầu trang. */
export function tieuDePhai(tieuDe: string, dong: [string, string][], mau: string): Content {
  return {
    stack: [
      { text: tieuDe, bold: true, fontSize: 21, color: mau, alignment: 'right' },
      {
        columns: [
          { width: '*', text: '' },
          {
            width: 'auto',
            table: {
              body: dong.map(([a, b]): TableCell[] => [
                { text: a, color: MAU.xam, noWrap: true },
                { text: b, bold: true, alignment: 'right', noWrap: true },
              ]),
            },
            layout: {
              hLineWidth: () => 0,
              vLineWidth: () => 0,
              paddingLeft: (i) => (i === 0 ? 0 : 10),
              paddingRight: () => 0,
              paddingTop: () => 1,
              paddingBottom: () => 1,
            },
          },
        ],
        margin: [0, 4, 0, 0],
      },
    ],
  };
}

/** Khung có vạch màu bên trái: khối khách hàng, lưu ý. */
export const khungNhan = (mau: string): CustomTableLayout => ({
  hLineWidth: () => 0,
  vLineWidth: (i) => (i === 0 ? 3 : 0),
  vLineColor: () => mau,
  paddingLeft: () => 12,
  paddingRight: () => 8,
  paddingTop: () => 6,
  paddingBottom: () => 6,
});

/** Bảng dữ liệu: chỉ đường kẻ ngang mảnh, kẻ cuối đậm hơn. */
export const keNgang: CustomTableLayout = {
  hLineWidth: (i, node) => (i === node.table.body.length ? 1 : 0.6),
  vLineWidth: () => 0,
  hLineColor: (i, node) => (i === node.table.body.length ? MAU.navy : MAU.vien),
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 5,
  paddingBottom: () => 5,
};

export type Canh = 'left' | 'center' | 'right';

/** Ô tiêu đề cột; canh theo nội dung của cột. */
export const oTieuDe = (text: string, canh: Canh = 'left', phu = false): TableCell => ({
  text,
  bold: true,
  fontSize: 8.5,
  alignment: canh,
  color: phu ? MAU.xam : MAU.navy,
  fillColor: MAU.bg,
});

/** Bảng có tiêu đề lặp lại ở trang sau, không cắt đôi một dòng. */
export function bangKe(
  widths: (number | string)[],
  body: TableCell[][],
  margin: [number, number, number, number] = [0, 4, 0, 4],
): Content {
  return {
    table: { headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths, body },
    layout: keNgang,
    margin,
  };
}

/** Bảng phụ ít dòng đi cùng tiêu đề sang trang sau, không để tiêu đề nằm trơ cuối trang. */
export const giuCung = (soDong: number, khoi: Content[]): Content => ({
  unbreakable: soDong <= 10,
  stack: khoi,
});

export interface BenKy {
  nhan: string;
  ten: string;
}

/** Khối ký hai bên, luôn nằm trọn một trang. */
export const khoiKy = (ben: readonly BenKy[]): Content => ({
  unbreakable: true,
  margin: [0, 22, 0, 0],
  columns: ben.map((b): Content => ({
    alignment: 'center',
    stack: [
      { text: b.nhan, bold: true, color: MAU.navy },
      { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 8.5, color: MAU.xam },
      { text: b.ten || ' ', bold: true, margin: [0, 52, 0, 0] },
    ],
  })),
});

/** "Tên công ty · số văn bản · Trang x/y". */
export function chanTrang(
  congTy: string,
  nhan: string,
  le = 40,
): NonNullable<TDocumentDefinitions['footer']> {
  return (trang, tong, kho) => ({
    margin: [le, 14, le, 0],
    fontSize: 8,
    color: MAU.xam,
    stack: [
      {
        canvas: [
          {
            type: 'line',
            x1: 0,
            y1: 0,
            x2: kho.width - 2 * le,
            y2: 0,
            lineWidth: 0.6,
            lineColor: MAU.vien,
          },
        ],
      },
      {
        columns: [
          { text: congTy },
          { text: `${nhan} · Trang ${trang}/${tong}`, alignment: 'right' },
        ],
        columnGap: 10,
        margin: [0, 5, 0, 0],
      },
    ],
  });
}

/** Lề, chữ và chân trang chuẩn của các mẫu cố định. */
export const taiLieu = (p: {
  tieu_de: string;
  cong_ty: string;
  nhan_chan: string;
  content: Content[];
}): TDocumentDefinitions => ({
  info: { title: p.tieu_de },
  pageMargins: [40, 36, 40, 48],
  defaultStyle: { font: 'Roboto', fontSize: 10, color: MAU.ink, lineHeight: 1.15 },
  footer: chanTrang(p.cong_ty, p.nhan_chan),
  content: p.content,
});

export const taoBuffer = (doc: TDocumentDefinitions): Promise<Buffer> =>
  pdfmake.createPdf(doc).getBuffer();
