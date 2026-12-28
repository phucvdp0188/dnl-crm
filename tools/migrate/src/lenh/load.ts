import { readFileSync } from 'node:fs';
import path from 'node:path';
import type pg from 'pg';
import {
  bat_dau_run,
  dinh_danh,
  ghi_issue,
  ket_thuc_run,
  kieu_cot,
  tao_pool,
  ten_bang,
} from '../db.js';
import { doc_jsonl, doc_manifest, doc_thu_muc_csv, kiem_tra_nguon } from '../io.js';
import type { Issue } from '../issue.js';
import { CAI_DAT_DUOC_CHUYEN, che_sheet } from '../mapping/cai-dat.js';
import { BANG } from '../mapping/spec.js';
import {
  TEN_ISSUES,
  TEN_MA_TRAN,
  TEN_SEQ_JSON,
  type BanGhi,
  type MaTranQuyen,
  type SeqBang,
} from './transform.js';

/** Bảng cha (có `code`) theo thứ tự nạp. FK hoãn tới cuối transaction nên thứ tự chỉ để dễ đọc log. */
export const BANG_CHA = [
  // Đối tác, người giới thiệu (K18): `sys.users.doi_tac_id` trỏ tới đối tác.
  'crm.doi_tac',
  'crm.nguoi_gioi_thieu',
  'sys.users',
  'sys.danh_muc',
  'sys.cai_dat',
  'sales.dich_vu',
  'crm.lien_he',
  'crm.khach_hang',
  'crm.kh_lien_he',
  'crm.kh_dich_vu',
  'crm.chu_ky_so',
  'crm.dich_vu_co_han',
  // K08: gói hóa đơn điện tử, cơ quan quản lý của khách.
  'crm.goi_hddt',
  'crm.co_quan_quan_ly',
  'crm.co_hoi',
  'crm.co_hoi_hoat_dong',
  'sales.bao_gia',
  'sales.don_hang',
  'sales.chi_tiet_don',
  'sales.hop_dong',
  'sales.bac_thang',
  'sales.mau_van_ban',
  'fin.hoa_don_thang',
  // `fin.cong_no` phải nạp trước `fin.thanh_toan` (phan_bo_thanh_toan.cong_no_id trỏ vào đây).
  'fin.cong_no',
  'fin.thanh_toan',
  'fin.hoa_hong',
  'sales.gioi_thieu_dt',
  'crm.khao_sat',
  'crm.zns_mau',
  'crm.zns_chien_dich',
  'crm.zns_gui',
  'fin.doi_chieu',
  'fin.nhac_no',
  'fin.gia_han_tt',
  'fin.rui_ro_no',
  'ops.du_an',
  'ops.cong_viec',
  'ops.mau_du_an',
  // Việc định kỳ, báo cáo thuế (ADR-008). `ops.cong_viec` trỏ mẫu và phiếu: FK hoãn tới cuối.
  'ops.lich_nghia_vu',
  'ops.mau_cong_viec',
  'sys.quy_trinh_duyet',
  'sys.mang_nghiep_vu',
  'sys.he_thong_tk',
  'sys.mau_tk',
  'ops.ho_so_chung_tu',
  'ops.bao_cao',
  'ops.bao_cao_lich_su',
  'ops.bao_cao_yeu_cau',
  'ops.khoa_so',
  'ops.pmkt_thong_tin',
  'fin.no_thue',
  'fin.no_bao_hiem',
  'ops.cong_viec_email_kh',
  'ops.cong_viec_binh_luan',
  'ops.du_an_binh_luan',
  // Đề xuất nội bộ (K22).
  'ops.loai_de_xuat',
  'ops.de_xuat',
  'ops.de_xuat_binh_luan',
  // Báo cáo công việc, mẫu bàn giao (K23).
  'ops.bao_cao_nv',
  'ops.mau_ban_giao',
  // Zalo (S7-M3 lát d): lịch sử tin Zalo và trao đổi với khách.
  'crm.zalo_su_kien',
  'crm.trao_doi',
  // Website (S7-M3 lát c): thẻ `[WEB:ref]` tách từ ghi chú cơ hội.
  'crm.web_lead',
  // Lương, thù lao, KPI (K26).
  'hr.cau_hinh_3p',
  'hr.don_gia_cong_doan',
  'hr.che_do_luong',
  'hr.cong_thang',
  'hr.bang_luong',
  'hr.bang_kpi_ke_toan',
] as const;

/** Bảng con: tên → [bảng cha, cột khóa ngoại về cha]. */
export const BANG_CON: Record<string, [string, string]> = Object.fromEntries(
  BANG.flatMap((b) => (b.con ?? []).map((c) => [c.dich, [b.dich, c.cha] as [string, string]])),
);

export interface ThongKeNap {
  them: number;
  sua: number;
  xoa: number;
}

/**
 * Cột có biểu thức riêng khi chèn. `e` là dòng đang có trong DB (left join theo code).
 * - created_at: nguồn trống thì giữ giá trị cũ, chưa có thì now().
 * - users: không ghi đè mật khẩu đã băm lại argon2id trên hệ mới; lần đăng nhập lấy mốc mới hơn.
 */
function bieu_thuc(bang: string, cot: string): string | undefined {
  if (cot === 'created_at') return 'coalesce(x.created_at, e.created_at, now())';
  if (bang !== 'sys.users') return undefined;
  if (cot === 'role_id') return '(select r.id from sys.roles r where r.code = x.role_id)';
  if (['password_hash', 'password_salt', 'password_algo'].includes(cot)) {
    return `case when e.password_algo = 'argon2id' then e.${cot} else x.${cot} end`;
  }
  if (cot === 'must_change_password') {
    return `case when e.password_algo = 'argon2id' then e.must_change_password else x.must_change_password end`;
  }
  if (cot === 'last_login_at') return 'greatest(x.last_login_at, e.last_login_at)';
  return undefined;
}

/** Kiểu dùng trong `jsonb_to_recordset` (cột có biểu thức riêng có thể khác kiểu đích). */
function kieu_nhan(bang: string, cot: string, kieu: string): string {
  if (bang === 'sys.users' && cot === 'role_id') return 'text';
  return kieu;
}

export interface TrungMa {
  bang: string;
  code: string;
}

/**
 * Mã có trong nguồn và trong DB (kể cả đã xóa mềm) nhưng không do ETL nạp: dòng đó được tạo
 * trên hệ mới, còn hệ cũ cấp cùng mã cho bản ghi khác (ADR-005, bổ sung S4a).
 */
export async function tim_trung_ma(
  c: pg.ClientBase,
  du_lieu: ReadonlyMap<string, readonly BanGhi[]>,
): Promise<TrungMa[]> {
  const kq: TrungMa[] = [];
  for (const bang of BANG_CHA) {
    const codes = (du_lieu.get(bang) ?? []).map((d) => String(d.code));
    if (codes.length === 0) continue;
    const { rows } = await c.query<{ code: string }>(
      `select t.code from ${ten_bang(bang)} t
        where t.code = any($1::text[])
          and not exists (select 1 from mig.load_ledger l where l.bang = $2 and l.code = t.code)
        order by t.code`,
      [codes, bang],
    );
    for (const r of rows) kq.push({ bang, code: r.code });
  }
  return kq;
}

/**
 * Unique một phần không hoãn được, mà khóa có thể đổi từ mã này sang mã khác giữa hai lần export:
 * dòng đang giữ khóa cũ phải nhả trước, nếu không upsert từng dòng sẽ vi phạm unique.
 */
const NHUONG_KHOA: Record<string, { khoa: string[]; dang_giu: string; nha: string }> = {
  'ops.mau_cong_viec': {
    khoa: ['sinh_ho_so_chung_tu'],
    dang_giu: 't.sinh_ho_so_chung_tu',
    nha: 'sinh_ho_so_chung_tu = false',
  },
  'ops.cong_viec': {
    khoa: ['loai', 'khach_hang_id', 'mau_cong_viec_id', 'ky'],
    dang_giu: `t.loai = 'dinh_ky' and t.mau_cong_viec_id is not null`,
    nha: 'mau_cong_viec_id = null',
  },
};

async function upsert_cha(
  c: pg.ClientBase,
  bang: string,
  ds: readonly BanGhi[],
): Promise<ThongKeNap> {
  const kq: ThongKeNap = { them: 0, sua: 0, xoa: 0 };
  if (ds.length === 0) return kq;
  const kieu = await kieu_cot(c, bang);
  const cot = Object.keys(ds[0]!);
  for (const k of new Set(ds.flatMap((d) => Object.keys(d)))) {
    if (!kieu.has(k)) throw new Error(`Cột ${k} không có trong ${bang}: spec và schema lệch nhau`);
    if (!cot.includes(k)) cot.push(k);
  }
  const du_lieu = cot.filter((k) => k !== 'id' && k !== 'code');
  const rs = cot.map((k) => `${dinh_danh(k)} ${kieu_nhan(bang, k, kieu.get(k)!)}`).join(', ');
  const chon = cot.map((k) => bieu_thuc(bang, k) ?? `x.${dinh_danh(k)}`).join(', ');
  const dat = du_lieu.map((k) => `${dinh_danh(k)} = excluded.${dinh_danh(k)}`).join(', ');
  const cu = du_lieu.map((k) => `t.${dinh_danh(k)}`).join(', ');
  const moi = du_lieu.map((k) => `excluded.${dinh_danh(k)}`).join(', ');

  // Ghi sổ dòng do ETL nạp và xóa mềm dòng nay không còn ở nguồn **trước** khi chèn: một số bảng có
  // unique theo khóa nghiệp vụ chứ không theo `code` (`hoa_don_thang (khach_hang_id, ky)`,
  // `cong_no (khach_hang_id, ma_dv, ky)`, `rui_ro_no (khach_hang_id)`). Hệ cũ xóa một dòng rồi lập lại
  // dòng khác cho cùng khóa nghiệp vụ thì chèn trước xóa sẽ vi phạm unique. Xóa trước thì không.
  const codes = ds.map((d) => String(d.code));
  await c.query(
    `insert into mig.load_ledger (bang, code) select $1, unnest($2::text[]) on conflict do nothing`,
    [bang, codes],
  );
  const xoa = await c.query(
    `update ${ten_bang(bang)} t
        set deleted_at = now(), version = t.version + 1, updated_at = now()
       from mig.load_ledger l
      where l.bang = $1 and l.code = t.code and t.deleted_at is null and t.code <> all($2::text[])`,
    [bang, codes],
  );
  kq.xoa = xoa.rowCount ?? 0;

  const da_sua = new Set<string>();
  const nhuong = NHUONG_KHOA[bang];
  if (nhuong) {
    const { khoa } = nhuong;
    const { rows } = await c.query<{ code: string }>(
      `update ${ten_bang(bang)} t
          set ${nhuong.nha}, version = t.version + 1, updated_at = now()
         from jsonb_to_recordset($1::jsonb)
              as x(code text, ${khoa.map((k) => `${dinh_danh(k)} ${kieu.get(k)!}`).join(', ')})
        where t.code = x.code and t.deleted_at is null and ${nhuong.dang_giu}
          and row(${khoa.map((k) => `t.${dinh_danh(k)}`).join(', ')})
              is distinct from row(${khoa.map((k) => `x.${dinh_danh(k)}`).join(', ')})
      returning t.code`,
      [JSON.stringify(ds)],
    );
    for (const r of rows) da_sua.add(r.code);
  }

  const sql = `
    insert into ${ten_bang(bang)} as t (${cot.map(dinh_danh).join(', ')})
    select ${chon}
      from jsonb_to_recordset($1::jsonb) as x(${rs})
      left join ${ten_bang(bang)} e on e.code = x.code
    on conflict (code) do update
      set ${dat}, deleted_at = null, version = t.version + 1, updated_at = now()
      where row(${cu}) is distinct from row(${moi}) or t.deleted_at is not null
    returning t.code, (xmax = 0) as them`;
  for (let i = 0; i < ds.length; i += 1000) {
    const { rows } = await c.query<{ code: string; them: boolean }>(sql, [
      JSON.stringify(ds.slice(i, i + 1000)),
    ]);
    for (const r of rows) {
      if (r.them) kq.them++;
      else da_sua.add(r.code);
    }
  }
  kq.sua = da_sua.size;
  return kq;
}

async function upsert_con(
  c: pg.ClientBase,
  bang: string,
  cha: string,
  ds: readonly BanGhi[],
  id_cha: readonly string[],
): Promise<ThongKeNap> {
  const kq: ThongKeNap = { them: 0, sua: 0, xoa: 0 };
  const kieu = await kieu_cot(c, bang);
  const cot = [...new Set(['id', cha, 'stt', ...ds.flatMap((d) => Object.keys(d))])];
  for (const k of cot) {
    if (!kieu.has(k)) throw new Error(`Cột ${k} không có trong ${bang}: spec và schema lệch nhau`);
  }
  const du_lieu = cot.filter((k) => k !== 'id' && k !== cha && k !== 'stt');
  if (ds.length > 0) {
    const rs = cot.map((k) => `${dinh_danh(k)} ${kieu.get(k)!}`).join(', ');
    const dat = du_lieu.map((k) => `${dinh_danh(k)} = excluded.${dinh_danh(k)}`).join(', ');
    const sql = `
      insert into ${ten_bang(bang)} as t (${cot.map(dinh_danh).join(', ')})
      select ${cot.map((k) => `x.${dinh_danh(k)}`).join(', ')}
        from jsonb_to_recordset($1::jsonb) as x(${rs})
      on conflict (${dinh_danh(cha)}, stt) do update
        set ${dat}, updated_at = now()
        where row(${du_lieu.map((k) => `t.${dinh_danh(k)}`).join(', ')})
              is distinct from row(${du_lieu.map((k) => `excluded.${dinh_danh(k)}`).join(', ')})
      returning (xmax = 0) as them`;
    for (let i = 0; i < ds.length; i += 1000) {
      const { rows } = await c.query<{ them: boolean }>(sql, [
        JSON.stringify(ds.slice(i, i + 1000)),
      ]);
      for (const r of rows) {
        if (r.them) kq.them++;
        else kq.sua++;
      }
    }
  }
  // Phần tử không còn trong JSON nguồn của các dòng cha do ETL nạp.
  const xoa = await c.query(
    `delete from ${ten_bang(bang)} t
      where t.${dinh_danh(cha)} = any($1::uuid[])
        and not exists (
          select 1 from jsonb_to_recordset($2::jsonb) as x(p uuid, stt integer)
           where x.p = t.${dinh_danh(cha)} and x.stt = t.stt)`,
    [id_cha, JSON.stringify(ds.map((d) => ({ p: d[cha], stt: d.stt })))],
  );
  kq.xoa = xoa.rowCount ?? 0;
  return kq;
}

/** Thay khóa tất định bằng khóa đang có trong DB khi một mã đã tồn tại với id khác. */
function doi_khoa(ds: BanGhi[], map: Map<string, string>): void {
  if (map.size === 0) return;
  // Đệ quy cả object: id người, khách nằm trong `buoc`, `du_lieu` của đề xuất.
  const doi = (v: unknown): unknown => {
    if (typeof v === 'string') return map.get(v) ?? v;
    if (Array.isArray(v)) return v.map(doi);
    if (v === null || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, doi(x)]));
  };
  for (const d of ds) for (const k of Object.keys(d)) d[k] = doi(d[k]);
}

/**
 * Mã đã có trong DB với id khác khóa tất định (seed tạo trước) → dùng id đang có, ở mọi chỗ trỏ tới.
 * `verify` gọi cùng hàm này để so đúng khóa đã nạp.
 */
export async function doi_theo_ma_da_co(
  c: pg.ClientBase,
  du_lieu: ReadonlyMap<string, BanGhi[]>,
): Promise<void> {
  const doi = new Map<string, string>();
  for (const b of BANG_CHA) {
    const ds = du_lieu.get(b) ?? [];
    if (ds.length === 0) continue;
    const { rows } = await c.query<{ code: string; id: string }>(
      `select code, id from ${ten_bang(b)} where code = any($1::text[])`,
      [ds.map((d) => String(d.code))],
    );
    const id_cua = new Map(ds.map((d) => [String(d.code), String(d.id)]));
    for (const r of rows) if (id_cua.get(r.code) !== r.id) doi.set(id_cua.get(r.code)!, r.id);
  }
  for (const ds of du_lieu.values()) doi_khoa(ds, doi);
}

async function nap_ma_tran(c: pg.ClientBase, mt: MaTranQuyen): Promise<number> {
  let doi = 0;
  for (const [vt, ds] of Object.entries(mt.vai_tro)) {
    const xoa = await c.query(
      `delete from sys.role_permissions rp using sys.roles r
        where rp.role_id = r.id and r.code = $1 and rp.permission_code <> all($2::text[])`,
      [vt, ds],
    );
    const them = await c.query(
      `insert into sys.role_permissions (role_id, permission_code)
       select r.id, p from sys.roles r, unnest($2::text[]) p where r.code = $1
       on conflict do nothing`,
      [vt, ds],
    );
    doi += (xoa.rowCount ?? 0) + (them.rowCount ?? 0);
  }
  // Admin có mọi quyền, nhà cung cấp không có quyền nào (Config.js:PERMISSIONS).
  const ad = await c.query(
    `insert into sys.role_permissions (role_id, permission_code)
     select r.id, p.code from sys.roles r, sys.permissions p where r.code = 'AD'
     on conflict do nothing`,
  );
  const ncc = await c.query(
    `delete from sys.role_permissions rp using sys.roles r where rp.role_id = r.id and r.code = 'NCC'`,
  );
  for (const [ma, mo_ta] of Object.entries(mt.mo_ta)) {
    if (mo_ta === '') continue;
    const r = await c.query(
      `update sys.permissions set mo_ta = $2 where code = $1 and mo_ta is distinct from $2`,
      [ma, mo_ta],
    );
    doi += r.rowCount ?? 0;
  }
  return doi + (ad.rowCount ?? 0) + (ncc.rowCount ?? 0);
}

/**
 * Cấu hình Bảng việc không có mã: khóa theo `tu_ky`. Chỉ ghi đè dòng do ETL tạo (`nguoi_tao` trống),
 * không đụng cấu hình người dùng lưu trên hệ mới.
 */
async function nap_cau_hinh_bang_viec(
  c: pg.ClientBase,
  ds: readonly BanGhi[],
): Promise<ThongKeNap> {
  const kq: ThongKeNap = { them: 0, sua: 0, xoa: 0 };
  const cot = ['tu_ky', 'nhom', 'cot', 'buoc', 'duyet_muc', 'so', 'ghi_chu'];
  const kieu = await kieu_cot(c, 'sys.cau_hinh_bang_viec');
  for (const d of ds) {
    const du_lieu = cot.slice(1);
    // Dữ liệu cũ hơn xuất hiện ở lần chạy sau thì `tu_ky` lùi lại: bỏ dòng ETL trước đó (id cố định
    // `id_cua_ma(…, 'he_cu')`; `ghi_chu` đổi theo có hay không có cài đặt nên không dùng để nhận dòng).
    const xoa = await c.query(
      `delete from sys.cau_hinh_bang_viec
        where nguoi_tao is null and id = $1 and tu_ky <> $2`,
      [d.id, d.tu_ky],
    );
    kq.xoa += xoa.rowCount ?? 0;
    const { rows } = await c.query<{ them: boolean }>(
      `insert into sys.cau_hinh_bang_viec as t (id, ${cot.map(dinh_danh).join(', ')})
       select x.id, ${cot.map((k) => `x.${dinh_danh(k)}`).join(', ')}
         from jsonb_to_recordset($1::jsonb)
              as x(id uuid, ${cot.map((k) => `${dinh_danh(k)} ${kieu.get(k)!}`).join(', ')})
       on conflict (tu_ky) do update
         set ${du_lieu.map((k) => `${dinh_danh(k)} = excluded.${dinh_danh(k)}`).join(', ')}
         where t.nguoi_tao is null
           and row(${du_lieu.map((k) => `t.${dinh_danh(k)}`).join(', ')})
               is distinct from row(${du_lieu.map((k) => `excluded.${dinh_danh(k)}`).join(', ')})
       returning (xmax = 0) as them`,
      [JSON.stringify([d])],
    );
    for (const r of rows) {
      if (r.them) kq.them++;
      else kq.sua++;
    }
  }
  return kq;
}

async function nap_seq(c: pg.ClientBase, ds: readonly SeqBang[]): Promise<void> {
  for (const s of ds) {
    const bang = [s.bang, ...(s.bang === 'sys.danh_muc' ? ['sys.cai_dat'] : [])];
    const { rows } = await c.query<{ m: string | null }>(
      `select max(n) as m from (${bang
        .map(
          (b) => `select substring(code from ${s.tien_to.length + 1})::bigint as n
                    from ${ten_bang(b)} where code ~ ('^' || $1 || '[0-9]+$')`,
        )
        .join(' union all ')}) q`,
      [s.tien_to],
    );
    const ke = Math.max(Number(rows[0]?.m ?? 0), s.seq ?? 0) + 1;
    await c.query(
      `insert into sys.code_sequence as t (bang, tien_to, do_dem, gia_tri_ke) values ($1, $2, $3, $4)
       on conflict (bang) do update
         set gia_tri_ke = greatest(t.gia_tri_ke, excluded.gia_tri_ke), tien_to = excluded.tien_to,
             do_dem = excluded.do_dem, updated_at = now()
       where greatest(t.gia_tri_ke, excluded.gia_tri_ke) <> t.gia_tri_ke
          or t.tien_to <> excluded.tien_to or t.do_dem <> excluded.do_dem`,
      [s.bang, s.tien_to, s.do_dem, ke],
    );
  }
}

/** Nạp nguyên văn CSV nguồn vào `staging.<Sheet>` (cột text) để đối soát bằng SQL. */
async function nap_staging(c: pg.ClientBase, thu_muc: string): Promise<void> {
  await c.query('create schema if not exists staging');
  for (const [ten, tho] of doc_thu_muc_csv(thu_muc)) {
    // Thư mục extract tạo bằng bản ETL cũ còn bí mật trong cài đặt.
    const s = che_sheet(tho);
    if (!/^[A-Za-z_]+$/.test(ten)) continue;
    const bang = `staging.${dinh_danh(ten)}`;
    const cot = s.cot.filter((x) => x !== '');
    await c.query(`drop table if exists ${bang}`);
    await c.query(`create table ${bang} (${cot.map((x) => `${dinh_danh(x)} text`).join(', ')})`);
    for (let i = 0; i < s.dong.length; i += 1000) {
      await c.query(
        `insert into ${bang} select * from jsonb_populate_recordset(null::${bang}, $1::jsonb)`,
        [JSON.stringify(s.dong.slice(i, i + 1000))],
      );
    }
  }
}

/**
 * Xóa **hẳn** cài đặt do ETL đã nạp mà không thuộc danh sách được chuyển (bản ETL cũ chép cả bí
 * mật): xóa mềm thì giá trị vẫn nằm trong bảng. Dòng tạo trên hệ mới không bị đụng.
 */
async function xoa_cai_dat_cam(c: pg.ClientBase): Promise<number> {
  const r = await c.query(
    `delete from sys.cai_dat t using mig.load_ledger l
      where l.bang = 'sys.cai_dat' and l.code = t.code and t.ten <> all($1::text[])`,
    [CAI_DAT_DUOC_CHUYEN],
  );
  return r.rowCount ?? 0;
}

export interface TuyChonLoad {
  vao: string;
  nguon?: string;
  cho_phep_du_lieu_that?: boolean;
  database_url?: string;
}

export interface KetQuaLoad {
  run_id: string;
  thong_ke: Record<string, ThongKeNap>;
  quyen_doi: number;
  so_issue: number;
}

/**
 * Lệnh `load`: nạp kết quả transform trong một transaction, upsert theo `code`.
 * Dừng nếu một mã trùng với dòng không do ETL nạp (`tim_trung_ma`).
 * Chạy lại trên cùng dữ liệu không đổi gì (không tăng version, không đổi updated_at).
 */
export async function lenh_load(tc: TuyChonLoad): Promise<KetQuaLoad> {
  const m = doc_manifest(tc.vao);
  kiem_tra_nguon(m, !!tc.cho_phep_du_lieu_that);
  const pool = tao_pool(tc.database_url ?? process.env.DATABASE_URL);
  try {
    const run_id = await bat_dau_run(pool, 'load', {
      nguon: m.nguon,
      thu_muc: path.basename(tc.vao),
    });
    const issues = doc_jsonl<Issue>(path.join(tc.vao, TEN_ISSUES));
    await ghi_issue(pool, run_id, issues);
    const thong_ke: Record<string, ThongKeNap> = {};
    let quyen_doi = 0;
    const c = await pool.connect();
    try {
      await c.query('begin');
      await c.query(`set local timezone = 'Asia/Ho_Chi_Minh'`);
      await c.query('set constraints all deferred');
      const roles = await c.query(`select count(*)::int as n from sys.roles`);
      if (roles.rows[0].n === 0) {
        throw new Error('Chưa có vai trò. Chạy "pnpm --filter @dnl/api db:seed" trước khi load.');
      }
      const du_lieu = new Map<string, BanGhi[]>();
      for (const b of [...BANG_CHA, ...Object.keys(BANG_CON)]) {
        du_lieu.set(b, doc_jsonl<BanGhi>(path.join(tc.vao, `${b}.jsonl`)));
      }
      // Hệ mới chờ cấp mã tới khi nạp xong, để không chen dòng mới vào giữa lúc kiểm và lúc ghi.
      await c.query('lock table sys.code_sequence in exclusive mode');
      const trung = await tim_trung_ma(c, du_lieu);
      if (trung.length > 0) {
        await ghi_issue(
          pool,
          run_id,
          trung.map((t) => ({
            buoc: 'load',
            muc_do: 'loi',
            bang: t.bang,
            code: t.code,
            ma_loi: 'trung_ma_he_moi',
            thong_diep: 'Mã đã dùng cho bản ghi tạo trên hệ mới, không nạp đè',
          })),
        );
        const vd = trung.slice(0, 10).map((t) => `${t.bang} ${t.code}`);
        throw new Error(
          `Dừng nạp, không đổi dữ liệu: ${trung.length} mã trùng với bản ghi tạo trên hệ mới ` +
            `(${vd.join(', ')}${trung.length > vd.length ? ', …' : ''}). ` +
            'Xem mig.migration_issue và ADR-005 "Bổ sung S4a (ETL)".',
        );
      }
      if (tc.nguon) await nap_staging(c, tc.nguon);

      await doi_theo_ma_da_co(c, du_lieu);

      const da_xoa = await xoa_cai_dat_cam(c);
      for (const b of BANG_CHA) thong_ke[b] = await upsert_cha(c, b, du_lieu.get(b)!);
      thong_ke['sys.cai_dat']!.xoa += da_xoa;
      for (const [b, [cha, cot]] of Object.entries(BANG_CON)) {
        const id_cha = du_lieu.get(cha)!.map((d) => String(d.id));
        thong_ke[b] = await upsert_con(c, b, cot, du_lieu.get(b)!, id_cha);
      }
      thong_ke['sys.cau_hinh_bang_viec'] = await nap_cau_hinh_bang_viec(
        c,
        doc_jsonl<BanGhi>(path.join(tc.vao, 'sys.cau_hinh_bang_viec.jsonl')),
      );
      const mt = JSON.parse(
        readFileSync(path.join(tc.vao, TEN_MA_TRAN), 'utf8'),
      ) as MaTranQuyen | null;
      if (mt) quyen_doi = await nap_ma_tran(c, mt);
      await nap_seq(
        c,
        JSON.parse(readFileSync(path.join(tc.vao, TEN_SEQ_JSON), 'utf8')) as SeqBang[],
      );
      await c.query('commit');
    } catch (e) {
      await c.query('rollback').catch(() => undefined);
      await ket_thuc_run(pool, run_id, 'loi', { loi: String(e) });
      throw e;
    } finally {
      c.release();
    }
    await ket_thuc_run(pool, run_id, 'xong', { thong_ke, quyen_doi });
    return { run_id, thong_ke, quyen_doi, so_issue: issues.length };
  } finally {
    await pool.end();
  }
}
