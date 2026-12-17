/**
 * Giữ kết nối Zalo (Z50–Z54, `ZaloKH.js:zlkh_keepAlive_`): khách đang hợp tác có việc cần phản hồi thì nhắc trước
 * khi cửa sổ đóng. Quy tắc ở `@dnl/domain`; ở đây chỉ đọc dữ liệu và xếp tin. Job chạy sáng sớm nên tin hẹn
 * đến giờ được gửi và hết hạn khi hết khung giờ.
 */
import {
  gom_giu_ket_noi,
  noi_dung_giu_ket_noi,
  quyet_dinh_giu_ket_noi,
  viec_can_phan_hoi,
  type LienHeGiuKetNoi,
  type NguoiGiuKetNoi,
} from '@dnl/domain';
import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { khoaGhi } from '../../common/chung.js';
import { caiDatChu } from '../../common/du-lieu.js';
import { docKhoanNo } from '../../cong-no/so-cai.js';
import type { DbOrTx } from '../../db/client.js';
import { baoCao, hoSoChungTu, khachHang } from '../../db/schema/index.js';
import { docCauHinhGui } from '../gui-khach/cau-hinh.js';
import { docNguoiLienHe, type LienHeRow } from '../gui-khach/nguoi-lien-he.js';
import { xepTinZalo } from './xep-tin-zalo.js';

type LienKetCu = NguoiGiuKetNoi & { khach_id: string };

/** `HH:mm` giờ Việt Nam của ngày đó; sai dạng thì dùng mặc định. */
function gioVn(ngay: string, gio: string, macDinh: string): Date {
  const d = new Date(`${ngay}T${/^\d{2}:\d{2}$/.test(gio) ? gio : macDinh}:00+07:00`);
  return Number.isNaN(d.getTime()) ? new Date(`${ngay}T${macDinh}:00+07:00`) : d;
}

/** Trả số tin đã xếp. Chạy lại trong ngày không xếp thêm (`khoaTrung` theo uid và ngày). */
export async function xepGiuKetNoi(
  tx: DbOrTx,
  p: { homNay: string; webUrl: string; now?: Date },
): Promise<number> {
  await khoaGhi(tx, 'jobs.daily.giu_ket_noi');
  const cfg = await docCauHinhGui(tx);
  if (!cfg.giu_ket_noi) return 0;
  const now = p.now ?? new Date();
  const tu = gioVn(p.homNay, cfg.gio_tu, '08:00');
  const den = gioVn(p.homNay, cfg.gio_den, '20:00');
  const luc = now > tu ? now : tu;
  if (luc >= den) return 0;

  const khs = await tx
    .select({ id: khachHang.id, ten: khachHang.tenDn, code: khachHang.code })
    .from(khachHang)
    .where(
      and(
        isNull(khachHang.deletedAt),
        eq(khachHang.trangThai, 'dang_hop_tac'),
        or(
          isNotNull(khachHang.zaloUid),
          sql`exists (select 1 from crm.lien_he l where l.zalo_uid is not null and l.deleted_at is null and (
            l.id = crm.khach_hang.lien_he_id or exists (select 1 from crm.kh_lien_he r
              where r.khach_hang_id = crm.khach_hang.id and r.lien_he_id = l.id and r.deleted_at is null)))`,
        ),
      ),
    )
    .orderBy(khachHang.code);
  if (!khs.length) return 0;
  const ids = khs.map((k) => k.id);
  const chungTu = await tx
    .select({ khach: hoSoChungTu.khachHangId, so: sql<number>`count(*)::int` })
    .from(hoSoChungTu)
    .where(
      and(
        inArray(hoSoChungTu.khachHangId, ids),
        inArray(hoSoChungTu.trangThai, ['chua_nhan', 'thieu']),
        isNull(hoSoChungTu.deletedAt),
        sql`${hoSoChungTu.luuTru} is not true`,
      ),
    )
    .groupBy(hoSoChungTu.khachHangId);
  const choDuyet = await tx
    .select({ khach: baoCao.khachHangId, so: sql<number>`count(*)::int` })
    .from(baoCao)
    .where(
      and(
        inArray(baoCao.khachHangId, ids),
        eq(baoCao.trangThai, 'cho_kh_duyet'),
        isNull(baoCao.deletedAt),
      ),
    )
    .groupBy(baoCao.khachHangId);
  const { cong_no } = await docKhoanNo(tx, null, false);

  const dongLh = new Map<string, LienHeRow>();
  const ds: {
    ten: string;
    viec: string[];
    lien_he: LienHeGiuKetNoi[];
    lien_ket_cu: LienKetCu | null;
  }[] = [];
  for (const k of khs) {
    const viec = viec_can_phan_hoi(
      {
        trang_thai: 'dang_hop_tac',
        chung_tu_chua_du: chungTu.find((x) => x.khach === k.id)?.so ?? 0,
        bao_cao_cho_duyet: choDuyet.find((x) => x.khach === k.id)?.so ?? 0,
        cong_no: cong_no
          .filter((c) => c.khach_hang_id === k.id)
          .map((c) => ({ con_lai: c.con_lai, han: c.han_gia_han || c.han_tt || null })),
      },
      p.homNay,
    );
    if (!viec.length) continue;
    const lh = (await docNguoiLienHe(tx, k.id))!;
    for (const [id, d] of lh.dong) dongLh.set(id, d);
    ds.push({
      ten: k.ten ?? k.code,
      viec,
      lien_he: lh.nguoi.map((n) => ({
        id: n.id,
        kenh_tin: n.kenh_tin,
        zalo_uid: n.zalo_uid,
        zalo_tuong_tac_cuoi: n.zalo_tuong_tac_cuoi,
        nhac_luc: lh.dong.get(n.id)!.zaloNhacLuc,
      })),
      lien_ket_cu: lh.khach.zaloUid
        ? {
            khach_id: lh.khach.id,
            zalo_uid: lh.khach.zaloUid,
            zalo_tuong_tac_cuoi: lh.khach.zaloTuongTacCuoi,
            nhac_luc: lh.khach.zaloNhacGiuLuc,
          }
        : null,
    });
  }

  const tenVietTat = await caiDatChu(tx, 'TenVietTat');
  let so = 0;
  for (const nhom of gom_giu_ket_noi<LienHeGiuKetNoi, LienKetCu>(ds)) {
    const d = nhom.lien_he ? dongLh.get(nhom.lien_he.id)! : null;
    const qd = quyet_dinh_giu_ket_noi(
      nhom.lien_he ?? nhom.cu!,
      d ? { khong_ph: d.zaloKhongPh, uu_tien_email: d.zaloUuTienEmail ?? false } : null,
      luc,
      cfg.cua_so,
    );
    if (!qd.gui) continue;
    const text = noi_dung_giu_ket_noi({
      da_gui: qd.da_gui,
      doanh_nghiep: nhom.doanh_nghiep,
      ten_viet_tat: tenVietTat,
      so_ngay: cfg.cua_so.so_ngay,
      url: p.webUrl,
    });
    const r = await xepTinZalo(tx, {
      loai: 'giu_ket_noi',
      den: nhom.uid,
      noiDung: { text: text.slice(0, 2000), da_gui: qd.da_gui },
      khoaTrung: `gkn:${nhom.uid}:${p.homNay}`,
      lienHeId: nhom.lien_he?.id ?? null,
      doiTuong: nhom.lien_he ? 'zalo.giu_ket_noi' : 'zalo.giu_ket_noi_cu',
      doiTuongId: nhom.lien_he?.id ?? nhom.cu!.khach_id,
      guiSau: luc,
      hetHanLuc: den,
    });
    if (r) so++;
  }
  return so;
}
