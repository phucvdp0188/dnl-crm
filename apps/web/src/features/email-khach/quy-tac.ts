/**
 * Quy tắc thuần của các màn "Email khách". Chống gửi trùng, hạn mức và nội dung do API quyết định;
 * web chỉ khóa những lần gửi chắc chắn bị từ chối và nói đúng kết quả.
 */
import { BIEN_MAU_EMAIL } from '@dnl/domain';
import { hoacNull } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

export const TOI_DA_HANG_LOAT = 50;

export const CHE_DO_MAU: Record<S['TaskEmailMode'], string> = {
  khong: 'Không gửi',
  nhan_vien: 'Nhân viên gửi',
  tu_dong: 'Tự động',
};

export const BIEN_EMAIL = BIEN_MAU_EMAIL.map(([ten, nhan]) => ({ ten, nhan }));

/** Phần người dùng đã sửa; ô chưa đụng tới theo bản nháp mới nhất của máy chủ. */
export type SuaNhap = Partial<{ den: string; tieu_de: string; noi_dung: string }>;

export const banNhap = (tt: S['TaskEmailStatus'], sua: SuaNhap) => ({
  den: sua.den ?? tt.den,
  tieu_de: sua.tieu_de ?? tt.tieu_de,
  noi_dung: sua.noi_dung ?? tt.noi_dung,
});
export type BanNhap = ReturnType<typeof banNhap>;

/** Vì sao không gửi được lúc này, hoặc `null`. */
export function lyDoKhoaGui(
  tt: Pick<S['TaskEmailStatus'], 'bat_gui' | 'chan' | 'canh_bao' | 'thieu_so_no' | 'noi_dung'>,
  noi_dung: string,
): string | null {
  if (!tt.bat_gui) return 'Hệ thống chưa bật gửi email.';
  if (tt.chan) return tt.canh_bao;
  // API chỉ từ chối khi nội dung còn nguyên bản nháp.
  if (tt.thieu_so_no && noi_dung.trim() === tt.noi_dung.trim()) {
    return 'Không có khoản nợ để điền vào thư. Sửa nội dung trước khi gửi.';
  }
  return null;
}

export function bodyGui(v: BanNhap, xac_nhan: boolean): S['TaskEmailSend'] {
  const den = v.den.trim();
  return {
    ...(den ? { den } : {}),
    tieu_de: v.tieu_de.trim(),
    noi_dung: v.noi_dung.trim(),
    xac_nhan,
  };
}

/** `ok: false` là hàng rào chặn: đã ghi lịch sử nhưng không có thư nào đi. */
export const ketQuaGui = (r: S['TaskEmailSendResult']) =>
  r.ok
    ? { tot: true, cau: `Đã xếp thư lần ${r.lan} vào hàng đợi: ${r.ket_qua}.` }
    : { tot: false, cau: `Thư không được gửi. ${r.ket_qua}.` };

/** Mẫu chọn được ở màn gửi hàng loạt (như `mau_co_email` của API). */
export const mauCoEmail = <
  M extends Pick<S['TaskTemplate'], 'kich_hoat' | 'email_kh_che_do' | 'email_kh_noi_dung'>,
>(
  ds: readonly M[],
) =>
  ds.filter((m) => m.kich_hoat && m.email_kh_che_do !== 'khong' && !!m.email_kh_noi_dung?.trim());

export function chenBien(noiDung: string, viTri: number | null, ten: string): string {
  const i = viTri === null ? noiDung.length : Math.min(viTri, noiDung.length);
  return `${noiDung.slice(0, i)}{{${ten}}}${noiDung.slice(i)}`;
}

// ── Cài đặt ──────────────────────────────────────────────────────────────────────────────
export const O_SO = [
  { k: 'toi_da_thang', ten: 'Số lần gửi tối đa mỗi tháng', min: 1, max: 31 },
  { k: 'cach_ngay', ten: 'Số ngày nên chờ giữa hai lần', min: 0, max: 31 },
  { k: 'tu_dong_moi_ngay', ten: 'Số thư tự động tối đa mỗi ngày', min: 1, max: 1000 },
  { k: 'giu_lai', ten: 'Lượt hạn mức chừa lại khi gửi tự động', min: 0, max: 10_000 },
] as const;

export type FormCaiDat = { tu_dong: boolean } & Record<(typeof O_SO)[number]['k'], string>;

export const tuCaiDat = (c: S['TaskEmailSettings']): FormCaiDat => ({
  tu_dong: c.tu_dong,
  toi_da_thang: String(c.toi_da_thang),
  cach_ngay: String(c.cach_ngay),
  tu_dong_moi_ngay: String(c.tu_dong_moi_ngay),
  giu_lai: String(c.giu_lai),
});

/** `null` khi có ô không phải số nguyên trong khoảng cho phép. */
export function bodyCaiDat(v: FormCaiDat): Required<S['TaskEmailSettingsPatch']> | null {
  const so = {} as Record<(typeof O_SO)[number]['k'], number>;
  for (const o of O_SO) {
    const s = v[o.k].trim();
    if (!/^\d+$/.test(s) || Number(s) < o.min || Number(s) > o.max) return null;
    so[o.k] = Number(s);
  }
  return { tu_dong: v.tu_dong, ...so };
}

/** Phần email trong form mẫu việc. */
export function tuMauEmail(m?: S['TaskTemplate']) {
  return {
    email_kh_che_do: (m?.email_kh_che_do ?? 'khong') as S['TaskEmailMode'],
    email_kh_ngay_gui: m?.email_kh_ngay_gui == null ? '' : String(m.email_kh_ngay_gui),
    email_kh_tieu_de: m?.email_kh_tieu_de ?? '',
    email_kh_noi_dung: m?.email_kh_noi_dung ?? '',
  };
}

export const bodyMauEmail = (v: ReturnType<typeof tuMauEmail>) => ({
  email_kh_che_do: v.email_kh_che_do,
  email_kh_ngay_gui: v.email_kh_ngay_gui.trim() ? Number(v.email_kh_ngay_gui) : null,
  email_kh_tieu_de: hoacNull(v.email_kh_tieu_de),
  email_kh_noi_dung: hoacNull(v.email_kh_noi_dung),
});
