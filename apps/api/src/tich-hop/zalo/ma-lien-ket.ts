/**
 * Mã liên kết Zalo 6 số (Z60, Q16). `HMAC-SHA256(khoa_ma, 'zalo-LH:<code>:<muối>')`, 4 byte đầu mod 10⁶.
 * `khoa_ma` là khóa ngẫu nhiên sinh một lần, lưu mã hóa trong `sys.bi_mat_tich_hop` (không dẫn xuất từ
 * `TICH_HOP_KHOA`, để đổi khóa mã hóa không đổi mã). Đổi muối (`lien_he.zalo_ma_moi`) = cấp mã mới.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client.js';
import { docBiMat, ghiBiMat, TEN_KHOA_MA, type BoKhoa } from '../bi-mat/bi-mat.js';

export function tinhMaLienHe(khoaMa: string, code: string, muoi: string | null): string {
  const h = createHmac('sha256', Buffer.from(khoaMa, 'base64'))
    .update(`zalo-LH:${code}:${muoi ?? ''}`)
    .digest();
  return String(h.readUInt32BE(0) % 1_000_000).padStart(6, '0');
}

/** Lấy khóa sinh mã; chưa có thì sinh (an toàn khi hai tiến trình cùng sinh: khóa advisory). */
export async function khoaSinhMa(tx: DbOrTx, khoa: BoKhoa): Promise<string> {
  const co = await docBiMat(tx, khoa, TEN_KHOA_MA);
  if (co) return co.giaTri;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('zalo.khoa_ma'))`);
  const lai = await docBiMat(tx, khoa, TEN_KHOA_MA);
  if (lai) return lai.giaTri;
  const moi = randomBytes(32).toString('base64');
  await ghiBiMat(tx, khoa, TEN_KHOA_MA, moi, null, 'he-thong');
  return moi;
}

export interface UngVien {
  id: string;
  code: string;
  zaloMaMoi: string | null;
}

/**
 * Tra ngược mã → người liên hệ. Chỉ khớp khi **đúng một** người có mã đó; hai người trùng mã (xác suất ~ n²/2·10⁶)
 * thì từ chối, tính là mã sai: không đoán.
 */
export function timTheoMa(khoaMa: string, ma: string, ds: readonly UngVien[]): UngVien | null {
  const khop = ds.filter((u) => tinhMaLienHe(khoaMa, u.code, u.zaloMaMoi) === ma);
  return khop.length === 1 ? khop[0]! : null;
}
