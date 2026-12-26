/**
 * Tạo phiếu khảo sát, link trả lời và thư mời; bước tự gửi của `jobs:daily` (`Manage.js:ks_create_`,
 * `ks_sendOne_`, `ks_daily_`). Quy tắc chọn khách ở `@dnl/domain` `khao-sat.ts`. Thư đi qua `guiChoKhach`
 * (chỉ email) và hàng đợi `sys.tin_di`; không gọi mạng. Token không lưu, chỉ lưu hash (`sys.public_link`).
 */
import {
  cau_hinh_mang,
  chon_khao_sat_tu_dong,
  cong_ngay,
  dien_thu_khao_sat,
  doc_cau_hinh_khao_sat,
  ngay_viet_nam,
  type CauHinhKhaoSat,
  type KhaoSatCanGui,
  type LoaiKhaoSat,
} from '@dnl/domain';
import { and, eq, gte, inArray, isNotNull, isNull, lt, lte } from 'drizzle-orm';
import { nextCode } from '../common/code-sequence.js';
import { danhMucDichVu } from '../common/chung.js';
import { caiDatChu } from '../common/du-lieu.js';
import type { Db, DbOrTx } from '../db/client.js';
import { duAn, khachHang, khaoSat, khDichVu, publicLink } from '../db/schema/index.js';
import { MUC_DICH_KHAO_SAT, taoLink, tokenCuaLink } from '../sales/public-link.js';
import type { EmailSender } from '../tich-hop/email/email-sender.js';
import { guiChoKhach } from '../tich-hop/gui-khach/thong-bao-khach.js';
import { conLaiDeXep, emailDuTru, khoaHanMuc } from '../tich-hop/hang-doi/han-muc.js';

export type PhieuRow = typeof khaoSat.$inferSelect;

export const CAI_DAT_KHAO_SAT = 'KhaoSat_CauHinh';

export async function docCauHinhKhaoSat(tx: DbOrTx): Promise<CauHinhKhaoSat> {
  return doc_cau_hinh_khao_sat(await caiDatChu(tx, CAI_DAT_KHAO_SAT));
}

export interface PhieuMoi {
  khachHangId: string;
  loai: LoaiKhaoSat;
  nguon: string | null;
  kenh: 'email' | 'link';
  tuDong: boolean;
  /** Nhân viên phụ trách khách lúc tạo phiếu. */
  nvId: string | null;
  nguoiGui: string | null;
}

/** null khi phiếu tự động của (khách, loại, nguồn) đã có. */
export async function taoPhieu(
  tx: DbOrTx,
  cfg: CauHinhKhaoSat,
  p: PhieuMoi,
  homNay: string,
): Promise<PhieuRow | null> {
  const [row] = await tx
    .insert(khaoSat)
    .values({
      ...p,
      code: await nextCode(tx, 'crm.khao_sat'),
      ngayGui: new Date(),
      hetHan: cong_ngay(homNay, cfg.han_ngay),
      createdBy: p.nguoiGui,
      updatedBy: p.nguoiGui,
    })
    .onConflictDoNothing()
    .returning();
  return row ?? null;
}

/** Link đang dùng của phiếu (dựng lại từ khóa); chưa có thì tạo. */
export async function linkPhieu(
  tx: DbOrTx,
  p: { secret: string; webUrl: string; row: PhieuRow; nguoiTao: string | null },
): Promise<string> {
  const [cu] = await tx
    .select({ id: publicLink.id })
    .from(publicLink)
    .where(
      and(
        eq(publicLink.mucDich, MUC_DICH_KHAO_SAT),
        eq(publicLink.doiTuongId, p.row.id),
        isNull(publicLink.thuHoiLuc),
      ),
    );
  const id =
    cu?.id ??
    (await taoLink(tx, p.secret, {
      mucDich: MUC_DICH_KHAO_SAT,
      doiTuongId: p.row.id,
      hetHan: p.row.hetHan!,
      nguoiTao: p.nguoiTao,
    }));
  return `${p.webUrl.replace(/\/$/, '')}/khao-sat/${tokenCuaLink(p.secret, id)}`;
}

export async function thuMoi(
  tx: DbOrTx,
  cfg: CauHinhKhaoSat,
  row: PhieuRow,
): Promise<{ tieu_de: string; loi_moi: string }> {
  const [kh] = await tx
    .select({ ten: khachHang.tenDn })
    .from(khachHang)
    .where(eq(khachHang.id, row.khachHangId));
  return dien_thu_khao_sat(cfg, {
    loai: row.loai as LoaiKhaoSat,
    nguon: row.nguon ?? '',
    ten_khach: kh?.ten ?? '',
    ten_cong_ty: await caiDatChu(tx, 'TenCongTy'),
  });
}

/** false: không địa chỉ nào nhận được, chưa xếp gì. */
export async function xepThuKhaoSat(
  tx: DbOrTx,
  p: {
    cfg: CauHinhKhaoSat;
    row: PhieuRow;
    link: string;
    email: EmailSender;
    createdBy: string | null;
  },
): Promise<boolean> {
  const thu = await thuMoi(tx, p.cfg, p.row);
  const r = await guiChoKhach(tx, {
    khachId: p.row.khachHangId,
    loai: 'khac',
    noiDung: thu.loi_moi,
    url: p.link,
    nut: 'Mở phiếu khảo sát',
    thuCoNut: true,
    tieuDeThu: thu.tieu_de,
    zalo: false,
    email: p.email,
    createdBy: p.createdBy,
  });
  return r.email > 0;
}

/** Phiếu chờ trả lời đã quá hạn chuyển `het_han`. */
export async function danhDauHetHan(tx: DbOrTx, homNay: string): Promise<number> {
  const rows = await tx
    .update(khaoSat)
    .set({ trangThai: 'het_han', updatedAt: new Date() })
    .where(
      and(
        isNull(khaoSat.deletedAt),
        eq(khaoSat.trangThai, 'cho_tra_loi'),
        lt(khaoSat.hetHan, homNay),
      ),
    )
    .returning({ id: khaoSat.id });
  return rows.length;
}

async function chonCanGui(
  tx: DbOrTx,
  cfg: CauHinhKhaoSat,
  homNay: string,
): Promise<{
  ds: KhaoSatCanGui[];
  nv: Map<string, string | null>;
}> {
  const khach = await tx
    .select({ id: khachHang.id, nv: khachHang.nvPhuTrach })
    .from(khachHang)
    .where(and(isNull(khachHang.deletedAt), eq(khachHang.trangThai, 'dang_hop_tac')))
    .orderBy(khachHang.code);
  const ids = khach.map((k) => k.id);
  const dv = ids.length
    ? await tx
        .select({
          khach: khDichVu.khachHangId,
          maDv: khDichVu.maDv,
          trangThai: khDichVu.trangThai,
          tuNgay: khDichVu.tuNgay,
          denNgay: khDichVu.denNgay,
        })
        .from(khDichVu)
        .where(and(isNull(khDichVu.deletedAt), inArray(khDichVu.khachHangId, ids)))
    : [];
  const danhMuc = await danhMucDichVu(tx, [...new Set(dv.map((d) => d.maDv ?? ''))]);
  const nhomKeToan = new Set(cau_hinh_mang().NhomDV.ke_toan);
  const phieu = await tx.select().from(khaoSat).where(isNull(khaoSat.deletedAt));
  const duAnXong = await tx
    .select({ ma: duAn.code, khach: duAn.khachHangId, ngay: duAn.ngayKetThuc })
    .from(duAn)
    .where(
      and(
        isNull(duAn.deletedAt),
        isNotNull(duAn.khachHangId),
        eq(duAn.trangThai, 'hoan_thanh'),
        gte(duAn.ngayKetThuc, cong_ngay(homNay, -30)),
        lte(duAn.ngayKetThuc, homNay),
      ),
    )
    .orderBy(duAn.code);
  const ds = chon_khao_sat_tu_dong({
    hom_nay: homNay,
    cfg,
    da_co: phieu.map((k) => {
      const luc = k.ngayGui ?? k.lucTraLoi;
      return {
        khach: k.khachHangId,
        loai: k.loai as LoaiKhaoSat,
        nguon: k.nguon ?? '',
        ngay: luc ? ngay_viet_nam(luc) : null,
      };
    }),
    du_an: duAnXong.map((d) => ({ ma: d.ma, khach: d.khach!, ngay_ket_thuc: d.ngay })),
    khach: khach.map((k) => ({
      id: k.id,
      dang_hop_tac: true,
      dich_vu_ke_toan: dv
        .filter((d) => d.khach === k.id && nhomKeToan.has(danhMuc.get(d.maDv ?? '')?.nhom ?? ''))
        .map((d) => ({
          tam_dung: d.trangThai === 'tam_dung',
          tu_ngay: d.tuNgay,
          den_ngay: d.denNgay,
        })),
    })),
  });
  return { ds, nv: new Map(khach.map((k) => [k.id, k.nv])) };
}

export interface KetQuaKhaoSatTuDong {
  bat: boolean;
  da_gui: number;
  bo_qua: number;
  loi: number;
  het_han: number;
  het_han_muc: boolean;
}

/** Ném ra để rollback phiếu khi không có ai nhận thư. */
class KhongCoNguoiNhan extends Error {}

/**
 * Bước tự gửi. Mỗi phiếu một transaction: giữ `khoaHanMuc`, chừa `EmailDuTru` lượt, không gửi được thì không
 * tạo phiếu. Tắt cài đặt, không có cổng email hoặc không có khóa ký link thì không tạo gì.
 */
export async function guiKhaoSatTuDong(
  db: Db,
  p: { email: EmailSender | null; homNay: string; webUrl: string; secret: string | null },
): Promise<KetQuaKhaoSatTuDong> {
  const kq: KetQuaKhaoSatTuDong = {
    bat: false,
    da_gui: 0,
    bo_qua: 0,
    loi: 0,
    het_han: await danhDauHetHan(db, p.homNay),
    het_han_muc: false,
  };
  const cfg = await docCauHinhKhaoSat(db);
  kq.bat = cfg.bat;
  const { email, secret } = p;
  if (!cfg.bat || !email || !secret) return kq;
  const { ds, nv } = await chonCanGui(db, cfg, p.homNay);
  for (const c of ds) {
    try {
      const r = await db.transaction(async (tx) => {
        await khoaHanMuc(tx);
        const con = await conLaiDeXep(tx, email.gioiHanNgay);
        if (con !== null && con <= (await emailDuTru(tx))) return 'het_han_muc';
        const row = await taoPhieu(
          tx,
          cfg,
          {
            khachHangId: c.khach,
            loai: c.loai,
            nguon: c.nguon,
            kenh: 'email',
            tuDong: true,
            nvId: nv.get(c.khach) ?? null,
            nguoiGui: null,
          },
          p.homNay,
        );
        if (!row) return 'bo_qua';
        const link = await linkPhieu(tx, { secret, webUrl: p.webUrl, row, nguoiTao: null });
        const ok = await xepThuKhaoSat(tx, { cfg, row, link, email, createdBy: null });
        if (!ok) throw new KhongCoNguoiNhan();
        return 'da_gui';
      });
      if (r === 'het_han_muc') {
        kq.het_han_muc = true;
        break;
      }
      kq[r === 'da_gui' ? 'da_gui' : 'bo_qua'] += 1;
    } catch (e) {
      if (e instanceof KhongCoNguoiNhan) kq.bo_qua += 1;
      else {
        kq.loi += 1;
        process.stderr.write(`Khảo sát: ${e instanceof Error ? e.name : 'Error'}\n`);
      }
    }
  }
  return kq;
}
