/**
 * Các khối của mẫu văn bản trong PDF (S71). Viết lại phần trình bày của `Docs.js:doc_block_`,
 * `doc_gtTable_`, `tg_block_` bằng pdfmake: chỉ chữ, bảng, mã QR; không HTML, không tải URL.
 */
import {
  cau_khoi_chua_ve,
  gom_ho_so,
  tach_doan,
  tach_ky_ten,
  tach_y,
  vietqr_payload,
} from '@dnl/domain';
import type { Content, TableCell } from 'pdfmake/interfaces.js';
import { anhLogo, giuCung, khoiKy, khungNhan, MAU } from '../common/pdf/kieu-pdf.js';
import type { DongDichVuVb, DuLieuKhoiVb } from './van-ban-pdf.js';

export interface NguCanhVe {
  loai_vb: string;
  bien: Readonly<Record<string, string>>;
  k: DuLieuKhoiVb;
  logo: string | null;
  /** Trạng thái chạy: số mục, bảng NCC đã in. */
  muc: number;
  muc_lm: number;
  da_in_ncc: boolean;
  /** Bảng giá đã in "Bằng chữ": bỏ dòng lặp của mẫu (`_bcTrongBang`). */
  da_in_bang_chu: boolean;
}

const XANH = MAU.navy;
const NEN = MAU.bg;
const XAM = MAU.xam;

/** Màu thương hiệu (cài đặt `MauThuongHieu`), không có thì màu chính của giao diện. */
export const mauNhan = (v: NguCanhVe): string => v.k.cong_ty_in?.mau ?? MAU.pri;

const tien = (n: number | null | undefined) => (n ?? 0).toLocaleString('vi-VN');

/** Chữ có `**đậm**`, `*nghiêng*` (danh mục dịch vụ, tên mục). */
const chu = (s: string) =>
  tach_doan(s).map((d) => ({
    text: d.text,
    ...(d.dam ? { bold: true } : {}),
    ...(d.nghieng ? { italics: true } : {}),
  }));

const o = (s: string, them: object = {}): TableCell => ({ text: chu(s), ...them });
const phai = (s: string, them: object = {}): TableCell => o(s, { alignment: 'right', ...them });
const giua = (s: string, them: object = {}): TableCell => o(s, { alignment: 'center', ...them });
/** Tiêu đề cột canh theo nội dung: cột tiền và số lượng canh phải, cột ngắn canh giữa. */
const canhCot = (ten: string) =>
  /đ[/)]|^SL$/.test(ten) ? 'right' : /^(STT|ĐVT|VAT|Số lượng)$/.test(ten) ? 'center' : 'left';
const tieuDeCot = (ds: string[]): TableCell[] =>
  ds.map((text) => ({
    text,
    bold: true,
    fontSize: 9,
    alignment: canhCot(text),
    color: XANH,
    fillColor: NEN,
  }));

/** Bảng chỉ kẻ ngang: nhẹ mắt, in đen trắng vẫn tách dòng. */
const luoi = {
  hLineWidth: () => 0.6,
  vLineWidth: () => 0,
  hLineColor: () => MAU.vien,
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 4,
  paddingBottom: () => 4,
};

function bang(widths: (number | string)[], body: TableCell[][], headerRows = 1): Content {
  return {
    table: {
      headerRows,
      keepWithHeaderRows: headerRows ? 1 : 0,
      dontBreakRows: true,
      widths,
      body,
    },
    layout: luoi,
    margin: [0, 4, 0, 4],
  };
}

const ke = (mau: string, day: number, truoc = 0): Content => ({
  canvas: [{ type: 'line', x1: 0, y1: 0, x2: 483, y2: 0, lineWidth: day, lineColor: mau }],
  margin: [0, truoc, 0, 0],
});

/** Bảng không viền, cột nhãn hẹp (bên mua, bên bán). */
function nhanGiaTri(ds: readonly { nhan: string; gia_tri: string }[], rong = 100): Content {
  if (!ds.length) return { text: '' };
  return {
    table: {
      widths: [rong, '*'],
      body: ds.map((d): TableCell[] => [{ text: `${d.nhan}:`, color: '#444444' }, o(d.gia_tri)]),
    },
    layout: 'noBorders',
    margin: [0, 1, 0, 4],
  };
}

const gachDau = (s: string): Content => ({
  columns: [
    { text: '•', width: 12 },
    { text: chu(s), alignment: 'justify' },
  ],
  margin: [4, 1, 0, 1],
});

function dauTrang(v: NguCanhVe): Content[] {
  const t = v.k.cong_ty_in;
  const dong = [
    v.k.dia_chi_cong_ty,
    t?.mst ? `MST: ${t.mst}` : '',
    [t?.sdt ? `ĐT: ${t.sdt}` : '', t?.email].filter(Boolean).join(' – '),
    [
      t?.gcn ? `GCN đủ điều kiện KD dịch vụ kế toán số: ${t.gcn}` : '',
      t?.website ? `Website: ${t.website}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  ].filter((x): x is string => !!x);
  return [
    {
      columns: [
        ...(v.logo ? [anhLogo(v.logo)] : []),
        {
          width: '*',
          stack: [
            { text: v.k.ten_cong_ty.toUpperCase(), bold: true, fontSize: 12, color: XANH },
            ...dong.map((text): Content => ({ text, fontSize: 8.5, color: XAM })),
          ],
        },
        ...(v.bien.SoVB || v.bien.NgayVB
          ? [
              {
                width: 150,
                alignment: 'right',
                fontSize: 9.5,
                stack: [
                  ...(v.bien.SoVB ? [{ text: ['Số: ', { text: v.bien.SoVB, bold: true }] }] : []),
                  ...(v.bien.NgayVB ? [{ text: `Ngày: ${v.bien.NgayVB}` }] : []),
                  ...(v.loai_vb === 'bao_gia' && v.bien.HieuLucDen
                    ? [{ text: `Hiệu lực đến: ${v.bien.HieuLucDen}` }]
                    : []),
                ],
              } as Content,
            ]
          : []),
      ],
      columnGap: 10,
    },
    ke(mauNhan(v), 1.6, 8),
  ];
}

function kinhGui(v: NguCanhVe): Content[] {
  return [
    {
      table: {
        widths: ['*'],
        body: [
          [
            {
              stack: [
                { text: ['Kính gửi: ', { text: v.bien.TenKH ?? '', bold: true }] },
                nhanGiaTri(v.k.ben_khach.slice(1), 110),
              ],
            },
          ],
        ],
      },
      layout: khungNhan(mauNhan(v)),
      margin: [0, 8, 0, 8],
    },
  ];
}

function dauHd(v: NguCanhVe): Content[] {
  const t = v.k.cong_ty_in;
  const mau = mauNhan(v);
  const khauHieu = t?.khau_hieu || `TƯ VẤN ${(t?.ten_viet_tat ?? '').toUpperCase()}`.trim();
  return [
    {
      columns: [
        {
          width: 170,
          stack: [
            v.logo
              ? { image: v.logo, fit: [90, 52] }
              : { text: t?.ten_viet_tat || v.k.ten_cong_ty, bold: true, fontSize: 16, color: mau },
            { text: khauHieu, bold: true, fontSize: 7.5, color: mau, characterSpacing: 1 },
          ],
        },
        {
          alignment: 'center',
          stack: [
            { text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', bold: true },
            { text: 'Độc lập – Tự do – Hạnh phúc', bold: true, decoration: 'underline' },
          ],
        },
      ],
      columnGap: 8,
    },
    ke(mau, 1.6, 8),
    ke(mau, 0.6, 2),
  ];
}

function benHd(v: NguCanhVe, thamSo: string): Content[] {
  const [a = '', b = ''] = thamSo.split('|').map((x) => x.trim());
  const nA = a || 'BÊN A';
  const nB = b || 'BÊN B';
  const hang = v.k.ben_khach.slice(1);
  const ben = v.k.cong_ty
    .filter((x) => x.nhan !== 'Tên công ty')
    .filter((x) => !(/ỦY QUYỀN/.test(nB) && x.nhan === 'Tài khoản'));
  const ten = (nhan: string, s: string): Content => ({
    text: `${nhan}: ${s.toUpperCase()}`,
    bold: true,
    color: XANH,
    margin: [0, 6, 0, 1],
  });
  return [
    ten(nA, v.bien.TenKH ?? ''),
    nhanGiaTri(hang, 110),
    ten(nB, v.k.ten_cong_ty),
    nhanGiaTri(ben, 110),
  ];
}

function bangBuoc(cot: string[], widths: (number | string)[], body: TableCell[][]): Content[] {
  return [bang(widths, [tieuDeCot(cot), ...body])];
}

const noiDungBuoc = (nd: string, noiNop: string): TableCell =>
  noiNop
    ? {
        stack: [
          { text: chu(nd) },
          { text: [{ text: 'Nơi nộp hồ sơ: ', bold: true }, noiNop], fontSize: 9 },
        ],
      }
    : o(nd);

function phamVi(v: NguCanhVe): Content[] {
  const ds = v.k.buoc ?? [];
  if (!ds.length) return [];
  return bangBuoc(
    ['STT', 'Nội dung công việc', 'Thời gian dự kiến', 'Kết quả bàn giao'],
    [26, '*', 90, 120],
    ds.map((r, i): TableCell[] => [
      giua(String(i + 1)),
      noiDungBuoc(r.nd, r.noi_nop),
      o(r.tg),
      o(r.kq),
    ]),
  );
}

/** Theo bước công việc của dịch vụ; không có thì theo từng dịch vụ. */
function phamViHd(v: NguCanhVe): Content[] {
  const ds = v.k.buoc?.length
    ? v.k.buoc
    : v.k.dich_vu.map((d) => ({
        nd: `**${d.ten_dv ?? ''}**${d.mo_ta ? `\n${d.mo_ta}` : ''}`,
        tg: v.k.tien_do_dong?.find((r) => r.ten === d.ten_dv)?.text ?? '',
        kq: '',
        noi_nop: '',
      }));
  if (!ds.length) return [];
  const coTg = ds.some((r) => r.tg);
  const coKq = ds.some((r) => r.kq);
  return bangBuoc(
    ['STT', 'Nội dung thực hiện', ...(coTg ? ['Thời gian'] : []), ...(coKq ? ['Kết quả'] : [])],
    [26, '*', ...(coTg ? [90] : []), ...(coKq ? [120] : [])],
    ds.map((r, i): TableCell[] => [
      giua(String(i + 1)),
      noiDungBuoc(r.nd, r.noi_nop),
      ...(coTg ? [o(r.tg || 'Theo thỏa thuận')] : []),
      ...(coKq ? [o(r.kq)] : []),
    ]),
  );
}

function tienDo(v: NguCanhVe): Content[] {
  const t = v.k.tien_do;
  if (!t) return [];
  const cau = (c: { nhan: string; noi_dung: string }): Content => ({
    text: [{ text: `${c.nhan} `, bold: true }, c.noi_dung],
    margin: [0, 3, 0, 3],
  });
  if (t.gon) return [cau(t.gon)];
  return [
    bang(
      [26, '*', 130, 120],
      [
        tieuDeCot(['STT', 'Dịch vụ', 'Thời gian dự kiến', 'Ghi chú']),
        ...t.dong.map((r, i): TableCell[] => [
          giua(String(i + 1)),
          o(r.ten),
          r.du_kien
            ? { stack: [r.thoi_gian, { text: r.du_kien, fontSize: 9, color: XAM }] }
            : o(r.thoi_gian),
          o(r.ghi_chu),
        ]),
      ],
    ),
    ...(t.ket ? [cau(t.ket)] : []),
  ];
}

const laMien = (d: DongDichVuVb) => !d.bac_thang && !d.don_gia && !d.thanh_tien;

const phuDong = (d: DongDichVuVb) =>
  [
    d.mo_ta,
    d.ghi_chu,
    d.serial ? `Serial: ${d.serial}` : '',
    d.han_dung ? `Hiệu lực: ${d.han_dung}` : '',
    laMien(d) && d.gia_thuong ? `Ưu đãi: miễn phí (giá thường ${tien(d.gia_thuong)} đ)` : '',
  ]
    .filter(Boolean)
    .join('\n');

const tenDong = (ten: string | null, phu: string): TableCell =>
  phu
    ? {
        stack: [
          { text: ten ?? '', bold: true },
          { text: phu, fontSize: 9, color: XAM },
        ],
      }
    : { text: ten ?? '', bold: true };

function bangNccThu(v: NguCanhVe): Content[] {
  const ds = v.k.ncc_thu ?? [];
  if (!ds.length) return [];
  v.da_in_ncc = true;
  const ben = v.loai_vb === 'hop_dong' || v.loai_vb === 'phu_luc_hop_dong' ? 'Bên A' : 'Quý khách';
  const out: Content[] = [
    {
      text: 'Dịch vụ do nhà cung cấp xuất hóa đơn và thu tiền trực tiếp',
      bold: true,
      margin: [0, 8, 0, 1],
    },
    {
      text: `Các khoản dưới đây ${ben} thanh toán trực tiếp cho nhà cung cấp theo hóa đơn của nhà cung cấp; không tính vào số tiền thanh toán cho ${v.k.ten_cong_ty || 'công ty'}.`,
      italics: true,
    },
    bang(
      [26, '*', 120, 26, 90],
      [
        tieuDeCot(['STT', 'Dịch vụ', 'Nhà cung cấp', 'SL', 'Giá NCC (gồm VAT, đ)']),
        ...ds.map((d, i): TableCell[] => [
          giua(String(i + 1)),
          tenDong(d.ten_dv, ''),
          o(d.ncc),
          phai(tien(d.so_luong)),
          phai(d.so_tien ? tien(d.so_tien) : 'Theo báo giá NCC'),
        ]),
      ],
    ),
  ];
  const cty = v.k.tong?.tong_tien ?? 0;
  if (cty && ds.every((d) => d.so_tien)) {
    const ncc = ds.reduce((a, d) => a + d.so_tien, 0);
    const ten = v.k.cong_ty_in?.ten_viet_tat || v.k.ten_cong_ty || 'công ty';
    out.push({
      text: [
        { text: `Tổng chi phí ${ben} cần chuẩn bị: ${tien(cty + ncc)} đ `, bold: true },
        {
          text: `(gồm ${tien(cty)} đ thanh toán cho ${ten} và ${tien(ncc)} đ thanh toán trực tiếp cho nhà cung cấp).`,
          italics: true,
        },
      ],
    });
  }
  return [giuCung(ds.length, out)];
}

function bangTuyChon(v: NguCanhVe): Content[] {
  const ds = v.k.tuy_chon ?? [];
  if (!ds.length) return [];
  return [
    giuCung(ds.length, [
      {
        text: [
          { text: 'Dịch vụ tùy chọn ', bold: true },
          { text: '(chưa tính vào tổng – Quý khách cho biết nếu có nhu cầu)', italics: true },
        ],
        margin: [0, 8, 0, 1],
      },
      bang(
        [26, '*', 80, 36, 90],
        [
          tieuDeCot(['STT', 'Nội dung', 'Đơn giá chưa VAT (đ)', 'VAT', 'Thành tiền gồm VAT (đ)']),
          ...ds.map((d, i): TableCell[] => [
            giua(String(i + 1)),
            tenDong(d.ten_dv, d.mo_ta ?? ''),
            phai(tien(d.thanh_tien)),
            giua(d.thue_vat ?? ''),
            phai(tien((d.thanh_tien ?? 0) + (d.tien_vat ?? 0))),
          ]),
        ],
      ),
    ]),
  ];
}

function bangDichVu(v: NguCanhVe): Content[] {
  const { k, bien, loai_vb } = v;
  const coVat = new Set(k.dich_vu.map((d) => d.thue_vat ?? '')).size > 1;
  const coDvt = k.dich_vu.some((d) => d.dvt);
  const cot = [
    'STT',
    'Nội dung dịch vụ',
    ...(coDvt ? ['ĐVT'] : []),
    'SL',
    'Đơn giá (đ)',
    ...(coVat ? ['VAT'] : []),
    'Thành tiền (đ)',
  ];
  const n = cot.length;
  const body: TableCell[][] = [
    tieuDeCot(cot),
    ...k.dich_vu.map((d, i): TableCell[] => [
      giua(String(i + 1)),
      tenDong(d.ten_dv, phuDong(d)),
      ...(coDvt ? [giua(d.dvt ?? '')] : []),
      phai(tien(d.so_luong ?? 1)),
      phai(d.bac_thang ? 'Theo biểu phí' : laMien(d) ? 'Miễn phí' : tien(d.don_gia)),
      ...(coVat ? [giua(d.thue_vat ?? '')] : []),
      phai(
        d.bac_thang && !d.thanh_tien
          ? 'Theo biểu phí'
          : laMien(d)
            ? 'Miễn phí'
            : tien(d.thanh_tien),
      ),
    ]),
  ];
  const trai = (so: number) => Array.from({ length: so }, () => ({}));
  const tongHang = (nhan: string, gt: string, dam = false) => {
    const kieu = dam ? { bold: true, fontSize: 11.5, color: XANH, fillColor: NEN } : {};
    body.push([
      { text: nhan, colSpan: n - 1, alignment: 'right', ...kieu },
      ...trai(n - 2),
      { text: gt, alignment: 'right', ...kieu },
    ]);
  };
  if (k.tong) {
    const vat = coVat ? ' (theo từng dòng)' : bien.ThueVAT ? ` (${bien.ThueVAT})` : '';
    tongHang('Cộng tiền dịch vụ', tien(k.tong.truoc_thue));
    tongHang(`Thuế GTGT${vat}`, tien(k.tong.tien_vat));
    tongHang('Tổng cộng thanh toán', tien(k.tong.tong_tien), true);
    if ((loai_vb === 'bao_gia' || loai_vb === 'xac_nhan_don_hang') && bien.TongTienChu) {
      v.da_in_bang_chu = true;
      body.push([
        { text: [{ text: 'Bằng chữ: ', bold: true }, bien.TongTienChu], colSpan: n },
        ...trai(n - 1),
      ]);
    }
    const coDaThu = loai_vb === 'xac_nhan_don_hang' || loai_vb === 'de_nghi_thanh_toan';
    if (coDaThu && bien.DaThu) {
      tongHang('Đã thanh toán', bien.DaThu);
      tongHang('Còn phải thanh toán', bien.ConLai ?? '', true);
    }
  }
  const widths = [24, '*', ...(coDvt ? [34] : []), 24, 70, ...(coVat ? [32] : []), 76];
  return [
    ...(k.dich_vu.length || k.tong ? [bang(widths, body)] : []),
    ...(v.da_in_ncc ? [] : bangNccThu(v)),
    ...bangTuyChon(v),
  ];
}

function bacThang(v: NguCanhVe): Content[] {
  if (!v.k.bac_thang.length) return [];
  return [
    bang(
      ['*', 120],
      [
        tieuDeCot(['Số hóa đơn trong tháng', 'Phí (đ/tháng)']),
        ...v.k.bac_thang.map((b): TableCell[] => [giua(b.khoang), phai(tien(b.muc_phi))]),
      ],
    ),
  ];
}

function hoSo(v: NguCanhVe): Content[] {
  const ds = v.k.ho_so_dv ?? [];
  // Bản chụp trước S71 chỉ có danh sách phẳng.
  if (!ds.length) return (v.k.ho_so ?? []).map(gachDau);
  return gom_ho_so(ds, v.k.so_dich_vu ?? ds.length).flatMap((g): Content[] => [
    ...(g.tieu_de ? [{ text: g.tieu_de, bold: true, margin: [0, 5, 0, 2] } as Content] : []),
    ...g.muc.map(gachDau),
  ]);
}

function hoSoBang(v: NguCanhVe): Content[] {
  const ds = v.k.ho_so_bang;
  if (!ds) return hoSo(v);
  return [
    bang(
      [26, '*', 110, 55],
      [
        tieuDeCot(['STT', 'Tên tài liệu', 'Hình thức', 'Số lượng']),
        ...ds.map((r): TableCell[] =>
          'nhom' in r
            ? [{ text: chu(r.nhom), bold: true, colSpan: 4 }, {}, {}, {}]
            : [giua(String(r.stt)), o(r.ten), o(r.hinh_thuc), giua(r.so_luong)],
        ),
      ],
    ),
  ];
}

function tienDoThanhToan(v: NguCanhVe): Content[] {
  const { bien } = v;
  const pt = Number(bien.TamUngPT ?? 0);
  if (pt && pt < 100) {
    return [
      gachDau(
        `Đợt 1: Bên A tạm ứng ${pt}% giá trị hợp đồng, tương ứng ${bien.TienTamUng} đồng, ngay sau khi ký hợp đồng.`,
      ),
      gachDau(
        `Đợt 2: Bên A thanh toán số tiền còn lại ${bien.TienConLai} đồng khi Bên B bàn giao kết quả dịch vụ.`,
      ),
    ];
  }
  return [
    gachDau(
      `Bên A thanh toán 100% giá trị hợp đồng, tương ứng ${bien.TongTien} đồng, ngay sau khi ký hợp đồng.`,
    ),
  ];
}

/** Mã VietQR cho khoản `khoa`; null khi chưa cài tài khoản. */
function maQr(v: NguCanhVe, khoa: string) {
  const q = v.k.qr;
  if (!q) return null;
  const so = q.so_tien[khoa] ?? q.so_tien.SoTienDeNghi ?? 0;
  const noi_dung = v.bien.NoiDungCK ?? '';
  return {
    ...q,
    so_tien_qr: so,
    noi_dung,
    payload: vietqr_payload({
      bin: q.bin,
      so_tai_khoan: q.so_tk,
      so_tien: Math.max(0, so),
      noi_dung,
    }),
  };
}

function qrThanhToan(v: NguCanhVe, thamSo: string): Content[] {
  const q = maQr(v, thamSo.replace(/[{}\s]/g, '') || 'SoTienDeNghi');
  if (!q) return [];
  const dong = (nhan: string, gt: string): Content => ({
    text: [`${nhan}: `, { text: gt, bold: true }],
  });
  return [
    {
      columns: [
        { width: 'auto', qr: q.payload, fit: 110 },
        {
          stack: [
            { text: 'Quét mã QR để thanh toán', bold: true, color: XANH },
            dong('Ngân hàng', q.ten_ngan_hang),
            dong('Số tài khoản', q.so_tk),
            dong('Chủ tài khoản', q.chu_tk),
            dong('Số tiền', `${tien(q.so_tien_qr)} đ`),
            dong('Nội dung', q.noi_dung),
            {
              text: 'Mở ứng dụng ngân hàng, chọn Quét QR; số tiền và nội dung được điền sẵn.',
              italics: true,
              fontSize: 9,
              color: XAM,
            },
          ],
        },
      ],
      columnGap: 14,
      margin: [0, 6, 0, 4],
      unbreakable: true,
    },
  ];
}

function dauBgTh(v: NguCanhVe): Content[] {
  const t = v.k.cong_ty_in;
  const mau = mauNhan(v);
  const dong = [
    v.k.dia_chi_cong_ty ? `${t?.van_phong ? 'Trụ sở' : 'Địa chỉ'}: ${v.k.dia_chi_cong_ty}` : '',
    t?.van_phong ? `Văn phòng giao dịch: ${t.van_phong}` : '',
    [
      t?.mst ? `MST: ${t.mst}` : '',
      t?.sdt ? `ĐT: ${t.sdt}` : '',
      t?.email ? `Email: ${t.email}` : '',
    ]
      .filter(Boolean)
      .join('  ·  '),
  ].filter(Boolean);
  const khoi: Content[] = [
    { text: v.k.ten_cong_ty.toUpperCase(), bold: true, fontSize: 13.5, color: mau },
    ...dong.map((text): Content => ({ text, fontSize: 9, color: XAM })),
  ];
  return [
    v.logo
      ? { columns: [anhLogo(v.logo), { width: '*', stack: khoi }], columnGap: 12 }
      : { stack: khoi },
    ke(mau, 1.6, 8),
    ke(mau, 0.6, 2),
  ];
}

function khungBgTh(v: NguCanhVe): Content[] {
  const mau = mauNhan(v);
  const nhan = (text: string): Content => ({
    text,
    bold: true,
    fontSize: 7.5,
    color: mau,
    characterSpacing: 1,
  });
  const ri = [
    ['Số BG:', v.bien.SoBGDayDu ?? v.bien.SoVB],
    ['Ngày lập:', v.bien.NgayVB],
    ['Hiệu lực:', v.bien.HieuLucDen],
    ['Phụ trách:', v.bien.PhuTrach],
    ['Điện thoại:', v.bien.SDTPhuTrach],
  ].filter((r): r is [string, string] => !!r[1]);
  return [
    {
      table: {
        widths: ['*', 170],
        body: [
          [
            {
              stack: [
                nhan('KÍNH GỬI'),
                { text: v.bien.TenKH ?? '', bold: true, fontSize: 11 },
                nhanGiaTri(v.k.ben_khach.slice(1), 90),
              ],
            },
            {
              stack: [
                nhan('THÔNG TIN BÁO GIÁ'),
                {
                  table: {
                    widths: [56, '*'],
                    body: ri.map(([a, b]): TableCell[] => [
                      { text: a, color: '#444444' },
                      { text: b, alignment: 'right', bold: a === 'Số BG:' },
                    ]),
                  },
                  layout: 'noBorders',
                },
              ],
            },
          ],
        ],
      },
      layout: khungNhan(mau),
      margin: [0, 8, 0, 6],
    },
  ];
}

function bangBgTh(v: NguCanhVe): Content[] {
  const { k, bien } = v;
  const body: TableCell[][] = [
    tieuDeCot(['STT', 'Nội dung công việc', 'Thời gian', 'Thành tiền (đ)']),
    ...k.dich_vu.map((d, i): TableCell[] => {
      const phu = [
        d.mo_ta,
        (d.so_luong ?? 1) > 1
          ? `Số lượng: ${d.so_luong}${d.dvt ? ` ${d.dvt}` : ''} × ${tien(d.don_gia)} đ`
          : '',
        d.serial ? `Serial: ${d.serial}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      return [
        giua(String(i + 1).padStart(2, '0')),
        tenDong(d.ten_dv, phu),
        giua(k.tien_do_dong?.find((r) => r.ten === d.ten_dv)?.text ?? '–'),
        phai(
          d.bac_thang && !d.thanh_tien
            ? 'Theo biểu phí'
            : laMien(d)
              ? 'Miễn phí'
              : tien(d.thanh_tien),
        ),
      ];
    }),
  ];
  v.da_in_bang_chu = true;
  const q = maQr(v, 'TienTamUng');
  const taiKhoan: Content = {
    stack: [
      {
        text: 'THÔNG TIN THANH TOÁN',
        bold: true,
        fontSize: 7.5,
        color: mauNhan(v),
        characterSpacing: 1,
      },
      q
        ? {
            columns: [
              { width: 'auto', qr: q.payload, fit: 70 },
              {
                fontSize: 9.5,
                stack: [
                  q.ten_ngan_hang,
                  { text: ['STK: ', { text: q.so_tk, bold: true }] },
                  q.chu_tk,
                  { text: ['Nội dung: ', { text: q.noi_dung, bold: true }] },
                  {
                    text: `Quét mã để tạm ứng ${tien(q.so_tien_qr)} đ`,
                    color: XAM,
                    fontSize: 8.5,
                  },
                ],
              },
            ],
            columnGap: 8,
            margin: [0, 3, 0, 0],
          }
        : { text: bien.ThongTinCK ?? '', margin: [0, 3, 0, 0] },
    ],
  };
  const tong: TableCell[][] = [
    ['Cộng tiền dịch vụ', tien(k.tong?.truoc_thue)],
    [
      `Thuế GTGT${bien.ThueVAT && !bien.ThueVAT.includes(',') ? ` ${bien.ThueVAT}` : ''}`,
      tien(k.tong?.tien_vat),
    ],
    ...(bien.DaThu ? [['Đã thanh toán', bien.DaThu]] : []),
  ].map(([a, b]): TableCell[] => [o(a!), phai(b!)]);
  tong.push([
    { text: 'TỔNG CỘNG', bold: true, fillColor: NEN, color: XANH },
    { text: `${tien(k.tong?.tong_tien)} đ`, bold: true, fillColor: NEN, alignment: 'right' },
  ]);
  return [
    bang([30, '*', 90, 90], body),
    {
      columns: [
        { width: '*', stack: [taiKhoan] },
        { width: 200, table: { widths: ['*', 'auto'], body: tong }, layout: luoi },
      ],
      columnGap: 10,
      margin: [0, 4, 0, 4],
      unbreakable: true,
    },
    {
      text: [
        { text: 'BẰNG CHỮ: ', bold: true },
        { text: bien.TongTienChu ?? '', italics: true },
      ],
    },
    ...(v.da_in_ncc ? [] : bangNccThu(v)),
    ...bangTuyChon(v),
  ];
}

function kyBgTh(v: NguCanhVe): Content[] {
  return [
    {
      columns: [
        {
          alignment: 'center',
          stack: [
            { text: 'XÁC NHẬN ĐỒNG Ý CỦA KHÁCH HÀNG', bold: true },
            { text: '(Ký, ghi rõ họ tên, chức vụ và đóng dấu)', italics: true, fontSize: 9 },
            { text: 'Ngày ...... tháng ...... năm 20......', margin: [0, 56, 0, 0] },
          ],
        },
        {
          alignment: 'center',
          stack: [
            { text: v.k.ten_cong_ty.toUpperCase(), bold: true },
            { text: v.k.cong_ty_in?.chuc_vu_dai_dien || 'Giám đốc', italics: true },
            { text: v.k.cong_ty_in?.dai_dien ?? '', bold: true, margin: [0, 56, 0, 0] },
          ],
        },
      ],
      columnGap: 14,
      margin: [0, 14, 0, 0],
      unbreakable: true,
    },
  ];
}

const LA_MA = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

const tieuDeMuc = (so: string, s: string, mau: string): Content => ({
  text: [`${so}. `, ...chu(s)],
  bold: true,
  fontSize: 11.5,
  color: mau,
  margin: [0, 8, 0, 3],
  headlineLevel: 1,
});

export function veKhoi(ten: string, thamSo: string, v: NguCanhVe): Content[] {
  const k = v.k;
  switch (ten) {
    case 'QUOC_HIEU':
      return [
        { text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', bold: true, alignment: 'center' },
        { text: 'Độc lập – Tự do – Hạnh phúc', bold: true, alignment: 'center' },
        { text: '—————', alignment: 'center', margin: [0, 0, 0, 6] },
      ];
    case 'DAU_TRANG':
      return dauTrang(v);
    case 'BEN_BAN':
    case 'BEN_B':
      return [
        {
          text: ten === 'BEN_B' ? 'BÊN B (Bên cung cấp dịch vụ)' : 'Bên bán (Bên cung cấp dịch vụ)',
          bold: true,
          margin: [0, 4, 0, 0],
        },
        nhanGiaTri(k.cong_ty, 110),
      ];
    case 'BEN_MUA':
    case 'BEN_A':
      return [
        {
          text: ten === 'BEN_A' ? 'BÊN A (Khách hàng)' : 'Bên mua (Khách hàng)',
          bold: true,
          margin: [0, 4, 0, 0],
        },
        nhanGiaTri(k.ben_khach, 110),
      ];
    case 'KINH_GUI':
      return kinhGui(v);
    case 'DAU_HD':
      return dauHd(v);
    case 'BEN_HD':
      return benHd(v, thamSo);
    case 'BANG_DICH_VU':
      return bangDichVu(v);
    case 'BANG_NCC_THU':
      return bangNccThu(v);
    case 'BANG_BAC_THANG':
      return bacThang(v);
    case 'HO_SO_CAN_CUNG_CAP':
      return hoSo(v);
    case 'HO_SO_BANG':
      return hoSoBang(v);
    case 'TIEN_DO_THANH_TOAN':
      return tienDoThanhToan(v);
    case 'TIEN_DO_THUC_HIEN':
      return tienDo(v);
    case 'QR_THANH_TOAN':
      return qrThanhToan(v, thamSo);
    case 'PHAM_VI':
      return phamVi(v);
    case 'PHAM_VI_HD':
      return phamViHd(v);
    case 'MUC':
      return [tieuDeMuc(String(++v.muc), thamSo, mauNhan(v))];
    case 'MUC_LM':
      return [tieuDeMuc(LA_MA[v.muc_lm++] ?? String(v.muc_lm), thamSo, mauNhan(v))];
    case 'DOAN':
      return tach_y(v.bien[thamSo.trim()]).map(gachDau);
    case 'LUU_Y':
      return v.bien.TV_LuuY
        ? [
            {
              table: {
                widths: ['*'],
                body: [[{ text: [{ text: 'Lưu ý: ', bold: true }, ...chu(v.bien.TV_LuuY)] }]],
              },
              layout: khungNhan(mauNhan(v)),
              margin: [0, 4, 0, 4],
            },
          ]
        : [];
    case 'DAU_BG_TH':
      return dauBgTh(v);
    case 'KHUNG_BG_TH':
      return khungBgTh(v);
    case 'BANG_BG_TH':
      return bangBgTh(v);
    case 'KY_BG_TH':
      return kyBgTh(v);
    case 'NOI_DUNG_PHU_LUC':
      return k.noi_dung_phu_luc
        ? [{ text: k.noi_dung_phu_luc, alignment: 'justify', margin: [0, 2, 0, 2] }]
        : [];
    case 'KY_TEN':
      return [khoiKy(tach_ky_ten(thamSo))];
    case 'NGAT_TRANG':
      return [{ text: '', pageBreak: 'after' }];
    default:
      // Khối chưa vẽ: không im lặng, in dòng đỏ tại chỗ.
      return [{ text: cau_khoi_chua_ve(ten), color: '#b42318', bold: true, margin: [0, 4, 0, 4] }];
  }
}
