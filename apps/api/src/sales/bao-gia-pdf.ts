/**
 * PDF báo giá: một mẫu cố định (S4b), trình bày theo `common/pdf/kieu-pdf.ts` (S77).
 * Mẫu văn bản `BG` đi đường khác (`van-ban-pdf.ts`).
 */
import { so_tien_bang_chu } from '@dnl/domain';
import type { Content, TableCell } from 'pdfmake/interfaces.js';
import {
  bangKe,
  dauTrangCongTy,
  giuCung,
  khoiKy,
  khungNhan,
  MAU,
  ngayVn,
  oTieuDe,
  taiLieu,
  taoBuffer,
  tien,
  tieuDePhai,
  type CongTyPdf,
} from '../common/pdf/kieu-pdf.js';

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
  cong_ty: CongTyPdf;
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

/** Bảng tùy chọn và bảng NCC thu (`phu`) in nhạt, nhỏ hơn để không lẫn với bảng tính tiền. */
function bang(dong: DongPdf[], phu = false): Content {
  const chu = phu ? { fontSize: 9, color: MAU.xam } : {};
  const o = (text: string, them: object = {}): Content => ({ text, ...chu, ...them });
  const phai = (text: string): TableCell => o(text, { alignment: 'right' });
  return bangKe(
    [24, '*', 26, 72, 82],
    [
      [
        oTieuDe('STT', 'center', phu),
        oTieuDe('Dịch vụ', 'left', phu),
        oTieuDe('SL', 'right', phu),
        oTieuDe('Đơn giá (đ)', 'right', phu),
        oTieuDe('Thành tiền (đ)', 'right', phu),
      ],
      ...dong.map((d, i): TableCell[] => {
        const ten = o(d.ten_dv ?? '', phu ? {} : { bold: true });
        return [
          o(String(i + 1), { alignment: 'center' }),
          d.ghi_chu ? { stack: [ten, { text: d.ghi_chu, fontSize: 8.5, color: MAU.xam }] } : ten,
          phai((d.so_luong ?? 1).toLocaleString('vi-VN')),
          phai(tien(d.don_gia)),
          phai(tien(d.thanh_tien)),
        ];
      }),
    ],
  );
}

function khoiKhach(bg: BaoGiaPdf): Content {
  const dong = [
    ['Mã số thuế', bg.mst],
    ['Địa chỉ', bg.dia_chi],
    ['Người liên hệ', bg.nguoi_lien_he],
  ].filter((d): d is [string, string] => !!d[1]);
  const o: Content[] = [
    { text: 'KÍNH GỬI', bold: true, fontSize: 8, color: bg.cong_ty.mau, characterSpacing: 0.8 },
    {
      text: bg.ten_khach ?? '',
      bold: true,
      fontSize: 12,
      color: MAU.navy,
      margin: [0, 3, 0, 3],
    },
    ...(dong.length
      ? [
          {
            table: {
              widths: [78, '*'],
              body: dong.map(([a, b]): TableCell[] => [{ text: a, color: MAU.xam }, b]),
            },
            layout: {
              defaultBorder: false,
              paddingLeft: () => 0,
              paddingTop: () => 1,
              paddingBottom: () => 1,
            },
          } as Content,
        ]
      : []),
  ];
  return { table: { widths: ['*'], body: [[{ stack: o }]] }, layout: khungNhan(bg.cong_ty.mau) };
}

/** Cộng trước thuế, thuế, tổng cộng: khối bên phải, tổng kẹp giữa hai vạch đậm. */
function khoiTong(bg: BaoGiaPdf): Content {
  const hang = (nhan: string, so: number): TableCell[] => [
    { text: nhan, color: MAU.xam },
    { text: `${tien(so)} đ`, alignment: 'right' },
  ];
  return {
    columns: [
      { width: '*', text: '' },
      {
        width: 250,
        table: {
          widths: ['*', 'auto'],
          body: [
            hang('Cộng trước thuế', bg.tong_truoc_thue),
            hang('Thuế GTGT', bg.tien_vat),
            [
              { text: 'TỔNG CỘNG', bold: true, fontSize: 11, color: MAU.navy },
              {
                text: `${tien(bg.tong_tien)} đ`,
                bold: true,
                fontSize: 13,
                color: MAU.navy,
                alignment: 'right',
              },
            ],
          ],
        },
        layout: {
          hLineWidth: (i) => (i >= 2 ? 1.5 : 0),
          vLineWidth: () => 0,
          hLineColor: () => MAU.navy,
          paddingLeft: () => 8,
          paddingRight: () => 6,
          paddingTop: (i) => (i === 2 ? 6 : 3),
          paddingBottom: (i) => (i === 2 ? 6 : 3),
        },
      },
    ],
  };
}

const tieuDeBang = (text: string, ghi = ''): Content => ({
  text: [
    { text, bold: true, color: MAU.navy },
    { text: ghi, italics: true, fontSize: 9, color: MAU.xam },
  ],
  margin: [0, 14, 0, 2],
});

export function taoPdfBaoGia(bg: BaoGiaPdf): Promise<Buffer> {
  const chinh = bg.dong.filter((d) => !d.tuy_chon && !d.ncc_thu);
  const tuyChon = bg.dong.filter((d) => d.tuy_chon);
  const nccThu = bg.dong.filter((d) => d.ncc_thu);
  const ct = bg.cong_ty;

  const doc = taiLieu({
    tieu_de: `Báo giá ${bg.code}`,
    cong_ty: ct.ten,
    nhan_chan: `Báo giá ${bg.code}`,
    content: [
      ...dauTrangCongTy(
        ct,
        tieuDePhai(
          'BÁO GIÁ',
          [
            ['Số', bg.code],
            ['Ngày lập', ngayVn(bg.ngay_lap)],
            ...(bg.hieu_luc_den
              ? [['Hiệu lực đến', ngayVn(bg.hieu_luc_den)] as [string, string]]
              : []),
          ],
          ct.mau,
        ),
      ),
      khoiKhach(bg),
      ...(bg.loi_mo_dau ? [{ text: bg.loi_mo_dau, margin: [0, 12, 0, 4] } as Content] : []),
      { ...(bang(chinh) as object), margin: [0, 8, 0, 4] } as Content,
      {
        unbreakable: true,
        stack: [
          khoiTong(bg),
          {
            text: [
              { text: 'Bằng chữ: ', bold: true },
              { text: `${so_tien_bang_chu(bg.tong_tien)}.`, italics: true },
            ],
            alignment: 'right',
            margin: [0, 6, 0, 0],
          },
        ],
      },
      ...(tuyChon.length
        ? [
            giuCung(tuyChon.length, [
              tieuDeBang('Dịch vụ tùy chọn', ' (không cộng vào tổng)'),
              bang(tuyChon, true),
            ]),
          ]
        : []),
      ...(nccThu.length
        ? [
            giuCung(nccThu.length, [
              tieuDeBang('Dịch vụ do nhà cung cấp xuất hóa đơn và thu tiền trực tiếp'),
              bang(nccThu, true),
              {
                text: `Tạm tính gồm thuế: ${tien(bg.gia_tri_gt)} đ`,
                alignment: 'right',
                color: MAU.xam,
                margin: [0, 2, 6, 0],
              },
            ]),
          ]
        : []),
      khoiKy([
        { nhan: 'XÁC NHẬN CỦA QUÝ KHÁCH', ten: '' },
        { nhan: 'ĐẠI DIỆN BÊN CUNG CẤP DỊCH VỤ', ten: ct.dai_dien },
      ]),
    ],
  });
  return taoBuffer(doc);
}
