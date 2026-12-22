/**
 * PDF văn bản sinh từ mẫu (S55). Dùng pdfmake như `bao-gia-pdf.ts`: chạy trong tiến trình API, không
 * trình duyệt, không tải URL, font Roboto có sẵn dấu tiếng Việt. Chỉ vẽ chữ và bảng từ cây dòng của
 * `@dnl/domain` `dung_van_ban`; không có HTML hay mã từ mẫu.
 */
import { tach_ky_ten, type DongVanBan, type Doan } from '@dnl/domain';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import pdfmake from 'pdfmake';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces.js';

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
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((path) => path.startsWith(FONT_DIR));

export interface DongDichVuVb {
  ten_dv: string | null;
  so_luong: number | null;
  don_gia: number | null;
  thanh_tien: number | null;
  ghi_chu: string | null;
}

/** Dữ liệu cho các khối của mẫu; lưu cùng văn bản để dựng lại đúng bản đã gửi. */
export interface DuLieuKhoiVb {
  cong_ty: { nhan: string; gia_tri: string }[];
  ben_khach: { nhan: string; gia_tri: string }[];
  dich_vu: DongDichVuVb[];
  tong: { truoc_thue: number; tien_vat: number; tong_tien: number } | null;
  bac_thang: { khoang: string; muc_phi: number }[];
  ho_so: string[];
  noi_dung_phu_luc: string;
  ten_cong_ty: string;
  dia_chi_cong_ty: string;
}

export const DU_LIEU_KHOI_TRONG: DuLieuKhoiVb = {
  cong_ty: [],
  ben_khach: [],
  dich_vu: [],
  tong: null,
  bac_thang: [],
  ho_so: [],
  noi_dung_phu_luc: '',
  ten_cong_ty: '',
  dia_chi_cong_ty: '',
};

const tien = (n: number | null) => (n ?? 0).toLocaleString('vi-VN');

const runs = (doan: readonly Doan[]) => ({
  text: doan.map((d) => ({ text: d.text, bold: !!d.dam, italics: !!d.nghieng })),
});

function benKy(ds: readonly { nhan: string; gia_tri: string }[]): Content {
  return {
    table: {
      widths: [110, '*'],
      body: ds.map((d): TableCell[] => [{ text: d.nhan, color: '#444444' }, d.gia_tri]),
    },
    layout: 'noBorders',
    margin: [0, 2, 0, 6],
  };
}

function bangDichVu(k: DuLieuKhoiVb): Content[] {
  const phai = (text: string): TableCell => ({ text, alignment: 'right' });
  const out: Content[] = [
    {
      table: {
        headerRows: 1,
        widths: [26, '*', 34, 78, 84],
        body: [
          ['STT', 'Dịch vụ', 'SL', 'Đơn giá (đ)', 'Thành tiền (đ)'].map((text): TableCell => ({
            text,
            bold: true,
            alignment: 'center',
          })),
          ...k.dich_vu.map((d, i): TableCell[] => [
            { text: String(i + 1), alignment: 'center' },
            d.ghi_chu
              ? { stack: [d.ten_dv ?? '', { text: d.ghi_chu, italics: true, fontSize: 9 }] }
              : (d.ten_dv ?? ''),
            phai((d.so_luong ?? 1).toLocaleString('vi-VN')),
            phai(tien(d.don_gia)),
            phai(tien(d.thanh_tien)),
          ]),
        ],
      },
      margin: [0, 4, 0, 4],
    },
  ];
  if (k.tong) {
    const hang = (nhan: string, so: number, dam = false): Content => ({
      columns: [
        { text: nhan, alignment: 'right', bold: dam },
        { text: `${tien(so)} đ`, alignment: 'right', width: 120, bold: dam },
      ],
    });
    out.push(
      hang('Cộng trước thuế', k.tong.truoc_thue),
      hang('Thuế GTGT', k.tong.tien_vat),
      hang('Tổng cộng', k.tong.tong_tien, true),
    );
  }
  return out;
}

function noiDung(dong: readonly DongVanBan[], k: DuLieuKhoiVb): Content[] {
  const out: Content[] = [];
  for (const d of dong) {
    switch (d.kieu) {
      case 'h1':
        out.push({
          ...runs(d.doan),
          bold: true,
          fontSize: 15,
          alignment: 'center',
          margin: [0, 10, 0, 6],
        });
        break;
      case 'h2':
        out.push({ ...runs(d.doan), bold: true, fontSize: 12, margin: [0, 8, 0, 3] });
        break;
      case 'h3':
        out.push({ ...runs(d.doan), bold: true, margin: [0, 5, 0, 2] });
        break;
      case 'giua':
        out.push({ ...runs(d.doan), alignment: 'center', margin: [0, 2, 0, 2] });
        break;
      case 'phai':
        out.push({ ...runs(d.doan), alignment: 'right', margin: [0, 2, 0, 2] });
        break;
      case 'gach':
        out.push({ ...runs(d.doan), margin: [14, 1, 0, 1] });
        break;
      case 'doan':
        out.push({ ...runs(d.doan), alignment: 'justify', margin: [0, 2, 0, 2] });
        break;
      case 'khoi':
        out.push(...khoi(d.ten, d.tham_so, k));
        break;
    }
  }
  return out;
}

function khoi(ten: string, thamSo: string, k: DuLieuKhoiVb): Content[] {
  switch (ten) {
    case 'QUOC_HIEU':
      return [
        { text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', bold: true, alignment: 'center' },
        { text: 'Độc lập – Tự do – Hạnh phúc', bold: true, alignment: 'center' },
        { text: '—————', alignment: 'center', margin: [0, 0, 0, 6] },
      ];
    case 'DAU_TRANG':
      return [
        { text: k.ten_cong_ty, bold: true, fontSize: 12 },
        ...(k.dia_chi_cong_ty ? [{ text: k.dia_chi_cong_ty, fontSize: 9 } as Content] : []),
        { text: ' ', margin: [0, 0, 0, 4] },
      ];
    case 'BEN_BAN':
    case 'BEN_B':
      return [
        {
          text: ten === 'BEN_B' ? 'BÊN B (Bên cung cấp dịch vụ)' : 'Bên bán (Bên cung cấp dịch vụ)',
          bold: true,
          margin: [0, 4, 0, 0],
        },
        benKy(k.cong_ty),
      ];
    case 'BEN_MUA':
    case 'BEN_A':
      return [
        {
          text: ten === 'BEN_A' ? 'BÊN A (Khách hàng)' : 'Bên mua (Khách hàng)',
          bold: true,
          margin: [0, 4, 0, 0],
        },
        benKy(k.ben_khach),
      ];
    case 'BANG_DICH_VU':
      return bangDichVu(k);
    case 'BANG_BAC_THANG':
      return k.bac_thang.length
        ? [
            {
              table: {
                widths: ['*', 120],
                body: [
                  [
                    { text: 'Số hóa đơn trong tháng', bold: true },
                    { text: 'Phí (đ/tháng)', bold: true, alignment: 'right' },
                  ],
                  ...k.bac_thang.map((b): TableCell[] => [
                    b.khoang,
                    { text: tien(b.muc_phi), alignment: 'right' },
                  ]),
                ],
              },
              margin: [0, 4, 0, 4],
            },
          ]
        : [];
    case 'HO_SO_CAN_CUNG_CAP':
      return k.ho_so.map((h): Content => ({ text: `- ${h}`, margin: [14, 1, 0, 1] }));
    case 'NOI_DUNG_PHU_LUC':
      return k.noi_dung_phu_luc
        ? [{ text: k.noi_dung_phu_luc, alignment: 'justify', margin: [0, 2, 0, 2] }]
        : [];
    case 'KY_TEN': {
      const ben = tach_ky_ten(thamSo);
      return [
        {
          columns: ben.map((b): Content => ({
            stack: [
              { text: b.nhan, bold: true, alignment: 'center' },
              { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 9, alignment: 'center' },
              { text: b.ten, bold: true, alignment: 'center', margin: [0, 48, 0, 0] },
            ],
          })),
          margin: [0, 14, 0, 0],
          unbreakable: true,
        },
      ];
    }
    case 'NGAT_TRANG':
      return [{ text: '', pageBreak: 'after' }];
    default:
      // Khối chưa vẽ: bỏ qua (`kiem_mau` đã cảnh báo lúc lưu mẫu).
      return [];
  }
}

export function taoPdfVanBan(p: {
  tieu_de: string;
  dong: readonly DongVanBan[];
  khoi: DuLieuKhoiVb;
}): Promise<Buffer> {
  const doc: TDocumentDefinitions = {
    info: { title: p.tieu_de },
    defaultStyle: { font: 'Roboto', fontSize: 10.5, lineHeight: 1.25 },
    pageMargins: [56, 50, 56, 50],
    content: noiDung(p.dong, p.khoi),
  };
  return pdfmake.createPdf(doc).getBuffer();
}
