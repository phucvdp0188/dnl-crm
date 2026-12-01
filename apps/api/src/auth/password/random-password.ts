import { randomBytes } from 'node:crypto';

/** Mật khẩu tạm ngẫu nhiên 20 ký tự base64url (120 bit). Không có mật khẩu mặc định (ADR-004 mục 1). */
export function randomPassword(): string {
  return randomBytes(15).toString('base64url');
}
