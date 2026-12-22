/**
 * Một thư thử qua đúng cổng và hàng rào, gửi ngay (không qua vòng gửi) để người bấm thấy kết quả; vẫn ghi vào
 * `sys.tin_di` để tính vào hạn mức ngày. Dùng chung cho lệnh `email:thu` và `POST /v1/integrations/email:test`.
 */
import { eq } from 'drizzle-orm';
import type { EmailEnv } from '../../config/env.js';
import type { Db } from '../../db/client.js';
import { tinDi } from '../../db/schema/index.js';
import { daDungHomNay, khoaHanMuc } from '../hang-doi/han-muc.js';
import { xepTin } from '../hang-doi/xep-tin.js';
import type { EmailSender } from './email-sender.js';

const THU = {
  tieu_de: 'Thư thử DNL CRM',
  text: 'Thư thử từ hệ thống DNL CRM. Nội dung không chứa dữ liệu khách.',
};

export interface KetQuaThuThu {
  ok: boolean;
  /** Mã ngắn khi `ok = false`. */
  loi: string | null;
  chuyen_huong: boolean;
  /** Hộp thư giả: không gửi gì ra ngoài. */
  gia: boolean;
  message_id: string | null;
  /** null: không xếp được (địa chỉ sai, bị hàng rào bỏ, hết hạn mức). */
  tin_id: string | null;
}

export async function guiThuNgay(
  db: Db,
  env: EmailEnv,
  cong: EmailSender,
  den: string,
  createdBy?: string,
): Promise<KetQuaThuThu> {
  const khong = (loi: string): KetQuaThuThu => ({
    ok: false,
    loi,
    chuyen_huong: false,
    gia: false,
    message_id: null,
    tin_id: null,
  });
  const kiem = cong.kiemNguoiNhan(den);
  if (!kiem.ok) return khong(kiem.loi);
  const tin = await db.transaction(async (tx) => {
    await khoaHanMuc(tx);
    const luc = new Date();
    if (
      cong.gioiHanNgay !== null &&
      env.EMAIL_GIOI_HAN_NGAY - (await daDungHomNay(tx, luc)) < kiem.so
    ) {
      return null;
    }
    const row = await xepTin(tx, {
      loai: 'thu_he_thong',
      den,
      soNguoiNhan: kiem.so,
      noiDung: THU,
      uuTien: 'noi_bo',
      createdBy: createdBy ?? null,
    });
    // Đánh dấu đang gửi ngay trong transaction này để vòng gửi không lấy.
    await tx
      .update(tinDi)
      .set({ trangThai: 'dang_gui', soLan: 1, lanCuoi: luc })
      .where(eq(tinDi.id, row!.id));
    return row!;
  });
  if (!tin) return khong('het_han_muc');
  const r = await cong.gui({ den, tieuDe: THU.tieu_de, noiDung: THU.text });
  await db
    .update(tinDi)
    .set(
      r.ok
        ? {
            trangThai: 'da_gui',
            ketQuaId: r.id ?? null,
            ketQuaMa: r.gia ? 'gia' : r.chuyenHuong ? 'chuyen_huong' : null,
          }
        : { trangThai: r.kieu === 'khong_ro' ? 'khong_ro' : 'loi', ketQuaMa: r.loi ?? 'khong_ro' },
    )
    .where(eq(tinDi.id, tin.id));
  return {
    ok: r.ok,
    loi: r.ok ? null : (r.loi ?? 'khong_ro'),
    chuyen_huong: !!r.chuyenHuong,
    gia: !!r.gia,
    message_id: r.id ?? null,
    tin_id: tin.id,
  };
}
