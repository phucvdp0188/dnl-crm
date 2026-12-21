/**
 * Tìm toàn hệ thống (`Ux.js:ux_search_`): khách, đơn, báo giá, hợp đồng, báo cáo, công việc, dự án, cơ hội,
 * người liên hệ. Mỗi nhóm chỉ hiện khi người gọi có quyền xem và chỉ gồm bản ghi trong phạm vi của họ
 * (cùng điều kiện `ScopeService`, `mang-sql` với API danh sách của nhóm đó). Bỏ dấu bằng `translate` trong SQL
 * (không cần extension `unaccent`).
 */
import {
  TIM_SO_DIEN_THOAI_TOI_THIEU,
  TIM_TOI_THIEU,
  chuan_hoa_tim,
  tach_tu_khoa_tim,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { can, type UserActor } from '../auth/actor.js';
import { KH_COLS, like, mangCuaActor } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db } from '../db/client.js';
import { mangBaoGia, mangCongViec, mangDonHang, mangDuAn, mangHopDong } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';

export const SearchQuery = z.object({
  q: z.string().trim().max(100),
  /** Số mục tối đa mỗi nhóm (mặc định 6). */
  toi_da: z.coerce.number().int().min(1).max(20).default(6),
});

// Bỏ dấu tiếng Việt (chữ thường) bằng translate: mỗi chữ có dấu ứng với một chữ không dấu.
const NHOM_DAU: ReadonlyArray<readonly [string, string]> = [
  ['àáảãạăằắẳẵặâầấẩẫậ', 'a'],
  ['èéẻẽẹêềếểễệ', 'e'],
  ['ìíỉĩị', 'i'],
  ['òóỏõọôồốổỗộơờớởỡợ', 'o'],
  ['ùúủũụưừứửữự', 'u'],
  ['ỳýỷỹỵ', 'y'],
  ['đ', 'd'],
];
const TU = NHOM_DAU.map(([c]) => c).join('');
const DEN = NHOM_DAU.map(([c, k]) => k.repeat([...c].length)).join('');

/** Văn bản dùng để so khớp: nối các cột, chữ thường, bỏ dấu. */
const kd = (...cols: SQL[]) =>
  sql`translate(lower(concat_ws(' ', ${sql.join(cols, sql`, `)})), ${TU}, ${DEN})`;

type Muc = {
  id: string;
  code: string;
  tieu_de: string;
  phu_de: string;
};
interface Nhom {
  ma: string;
  ten: string;
  con_nua: boolean;
  muc: Muc[];
}

@Injectable()
export class TimKiemService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
  ) {}

  async tim(actor: UserActor, query: z.infer<typeof SearchQuery>) {
    chiNhanVien(actor);
    const goc = query.q;
    if (chuan_hoa_tim(goc).length < TIM_TOI_THIEU) return { q: goc, nhom: [] as Nhom[] };
    const k = tach_tu_khoa_tim(goc);
    const mang = mangCuaActor(actor);
    const toiDa = query.toi_da;

    /** Mọi từ phải có trong văn bản; hoặc (≥ 6 số) số gõ vào có trong số điện thoại. */
    const khop = (van_ban: SQL, sdt?: SQL): SQL => {
      const tu = k.tu.map((t) => sql`${van_ban} like ${like(t)}`);
      const theoTu = tu.length ? sql`(${sql.join(tu, sql` and `)})` : sql`false`;
      if (sdt && k.so.length >= TIM_SO_DIEN_THOAI_TOI_THIEU) {
        return sql`(${theoTu} or regexp_replace(coalesce(${sdt}, ''), '\\D', '', 'g') like ${`%${k.so}%`})`;
      }
      return theoTu;
    };

    const chay = async (
      ma: string,
      ten: string,
      truyVan: (gioiHan: number) => Promise<Muc[]>,
    ): Promise<Nhom | null> => {
      const rows = await truyVan(toiDa + 1);
      return rows.length
        ? { ma, ten, con_nua: rows.length > toiDa, muc: rows.slice(0, toiDa) }
        : null;
    };

    const jobs: Array<Promise<Nhom | null>> = [];

    if (can(actor, 'KH_XEM')) {
      jobs.push(
        chay('khach_hang', 'Khách hàng', async (n) => {
          const r = await this.db.execute<Muc>(sql`
            select id::text as id, code, coalesce(ten_dn, code) as tieu_de,
              concat_ws(' · ', code, case when mst is not null then 'MST ' || mst end, sdt,
                case when trang_thai is distinct from 'dang_hop_tac' then trang_thai end) as phu_de
            from crm.khach_hang
            where deleted_at is null and ${this.scope.customerCondition(actor, KH_COLS)}
              and ${khop(kd(sql`code`, sql`ten_dn`, sql`mst`, sql`nguoi_dai_dien`, sql`email`, sql`sdt`), sql`sdt`)}
            order by code limit ${n}`);
          return r.rows;
        }),
      );
    }
    if (can(actor, 'DH_XEM')) {
      jobs.push(
        chay('don_hang', 'Đơn hàng', async (n) => {
          const dk = and(
            sql`sales.don_hang.deleted_at is null`,
            this.scope.khachCondition(actor, sql`sales.don_hang.khach_hang_id`),
            mangDonHang(mang, actor.id),
          );
          const r = await this.db.execute<Muc>(sql`
            select sales.don_hang.id::text as id, sales.don_hang.code,
              sales.don_hang.code || ' – ' || coalesce(k.ten_dn, '') as tieu_de,
              concat_ws(' · ', sales.don_hang.trang_thai, sales.don_hang.tong_tien::bigint::text || ' đ',
                case when sales.don_hang.con_lai > 0 then 'còn ' || sales.don_hang.con_lai::bigint::text end) as phu_de
            from sales.don_hang left join crm.khach_hang k on k.id = sales.don_hang.khach_hang_id
            where ${dk}
              and ${khop(kd(sql`sales.don_hang.code`, sql`k.ten_dn`, sql`sales.don_hang.ma_van_don`, sql`sales.don_hang.ghi_chu`))}
            order by sales.don_hang.code desc limit ${n}`);
          return r.rows;
        }),
      );
    }
    if (can(actor, 'HD_XEM')) {
      jobs.push(
        chay('bao_gia', 'Báo giá', async (n) => {
          const dk = and(
            sql`sales.bao_gia.deleted_at is null`,
            this.scope.quoteCondition(actor),
            mangBaoGia(mang),
          );
          const r = await this.db.execute<Muc>(sql`
            select sales.bao_gia.id::text as id, sales.bao_gia.code,
              sales.bao_gia.code || ' – ' || coalesce(sales.bao_gia.ten_khach, '') as tieu_de,
              concat_ws(' · ', sales.bao_gia.trang_thai, sales.bao_gia.tong_tien::bigint::text || ' đ') as phu_de
            from sales.bao_gia
            where ${dk}
              and ${khop(kd(sql`sales.bao_gia.code`, sql`sales.bao_gia.ten_khach`, sql`sales.bao_gia.mst`, sql`sales.bao_gia.sdt`), sql`sales.bao_gia.sdt`)}
            order by sales.bao_gia.code desc limit ${n}`);
          return r.rows;
        }),
        chay('hop_dong', 'Hợp đồng', async (n) => {
          const dk = and(
            sql`sales.hop_dong.deleted_at is null`,
            this.scope.khachCondition(actor, sql`sales.hop_dong.khach_hang_id`),
            mangHopDong(mang),
          );
          const r = await this.db.execute<Muc>(sql`
            select sales.hop_dong.id::text as id, sales.hop_dong.code,
              coalesce(sales.hop_dong.so_hd, sales.hop_dong.code) || ' – ' || coalesce(k.ten_dn, '') as tieu_de,
              concat_ws(' · ', sales.hop_dong.loai_hd, sales.hop_dong.trang_thai,
                case when sales.hop_dong.den_ngay is not null then 'đến ' || sales.hop_dong.den_ngay::text end) as phu_de
            from sales.hop_dong left join crm.khach_hang k on k.id = sales.hop_dong.khach_hang_id
            where ${dk}
              and ${khop(kd(sql`sales.hop_dong.so_hd`, sql`sales.hop_dong.code`, sql`k.ten_dn`, sql`sales.hop_dong.loai_hd`))}
            order by sales.hop_dong.ngay_ky desc nulls last, sales.hop_dong.code desc limit ${n}`);
          return r.rows;
        }),
      );
    }
    if (can(actor, 'BC_LAP') || can(actor, 'BC_DUYET1') || can(actor, 'BC_DUYET2')) {
      jobs.push(
        chay('bao_cao', 'Báo cáo & hồ sơ', async (n) => {
          const dk = and(
            sql`ops.bao_cao.deleted_at is null`,
            sql`ops.bao_cao.luu_tru = false`,
            this.scope.khachCondition(actor, sql`ops.bao_cao.khach_hang_id`),
          );
          const r = await this.db.execute<Muc>(sql`
            select ops.bao_cao.id::text as id, ops.bao_cao.code,
              ops.bao_cao.code || ' – ' || coalesce(ops.bao_cao.loai_bc, '') as tieu_de,
              concat_ws(' · ', k.ten_dn, ops.bao_cao.ky, ops.bao_cao.trang_thai) as phu_de
            from ops.bao_cao left join crm.khach_hang k on k.id = ops.bao_cao.khach_hang_id
            where ${dk}
              and ${khop(kd(sql`ops.bao_cao.code`, sql`k.ten_dn`, sql`ops.bao_cao.loai_bc`, sql`ops.bao_cao.ky`))}
            order by ops.bao_cao.code desc limit ${n}`);
          return r.rows;
        }),
      );
    }
    if (can(actor, 'KH_XEM')) {
      jobs.push(
        chay('cong_viec', 'Công việc', async (n) => {
          const dk = and(
            sql`ops.cong_viec.deleted_at is null`,
            sql`ops.cong_viec.luu_tru = false`,
            sql`ops.cong_viec.trang_thai is distinct from 'huy'`,
            this.scope.taskCondition(actor),
            mangCongViec(mang, actor.id),
          );
          const r = await this.db.execute<Muc>(sql`
            select ops.cong_viec.id::text as id, ops.cong_viec.code,
              coalesce(ops.cong_viec.tieu_de, ops.cong_viec.code) as tieu_de,
              concat_ws(' · ', ops.cong_viec.code, k.ten_dn, ops.cong_viec.trang_thai,
                case when ops.cong_viec.han_xu_ly is not null then 'hạn ' || ops.cong_viec.han_xu_ly::text end) as phu_de
            from ops.cong_viec left join crm.khach_hang k on k.id = ops.cong_viec.khach_hang_id
            where ${dk}
              and ${khop(kd(sql`ops.cong_viec.code`, sql`ops.cong_viec.tieu_de`, sql`k.ten_dn`))}
            order by ops.cong_viec.han_xu_ly desc nulls last, ops.cong_viec.code desc limit ${n}`);
          return r.rows;
        }),
      );
    }
    if (can(actor, 'DA_XEM')) {
      jobs.push(
        chay('du_an', 'Dự án', async (n) => {
          const dk = and(
            sql`ops.du_an.deleted_at is null`,
            this.scope.projectCondition(actor),
            mangDuAn(mang, actor.id),
          );
          const r = await this.db.execute<Muc>(sql`
            select ops.du_an.id::text as id, ops.du_an.code,
              coalesce(ops.du_an.ten_da, ops.du_an.code) as tieu_de,
              concat_ws(' · ', ops.du_an.code, k.ten_dn, ops.du_an.trang_thai) as phu_de
            from ops.du_an left join crm.khach_hang k on k.id = ops.du_an.khach_hang_id
            where ${dk}
              and ${khop(kd(sql`ops.du_an.code`, sql`ops.du_an.ten_da`, sql`ops.du_an.loai_da`, sql`k.ten_dn`))}
            order by ops.du_an.code desc limit ${n}`);
          return r.rows;
        }),
      );
    }
    if (can(actor, 'CO_HOI')) {
      jobs.push(
        chay('co_hoi', 'Cơ hội', async (n) => {
          const r = await this.db.execute<Muc>(sql`
            select crm.co_hoi.id::text as id, crm.co_hoi.code,
              coalesce(crm.co_hoi.ten_ch, crm.co_hoi.code) as tieu_de,
              concat_ws(' · ', crm.co_hoi.code, l.ho_ten, crm.co_hoi.giai_doan) as phu_de
            from crm.co_hoi left join crm.lien_he l on l.id = crm.co_hoi.lien_he_id
            where crm.co_hoi.deleted_at is null and ${this.scope.leadCondition(actor)}
              and ${khop(kd(sql`crm.co_hoi.code`, sql`crm.co_hoi.ten_ch`, sql`crm.co_hoi.ten_dn_moi`, sql`l.ho_ten`, sql`l.sdt`), sql`l.sdt`)}
            order by crm.co_hoi.code desc limit ${n}`);
          return r.rows;
        }),
        chay('lien_he', 'Người liên hệ', async (n) => {
          const r = await this.db.execute<Muc>(sql`
            select crm.lien_he.id::text as id, crm.lien_he.code,
              coalesce(crm.lien_he.ho_ten, crm.lien_he.code) as tieu_de,
              concat_ws(' · ', crm.lien_he.sdt, crm.lien_he.email) as phu_de
            from crm.lien_he
            where crm.lien_he.deleted_at is null and ${this.scope.contactCondition(actor)}
              and ${khop(kd(sql`crm.lien_he.code`, sql`crm.lien_he.ho_ten`, sql`crm.lien_he.sdt`, sql`crm.lien_he.email`), sql`crm.lien_he.sdt`)}
            order by crm.lien_he.code desc limit ${n}`);
          return r.rows;
        }),
      );
    }
    const nhom = (await Promise.all(jobs)).filter((x): x is Nhom => x !== null);
    return { q: goc, nhom };
  }
}
