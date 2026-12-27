/** Quy tắc thuần của màn khảo sát hài lòng (menu 14): nhãn, việc được làm, dựng câu trả lời. */
import type { MauNhan } from '../../components/ui';
import type { S } from '../../lib/kieu';

export type TrangThaiKs = S['SurveyStatus'];

export const MAU_KS: Record<TrangThaiKs, MauNhan> = {
  cho_tra_loi: 'chinh',
  da_tra_loi: 'tot',
  can_xu_ly: 'xau',
  da_xu_ly: 'tot',
  het_han: 'thuong',
};

/** API đã đổi phiếu chờ quá hạn thành `het_han`, nên chỉ cần xét trạng thái. */
export const duocLayLink = (p: Pick<S['Survey'], 'trang_thai'>) => p.trang_thai === 'cho_tra_loi';

export const duocXuLy = (p: Pick<S['Survey'], 'trang_thai'>) =>
  p.trang_thai === 'can_xu_ly' || p.trang_thai === 'da_xu_ly';

export const sao = (diem: number | null | undefined) => (diem ? `${diem}★` : '—');

/** Trạng thái hợp lệ lấy từ địa chỉ; lạ thì bỏ qua. */
export const trangThaiTuUrl = (v: string | null): TrangThaiKs | '' =>
  v && Object.hasOwn(MAU_KS, v) ? (v as TrangThaiKs) : '';

export interface TraLoiDangSoan {
  diem: number | null;
  nps: number | null;
  tieu_chi: Readonly<Record<string, number>>;
  y_kien: string;
  ten: string;
}

export const TRA_LOI_TRONG: TraLoiDangSoan = {
  diem: null,
  nps: null,
  tieu_chi: {},
  y_kien: '',
  ten: '',
};

/** Câu trả lời gửi đi; chưa chọn điểm chung thì `null`. Phần để trống không gửi. */
export function thanTraLoi(v: TraLoiDangSoan): S['PublicSurveyAnswer'] | null {
  if (v.diem === null) return null;
  const y_kien = v.y_kien.trim();
  const ten = v.ten.trim();
  return {
    diem: v.diem,
    ...(v.nps === null ? {} : { nps: v.nps }),
    ...(Object.keys(v.tieu_chi).length ? { tieu_chi: { ...v.tieu_chi } } : {}),
    ...(y_kien ? { y_kien } : {}),
    ...(ten ? { ten } : {}),
  };
}

export function tomTatChay(r: S['SurveyRunResult']): string {
  const phan = [`Đã gửi ${r.da_gui} phiếu`, `bỏ qua ${r.bo_qua}`, `lỗi ${r.loi}`];
  if (r.het_han) phan.push(`${r.het_han} phiếu quá hạn được đánh dấu`);
  const dau = r.bat ? '' : 'Tự gửi đang tắt hoặc email đang tắt. ';
  return `${dau}${phan.join(', ')}.${r.het_han_muc ? ' Đã hết hạn mức thư hôm nay.' : ''}`;
}
