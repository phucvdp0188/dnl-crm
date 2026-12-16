/** Lệnh CLI Zalo (`zalo:test`, `tich-hop:doi-khoa`) và phần Zalo của `jobs:daily`. Không in token, khóa, uid. */
import { loadZaloEnv } from '../../config/env.js';
import type { Db } from '../../db/client.js';
import { boKhoaTuEnv, doiKhoa } from '../bi-mat/bi-mat.js';
import { LoiZalo } from './zalo-client.js';
import { taoZaloCtx, type ZaloCtx } from './zalo-ctx.js';

/** Dựng ngữ cảnh Zalo cho CLI; `null` khi `ZALO_CHE_DO=tat`. Cấu hình sai thì ném lỗi (dừng cả job). */
export function zaloTuEnv(db: Db, source: NodeJS.ProcessEnv = process.env): ZaloCtx | null {
  return taoZaloCtx(loadZaloEnv(source), db, null);
}

/** `zalo:test`: gọi thông tin OA, in tên OA và hạn token. */
export async function zaloThu(db: Db, source: NodeJS.ProcessEnv = process.env): Promise<string> {
  const ctx = zaloTuEnv(db, source);
  if (!ctx) throw new Error('ZALO_CHE_DO=tat: Zalo đang tắt');
  try {
    const oa = await ctx.tokens.goi((a) => ctx.client.layThongTinOa(a));
    const tt = await ctx.tokens.trangThai();
    return `OA: ${oa.ten ?? '(không rõ)'} (${oa.oaId ?? '?'}). Access token hết hạn: ${tt.access_het_han ?? '?'}; refresh token hết hạn: ${tt.refresh_het_han ?? '?'}. Chế độ: ${ctx.che_do}.`;
  } catch (e) {
    throw new Error(`Kết nối Zalo thất bại (${e instanceof LoiZalo ? e.ma : 'loi'})`, { cause: e });
  }
}

/** `tich-hop:doi-khoa`: mã hóa lại bí mật bằng `TICH_HOP_KHOA` (khóa cũ ở `TICH_HOP_KHOA_CU`). */
export async function doiKhoaTichHop(
  db: Db,
  source: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const env = loadZaloEnv(source);
  const r = await doiKhoa(db, boKhoaTuEnv(env));
  return `Đã mã hóa lại ${r.da_doi} dòng; ${r.da_dung_khoa_moi} dòng đã dùng khóa mới.`;
}
