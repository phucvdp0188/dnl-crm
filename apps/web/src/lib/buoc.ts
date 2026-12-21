/** Thứ tự các bước của thanh quy trình trên trang chi tiết. Chỉ để xem, không quyết định được chuyển gì. */

interface Luong {
  chinh: readonly string[];
  /** Trạng thái rẽ nhánh → bước đang đứng; `null`: rời quy trình. */
  re: Readonly<Record<string, string | null>>;
}

export const LUONG = {
  don: {
    chinh: ['moi', 'dang_xu_ly', 'cho_ho_so', 'da_giao', 'hoan_thanh'],
    re: { huy: null },
  },
  bao_gia: {
    chinh: ['nhap', 'da_gui', 'khach_dong_y', 'chap_nhan'],
    re: { yeu_cau_sua: 'da_gui', tu_choi: 'da_gui', het_hieu_luc: 'da_gui', thay_the: 'da_gui' },
  },
  hop_dong: {
    chinh: ['nhap', 'hieu_luc', 'thanh_ly'],
    re: { sap_het_han: 'hieu_luc', het_han: 'hieu_luc' },
  },
  du_an: {
    chinh: ['moi', 'dang_thuc_hien', 'hoan_thanh'],
    re: { cho_khach: 'dang_thuc_hien', tam_dung: 'dang_thuc_hien', huy: null },
  },
  cong_viec: {
    chinh: ['chua_bat_dau', 'dang_lam', 'cho_duyet', 'hoan_thanh'],
    re: { cho_khach_bo_sung: 'dang_lam', huy: null },
  },
  co_hoi: {
    chinh: ['moi', 'tu_van', 'bao_gia', 'dam_phan', 'thang'],
    re: { thua: null },
  },
} as const satisfies Record<string, Luong>;

export type LoaiLuong = keyof typeof LUONG;

export interface ViTri {
  /** Chỉ số bước hiện tại; bằng số bước là đã xong hết; -1 là không đứng ở bước nào. */
  hien: number;
  /** Trạng thái không nằm trên đường chính, cần ghi riêng cạnh thanh. */
  ngoai: string | null;
}

export function viTri(loai: LoaiLuong, ma: string | null | undefined): ViTri {
  const l: Luong = LUONG[loai];
  if (!ma) return { hien: -1, ngoai: null };
  const i = l.chinh.indexOf(ma);
  if (i >= 0) return { hien: i === l.chinh.length - 1 ? l.chinh.length : i, ngoai: null };
  const o = l.re[ma];
  return { hien: o ? l.chinh.indexOf(o) : -1, ngoai: ma };
}

const BUOC_BAO_CAO: Record<string, string> = {
  cho_tn_duyet: 'Trưởng nhóm duyệt',
  cho_gd_duyet: 'Ban QL/GĐ duyệt',
  cho_kh_duyet: 'Khách duyệt',
  da_duyet: 'Nộp cơ quan',
  da_nop_cho_chap_nhan: 'Cơ quan chấp nhận',
  cho_ql_xac_nhan: 'Quản lý xác nhận',
};

/** `cac` là các bước của quy trình đã ghi trên phiếu (`cacBuoc`). */
export function viTriBaoCao(cac: readonly string[], tt: string): number {
  if (tt === 'hoan_tat') return cac.length;
  return cac.indexOf(BUOC_BAO_CAO[tt] ?? '');
}
