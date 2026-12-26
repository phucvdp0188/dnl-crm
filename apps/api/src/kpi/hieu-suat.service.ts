/** Màn Hiệu suất (`Workflow.js:perf_stats_`, menu 19). Tính ở `@dnl/domain` `hieu-suat.ts`; chỉ đọc. */
import { Inject, Injectable } from '@nestjs/common';
import {
  co_hieu_suat_bao_cao,
  khoang_hieu_suat,
  ngay_viet_nam,
  nhan_enum,
  tinh_hieu_suat,
  type DuLieuHieuSuat,
} from '@dnl/domain';
import { eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { can, type UserActor } from '../auth/actor.js';
import { ngay } from '../common/chung.js';
import { DB, type Db } from '../db/client.js';
import {
  baoCao,
  baoCaoLichSu,
  congViec,
  deXuat,
  hoaDonThang,
  khachHang,
} from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { khongThay, nguoiGoi, tomTatNguoi } from './chung.js';
import { napNguoi } from './du-lieu.js';

export const PerformanceQuery = z.object({
  ky: z.enum(['m0', 'm1', 'q0', 'q1', 'y0', 'y1', 'y3', 'y5', 'c']).optional(),
  tu: ngay.optional(),
  den: ngay.optional(),
  nhan_vien_id: z.uuid().optional(),
});

const ngayCua = (v: Date | null) => (v ? ngay_viet_nam(v) : null);

@Injectable()
export class HieuSuatService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
  ) {}

  async get(actor: UserActor, q: z.infer<typeof PerformanceQuery>) {
    const soNguoi = await napNguoi(this.db);
    const u = await nguoiGoi(this.scope, this.db, actor, soNguoi);
    const xem_nhom = u.la_admin || can(actor, 'HQ_XEM');
    let loc: string | undefined;
    if (q.nhan_vien_id) {
      loc = soNguoi.ma(q.nhan_vien_id) ?? undefined;
      const duoc = !!loc && (u.la_admin || loc === u.id || (xem_nhom && u.pham_vi.has(loc)));
      if (!duoc) throw khongThay();
    }
    const hom_nay = ngay_viet_nam();
    const ky = khoang_hieu_suat(q.ky, hom_nay, q.tu ?? undefined, q.den ?? undefined);
    const dl = await this.nap(soNguoi, hom_nay);
    const kq = tinh_hieu_suat(dl, { id: u.id, la_admin: u.la_admin, xem_nhom, pham_vi: u.pham_vi }, ky, loc); // prettier-ignore
    const nguoi = (ma: string) => {
      const n = soNguoi.theoMa.get(ma);
      return n ? tomTatNguoi(n) : null;
    };
    return {
      ...kq,
      nhan_vien: kq.nhan_vien.map((r) => ({
        nhan_vien: nguoi(r.nguoi)!,
        xong: r.xong,
        dung_han: r.dung_han,
        tre: r.tre,
        dang_mo: r.dang_mo,
        qua_han: r.qua_han,
        khach: r.khach,
        khach_pl: r.khach_pl,
        hoa_don: r.hoa_don,
        bc_tra_ve: r.bc_tra_ve,
        bc_xong: r.bc_xong,
        dx_cho: r.dx_cho,
        ty_le: r.ty_le,
        tg_tb: r.tg_tb,
      })),
      diem_tac: kq.diem_tac.map((d) => ({
        ...d,
        nhan_vien: d.loai === 'de_xuat' ? nguoi(d.khoa) : null,
      })),
      ds_nhan_vien: kq.ds_nhan_vien.map((x) => nguoi(x.id)!),
    };
  }

  private async nap(
    soNguoi: Awaited<ReturnType<typeof napNguoi>>,
    hom_nay: string,
  ): Promise<DuLieuHieuSuat> {
    const db = this.db;
    const khach = await db
      .select({
        id: khachHang.id,
        code: khachHang.code,
        trangThai: khachHang.trangThai,
        nvPhuTrach: khachHang.nvPhuTrach,
        nvPhapLy: khachHang.nvPhapLy,
      })
      .from(khachHang)
      .where(isNull(khachHang.deletedAt));
    const maKhach = new Map(khach.map((k) => [k.id, k.code]));
    const viecs = await db
      .select({
        id: congViec.id,
        code: congViec.code,
        nguoiThucHien: congViec.nguoiThucHien,
        danhMuc: congViec.danhMuc,
        trangThai: congViec.trangThai,
        han: congViec.hanXuLy,
        ngayHoanThanh: congViec.ngayHoanThanh,
        batDau: congViec.batDau,
        createdAt: congViec.createdAt,
        choViec: congViec.choViec,
      })
      .from(congViec)
      .where(isNull(congViec.deletedAt));
    const maViec = new Map(viecs.map((v) => [v.id, v.code]));
    const hd = await db.select().from(hoaDonThang).where(isNull(hoaDonThang.deletedAt));
    const bcs = await db
      .select({
        code: baoCao.code,
        nguoiLap: baoCao.nguoiLap,
        trangThai: baoCao.trangThai,
        loai: baoCao.loaiBc,
        ngayLap: baoCao.ngayLap,
      })
      .from(baoCao)
      .where(isNull(baoCao.deletedAt));
    const lichSu = await db
      .select({ maBc: baoCao.code, luc: baoCaoLichSu.luc, hanhDong: baoCaoLichSu.hanhDong })
      .from(baoCaoLichSu)
      .innerJoin(baoCao, eq(baoCao.id, baoCaoLichSu.baoCaoId))
      .where(isNull(baoCaoLichSu.deletedAt));
    const dxs = await db.select().from(deXuat).where(isNull(deXuat.deletedAt));

    return {
      hom_nay,
      nguoi: soNguoi.ds,
      viec: viecs.map((v) => ({
        code: v.code,
        nguoi_thuc_hien: soNguoi.ma(v.nguoiThucHien),
        danh_muc: v.danhMuc,
        trang_thai: v.trangThai ?? '',
        han: v.han,
        ngay_hoan_thanh: v.ngayHoanThanh,
        bat_dau: v.batDau,
        ngay_tao: ngayCua(v.createdAt),
        cho_viec: (v.choViec ?? []).flatMap((id) => maViec.get(id) ?? []),
      })),
      khach: khach.map((k) => ({
        trang_thai: k.trangThai,
        ma_kh: k.code,
        nv_phu_trach: soNguoi.ma(k.nvPhuTrach),
        nv_phap_ly: soNguoi.ma(k.nvPhapLy),
      })),
      hoa_don: hd.map((h) => ({
        ma_kh: maKhach.get(h.khachHangId) ?? '',
        ky: h.ky,
        so_vao: h.soHdDauVao,
        so_ra: h.soHdDauRa,
      })),
      bao_cao: bcs.map((b) => ({
        code: b.code,
        nguoi_lap: soNguoi.ma(b.nguoiLap),
        trang_thai: b.trangThai ?? '',
        loai: b.loai ?? '',
        ngay_lap: b.ngayLap,
      })),
      lich_su: lichSu.map((h) => ({
        ma_bc: h.maBc,
        luc: ngayCua(h.luc) ?? '',
        ...co_hieu_suat_bao_cao(nhan_enum('HANH_DONG_BC', h.hanhDong) ?? h.hanhDong),
      })),
      de_xuat: dxs.map((d) => ({
        code: d.code,
        ten_loai: d.tenLoai,
        nguoi_tao: soNguoi.ma(d.nguoiTao) ?? '',
        nguoi_duyet: d.nguoiDuyet.flatMap((id) => soNguoi.ma(id) ?? []),
        cho_duyet: d.trangThai === 'cho_duyet',
        moc: [
          ngayCua(d.ngayGui ?? d.createdAt),
          ...d.buoc.flatMap((b) => [b.at, ...(b.fw ?? []).map((f) => f.at)]),
        ].flatMap((x) => (x ? [x] : [])),
      })),
    };
  }
}
