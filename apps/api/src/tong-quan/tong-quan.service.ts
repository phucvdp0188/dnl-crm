/**
 * Tổng quan (menu 01, K10/S50): chỉ số theo phạm vi, mảng, trạng thái khách và kỳ.
 * Nguồn: `Business.js:dashboard_`, `dash_ketQua_`, `dash_loc_`, `dash_daCamKet_` (3.16.26, chưa đối chiếu 3.16.28/29).
 * Định nghĩa từng chỉ số: `docs/handover/S50.md`. Mọi truy vấn dùng đúng điều kiện phạm vi của API danh sách
 * tương ứng (`ScopeService`, `mang-sql`), không lọc trong bộ nhớ.
 */
import {
  canh_bao_cam_ket,
  cong_ngay,
  doc_so_ngay_hoan_thanh,
  de_xuat_hoan_thanh,
  phan_bo_doanh_thu,
  phan_tram_so_ky_truoc,
  tinh_trang_cks,
  type MangRieng,
  type NhomKhach,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { can, type UserActor } from '../auth/actor.js';
import { caiDatChu, ngayLe } from '../common/du-lieu.js';
import { locKhachTt } from '../common/khach-tt.js';
import { DB, type Db } from '../db/client.js';
import {
  baoCao,
  chuKySo,
  congNo,
  congViec,
  donHang,
  duAn,
  hopDong,
  hoSoChungTu,
  khachHang,
  noBaoHiem,
  noThue,
  thanhToan,
  users,
} from '../db/schema/index.js';
import { suDungTheoKhach } from '../ho-so/hddt-du-lieu.js';
import { mangCongNo, mangCongViec, mangDonHang, mangDuAn, mangHopDong } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { dungBoiCanh, type BoiCanh, type OverviewQueryT } from './bo-loc.js';
import { docKhachPhucVu, phanLoaiKhach } from './du-lieu-khach.js';
import { KhoiBoSungService } from './khoi-bo-sung.service.js';

const CON_MO = or(
  isNull(congViec.trangThai),
  notInArray(congViec.trangThai, ['hoan_thanh', 'huy']),
);

export interface TheChiSo {
  /** Số hiển thị: số dòng, hoặc số tiền (VND, chưa VAT trừ khi ghi khác) với thẻ tiền. */
  so: number;
  /** Số dòng của danh sách; có với thẻ tiền. */
  so_dong?: number;
  /** API danh sách mở ra từ thẻ; null khi chưa có danh sách riêng cho đúng thẻ này. */
  duong_dan: string | null;
  query: Record<string, string> | null;
  /** true: danh sách với `query` này có đúng `so_dong` (hoặc `so`) dòng với bộ lọc hiện tại. */
  khop_danh_sach: boolean;
}

const the = (
  so: number,
  duong_dan: string | null,
  query: Record<string, string> | null,
  khop: boolean,
  so_dong?: number,
): TheChiSo => ({
  so,
  ...(so_dong === undefined ? {} : { so_dong }),
  duong_dan,
  query,
  khop_danh_sach: duong_dan !== null && khop,
});

@Injectable()
export class TongQuanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly bs: KhoiBoSungService,
  ) {}

  /** Điều kiện mảng: mảng của người gọi và mảng chọn thêm ở bộ lọc (cả hai cùng áp). */
  private mang(b: BoiCanh, f: (m: MangRieng | null) => SQL | undefined): (SQL | undefined)[] {
    return [f(b.mangActor), b.mang && b.mang !== b.mangActor ? f(b.mang) : undefined];
  }

  /** Danh sách mở từ thẻ không biết bộ lọc mảng chọn thêm nên số có thể lệch. */
  private khopMang(b: BoiCanh): boolean {
    return !b.mang || b.mang === b.mangActor;
  }

  /** Tham số `nv`, `mang` của API danh sách (công nợ, hợp đồng, khách) để danh sách khớp số của thẻ. */
  private queryNvMang(b: BoiCanh): Record<string, string> {
    return { ...(b.who ? { nv: b.who } : {}), ...(b.mang ? { mang: b.mang } : {}) };
  }

  /** Khách của dòng: có người xem cụ thể thì theo khách của người đó, không thì chỉ theo trạng thái. */
  private khachDong(b: BoiCanh, col: SQL): SQL | undefined {
    return b.who ? sql`${col} in ${b.khTinh}` : locKhachTt(col, b.khachTt);
  }

  async lay(actor: UserActor, q: OverviewQueryT) {
    const b = await dungBoiCanh(this.scope, this.db, actor, q);
    const [viec, bc, cn, no, hd, hs, kq, kqTruoc, khachQL, ck, phi, tuoi, coHoi, tin, pm, dv, don] =
      await Promise.all([
        this.viec(b),
        this.baoCao(b),
        this.congNo(b),
        this.noThueBh(b),
        this.hopDongSapHet(b),
        this.canhBaoHoSo(b),
        this.ketQua(b, b.khoang.tu, b.khoang.den),
        this.ketQua(b, b.khoang.truoc_tu, b.khoang.truoc_den),
        this.khachQuanLy(b),
        this.duAnCamKet(b),
        this.bs.phiTheoKy(b),
        this.bs.tuoiNo(b),
        this.bs.coHoi(b),
        this.bs.tinChuaDoc(b),
        this.bs.pmkt(b),
        this.bs.dichVuCoHan(b),
        this.bs.donPhapLyChuaDuAn(b),
      ]);
    const tenNv = b.who
      ? ((await this.db.select({ ten: users.hoTen }).from(users).where(eq(users.id, b.who)))[0]
          ?.ten ?? null)
      : null;
    const so_voi_ky_truoc = {
      viec_xong: phan_tram_so_ky_truoc(kq.viec_xong, kqTruoc.viec_xong),
      viec_dung_han: phan_tram_so_ky_truoc(kq.viec_dung_han, kqTruoc.viec_dung_han),
      bc_nop: phan_tram_so_ky_truoc(kq.bc_nop, kqTruoc.bc_nop),
      bc_dung_han: phan_tram_so_ky_truoc(kq.bc_dung_han, kqTruoc.bc_dung_han),
      kh_moi: phan_tram_so_ky_truoc(kq.kh_moi, kqTruoc.kh_moi),
      tien_thu:
        kq.tien_thu === null ? null : phan_tram_so_ky_truoc(kq.tien_thu, kqTruoc.tien_thu ?? 0),
      don_moi: kq.don_moi === null ? null : phan_tram_so_ky_truoc(kq.don_moi, kqTruoc.don_moi ?? 0),
      gia_tri_don:
        kq.gia_tri_don === null
          ? null
          : phan_tram_so_ky_truoc(kq.gia_tri_don, kqTruoc.gia_tri_don ?? 0),
      doanh_thu:
        kq.doanh_thu === null ? null : phan_tram_so_ky_truoc(kq.doanh_thu, kqTruoc.doanh_thu ?? 0),
    };
    return {
      loc: {
        nv: b.who,
        ten_nv: tenNv,
        mang: b.mang,
        khach_tt: b.khachTt,
        ky: b.khoang.ky,
        tu: b.khoang.tu,
        den: b.khoang.den,
        truoc_tu: b.khoang.truoc_tu,
        truoc_den: b.khoang.truoc_den,
        hom_nay: b.homNay,
      },
      the: {
        ...viec.the,
        ...bc.the,
        ...cn,
        ...no,
        ...hd.the,
        ...hs.the,
        ...ck,
        ...tin,
        ...pm,
        ...dv,
        ...don,
      },
      bieu_do: { phi_theo_ky: phi, tuoi_no: tuoi, co_hoi_theo_giai_doan: coHoi },
      viec_gap: viec.gap,
      theo_nhan_vien: viec.theo_nv,
      canh_bao_ho_so: hs.canh_bao,
      hop_dong_sap_het_han: hd.dong,
      khach_quan_ly: khachQL,
      ket_qua: { ...kq, truoc: kqTruoc, so_voi_ky_truoc },
    };
  }

  /* ───────────────────────── Việc ───────────────────────── */

  private async viec(b: BoiCanh) {
    const a = b.actor;
    const dk = and(
      isNull(congViec.deletedAt),
      this.scope.taskCondition(a),
      ...this.mang(b, (m) => mangCongViec(m, a.id)),
      eq(congViec.luuTru, false),
      CON_MO,
      b.who ? eq(congViec.nguoiThucHien, b.who) : undefined,
      locKhachTt(congViec.khachHangId, b.khachTt),
    );
    const hn = b.homNay;
    const d1 = cong_ngay(hn, 1);
    const d7 = cong_ngay(hn, 7);
    const [t] = await this.db
      .select({
        qua_han: sql<number>`count(*) filter (where ${congViec.hanXuLy} < ${hn}::date)::int`,
        hom_nay: sql<number>`count(*) filter (where ${congViec.hanXuLy} = ${hn}::date)::int`,
        bay_ngay: sql<number>`count(*) filter (where ${congViec.hanXuLy} > ${hn}::date and ${congViec.hanXuLy} <= ${d7}::date)::int`,
      })
      .from(congViec)
      .where(dk);
    const gap = await this.db
      .select({
        id: congViec.id,
        code: congViec.code,
        tieu_de: congViec.tieuDe,
        han_xu_ly: congViec.hanXuLy,
        trang_thai: congViec.trangThai,
        khach_hang_id: congViec.khachHangId,
        ten_khach_hang: khachHang.tenDn,
        nguoi_thuc_hien: congViec.nguoiThucHien,
        ten_nguoi_thuc_hien: users.hoTen,
      })
      .from(congViec)
      .leftJoin(khachHang, eq(khachHang.id, congViec.khachHangId))
      .leftJoin(users, eq(users.id, congViec.nguoiThucHien))
      .where(and(dk, lte(congViec.hanXuLy, d7)))
      .orderBy(asc(congViec.hanXuLy), asc(congViec.code))
      .limit(15);
    const theoNv =
      a.phamVi === 'ban_than'
        ? []
        : await this.db
            .select({
              nguoi_dung_id: congViec.nguoiThucHien,
              ho_ten: users.hoTen,
              mo: count(),
              qua_han: sql<number>`count(*) filter (where ${congViec.hanXuLy} < ${hn}::date)::int`,
            })
            .from(congViec)
            .leftJoin(users, eq(users.id, congViec.nguoiThucHien))
            .where(dk)
            .groupBy(congViec.nguoiThucHien, users.hoTen)
            .orderBy(sql`2 desc`);
    const base: Record<string, string> = { khach_tt: b.khachTt };
    if (b.who) base.nguoi_thuc_hien = b.who;
    const k = this.khopMang(b);
    return {
      the: {
        viec_qua_han: the(t!.qua_han, '/v1/tasks', { ...base, mo: 'true', qua_han: 'true' }, k),
        viec_hom_nay: the(t!.hom_nay, '/v1/tasks', { ...base, han_tu: hn, han_den: hn }, k),
        viec_7_ngay: the(t!.bay_ngay, '/v1/tasks', { ...base, han_tu: d1, han_den: d7 }, k),
      },
      gap: gap.map((g) => ({ ...g, qua_han: !!g.han_xu_ly && g.han_xu_ly < hn })),
      theo_nv: theoNv.map((r) => ({ ...r, mo: Number(r.mo) })),
    };
  }

  /* ───────────────────────── Dự án trễ cam kết ───────────────────────── */

  /** `dash_daCamKet_`: dự án mở có hạn cam kết với khách đã quá hạn, hoặc còn ≤ 3 ngày làm việc. */
  private async duAnCamKet(b: BoiCanh): Promise<Record<string, TheChiSo>> {
    const a = b.actor;
    if (!can(a, 'DA_XEM')) return {};
    const rows = await this.db
      .select({ han: duAn.hanCamKet, tt: duAn.trangThai })
      .from(duAn)
      .where(
        and(
          isNull(duAn.deletedAt),
          this.scope.projectCondition(a),
          ...this.mang(b, (m) => mangDuAn(m, a.id)),
          sql`${duAn.hanCamKet} is not null`,
          this.khachDong(b, sql`${duAn.khachHangId}`),
        ),
      );
    const le = await ngayLe(this.db);
    let tre = 0;
    let sap = 0;
    for (const r of rows) {
      const c = canh_bao_cam_ket({
        han_cam_ket: r.han,
        trang_thai: r.tt,
        hom_nay: b.homNay,
        ngay_le: le,
      });
      if (c.tre_cam_ket) tre++;
      else if (c.sap_cam_ket) sap++;
    }
    return {
      du_an_tre_cam_ket: the(tre, null, null, false),
      du_an_sap_cam_ket: the(sap, null, null, false),
    };
  }

  /* ───────────────────────── Báo cáo ───────────────────────── */

  private async baoCao(b: BoiCanh) {
    const a = b.actor;
    const out: Record<string, TheChiSo> = {};
    const d1 = can(a, 'BC_DUYET1');
    const d2 = can(a, 'BC_DUYET2');
    const xn = can(a, 'BC_XACNHAN');
    if (!(can(a, 'BC_LAP') || d1 || d2 || xn)) return { the: out };
    const dk = and(
      isNull(baoCao.deletedAt),
      this.scope.khachCondition(a, sql`${baoCao.khachHangId}`),
      eq(baoCao.luuTru, false),
      locKhachTt(baoCao.khachHangId, b.khachTt),
    );
    const khongPhaiCuaToi = sql`${baoCao.nguoiLap} is distinct from ${a.id}::uuid`;
    const cuaNguoi = b.who ? sql`${baoCao.nguoiLap} = ${b.who}::uuid` : sql`true`;
    const hnTruoc = cong_ngay(b.homNay, -1);
    const dem = (tt: string, them: SQL) =>
      sql<number>`count(*) filter (where ${baoCao.trangThai} = ${tt} and ${them})::int`;
    const [r] = await this.db
      .select({
        cho_tn: dem('cho_tn_duyet', khongPhaiCuaToi),
        cho_gd: dem('cho_gd_duyet', khongPhaiCuaToi),
        cho_xn: dem('cho_ql_xac_nhan', khongPhaiCuaToi),
        tra_ve: dem('tra_ve', cuaNguoi),
        cho_kh: dem('cho_kh_duyet', cuaNguoi),
        cho_cn: dem('da_nop_cho_chap_nhan', cuaNguoi),
        cho_cn_tre: dem(
          'da_nop_cho_chap_nhan',
          sql`${cuaNguoi} and ${baoCao.ngayNopCq} <= ${hnTruoc}::date`,
        ),
      })
      .from(baoCao)
      .where(dk);
    const base: Record<string, string> = { khach_tt: b.khachTt };
    if (b.who) base.nguoi_lap = b.who;
    const choToi = (d1 ? r!.cho_tn : 0) + (d2 ? r!.cho_gd : 0) + (xn ? r!.cho_xn : 0);
    out.bc_cho_toi_duyet = the(choToi, null, null, false);
    out.bc_tra_ve = the(r!.tra_ve, '/v1/reports', { ...base, trang_thai: 'tra_ve' }, true);
    out.bc_cho_khach = the(r!.cho_kh, '/v1/reports', { ...base, trang_thai: 'cho_kh_duyet' }, true);
    out.bc_cho_chap_nhan = the(
      r!.cho_cn,
      '/v1/reports',
      { ...base, trang_thai: 'da_nop_cho_chap_nhan' },
      true,
    );
    out.bc_cho_chap_nhan_tre = the(r!.cho_cn_tre, null, null, false);
    if (xn) {
      out.bc_cho_xac_nhan = the(
        r!.cho_xn,
        '/v1/reports',
        { khach_tt: b.khachTt, trang_thai: 'cho_ql_xac_nhan' },
        r!.cho_xn === r!.cho_xn,
      );
    }
    return { the: out };
  }

  /* ───────────────────────── Công nợ, nợ thuế/BH ───────────────────────── */

  private async congNo(b: BoiCanh): Promise<Record<string, TheChiSo>> {
    const a = b.actor;
    if (!can(a, 'CN_XEM')) return {};
    const dk = and(
      isNull(congNo.deletedAt),
      this.scope.khachCondition(a, sql`fin.cong_no.khach_hang_id`),
      ...this.mang(b, mangCongNo),
      eq(congNo.luuTru, false),
      this.khachDong(b, sql`${congNo.khachHangId}`),
    );
    const hn = b.homNay;
    const [r] = await this.db
      .select({
        so_dong: sql<number>`count(*) filter (where ${congNo.conLai} > 0)::int`,
        tien: sql<string>`coalesce(sum(${congNo.conLai}) filter (where ${congNo.conLai} > 0), 0)`,
        qh_dong: sql<number>`count(*) filter (where ${congNo.conLai} > 0 and ${congNo.hanTt} < ${hn}::date)::int`,
        qh_tien: sql<string>`coalesce(sum(${congNo.conLai}) filter (where ${congNo.conLai} > 0 and ${congNo.hanTt} < ${hn}::date), 0)`,
        cho: sql<number>`count(*) filter (where ${congNo.trangThai} = 'cho_so_lieu')::int`,
      })
      .from(congNo)
      .where(dk);
    const khop = true;
    const base = { khach_tt: b.khachTt, ...this.queryNvMang(b) };
    return {
      cong_no_con_lai: the(
        Number(r!.tien),
        '/v1/receivables',
        { ...base, con_no: 'true' },
        khop,
        r!.so_dong,
      ),
      cong_no_qua_han: the(
        Number(r!.qh_tien),
        '/v1/receivables',
        { ...base, qua_han: 'true' },
        khop,
        r!.qh_dong,
      ),
      cong_no_cho_so_lieu: the(
        r!.cho,
        '/v1/receivables',
        { ...base, trang_thai: 'cho_so_lieu' },
        khop,
        r!.cho,
      ),
    };
  }

  /** Nợ thuế, nợ BHXH/KPCĐ thuộc mảng Kế toán: tài khoản và bộ lọc Pháp lý không có. */
  private async noThueBh(b: BoiCanh): Promise<Record<string, TheChiSo>> {
    const a = b.actor;
    if (!can(a, 'KH_XEM') || b.mangActor === 'phap_ly' || b.mang === 'phap_ly') return {};
    const [t] = await this.db
      .select({
        so: count(),
        tien: sql<string>`coalesce(sum(${noThue.conNo}), 0)`,
      })
      .from(noThue)
      .where(
        and(
          isNull(noThue.deletedAt),
          this.scope.khachCondition(a, sql`fin.no_thue.khach_hang_id`),
          sql`${noThue.conNo} > 0`,
          sql`${noThue.khachHangId} in ${b.khTinh}`,
        ),
      );
    const [h] = await this.db
      .select({
        so: count(),
        tien: sql<string>`coalesce(sum(${noBaoHiem.conNo}), 0)`,
      })
      .from(noBaoHiem)
      .where(
        and(
          isNull(noBaoHiem.deletedAt),
          this.scope.khachCondition(a, sql`fin.no_bao_hiem.khach_hang_id`),
          sql`${noBaoHiem.conNo} > 0`,
          sql`${noBaoHiem.khachHangId} in ${b.khTinh}`,
        ),
      );
    return {
      no_thue: the(Number(t!.tien), '/v1/tax-debts', null, false, Number(t!.so)),
      no_bao_hiem: the(Number(h!.tien), '/v1/insurance-debts', null, false, Number(h!.so)),
    };
  }

  /* ───────────────────────── Hợp đồng sắp hết hạn ───────────────────────── */

  private async hopDongSapHet(b: BoiCanh) {
    const a = b.actor;
    if (!can(a, 'HD_XEM')) return { the: {} as Record<string, TheChiSo>, dong: [] };
    const dk = and(
      isNull(hopDong.deletedAt),
      this.scope.khachCondition(a, sql`sales.hop_dong.khach_hang_id`),
      ...this.mang(b, mangHopDong),
      eq(hopDong.trangThai, 'sap_het_han'),
      this.khachDong(b, sql`${hopDong.khachHangId}`),
    );
    const [r] = await this.db.select({ so: count() }).from(hopDong).where(dk);
    const dong = await this.db
      .select({
        id: hopDong.id,
        code: hopDong.code,
        so_hd: hopDong.soHd,
        den_ngay: hopDong.denNgay,
        khach_hang_id: hopDong.khachHangId,
        ten_khach_hang: khachHang.tenDn,
      })
      .from(hopDong)
      .leftJoin(khachHang, eq(khachHang.id, hopDong.khachHangId))
      .where(dk)
      .orderBy(asc(hopDong.denNgay), asc(hopDong.code))
      .limit(10);
    return {
      the: {
        hd_sap_het_han: the(
          Number(r!.so),
          '/v1/contracts',
          { trang_thai: 'sap_het_han', khach_tt: b.khachTt, ...this.queryNvMang(b) },
          true,
        ),
      } as Record<string, TheChiSo>,
      dong,
    };
  }

  /* ───────────────────────── Cảnh báo hồ sơ khách ───────────────────────── */

  private async canhBaoHoSo(b: BoiCanh) {
    const a = b.actor;
    const the_: Record<string, TheChiSo> = {};
    const canhBao: Record<string, { so: number; dong: Array<Record<string, unknown>> }> = {};
    if (!can(a, 'KH_XEM')) return { the: the_, canh_bao: canhBao };
    const hn = b.homNay;
    const ten = async (ids: string[]) =>
      new Map(
        (ids.length
          ? await this.db
              .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
              .from(khachHang)
              .where(inArray(khachHang.id, ids))
          : []
        ).map((k) => [k.id, k]),
      );

    // Chữ ký số: sắp hết hạn / hết hạn (tinh_trang_cks), bỏ bản đã thay, đã ngừng.
    const cks = await this.db
      .select({
        id: chuKySo.id,
        code: chuKySo.code,
        khach: chuKySo.khachHangId,
        sd: chuKySo.trangThaiSd,
        den: chuKySo.denNgay,
        ten_tren: chuKySo.tenTrenCks,
      })
      .from(chuKySo)
      .where(
        and(
          isNull(chuKySo.deletedAt),
          this.scope.khachCondition(a, sql`crm.chu_ky_so.khach_hang_id`),
          sql`${chuKySo.khachHangId} in ${b.khTinh}`,
          sql`${chuKySo.denNgay} is not null`,
        ),
      )
      .orderBy(asc(chuKySo.denNgay));
    const cksTt = cks.map((c) => ({ ...c, tt: tinh_trang_cks(c.sd, c.den, hn) }));
    const cksSap = cksTt.filter((c) => c.tt === 'sap_het_han');
    const cksHet = cksTt.filter((c) => c.tt === 'het_han');

    // Hóa đơn điện tử: mức theo số còn lại của các gói đang dùng.
    const idsGoi = (
      await this.db.execute<{
        id: string;
      }>(sql`select distinct khach_hang_id as id from crm.goi_hddt
        where deleted_at is null and khach_hang_id in ${b.khTinh}`)
    ).rows.map((r) => r.id);
    const hd = await suDungTheoKhach(this.db, idsGoi);
    const hdMuc = [...hd.entries()]
      .filter(([, v]) => v.su_dung.muc && v.su_dung.muc !== 'con_du')
      .map(([khach, v]) => ({ khach, muc: v.su_dung.muc!, con_lai: v.su_dung.tong_con_lai ?? 0 }))
      .sort((x, y) => x.con_lai - y.con_lai);
    const hdSap = hdMuc.filter((h) => h.muc !== 'het_so');
    const hdHet = hdMuc.filter((h) => h.muc === 'het_so');
    const hdDuoi10 = hdMuc.filter((h) => h.muc === 'duoi_10');

    // Chứng từ chưa nhận hoặc thiếu (mảng Pháp lý không có hồ sơ chứng từ).
    const khongChungTu = b.mangActor === 'phap_ly' || b.mang === 'phap_ly';
    const chungTu = khongChungTu
      ? { so: 0, dong: [] as Array<Record<string, unknown>> }
      : await this.chungTuThieu(b);

    const ids = [
      ...cksSap.slice(0, 10).map((c) => c.khach),
      ...cksHet.slice(0, 10).map((c) => c.khach),
      ...hdMuc.slice(0, 10).map((h) => h.khach),
      ...chungTu.dong.map((d) => d.khach_hang_id as string),
    ];
    const kh = await ten([...new Set(ids)]);
    const nhan = (id: string) => ({
      khach_hang_id: id,
      ma_khach_hang: kh.get(id)?.code ?? null,
      ten_khach_hang: kh.get(id)?.ten ?? null,
    });
    canhBao.hddt = {
      so: hdMuc.length,
      dong: hdMuc.slice(0, 10).map((h) => ({ ...nhan(h.khach), muc: h.muc, con_lai: h.con_lai })),
    };
    canhBao.chu_ky_so_sap_het = {
      so: cksSap.length,
      dong: cksSap.slice(0, 10).map((c) => ({
        ...nhan(c.khach),
        id: c.id,
        code: c.code,
        den_ngay: c.den,
        ten_tren_cks: c.ten_tren,
      })),
    };
    canhBao.chu_ky_so_het_han = {
      so: cksHet.length,
      dong: cksHet.slice(0, 10).map((c) => ({
        ...nhan(c.khach),
        id: c.id,
        code: c.code,
        den_ngay: c.den,
        ten_tren_cks: c.ten_tren,
      })),
    };
    if (!khongChungTu) {
      canhBao.chung_tu_thieu = {
        so: chungTu.so,
        dong: chungTu.dong.map((d) => ({ ...nhan(d.khach_hang_id as string), ...d })),
      };
    }

    the_.hddt_sap_het = the(hdSap.length, null, null, false);
    the_.hddt_het_so = the(hdHet.length, null, null, false);
    the_.hddt_duoi_10 = the(hdDuoi10.length, null, null, false);
    the_.cks_sap_het = the(cksSap.length, '/v1/digital-signatures', null, false);
    the_.cks_het_han = the(cksHet.length, '/v1/digital-signatures', null, false);
    if (!khongChungTu)
      the_.chung_tu_thieu = the(chungTu.so, '/v1/document-checklists', null, false);
    return { the: the_, canh_bao: canhBao };
  }

  private async chungTuThieu(b: BoiCanh) {
    const dk = and(
      isNull(hoSoChungTu.deletedAt),
      this.scope.khachCondition(b.actor, sql`ops.ho_so_chung_tu.khach_hang_id`),
      eq(hoSoChungTu.luuTru, false),
      inArray(hoSoChungTu.trangThai, ['chua_nhan', 'thieu']),
      sql`${hoSoChungTu.khachHangId} in ${b.khTinh}`,
    );
    const [r] = await this.db.select({ so: count() }).from(hoSoChungTu).where(dk);
    const dong = await this.db
      .select({
        khach_hang_id: hoSoChungTu.khachHangId,
        ky: hoSoChungTu.ky,
        loai_chung_tu: hoSoChungTu.loaiChungTu,
        trang_thai: hoSoChungTu.trangThai,
      })
      .from(hoSoChungTu)
      .where(dk)
      .orderBy(asc(hoSoChungTu.ky), asc(hoSoChungTu.code))
      .limit(10);
    return { so: Number(r!.so), dong };
  }

  /* ───────────────────────── Kết quả theo kỳ ───────────────────────── */

  private async ketQua(b: BoiCanh, tu: string, den: string) {
    const a = b.actor;
    const [viec] = await this.db
      .select({
        xong: count(),
        dung_han: sql<number>`count(*) filter (where ${congViec.hanXuLy} is null or ${congViec.ngayHoanThanh} <= ${congViec.hanXuLy})::int`,
      })
      .from(congViec)
      .where(
        and(
          isNull(congViec.deletedAt),
          this.scope.taskCondition(a),
          ...this.mang(b, (m) => mangCongViec(m, a.id)),
          eq(congViec.luuTru, false),
          eq(congViec.trangThai, 'hoan_thanh'),
          gte(congViec.ngayHoanThanh, tu),
          lte(congViec.ngayHoanThanh, den),
          b.who ? eq(congViec.nguoiThucHien, b.who) : undefined,
          locKhachTt(congViec.khachHangId, b.khachTt),
        ),
      );
    const [bc] = await this.db
      .select({
        nop: count(),
        dung_han: sql<number>`count(*) filter (where ${baoCao.hanNop} is null or ${baoCao.ngayNopCq} <= ${baoCao.hanNop})::int`,
      })
      .from(baoCao)
      .where(
        and(
          isNull(baoCao.deletedAt),
          this.scope.khachCondition(a, sql`${baoCao.khachHangId}`),
          eq(baoCao.luuTru, false),
          gte(baoCao.ngayNopCq, tu),
          lte(baoCao.ngayNopCq, den),
          b.who ? eq(baoCao.nguoiLap, b.who) : undefined,
          locKhachTt(baoCao.khachHangId, b.khachTt),
        ),
      );
    const [khMoi] = await this.db
      .select({ so: count() })
      .from(khachHang)
      .where(
        and(
          isNull(khachHang.deletedAt),
          this.scope.customerCondition(a, {
            id: khachHang.id,
            nvPhuTrach: khachHang.nvPhuTrach,
            truongNhom: khachHang.truongNhom,
            nvPhapLy: khachHang.nvPhapLy,
          }),
          gte(khachHang.ngayBatDau, tu),
          lte(khachHang.ngayBatDau, den),
          b.who ? or(eq(khachHang.nvPhuTrach, b.who), eq(khachHang.nvPhapLy, b.who)) : undefined,
        ),
      );
    const out: {
      tu: string;
      den: string;
      viec_xong: number;
      viec_dung_han: number;
      bc_nop: number;
      bc_dung_han: number;
      kh_moi: number;
      tien_thu: number | null;
      don_moi: number | null;
      gia_tri_don: number | null;
      doanh_thu: number | null;
    } = {
      tu,
      den,
      viec_xong: Number(viec!.xong),
      viec_dung_han: viec!.dung_han,
      bc_nop: Number(bc!.nop),
      bc_dung_han: bc!.dung_han,
      kh_moi: Number(khMoi!.so),
      tien_thu: null,
      don_moi: null,
      gia_tri_don: null,
      doanh_thu: null,
    };
    if (can(a, 'CN_XEM')) {
      out.tien_thu = await this.tienThu(b, tu, den);
      out.doanh_thu = 0;
      const phi = await this.db
        .select({ ky: congNo.ky, so_tien: sql<string>`sum(${congNo.soTien})` })
        .from(congNo)
        .where(
          and(
            isNull(congNo.deletedAt),
            this.scope.khachCondition(a, sql`fin.cong_no.khach_hang_id`),
            ...this.mang(b, mangCongNo),
            eq(congNo.luuTru, false),
            sql`${congNo.nguon} is distinct from 'no_cu'`,
            sql`${congNo.khachHangId} in ${b.khTinh}`,
            sql`${congNo.ngayDauKy} <= ${den}::date`,
            sql`${congNo.ngayDauKy} >= (${tu}::date - interval '12 months')`,
          ),
        )
        .groupBy(congNo.ky);
      let dt = phi.reduce((s, r) => s + phan_bo_doanh_thu(Number(r.so_tien), r.ky, tu, den), 0);
      if (can(a, 'DH_XEM')) {
        const [d] = await this.db
          .select({ so: count(), gia_tri: sql<string>`coalesce(sum(${donHang.tongTienHang}), 0)` })
          .from(donHang)
          .where(
            and(
              isNull(donHang.deletedAt),
              this.scope.khachCondition(a, sql`sales.don_hang.khach_hang_id`),
              ...this.mang(b, (m) => mangDonHang(m, a.id)),
              sql`${donHang.trangThai} is distinct from 'huy'`,
              sql`${donHang.khachHangId} in ${b.khTinh}`,
              gte(donHang.ngayDangKy, tu),
              lte(donHang.ngayDangKy, den),
            ),
          );
        out.don_moi = Number(d!.so);
        out.gia_tri_don = Number(d!.gia_tri);
        dt += out.gia_tri_don;
      }
      out.doanh_thu = Math.round(dt);
    }
    return out;
  }

  /** Phiếu thu của khách (không phải phiếu chi, không phải thu hộ đối tượng khác) trong kỳ. */
  private async tienThu(b: BoiCanh, tu: string, den: string): Promise<number> {
    const a = b.actor;
    const mdh = (m: MangRieng | null) => mangDonHang(m, a.id);
    const mangThu = (m: MangRieng | null): SQL | undefined => {
      if (!m) return undefined;
      return sql`(
        (${thanhToan.donHangId} is not null and exists (select 1 from sales.don_hang
          where sales.don_hang.id = ${thanhToan.donHangId} and ${mdh(m)}))
        or (${thanhToan.donHangId} is null and (
          not exists (select 1 from fin.phan_bo_thanh_toan p
            join fin.cong_no on fin.cong_no.id = p.cong_no_id where p.thanh_toan_id = ${thanhToan.id})
          or exists (select 1 from fin.phan_bo_thanh_toan p
            join fin.cong_no on fin.cong_no.id = p.cong_no_id
            where p.thanh_toan_id = ${thanhToan.id} and ${mangCongNo(m)})))
      )`;
    };
    const [r] = await this.db
      .select({ tong: sql<string>`coalesce(sum(${thanhToan.soTien}), 0)` })
      .from(thanhToan)
      .where(
        and(
          isNull(thanhToan.deletedAt),
          this.scope.khachCondition(a, sql`fin.thanh_toan.khach_hang_id`),
          ...this.mang(b, mangThu),
          sql`${thanhToan.loai} is distinct from 'chi'`,
          sql`coalesce(${thanhToan.doiTuong}, 'khach_hang') = 'khach_hang'`,
          sql`${thanhToan.khachHangId} in ${b.khTinh}`,
          gte(thanhToan.ngayTt, tu),
          lte(thanhToan.ngayTt, den),
        ),
      );
    return Number(r!.tong);
  }

  /* ───────────────────────── Khách tôi quản lý ───────────────────────── */

  private async khachQuanLy(b: BoiCanh) {
    const a = b.actor;
    const soNgay = doc_so_ngay_hoan_thanh(await caiDatChu(this.db, 'KhGiayPhep_SoNgay'));
    const tatCa = await docKhachPhucVu(
      this.db,
      this.scope.customerCondition(a, {
        id: khachHang.id,
        nvPhuTrach: khachHang.nvPhuTrach,
        truongNhom: khachHang.truongNhom,
        nvPhapLy: khachHang.nvPhapLy,
      }),
      b.homNay,
    );
    const tinh = tatCa.map((k) => {
      const x = phanLoaiKhach(k, b.mang, b.homNay, soNgay);
      return { k, pv: x.pv, trongMang: x.trongMang, nhom: nom(x.nhom) };
    });
    const dem = (ds: typeof tinh) => {
      const o = { tong: ds.length, dang_hop_tac: 0, tam_dung: 0, hoan_thanh: 0, thanh_ly: 0 };
      for (const x of ds) o[x.nhom]++;
      return o;
    };
    const cuaNv = (x: (typeof tinh)[number]) =>
      !b.who || x.k.nv_phu_trach === b.who || x.k.nv_phap_ly === b.who;
    const dsChon = tinh.filter((x) => x.trongMang && cuaNv(x));
    const khach = dem(dsChon);
    const theoTinhTrang: Record<string, number> = {};
    for (const x of dsChon) {
      if (x.nhom === 'dang_hop_tac' || x.nhom === 'tam_dung') {
        const t = x.k.tinh_trang ?? 'dang_hoat_dong';
        theoTinhTrang[t] = (theoTinhTrang[t] ?? 0) + 1;
      }
    }
    let theoNv: Array<Record<string, unknown>> = [];
    if (a.phamVi !== 'ban_than') {
      const truong = b.mang === 'phap_ly' ? 'nv_phap_ly' : 'nv_phu_trach';
      const nhomNv = new Map<string | null, typeof tinh>();
      for (const x of tinh.filter((y) => y.trongMang)) {
        const id = x.k[truong];
        nhomNv.set(id, [...(nhomNv.get(id) ?? []), x]);
      }
      const ids = [...nhomNv.keys()].filter((x): x is string => !!x);
      const ten = new Map(
        (ids.length
          ? await this.db
              .select({ id: users.id, ten: users.hoTen })
              .from(users)
              .where(inArray(users.id, ids))
          : []
        ).map((u) => [u.id, u.ten]),
      );
      theoNv = [...nhomNv.entries()]
        .map(([id, ds]) => ({
          nguoi_dung_id: id,
          ho_ten: id ? (ten.get(id) ?? null) : null,
          chua_phan_cong: !id,
          chon: !!id && id === b.who,
          query: { [truong]: id ?? '_trong', ...(b.mang ? { mang: b.mang } : {}) },
          ...dem(ds),
        }))
        .sort((x, y) => y.tong - x.tong);
    }
    const deXuat = can(a, 'KH_SUA')
      ? tatCa.filter(
          (k) => de_xuat_hoan_thanh(k.trang_thai, k.facts, b.homNay, soNgay).du_dieu_kien,
        ).length
      : null;
    return {
      ...khach,
      theo_tinh_trang: theoTinhTrang,
      danh_sach: {
        duong_dan: '/v1/customers',
        query: { ...(b.who ? { nv: b.who } : {}), ...(b.mang ? { mang: b.mang } : {}) },
      },
      theo_nv: theoNv,
      de_xuat_hoan_thanh: deXuat,
      so_ngay_hoan_thanh: soNgay,
    };
  }
}

/** Nhóm khách đã là mã tiếng Việt không dấu của `NhomKhach`; hàm để kiểu hẹp lại. */
function nom(n: NhomKhach): 'dang_hop_tac' | 'tam_dung' | 'hoan_thanh' | 'thanh_ly' {
  return n;
}
