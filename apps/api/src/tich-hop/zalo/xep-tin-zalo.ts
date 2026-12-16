/** Xếp tin Zalo tư vấn và ZNS vào `sys.tin_di` (kênh `zalo_tu_van`, `zns`), trong transaction của nghiệp vụ. Không gọi mạng. */
import { nextCode } from '../../common/code-sequence.js';
import type { DbOrTx } from '../../db/client.js';
import { tinDi } from '../../db/schema/index.js';

export interface NoiDungZalo {
  text: string;
  /** Tin giữ kết nối: số tin đã gửi mà khách chưa phản hồi trước tin này. */
  da_gui?: number;
  nut?: { tieu_de: string; url: string };
}

export interface TinZaloMoi {
  /** Khóa bảng kênh, hoặc ngoài bảng: `xac_nhan_lien_ket`, `giu_ket_noi`. */
  loai: string;
  /** Zalo uid. */
  den: string;
  noiDung: NoiDungZalo;
  khoaTrung?: string;
  khachHangId?: string | null;
  lienHeId?: string | null;
  hetHanLuc?: Date;
  createdBy?: string | null;
  nhomId?: string;
  doiTuong?: 'sys.nhom_tin' | 'zalo.giu_ket_noi' | 'zalo.giu_ket_noi_cu';
  doiTuongId?: string;
  guiSau?: Date;
}

export interface NoiDungZns {
  template_id: string;
  data: Record<string, string>;
  tracking_id: string;
}

async function xep(
  tx: DbOrTx,
  kenh: 'zalo_tu_van' | 'zns',
  tin: Omit<TinZaloMoi, 'noiDung'> & { noiDung: NoiDungZalo | NoiDungZns },
): Promise<{ id: string; code: string } | null> {
  const [row] = await tx
    .insert(tinDi)
    .values({
      ...tin,
      kenh,
      soNguoiNhan: 1,
      uuTien: 'khach',
      code: await nextCode(tx, 'sys.tin_di'),
    })
    .onConflictDoNothing({ target: tinDi.khoaTrung })
    .returning({ id: tinDi.id, code: tinDi.code });
  return row ?? null;
}

export const xepTinZalo = (tx: DbOrTx, tin: TinZaloMoi) => xep(tx, 'zalo_tu_van', tin);

/** `den` là số điện thoại dạng `84…`. */
export const xepTinZns = (tx: DbOrTx, tin: Omit<TinZaloMoi, 'noiDung'> & { noiDung: NoiDungZns }) =>
  xep(tx, 'zns', tin);
