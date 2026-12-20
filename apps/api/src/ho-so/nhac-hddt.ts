/**
 * Bước `nhac_hddt` của `jobs:daily` (`Assets.js:hddt_reminders_`): khách còn hợp tác có tổng số hóa đơn dưới 50
 * được tạo việc "mua thêm gói" cho người phụ trách và thông báo trong app (không gửi email). Một lần cho mỗi
 * (gói mới nhất, mức): khóa lưu ở `cong_viec.ky` đúng như hệ cũ nên việc đã chuyển sang không bị tạo lại.
 */
import { han_viec_hddt, khoa_viec_hddt, NHAN_MUC_HDDT } from '@dnl/domain';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { nextCode } from '../common/code-sequence.js';
import { guiThongBao } from '../common/thong-bao.js';
import type { DbOrTx } from '../db/client.js';
import { congViec, goiHddt, khachHang } from '../db/schema/index.js';
import { suDungTheoKhach } from './hddt-du-lieu.js';

export interface KetQuaNhacHddt {
  viec_da_tao: number;
  thong_bao_da_tao: number;
}

export async function nhacHddt(tx: DbOrTx, homNay: string): Promise<KetQuaNhacHddt> {
  const kq = { viec_da_tao: 0, thong_bao_da_tao: 0 };
  const coGoi = await tx
    .selectDistinct({ khach: goiHddt.khachHangId })
    .from(goiHddt)
    .where(isNull(goiHddt.deletedAt));
  const khIds = coGoi.map((r) => r.khach);
  if (!khIds.length) return kq;
  const khach = await tx
    .select({
      id: khachHang.id,
      code: khachHang.code,
      tt: khachHang.trangThai,
      nv: khachHang.nvPhuTrach,
    })
    .from(khachHang)
    .where(and(inArray(khachHang.id, khIds), isNull(khachHang.deletedAt)));
  const dung = await suDungTheoKhach(tx, khIds);
  // Kể cả việc đã xóa hay đã xong: mỗi mức chỉ nhắc một lần.
  const daCo = new Set(
    (
      await tx
        .select({ kh: congViec.khachHangId, ky: congViec.ky })
        .from(congViec)
        .where(and(eq(congViec.mauCongViecCode, 'HDDT'), inArray(congViec.khachHangId, khIds)))
    ).map((r) => `${r.kh}|${r.ky}`),
  );
  for (const k of khach.sort((a, b) => a.code.localeCompare(b.code))) {
    if (k.tt === 'ngung' || k.tt === 'da_thanh_ly') continue;
    const d = dung.get(k.id);
    const muc = d?.su_dung.muc;
    const goi = d?.su_dung.goi_moi_nhat;
    if (!d || !muc || muc === 'con_du' || !goi) continue;
    const ky = khoa_viec_hddt(goi.code, muc);
    if (daCo.has(`${k.id}|${ky}`)) continue;
    const ncc = d.goi.find((g) => g.id === goi.id)?.nhaCungCap;
    const dau =
      muc === 'het_so'
        ? '🔴 HẾT SỐ hóa đơn điện tử'
        : `Hóa đơn điện tử còn ${d.su_dung.tong_con_lai} số`;
    const tieuDe = `${dau} – liên hệ khách mua thêm gói${ncc ? ` (${ncc})` : ''}`;
    const [v] = await tx
      .insert(congViec)
      .values({
        code: await nextCode(tx, 'ops.cong_viec'),
        khachHangId: k.id,
        tieuDe,
        danhMuc: 'Hóa đơn',
        loai: 'su_vu',
        mauCongViecCode: 'HDDT',
        ky,
        hanXuLy: han_viec_hddt(muc, homNay),
        nguoiThucHien: k.nv,
        nguoiGiao: null,
        uuTien: 'cao',
        trangThai: 'chua_bat_dau',
        tienDo: '0',
        ngayDauKy: null,
        ghiChu: `Bình quân ${d.su_dung.binh_quan_thang} HĐ/tháng`,
      })
      .returning({ id: congViec.id });
    kq.viec_da_tao++;
    kq.thong_bao_da_tao += await guiThongBao(tx, {
      den: [k.nv],
      nguoiGui: null,
      loai: 'cv',
      tieuDe,
      noiDung: `Mức cảnh báo: ${NHAN_MUC_HDDT[muc]}`,
      link: `tasks/${v!.id}`,
      khoaTrung: `${ky}:viec`,
    });
  }
  return kq;
}
