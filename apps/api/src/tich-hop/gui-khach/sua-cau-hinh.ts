/** Đọc và sửa cấu hình gửi Zalo cho `GET`/`PATCH /v1/integrations/zalo` (`CAIDAT`). */
import { BANG_KENH_MAC_DINH, type LoaiTinKhach } from '@dnl/domain';
import { z } from 'zod';
import type { AuditService, RequestContext } from '../../audit/audit.service.js';
import type { UserActor } from '../../auth/actor.js';
import { ghiCaiDat } from '../../cong-no/cau-hinh-cn.js';
import type { Db, DbOrTx } from '../../db/client.js';
import { docCauHinhGui } from './cau-hinh.js';

const gio = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const LOAI = Object.keys(BANG_KENH_MAC_DINH) as [LoaiTinKhach, ...LoaiTinKhach[]];

export const ZaloConfigBody = z.strictObject({
  so_ngay: z.number().int().min(1).max(30).optional(),
  an_toan_gio: z.number().int().min(0).max(72).optional(),
  giu_ket_noi: z.boolean().optional(),
  gio_tu: gio.optional(),
  gio_den: gio.optional(),
  uu_tien_sau: z.number().int().min(1).max(10).optional(),
  zns_mau: z
    .string()
    .trim()
    .max(50)
    .regex(/^[A-Za-z0-9_-]*$/)
    .optional(),
  zns_du_lieu: z.record(z.string().max(60), z.string().max(500)).optional(),
  nhac_no_qua_zalo: z.boolean().optional(),
  /** Chỉ các dòng cần đổi; trường vắng mặt giữ giá trị đang dùng. */
  bang_kenh: z
    .array(
      z.strictObject({
        loai: z.enum(LOAI),
        vai_tro: z.string().trim().max(200).optional(),
        zalo: z.boolean().optional(),
        email: z.enum(['khong', 'song_song', 'loi']).optional(),
        zns: z.enum(['khong', 'loi']).optional(),
      }),
    )
    .max(LOAI.length)
    .optional(),
});

export async function xemCauHinhZalo(tx: DbOrTx) {
  const c = await docCauHinhGui(tx);
  return {
    so_ngay: c.cua_so.so_ngay,
    an_toan_gio: c.cua_so.an_toan_gio,
    giu_ket_noi: c.giu_ket_noi,
    gio_tu: c.gio_tu,
    gio_den: c.gio_den,
    uu_tien_sau: c.uu_tien_sau,
    zns_mau: c.zns_mau,
    zns_du_lieu: c.zns_du_lieu,
    nhac_no_qua_zalo: c.nhac_no_qua_zalo,
    bang_kenh: LOAI.map((loai) => {
      const d = c.bang[loai];
      return {
        loai,
        ten: d.ten,
        nhom: d.nhom,
        vai_tro: d.vai_tro,
        zalo: d.zalo,
        email: d.email,
        zns: d.zns,
      };
    }),
  };
}

const CO = (v: boolean) => (v ? 'Có' : 'Không');

export async function suaCauHinhZalo(
  db: Db,
  audit: AuditService,
  actor: UserActor,
  input: z.infer<typeof ZaloConfigBody>,
  ctx: RequestContext,
) {
  return db.transaction(async (tx) => {
    const truoc = await xemCauHinhZalo(tx);
    const ghi: [string, string | undefined][] = [
      ['ZaloSoNgay', input.so_ngay?.toString()],
      ['ZaloAnToanGio', input.an_toan_gio?.toString()],
      ['ZaloGiuKetNoi', input.giu_ket_noi === undefined ? undefined : CO(input.giu_ket_noi)],
      ['ZaloKhGioTu', input.gio_tu],
      ['ZaloKhGioDen', input.gio_den],
      ['ZaloUuTienSau', input.uu_tien_sau?.toString()],
      ['ZaloZNS_Template', input.zns_mau],
      ['ZaloZNS_DuLieu', input.zns_du_lieu && JSON.stringify(input.zns_du_lieu)],
      ['ZaloNhacNo', input.nhac_no_qua_zalo === undefined ? undefined : CO(input.nhac_no_qua_zalo)],
    ];
    if (input.bang_kenh) {
      const { bang } = await docCauHinhGui(tx);
      // Lưu đúng dạng hệ cũ (`ZaloKenhKH`): `zalo` 0/1, `email` 0/1/'loi'.
      const luu = Object.fromEntries(
        LOAI.map((loai) => {
          const moi = input.bang_kenh!.find((x) => x.loai === loai);
          const d = bang[loai];
          const email = moi?.email ?? d.email;
          return [
            loai,
            {
              vt: moi?.vai_tro ?? d.vai_tro,
              zalo: (moi?.zalo ?? d.zalo) ? 1 : 0,
              email: email === 'song_song' ? 1 : email === 'khong' ? 0 : 'loi',
              zns: moi?.zns ?? d.zns,
              gap: d.gap ? 1 : 0,
            },
          ];
        }),
      );
      ghi.push(['ZaloKenhKH', JSON.stringify(luu)]);
    }
    for (const [ten, giaTri] of ghi) {
      if (giaTri !== undefined) await ghiCaiDat(tx, ten, giaTri, actor.id);
    }
    const sau = await xemCauHinhZalo(tx);
    await audit.record(
      { actor, action: 'cai_dat.zalo', entity: 'sys.cai_dat', before: truoc, after: sau, ctx },
      tx,
    );
    return sau;
  });
}
