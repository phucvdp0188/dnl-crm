/** PDF đề nghị thanh toán kèm mã QR (`Docs.js:1429`, `Finance.js:147`): mẫu cố định, chỉ chữ và QR. */
import { so_tien_bang_chu } from '@dnl/domain';
import type { Content, TableCell } from 'pdfmake/interfaces.js';
import {
  bangKe,
  dauTrangCongTy,
  khungNhan,
  MAU,
  ngayVn,
  oTieuDe,
  taiLieu,
  taoBuffer,
  tien,
  type CongTyPdf,
} from '../common/pdf/kieu-pdf.js';

export interface DeNghiThanhToanPdf {
  cong_ty: CongTyPdf;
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

export function taoPdfDeNghiThanhToan(p: DeNghiThanhToanPdf): Promise<Buffer> {
  const phai = (text: string): TableCell => ({ text, alignment: 'right' });
  const noiDung: Content[] = [
    ...dauTrangCongTy(p.cong_ty),
    {
      text: 'ĐỀ NGHỊ THANH TOÁN',
      bold: true,
      fontSize: 17,
      color: MAU.navy,
      alignment: 'center',
      margin: [0, 2, 0, 12],
    },
    {
      table: {
        widths: ['*'],
        body: [
          [
            {
              text: [
                { text: 'Kính gửi: ', bold: true },
                p.ten_khach ?? '',
                p.mst ? ` (MST ${p.mst})` : '',
              ],
            },
          ],
        ],
      },
      layout: khungNhan(p.cong_ty.mau),
      margin: [0, 0, 0, 10],
    },
    bangKe(
      [58, 46, '*', 56, 90],
      [
        [
          oTieuDe('Mã'),
          oTieuDe('Kỳ'),
          oTieuDe('Diễn giải'),
          oTieuDe('Hạn'),
          oTieuDe('Còn phải thu (đ)', 'right'),
        ],
        ...p.dong.map((d): TableCell[] => [
          d.code,
          d.ky,
          d.dien_giai ?? '',
          ngayVn(d.han_tt),
          phai(tien(d.con_lai)),
        ]),
      ],
    ),
    {
      unbreakable: true,
      stack: [
        {
          text: `Số tiền đề nghị thanh toán: ${tien(p.so_tien)} đ`,
          bold: true,
          fontSize: 12,
          color: MAU.navy,
          alignment: 'right',
          margin: [0, 6, 0, 0],
        },
        {
          text: `Bằng chữ: ${so_tien_bang_chu(p.so_tien)}`,
          italics: true,
          alignment: 'right',
          margin: [0, 3, 0, 14],
        },
        {
          table: {
            widths: ['*', 120],
            body: [
              [
                {
                  stack: [
                    { text: 'Thông tin chuyển khoản', bold: true, color: MAU.navy },
                    { text: `Ngân hàng: ${p.ngan_hang}` },
                    { text: `Số tài khoản: ${p.so_tai_khoan}` },
                    { text: `Chủ tài khoản: ${p.chu_tai_khoan}` },
                    { text: `Nội dung: ${p.noi_dung}` },
                  ],
                },
                { qr: p.payload, fit: 120, alignment: 'right' },
              ],
            ],
          },
          layout: khungNhan(p.cong_ty.mau),
        },
      ],
    },
  ];
  return taoBuffer(
    taiLieu({
      tieu_de: 'Đề nghị thanh toán',
      cong_ty: p.cong_ty.ten,
      nhan_chan: 'Đề nghị thanh toán',
      content: noiDung,
    }),
  );
}
