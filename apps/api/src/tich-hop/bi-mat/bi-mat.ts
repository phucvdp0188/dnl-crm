/** Đọc, ghi, đổi khóa `sys.bi_mat_tich_hop`. Không hàm nào trả giá trị ra API. */
import { eq, sql } from 'drizzle-orm';
import type { DbOrTx, Db } from '../../db/client.js';
import { biMatTichHop } from '../../db/schema/index.js';
import { giaiMa, khoaTuBase64, maHoa, type Khoa } from './ma-hoa.js';

export const TEN_ACCESS = 'zalo.access';
export const TEN_REFRESH = 'zalo.refresh';
export const TEN_KHOA_MA = 'zalo.khoa_ma';
export const TEN_OA_ID = 'zalo.oa_id';

export interface BoKhoa {
  hien: Khoa;
  cu?: Khoa;
}

export function boKhoaTuEnv(env: {
  TICH_HOP_KHOA?: string | undefined;
  TICH_HOP_KHOA_CU?: string | undefined;
}): BoKhoa {
  if (!env.TICH_HOP_KHOA) throw new Error('Thiếu TICH_HOP_KHOA');
  return {
    hien: khoaTuBase64(env.TICH_HOP_KHOA),
    ...(env.TICH_HOP_KHOA_CU ? { cu: khoaTuBase64(env.TICH_HOP_KHOA_CU) } : {}),
  };
}

export interface MucBiMat {
  giaTri: string;
  hetHan: Date | null;
  capNhatLuc: Date;
}

export async function docBiMat(tx: DbOrTx, khoa: BoKhoa, ten: string): Promise<MucBiMat | null> {
  const [r] = await tx.select().from(biMatTichHop).where(eq(biMatTichHop.ten, ten));
  if (!r) return null;
  // Dòng chưa đổi khóa vẫn đọc được bằng khóa cũ (giữa lúc đặt khóa mới và chạy `tich-hop:doi-khoa`).
  const k = r.phienBanKhoa === khoa.hien.phienBan ? khoa.hien : khoa.cu;
  if (!k || r.phienBanKhoa !== k.phienBan) throw new Error('giai_ma_loi');
  return { giaTri: giaiMa(k, ten, r.giaTri), hetHan: r.hetHan, capNhatLuc: r.capNhatLuc };
}

export async function ghiBiMat(
  tx: DbOrTx,
  khoa: BoKhoa,
  ten: string,
  giaTri: string,
  hetHan: Date | null,
  boi: string,
): Promise<void> {
  const v = {
    giaTri: maHoa(khoa.hien, ten, giaTri),
    phienBanKhoa: khoa.hien.phienBan,
    hetHan,
    capNhatLuc: new Date(),
    capNhatBoi: boi,
  };
  await tx
    .insert(biMatTichHop)
    .values({ ten, ...v })
    .onConflictDoUpdate({ target: biMatTichHop.ten, set: v });
}

/** Chỉ siêu dữ liệu, cho màn hình trạng thái: "đã có / hạn đến". */
export async function sieuDuLieu(
  tx: DbOrTx,
  ten: string,
): Promise<{ hetHan: Date | null; capNhatLuc: Date } | null> {
  const [r] = await tx
    .select({ hetHan: biMatTichHop.hetHan, capNhatLuc: biMatTichHop.capNhatLuc })
    .from(biMatTichHop)
    .where(eq(biMatTichHop.ten, ten));
  return r ?? null;
}

/**
 * `tich-hop:doi-khoa`: mã hóa lại mọi dòng bằng khóa hiện tại, một transaction. Dòng đã ở khóa hiện tại thì bỏ qua
 * (chạy lại an toàn). Có dòng không giải mã được bằng khóa nào thì dừng, không ghi gì.
 */
export async function doiKhoa(
  db: Db,
  khoa: BoKhoa,
): Promise<{ da_doi: number; da_dung_khoa_moi: number }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('tich-hop.doi-khoa'))`);
    const rows = await tx.select().from(biMatTichHop).for('update');
    let daDoi = 0;
    let daMoi = 0;
    for (const r of rows) {
      if (r.phienBanKhoa === khoa.hien.phienBan) {
        daMoi++;
        continue;
      }
      if (!khoa.cu || r.phienBanKhoa !== khoa.cu.phienBan) {
        throw new Error(`Dòng ${r.ten} không giải mã được bằng khóa đã cho (đặt TICH_HOP_KHOA_CU)`);
      }
      const ro = giaiMa(khoa.cu, r.ten, r.giaTri);
      await tx
        .update(biMatTichHop)
        .set({ giaTri: maHoa(khoa.hien, r.ten, ro), phienBanKhoa: khoa.hien.phienBan })
        .where(eq(biMatTichHop.ten, r.ten));
      daDoi++;
    }
    return { da_doi: daDoi, da_dung_khoa_moi: daMoi };
  });
}
