/** Xếp tin Zalo tư vấn vào `sys.tin_di` (kênh `zalo_tu_van`), trong transaction của nghiệp vụ. Không gọi mạng. */
import { nextCode } from '../../common/code-sequence.js';
import type { DbOrTx } from '../../db/client.js';
import { tinDi } from '../../db/schema/index.js';

export interface NoiDungZalo {
  text: string;
  nut?: { tieu_de: string; url: string };
}

export interface TinZaloMoi {
  /** Ngoài bảng kênh của `kenh-gui.ts`: `xac_nhan_lien_ket`. */
  loai: string;
  /** Zalo uid. */
  den: string;
  noiDung: NoiDungZalo;
  khoaTrung?: string;
  khachHangId?: string | null;
  lienHeId?: string | null;
  hetHanLuc?: Date;
  createdBy?: string | null;
}

export async function xepTinZalo(
  tx: DbOrTx,
  tin: TinZaloMoi,
): Promise<{ id: string; code: string } | null> {
  const [row] = await tx
    .insert(tinDi)
    .values({
      ...tin,
      kenh: 'zalo_tu_van',
      soNguoiNhan: 1,
      uuTien: 'khach',
      code: await nextCode(tx, 'sys.tin_di'),
    })
    .onConflictDoNothing({ target: tinDi.khoaTrung })
    .returning({ id: tinDi.id, code: tinDi.code });
  return row ?? null;
}
