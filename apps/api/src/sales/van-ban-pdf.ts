/**
 * PDF văn bản sinh từ mẫu (S55). Dùng pdfmake như `bao-gia-pdf.ts`: chạy trong tiến trình API, không
 * trình duyệt, không tải URL, font Roboto có sẵn dấu tiếng Việt. Chỉ vẽ chữ và bảng từ cây dòng của
 * `@dnl/domain` `dung_van_ban`; không có HTML hay mã từ mẫu.
 */
import type {
  BuocCongViec,
  DongBangHoSo,
  DongVanBan,
  Doan,
  HoSoDichVu,
  KhoiTienDo,
} from '@dnl/domain';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import pdfmake from 'pdfmake';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces.js';
import { veKhoi, type NguCanhVe } from './van-ban-khoi-pdf.js';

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
  mo_ta?: string | null;
  dvt?: string;
  /** Nhãn thuế suất ("8%"). */
  thue_vat?: string;
  tien_vat?: number;
  bac_thang?: boolean;
  gia_thuong?: number | null;
  serial?: string | null;
  han_dung?: string | null;
}

/**
 * Dữ liệu cho các khối của mẫu; lưu cùng văn bản để dựng lại đúng bản đã gửi. Trường thêm từ S71
 * là tùy chọn: bản chụp cũ không có.
 */
export interface DuLieuKhoiVb {
  cong_ty: { nhan: string; gia_tri: string }[];
  ben_khach: { nhan: string; gia_tri: string }[];
  dich_vu: DongDichVuVb[];
  tong: { truoc_thue: number; tien_vat: number; tong_tien: number } | null;
  bac_thang: { khoang: string; muc_phi: number }[];
  ho_so?: string[];
  noi_dung_phu_luc: string;
  ten_cong_ty: string;
  dia_chi_cong_ty: string;
  ncc_thu?: { ten_dv: string; ncc: string; so_luong: number; so_tien: number }[];
  tuy_chon?: DongDichVuVb[];
  ho_so_dv?: HoSoDichVu[];
  ho_so_bang?: DongBangHoSo[] | null;
  so_dich_vu?: number;
  tien_do?: KhoiTienDo | null;
  tien_do_dong?: { ten: string; text: string }[];
  buoc?: BuocCongViec[];
  qr?: {
    bin: string;
    so_tk: string;
    chu_tk: string;
    ten_ngan_hang: string;
    so_tien: Record<string, number>;
  } | null;
  cong_ty_in?: {
    mau: string;
    khau_hieu: string;
    van_phong: string;
    mst: string;
    sdt: string;
    email: string;
    website: string;
    gcn: string;
    ten_viet_tat: string;
    dai_dien: string;
    chuc_vu_dai_dien: string;
  };
}

export const DU_LIEU_KHOI_TRONG: DuLieuKhoiVb = {
  cong_ty: [],
  ben_khach: [],
  dich_vu: [],
  tong: null,
  bac_thang: [],
  noi_dung_phu_luc: '',
  ten_cong_ty: '',
  dia_chi_cong_ty: '',
};

const runs = (doan: readonly Doan[]) => ({
  text: doan.map((d) => ({ text: d.text, bold: !!d.dam, italics: !!d.nghieng })),
});

function noiDung(dong: readonly DongVanBan[], v: NguCanhVe): Content[] {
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
        if (v.da_in_bang_chu && /^Bằng chữ/i.test(d.doan.map((x) => x.text).join(''))) break;
        out.push({ ...runs(d.doan), alignment: 'justify', margin: [0, 2, 0, 2] });
        break;
      case 'khoi':
        out.push(...veKhoi(d.ten, d.tham_so, v));
        break;
    }
  }
  return out;
}

export function taoPdfVanBan(p: {
  tieu_de: string;
  loai_vb: string;
  dong: readonly DongVanBan[];
  bien: Readonly<Record<string, string>>;
  khoi: DuLieuKhoiVb;
}): Promise<Buffer> {
  const v: NguCanhVe = {
    loai_vb: p.loai_vb,
    bien: p.bien,
    k: { ...DU_LIEU_KHOI_TRONG, ...p.khoi },
    muc: 0,
    muc_lm: 0,
    da_in_ncc: false,
    da_in_bang_chu: false,
  };
  // Mẫu "Báo giá thương hiệu" có chân trang tên công ty, số báo giá, số trang.
  const thuongHieu = p.dong.some((d) => d.kieu === 'khoi' && d.ten === 'DAU_BG_TH');
  const doc: TDocumentDefinitions = {
    info: { title: p.tieu_de },
    defaultStyle: { font: 'Roboto', fontSize: 10.5, lineHeight: 1.25 },
    pageMargins: [56, 50, 56, 50],
    content: noiDung(p.dong, v),
    ...(thuongHieu
      ? {
          footer: (trang: number, tong: number): Content => ({
            columns: [
              { text: v.k.ten_cong_ty.toUpperCase() },
              {
                text: `Báo giá ${p.bien.SoBGDayDu ?? p.bien.SoVB ?? ''} · Trang ${trang}/${tong}`,
                alignment: 'right',
              },
            ],
            fontSize: 8,
            color: '#555555',
            margin: [56, 12, 56, 0],
          }),
        }
      : {}),
  };
  return pdfmake.createPdf(doc).getBuffer();
}
