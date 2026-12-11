/** Chữ thường không dấu, để gõ "cong no" vẫn ra "Công nợ". */
export const khong_dau = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
