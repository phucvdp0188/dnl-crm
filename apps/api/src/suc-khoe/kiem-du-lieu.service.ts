/**
 * Kiểm toàn vẹn dữ liệu (menu 36, `Health.js:hl_data_`). Chạy trong transaction chỉ đọc, không sửa gì. Các kiểm
 * Postgres đã chặn (trùng mã, khóa ngoại, định dạng ngày, JSON) không port. Không trả giá trị CCCD, MST, SĐT.
 */
import { mat_so_0, type LoiSo0 } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import type { UserActor } from '../auth/actor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';

const TOI_DA_VI_DU = 50;

export type Muc = 'cao' | 'trung_binh';

export interface ViDu {
  doi_tuong: string;
  id: string;
  ma: string | null;
  ten: string | null;
}

export interface NhomLoi {
  ma: string;
  ten: string;
  muc: Muc;
  so: number;
  vi_du: ViDu[];
}

interface Dinh {
  ma: string;
  ten: string;
  muc: Muc;
  doi_tuong: string;
}

type Dong = { id: string; ma: string | null; ten: string | null };

const nhom = (d: Dinh, ds: readonly Dong[], so = ds.length): NhomLoi => ({
  ma: d.ma,
  ten: d.ten,
  muc: d.muc,
  so,
  vi_du: ds
    .slice(0, TOI_DA_VI_DU)
    .map((r) => ({ doi_tuong: d.doi_tuong, id: r.id, ma: r.ma, ten: r.ten })),
});

async function truyVan(tx: DbOrTx, d: Dinh, cau: SQL): Promise<NhomLoi> {
  const { rows } = await tx.execute<Dong & { so: string }>(
    sql`select q.*, count(*) over() as so from (${cau}) q order by q.ma nulls last, q.id limit ${TOI_DA_VI_DU}`,
  );
  return nhom(d, rows, Number(rows[0]?.so ?? 0));
}

/** Khách chưa thanh lý, chưa ngừng: còn phải có người theo. */
const CON_THEO = sql`k.deleted_at is null and coalesce(k.trang_thai, '') not in ('ngung', 'da_thanh_ly')`;

const TEN_SO_0: Record<LoiSo0, Omit<Dinh, 'doi_tuong'>> = {
  cccd: { ma: 'cccd_mat_so_0', ten: 'CCCD mất số 0 đầu (11 số)', muc: 'cao' },
  mst: { ma: 'mst_mat_so_0', ten: 'MST có thể mất số 0 đầu', muc: 'cao' },
  sdt: { ma: 'sdt_mat_so_0', ten: 'Số điện thoại mất số 0 đầu', muc: 'trung_binh' },
};

async function soKhong(tx: DbOrTx): Promise<NhomLoi[]> {
  const { rows } = await tx.execute<
    Dong & { cccd: string | null; mst: string | null; sdt: string | null }
  >(sql`select id, code as ma, ten_dn as ten, cccd, mst, sdt from crm.khach_hang
        where deleted_at is null order by code`);
  const theo: Record<LoiSo0, Dong[]> = { cccd: [], mst: [], sdt: [] };
  for (const r of rows) for (const l of mat_so_0(r)) theo[l].push(r);
  return (Object.keys(theo) as LoiSo0[]).map((l) =>
    nhom({ ...TEN_SO_0[l], doi_tuong: 'crm.khach_hang' }, theo[l]),
  );
}

/** Trường link `tep:<id>` ở mọi bảng nghiệp vụ trỏ tới tệp không có hoặc chưa tải xong. */
async function tepHong(tx: DbOrTx): Promise<NhomLoi> {
  const bang = await tx.execute<{ s: string; t: string }>(
    sql`select table_schema as s, table_name as t from information_schema.tables
        where table_schema in ('crm', 'sales', 'ops', 'fin', 'hr') and table_type = 'BASE TABLE'
        order by 1, 2`,
  );
  const hong: (ViDu & { tep: string })[] = [];
  for (const { s, t } of bang.rows) {
    const { rows } = await tx.execute<{ id: string; ma: string | null; tep: string }>(sql`
      select distinct to_jsonb(x) ->> 'id' as id, to_jsonb(x) ->> 'code' as ma, lower(m[1]) as tep
      from ${sql.identifier(s)}.${sql.identifier(t)} x,
        regexp_matches(to_jsonb(x)::text, 'tep:([0-9a-fA-F]{8}-[0-9a-fA-F-]{27})', 'g') m
      where to_jsonb(x) ->> 'deleted_at' is null and to_jsonb(x) ->> 'id' is not null`);
    for (const r of rows) {
      hong.push({ doi_tuong: `${s}.${t}`, id: r.id, ma: r.ma, ten: null, tep: r.tep });
    }
  }
  const ids = [...new Set(hong.map((h) => h.tep))];
  const co = new Set(
    ids.length
      ? (
          await tx.execute<{ id: string }>(
            sql`select id::text as id from sys.file where trang_thai = 'san_sang'
                and id::text in (${sql.join(
                  ids.map((i) => sql`${i}`),
                  sql`, `,
                )})`,
          )
        ).rows.map((r) => r.id)
      : [],
  );
  const loi = hong.filter((h) => !co.has(h.tep));
  return {
    ma: 'tep_khong_hop_le',
    ten: 'Trường đính kèm trỏ tới tệp không có hoặc chưa tải xong',
    muc: 'cao',
    so: loi.length,
    vi_du: loi
      .slice(0, TOI_DA_VI_DU)
      .map(({ doi_tuong, id, ma, ten }) => ({ doi_tuong, id, ma, ten })),
  };
}

async function itAdmin(tx: DbOrTx): Promise<NhomLoi> {
  const { rows } = await tx.execute<Dong>(sql`
    select u.id, u.code as ma, u.ho_ten as ten from sys.users u join sys.roles r on r.id = u.role_id
    where r.code = 'AD' and u.status = 'hoat_dong' and u.deleted_at is null order by u.code`);
  return nhom(
    {
      ma: 'it_admin',
      ten: 'Dưới 2 tài khoản Admin đang hoạt động (nên có 2 để dự phòng)',
      muc: 'trung_binh',
      doi_tuong: 'sys.users',
    },
    rows,
    rows.length < 2 ? 1 : 0,
  );
}

@Injectable()
export class KiemDuLieuService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async kiem(actor: UserActor) {
    chiNhanVien(actor);
    const nhomLoi = await this.db.transaction((tx) => this.chay(tx), {
      accessMode: 'read only',
      isolationLevel: 'repeatable read',
    });
    const thu_tu: Record<Muc, number> = { cao: 0, trung_binh: 1 };
    return {
      kiem_luc: new Date().toISOString(),
      nhom: nhomLoi
        .filter((n) => n.so > 0)
        .sort((a, b) => thu_tu[a.muc] - thu_tu[b.muc] || b.so - a.so || a.ma.localeCompare(b.ma)),
    };
  }

  private async chay(tx: DbOrTx): Promise<NhomLoi[]> {
    const kh = 'crm.khach_hang';
    const cn = 'fin.cong_no';
    return [
      await truyVan(
        tx,
        {
          ma: 'kh_chua_co_nguoi',
          ten: 'Khách chưa thanh lý chưa có người phụ trách',
          muc: 'trung_binh',
          doi_tuong: kh,
        },
        sql`select k.id, k.code as ma, k.ten_dn as ten from crm.khach_hang k
            where ${CON_THEO} and k.nv_phu_trach is null and k.nv_phap_ly is null`,
      ),
      await truyVan(
        tx,
        {
          ma: 'kh_giao_tai_khoan_khoa',
          ten: 'Khách giao cho tài khoản đã khóa',
          muc: 'cao',
          doi_tuong: kh,
        },
        sql`select k.id, k.code as ma, k.ten_dn as ten from crm.khach_hang k
            where ${CON_THEO} and exists (select 1 from sys.users u
              where u.id in (k.nv_phu_trach, k.truong_nhom, k.nv_phap_ly)
                and (u.status = 'khoa' or u.deleted_at is not null))`,
      ),
      ...(await soKhong(tx)),
      await truyVan(
        tx,
        {
          ma: 'cong_no_da_thu_lech',
          ten: 'Công nợ: Đã thu không khớp phiếu thu',
          muc: 'cao',
          doi_tuong: cn,
        },
        sql`select c.id, c.code as ma, k.ten_dn as ten from fin.cong_no c
            join crm.khach_hang k on k.id = c.khach_hang_id
            where c.deleted_at is null and c.da_thu <> c.da_thu_khi_lap + (
              select coalesce(sum(p.so_tien), 0) from fin.phan_bo_thanh_toan p
              join fin.thanh_toan t on t.id = p.thanh_toan_id
              where p.cong_no_id = c.id and t.deleted_at is null and t.loai = 'thu')`,
      ),
      await truyVan(
        tx,
        {
          ma: 'cong_no_thu_vuot',
          ten: 'Công nợ: thu vượt số phải thu',
          muc: 'cao',
          doi_tuong: cn,
        },
        sql`select c.id, c.code as ma, k.ten_dn as ten from fin.cong_no c
            join crm.khach_hang k on k.id = c.khach_hang_id
            where c.deleted_at is null and c.da_thu > c.tong_tien + 1`,
      ),
      await truyVan(
        tx,
        {
          ma: 'phan_bo_mo_coi',
          ten: 'Phiếu thu phân bổ vào công nợ không tìm thấy',
          muc: 'trung_binh',
          doi_tuong: 'fin.thanh_toan',
        },
        sql`select distinct t.id, t.code as ma, p.cong_no_code as ten from fin.phan_bo_thanh_toan p
            join fin.thanh_toan t on t.id = p.thanh_toan_id
            where p.cong_no_id is null and t.deleted_at is null`,
      ),
      await truyVan(
        tx,
        {
          ma: 'don_khong_dong',
          ten: 'Đơn hàng không có dòng dịch vụ',
          muc: 'trung_binh',
          doi_tuong: 'sales.don_hang',
        },
        sql`select d.id, d.code as ma, k.ten_dn as ten from sales.don_hang d
            left join crm.khach_hang k on k.id = d.khach_hang_id
            where d.deleted_at is null and coalesce(d.trang_thai, '') <> 'huy'
              and not exists (select 1 from sales.chi_tiet_don l
                where l.don_hang_id = d.id and l.deleted_at is null)`,
      ),
      await tepHong(tx),
      await itAdmin(tx),
    ];
  }
}
