/**
 * Theo dõi nhập liệu PMKT: Tháng, Năm, Nhân viên, lịch sử một (khách, tháng) (`BangViec.js:pm_month_`,
 * `pm_year_`, `pm_staffTab_`, `pm_lockHist_`, bản 3.16.26, chưa đối chiếu 3.16.28/29). Quy tắc ở
 * `@dnl/domain` `pmkt.ts`. Chỉ đọc: gửi duyệt ở `/v1/tasks`, khóa sổ ở `/v1/period-locks`.
 */
import {
  bao_cao_cuoi_nam,
  ket_xuat_nam,
  ky_nhap_lieu_mac_dinh,
  ngay_viet_nam,
  o_pmkt,
  tai_khoan_doi_chieu,
  tong_nam,
  tong_nhan_vien,
  uu_tien_o,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lt, lte, notInArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { can, type UserActor } from '../auth/actor.js';
import { gioVn } from '../bang-viec/du-lieu-thang.js';
import { notFound, tenNguoiDung } from '../common/chung.js';
import { DB, type Db } from '../db/client.js';
import {
  baoCao,
  congViec,
  congViecChecklist,
  hoaDonThang,
  hoSoChungTu,
  khachHang,
  khoaSoNhatKy,
  lanNhanChungTu,
  lanNhanChungTuMuc,
  pmktThongTin,
} from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import {
  banGhiKhoa,
  khachKeToan,
  khachTrongPham,
  khoaO,
  khoaTheoO,
  lichSuDuyet,
  viecNhapLieu,
  viecPmkt,
  type KhoaRow,
  type ViecRow,
} from './pmkt-du-lieu.js';

const ky = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const MonthlyQuery = z.object({ ky: ky.optional(), nv: z.uuid().optional() });
export const YearlyQuery = z.object({
  nam: z.coerce.number().int().min(2000).max(2100).optional(),
  nv: z.uuid().optional(),
});
export const StaffQuery = z.object({ ky: ky.optional() });
export const HistoryQuery = z.object({ khach_hang_id: z.uuid(), ky });

/** Ô một (khách, tháng), cùng một hình ở tab Tháng và Năm. */
function oThang(v: ViecRow | undefined, k: KhoaRow | undefined, homNay: string) {
  const viec = v ? viecPmkt(v) : null;
  const tt = o_pmkt(viec, banGhiKhoa(k), homNay);
  return {
    viec,
    tt,
    ra: {
      st: tt.st,
      ngay: tt.ngay || null,
      tre: tt.gui_tre,
      cho_khoa: tt.cho_khoa,
      cho_khoa_qua: tt.cho_khoa_qua,
      han: v?.hanXuLy ?? null,
      so_lan_tra_lai: v?.soLanTraLai ?? 0,
      viec_id: v?.id ?? null,
      ma_viec: v?.code ?? null,
      trang_thai_viec: v?.trangThai ?? null,
    },
  };
}

@Injectable()
export class AccountingEntryService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
  ) {}

  private async hoaDon(khIds: readonly string[], k: string) {
    const ds = khIds.length
      ? await this.db
          .select()
          .from(hoaDonThang)
          .where(
            and(
              inArray(hoaDonThang.khachHangId, [...khIds]),
              eq(hoaDonThang.ky, k),
              isNull(hoaDonThang.deletedAt),
            ),
          )
      : [];
    return new Map(ds.map((h) => [h.khachHangId, h]));
  }

  private async checklist(viecIds: readonly string[]) {
    const ds = viecIds.length
      ? await this.db
          .select()
          .from(congViecChecklist)
          .where(inArray(congViecChecklist.congViecId, [...viecIds]))
          .orderBy(asc(congViecChecklist.stt))
      : [];
    return (id: string) => ds.filter((c) => c.congViecId === id);
  }

  async monthly(actor: UserActor, q: z.infer<typeof MonthlyQuery>) {
    const homNay = ngay_viet_nam();
    const k = q.ky ?? ky_nhap_lieu_mac_dinh(homNay);
    const { khach, viec } = await khachKeToan(this.db, this.scope, actor, [k], q.nv);
    const ids = khach.map((x) => x.id);
    const khoa = await khoaTheoO(this.db, ids, [k]);
    const hd = await this.hoaDon(ids, k);
    const ck = await this.checklist([...viec.values()].map((v) => v.id));
    const chungTu = ids.length
      ? await this.db
          .select()
          .from(hoSoChungTu)
          .where(
            and(
              inArray(hoSoChungTu.khachHangId, ids),
              eq(hoSoChungTu.ky, k),
              isNull(hoSoChungTu.deletedAt),
            ),
          )
          .orderBy(asc(hoSoChungTu.code))
      : [];
    const pm = ids.length
      ? await this.db
          .select()
          .from(pmktThongTin)
          .where(and(inArray(pmktThongTin.khachHangId, ids), isNull(pmktThongTin.deletedAt)))
      : [];
    const ten = await tenNguoiDung(this.db, [
      ...khach.map((x) => x.nv_phu_trach),
      ...[...viec.values()].map((v) => v.nguoiThucHien),
      ...[...khoa.values()].map((x) => x.nguoiKhoa),
    ]);
    const duocKhoa = can(actor, 'BV_KHOASO');
    const duocMo = can(actor, 'BV_MOKHOA');

    const rows = khach.map((kh) => {
      const v = viec.get(khoaO(kh.id, k));
      const l = khoa.get(khoaO(kh.id, k));
      const { tt, ra } = oThang(v, l, homNay);
      const ct = chungTu.filter((c) => c.khachHangId === kh.id);
      const du = ct.filter((c) => c.trangThai === 'da_nhan' || c.trangThai === 'khong_phat_sinh');
      const h = hd.get(kh.id);
      const buoc = v ? ck(v.id) : [];
      const info = pm.find((p) => p.khachHangId === kh.id);
      const tk = info
        ? tai_khoan_doi_chieu((info.taiKhoan ?? []).join(','), (info.tkDoiChieu ?? []).join(','))
        : [];
      const tick = (v?.doiChieuTk ?? {}) as Record<string, { x?: unknown } | undefined>;
      const nv = v ? v.nguoiThucHien : kh.nv_phu_trach;
      return {
        uu_tien: uu_tien_o(tt),
        dong: {
          khach_hang_id: kh.id,
          ma_khach_hang: kh.code,
          ten_khach_hang: kh.ten,
          mst: kh.mst,
          nhan_vien: nv,
          ten_nhan_vien: ten(nv),
          o: ra,
          chung_tu: {
            da_nhan: du.length,
            tong: ct.length,
            thieu: ct.filter((c) => !du.includes(c)).map((c) => c.loaiChungTu),
          },
          hoa_don: h ? { dau_vao: h.soHdDauVao, dau_ra: h.soHdDauRa } : null,
          tien_do: { xong: buoc.filter((b) => b.xong).length, tong: buoc.length },
          doi_chieu: tk.length
            ? { xong: tk.filter((t) => !!tick[t]?.x).length, tong: tk.length }
            : null,
          ngay_gui_duyet: v?.ngayGuiDuyet
            ? gioVn(v.ngayGuiDuyet.toISOString())!.slice(0, 10)
            : null,
          khoa:
            tt.st === 'khoa' ? { ngay: tt.ngay || null, ten_nguoi_khoa: ten(l!.nguoiKhoa) } : null,
          ly_do_mo: l?.lyDoMo ?? null,
          duoc_khoa: duocKhoa && (tt.cho_khoa || (!v && tt.st !== 'khoa')),
          duoc_mo: duocMo && tt.st === 'khoa',
        },
      };
    });
    // Cần xử lý lên đầu; cùng mức thì giữ thứ tự tên.
    rows.sort((a, b) => a.uu_tien - b.uu_tien);
    return { ky: k, hom_nay: homNay, rows: rows.map((r) => r.dong) };
  }

  async yearly(actor: UserActor, q: z.infer<typeof YearlyQuery>) {
    const homNay = ngay_viet_nam();
    const nam = q.nam ?? Number(homNay.slice(0, 4));
    const kys = Array.from({ length: 12 }, (_, i) => `${nam}-${String(i + 1).padStart(2, '0')}`);
    const { khach, viec } = await khachKeToan(this.db, this.scope, actor, kys, q.nv);
    const ids = khach.map((x) => x.id);
    const khoa = await khoaTheoO(this.db, ids, kys);
    const thang12 = kys[11]!;
    const ck = await this.checklist(ids.flatMap((id) => viec.get(khoaO(id, thang12))?.id ?? []));
    const phieu = ids.length
      ? await this.db
          .select()
          .from(baoCao)
          .where(
            and(
              inArray(baoCao.khachHangId, ids),
              sql`left(${baoCao.ky}, 4) = ${String(nam)}`,
              isNull(baoCao.deletedAt),
            ),
          )
          .orderBy(asc(baoCao.code))
      : [];
    const ten = await tenNguoiDung(
      this.db,
      khach.map((x) => x.nv_phu_trach),
    );

    const rows = khach.map((kh) => {
      const thang = kys.map((k) => ({
        ky: k,
        ...oThang(viec.get(khoaO(kh.id, k)), khoa.get(khoaO(kh.id, k)), homNay),
      }));
      const cuoi = viec.get(khoaO(kh.id, thang12));
      const kx = ket_xuat_nam(
        cuoi
          ? {
              han: cuoi.hanXuLy,
              checklist: ck(cuoi.id).map((c) => ({ noi_dung: c.noiDung, xong: c.xong })),
            }
          : null,
        homNay,
      );
      const cuaKh = phieu
        .filter((p) => p.khachHangId === kh.id)
        .map((p) => ({
          id: p.id,
          loai_bc: p.loaiBc,
          trang_thai: p.trangThai,
          han_nop: p.hanNop,
          ngay_nop_cq: p.ngayNopCq,
        }));
      return {
        khach_hang_id: kh.id,
        ma_khach_hang: kh.code,
        ten_khach_hang: kh.ten,
        nv_phu_trach: kh.nv_phu_trach,
        ten_nv_phu_trach: ten(kh.nv_phu_trach),
        thang: thang.map((t) => ({ ky: t.ky, ...t.ra })),
        tong: tong_nam(
          thang.map((t) => ({ viec: t.viec, o: t.tt })),
          homNay,
        ),
        khoa_den: thang.findLast((t) => t.tt.st === 'khoa')?.ky ?? null,
        cuoi_nam: {
          ket_xuat: kx ? { st: kx, viec_id: cuoi!.id } : null,
          bctc: bao_cao_cuoi_nam(cuaKh, 'bctc', homNay),
          tndn: bao_cao_cuoi_nam(cuaKh, 'tndn', homNay),
          tncn: bao_cao_cuoi_nam(cuaKh, 'tncn', homNay),
        },
      };
    });
    return { nam, hom_nay: homNay, rows };
  }

  async staff(actor: UserActor, q: z.infer<typeof StaffQuery>) {
    const homNay = ngay_viet_nam();
    const k = q.ky ?? ky_nhap_lieu_mac_dinh(homNay);
    const { khach, viec } = await khachKeToan(this.db, this.scope, actor, [k]);
    const ids = khach.map((x) => x.id);
    const khoa = await khoaTheoO(this.db, ids, [k]);
    const hd = await this.hoaDon(ids, k);
    const dong = khach.map((kh) => {
      const c = oThang(viec.get(khoaO(kh.id, k)), khoa.get(khoaO(kh.id, k)), homNay);
      const h = hd.get(kh.id);
      return {
        nv_phu_trach: kh.nv_phu_trach,
        viec: c.viec,
        o: c.tt,
        so_hoa_don: h ? h.soHdDauVao + h.soHdDauRa : 0,
      };
    });
    // Tồn: việc quá hạn chưa xong của các tháng đến hết tháng đang xem, tháng chưa khóa.
    const tre = await viecNhapLieu(
      this.db,
      ids,
      and(
        lte(congViec.ky, k),
        lt(congViec.hanXuLy, homNay),
        notInArray(congViec.trangThai, ['hoan_thanh', 'huy']),
      )!,
    );
    const khoaTre = await khoaTheoO(this.db, ids, [
      ...new Set([...tre.values()].map((v) => v.ky!)),
    ]);
    const ton = [...tre].flatMap(([o, v]) =>
      v.nguoiThucHien && khoaTre.get(o)?.trangThai !== 'da_khoa' ? [v.nguoiThucHien] : [],
    );
    const tong = tong_nhan_vien(dong, ton);
    const ten = await tenNguoiDung(
      this.db,
      tong.map((t) => t.nhan_vien),
    );
    return {
      ky: k,
      rows: tong
        .map((t) => ({ ...t, ten_nhan_vien: ten(t.nhan_vien) }))
        .sort((a, b) => (a.ten_nhan_vien ?? '').localeCompare(b.ten_nhan_vien ?? '', 'vi')),
    };
  }

  /** Gửi duyệt, xác nhận, trả lại, khóa, mở khóa và các lần nhận chứng từ, cũ trước. */
  async history(actor: UserActor, q: z.infer<typeof HistoryQuery>) {
    const [kh] = await khachTrongPham(
      this.db,
      this.scope,
      actor,
      eq(khachHang.id, q.khach_hang_id),
    );
    if (!kh) throw notFound('Không tìm thấy khách hàng hoặc bạn không có quyền.');
    const viec = (await viecNhapLieu(this.db, [kh.id], eq(congViec.ky, q.ky))).get(
      khoaO(kh.id, q.ky),
    );
    const khoa = (await khoaTheoO(this.db, [kh.id], [q.ky])).get(khoaO(kh.id, q.ky));
    const nhatKy = khoa
      ? await this.db
          .select()
          .from(khoaSoNhatKy)
          .where(eq(khoaSoNhatKy.khoaSoId, khoa.id))
          .orderBy(asc(khoaSoNhatKy.stt))
      : [];
    const lan = await this.db
      .select()
      .from(lanNhanChungTu)
      .where(
        and(
          eq(lanNhanChungTu.khachHangId, kh.id),
          eq(lanNhanChungTu.ky, q.ky),
          isNull(lanNhanChungTu.deletedAt),
        ),
      );
    const muc = lan.length
      ? await this.db
          .select()
          .from(lanNhanChungTuMuc)
          .where(
            inArray(
              lanNhanChungTuMuc.lanNhanId,
              lan.map((x) => x.id),
            ),
          )
          .orderBy(asc(lanNhanChungTuMuc.stt))
      : [];
    const su_kien = [
      // Khóa và mở lấy ở nhật ký khóa sổ, không lấy lại từ lịch sử của việc.
      ...lichSuDuyet(viec?.lichSuDuyet)
        .filter((e) => e.hd !== 'khoa' && e.hd !== 'mo')
        .map((e) => ({
          nguon: 'duyet' as const,
          hanh_dong: e.hd,
          luc: e.at,
          nguoi: e.u ?? null,
          ghi_chu: e.ly ?? null,
          lan_nhan_id: null as string | null,
        })),
      ...nhatKy.map((e) => ({
        nguon: 'khoa_so' as const,
        hanh_dong: e.hanhDong ?? '',
        luc: e.luc ? gioVn(e.luc.toISOString())! : '',
        nguoi: e.nguoi,
        ghi_chu: e.lyDo,
        lan_nhan_id: null as string | null,
      })),
      ...lan.map((x) => ({
        nguon: 'chung_tu' as const,
        hanh_dong: 'nhan',
        luc: gioVn(x.nhanLuc.toISOString())!,
        nguoi: x.nguoiNhan,
        ghi_chu: muc
          .filter((m) => m.lanNhanId === x.id)
          .map((m) => `${m.loaiChungTu}${m.trangThai === 'thieu' ? ' (còn thiếu)' : ''}`)
          .join(', '),
        lan_nhan_id: x.id as string | null,
      })),
    ].sort((a, b) => a.luc.localeCompare(b.luc));
    const ten = await tenNguoiDung(
      this.db,
      su_kien.map((e) => e.nguoi),
    );
    return {
      khach_hang_id: kh.id,
      ky: q.ky,
      su_kien: su_kien.map((e) => ({ ...e, ten_nguoi: ten(e.nguoi) })),
    };
  }
}
