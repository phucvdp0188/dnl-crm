/** Điền sẵn form báo giá theo hồ sơ khách. Chỉ điền lên báo giá, không đổi hồ sơ. */
import type { S } from './kieu';

export function goiYTuKhach(d: Pick<S['Customer360'], 'khach_hang' | 'lien_he'>) {
  const k = d.khach_hang;
  const chinh = d.lien_he.find((l) => l.la_chinh);
  return {
    ten_khach: k.ten_dn ?? '',
    mst: k.mst ?? '',
    dia_chi: k.dia_chi ?? '',
    // Liên hệ chính; chưa có thì lấy người đại diện và số của doanh nghiệp.
    nguoi_lien_he: chinh?.ho_ten || k.nguoi_dai_dien || '',
    sdt: chinh?.sdt || k.sdt || '',
    email: chinh?.email || k.email || '',
    thue_vat: k.thue_vat ?? '',
  };
}

/**
 * Chỉ thay ô đang trống hoặc còn nguyên giá trị đã tự điền cho khách trước, nên chữ người dùng
 * tự gõ được giữ, còn thông tin của khách trước không sót lại.
 */
export function dienTrong<T extends Record<string, string>>(
  hien: T,
  daDien: Partial<T>,
  moi: Partial<T>,
): T {
  const kq: Record<string, string> = { ...hien };
  for (const k of new Set([...Object.keys(daDien), ...Object.keys(moi)])) {
    if (!kq[k] || kq[k] === daDien[k]) kq[k] = moi[k] ?? '';
  }
  return kq as T;
}
