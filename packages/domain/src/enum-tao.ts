/**
 * Hàm dựng enum nghiệp vụ, dùng bởi `enum-nghiep-vu.ts` (bảng pilot) và `enum-cong-no.ts` (S7-CN).
 * Tách thành file riêng để hai file enum không tạo vòng import.
 *
 * Quy tắc sinh mã: bỏ dấu (đ → d), chữ thường, ký tự khác [a-z0-9] thành `_`.
 * Ghi đè khi mã sinh ra khó đọc hoặc bắt đầu bằng số. Nhãn rỗng (`''`) nghĩa là "không chọn" → null.
 * Mã đã phát hành thì không đổi (dữ liệu trong DB phụ thuộc vào mã).
 */

export interface EnumNghiepVu {
  /** Mã theo thứ tự trên giao diện cũ. */
  readonly ma: readonly string[];
  readonly nhan_cua_ma: Readonly<Record<string, string>>;
  readonly ma_cua_nhan: Readonly<Record<string, string>>;
}

export function ma_khong_dau(nhan: string): string {
  return nhan
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function tao_enum(
  nhan: readonly string[],
  ghi_de: Record<string, string> = {},
): EnumNghiepVu {
  const ma: string[] = [];
  const nhan_cua_ma: Record<string, string> = {};
  const ma_cua_nhan: Record<string, string> = {};
  for (const n of nhan) {
    if (n === '') continue;
    const m = ghi_de[n] ?? ma_khong_dau(n);
    if (!/^[a-z][a-z0-9_]*$/.test(m)) {
      throw new Error(`Mã enum không hợp lệ "${m}" cho nhãn "${n}"`);
    }
    if (m in nhan_cua_ma) {
      throw new Error(`Trùng mã enum "${m}"`);
    }
    ma.push(m);
    nhan_cua_ma[m] = n;
    ma_cua_nhan[n] = m;
  }
  return { ma, nhan_cua_ma, ma_cua_nhan };
}
