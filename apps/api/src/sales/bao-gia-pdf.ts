/**
 * PDF báo giá: một mẫu cố định (S4b). Mẫu văn bản cũ `CH_MauVanBan` (`Docs.js:doc_render_`) để P7.
 * Font Roboto đi kèm pdfmake có đủ dấu tiếng Việt.
 */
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
// Tài liệu chỉ dùng chữ: không tải URL, chỉ đọc file font.
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((path) => path.startsWith(FONT_DIR));

export interface DongPdf {
  ten_dv: string | null;
  so_luong: number | null;
  don_gia: number | null;
  thanh_tien: number | null;
  ghi_chu: string | null;
  tuy_chon: boolean;
  ncc_thu: boolean;
}

export interface BaoGiaPdf {
  code: string;
  cong_ty: string;
  ten_khach: string | null;
  mst: string | null;
  dia_chi: string | null;
  nguoi_lien_he: string | null;
  ngay_lap: string | null;
  hieu_luc_den: string | null;
  loi_mo_dau: string | null;
  tong_truoc_thue: number;
  tien_vat: number;
  tong_tien: number;
  gia_tri_gt: number;
  dong: DongPdf[];
}

const tien = (n: number | null) => (n ?? 0).toLocaleString('vi-VN');
const ngayVn = (n: string | null) => (n ? n.split('-').reverse().join('/') : '');

function bang(dong: DongPdf[]): Content {
  const phai = (text: string): TableCell => ({ text, alignment: 'right' });
  const header = ['STT', 'Dịch vụ', 'SL', 'Đơn giá (đ)', 'Thành tiền (đ)'].map(
    (text): TableCell => ({ text, bold: true }),
  );
  return {
    table: {
      headerRows: 1,
      widths: [28, '*', 32, 80, 90],
      body: [
        header,
        ...dong.map((d, i): TableCell[] => [
          String(i + 1),
          d.ghi_chu
            ? { stack: [d.ten_dv ?? '', { text: d.ghi_chu, italics: true, fontSize: 9 }] }
            : (d.ten_dv ?? ''),
          phai((d.so_luong ?? 1).toLocaleString('vi-VN')),
          phai(tien(d.don_gia)),
          phai(tien(d.thanh_tien)),
        ]),
      ],
    },
    layout: 'lightHorizontalLines',
    margin: [0, 6, 0, 6],
  };
}

export function taoPdfBaoGia(bg: BaoGiaPdf): Promise<Buffer> {
  const chinh = bg.dong.filter((d) => !d.tuy_chon && !d.ncc_thu);
  const tuyChon = bg.dong.filter((d) => d.tuy_chon);
  const nccThu = bg.dong.filter((d) => d.ncc_thu);
  const dongTin = (nhan: string, v: string | null): Content[] =>
    v ? [{ text: [{ text: `${nhan}: `, bold: true }, v] }] : [];
  const tong = (nhan: string, so: number, dam = false): Content => ({
    columns: [
      { text: nhan, alignment: 'right', bold: dam },
      { text: `${tien(so)} đ`, alignment: 'right', width: 130, bold: dam },
    ],
  });

  const doc: TDocumentDefinitions = {
    info: { title: `Báo giá ${bg.code}` },
    defaultStyle: { font: 'Roboto', fontSize: 10 },
    content: [
      { text: bg.cong_ty, bold: true, fontSize: 12 },
      { text: `BÁO GIÁ ${bg.code}`, bold: true, fontSize: 16, margin: [0, 10, 0, 2] },
      {
        text: [
          `Ngày lập: ${ngayVn(bg.ngay_lap)}`,
          bg.hieu_luc_den ? `   Hiệu lực đến: ${ngayVn(bg.hieu_luc_den)}` : '',
        ],
        margin: [0, 0, 0, 10],
      },
      ...dongTin('Kính gửi', bg.ten_khach),
      ...dongTin('Mã số thuế', bg.mst),
      ...dongTin('Địa chỉ', bg.dia_chi),
      ...dongTin('Người liên hệ', bg.nguoi_lien_he),
      ...(bg.loi_mo_dau ? [{ text: bg.loi_mo_dau, margin: [0, 8, 0, 0] } as Content] : []),
      bang(chinh),
      tong('Cộng trước thuế', bg.tong_truoc_thue),
      tong('Thuế GTGT', bg.tien_vat),
      tong('Tổng cộng', bg.tong_tien, true),
      ...(tuyChon.length
        ? [
            {
              text: 'Dịch vụ tùy chọn (không cộng vào tổng)',
              bold: true,
              margin: [0, 12, 0, 0],
            } as Content,
            bang(tuyChon),
          ]
        : []),
      ...(nccThu.length
        ? [
            {
              text: 'Dịch vụ do nhà cung cấp xuất hóa đơn và thu tiền trực tiếp',
              bold: true,
              margin: [0, 12, 0, 0],
            } as Content,
            bang(nccThu),
            tong('Tạm tính gồm thuế', bg.gia_tri_gt),
          ]
        : []),
    ],
  };
  return pdfmake.createPdf(doc).getBuffer();
}
