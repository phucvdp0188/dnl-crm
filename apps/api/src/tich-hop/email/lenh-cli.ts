/**
 * Phần email của các lệnh `jobs:daily` và `email:thu` (`cli.ts`), tách riêng để test được nối dây mà
 * không phải chạy `dist/`.
 */
import { eq } from 'drizzle-orm';
import { loadEmailEnv } from '../../config/env.js';
import type { Db } from '../../db/client.js';
import { tinDi } from '../../db/schema/index.js';
import { chayHangNgay, type KetQuaHangNgay } from '../../jobs/daily.js';
import { daDungHomNay, khoaHanMuc } from '../hang-doi/han-muc.js';
import { xepTin } from '../hang-doi/xep-tin.js';
import { zaloTuEnv } from '../zalo/lenh-cli.js';
import { taoCongGui } from './smtp-email-sender.js';

/** Job chỉ xếp tin, không kết nối SMTP: tiến trình API gửi. */
export async function chayJobHangNgay(
  db: Db,
  source: NodeJS.ProcessEnv = process.env,
): Promise<KetQuaHangNgay> {
  // Cấu hình email sai thì dừng cả job: systemd báo lỗi, không lặng lẽ bỏ nhắc nợ.
  const email = taoCongGui(loadEmailEnv(source));
  // Cấu hình Zalo sai thì cũng dừng cả job, như email.
  const zalo = zaloTuEnv(db, source);
  return chayHangNgay(db, undefined, {
    ...(email ? { email } : {}),
    ...(zalo ? { zalo } : {}),
    ...(source.WEB_BASE_URL ? { webUrl: source.WEB_BASE_URL } : {}),
  });
}

/**
 * Một thư thử qua đúng cổng và hàng rào, gửi ngay để người vận hành thấy message-id; vẫn ghi vào `sys.tin_di`
 * để tính vào hạn mức ngày. Trả câu báo.
 */
export async function guiThuThu(
  db: Db,
  diaChi: string | undefined,
  source: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const den = (diaChi ?? '').trim();
  if (!den) throw new Error('Cú pháp: email:thu <địa chỉ>');
  const env = loadEmailEnv(source);
  if (env.EMAIL_CHE_DO === 'tat' || env.EMAIL_CHE_DO === 'gia') {
    throw new Error(`EMAIL_CHE_DO=${env.EMAIL_CHE_DO}: không gửi thư ra ngoài`);
  }
  const email = taoCongGui(env)!;
  const kiem = email.kiemNguoiNhan(den);
  if (!kiem.ok) throw new Error(`Không gửi được (${kiem.loi})`);
  const thu = {
    tieu_de: 'Thư thử DNL CRM',
    text: 'Thư thử từ hệ thống DNL CRM. Nội dung không chứa dữ liệu khách.',
  };
  const tin = await db.transaction(async (tx) => {
    await khoaHanMuc(tx);
    const luc = new Date();
    if (env.EMAIL_GIOI_HAN_NGAY - (await daDungHomNay(tx, luc)) < kiem.so) return null;
    const row = await xepTin(tx, {
      loai: 'thu_he_thong',
      den,
      soNguoiNhan: kiem.so,
      noiDung: thu,
      uuTien: 'noi_bo',
    });
    // Đánh dấu đang gửi ngay trong transaction này để vòng gửi không lấy.
    await tx
      .update(tinDi)
      .set({ trangThai: 'dang_gui', soLan: 1, lanCuoi: luc })
      .where(eq(tinDi.id, row!.id));
    return row!;
  });
  if (!tin) throw new Error('Không gửi được (het_han_muc)');
  const r = await email.gui({ den, tieuDe: thu.tieu_de, noiDung: thu.text });
  await db
    .update(tinDi)
    .set(
      r.ok
        ? {
            trangThai: 'da_gui',
            ketQuaId: r.id ?? null,
            ketQuaMa: r.chuyenHuong ? 'chuyen_huong' : null,
          }
        : { trangThai: r.kieu === 'khong_ro' ? 'khong_ro' : 'loi', ketQuaMa: r.loi ?? 'khong_ro' },
    )
    .where(eq(tinDi.id, tin.id));
  if (!r.ok) throw new Error(`Không gửi được (${r.loi})`);
  const huong = r.chuyenHuong ? ' (đã chuyển hướng về EMAIL_CHUYEN_HUONG)' : '';
  return `Đã giao cho máy chủ SMTP${huong}. Message-ID: ${r.id}`;
}
