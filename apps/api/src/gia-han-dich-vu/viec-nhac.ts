/**
 * Việc nhắc gia hạn và bước `nhac_gia_han` của `jobs:daily` (S18). Thay `cks_reminders_`, `gh_tasks_` của hệ cũ.
 * Chỉ tạo việc và thông báo trong app: không gửi email cho khách hay nhân viên (email tổng hợp mốc `gh_daily_` và
 * tự gửi khách `GH_TuDongGuiKhach` chờ lát b của S16). Người gọi quyết bật/tắt (cài đặt `NhacGiaHanTuDong`, mặc
 * định tắt đến khi chuyển hẳn module, để hai hệ không cùng tạo việc). Chạy lại trong ngày không đổi gì thêm.
 */
import {
  can_tao_viec_nhac,
  con_lai,
  han_xu_ly_viec_nhac,
  khoa_viec_nhac,
  la_moc_nhac,
  NGAY_THOI_NHAC_QUA_HAN,
  ngay_viet_nam,
} from '@dnl/domain';
import { and, eq, inArray, isNull, notInArray, or, sql } from 'drizzle-orm';
import { nextCode } from '../common/code-sequence.js';
import { guiThongBao } from '../common/thong-bao.js';
import type { DbOrTx } from '../db/client.js';
import { chuKySo, congViec, dichVuCoHan, khachHang } from '../db/schema/index.js';
import { docCauHinhGiaHan } from './cau-hinh.js';

export type MauNhac = 'CKS' | 'GH';

/**
 * Đóng các việc nhắc đang mở của một chữ ký số / dịch vụ (`cks_closeTasks_`). `ky` của việc là `<mã>@<hạn>`.
 * Trả số việc đã đóng.
 */
export async function dongViecNhac(
  tx: DbOrTx,
  mau: MauNhac,
  code: string,
  trang_thai: 'hoan_thanh' | 'huy',
  ghiChu: string,
  homNay = ngay_viet_nam(),
): Promise<number> {
  const rows = await tx
    .select({ id: congViec.id, ghi_chu: congViec.ghiChu })
    .from(congViec)
    .where(
      and(
        isNull(congViec.deletedAt),
        eq(congViec.mauCongViecCode, mau),
        sql`split_part(${congViec.ky}, '@', 1) = ${code}`,
        notInArray(congViec.trangThai, ['hoan_thanh', 'huy']),
      ),
    );
  for (const r of rows) {
    await tx
      .update(congViec)
      .set({
        trangThai: trang_thai,
        ngayHoanThanh: homNay,
        ghiChu: `${r.ghi_chu ? r.ghi_chu + '\n' : ''}${ghiChu}`.slice(0, 2000),
        updatedAt: new Date(),
      })
      .where(eq(congViec.id, r.id));
  }
  return rows.length;
}

export interface KetQuaNhacGiaHan {
  viec_da_tao: number;
  thong_bao_da_tao: number;
}

const DA_XONG = ['da_gia_han', 'khong_gia_han'];

interface MucCan {
  mau: MauNhac;
  id: string;
  code: string;
  khach_hang_id: string;
  ten: string;
  den_ngay: string;
  trang_thai_lh: string | null;
}

/**
 * Tạo việc "Gia hạn …" cho nhân viên phụ trách khách, một việc cho mỗi (bản ghi, hạn), và thông báo trong app khi
 * đúng mốc nhắc. Mốc và ngưỡng tạo việc lấy từ cài đặt (mặc định 60/30/15/7/0 và 30 ngày).
 */
export async function nhacGiaHan(tx: DbOrTx, homNay: string): Promise<KetQuaNhacGiaHan> {
  const cauHinh = await docCauHinhGiaHan(tx);
  // Cửa sổ truy vấn: từ quá hạn 60 ngày tới mốc xa nhất hoặc ngưỡng tạo việc.
  const xa = Math.max(...cauHinh.moc_nhac, cauHinh.nguong_tao_viec - 1);
  const qua = NGAY_THOI_NHAC_QUA_HAN;
  const cks = await tx
    .select()
    .from(chuKySo)
    .where(
      and(
        isNull(chuKySo.deletedAt),
        or(isNull(chuKySo.trangThaiSd), eq(chuKySo.trangThaiSd, 'dang_dung')),
        sql`${chuKySo.denNgay} is not null`,
        sql`${chuKySo.denNgay} between ${homNay}::date - ${qua}::int and ${homNay}::date + ${xa}::int`,
      ),
    );
  const dv = await tx
    .select()
    .from(dichVuCoHan)
    .where(
      and(
        isNull(dichVuCoHan.deletedAt),
        or(isNull(dichVuCoHan.trangThai), sql`${dichVuCoHan.trangThai} <> 'ngung'`),
        sql`${dichVuCoHan.denNgay} is not null`,
        sql`${dichVuCoHan.denNgay} between ${homNay}::date - ${qua}::int and ${homNay}::date + ${xa}::int`,
      ),
    );
  const muc: MucCan[] = [
    ...cks.map((r) => ({
      mau: 'CKS' as const,
      id: r.id,
      code: r.code,
      khach_hang_id: r.khachHangId,
      ten: `chữ ký số ${r.nhaCungCap ?? ''}${r.soSerial ? ` (${r.soSerial})` : ''}`
        .replace(/ +/g, ' ')
        .trim(),
      den_ngay: r.denNgay!,
      trang_thai_lh: r.trangThaiLh,
    })),
    ...dv.map((r) => ({
      mau: 'GH' as const,
      id: r.id,
      code: r.code,
      khach_hang_id: r.khachHangId,
      ten: `${r.tenDv ?? 'dịch vụ'}${r.soSerial ? ` (${r.soSerial})` : ''}`,
      den_ngay: r.denNgay!,
      trang_thai_lh: r.trangThaiLh,
    })),
  ];
  if (!muc.length) return { viec_da_tao: 0, thong_bao_da_tao: 0 };

  const khIds = [...new Set(muc.map((m) => m.khach_hang_id))];
  const khach = new Map(
    (
      await tx
        .select({ id: khachHang.id, tt: khachHang.trangThai, nv: khachHang.nvPhuTrach })
        .from(khachHang)
        .where(and(inArray(khachHang.id, khIds), isNull(khachHang.deletedAt)))
    ).map((k) => [k.id, k]),
  );
  const da_co = new Set(
    (
      await tx
        .select({ kh: congViec.khachHangId, ky: congViec.ky, mau: congViec.mauCongViecCode })
        .from(congViec)
        .where(
          and(
            inArray(congViec.mauCongViecCode, ['CKS', 'GH']),
            inArray(congViec.khachHangId, khIds),
            sql`${congViec.ky} like '%@%'`,
          ),
        )
    ).map((r) => `${r.kh}|${r.mau}|${r.ky}`),
  );

  let viec = 0;
  let tb = 0;
  for (const m of muc.sort((a, b) => a.code.localeCompare(b.code))) {
    const kh = khach.get(m.khach_hang_id);
    if (!kh) continue;
    const left = con_lai(m.den_ngay, homNay);
    const ky = khoa_viec_nhac(m.code, m.den_ngay);
    const dmy = m.den_ngay.split('-').reverse().join('/');
    if (
      can_tao_viec_nhac(
        {
          loai: m.mau === 'CKS' ? 'cks' : 'dv',
          con_lai: left,
          trang_thai_lh: m.trang_thai_lh,
          khach_trang_thai: kh.tt,
        },
        cauHinh.nguong_tao_viec,
      ) &&
      !da_co.has(`${m.khach_hang_id}|${m.mau}|${ky}`)
    ) {
      const [v] = await tx
        .insert(congViec)
        .values({
          code: await nextCode(tx, 'ops.cong_viec'),
          khachHangId: m.khach_hang_id,
          tieuDe: `Gia hạn ${m.ten} – hết hạn ${dmy}`,
          danhMuc: m.mau === 'CKS' ? 'Chữ ký số' : 'Khác',
          loai: 'su_vu',
          mauCongViecCode: m.mau,
          ky,
          hanXuLy: han_xu_ly_viec_nhac(m.den_ngay, homNay),
          nguoiThucHien: kh.nv,
          nguoiGiao: null,
          uuTien: 'cao',
          trangThai: 'chua_bat_dau',
          tienDo: '0',
          ngayDauKy: null,
        })
        .returning({ id: congViec.id });
      viec++;
      tb += await guiThongBao(tx, {
        den: [kh.nv],
        nguoiGui: null,
        loai: 'cv',
        tieuDe: `Gia hạn ${m.ten}: ${left <= 0 ? 'đã hết hạn' : `còn ${left} ngày`}`,
        noiDung: `Hết hạn ${dmy}`,
        link: `tasks/${v!.id}`,
        khoaTrung: `gh:${m.code}:${m.den_ngay}:viec`,
      });
    }
    // Đúng mốc nhắc và chưa xử lý xong: nhắc lại trong app (một lần cho mỗi mốc).
    if (
      la_moc_nhac(left, cauHinh.moc_nhac) &&
      !DA_XONG.includes(m.trang_thai_lh ?? '') &&
      kh.tt !== 'ngung' &&
      kh.tt !== 'da_thanh_ly'
    ) {
      tb += await guiThongBao(tx, {
        den: [kh.nv],
        nguoiGui: null,
        loai: 'cv',
        tieuDe: `Nhắc gia hạn ${m.ten}: ${left <= 0 ? 'hết hạn hôm nay' : `còn ${left} ngày`}`,
        noiDung: `Hết hạn ${dmy}`,
        link: null,
        khoaTrung: `gh:${m.code}:${m.den_ngay}:moc${left}`,
      });
    }
  }
  return { viec_da_tao: viec, thong_bao_da_tao: tb };
}
