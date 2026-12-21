/**
 * Dữ kiện phục vụ của khách (`Business.js:kh_vdMaps_`): dịch vụ đang dùng, dự án, đơn, nợ, việc mở.
 * SQL chỉ gom số liệu theo khách; quy tắc phân loại ở `@dnl/domain` `tong-quan.ts`.
 */
import {
  doc_so_ngay_hoan_thanh,
  khach_thuoc_mang,
  cau_hinh_mang,
  nhom_khach,
  phuc_vu_khach,
  type DuLieuPhucVu,
  type MangTongQuan,
  type NhomKhach,
} from '@dnl/domain';
import { sql, type SQL } from 'drizzle-orm';
import type { UserActor } from '../auth/actor.js';
import { khachTrongPhamVi } from '../common/chung.js';
import { caiDatChu } from '../common/du-lieu.js';
import type { DbOrTx } from '../db/client.js';
import { danhSachSql } from '../scope/mang-sql.js';
import type { ScopeService } from '../scope/scope.service.js';

export interface KhachPhucVu {
  id: string;
  code: string;
  ten_dn: string | null;
  mst: string | null;
  trang_thai: string | null;
  tinh_trang: string | null;
  nv_phu_trach: string | null;
  nv_phap_ly: string | null;
  facts: DuLieuPhucVu;
  con_no: number;
  viec_mo: number;
}

const NHOM_KE_TOAN = () => danhSachSql(cau_hinh_mang().NhomDV.ke_toan);
const DA_KE_TOAN = () => danhSachSql(cau_hinh_mang().LoaiDA.ke_toan);
const DA_PHAP_LY = () => danhSachSql(cau_hinh_mang().LoaiDA.phap_ly);

/** Dịch vụ danh mục của một mã: ưu tiên dòng chung (không khách, không lĩnh vực), như `dv_catalog_`. */
const DANH_MUC = (maDv: string) =>
  sql.raw(`(select v.nhom_dv, v.chu_ky_thu, v.loai_sp from sales.dich_vu v
  where v.ma_dv = ${maDv} and v.deleted_at is null
  order by (v.khach_hang_id is null and v.linh_vuc is null) desc, length(v.code), v.code limit 1)`);

type Dong = {
  id: string;
  code: string;
  ten_dn: string | null;
  mst: string | null;
  trang_thai: string | null;
  tinh_trang: string | null;
  nv_phu_trach: string | null;
  nv_phap_ly: string | null;
  kt_tung: boolean | null;
  kt_dang: boolean | null;
  dk_dang: boolean | null;
  da_mo: number;
  da_mo_pl: number;
  da_tung: boolean | null;
  da_tung_pl: boolean | null;
  da_xong: string | null;
  da_xong_pl: string | null;
  don_mo: number;
  don_mo_pl: number;
  don_tung: boolean | null;
  don_tung_pl: boolean | null;
  don_xong: string | null;
  don_xong_pl: string | null;
  con_no: string | null;
  viec_mo: number | null;
};

/**
 * Mọi khách thỏa `dieuKienKhach` (một điều kiện trên `crm.khach_hang`, không bí danh) kèm dữ kiện phục vụ.
 * Dịch vụ "đang dùng": chưa kết thúc và trong khoảng ngày (hệ cũ chỉ loại 'Ngừng'; ở đây thêm 'Kết thúc').
 */
export async function docKhachPhucVu(
  db: DbOrTx,
  dieuKienKhach: SQL,
  homNay: string,
): Promise<KhachPhucVu[]> {
  const res = await db.execute<Dong>(sql`
    with kh as (
      select id, code, ten_dn, mst, trang_thai, tinh_trang, nv_phu_trach, nv_phap_ly
      from crm.khach_hang
      where deleted_at is null and ${dieuKienKhach}
    ),
    dv as (
      select s.khach_hang_id as kid,
        bool_or(c.nhom_dv in ${NHOM_KE_TOAN()}) as kt_tung,
        bool_or(s.dang and c.nhom_dv in ${NHOM_KE_TOAN()}) as kt_dang,
        bool_or(s.dang and (
          (c.chu_ky_thu in ('thang', 'quy', 'nam') and c.loai_sp is null)
          or c.nhom_dv in ${NHOM_KE_TOAN()})) as dk_dang
      from (
        select x.khach_hang_id, x.ma_dv,
          (x.trang_thai is distinct from 'ket_thuc'
            and (x.tu_ngay is null or x.tu_ngay <= ${homNay}::date)
            and (x.den_ngay is null or x.den_ngay >= ${homNay}::date)) as dang
        from crm.kh_dich_vu x
        where x.deleted_at is null and x.khach_hang_id in (select id from kh)
      ) s
      left join lateral ${DANH_MUC('s.ma_dv')} c on true
      group by s.khach_hang_id
    ),
    da as (
      select d.khach_hang_id as kid,
        count(*) filter (where d.trang_thai is distinct from 'hoan_thanh')::int as mo,
        count(*) filter (where d.trang_thai is distinct from 'hoan_thanh' and d.pl)::int as mo_pl,
        true as tung,
        bool_or(d.pl) as tung_pl,
        max(d.xong)::text as xong,
        max(d.xong) filter (where d.pl)::text as xong_pl
      from (
        select x.khach_hang_id, x.trang_thai,
          case
            when x.loai_da in ${DA_KE_TOAN()} then false
            when x.loai_da in ${DA_PHAP_LY()} then true
            else coalesce(x.loai_da, '') ~* '(thành lập|thay đổi|giải thể|tạm ngừng|đăng ký|giấy phép|ĐKKD|GPKD)'
          end as pl,
          case when x.trang_thai = 'hoan_thanh'
            then coalesce(x.ngay_ket_thuc, x.han_hoan_thanh, x.ngay_bat_dau) end as xong
        from ops.du_an x
        where x.deleted_at is null and x.trang_thai is distinct from 'huy'
          and x.khach_hang_id in (select id from kh)
      ) d
      group by d.khach_hang_id
    ),
    dn as (
      select o.khach_hang_id as kid,
        count(*) filter (where o.mo)::int as mo,
        count(*) filter (where o.mo and o.pl)::int as mo_pl,
        true as tung,
        bool_or(o.pl) as tung_pl,
        max(o.xong)::text as xong,
        max(o.xong) filter (where o.pl)::text as xong_pl,
        sum(o.con_lai) filter (where o.con_lai > 0) as con_no
      from (
        select x.khach_hang_id, x.con_lai,
          coalesce(x.trang_thai, '') not in ('hoan_thanh', 'da_giao') as mo,
          exists (select 1 from sales.chi_tiet_don l
            left join lateral ${DANH_MUC('l.ma_dv')} c on true
            where l.don_hang_id = x.id and l.deleted_at is null and c.nhom_dv = 'phap_ly') as pl,
          case when x.trang_thai in ('hoan_thanh', 'da_giao')
            then coalesce(x.ngay_giao, x.ngay_dang_ky) end as xong
        from sales.don_hang x
        where x.deleted_at is null and x.trang_thai is distinct from 'huy'
          and x.khach_hang_id in (select id from kh)
      ) o
      group by o.khach_hang_id
    ),
    cn as (
      select khach_hang_id as kid, sum(con_lai) as con_no
      from fin.cong_no
      where deleted_at is null and con_lai > 0 and khach_hang_id in (select id from kh)
      group by khach_hang_id
    ),
    cv as (
      select khach_hang_id as kid, count(*)::int as n
      from ops.cong_viec
      where deleted_at is null and luu_tru = false
        and (trang_thai is null or trang_thai not in ('hoan_thanh', 'huy'))
        and khach_hang_id in (select id from kh)
      group by khach_hang_id
    )
    select kh.id, kh.code, kh.ten_dn, kh.mst, kh.trang_thai, kh.tinh_trang, kh.nv_phu_trach, kh.nv_phap_ly,
      dv.kt_tung, dv.kt_dang, dv.dk_dang,
      coalesce(da.mo, 0) as da_mo, coalesce(da.mo_pl, 0) as da_mo_pl,
      da.tung as da_tung, da.tung_pl as da_tung_pl, da.xong as da_xong, da.xong_pl as da_xong_pl,
      coalesce(dn.mo, 0) as don_mo, coalesce(dn.mo_pl, 0) as don_mo_pl,
      dn.tung as don_tung, dn.tung_pl as don_tung_pl, dn.xong as don_xong, dn.xong_pl as don_xong_pl,
      (coalesce(dn.con_no, 0) + coalesce(cn.con_no, 0))::text as con_no,
      cv.n as viec_mo
    from kh
    left join dv on dv.kid = kh.id
    left join da on da.kid = kh.id
    left join dn on dn.kid = kh.id
    left join cn on cn.kid = kh.id
    left join cv on cv.kid = kh.id
    order by kh.code
  `);
  return res.rows.map((r) => ({
    id: r.id,
    code: r.code,
    ten_dn: r.ten_dn,
    mst: r.mst,
    trang_thai: r.trang_thai,
    tinh_trang: r.tinh_trang,
    nv_phu_trach: r.nv_phu_trach,
    nv_phap_ly: r.nv_phap_ly,
    facts: {
      ke_toan_dang: !!r.kt_dang,
      ke_toan_tung: !!r.kt_tung,
      dinh_ky_dang: !!r.dk_dang,
      da_mo: r.da_mo,
      da_mo_pl: r.da_mo_pl,
      da_tung: !!r.da_tung,
      da_tung_pl: !!r.da_tung_pl,
      da_xong: r.da_xong ?? '',
      da_xong_pl: r.da_xong_pl ?? '',
      don_mo: r.don_mo,
      don_mo_pl: r.don_mo_pl,
      don_tung: !!r.don_tung,
      don_tung_pl: !!r.don_tung_pl,
      don_xong: r.don_xong ?? '',
      don_xong_pl: r.don_xong_pl ?? '',
    },
    con_no: Number(r.con_no ?? 0),
    viec_mo: r.viec_mo ?? 0,
  }));
}

/** Nhóm của khối "Khách hàng tôi quản lý"; `dang_va_tam_dung` = hai nhóm cộng lại (số theo tình trạng DN). */
export const NHOM_QL = [
  'dang_hop_tac',
  'tam_dung',
  'hoan_thanh',
  'thanh_ly',
  'dang_va_tam_dung',
] as const;
export type NhomQl = (typeof NHOM_QL)[number];

/** Phân loại một khách cho khối quản lý (dùng chung Tổng quan và danh sách khách để số bằng nhau). */
export function phanLoaiKhach(
  k: KhachPhucVu,
  mang: MangTongQuan | null,
  homNay: string,
  soNgay: number,
) {
  const pv = phuc_vu_khach(k.facts, homNay, soNgay);
  return {
    pv,
    trongMang: khach_thuoc_mang(mang, pv, !!k.nv_phap_ly),
    nhom: nhom_khach(k.trang_thai, mang, pv) as NhomKhach,
  };
}

export function thuocNhomQl(nhom: NhomKhach, loc: NhomQl): boolean {
  return loc === 'dang_va_tam_dung' ? nhom === 'dang_hop_tac' || nhom === 'tam_dung' : nhom === loc;
}

/** Id khách của khối quản lý theo nv, mảng, nhóm (danh sách khách mở từ Tổng quan). */
export async function idKhachQuanLy(
  db: DbOrTx,
  scope: ScopeService,
  actor: UserActor,
  loc: { nv?: string; mang?: MangTongQuan; nhom?: NhomQl },
  homNay: string,
): Promise<string[]> {
  const soNgay = doc_so_ngay_hoan_thanh(await caiDatChu(db, 'KhGiayPhep_SoNgay'));
  const tatCa = await docKhachPhucVu(db, khachTrongPhamVi(scope, actor), homNay);
  return tatCa
    .filter((k) => {
      if (loc.nv && k.nv_phu_trach !== loc.nv && k.nv_phap_ly !== loc.nv) return false;
      const x = phanLoaiKhach(k, loc.mang ?? null, homNay, soNgay);
      return x.trongMang && (!loc.nhom || thuocNhomQl(x.nhom, loc.nhom));
    })
    .map((k) => k.id);
}
