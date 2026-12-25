/**
 * Ghi đơn hàng, dùng chung cho `/v1/orders`, `:accept` và dự án hoàn thành.
 * Viết lại `Sales.js:don_save_` (dòng), `don_recalc_`, `don_calc_`, `Business.js:kh_kichHoat_`,
 * `Links.js:link_afterOrder_`. Người gọi đã kiểm quyền và đã khóa dòng đơn (`FOR UPDATE`).
 */
import {
  da_thu as tinh_da_thu,
  ENUM_NGHIEP_VU,
  KHOAN_MUC_HOA_HONG_GT,
  muc_hoa_hong_ncc,
  ngay_het_han,
  ngay_viet_nam,
  tinh_don,
  tinh_dong_don,
} from '@dnl/domain';
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, maEnum, ngay, text, uuidRef } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import type { DbOrTx } from '../db/client.js';
import {
  baoGia,
  chiTietDon,
  dichVu,
  doiTac as bangDoiTac,
  donHang,
  hopDong,
  khachHang,
  nguoiGioiThieu,
  thanhToan,
} from '../db/schema/index.js';

const E = ENUM_NGHIEP_VU;

export type DonHang = typeof donHang.$inferSelect;
export type ChiTietDon = typeof chiTietDon.$inferSelect;
export type KhachHang = typeof khachHang.$inferSelect;
type DichVu = typeof dichVu.$inferSelect;

export const DongDonBody = z.strictObject({
  /** Dòng đang có của đơn; không gửi là dòng mới. Dòng không có trong danh sách bị xóa. */
  id: z.uuid().optional(),
  ma_dv: z.string().trim().min(1).max(40),
  ten_dv: text(300),
  so_luong: z.number().positive().max(100_000).multipleOf(0.01).nullable().optional(),
  don_gia: z.number().int().min(0).max(99_999_999_999).optional(),
  thue_vat: maEnum(E.VAT.ma),
  don_gia_nhap: z.number().int().min(0).max(99_999_999_999).optional(),
  doi_tac_code: text(40),
  cach_ban: maEnum(E.CACH_BAN.ma),
  hhncc_muc: text(40),
  thoi_han_thang: z.number().int().min(0).max(600).nullable().optional(),
  ngay_bat_dau: ngay,
  ngay_het_han: ngay,
  so_serial: text(200),
  nha_cung_cap: text(200),
  ghi_chu: text(2000),
  khach_hang_cuoi_id: uuidRef,
  nhan_ket_qua: text(200),
  ngay_htdv: ngay,
});
export type DongDonInput = z.infer<typeof DongDonBody>;

/** Dòng danh mục của từng mã, dòng chung (không riêng khách, lĩnh vực) đứng trước. */
export async function danhMucTheoMa(
  tx: DbOrTx,
  maDv: readonly string[],
): Promise<Map<string, DichVu[]>> {
  const ds = [...new Set(maDv.filter(Boolean))];
  const rows = ds.length
    ? await tx
        .select()
        .from(dichVu)
        .where(and(inArray(dichVu.maDv, ds), isNull(dichVu.deletedAt)))
        .orderBy(asc(dichVu.code))
    : [];
  const rieng = (r: DichVu) => (r.khachHangId || r.linhVuc ? 1 : 0);
  const out = new Map<string, DichVu[]>();
  for (const r of [...rows].sort((a, b) => rieng(a) - rieng(b))) {
    out.set(r.maDv, [...(out.get(r.maDv) ?? []), r]);
  }
  return out;
}

/** `DoiTac.HHGioiThieu`: mức mặc định khi dịch vụ không khai. */
async function mucCuaDoiTac(tx: DbOrTx, code: string): Promise<string | null> {
  const [r] = await tx
    .select({ muc: bangDoiTac.hhGioiThieu })
    .from(bangDoiTac)
    .where(and(eq(bangDoiTac.code, code), isNull(bangDoiTac.deletedAt)));
  return r?.muc ?? null;
}

const so = (v: string | null | undefined) => (v == null ? 0 : Number(v));

export interface BoiCanhDong {
  actor: UserActor;
  /** Được ghi giá nhập, nhà cung cấp, hoa hồng NCC (GIA_NHAP, hoặc tạo từ báo giá). */
  quyenGiaNhap: boolean;
  don: Pick<DonHang, 'id' | 'ngayGiao' | 'ngayDangKy'>;
  kh: KhachHang;
  vatMacDinh: string;
}

/**
 * Phần dòng của `don_save_`: trường không gửi thì giữ dòng cũ (cùng mã dịch vụ), rồi đến danh mục.
 * Thay toàn bộ dòng của đơn; dòng bị bỏ thì xóa mềm.
 */
export async function ghiDongDon(
  tx: DbOrTx,
  bc: BoiCanhDong,
  nhap: readonly DongDonInput[],
  cu: readonly ChiTietDon[],
): Promise<void> {
  const catalog = await danhMucTheoMa(
    tx,
    nhap.map((d) => d.ma_dv),
  );
  const theoId = new Map(cu.map((c) => [c.id, c]));
  const giu = new Set<string>();
  for (const [i, ln] of nhap.entries()) {
    const dong = `Dòng ${i + 1}`;
    const svc = catalog.get(ln.ma_dv)?.[0];
    if (!svc) throw invalid(`${dong}: không có dịch vụ ${ln.ma_dv} trong danh mục.`);
    const o = ln.id ? theoId.get(ln.id) : undefined;
    if (ln.id && !o) throw invalid(`${dong}: không thuộc đơn này.`);
    if (o) giu.add(o.id);
    const cungDv = o && o.maDv === ln.ma_dv ? o : undefined;
    const lay = <T>(v: T | undefined, cuV: T | null | undefined, dm: T | null): T | null =>
      v !== undefined ? v : cuV !== undefined && cuV !== null ? cuV : dm;

    const donGia = ln.don_gia ?? (o ? so(o.donGia) : so(svc.donGia));
    const giaNhap =
      bc.quyenGiaNhap && ln.don_gia_nhap !== undefined
        ? ln.don_gia_nhap
        : cungDv
          ? so(cungDv.donGiaNhap)
          : so(svc.donGiaNhap);
    const doiTac =
      bc.quyenGiaNhap && ln.doi_tac_code !== undefined
        ? ln.doi_tac_code
        : cungDv
          ? cungDv.doiTacCode
          : svc.doiTacCode;
    const cachBan = ln.cach_ban !== undefined ? ln.cach_ban : cungDv ? cungDv.cachBan : svc.cachBan;
    const nccThu = cachBan === 'gioi_thieu_ncc_thu';
    let hhMuc: string | null = null;
    if (nccThu) {
      if (!doiTac) {
        throw invalid(`${dong} (${svc.tenDv ?? ln.ma_dv}): chọn nhà cung cấp thu tiền khách.`);
      }
      hhMuc = muc_hoa_hong_ncc({
        nhap: bc.quyenGiaNhap ? ln.hhncc_muc : null,
        giu: cungDv && cungDv.doiTacCode === doiTac ? cungDv.hhnccMuc : null,
        dich_vu: svc.hhGioiThieu,
        doi_tac: await mucCuaDoiTac(tx, doiTac),
      });
    }
    const vat = ln.thue_vat || o?.thueVat || svc.thueVatBan || bc.kh.thueVat || bc.vatMacDinh;
    const tinh = tinh_dong_don({
      so_luong: ln.so_luong ?? (o ? so(o.soLuong) : null),
      don_gia: donGia,
      don_gia_nhap: giaNhap,
      thue_vat: vat,
      ncc_thu: nccThu,
      hhncc_muc: hhMuc,
    });
    const thoiHan = lay(ln.thoi_han_thang, o?.thoiHanThang, svc.thoiHanThang);
    const batDau =
      ln.ngay_bat_dau || o?.ngayBatDau || bc.don.ngayGiao || bc.don.ngayDangKy || ngay_viet_nam();
    const doiNcc = !!o && o.doiTacCode !== doiTac;
    const row = {
      donHangId: bc.don.id,
      khachHangId: bc.kh.id,
      maDv: ln.ma_dv,
      tenDv: ln.ten_dv || svc.tenDv || ln.ma_dv,
      doiTacCode: doiTac,
      soLuong: String(tinh.so_luong),
      donGia: String(donGia),
      thanhTien: String(tinh.thanh_tien),
      thueVat: vat,
      tienVat: String(tinh.tien_vat),
      donGiaNhap: String(tinh.don_gia_nhap),
      thanhTienNhap: String(tinh.thanh_tien_nhap),
      thoiHanThang: thoiHan || null,
      ngayBatDau: (thoiHan ?? 0) > 0 || ln.ngay_bat_dau ? batDau : (o?.ngayBatDau ?? null),
      // Không gửi ngày hết hạn và không đổi thời hạn, ngày bắt đầu: giữ ngày đang lưu.
      ngayHetHan:
        ln.ngay_het_han ||
        (ln.ngay_het_han === undefined &&
        ln.thoi_han_thang === undefined &&
        ln.ngay_bat_dau === undefined &&
        o?.ngayHetHan
          ? o.ngayHetHan
          : ngay_het_han(batDau, thoiHan)) ||
        null,
      soSerial: lay(ln.so_serial, o?.soSerial, null),
      nhaCungCap: lay(ln.nha_cung_cap, o?.nhaCungCap, svc.nhaCungCap),
      ghiChu: lay(ln.ghi_chu, o?.ghiChu, null),
      cachBan,
      hhnccMuc: nccThu ? hhMuc : null,
      hhncc: nccThu ? String(tinh.hhncc ?? 0) : null,
      nccDaThu: nccThu && !doiNcc ? (o?.nccDaThu ?? null) : null,
      khachHangCuoiId: lay(ln.khach_hang_cuoi_id, o?.khachHangCuoiId, null),
      nhanKetQua: lay(ln.nhan_ket_qua, o?.nhanKetQua, null),
      ngayHtdv: lay(ln.ngay_htdv, o?.ngayHtdv, null),
      updatedAt: new Date(),
      updatedBy: bc.actor.id,
    };
    if (o) {
      await tx
        .update(chiTietDon)
        .set({
          ...row,
          ...(doiNcc
            ? {
                trangThaiNcc: doiTac ? 'cho_xu_ly' : null,
                ghiChuNcc: null,
                ngayNccCapNhat: null,
              }
            : {}),
          version: o.version + 1,
        })
        .where(eq(chiTietDon.id, o.id));
    } else {
      await tx.insert(chiTietDon).values({
        ...row,
        code: await nextCode(tx, 'sales.chi_tiet_don'),
        trangThaiNcc: doiTac ? 'cho_xu_ly' : null,
        createdBy: bc.actor.id,
      });
    }
  }
  const bo = cu.filter((c) => !giu.has(c.id)).map((c) => c.id);
  if (bo.length) {
    await tx
      .update(chiTietDon)
      .set({ deletedAt: new Date(), updatedAt: new Date(), updatedBy: bc.actor.id })
      .where(inArray(chiTietDon.id, bo));
  }
}

export function dongCuaDon(tx: DbOrTx, donId: string): Promise<ChiTietDon[]> {
  return tx
    .select()
    .from(chiTietDon)
    .where(and(eq(chiTietDon.donHangId, donId), isNull(chiTietDon.deletedAt)))
    .orderBy(asc(chiTietDon.code));
}

/** Phiếu của khách gắn với đơn (`don_payments_`) và hoa hồng NCC đã nhận (`gt_nhan_`). */
export async function phieuCuaDon(tx: DbOrTx, donId: string) {
  const rows = await tx
    .select()
    .from(thanhToan)
    .where(and(eq(thanhToan.donHangId, donId), isNull(thanhToan.deletedAt)))
    .orderBy(asc(thanhToan.code));
  const ra = (r: (typeof rows)[number]) => ({ loai: r.loai, so_tien: so(r.soTien) });
  return {
    rows,
    da_thu: tinh_da_thu(
      rows.filter((r) => r.doiTuong === 'khach_hang' || r.doiTuong === null).map(ra),
    ),
    hh_da_nhan: tinh_da_thu(rows.filter((r) => r.khoanMuc === KHOAN_MUC_HOA_HONG_GT).map(ra)),
  };
}

/** `don_recalc_`: tổng đơn tính lại từ dòng và phiếu, theo trạng thái sau khi ghi `patch`. */
export async function tongDon(
  tx: DbOrTx,
  cur: DonHang,
  patch: Partial<typeof donHang.$inferInsert>,
) {
  const dong = await dongCuaDon(tx, cur.id);
  const phieu = await phieuCuaDon(tx, cur.id);
  const ngtCode = patch.ngtCode !== undefined ? patch.ngtCode : cur.ngtCode;
  const [ngt] = ngtCode
    ? await tx
        .select({ kieu: nguoiGioiThieu.hhgtKieu, muc: nguoiGioiThieu.hhgtMuc })
        .from(nguoiGioiThieu)
        .where(and(eq(nguoiGioiThieu.code, ngtCode), isNull(nguoiGioiThieu.deletedAt)))
    : [];
  const t = tinh_don({
    trang_thai: patch.trangThai !== undefined ? patch.trangThai : cur.trangThai,
    co_nguoi_gioi_thieu: !!ngtCode,
    ty_le_hh: so(patch.tyLeHh !== undefined ? patch.tyLeHh : cur.tyLeHh),
    hhngt_gt: so(patch.hhngtGt !== undefined ? patch.hhngtGt : cur.hhngtGt),
    hhngt_gt_tay: !!(patch.hhngtGtTay !== undefined ? patch.hhngtGtTay : cur.hhngtGtTay),
    hhgt_kieu: ngt?.kieu ?? null,
    hhgt_muc: ngt?.muc == null ? null : Number(ngt.muc),
    dong: dong.map((l) => ({
      ncc_thu: l.cachBan === 'gioi_thieu_ncc_thu',
      thanh_tien: so(l.thanhTien),
      tien_vat: so(l.tienVat),
      thanh_tien_nhap: so(l.thanhTienNhap),
      hhncc: so(l.hhncc),
      ncc_da_thu: !!l.nccDaThu,
    })),
    da_thu: phieu.da_thu,
    hh_da_nhan: phieu.hh_da_nhan,
  });
  return {
    tongTienHang: String(t.tong_tien_hang),
    tienVat: String(t.tien_vat),
    tongTien: String(t.tong_tien),
    tongGiaNhap: String(t.tong_gia_nhap),
    hoaHong: String(t.hoa_hong),
    hhngtGt: String(t.hhngt_gt),
    loiNhuan: String(t.loi_nhuan),
    daThu: String(t.da_thu),
    conLai: String(t.con_lai),
    trangThaiTt: t.trang_thai_tt,
    giaTriGt: String(t.gia_tri_gt),
    hoaHongNcc: String(t.hoa_hong_ncc),
    hhnccDaXn: String(t.hhncc_da_xn),
    hhnccDaNhan: String(t.hhncc_da_nhan),
    ttHoaHongNcc: t.tt_hoa_hong_ncc,
  };
}

/**
 * Ghi đầu đơn đã khóa cùng tổng tính lại, tăng version một lần và ghi nhật ký.
 * Chuyển sang Hủy thì thanh lý hợp đồng gắn đơn và ghi chú vào báo giá (`link_afterOrder_`).
 */
export async function capNhatDon(
  tx: DbOrTx,
  audit: AuditService,
  p: {
    actor: UserActor;
    cur: DonHang;
    patch?: Partial<typeof donHang.$inferInsert>;
    action: string;
    ctx: RequestContext;
  },
): Promise<DonHang> {
  const patch = p.patch ?? {};
  const tong = await tongDon(tx, p.cur, patch);
  const [row] = await tx
    .update(donHang)
    .set({
      ...patch,
      ...tong,
      version: p.cur.version + 1,
      updatedAt: new Date(),
      updatedBy: p.actor.id,
    })
    .where(eq(donHang.id, p.cur.id))
    .returning();
  await audit.record(
    {
      actor: p.actor,
      action: p.action,
      entity: 'sales.don_hang',
      entityId: p.cur.id,
      before: p.cur,
      after: row,
      ctx: p.ctx,
    },
    tx,
  );
  if (row!.trangThai === 'huy' && p.cur.trangThai !== 'huy') {
    await sauKhiHuy(tx, audit, p.actor, row!, p.ctx);
  }
  return row!;
}

async function sauKhiHuy(
  tx: DbOrTx,
  audit: AuditService,
  actor: UserActor,
  d: DonHang,
  ctx: RequestContext,
) {
  const ghi = `Đơn ${d.code} đã hủy ${ngay_viet_nam()}`;
  const noi = (cu: string | null) => [cu, ghi].filter(Boolean).join(' · ');
  const hd = await tx
    .select()
    .from(hopDong)
    .where(
      and(
        isNull(hopDong.deletedAt),
        or(eq(hopDong.donHangId, d.id), d.hopDongId ? eq(hopDong.id, d.hopDongId) : undefined),
      ),
    )
    .for('update');
  for (const h of hd) {
    if (h.trangThai === 'thanh_ly') continue;
    const [sau] = await tx
      .update(hopDong)
      .set({
        trangThai: 'thanh_ly',
        ngayThanhLy: ngay_viet_nam(),
        lyDoThanhLy: ghi,
        ghiChu: noi(h.ghiChu),
        version: h.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(hopDong.id, h.id))
      .returning();
    await audit.record(
      {
        actor,
        action: 'hop_dong.thanh_ly_theo_don',
        entity: 'sales.hop_dong',
        entityId: h.id,
        before: h,
        after: sau,
        ctx,
      },
      tx,
    );
  }
  if (d.baoGiaId) {
    const [bg] = await tx.select().from(baoGia).where(eq(baoGia.id, d.baoGiaId)).for('update');
    if (bg) {
      await tx
        .update(baoGia)
        .set({ ghiChu: noi(bg.ghiChu), version: bg.version + 1, updatedAt: new Date() })
        .where(eq(baoGia.id, bg.id));
    }
  }
}

/** `kh_kichHoat_`: khách "Hoàn thành dịch vụ" quay lại thì về "Đang hợp tác". */
export async function kichHoatKhach(
  tx: DbOrTx,
  audit: AuditService,
  actor: UserActor,
  khachHangId: string,
  lyDo: string,
  ctx: RequestContext,
): Promise<void> {
  const [k] = await tx.select().from(khachHang).where(eq(khachHang.id, khachHangId)).for('update');
  if (!k || k.trangThai !== 'hoan_thanh_dich_vu') return;
  const [sau] = await tx
    .update(khachHang)
    .set({
      trangThai: 'dang_hop_tac',
      ngayDoiTt: ngay_viet_nam(),
      lyDoTt: `Quay lại: ${lyDo}`.slice(0, 200),
      version: k.version + 1,
      updatedAt: new Date(),
      updatedBy: actor.id,
    })
    .where(eq(khachHang.id, k.id))
    .returning();
  await audit.record(
    {
      actor,
      action: 'khach_hang.kich_hoat_lai',
      entity: 'crm.khach_hang',
      entityId: k.id,
      before: { trang_thai: k.trangThai },
      after: { trang_thai: sau!.trangThai },
      ctx,
    },
    tx,
  );
}
