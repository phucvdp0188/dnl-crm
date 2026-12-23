/**
 * PDF văn bản sinh từ mẫu (S55). Chạy trong tiến trình API bằng pdfmake, không trình duyệt, không
 * tải URL; kiểu chữ, màu, chân trang ở `common/pdf/kieu-pdf.ts`. Chỉ vẽ chữ và bảng từ cây dòng của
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
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces.js';
import { chanTrang, MAU, taoBuffer } from '../common/pdf/kieu-pdf.js';
import { mauNhan, veKhoi, type NguCanhVe } from './van-ban-khoi-pdf.js';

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

// Chỉ đặt `bold`, `italics` khi đoạn có: đặt `false` sẽ đè mất kiểu đậm của tiêu đề.
const runs = (doan: readonly Doan[]) => ({
  text: doan.map((d) => ({
    text: d.text,
    ...(d.dam ? { bold: true } : {}),
    ...(d.nghieng ? { italics: true } : {}),
  })),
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
          color: MAU.navy,
          alignment: 'center',
          margin: [0, 10, 0, 6],
        });
        break;
      case 'h2':
        out.push({
          ...runs(d.doan),
          bold: true,
          fontSize: 11.5,
          color: mauNhan(v),
          margin: [0, 8, 0, 3],
          headlineLevel: 1,
        });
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
  /** Data URL đã kiểm (`docLogo`); đọc lúc in, không nằm trong bản chụp văn bản. */
  logo?: string | null;
}): Promise<Buffer> {
  const v: NguCanhVe = {
    loai_vb: p.loai_vb,
    bien: p.bien,
    k: { ...DU_LIEU_KHOI_TRONG, ...p.khoi },
    logo: p.logo ?? null,
    muc: 0,
    muc_lm: 0,
    da_in_ncc: false,
    da_in_bang_chu: false,
  };
  const soVb = p.bien.SoBGDayDu ?? p.bien.SoVB;
  const nhanChan = !soVb
    ? p.tieu_de
    : p.dong.some((d) => d.kieu === 'khoi' && d.ten === 'DAU_BG_TH')
      ? `Báo giá ${soVb}`
      : `Số ${soVb}`;
  const doc: TDocumentDefinitions = {
    info: { title: p.tieu_de },
    defaultStyle: { font: 'Roboto', fontSize: 10.5, lineHeight: 1.25, color: MAU.ink },
    pageMargins: [56, 48, 56, 56],
    content: noiDung(p.dong, v),
    footer: chanTrang(v.k.ten_cong_ty, nhanChan, 56),
    // Tiêu đề mục không nằm trơ ở cuối trang.
    pageBreakBefore: (nut, q) =>
      nut.headlineLevel === 1 && q.getFollowingNodesOnPage().length === 0,
  };
  return taoBuffer(doc);
}
