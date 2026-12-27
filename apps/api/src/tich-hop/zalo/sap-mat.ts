/**
 * Khách sắp mất Zalo (menu 06): danh sách cho màn và thông báo mỗi ngày cho người phụ trách. Quy tắc ở `@dnl/domain`
 * `zalo-sap-mat.ts`; ở đây chỉ đọc dữ liệu. Không gửi tin nào cho khách.
 *
 * Chỉ tính người liên hệ; liên kết kiểu cũ trên `crm.khach_hang.zalo_uid` không tính, như `zlkb_sapDong_`.
 */
import {
  can_bao_sap_mat,
  dem_sap_mat,
  gom_nguoi_lien_he,
  loi_nhan_sap_mat,
  ngay_viet_nam,
  so_sanh_sap_mat,
  tinh_trang_sap_mat,
  trong_khung_bao_sap_mat,
  type GanLienHe,
  type NguoiSapMat,
} from '@dnl/domain';
import { and, asc, eq, isNotNull, isNull, type SQL } from 'drizzle-orm';
import type { UserActor } from '../../auth/actor.js';
import { KH_COLS, khoaGhi } from '../../common/chung.js';
import { caiDatChu } from '../../common/du-lieu.js';
import { guiThongBao } from '../../common/thong-bao.js';
import type { Db, DbOrTx } from '../../db/client.js';
import { khachHang, khLienHe, lienHe, thongBao, users } from '../../db/schema/index.js';
import type { ScopeService } from '../../scope/scope.service.js';
import { docCauHinhGui } from '../gui-khach/cau-hinh.js';
import { hoSoLienHe, type LienHeRow } from '../gui-khach/nguoi-lien-he.js';

interface KhachCuaNguoi {
  id: string;
  ma: string;
  ten_dn: string | null;
  vai_tro: string;
  nv_phu_trach: { id: string; ho_ten: string } | null;
}

interface NguoiVaKhach {
  lien_he: LienHeRow;
  khach_hang: KhachCuaNguoi[];
}

const dangHopTac = and(isNull(khachHang.deletedAt), eq(khachHang.trangThai, 'dang_hop_tac'));

/** Người liên hệ có Zalo của các khách thỏa `dieuKien`, mỗi người một mục (Z30: liên hệ đã gắn cộng người chính). */
async function docNguoiCoZalo(tx: DbOrTx, dieuKien: SQL | undefined): Promise<NguoiVaKhach[]> {
  const coZalo = and(isNull(lienHe.deletedAt), isNotNull(lienHe.zaloUid));
  const cotKhach = {
    id: khachHang.id,
    ma: khachHang.code,
    ten: khachHang.tenDn,
    nvId: users.id,
    nvTen: users.hoTen,
  };
  const gan = await tx
    .select({ k: cotKhach, lh: lienHe, vaiTro: khLienHe.vaiTro })
    .from(khLienHe)
    .innerJoin(lienHe, eq(lienHe.id, khLienHe.lienHeId))
    .innerJoin(khachHang, eq(khachHang.id, khLienHe.khachHangId))
    .leftJoin(users, eq(users.id, khachHang.nvPhuTrach))
    .where(and(isNull(khLienHe.deletedAt), coZalo, dieuKien))
    .orderBy(asc(khLienHe.code));
  const chinh = await tx
    .select({ k: cotKhach, lh: lienHe })
    .from(khachHang)
    .innerJoin(lienHe, eq(lienHe.id, khachHang.lienHeId))
    .leftJoin(users, eq(users.id, khachHang.nvPhuTrach))
    .where(and(coZalo, dieuKien));

  type Khach = (typeof chinh)[number]['k'];
  const theoKhach = new Map<string, { k: Khach; gan: GanLienHe[]; chinh: LienHeRow | null }>();
  const cua = (k: Khach) => {
    let x = theoKhach.get(k.id);
    if (!x) theoKhach.set(k.id, (x = { k, gan: [], chinh: null }));
    return x;
  };
  const dong = new Map<string, LienHeRow>();
  for (const d of gan) {
    dong.set(d.lh.id, d.lh);
    cua(d.k).gan.push({
      nguoi: hoSoLienHe(d.lh),
      vai_tro: d.vaiTro,
      // Kênh và loại tin không ảnh hưởng danh sách này (hệ cũ cũng không lọc theo).
      kenh_tin: null,
      loai_tin: null,
      nhan_thong_bao: false,
    });
  }
  for (const d of chinh) {
    dong.set(d.lh.id, d.lh);
    cua(d.k).chinh = d.lh;
  }

  const theoNguoi = new Map<string, NguoiVaKhach>();
  for (const x of [...theoKhach.values()].sort((a, b) => a.k.ma.localeCompare(b.k.ma))) {
    for (const n of gom_nguoi_lien_he(x.gan, x.chinh && hoSoLienHe(x.chinh))) {
      let m = theoNguoi.get(n.id);
      if (!m) theoNguoi.set(n.id, (m = { lien_he: dong.get(n.id)!, khach_hang: [] }));
      m.khach_hang.push({
        id: x.k.id,
        ma: x.k.ma,
        ten_dn: x.k.ten,
        vai_tro: n.vai_tro,
        nv_phu_trach: x.k.nvId ? { id: x.k.nvId, ho_ten: x.k.nvTen! } : null,
      });
    }
  }
  return [...theoNguoi.values()];
}

const trangThaiZalo = (l: LienHeRow): NguoiSapMat => ({
  zalo_uid: l.zaloUid,
  zalo_tuong_tac_cuoi: l.zaloTuongTacCuoi,
  zalo_uu_tien_email: l.zaloUuTienEmail ?? false,
  zalo_khong_ph: l.zaloKhongPh,
});

/** Người gọi đã được kiểm là nhân viên có `TD_GUI`. Vai trò Nhân viên chỉ thấy khách mình phụ trách. */
export async function dsSapMat(tx: DbOrTx, scope: ScopeService, actor: UserActor, now: Date) {
  const ds = await docNguoiCoZalo(
    tx,
    and(
      dangHopTac,
      scope.customerCondition(actor, KH_COLS),
      actor.roleCode === 'NV' ? eq(khachHang.nvPhuTrach, actor.id) : undefined,
    ),
  );
  const { cua_so } = await docCauHinhGui(tx);
  const ten_oa = await caiDatChu(tx, 'ZaloOA_Ten');
  const ten_viet_tat = await caiDatChu(tx, 'TenVietTat');
  const dong = ds
    .flatMap((x) => {
      const tt = tinh_trang_sap_mat(trangThaiZalo(x.lien_he), now, cua_so);
      return tt ? [{ ...x, tt }] : [];
    })
    .sort(
      (a, b) =>
        so_sanh_sap_mat(a.tt, b.tt) ||
        (a.lien_he.hoTen ?? '').localeCompare(b.lien_he.hoTen ?? '', 'vi') ||
        a.lien_he.code.localeCompare(b.lien_he.code),
    );
  const dem = dem_sap_mat(dong.map((x) => x.tt));
  return {
    so_sap_dong: dem.sap_dong,
    so_da_dong: dem.da_dong,
    items: dong.map(({ lien_he: l, khach_hang, tt }) => ({
      lien_he_id: l.id,
      ho_ten: l.hoTen ?? '',
      sdt: l.sdt,
      tuong_tac_cuoi: l.zaloTuongTacCuoi?.toISOString() ?? null,
      mo: tt.mo,
      con_gio: tt.con_gio,
      so_tin_chua_phan_hoi: l.zaloKhongPh ?? 0,
      uu_tien_email: l.zaloUuTienEmail ?? false,
      loi_nhan: loi_nhan_sap_mat({
        ho_ten: l.hoTen ?? '',
        vai_tro: khach_hang.map((k) => k.vai_tro),
        ten_oa,
        ten_viet_tat,
      }),
      khach_hang,
    })),
  };
}

/**
 * `zlkb_tick_`: trong khung 09:00–12:00, mỗi người phụ trách một thông báo mỗi ngày với số người liên hệ (không
 * tên khách: thông báo có thể đi qua push). Trả số thông báo đã tạo. Chạy lại trong ngày không tạo thêm.
 */
export async function baoSapMat(db: Db, now: Date): Promise<number> {
  if (!trong_khung_bao_sap_mat(now)) return 0;
  const khoa = `zalo-sap-mat:${ngay_viet_nam(now)}`;
  return db.transaction(async (tx) => {
    await khoaGhi(tx, 'zalo.sap_mat');
    // Hôm nay đã báo thì thôi, để không đọc lại và không phí số thứ tự mỗi vòng.
    const [da] = await tx
      .select({ id: thongBao.id })
      .from(thongBao)
      .where(eq(thongBao.khoaTrung, khoa))
      .limit(1);
    if (da) return 0;
    const { cua_so } = await docCauHinhGui(tx);
    const theoNv = new Map<string, Set<string>>();
    for (const x of await docNguoiCoZalo(tx, and(dangHopTac, isNotNull(khachHang.nvPhuTrach)))) {
      if (!can_bao_sap_mat(trangThaiZalo(x.lien_he), now, cua_so)) continue;
      for (const k of x.khach_hang) {
        if (!k.nv_phu_trach) continue;
        const s = theoNv.get(k.nv_phu_trach.id) ?? new Set<string>();
        theoNv.set(k.nv_phu_trach.id, s.add(x.lien_he.id));
      }
    }
    let n = 0;
    for (const [nv, nguoi] of theoNv) {
      n += await guiThongBao(tx, {
        den: [nv],
        nguoiGui: null,
        loai: 'td',
        tieuDe: `${nguoi.size} khách sắp mất kết nối Zalo`,
        noiDung:
          'Khách chưa trả lời tin giữ kết nối. Nhắn Zalo cá nhân hoặc nhắc khi gọi điện để khách nhắn lại OA (ví dụ “OK”).',
        link: 'zalo-expiring',
        khoaTrung: khoa,
      });
    }
    return n;
  });
}
