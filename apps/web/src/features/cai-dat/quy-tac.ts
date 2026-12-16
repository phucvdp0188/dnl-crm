/**
 * Quy tắc thuần của màn Cài đặt: tab theo quyền, ràng buộc giữa các ô, tổng trọng số.
 * Kiểm tra nghiệp vụ nằm ở API (S13); web chỉ khóa những lựa chọn chắc chắn bị từ chối và hiện lỗi trả về.
 */
import { NHOM_DIEM_MAC_DINH } from '@dnl/domain';
import { hoacNull } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import type { Me } from '../../lib/phien';

export const TRANG_CAI_DAT = [
  { href: '/settings/holidays', ten: 'Ngày nghỉ', canQuyen: false },
  { href: '/settings/approval-workflows', ten: 'Quy trình duyệt', canQuyen: false },
  { href: '/settings/work-board', ten: 'Cột Bảng việc', canQuyen: true },
  { href: '/settings/permissions', ten: 'Ma trận quyền', canQuyen: true },
  { href: '/settings/renewals', ten: 'Nhắc gia hạn', canQuyen: true },
  { href: '/settings/zalo', ten: 'Zalo', canQuyen: true },
  { href: '/settings/outbox', ten: 'Tin đi', canQuyen: true },
] as const;

export const tabCaiDat = (me: Pick<Me, 'permissions'>) =>
  TRANG_CAI_DAT.filter((t) => !t.canQuyen || me.permissions.includes('CAIDAT'));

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
