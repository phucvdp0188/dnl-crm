/**
 * Điều kiện gửi lại tay một tin Zalo (`zalo_tu_van`) hoặc ZNS. Người nhận phải **còn** thuộc khách lúc bấm: uid đã
 * gỡ liên kết hay số đã đổi thì không gửi, để nội dung của khách không tới người khác.
 */
import { cua_so_zalo, so_dien_thoai_zns } from '@dnl/domain';
import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { ProblemError } from '../../common/problem.js';
import type { DbOrTx } from '../../db/client.js';
import { lienHe, nhomTin, tinDi } from '../../db/schema/index.js';
import { docCauHinhGui } from '../gui-khach/cau-hinh.js';
import { docNguoiLienHe } from '../gui-khach/nguoi-lien-he.js';
import type { ZaloCtx } from '../zalo/zalo-ctx.js';
import type { TinRow } from './doi-tuong.js';

const tuChoi = (code: string, message: string) => new ProblemError(409, code, message);

const khongCon = () =>
  tuChoi(
    'nguoi_nhan_khong_con',
    'Người nhận không còn thuộc khách này hoặc đã chọn nhận qua email.',
  );

/** Người nhận còn đúng không; với tin tư vấn còn phải mở cửa sổ tương tác. */
async function kiemNguoiNhan(tx: DbOrTx, t: TinRow, luc: Date): Promise<void> {
  type LienKet = { zalo_uid: string | null; zalo_tuong_tac_cuoi: Date | null };
  let dich: LienKet[] = [];
  if (t.khachHangId) {
    const lh = await docNguoiLienHe(tx, t.khachHangId);
    if (!lh || lh.khach.deletedAt) throw khongCon();
    if (t.kenh === 'zns') {
      const so = [...lh.nguoi.map((n) => n.sdt), lh.khach.sdt].map(so_dien_thoai_zns);
      if (!so.includes(t.den)) throw khongCon();
      return;
    }
    dich = lh.nguoi.filter(
      (n) => n.zalo_uid === t.den && n.kenh_tin !== 'Chỉ Email' && !n.zalo_uu_tien_email,
    );
    // Liên kết kiểu cũ trên khách: cùng điều kiện với `ke_hoach_gui`.
    if (!t.lienHeId && lh.khach.zaloUid === t.den && !lh.nguoi.some((n) => n.zalo_uid)) {
      dich.push({ zalo_uid: t.den, zalo_tuong_tac_cuoi: lh.khach.zaloTuongTacCuoi });
    }
  } else if (t.lienHeId && t.kenh === 'zalo_tu_van') {
    // Tin xác nhận liên kết: chưa gắn khách.
    const [n] = await tx
      .select({ uid: lienHe.zaloUid, cuoi: lienHe.zaloTuongTacCuoi })
      .from(lienHe)
      .where(and(eq(lienHe.id, t.lienHeId), isNull(lienHe.deletedAt)));
    if (n?.uid === t.den) dich = [{ zalo_uid: n.uid, zalo_tuong_tac_cuoi: n.cuoi }];
  }
  if (!dich.length) throw khongCon();
  const { cua_so } = await docCauHinhGui(tx);
  if (!dich.some((d) => cua_so_zalo(d, luc, cua_so).mo)) {
    throw tuChoi('het_cua_so_zalo', 'Cửa sổ Zalo của người nhận đã đóng.');
  }
}

/** ZNS hoặc email dự phòng xếp **sau** tin này thì nội dung đã đi đường khác (email song song không tính). */
async function daDuPhong(tx: DbOrTx, t: TinRow): Promise<boolean> {
  // Khóa dòng nhóm (cùng thứ tự với vòng gửi: tin rồi nhóm) để bước dự phòng không chen vào giữa.
  await tx.select({ id: nhomTin.id }).from(nhomTin).where(eq(nhomTin.id, t.nhomId)).for('update');
  const rows = await tx
    .select({ id: tinDi.id })
    .from(tinDi)
    .where(
      and(
        ne(tinDi.id, t.id),
        eq(tinDi.nhomId, t.nhomId),
        inArray(tinDi.kenh, ['zns', 'email']),
        inArray(tinDi.trangThai, ['cho', 'dang_gui', 'da_gui', 'khong_ro']),
        // So trong SQL: `Date` của JS cắt mất micro giây, làm tin xếp cùng transaction trông như mới hơn.
        sql`${tinDi.createdAt} > (select g.created_at from sys.tin_di g where g.id = ${t.id})`,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function kiemGuiLaiZalo(
  tx: DbOrTx,
  ctx: ZaloCtx | null,
  t: TinRow,
  luc = new Date(),
): Promise<void> {
  if (!ctx) throw tuChoi('zalo_chua_bat', 'Kênh Zalo đang tắt.');
  if (!(await ctx.tokens.trangThai()).da_ket_noi) {
    throw tuChoi('zalo_chua_ket_noi', 'Chưa kết nối Zalo OA.');
  }
  if (t.loai === 'giu_ket_noi') {
    throw tuChoi('tin_khong_gui_lai_duoc', 'Tin giữ kết nối được xét lại ở lần chạy job sau.');
  }
  await kiemNguoiNhan(tx, t, luc);
  if (await daDuPhong(tx, t)) {
    throw tuChoi('da_gui_kenh_khac', 'Nội dung này đã được gửi dự phòng qua kênh khác.');
  }
}
