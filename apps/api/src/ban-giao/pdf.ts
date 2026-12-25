/**
 * PDF của menu 25, 26 (`StaffOps.js:bcnv_html_`, `bgnv_html_`, `Handover.js:bgkh_html_`), theo kiểu
 * trình bày chung. Chỉ tải về, không gửi kèm email (Q1).
 */
import {
  nhan_enum,
  nhan_ky_bg,
  nhan_ky_nv,
  type DongHoSo,
  type DongViecNv,
  type LoaiKyNv,
  type SoLieuBanGiao,
  type SoLieuNhanVien,
} from '@dnl/domain';
import { eq, inArray } from 'drizzle-orm';
import type { Content, TableCell } from 'pdfmake/interfaces.js';
import {
  bangKe,
  dauTrangCongTy,
  docCongTyPdf,
  giuCung,
  khoiKy,
  MAU,
  ngayVn,
  oTieuDe,
  taiLieu,
  taoBuffer,
  tieuDePhai,
  tien,
  type CongTyPdf,
} from '../common/pdf/kieu-pdf.js';
import type { DbOrTx } from '../db/client.js';
import { hopDong, khachHang, roles, users } from '../db/schema/index.js';
import type { BaoCaoNvService } from './bao-cao-nv.service.js';
import type { BanGiaoKhService } from './ban-giao-kh.service.js';
import type { BanGiaoNvService } from './ban-giao-nv.service.js';

type BaoCaoView = Awaited<ReturnType<BaoCaoNvService['get']>>;
type BanGiaoNvView = Awaited<ReturnType<BanGiaoNvService['get']>>;
type BanGiaoKhView = Awaited<ReturnType<BanGiaoKhService['get']>>;

const tt = (ma: string | null) => (ma ? (nhan_enum('TT_CV', ma) ?? ma) : '');

const muc = (text: string, mau: string): Content => ({
  text,
  bold: true,
  fontSize: 11,
  color: mau,
  margin: [0, 12, 0, 4],
});

const doan = (s: string | null, trong: string): Content => ({
  text: s?.trim() || trong,
  color: s?.trim() ? MAU.ink : MAU.xam,
  italics: !s?.trim(),
});

function bang(
  cot: string[],
  widths: (number | string)[],
  dong: (string | number | null)[][],
): Content {
  if (!dong.length) return doan(null, 'Không có');
  const body: TableCell[][] = [
    cot.map((c) => oTieuDe(c)),
    ...dong.map((d) => d.map((v): TableCell => ({ text: String(v ?? ''), fontSize: 8.5 }))),
  ];
  return bangKe(widths, body);
}

const tyLe = (cv: SoLieuNhanVien['cong_viec']) =>
  cv.ty_le_dung_han === null
    ? String(cv.hoan_thanh)
    : `${cv.hoan_thanh} (đúng hạn ${cv.ty_le_dung_han}%)`;

const han = (t: DongViecNv) => `${ngayVn(t.han_xu_ly)}${t.qua_han ? ' (quá hạn)' : ''}`;

async function nguoi(tx: DbOrTx, ids: (string | null)[]) {
  const ds = ids.filter((x): x is string => !!x);
  const rows = ds.length
    ? await tx
        .select({ id: users.id, ten: users.hoTen, sdt: users.sdt, vai: roles.ten })
        .from(users)
        .innerJoin(roles, eq(roles.id, users.roleId))
        .where(inArray(users.id, ds))
    : [];
  return (id: string | null) => rows.find((r) => r.id === id);
}

const dau = (ct: CongTyPdf, tieuDe: string, dong: [string, string][]) =>
  dauTrangCongTy(ct, tieuDePhai(tieuDe, dong, ct.mau));

export async function pdfBaoCaoNv(tx: DbOrTx, v: BaoCaoView): Promise<Buffer> {
  const ct = await docCongTyPdf(tx);
  const s = v.so_lieu;
  const kyText = nhan_ky_nv(v.loai_ky as LoaiKyNv, v.ky);
  const danhMuc = Object.entries(s.cong_viec.theo_danh_muc)
    .map(([k, n]) => `${k} ${n}`)
    .join(' · ');
  const content: Content[] = [
    ...dau(ct, 'BÁO CÁO CÔNG VIỆC', [
      ['Kỳ', kyText],
      ['Từ ngày', ngayVn(v.tu_ngay)],
      ['Đến ngày', ngayVn(v.den_ngay)],
    ]),
    {
      text: `Người báo cáo: ${v.ten_nhan_vien ?? ''}. Gửi tới: ${v.ten_nguoi_nhan ?? ''}.`,
    },
    muc('I. Số liệu tổng hợp', ct.mau),
    bang(
      ['Chỉ tiêu', 'Số liệu'],
      ['*', 170],
      [
        ['Khách hàng phụ trách (đang hợp tác / tổng)', `${s.khach.dang_hop_tac} / ${s.khach.tong}`],
        ['Công việc hoàn thành trong kỳ', tyLe(s.cong_viec)],
        ['Công việc mới nhận trong kỳ', s.cong_viec.moi_giao],
        ['Công việc còn mở cuối kỳ', s.cong_viec.dang_mo],
        ['Trong đó quá hạn', s.cong_viec.qua_han],
        ['Việc tham gia phối hợp', s.cong_viec.phoi_hop],
        ['Báo cáo, tờ khai đã nộp cơ quan trong kỳ', s.bao_cao.da_nop],
        ['Báo cáo hoàn tất trong kỳ', s.bao_cao.hoan_tat],
        ['Báo cáo đang xử lý', s.bao_cao.dang_xu_ly],
        [
          'Đã thu phí dịch vụ trong kỳ',
          `${tien(s.tai_chinh.da_thu)} đ (${s.tai_chinh.so_phieu_thu} phiếu)`,
        ],
        ['Công nợ khách còn phải thu', `${tien(s.tai_chinh.cong_no_con_lai)} đ`],
        ['Chứng từ khách chưa giao', s.chung_tu_thieu],
      ],
    ),
    ...(danhMuc
      ? [{ text: `Việc hoàn thành theo danh mục: ${danhMuc}`, fontSize: 8.5, color: MAU.xam }]
      : []),
    muc('II. Kết quả công việc nổi bật', ct.mau),
    doan(v.ket_qua, '(chưa nhập)'),
    muc('III. Khó khăn, vướng mắc', ct.mau),
    doan(v.kho_khan, 'Không có'),
    muc('IV. Kế hoạch kỳ tới', ct.mau),
    doan(v.ke_hoach, '(chưa nhập)'),
    muc('V. Đề xuất', ct.mau),
    doan(v.de_xuat, 'Không có'),
    muc('Phụ lục 1. Công việc còn mở cuối kỳ', ct.mau),
    bang(
      ['Mã', 'Khách hàng', 'Công việc', 'Hạn', 'Trạng thái', '%'],
      [52, '*', '*', 62, 62, 22],
      s.ds_dang_mo.map((t) => [t.ma, t.ten_kh, t.tieu_de, han(t), tt(t.trang_thai), t.tien_do]),
    ),
    muc('Phụ lục 2. Công việc hoàn thành trong kỳ', ct.mau),
    bang(
      ['Mã', 'Khách hàng', 'Công việc', 'Danh mục', 'Hạn', 'Hoàn thành'],
      [52, '*', '*', 62, 52, 52],
      s.ds_hoan_thanh.map((t) => [
        t.ma,
        t.ten_kh,
        t.tieu_de,
        t.danh_muc,
        ngayVn(t.han_xu_ly),
        ngayVn(t.ngay_hoan_thanh),
      ]),
    ),
  ];
  if (v.nhan_xet) {
    content.push(muc('Nhận xét của quản lý', ct.mau), doan(v.nhan_xet, ''), {
      text: v.ten_nguoi_xem ?? '',
      fontSize: 8.5,
      color: MAU.xam,
    });
  }
  content.push(
    khoiKy([
      { nhan: 'QUẢN LÝ', ten: v.ten_nguoi_nhan ?? '' },
      { nhan: 'NGƯỜI BÁO CÁO', ten: v.ten_nhan_vien ?? '' },
    ]),
  );
  return taoBuffer(
    taiLieu({
      tieu_de: `Báo cáo công việc ${v.code}`,
      cong_ty: ct.ten,
      nhan_chan: v.code,
      content,
    }),
  );
}

export async function pdfBanGiaoNv(tx: DbOrTx, v: BanGiaoNvView): Promise<Buffer> {
  const ct = await docCongTyPdf(tx);
  const s: SoLieuBanGiao = v.so_lieu;
  const n = await nguoi(tx, [v.nguoi_giao, v.nguoi_nhan, v.nguoi_xac_nhan]);
  const ben = (nhan: string, id: string | null): Content => {
    const x = n(id);
    return {
      text: `${nhan}: ${x?.ten ?? ''} – ${x?.vai ?? ''}${x?.sdt ? ` – ĐT: ${x.sdt}` : ''}`,
    };
  };
  const content: Content[] = [
    ...dau(ct, 'BIÊN BẢN BÀN GIAO CÔNG VIỆC', [
      ['Số', v.code],
      ['Ngày', ngayVn(v.ngay_ban_giao)],
    ]),
    { text: `Hôm nay, ngày ${ngayVn(v.ngay_ban_giao)}, tại ${ct.ten}, chúng tôi gồm:` },
    ben('1. Bên bàn giao', v.nguoi_giao),
    ben('2. Bên nhận bàn giao', v.nguoi_nhan),
    ben('3. Người chứng kiến, xác nhận', v.nguoi_xac_nhan),
    {
      text: `Lý do bàn giao: ${v.ly_do ?? ''}. Số liệu tính từ ngày ${ngayVn(v.tu_ngay)} đến ngày ${ngayVn(v.tinh_den_ngay)}.`,
      margin: [0, 4, 0, 0],
    },
    muc('I. Tổng hợp', ct.mau),
    bang(
      ['Nội dung', 'Số liệu'],
      ['*', 170],
      [
        [
          'Khách hàng đang phụ trách',
          `${s.ds_khach.length} khách (${s.khach.dang_hop_tac} đang hợp tác)`,
        ],
        ['Công việc đã hoàn thành trong thời gian thống kê', tyLe(s.cong_viec)],
        [
          'Công việc chưa hoàn thành (bàn giao lại)',
          `${s.cong_viec.dang_mo} (quá hạn ${s.cong_viec.qua_han})`,
        ],
        ['Báo cáo, tờ khai đang xử lý', s.bao_cao.dang_xu_ly],
        ['Việc đang phối hợp, giám sát', s.ds_phoi_hop.length],
        ['Công nợ khách còn phải thu', `${tien(s.tai_chinh.cong_no_con_lai)} đ`],
        ['Chứng từ khách chưa giao', s.chung_tu_thieu],
      ],
    ),
    muc('II. Danh sách khách hàng bàn giao', ct.mau),
    bang(
      [
        'STT',
        'Mã',
        'Khách hàng',
        'MST',
        'Trạng thái',
        'Việc mở',
        'BC',
        'Nợ phí (đ)',
        'CT thiếu',
        'Token VP',
      ],
      [20, 44, '*', 58, 58, 28, 20, 52, 26, 28],
      s.ds_khach.map((k, i) => [
        i + 1,
        k.ma,
        k.ten,
        k.mst,
        k.trang_thai ? (nhan_enum('TT_KH', k.trang_thai) ?? k.trang_thai) : '',
        k.viec_mo,
        k.bao_cao_dang,
        tien(k.cong_no),
        k.chung_tu_thieu,
        k.token_vp,
      ]),
    ),
    muc('III. Công việc chưa hoàn thành', ct.mau),
    bang(
      ['STT', 'Mã', 'Khách hàng', 'Công việc', 'Hạn', 'Trạng thái', '%'],
      [22, 52, '*', '*', 62, 60, 22],
      s.ds_dang_mo.map((t, i) => [
        i + 1,
        t.ma,
        t.ten_kh,
        t.tieu_de,
        han(t),
        tt(t.trang_thai),
        t.tien_do,
      ]),
    ),
    muc('IV. Báo cáo, tờ khai đang xử lý', ct.mau),
    bang(
      ['STT', 'Mã', 'Khách hàng', 'Loại báo cáo', 'Kỳ', 'Hạn nộp', 'Trạng thái'],
      [22, 52, '*', '*', 46, 52, 62],
      s.ds_bao_cao_dang.map((b, i) => [
        i + 1,
        b.ma,
        b.ten_kh,
        b.loai_bc,
        b.ky,
        ngayVn(b.han_nop),
        b.trang_thai ? (nhan_enum('TT_BC', b.trang_thai) ?? b.trang_thai) : '',
      ]),
    ),
    muc('V. Việc đang phối hợp, giám sát', ct.mau),
    bang(
      ['STT', 'Mã', 'Khách hàng', 'Công việc', 'Vai trò', 'Người thực hiện', 'Hạn'],
      [22, 52, '*', '*', 46, 70, 52],
      s.ds_phoi_hop.map((t, i) => [
        i + 1,
        t.ma,
        t.ten_kh,
        t.tieu_de,
        t.vai_tro,
        t.nguoi_thuc_hien,
        ngayVn(t.han_xu_ly),
      ]),
    ),
    muc('VI. Công việc đã hoàn thành trong thời gian thống kê', ct.mau),
    bang(
      ['STT', 'Mã', 'Khách hàng', 'Công việc', 'Danh mục', 'Hoàn thành'],
      [22, 52, '*', '*', 66, 56],
      s.ds_hoan_thanh.map((t, i) => [
        i + 1,
        t.ma,
        t.ten_kh,
        t.tieu_de,
        t.danh_muc,
        ngayVn(t.ngay_hoan_thanh),
      ]),
    ),
    muc('VII. Hồ sơ, tài sản và nội dung bàn giao khác', ct.mau),
    doan(v.noi_dung_khac, 'Không có'),
    {
      text: '– Thiết bị chữ ký số (token) văn phòng đang giữ và tài khoản đăng nhập của khách được bàn giao nguyên trạng; bên nhận kiểm tra và đề nghị đổi mật khẩu các tài khoản quan trọng.',
      margin: [0, 4, 0, 0],
    },
  ];
  if (v.ket_qua?.con_gan.length) {
    const nhan = { nv_phap_ly: 'NV pháp lý', truong_nhom: 'Trưởng nhóm', du_an: 'Dự án' };
    content.push(
      muc('Còn gắn với người bàn giao (quản lý sửa tay)', ct.mau),
      bang(
        ['Vai trò', 'Mã', 'Tên'],
        [80, 70, '*'],
        v.ket_qua.con_gan.map((x) => [nhan[x.loai], x.ma, x.ten]),
      ),
    );
  }
  content.push(muc('VIII. Cam kết', ct.mau), {
    text: 'Bên bàn giao cam kết đã bàn giao đầy đủ, trung thực các công việc, hồ sơ nêu trên và hỗ trợ giải đáp khi bên nhận cần. Bên nhận đã kiểm tra, đồng ý tiếp nhận và chịu trách nhiệm tiếp tục thực hiện kể từ ngày ký biên bản. Biên bản lập thành 03 bản, mỗi bên giữ 01 bản.',
  });
  if (v.trang_thai === 'nhap') {
    content.push({ text: '(Bản nháp)', italics: true, color: MAU.xam });
  }
  content.push(
    khoiKy([
      { nhan: 'BÊN BÀN GIAO', ten: n(v.nguoi_giao)?.ten ?? '' },
      { nhan: 'BÊN NHẬN BÀN GIAO', ten: n(v.nguoi_nhan)?.ten ?? '' },
      { nhan: 'QUẢN LÝ XÁC NHẬN', ten: n(v.nguoi_xac_nhan)?.ten ?? '' },
    ]),
  );
  return taoBuffer(
    taiLieu({
      tieu_de: `Bàn giao công việc ${v.code}`,
      cong_ty: ct.ten,
      nhan_chan: v.code,
      content,
    }),
  );
}

export async function pdfBanGiaoKh(tx: DbOrTx, v: BanGiaoKhView): Promise<Buffer> {
  const ct = await docCongTyPdf(tx);
  const [kh] = await tx.select().from(khachHang).where(eq(khachHang.id, v.khach_hang_id));
  const n = await nguoi(tx, [v.nguoi_giao]);
  const g = n(v.nguoi_giao);
  const hds = await tx.select().from(hopDong).where(eq(hopDong.khachHangId, v.khach_hang_id));
  const hd = hds
    .filter((h) => !h.deletedAt)
    .sort((a, b) => (b.ngayKy ?? '').localeCompare(a.ngayKy ?? ''))[0];

  const nhom = new Map<string, DongHoSo[]>();
  for (const r of v.chi_tiet) {
    const k = r.nhom || 'Hồ sơ khác';
    nhom.set(k, [...(nhom.get(k) ?? []), r]);
  }
  const body: TableCell[][] = [
    ['STT', 'Tên hồ sơ, tài liệu', 'Kỳ / năm', 'SL', 'ĐVT', 'Hình thức', 'Ghi chú'].map((c) =>
      oTieuDe(c),
    ),
  ];
  let stt = 0;
  for (const [ten, ds] of nhom) {
    body.push([{ text: ten, bold: true, colSpan: 7 }, '', '', '', '', '', '']);
    for (const r of ds) {
      stt += 1;
      body.push(
        [String(stt), r.ten_ho_so, r.ky_nam, r.so_luong, r.don_vi, r.hinh_thuc, r.ghi_chu].map(
          (text): TableCell => ({ text, fontSize: 8.5 }),
        ),
      );
    }
  }
  const lyDo = nhan_enum('LY_DO_BGKH', v.ly_do!) ?? v.ly_do;
  const khoang =
    v.tu_ky || v.den_ky
      ? ` từ kỳ ${nhan_ky_bg(v.tu_ky ?? '') || '…'} đến kỳ ${nhan_ky_bg(v.den_ky ?? '') || '…'}`
      : '';
  const content: Content[] = [
    ...dau(ct, 'BIÊN BẢN BÀN GIAO HỒ SƠ, CHỨNG TỪ KẾ TOÁN', [
      ['Số', v.code],
      ['Ngày', ngayVn(v.ngay_ban_giao)],
    ]),
    ...(hd
      ? [
          {
            text: `– Căn cứ Hợp đồng dịch vụ số ${hd.soHd || hd.code}${hd.ngayKy ? ` ngày ${ngayVn(hd.ngayKy)}` : ''};`,
          },
        ]
      : []),
    { text: `– Căn cứ nhu cầu bàn giao hồ sơ của hai bên (lý do: ${lyDo}).` },
    { text: `Hôm nay, ngày ${ngayVn(v.ngay_ban_giao)}, chúng tôi gồm:`, margin: [0, 6, 0, 0] },
    { text: `BÊN GIAO: ${ct.ten}`, bold: true },
    { text: `Mã số thuế: ${ct.mst} – Địa chỉ: ${ct.dia_chi}` },
    { text: `Người đại diện bàn giao: ${g?.ten ?? ''}${g?.sdt ? ` – Điện thoại: ${g.sdt}` : ''}` },
    { text: `BÊN NHẬN: ${kh?.tenDn ?? v.ma_khach ?? ''}`, bold: true, margin: [0, 4, 0, 0] },
    { text: `Mã số thuế: ${kh?.mst ?? ''} – Địa chỉ: ${kh?.diaChi ?? ''}` },
    {
      text: `Người nhận bàn giao: ${v.ben_nhan ?? ''}${v.chuc_vu_nhan ? ` – Chức vụ: ${v.chuc_vu_nhan}` : ''}${v.sdt_nhan ? ` – Điện thoại: ${v.sdt_nhan}` : ''}`,
    },
    {
      text: `Hai bên tiến hành bàn giao hồ sơ, chứng từ kế toán${khoang} như sau:`,
      margin: [0, 6, 0, 2],
    },
    giuCung(body.length, [bangKe([20, '*', 80, 22, 40, 60, 90], body)]),
    muc('Điều khoản, cam kết', ct.mau),
    doan(v.cam_ket, ''),
    ...(v.ghi_chu ? [{ text: `Ghi chú: ${v.ghi_chu}`, italics: true }] : []),
    khoiKy([
      { nhan: 'ĐẠI DIỆN BÊN NHẬN', ten: v.ben_nhan ?? '' },
      { nhan: 'ĐẠI DIỆN BÊN GIAO', ten: g?.ten ?? '' },
    ]),
  ];
  return taoBuffer(
    taiLieu({ tieu_de: `Bàn giao hồ sơ ${v.code}`, cong_ty: ct.ten, nhan_chan: v.code, content }),
  );
}
