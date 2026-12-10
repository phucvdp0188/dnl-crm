/**
 * PDF biên bản đối chiếu công nợ (`Finance.js:fin_dcHtml_`): mẫu cố định, chỉ chữ. Font và chính sách
 * truy cập file dùng chung với PDF báo giá. VietQR chưa làm (chờ thư viện QR nội bộ, P7 mục 4).
 */
import { so_tien_bang_chu, type DongSo, type NhanDongSo } from '@dnl/domain';
import pdfmake from 'pdfmake';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces.js';
// Nạp cấu hình font của pdfmake (một lần cho cả tiến trình).
import '../sales/bao-gia-pdf.js';

export interface DoiChieuPdf {
  code: string;
  cong_ty: string;
  ten_khach: string | null;
  mst: string | null;
  tu_ngay: string | null;
  den_ngay: string | null;
  dau_ky: number;
  phat_sinh: number;
  da_thu: number;
  cuoi_ky: number;
  ps: readonly DongSo[];
  tt: readonly DongSo[];
  bi_cat: boolean;
}

const tien = (n: number) => n.toLocaleString('vi-VN');
const ngayVn = (n: string | null) => (n ? n.split('-').reverse().join('/') : '');

/** Câu tiếng Việt cho một dòng sổ, dựng từ nhãn có cấu trúc của domain. */
export function dienGiaiDong(nhan: NhanDongSo): string {
  switch (nhan.kieu) {
    case 'phi_dinh_ky':
      return `Phí ${nhan.ten_dv} kỳ ${nhan.ky}`;
    case 'no_cu':
      return `Nợ cũ${nhan.dien_giai ? `: ${nhan.dien_giai}` : ''}`;
    case 'nhap_tay':
      return nhan.dien_giai || 'Công nợ nhập tay';
    case 'don_hang':
      return `Đơn hàng ${nhan.don_hang_id}`;
    case 'thu_phi':
      return `Thanh toán phí${nhan.hinh_thuc ? ` (${nhan.hinh_thuc})` : ''}`;
    case 'thu_don':
      return `Thanh toán đơn ${nhan.don_hang_id}`;
    case 'hoan_don':
      return `Hoàn tiền đơn ${nhan.don_hang_id}`;
    case 'da_thu_khi_lap':
      return 'Đã thanh toán (ghi nhận khi lập)';
    case 'da_thu_khi_lap_don':
      return `Đã thanh toán đơn ${nhan.don_hang_id} (ghi nhận khi lập)`;
    case 'giam_tru':
      return 'Giảm trừ';
  }
}

function bang(dong: readonly DongSo[]): Content {
  const phai = (text: string): TableCell => ({ text, alignment: 'right' });
  const header = ['Ngày', 'Mã', 'Diễn giải', 'Số tiền (đ)'].map((text): TableCell => ({
    text,
    bold: true,
  }));
  return {
    table: {
      headerRows: 1,
      widths: [56, 64, '*', 80],
      body: [
        header,
        ...dong.map((d): TableCell[] => [
          ngayVn(d.ngay),
          d.ma,
          dienGiaiDong(d.nhan),
          phai(tien(d.tien)),
        ]),
        ...(dong.length ? [] : [['', '', 'Không có', phai('0')] as TableCell[]]),
      ],
    },
    layout: 'lightHorizontalLines',
    margin: [0, 4, 0, 8],
  };
}

export function taoPdfDoiChieu(p: DoiChieuPdf): Promise<Buffer> {
  const dong = (nhan: string, so: number, dam = false): Content => ({
    columns: [
      { text: nhan, bold: dam },
      { text: `${tien(so)} đ`, alignment: 'right', width: 130, bold: dam },
    ],
  });
  const doc: TDocumentDefinitions = {
    info: { title: `Biên bản đối chiếu công nợ ${p.code}` },
    defaultStyle: { font: 'Roboto', fontSize: 10 },
    content: [
      { text: p.cong_ty, bold: true, fontSize: 12 },
      {
        text: 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ',
        bold: true,
        fontSize: 15,
        alignment: 'center',
        margin: [0, 10, 0, 2],
      },
      {
        text: `Số ${p.code} · ${p.tu_ngay ? `từ ${ngayVn(p.tu_ngay)} ` : 'từ đầu '}đến ${ngayVn(p.den_ngay)}`,
        alignment: 'center',
        margin: [0, 0, 0, 10],
      },
      { text: [{ text: 'Bên A: ', bold: true }, p.cong_ty] },
      {
        text: [{ text: 'Bên B: ', bold: true }, p.ten_khach ?? '', p.mst ? ` (MST ${p.mst})` : ''],
        margin: [0, 0, 0, 8],
      },
      dong('1. Số dư đầu kỳ', p.dau_ky),
      dong('2. Phát sinh trong kỳ', p.phat_sinh),
      dong('3. Đã thanh toán trong kỳ', p.da_thu),
      dong('4. Số dư cuối kỳ (1 + 2 − 3)', p.cuoi_ky, true),
      {
        text: `Bằng chữ: ${so_tien_bang_chu(p.cuoi_ky)}`,
        italics: true,
        margin: [0, 2, 0, 8],
      },
      { text: 'Chi tiết phát sinh', bold: true },
      bang(p.ps),
      { text: 'Chi tiết thanh toán', bold: true },
      bang(p.tt),
      ...(p.bi_cat
        ? [
            {
              text: 'Mỗi phía chỉ liệt kê tối đa 400 dòng; số tổng đã gồm mọi dòng.',
              italics: true,
            },
          ]
        : []),
      {
        text: 'Quý khách vui lòng xác nhận số liệu hoặc báo chênh lệch cho chúng tôi.',
        margin: [0, 10, 0, 0],
      },
    ],
  };
  return pdfmake.createPdf(doc).getBuffer();
}
