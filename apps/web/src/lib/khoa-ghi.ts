/**
 * Idempotency-Key của một lần ghi: giữ nguyên khi người dùng gửi lại đúng nội dung đó (mất mạng,
 * bấm hai lần), đổi khi nội dung đổi, và bỏ sau khi ghi xong.
 */
export function taoKhoaGhi(sinh: () => string = () => crypto.randomUUID()) {
  let dang: { noi_dung: string; khoa: string } | null = null;
  return {
    cho(noi_dung: unknown): string {
      const s = JSON.stringify(noi_dung ?? null);
      if (dang?.noi_dung !== s) dang = { noi_dung: s, khoa: sinh() };
      return dang.khoa;
    },
    xong() {
      dang = null;
    },
  };
}
