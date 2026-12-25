/**
 * Đọc DB cho báo cáo công việc và bàn giao; công thức ở `@dnl/domain` (`bao-cao-nv.ts`, `ban-giao.ts`).
 * Đọc đủ dòng của người đó, gồm cả lưu trữ (`db_allLT_`), không lọc theo phạm vi người xem: số liệu
 * là của người được báo cáo, quyền xem xét ở service.
 */
import {
  ngay_viet_nam,
  nhan_enum,
  thong_ke_ban_giao,
  thong_ke_nhan_vien,
  type DuLieuHoSoKhach,
  type SoLieuBanGiao,
  type SoLieuNhanVien,
} from '@dnl/domain';
import { and, asc, eq, inArray, isNull, notInArray, or, sql } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import {
  baoCao,
  chuKySo,
  congNo,
  congViec,
  hoSoChungTu,
  hopDong,
  khachHang,
  thanhToan,
  users,
} from '../db/schema/index.js';
import { suDungTheoKhach } from '../ho-so/hddt-du-lieu.js';

async function duLieuNhanVien(tx: DbOrTx, nv: string) {
  const viec = await tx
    .select({
      v: congViec,
      ma_kh: khachHang.code,
      ten_kh: khachHang.tenDn,
    })
    .from(congViec)
    .leftJoin(khachHang, eq(khachHang.id, congViec.khachHangId))
    .where(
      and(
        isNull(congViec.deletedAt),
        or(eq(congViec.nguoiThucHien, nv), sql`${nv}::uuid = any(${congViec.nguoiPhoiHop})`),
      ),
    )
    .orderBy(asc(congViec.code));
  const phieu = await tx
    .select({ b: baoCao, ma_kh: khachHang.code, ten_kh: khachHang.tenDn })
    .from(baoCao)
    .leftJoin(khachHang, eq(khachHang.id, baoCao.khachHangId))
    .where(and(isNull(baoCao.deletedAt), eq(baoCao.nguoiLap, nv)))
    .orderBy(asc(baoCao.code));
  const khach = await tx
    .select()
    .from(khachHang)
    .where(and(isNull(khachHang.deletedAt), eq(khachHang.nvPhuTrach, nv)))
    .orderBy(asc(khachHang.code));
  const khIds = khach.map((k) => k.id);
  const thu = await tx
    .select({
      ngay: thanhToan.ngayTt,
      so_tien: thanhToan.soTien,
      loai: thanhToan.loai,
      doi_tuong: thanhToan.doiTuong,
    })
    .from(thanhToan)
    .where(and(isNull(thanhToan.deletedAt), eq(thanhToan.nguoiThu, nv)));
  const no = khIds.length
    ? await tx
        .select({ khach: congNo.khachHangId, con_lai: congNo.conLai })
        .from(congNo)
        .where(and(isNull(congNo.deletedAt), inArray(congNo.khachHangId, khIds)))
    : [];
  const thieu = khIds.length
    ? await tx
        .select({ khach: hoSoChungTu.khachHangId, ky: hoSoChungTu.ky })
        .from(hoSoChungTu)
        .where(
          and(
            isNull(hoSoChungTu.deletedAt),
            inArray(hoSoChungTu.khachHangId, khIds),
            inArray(hoSoChungTu.trangThai, ['chua_nhan', 'thieu']),
          ),
        )
    : [];
  return {
    khach,
    no,
    thieu,
    duLieu: {
      viec: viec.map(({ v, ma_kh, ten_kh }) => ({
        ma: v.code,
        ma_kh,
        ten_kh,
        tieu_de: v.tieuDe,
        danh_muc: v.danhMuc,
        nguoi_thuc_hien: v.nguoiThucHien,
        nguoi_phoi_hop: v.nguoiPhoiHop ?? [],
        trang_thai: v.trangThai,
        tien_do: v.tienDo === null ? null : Number(v.tienDo),
        han_xu_ly: v.hanXuLy,
        ngay_tao: ngay_viet_nam(v.createdAt),
        ngay_hoan_thanh: v.ngayHoanThanh,
      })),
      phieu_bao_cao: phieu.map(({ b, ma_kh, ten_kh }) => ({
        ma: b.code,
        ma_kh,
        ten_kh,
        loai_bc: b.loaiBc,
        ky: b.ky,
        han_nop: b.hanNop,
        trang_thai: b.trangThai,
        ngay_lap: b.ngayLap,
        ngay_nop_cq: b.ngayNopCq,
        ngay_xac_nhan: b.ngayXacNhan,
        ngay_chap_nhan: b.ngayChapNhan,
      })),
      khach_trang_thai: khach.map((k) => k.trangThai),
      thu: thu.map((t) => ({ ...t, so_tien: Number(t.so_tien ?? 0) })),
      cong_no_con_lai: no.map((c) => Number(c.con_lai ?? 0)),
      chung_tu_thieu_ky: thieu.map((c) => c.ky),
    },
  };
}

export async function soLieuNhanVien(
  tx: DbOrTx,
  nv: string,
  tu: string,
  den: string,
): Promise<SoLieuNhanVien> {
  const { duLieu } = await duLieuNhanVien(tx, nv);
  return thong_ke_nhan_vien(nv, duLieu, tu, den, new Date().toISOString());
}

const cong = <T>(ds: readonly T[], khoa: (x: T) => string, gia: (x: T) => number) => {
  const m = new Map<string, number>();
  for (const x of ds) m.set(khoa(x), (m.get(khoa(x)) ?? 0) + gia(x));
  return m;
};

export async function soLieuBanGiao(
  tx: DbOrTx,
  nv: string,
  tu: string,
  den: string,
): Promise<SoLieuBanGiao> {
  const { duLieu, khach, no, thieu } = await duLieuNhanVien(tx, nv);
  const s = thong_ke_nhan_vien(nv, duLieu, tu, den, new Date().toISOString());
  const maKh = new Map(khach.map((k) => [k.id, k.code]));
  const khIds = khach.map((k) => k.id);
  const token = khIds.length
    ? await tx
        .select({ khach: chuKySo.khachHangId, giu: chuKySo.nguoiGiuToken })
        .from(chuKySo)
        .where(and(isNull(chuKySo.deletedAt), inArray(chuKySo.khachHangId, khIds)))
    : [];
  const lienQuan = await tx
    .select({
      v: congViec,
      ten_kh: khachHang.tenDn,
      ten_nguoi: users.hoTen,
    })
    .from(congViec)
    .leftJoin(khachHang, eq(khachHang.id, congViec.khachHangId))
    .leftJoin(users, eq(users.id, congViec.nguoiThucHien))
    .where(
      and(
        isNull(congViec.deletedAt),
        eq(congViec.luuTru, false),
        or(isNull(congViec.trangThai), notInArray(congViec.trangThai, ['hoan_thanh', 'huy'])),
        or(eq(congViec.nguoiGiamSat, nv), sql`${nv}::uuid = any(${congViec.nguoiPhoiHop})`),
      ),
    )
    .orderBy(asc(congViec.code));
  return thong_ke_ban_giao(nv, s, {
    khach: khach.map((k) => ({
      ma: k.code,
      ten: k.tenDn,
      mst: k.mst,
      tinh_trang: k.tinhTrang,
      trang_thai: k.trangThai,
      ky_ke_khai: k.kyKeKhaiThue,
    })),
    cong_no: cong(
      no.filter((c) => Number(c.con_lai ?? 0) > 0),
      (c) => maKh.get(c.khach)!,
      (c) => Number(c.con_lai),
    ),
    chung_tu_thieu: cong(
      thieu,
      (c) => maKh.get(c.khach)!,
      () => 1,
    ),
    token_vp: cong(
      token.filter((t) => !/khách/i.test(t.giu ?? '')),
      (t) => maKh.get(t.khach)!,
      () => 1,
    ),
    viec_lien_quan: lienQuan.map(({ v, ten_kh, ten_nguoi }) => ({
      ma: v.code,
      ten_kh,
      tieu_de: v.tieuDe,
      nguoi_giam_sat: v.nguoiGiamSat,
      ten_nguoi_thuc_hien: ten_nguoi,
      han_xu_ly: v.hanXuLy,
    })),
  });
}

export async function duLieuHoSoKhach(tx: DbOrTx, khachId: string): Promise<DuLieuHoSoKhach> {
  const [kh] = await tx.select().from(khachHang).where(eq(khachHang.id, khachId));
  const bc = await tx
    .select({ loai_bc: baoCao.loaiBc, ky: baoCao.ky })
    .from(baoCao)
    .where(
      and(
        isNull(baoCao.deletedAt),
        eq(baoCao.khachHangId, khachId),
        eq(baoCao.trangThai, 'hoan_tat'),
      ),
    );
  const ct = await tx
    .select({ loai: hoSoChungTu.loaiChungTu, ky: hoSoChungTu.ky })
    .from(hoSoChungTu)
    .where(
      and(
        isNull(hoSoChungTu.deletedAt),
        eq(hoSoChungTu.khachHangId, khachId),
        eq(hoSoChungTu.trangThai, 'da_nhan'),
      ),
    );
  const cks = await tx
    .select()
    .from(chuKySo)
    .where(and(isNull(chuKySo.deletedAt), eq(chuKySo.khachHangId, khachId)))
    .orderBy(asc(chuKySo.code));
  const hd = await tx
    .select()
    .from(hopDong)
    .where(and(isNull(hopDong.deletedAt), eq(hopDong.khachHangId, khachId)))
    .orderBy(asc(hopDong.code));
  const hddt = (await suDungTheoKhach(tx, [khachId])).get(khachId);
  return {
    giay_phep_kd: kh?.giayPhepKd ?? null,
    bao_cao: bc,
    chung_tu: ct,
    chu_ky_so: cks.map((c) => ({
      nha_cung_cap: c.nhaCungCap,
      so_serial: c.soSerial,
      den_ngay: c.denNgay,
      nguoi_giu_token: c.nguoiGiuToken,
    })),
    hop_dong: hd.map((h) => ({
      so_hd: h.soHd,
      ma: h.code,
      loai_hd: h.loaiHd ? (nhan_enum('LOAI_HD', h.loaiHd) ?? null) : null,
      tu_ngay: h.tuNgay,
      den_ngay: h.denNgay,
    })),
    goi_hddt: (hddt?.goi ?? [])
      .filter((g) => g.trangThai !== 'ngung_dung')
      .map((g) => ({
        nha_cung_cap: g.nhaCungCap,
        ky_hieu: g.kyHieu,
        so_luong: g.goiSoLuong,
        con_lai: hddt!.su_dung.theo_goi.get(g.id)!.con_lai ?? 0,
      })),
  };
}
