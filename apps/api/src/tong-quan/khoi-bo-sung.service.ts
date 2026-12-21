/**
 * Khối bổ sung của Tổng quan (S52): biểu đồ theo bộ lọc, nhập liệu PMKT, tin chưa đọc, dịch vụ có hạn,
 * đơn pháp lý chưa mở dự án. Nguồn: `Business.js:dashboard_`, `BangViec.js:pm_dash_`, `Chat.js:chat_unread_`,
 * `Projects.js:dash_donChuaDA_` (3.16.26, chưa đối chiếu 3.16.28/29). Định nghĩa: `docs/handover/S52.md`.
 * Mọi truy vấn dùng đúng điều kiện phạm vi của API danh sách tương ứng; khối thiếu quyền trả null (biểu đồ) hoặc không có (thẻ).
 */
import {
  cong_ngay,
  ky_nhap_lieu_mac_dinh,
  MANG_MAC_DINH,
  o_pmkt,
  type MangRieng,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, isNull, sql, type SQL } from 'drizzle-orm';
import { can } from '../auth/actor.js';
import { locKhachTt, trangThaiTinh } from '../common/khach-tt.js';
import { DB, type Db } from '../db/client.js';
import { congNo, donHang, traoDoi } from '../db/schema/index.js';
import { tuoiNoSql } from '../cong-no/cong-no-view.js';
import { AccountingSoftwareService } from '../pmkt/accounting-software.service.js';
import { banGhiKhoa, khachKeToan, khoaO, khoaTheoO, viecPmkt } from '../pmkt/pmkt-du-lieu.js';
import { mangCongNo, mangDichVuCoHan, mangDonHang } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { docCauHinhGiaHan } from '../gia-han-dich-vu/cau-hinh.js';
import type { BoiCanh } from './bo-loc.js';

export interface TheKhoi {
  so: number;
  duong_dan: string | null;
  query: Record<string, string> | null;
  khop_danh_sach: boolean;
}

const the = (
  so: number,
  duong_dan: string | null,
  query: Record<string, string> | null,
  khop: boolean,
): TheKhoi => ({ so, duong_dan, query, khop_danh_sach: duong_dan !== null && khop });

const SO_THANG_PMKT = 12;
const SO_THANG_BIEU_DO = 6;

/** `YYYY-MM` của `n` tháng trước `ky`. */
function lui_thang(ky: string, n: number): string {
  const d = new Date(Date.UTC(Number(ky.slice(0, 4)), Number(ky.slice(5, 7)) - 1 - n, 1));
  return d.toISOString().slice(0, 7);
}

@Injectable()
export class KhoiBoSungService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly phanMem: AccountingSoftwareService,
  ) {}

  private mang(b: BoiCanh, f: (m: MangRieng | null) => SQL | undefined): (SQL | undefined)[] {
    return [f(b.mangActor), b.mang && b.mang !== b.mangActor ? f(b.mang) : undefined];
  }

  private khachDong(b: BoiCanh, col: SQL): SQL | undefined {
    return b.who ? sql`${col} in ${b.khTinh}` : locKhachTt(col, b.khachTt);
  }

  private dkCongNo(b: BoiCanh): (SQL | undefined)[] {
    return [
      isNull(congNo.deletedAt),
      this.scope.khachCondition(b.actor, sql`fin.cong_no.khach_hang_id`),
      ...this.mang(b, mangCongNo),
      sql`${congNo.luuTru} = false`,
      this.khachDong(b, sql`${congNo.khachHangId}`),
    ];
  }

  /** Phí phát sinh và đã thu theo kỳ (tháng của ngày đầu kỳ), 6 tháng kết thúc ở tháng của `den` (tối đa tháng này). */
  async phiTheoKy(b: BoiCanh) {
    if (!can(b.actor, 'CN_XEM')) return null;
    const cuoi = (b.khoang.den < b.homNay ? b.khoang.den : b.homNay).slice(0, 7);
    const dau = lui_thang(cuoi, SO_THANG_BIEU_DO - 1);
    const rows = await this.db
      .select({
        ky: sql<string>`to_char(${congNo.ngayDauKy}, 'YYYY-MM')`,
        phat_sinh: sql<string>`coalesce(sum(${congNo.tongTien}), 0)`,
        da_thu: sql<string>`coalesce(sum(${congNo.daThu}), 0)`,
      })
      .from(congNo)
      .where(
        and(
          ...this.dkCongNo(b),
          sql`${congNo.ngayDauKy} >= ${`${dau}-01`}::date`,
          sql`${congNo.ngayDauKy} < (${`${cuoi}-01`}::date + interval '1 month')`,
        ),
      )
      .groupBy(sql`1`);
    const theoKy = new Map(rows.map((r) => [r.ky, r]));
    return Array.from({ length: SO_THANG_BIEU_DO }, (_, i) => {
      const ky = lui_thang(cuoi, SO_THANG_BIEU_DO - 1 - i);
      const r = theoKy.get(ky);
      return { ky, phat_sinh: Number(r?.phat_sinh ?? 0), da_thu: Number(r?.da_thu ?? 0) };
    });
  }

  /** Còn phải thu theo tuổi nợ tại hôm nay (`tuoiNoSql`, như `/v1/receivables?tuoi_no=`), không theo kỳ chọn. */
  async tuoiNo(b: BoiCanh) {
    if (!can(b.actor, 'CN_XEM')) return null;
    const nhom = ['trong_han', '1_30_ngay', '31_60_ngay', 'tren_60_ngay'] as const;
    const cot = Object.fromEntries(
      nhom.map((m) => [m, sql<number>`count(*) filter (where ${tuoiNoSql(m, b.homNay)})::int`]),
    ) as Record<(typeof nhom)[number], SQL<number>>;
    const tien = Object.fromEntries(
      nhom.map((m) => [
        `${m}_t`,
        sql<string>`coalesce(sum(${congNo.conLai}) filter (where ${tuoiNoSql(m, b.homNay)}), 0)`,
      ]),
    ) as Record<string, SQL<string>>;
    const [r] = await this.db
      .select({ ...cot, ...tien })
      .from(congNo)
      .where(and(...this.dkCongNo(b), sql`${congNo.conLai} > 0`));
    return nhom.map((ma) => ({
      ma,
      so_dong: Number((r as Record<string, unknown>)[ma] ?? 0),
      con_lai: Number((r as Record<string, unknown>)[`${ma}_t`] ?? 0),
    }));
  }

  /** Cơ hội theo giai đoạn như `/v1/leads` (Thắng/Thua chỉ trong 30 ngày), thêm lọc người phụ trách theo `nv`. Không có khái niệm mảng/trạng thái khách. */
  async coHoi(b: BoiCanh) {
    if (!can(b.actor, 'CO_HOI')) return null;
    const mocDong = cong_ngay(b.homNay, -30);
    const res = await this.db.execute<{ giai_doan: string; so: number; gia_tri: string }>(sql`
      select giai_doan, count(*)::int as so, coalesce(sum(gia_tri_du_kien), 0) as gia_tri
      from crm.co_hoi
      where deleted_at is null and ${this.scope.leadCondition(b.actor)}
        ${b.who ? sql`and nguoi_phu_trach = ${b.who}::uuid` : sql``}
        and (giai_doan is null or giai_doan not in ('thang', 'thua')
          or coalesce(ngay_chot, (created_at at time zone 'Asia/Ho_Chi_Minh')::date) >= ${mocDong}::date)
      group by giai_doan`);
    return res.rows
      .filter((r) => r.giai_doan)
      .map((r) => ({ giai_doan: r.giai_doan, so: Number(r.so), gia_tri: Number(r.gia_tri) }));
  }

  /** `chat_unread_`: tin khách gửi mà chưa nhân viên nào mở luồng. */
  async tinChuaDoc(b: BoiCanh): Promise<Record<string, TheKhoi>> {
    if (!can(b.actor, 'TD_GUI')) return {};
    const [r] = await this.db
      .select({ so: sql<number>`count(*)::int` })
      .from(traoDoi)
      .where(
        and(
          isNull(traoDoi.deletedAt),
          sql`${traoDoi.benGui} = 'khach'`,
          isNull(traoDoi.nvDaXemLuc),
          this.scope.khachCondition(b.actor, sql`crm.trao_doi.khach_hang_id`),
          this.khachDong(b, sql`${traoDoi.khachHangId}`),
        ),
      );
    return { tin_chua_doc: the(r!.so, null, null, false) };
  }

  /** `pm_dash_`: ô (khách, tháng) trễ, chờ khóa sổ quá hạn; khách Đang hợp tác có cảnh báo phần mềm. 12 tháng gần nhất. */
  async pmkt(b: BoiCanh): Promise<Record<string, TheKhoi>> {
    const a = b.actor;
    if (!can(a, 'KH_XEM') || b.mangActor === 'phap_ly' || b.mang === 'phap_ly') return {};
    const kyCuoi = ky_nhap_lieu_mac_dinh(b.homNay);
    const kys = Array.from({ length: SO_THANG_PMKT }, (_, i) =>
      lui_thang(kyCuoi, SO_THANG_PMKT - 1 - i),
    );
    const { khach: tatCa, viec } = await khachKeToan(
      this.db,
      this.scope,
      a,
      kys,
      b.who ?? undefined,
    );
    const khach = tatCa.filter((k) => trangThaiTinh(b.khachTt, k.trang_thai));
    const khoa = await khoaTheoO(
      this.db,
      khach.map((k) => k.id),
      kys,
    );
    let tre = 0;
    let choKhoa = 0;
    for (const k of khach) {
      for (const ky of kys) {
        const v = viec.get(khoaO(k.id, ky));
        if (!v) continue;
        const o = o_pmkt(viecPmkt(v), banGhiKhoa(khoa.get(khoaO(k.id, ky))), b.homNay);
        if (o.st === 'khoa') continue;
        if (o.cho_khoa_qua) choKhoa++;
        else if (
          v.trangThai !== 'hoan_thanh' &&
          v.trangThai !== 'huy' &&
          v.trangThai !== 'cho_duyet' &&
          v.hanXuLy &&
          v.hanXuLy < b.homNay
        ) {
          tre++;
        }
      }
    }
    const hopTac = khach.filter((k) => k.trang_thai === 'dang_hop_tac');
    const pm = hopTac.length ? await this.phanMem.views(this.db, hopTac) : [];
    return {
      pmkt_tre: the(tre, '/v1/accounting-entry/monthly', null, false),
      pmkt_cho_khoa: the(choKhoa, '/v1/accounting-entry/monthly', null, false),
      pmkt_phan_mem: the(
        pm.filter((x) => x.canh_bao.length > 0).length,
        '/v1/accounting-software',
        b.who ? { nv: b.who } : null,
        false,
      ),
    };
  }

  /** Dịch vụ có hạn (ngoài chữ ký số): sắp hết trong mốc nhắc lớn nhất (mặc định 60 ngày) và đã hết hạn (không quá 365 ngày), chưa gia hạn/không gia hạn. */
  async dichVuCoHan(b: BoiCanh): Promise<Record<string, TheKhoi>> {
    if (!can(b.actor, 'KH_XEM')) return {};
    const cfg = await docCauHinhGiaHan(this.db);
    const days = Math.max(...cfg.moc_nhac);
    const [r] = (
      await this.db.execute<{ sap: number; het: number }>(sql`
        select
          count(*) filter (where crm.dich_vu_co_han.den_ngay - ${b.homNay}::date between 1 and ${days})::int as sap,
          count(*) filter (where crm.dich_vu_co_han.den_ngay - ${b.homNay}::date <= 0
            and crm.dich_vu_co_han.den_ngay - ${b.homNay}::date >= -365)::int as het
        from crm.dich_vu_co_han
        where crm.dich_vu_co_han.deleted_at is null and crm.dich_vu_co_han.den_ngay is not null
          and coalesce(crm.dich_vu_co_han.trang_thai, 'dang_dung') <> 'ngung'
          and coalesce(crm.dich_vu_co_han.trang_thai_lh, 'chua_lien_he') not in ('da_gia_han', 'khong_gia_han')
          and ${this.scope.khachCondition(b.actor, sql`crm.dich_vu_co_han.khach_hang_id`)}
          and ${this.khachDong(b, sql`crm.dich_vu_co_han.khach_hang_id`) ?? sql`true`}
          and ${and(...this.mang(b, mangDichVuCoHan)) ?? sql`true`}`)
    ).rows;
    return {
      dich_vu_sap_het: the(r!.sap, '/v1/term-services', null, false),
      dich_vu_het_han: the(r!.het, '/v1/term-services', null, false),
    };
  }

  /** `dash_donChuaDA_`: đơn chưa đóng, đăng ký quá 3 ngày, còn dòng pháp lý chưa thuộc dự án nào. */
  async donPhapLyChuaDuAn(b: BoiCanh): Promise<Record<string, TheKhoi>> {
    if (!can(b.actor, 'DH_XEM') || b.mangActor === 'ke_toan' || b.mang === 'ke_toan') return {};
    const phapLy = sql.join(
      MANG_MAC_DINH.NhomDV.phap_ly.map((x) => sql`${x}`),
      sql`, `,
    );
    const [r] = await this.db
      .select({ so: sql<number>`count(*)::int` })
      .from(donHang)
      .where(
        and(
          isNull(donHang.deletedAt),
          this.scope.khachCondition(b.actor, sql`sales.don_hang.khach_hang_id`),
          ...this.mang(b, (m) => mangDonHang(m, b.actor.id)),
          this.khachDong(b, sql`${donHang.khachHangId}`),
          sql`${donHang.trangThai} not in ('hoan_thanh', 'huy')`,
          sql`${donHang.ngayDangKy} <= ${cong_ngay(b.homNay, -3)}::date`,
          sql`exists (select 1 from sales.chi_tiet_don l
            where l.don_hang_id = sales.don_hang.id and l.deleted_at is null
              and coalesce(l.cach_ban, '') <> 'gioi_thieu_ncc_thu'
              and coalesce((select v.nhom_dv from sales.dich_vu v
                where v.ma_dv = l.ma_dv and v.deleted_at is null
                order by (v.khach_hang_id is null and v.linh_vuc is null) desc, length(v.code), v.code
                limit 1), '') in (${phapLy})
              and not exists (select 1 from ops.du_an_dong_don x
                join ops.du_an a on a.id = x.du_an_id
                where x.chi_tiet_don_id = l.id and a.deleted_at is null
                  and a.trang_thai is distinct from 'huy')
              and not exists (select 1 from ops.du_an a
                where a.don_hang_id = sales.don_hang.id and a.deleted_at is null
                  and a.trang_thai is distinct from 'huy'
                  and not exists (select 1 from ops.du_an_dong_don y where y.du_an_id = a.id)))`,
        ),
      );
    return { don_phap_ly_chua_du_an: the(r!.so, '/v1/orders', null, false) };
  }
}
