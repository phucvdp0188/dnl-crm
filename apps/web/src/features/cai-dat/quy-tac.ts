/**
 * Quy tắc thuần của màn Cài đặt: tab theo quyền, ràng buộc giữa các ô, tổng trọng số.
 * Kiểm tra nghiệp vụ nằm ở API (S13); web chỉ khóa những lựa chọn chắc chắn bị từ chối và hiện lỗi trả về.
 */
import {
  kiem_sau_buoc,
  la_ma_chi_admin,
  la_ma_quyen,
  ma_cho_phep_vai_tro,
  MA_VAI_TRO,
  NHOM_DIEM_MAC_DINH,
  o_ma_tran_khoa,
  tach_sau_buoc,
  type MaVaiTro,
  type TenEnum,
} from '@dnl/domain';
import { LoiApi } from '../../lib/api';
import { hoacNull } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import type { Me } from '../../lib/phien';

export const TRANG_CAI_DAT = [
  { href: '/settings/holidays', ten: 'Ngày nghỉ', canQuyen: false },
  { href: '/settings/company', ten: 'Công ty', canQuyen: true },
  { href: '/settings/jobs', ten: 'Việc tự động', canQuyen: true },
  { href: '/settings/approval-workflows', ten: 'Quy trình duyệt', canQuyen: false },
  { href: '/settings/work-board', ten: 'Cột Bảng việc', canQuyen: true },
  { href: '/settings/pay', ten: 'Lương 3P, đơn giá', canQuyen: true },
  { href: '/settings/accounting-kpi', ten: 'KPI kế toán', canQuyen: true },
  { href: '/settings/services', ten: 'Dịch vụ và giá', canQuyen: true },
  { href: '/settings/project-templates', ten: 'Mẫu dự án', canQuyen: true },
  { href: '/settings/document-templates', ten: 'Mẫu văn bản', canQuyen: true },
  { href: '/settings/business-areas', ten: 'Phân mảng', canQuyen: true },
  { href: '/settings/permissions', ten: 'Ma trận quyền', canQuyen: true },
  { href: '/settings/renewals', ten: 'Nhắc gia hạn', canQuyen: true },
  { href: '/settings/surveys', ten: 'Khảo sát', canQuyen: true },
  { href: '/settings/request-types', ten: 'Loại đề xuất', canQuyen: true },
  { href: '/settings/handover', ten: 'Bàn giao, BC công việc', canQuyen: true },
  { href: '/settings/payment-account', ten: 'Tài khoản nhận tiền', canQuyen: true },
  { href: '/settings/email', ten: 'Email', canQuyen: true },
  { href: '/settings/task-emails', ten: 'Email khách', canQuyen: true },
  { href: '/settings/zalo', ten: 'Zalo', canQuyen: true },
  { href: '/settings/zns', ten: 'ZNS', canQuyen: true },
  { href: '/settings/website', ten: 'Website', canQuyen: true },
  { href: '/settings/outbox', ten: 'Tin đi', canQuyen: true },
  { href: '/settings/audit-log', ten: 'Nhật ký', canQuyen: true, chiAdmin: true },
] as const satisfies readonly {
  href: string;
  ten: string;
  canQuyen: boolean;
  chiAdmin?: boolean;
}[];

/** Nhật ký chỉ Admin xem (API cũng chặn); `vai_tro` bỏ trống thì coi không phải Admin. */
export const tabCaiDat = (me: Pick<Me, 'permissions'> & { vai_tro?: { code: string } }) =>
  TRANG_CAI_DAT.filter(
    (t) =>
      (!t.canQuyen || me.permissions.includes('CAIDAT')) &&
      (!('chiAdmin' in t) || me.vai_tro?.code === 'AD'),
  );

// ── Quy trình duyệt ─────────────────────────────────────────────────────────────────────

export const BUOC_DUYET = [
  ['duyet_tn', 'Trưởng nhóm duyệt'],
  ['duyet_gd', 'Giám đốc duyệt'],
  ['duyet_kh', 'Khách duyệt'],
  ['nop_cq', 'Nộp cơ quan'],
  ['cho_chap_nhan', 'Chờ cơ quan chấp nhận'],
  ['xac_nhan_sau_nop', 'Xác nhận sau nộp'],
  ['bat_buoc_file', 'Bắt buộc có file'],
] as const satisfies readonly (readonly [keyof S['ApprovalSteps'], string])[];

export type CoDuyet = keyof S['ApprovalSteps'];

export function tuQuyTrinh(macDinh: S['ApprovalSteps'], r?: S['ApprovalWorkflow']) {
  const co = r ?? macDinh;
  return {
    loai_bc: r?.loai_bc ?? '',
    ky: r?.ky ?? '',
    tinh_trang_ps: r?.tinh_trang_ps ?? 'tat_ca',
    duyet_tn: true,
    duyet_gd: co.duyet_gd,
    duyet_kh: co.duyet_kh,
    xac_nhan_sau_nop: co.xac_nhan_sau_nop,
    nop_cq: co.nop_cq,
    cho_chap_nhan: co.nop_cq && co.cho_chap_nhan,
    bat_buoc_file: co.bat_buoc_file,
    ghi_chu: r?.ghi_chu ?? '',
  };
}
export type FormQuyTrinh = ReturnType<typeof tuQuyTrinh>;

/** Bỏ "nộp cơ quan" thì bỏ luôn "chờ chấp nhận". */
export const doiCo = (v: FormQuyTrinh, k: CoDuyet, chon: boolean): FormQuyTrinh => ({
  ...v,
  [k]: chon,
  ...(k === 'nop_cq' && !chon ? { cho_chap_nhan: false } : {}),
});

export function bodyQuyTrinh(v: FormQuyTrinh): S['ApprovalWorkflowCreate'] {
  return {
    ...v,
    loai_bc: v.loai_bc.trim(),
    ky: (v.ky || null) as S['ApprovalWorkflowCreate']['ky'],
    tinh_trang_ps: v.tinh_trang_ps as S['ApprovalWorkflowCreate']['tinh_trang_ps'],
    ghi_chu: hoacNull(v.ghi_chu),
  };
}

export const tenCacBuoc = (co: S['ApprovalSteps']) =>
  BUOC_DUYET.filter(([k]) => co[k]).map(([, ten]) => ten);

// ── Nhắc gia hạn ────────────────────────────────────────────────────────────────────────

/**
 * Mốc nhắc gõ tay: 1–10 số nguyên 0–365 (0 là đúng ngày hết hạn). Trả về bỏ trùng, giảm dần như API;
 * sai thì `null`. Khác mốc nhắc nợ: nhận số 0 và xếp ngược.
 */
export function docMocGiaHan(s: string): number[] | null {
  const phan = s.split(/[,;\s]+/).filter(Boolean);
  if (!phan.length || phan.length > 10) return null;
  if (!phan.every((x) => /^\d{1,3}$/.test(x) && Number(x) <= 365)) return null;
  return [...new Set(phan.map(Number))].sort((a, b) => b - a);
}

// ── Cột Bảng việc ───────────────────────────────────────────────────────────────────────

export type CauHinh = Pick<S['WorkBoardConfig'], 'w_cl' | 'nhom' | 'cot'>;

export const laNhomGoc = (id: string) => NHOM_DIEM_MAC_DINH.some((g) => g.id === id);

/** Trọng số các nhóm đang bật cộng Chất lượng; API đòi đúng 100. */
export const tongTrongSo = (c: Pick<CauHinh, 'w_cl' | 'nhom'>) =>
  c.nhom.reduce((s, g) => s + (g.bat ? g.w : 0), c.w_cl);

/** `loai` do API suy từ mã cột, không gửi lên. */
export function bodyCauHinh(c: CauHinh): S['WorkBoardConfigInput'] {
  return {
    w_cl: c.w_cl,
    nhom: c.nhom.map((g) => ({ ...g, ten: g.ten.trim() })),
    cot: c.cot.map((x) => ({
      id: x.id,
      ten: x.ten.trim(),
      nhom: x.nhom,
      bat: x.bat,
      kpi: x.kpi,
      duyet: x.duyet,
      mau: x.mau,
    })),
  };
}

/** Mã cho nhóm, cột mới: chữ và số, không trùng mã đang có. */
export function maMoi(tienTo: string, daCo: readonly string[]): string {
  let i = 1;
  while (daCo.includes(`${tienTo}${i}`)) i += 1;
  return `${tienTo}${i}`;
}

/** Trọng số gõ tay: số nguyên 0–100, ô trống tính 0. */
export const docPhanTram = (s: string) => Math.min(100, Number(s.replace(/\D/g, '') || 0));

/** Bản đã lưu kế tiếp sau `tu_ky`: cấu hình đang sửa chỉ áp dụng tới trước tháng đó. */
export const banKeTiep = (cacBan: readonly { tu_ky: string }[], tu_ky: string) =>
  cacBan
    .map((b) => b.tu_ky)
    .filter((k) => k > tu_ky)
    .sort()[0] ?? null;

// ── Ma trận quyền (S54, theo ADR-004 bổ sung S53) ────────────────────────────────────────

type Ma = S['PermissionMatrix']['quyen'][number];

/**
 * Lý do một ô không sửa được, hoặc `null` nếu sửa được. Dùng đúng hàm của `@dnl/domain` mà API dùng
 * (`o_ma_tran_khoa`, `ma_cho_phep_vai_tro`) cộng danh sách `khoa` API trả; API vẫn kiểm lại khi lưu.
 * `dangCo`: ô đang bật. Gỡ một quyền luôn được (trừ ô khóa cứng); chỉ việc bật thêm mới bị luật gán chặn.
 */
export function lyDoKhoaO(
  x: Pick<Ma, 'ma' | 'khoa'>,
  vai_tro: string,
  dangCo: boolean,
): string | null {
  if (!(MA_VAI_TRO as readonly string[]).includes(vai_tro) || !la_ma_quyen(x.ma)) {
    return x.khoa.includes(vai_tro) ? 'Ô này bị khóa.' : null;
  }
  const vt = vai_tro as MaVaiTro;
  if (vt === 'NCC') return 'Nhà cung cấp luôn không có quyền nào.';
  if (o_ma_tran_khoa(vt, x.ma)) {
    return `Admin luôn giữ ${x.ma}: thu mất thì không còn ai khôi phục được hệ thống.`;
  }
  if (!dangCo && !ma_cho_phep_vai_tro(vt, x.ma)) {
    if (la_ma_chi_admin(x.ma)) return `${x.ma} chỉ thuộc Admin, không cấp lẻ cho vai trò khác.`;
    return 'Khách chỉ nhận các quyền mặc định của khách.';
  }
  return x.khoa.includes(vai_tro) && !dangCo ? 'Ô này bị khóa.' : null;
}

/** Ô khác ma trận mặc định (để người sửa biết mình đã lệch mặc định). */
export const khacMacDinh = (x: Pick<Ma, 'vai_tro' | 'mac_dinh'>, vai_tro: string) =>
  x.vai_tro.includes(vai_tro) !== x.mac_dinh.includes(vai_tro);

const LOI_MA_TRAN: Record<string, string> = {
  chi_admin: 'Chỉ Admin sửa ma trận phân quyền.',
};

/** 403 `chi_admin` → câu dễ hiểu; `ma_tran_khong_hop_le` giữ lời của API (đã nêu mã quyền). */
export function viLoiMaTran<E extends Error | null | undefined>(loi: E): E | Error {
  if (loi instanceof LoiApi && LOI_MA_TRAN[loi.code]) {
    return new LoiApi(loi.status, loi.code, LOI_MA_TRAN[loi.code]!);
  }
  return loi;
}

// ── Dịch vụ & giá ───────────────────────────────────────────────────────────────────────

export type DichVu = S['ServiceAdmin'];
export type TruongDv = keyof Omit<
  DichVu,
  'id' | 'code' | 'version' | 'created_at' | 'updated_at' | 'ma_dv' | 'khach_hang_id' | 'linh_vuc'
>;

export type KieuO = 'chu' | 'van' | 'so' | 'tien' | 'tick' | 'tick3' | 'chon';
export interface ODv {
  k: TruongDv;
  ten: string;
  kieu: KieuO;
  enum?: TenEnum;
  toiDa?: number;
  /** Chỉ người có `GIA_NHAP` thấy (API ẩn cột nếu thiếu). */
  nhay?: boolean;
  /** Chỉ người có `KH_PHI` mới đổi khi dòng là giá riêng của khách (API chặn). */
}

/** Nhóm ô của form dịch vụ, đủ 30+ trường của `sales.dich_vu`. */
export const NHOM_O_DV: { ten: string; o: ODv[] }[] = [
  {
    ten: 'Dịch vụ và giá',
    o: [
      { k: 'ten_dv', ten: 'Tên dịch vụ', kieu: 'chu', toiDa: 300 },
      { k: 'nhom_dv', ten: 'Nhóm dịch vụ', kieu: 'chon', enum: 'NHOM_DV' },
      { k: 'cach_tinh_phi', ten: 'Cách tính phí', kieu: 'chon', enum: 'CACH_TINH' },
      { k: 'don_gia', ten: 'Đơn giá (₫)', kieu: 'tien' },
      { k: 'chu_ky_thu', ten: 'Chu kỳ thu', kieu: 'chon', enum: 'CHU_KY_THU' },
      { k: 'thue_vat_ban', ten: 'Thuế VAT bán', kieu: 'chon', enum: 'VAT' },
      { k: 'dvt', ten: 'Đơn vị tính', kieu: 'chu', toiDa: 50 },
      { k: 'thu_tu', ten: 'Thứ tự hiển thị', kieu: 'so' },
      { k: 'kich_hoat', ten: 'Đang bán (bỏ chọn là ngừng)', kieu: 'tick' },
    ],
  },
  {
    ten: 'Sản phẩm có thời hạn',
    o: [
      { k: 'loai_sp', ten: 'Loại sản phẩm', kieu: 'chon', enum: 'LOAI_SP' },
      { k: 'thoi_han_thang', ten: 'Thời hạn (tháng)', kieu: 'so' },
      { k: 'goi_so_luong', ten: 'Số lượng trong gói', kieu: 'so' },
      { k: 'nha_cung_cap', ten: 'Nhà cung cấp', kieu: 'chu', toiDa: 200 },
    ],
  },
  {
    ten: 'Thời gian thực hiện',
    o: [
      { k: 'tg_tu', ten: 'Từ (ngày/tháng)', kieu: 'so' },
      { k: 'tg_den', ten: 'Đến (ngày/tháng)', kieu: 'so' },
      { k: 'tg_don_vi', ten: 'Đơn vị thời gian', kieu: 'chon', enum: 'TG_DONVI' },
      { k: 'tg_hien_ngay', ten: 'Hiện ngày cụ thể trên báo giá', kieu: 'tick3' },
      { k: 'tg_ghi_chu', ten: 'Ghi chú thời gian', kieu: 'chu', toiDa: 1000 },
    ],
  },
  {
    ten: 'Nội dung báo giá và thư đề xuất',
    o: [
      { k: 'mo_ta', ten: 'Mô tả', kieu: 'van', toiDa: 4000 },
      { k: 'ho_so_can_chuan_bi', ten: 'Hồ sơ khách cần chuẩn bị', kieu: 'van', toiDa: 4000 },
      { k: 'tv_de_xuat', ten: 'Thư đề xuất: nội dung', kieu: 'van', toiDa: 4000 },
      { k: 'tv_luu_y', ten: 'Thư đề xuất: lưu ý', kieu: 'van', toiDa: 4000 },
      { k: 'tv_cong_viec', ten: 'Thư đề xuất: công việc', kieu: 'van', toiDa: 4000 },
      { k: 'tv_noi_nop', ten: 'Thư đề xuất: nơi nộp', kieu: 'chu', toiDa: 1000 },
      { k: 'tv_cam_ket_hoan', ten: 'Cam kết hoàn', kieu: 'chon', enum: 'CAM_KET_HOAN' },
      { k: 'hd_xet_rang', ten: 'Hợp đồng: xét rằng', kieu: 'van', toiDa: 4000 },
      { k: 'gioi_thieu_bg', ten: 'Giới thiệu trên báo giá', kieu: 'van', toiDa: 4000 },
    ],
  },
  {
    ten: 'Bán qua đối tác (cần quyền xem giá nhập)',
    o: [
      { k: 'cach_ban', ten: 'Cách bán', kieu: 'chon', enum: 'CACH_BAN' },
      { k: 'don_gia_nhap', ten: 'Đơn giá nhập (₫)', kieu: 'tien', nhay: true },
      { k: 'doi_tac_code', ten: 'Nhà cung cấp mặc định', kieu: 'chu', toiDa: 50, nhay: true },
      { k: 'hh_gioi_thieu', ten: 'Hoa hồng giới thiệu', kieu: 'chu', toiDa: 50, nhay: true },
      { k: 'hoa_hong_nv', ten: 'Hoa hồng nhân viên (₫)', kieu: 'tien', nhay: true },
    ],
  },
];

export const TRUONG_DV: ODv[] = NHOM_O_DV.flatMap((n) => n.o);

/** Giá trị form là chuỗi (tick3: '', 'co', 'khong'); chuyển về kiểu API. */
export type FormDv = Record<TruongDv, string>;

export function tuDichVu(r?: DichVu): FormDv {
  const f = {} as FormDv;
  for (const o of TRUONG_DV) {
    const v = r ? r[o.k] : undefined;
    if (o.kieu === 'tick') f[o.k] = (r ? v !== false : true) ? 'co' : 'khong';
    else if (o.kieu === 'tick3') f[o.k] = v === true ? 'co' : v === false ? 'khong' : '';
    else f[o.k] = v === null || v === undefined ? '' : String(v);
  }
  return f;
}

/** Số nguyên không âm gõ tay; rỗng là null; không phải số là `NaN` để báo lỗi. */
const docSo = (s: string) => (s.trim() === '' ? null : /^\d+$/.test(s.trim()) ? Number(s) : NaN);

export function bodyDichVu(f: FormDv): Record<string, unknown> {
  const b: Record<string, unknown> = {};
  for (const o of TRUONG_DV) {
    const s = f[o.k];
    if (o.kieu === 'tick') b[o.k] = s === 'co';
    else if (o.kieu === 'tick3') b[o.k] = s === '' ? null : s === 'co';
    else if (o.kieu === 'so' || o.kieu === 'tien') b[o.k] = docSo(s);
    else b[o.k] = hoacNull(s);
  }
  b.ten_dv = f.ten_dv.trim();
  return b;
}

/** Lỗi chắc chắn bị API từ chối; `null` là hợp lệ. API vẫn kiểm lại. */
export function kiemDichVu(f: FormDv, moi: { ma_dv: string } | null): string | null {
  if (moi && !moi.ma_dv.trim()) return 'Nhập mã dịch vụ.';
  if (!f.ten_dv.trim()) return 'Nhập tên dịch vụ.';
  for (const o of TRUONG_DV) {
    if ((o.kieu === 'so' || o.kieu === 'tien') && Number.isNaN(docSo(f[o.k]))) {
      return `${o.ten}: chỉ nhập số nguyên không âm.`;
    }
  }
  const tu = docSo(f.tg_tu);
  const den = docSo(f.tg_den);
  if (tu !== null && den !== null && tu > den) return 'Thời gian: "Từ" không được lớn hơn "Đến".';
  return null;
}

const LOI_DICH_VU: Record<string, string> = {
  trung_dich_vu: 'Đã có dòng dịch vụ cùng mã, cùng khách và lĩnh vực. Sửa dòng đó hoặc đổi mã.',
};

export function viLoiDichVu<E extends Error | null | undefined>(loi: E): E | Error {
  if (loi instanceof LoiApi) {
    const cau = LOI_DICH_VU[loi.code];
    if (cau) return new LoiApi(loi.status, loi.code, cau);
    if (loi.status === 403 && /KH_PHI/.test(loi.message)) {
      return new LoiApi(
        loi.status,
        loi.code,
        `${loi.message} Giá riêng của khách cần thêm quyền KH_PHI (Quản lý hoặc Admin cấp).`,
      );
    }
  }
  return loi;
}

/** Dòng giá riêng của một khách (khác dòng giá chung). */
export const laGiaRieng = (r: Pick<DichVu, 'khach_hang_id'>) => r.khach_hang_id !== null;

// ── Mẫu dự án ───────────────────────────────────────────────────────────────────────────

export type BuocMau = S['ProjectTemplateAdmin'];

/** Nhóm các bước theo loại dự án, mỗi nhóm xếp theo `thu_tu`. */
export function nhomMauDuAn(rows: readonly BuocMau[]): { loai_da: string; buoc: BuocMau[] }[] {
  const m = new Map<string, BuocMau[]>();
  for (const r of rows) m.set(r.loai_da, [...(m.get(r.loai_da) ?? []), r]);
  return [...m.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'vi'))
    .map(([loai_da, buoc]) => ({ loai_da, buoc: buoc.sort((a, b) => a.thu_tu - b.thu_tu) }));
}

/** Cùng hàm với API (`kiem_sau_buoc`); trả câu lỗi hoặc `null`. */
export function kiemSauBuoc(
  buoc: { thu_tu: number; sau_buoc?: string | null },
  khac: readonly { thu_tu: number; sau_buoc?: string | null }[],
): string | null {
  try {
    kiem_sau_buoc(
      { thu_tu: buoc.thu_tu, sau_buoc: buoc.sau_buoc ?? null },
      khac.map((k) => ({ thu_tu: k.thu_tu, sau_buoc: k.sau_buoc ?? null })),
    );
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : 'Cột "sau bước" không hợp lệ.';
  }
}

/** Các bước khác đang chờ bước này (xóa bước này sẽ bị API từ chối). */
export const buocDangCho = (buoc: Pick<BuocMau, 'id' | 'thu_tu'>, cungLoai: readonly BuocMau[]) =>
  cungLoai.filter((b) => b.id !== buoc.id && tach_sau_buoc(b.sau_buoc).includes(buoc.thu_tu));

/** Thứ tự kế tiếp cho bước mới của một loại dự án. */
export const thuTuMoi = (cungLoai: readonly Pick<BuocMau, 'thu_tu'>[]) =>
  cungLoai.reduce((m, b) => Math.max(m, b.thu_tu), 0) + 1;

// ── Phân mảng ───────────────────────────────────────────────────────────────────────────

export const NHAN_LOAI_MANG: Record<S['LoaiDuLieuMang'], string> = {
  DanhMucCV: 'Danh mục công việc',
  NhomDV: 'Nhóm dịch vụ',
  LoaiHD: 'Loại hợp đồng',
  LoaiDA: 'Loại dự án',
  LoaiBC: 'Loại báo cáo',
  LoaiTK: 'Loại tài khoản',
  Bang: 'Bảng',
};

/** Mỗi dòng một giá trị, bỏ dòng trống và trùng. */
export const tachGiaTri = (s: string) => [
  ...new Set(
    s
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];

/** Giá trị nằm ở cả hai mảng (phải kiểm: một giá trị chỉ thuộc một mảng). */
export const giaTriTrungMang = (ke_toan: readonly string[], phap_ly: readonly string[]) =>
  ke_toan.filter((x) => phap_ly.includes(x));

// ── Nhật ký ─────────────────────────────────────────────────────────────────────────────

export interface DongKhacBiet {
  truong: string;
  truoc: string;
  sau: string;
}

const chuoi = (v: unknown) =>
  v === undefined ? '—' : typeof v === 'string' ? v : JSON.stringify(v);

/** Các trường khác nhau giữa trước và sau (một bên null là bản ghi mới tạo hay bị xóa). */
export function khacBiet(
  truoc: Record<string, unknown> | null,
  sau: Record<string, unknown> | null,
): DongKhacBiet[] {
  const khoa = [...new Set([...Object.keys(truoc ?? {}), ...Object.keys(sau ?? {})])].sort();
  return khoa
    .filter((k) => JSON.stringify(truoc?.[k]) !== JSON.stringify(sau?.[k]))
    .map((k) => ({ truong: k, truoc: chuoi(truoc?.[k]), sau: chuoi(sau?.[k]) }));
}

/** Ngày `yyyy-MM-dd` (giờ Việt Nam) → mốc ISO đầu hoặc cuối ngày cho bộ lọc `tu`, `den`. */
export const mocNgay = (ngay: string, cuoi: boolean) =>
  ngay ? `${ngay}T${cuoi ? '23:59:59' : '00:00:00'}+07:00` : undefined;

/** Các nhóm lọc nhanh nhật ký cấu hình: `action` khớp đầu chuỗi. */
export const LOC_NHAT_KY = [
  { ma: 'role.', nhan: 'Phân quyền' },
  { ma: 'user.', nhan: 'Tài khoản' },
  { ma: 'dich_vu.', nhan: 'Dịch vụ và giá' },
  { ma: 'mau_du_an.', nhan: 'Mẫu dự án' },
  { ma: 'cai_dat.', nhan: 'Cài đặt khác' },
] as const;

// ── Thông tin công ty ───────────────────────────────────────────────────────────────────

/** Chỉ các ô đã đổi (so sau khi bỏ khoảng trắng hai đầu), để PATCH không đụng trường khác. */
export function truongDaDoi<T extends Record<string, string>>(goc: T, moi: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(moi)
      .map(([k, v]) => [k, v.trim()] as const)
      .filter(([k, v]) => v !== goc[k]),
  ) as Partial<T>;
}

/** Data URL của logo phải lọt giới hạn của API (`LogoCongTy`). */
export const LOGO_TOI_DA_GUI = 60_000;
/** Cạnh dài thử lần lượt đến khi ảnh đủ nhỏ. */
export const CANH_LOGO = [400, 320, 240, 180, 120] as const;

/** Kích thước sau khi thu cạnh dài về tối đa `canh`; không phóng to. */
export function kichThuocThuNho(rong: number, cao: number, canh: number) {
  const tiLe = Math.min(1, canh / Math.max(rong, cao, 1));
  return { rong: Math.max(1, Math.round(rong * tiLe)), cao: Math.max(1, Math.round(cao * tiLe)) };
}

const SO_CONG_TY: Record<string, readonly [number, number]> = {
  han_thanh_toan_ngay: [1, 31],
  han_nop_chung_tu: [1, 31],
  tam_ung_phan_tram: [0, 100],
  phat_vi_pham_phan_tram: [0, 100],
};

/** Lỗi của một ô vừa đổi (ô trống luôn được: là xóa giá trị). API kiểm lại. */
export function loiOCongTy(truong: string, giaTri: string): string | undefined {
  const v = giaTri.trim();
  if (!v) return undefined;
  const khoang = SO_CONG_TY[truong];
  if (khoang) {
    const [tu, den] = khoang;
    return /^\d{1,3}$/.test(v) && Number(v) >= tu && Number(v) <= den
      ? undefined
      : `Nhập một số từ ${tu} đến ${den}.`;
  }
  if (truong === 'mst' && !/^\d{10}(-\d{3})?$/.test(v)) return 'Mã số thuế gồm 10 số hoặc 10-3 số.';
  if (truong === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Email chưa đúng dạng.';
  if (truong === 'mau_thuong_hieu' && !/^#[0-9a-f]{6}$/i.test(v))
    return 'Mã màu dạng #RRGGBB, ví dụ #0071BC.';
  return undefined;
}
