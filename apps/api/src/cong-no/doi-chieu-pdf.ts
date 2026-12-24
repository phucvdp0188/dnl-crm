/**
 * PDF biên bản đối chiếu công nợ (`Finance.js:fin_dcHtml_`): mẫu cố định, chỉ chữ, trình bày theo
 * `common/pdf/kieu-pdf.ts`. VietQR chưa làm (chờ thư viện QR nội bộ, P7 mục 4).
 */
import { ENUM_NGHIEP_VU as E, so_tien_bang_chu, type DongSo, type NhanDongSo } from '@dnl/domain';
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

export interface DoiChieuPdf {
  code: string;
  cong_ty: CongTyPdf;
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
      return `Thanh toán phí${nhan.hinh_thuc ? ` (${E.HINH_THUC_TT.nhan_cua_ma[nhan.hinh_thuc] ?? nhan.hinh_thuc})` : ''}`;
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
  return bangKe(
    [56, 64, '*', 80],
    [
      [oTieuDe('Ngày'), oTieuDe('Mã'), oTieuDe('Diễn giải'), oTieuDe('Số tiền (đ)', 'right')],
      ...dong.map((d): TableCell[] => [
        ngayVn(d.ngay),
        d.ma,
        dienGiaiDong(d.nhan),
        phai(tien(d.tien)),
      ]),
      ...(dong.length ? [] : [['', '', 'Không có', phai('0')] as TableCell[]]),
    ],
    [0, 4, 0, 12],
  );
}

export function taoPdfDoiChieu(p: DoiChieuPdf): Promise<Buffer> {
  const dong = (nhan: string, so: number, dam = false): TableCell[] => [
    { text: nhan, bold: dam, color: dam ? MAU.navy : MAU.ink },
    { text: `${tien(so)} đ`, alignment: 'right', bold: dam, color: dam ? MAU.navy : MAU.ink },
  ];
  const tieuDeMuc = (text: string): Content => ({
    text,
    bold: true,
    color: MAU.navy,
    headlineLevel: 1,
  });
  const doc = taiLieu({
    tieu_de: `Biên bản đối chiếu công nợ ${p.code}`,
    cong_ty: p.cong_ty.ten,
    nhan_chan: `Đối chiếu công nợ ${p.code}`,
    content: [
      ...dauTrangCongTy(p.cong_ty),
      {
        text: 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ',
        bold: true,
        fontSize: 17,
        color: MAU.navy,
        alignment: 'center',
        margin: [0, 2, 0, 2],
      },
      {
        text: `Số ${p.code} · ${p.tu_ngay ? `từ ${ngayVn(p.tu_ngay)} ` : 'từ đầu '}đến ${ngayVn(p.den_ngay)}`,
        alignment: 'center',
        color: MAU.xam,
        margin: [0, 0, 0, 12],
      },
      {
        table: {
          widths: ['*'],
          body: [
            [
              {
                stack: [
                  { text: [{ text: 'Bên A: ', bold: true }, p.cong_ty.ten] },
                  {
                    text: [
                      { text: 'Bên B: ', bold: true },
                      p.ten_khach ?? '',
                      p.mst ? ` (MST ${p.mst})` : '',
                    ],
                  },
                ],
              },
            ],
          ],
        },
        layout: khungNhan(p.cong_ty.mau),
        margin: [0, 0, 0, 10],
      },
      {
        unbreakable: true,
        stack: [
          {
            table: {
              widths: ['*', 130],
              body: [
                dong('1. Số dư đầu kỳ', p.dau_ky),
                dong('2. Phát sinh trong kỳ', p.phat_sinh),
                dong('3. Đã thanh toán trong kỳ', p.da_thu),
                dong('4. Số dư cuối kỳ (1 + 2 − 3)', p.cuoi_ky, true),
              ],
            },
            layout: {
              hLineWidth: (i) => (i === 3 || i === 4 ? 1.5 : 0),
              vLineWidth: () => 0,
              hLineColor: () => MAU.navy,
              paddingTop: () => 4,
              paddingBottom: () => 4,
            },
          },
          {
            text: `Bằng chữ: ${so_tien_bang_chu(p.cuoi_ky)}`,
            italics: true,
            margin: [0, 4, 0, 10],
          },
        ],
      },
      tieuDeMuc('Chi tiết phát sinh'),
      bang(p.ps),
      tieuDeMuc('Chi tiết thanh toán'),
      bang(p.tt),
      ...(p.bi_cat
        ? [
            {
              text: 'Mỗi phía chỉ liệt kê tối đa 400 dòng; số tổng đã gồm mọi dòng.',
              italics: true,
              color: MAU.xam,
            } as Content,
          ]
        : []),
      {
        text: 'Quý khách vui lòng xác nhận số liệu hoặc báo chênh lệch cho chúng tôi.',
        margin: [0, 10, 0, 0],
      },
    ],
  });
  return taoBuffer(doc);
}
