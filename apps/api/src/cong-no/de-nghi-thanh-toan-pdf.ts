/** PDF đề nghị thanh toán kèm mã QR (`Docs.js:1429`, `Finance.js:147`): mẫu cố định, chỉ chữ và QR. */
import { so_tien_bang_chu } from '@dnl/domain';
import pdfmake from 'pdfmake';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces.js';
import '../sales/bao-gia-pdf.js';

export interface DeNghiThanhToanPdf {
  cong_ty: string;
  ten_khach: string | null;
  mst: string | null;
  dong: readonly {
    code: string;
    ky: string;
    dien_giai: string | null;
    han_tt: string | null;
    con_lai: number;
  }[];
  so_tien: number;
  noi_dung: string;
  payload: string;
  ngan_hang: string;
  so_tai_khoan: string;
  chu_tai_khoan: string;
}

const tien = (n: number) => n.toLocaleString('vi-VN');
const ngayVn = (n: string | null) => (n ? n.split('-').reverse().join('/') : '');

export function taoPdfDeNghiThanhToan(p: DeNghiThanhToanPdf): Promise<Buffer> {
  const phai = (text: string): TableCell => ({ text, alignment: 'right' });
  const header = ['Mã', 'Kỳ', 'Diễn giải', 'Hạn', 'Còn phải thu (đ)'].map((text): TableCell => ({
    text,
    bold: true,
  }));
  const noiDung: Content[] = [
    { text: p.cong_ty, bold: true, fontSize: 12 },
    {
      text: 'ĐỀ NGHỊ THANH TOÁN',
      bold: true,
      fontSize: 15,
      alignment: 'center',
      margin: [0, 10, 0, 8],
    },
    {
      text: [{ text: 'Kính gửi: ', bold: true }, p.ten_khach ?? '', p.mst ? ` (MST ${p.mst})` : ''],
      margin: [0, 0, 0, 8],
    },
    {
      table: {
        headerRows: 1,
        widths: [56, 46, '*', 52, 84],
        body: [
          header,
          ...p.dong.map((d): TableCell[] => [
            d.code,
            d.ky,
            d.dien_giai ?? '',
            ngayVn(d.han_tt),
            phai(tien(d.con_lai)),
          ]),
        ],
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 8],
    },
    { text: `Số tiền đề nghị thanh toán: ${tien(p.so_tien)} đ`, bold: true },
    { text: `Bằng chữ: ${so_tien_bang_chu(p.so_tien)}`, italics: true, margin: [0, 2, 0, 10] },
    {
      columns: [
        {
          width: '*',
          stack: [
            { text: 'Thông tin chuyển khoản', bold: true },
            { text: `Ngân hàng: ${p.ngan_hang}` },
            { text: `Số tài khoản: ${p.so_tai_khoan}` },
            { text: `Chủ tài khoản: ${p.chu_tai_khoan}` },
            { text: `Nội dung: ${p.noi_dung}` },
          ],
        },
        { qr: p.payload, fit: 120, width: 120, alignment: 'right' },
      ],
    },
  ];
  const doc: TDocumentDefinitions = {
    info: { title: 'Đề nghị thanh toán' },
    defaultStyle: { font: 'Roboto', fontSize: 10 },
    content: noiDung,
  };
  return pdfmake.createPdf(doc).getBuffer();
}
