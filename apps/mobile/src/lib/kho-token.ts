/** Nơi giữ refresh token (ADR-004: mobile dùng `expo-secure-store`). Tách interface để test bằng kho giả. */
export interface KhoToken {
  doc(): Promise<string | null>;
  ghi(token: string): Promise<void>;
  xoa(): Promise<void>;
}

export const KHOA_REFRESH = 'dnl.refresh_token';

/** Kho trong bộ nhớ: dùng cho test. */
export function khoBoNho(dau: string | null = null): KhoToken & { gia_tri: () => string | null } {
  let v = dau;
  return {
    doc: async () => v,
    ghi: async (t) => {
      v = t;
    },
    xoa: async () => {
      v = null;
    },
    gia_tri: () => v,
  };
}
