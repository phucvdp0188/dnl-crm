import { da_thu, tinh_don } from '@dnl/domain';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type pg from 'pg';
import { chuan_tien } from '../chuan-hoa.js';
import { bat_dau_run, ghi_issue, ket_thuc_run, tao_pool, ten_bang } from '../db.js';
import { doc_jsonl, doc_thu_muc_csv, type Dong, type Sheet } from '../io.js';
import { SoIssue, type Issue } from '../issue.js';
import { BANG } from '../mapping/spec.js';
import { BANG_CHA, BANG_CON, tim_trung_ma } from './load.js';
import {
  TEN_ISSUES,
  TEN_MA_TRAN,
  TEN_THONG_KE,
  type BanGhi,
  type MaTranQuyen,
  type ThongKeSheet,
} from './transform.js';

/**
 * Lệnh `verify` (ADR-005 bước 6): đối soát nguồn ↔ kết quả transform ↔ DB.
 * PASS khi mọi kiểm tra đạt và không có issue mức `loi` từ các bước trước.
 */

export type KetQuaKiem = 'PASS' | 'FAIL';

export interface MucKiem {
  ten: string;
  ket_qua: KetQuaKiem;
  chi_tiet: string[];
}

const lay_sheet = (nguon: Map<string, Sheet>, ten: string): Dong[] => [
  ...(nguon.get(ten)?.dong ?? []),
  ...(ten === 'CongViec' ? (nguon.get('CongViec_LT')?.dong ?? []) : []),
];

/** Đếm dòng: nguồn = nạp + bỏ (có issue); DB = kết quả transform; không còn dòng ETL thừa. */
async function kiem_so_dong(
  c: pg.ClientBase,
  nguon: Map<string, Sheet>,
  tf: Map<string, BanGhi[]>,
  tk: Record<string, ThongKeSheet>,
): Promise<MucKiem> {
  const loi: string[] = [];
  const bang_cua_sheet = (sheet: string, dich: string) =>
    sheet === 'CH_DanhMuc' ? ['sys.danh_muc', 'sys.cai_dat'] : [dich];
  for (const b of BANG) {
    const so_nguon = lay_sheet(nguon, b.sheet).length;
    const bang = bang_cua_sheet(b.sheet, b.dich);
    const so_tf = bang.reduce((s, x) => s + (tf.get(x)?.length ?? 0), 0);
    const so_bo = tk[b.sheet]?.so_bo ?? 0;
    if (so_nguon !== so_tf + so_bo) {
      loi.push(`${b.sheet}: nguồn ${so_nguon} ≠ nạp ${so_tf} + bỏ ${so_bo}`);
    }
    for (const x of bang) {
      const codes = (tf.get(x) ?? []).map((d) => String(d.code));
      const { rows } = await c.query<{ co: number; thua: number }>(
        `select
           (select count(*)::int from ${ten_bang(x)} where code = any($1::text[]) and deleted_at is null) as co,
           (select count(*)::int from ${ten_bang(x)} t join mig.load_ledger l on l.bang = $2 and l.code = t.code
             where t.deleted_at is null and t.code <> all($1::text[])) as thua`,
        [codes, x],
      );
      if (rows[0]!.co !== codes.length)
        loi.push(`${x}: DB ${rows[0]!.co} ≠ transform ${codes.length}`);
      if (rows[0]!.thua > 0) loi.push(`${x}: ${rows[0]!.thua} dòng ETL cũ chưa xóa mềm`);
    }
  }
  for (const [con, [cha, cot]] of Object.entries(BANG_CON)) {
    const ids = (tf.get(cha) ?? []).map((d) => String(d.id));
    const { rows } = await c.query<{ n: number }>(
      `select count(*)::int as n from ${ten_bang(con)} where "${cot}" = any($1::uuid[])`,
      [ids],
    );
    const mong = tf.get(con)?.length ?? 0;
    if (rows[0]!.n !== mong) loi.push(`${con}: DB ${rows[0]!.n} ≠ transform ${mong}`);
  }
  return { ten: 'so_dong', ket_qua: loi.length ? 'FAIL' : 'PASS', chi_tiet: loi };
}

/** Không mã nào của nguồn đang thuộc dòng tạo trên hệ mới (khi đó `load` sẽ dừng). */
async function kiem_trung_ma(c: pg.ClientBase, tf: Map<string, BanGhi[]>): Promise<MucKiem> {
  const loi = (await tim_trung_ma(c, tf)).map(
    (t) => `${t.bang} ${t.code}: trùng mã với bản ghi tạo trên hệ mới`,
  );
  return { ten: 'trung_ma', ket_qua: loi.length ? 'FAIL' : 'PASS', chi_tiet: loi.slice(0, 50) };
}

type TongNhom = Map<string, bigint>;

function cong(m: TongNhom, khoa: string, v: string | null | undefined) {
  if (v == null) return;
  m.set(khoa, (m.get(khoa) ?? 0n) + BigInt(v));
}

function so_sanh_tong(ten: string, nguon: TongNhom, db: TongNhom, loi: string[]) {
  for (const k of new Set([...nguon.keys(), ...db.keys()])) {
    const a = nguon.get(k) ?? 0n;
    const b = db.get(k) ?? 0n;
    if (a !== b) loi.push(`${ten} [${k}]: nguồn ${a} ≠ DB ${b}`);
  }
}

/** Tổng tiền theo kỳ và khách (ADR-005), chỉ trên các dòng được nạp. */
async function kiem_tong_tien(
  c: pg.ClientBase,
  nguon: Map<string, Sheet>,
  tf: Map<string, BanGhi[]>,
): Promise<MucKiem> {
  const loi: string[] = [];
  const da_nap = (bang: string) => new Set((tf.get(bang) ?? []).map((d) => String(d.code)));
  const ky = (ngay: string | undefined) => (ngay ?? '').trim().slice(0, 7) || '-';

  const kiem = async (
    ten: string,
    sheet: string,
    khoa: string,
    bang: string,
    cot_nguon: string,
    cot_db: string,
    nhom_nguon: (d: Dong) => string,
    nhom_db: string,
  ) => {
    const nap = da_nap(bang);
    const a: TongNhom = new Map();
    for (const d of lay_sheet(nguon, sheet)) {
      if (!nap.has((d[khoa] ?? '').trim())) continue;
      cong(a, nhom_nguon(d), chuan_tien(d[cot_nguon] ?? '').gia_tri);
    }
    const { rows } = await c.query<{ k: string; s: string | null }>(
      `select ${nhom_db} as k, sum(t.${cot_db})::text as s
         from ${ten_bang(bang)} t left join crm.khach_hang kh on kh.id = t.khach_hang_id
        where t.code = any($1::text[]) group by 1`,
      [[...nap]],
    );
    const b: TongNhom = new Map();
    for (const r of rows) cong(b, r.k, r.s);
    so_sanh_tong(ten, a, b, loi);
  };
  const ma_kh = (d: Dong) => (d.MaKH ?? '').trim() || '-';
  const nhom_ky_kh = (cot_ngay: string) => (d: Dong) => `${ky(d[cot_ngay])}|${ma_kh(d)}`;
  const sql_ky_kh = (cot: string) =>
    `coalesce(to_char(t.${cot}, 'YYYY-MM'), '-') || '|' || coalesce(kh.code, '-')`;
  for (const [cn, cd] of [
    ['TongTien', 'tong_tien'],
    ['DaThu', 'da_thu'],
    ['ConLai', 'con_lai'],
  ] as const) {
    await kiem(
      `DonHang.${cn}`,
      'DonHang',
      'MaDon',
      'sales.don_hang',
      cn,
      cd,
      nhom_ky_kh('NgayDangKy'),
      sql_ky_kh('ngay_dang_ky'),
    );
  }
  await kiem(
    'ThanhToan.SoTien',
    'ThanhToan',
    'MaTT',
    'fin.thanh_toan',
    'SoTien',
    'so_tien',
    (d) => `${(d.Loai ?? '').trim()}|${ky(d.NgayTT)}|${ma_kh(d)}`,
    `coalesce(case t.loai when 'thu' then 'Thu' when 'chi' then 'Chi' end, '') || '|' || ${sql_ky_kh('ngay_tt')}`,
  );
  await kiem(
    'ChiTietDon.ThanhTien',
    'ChiTietDon',
    'ID',
    'sales.chi_tiet_don',
    'ThanhTien',
    'thanh_tien',
    ma_kh,
    `coalesce(kh.code, '-')`,
  );
  await kiem(
    'BaoGia.TongTien',
    'BaoGia',
    'MaBG',
    'sales.bao_gia',
    'TongTien',
    'tong_tien',
    ma_kh,
    `coalesce(kh.code, '-')`,
  );
  await kiem(
    'HopDong.GiaTri',
    'HopDong',
    'MaHD',
    'sales.hop_dong',
    'GiaTri',
    'gia_tri',
    ma_kh,
    `coalesce(kh.code, '-')`,
  );

  // Dòng báo giá và phân bổ thanh toán: tổng theo phiếu cha khớp JSON nguồn.
  const con = async (ten: string, bang: string, cha: string, cot_cha: string, tf_con: string) => {
    const a: TongNhom = new Map();
    const code_cua = new Map((tf.get(cha) ?? []).map((d) => [String(d.id), String(d.code)]));
    for (const d of tf.get(tf_con) ?? [])
      cong(a, code_cua.get(String(d[cot_cha]))!, d.so_tien as string | null);
    const { rows } = await c.query<{ k: string; s: string }>(
      `select p.code as k, sum(coalesce(t.so_tien, 0))::text as s from ${ten_bang(bang)} t
         join ${ten_bang(cha)} p on p.id = t."${cot_cha}" where p.code = any($1::text[]) group by 1`,
      [[...code_cua.values()]],
    );
    const b: TongNhom = new Map();
    for (const r of rows) cong(b, r.k, r.s);
    so_sanh_tong(ten, a, b, loi);
  };
  await con(
    'PhanBoThanhToan',
    'fin.phan_bo_thanh_toan',
    'fin.thanh_toan',
    'thanh_toan_id',
    'fin.phan_bo_thanh_toan',
  );
  {
    const a: TongNhom = new Map();
    const code_cua = new Map(
      (tf.get('sales.bao_gia') ?? []).map((d) => [String(d.id), String(d.code)]),
    );
    for (const d of tf.get('sales.bao_gia_dong') ?? []) {
      cong(a, code_cua.get(String(d.bao_gia_id))!, d.thanh_tien as string | null);
    }
    const { rows } = await c.query<{ k: string; s: string }>(
      `select p.code as k, sum(t.thanh_tien)::text as s from sales.bao_gia_dong t
         join sales.bao_gia p on p.id = t.bao_gia_id where p.code = any($1::text[]) group by 1`,
      [[...code_cua.values()]],
    );
    const b: TongNhom = new Map();
    for (const r of rows) cong(b, r.k, r.s);
    so_sanh_tong('BaoGia.ChiTiet', a, b, loi);
  }
  return { ten: 'tong_tien', ket_qua: loi.length ? 'FAIL' : 'PASS', chi_tiet: loi.slice(0, 50) };
}

/**
 * Số đã thu, còn lại, trạng thái thanh toán của đơn đã nạp có đúng công thức (`Sales.js:don_daThu_`,
 * `don_calc_`) không. Lệch ở đây là lệch có sẵn trong nguồn (đối soát nguồn ↔ DB do các mục khác
 * lo), nên chỉ cảnh báo, không làm verify FAIL.
 */
async function kiem_cong_thuc_don(
  c: pg.ClientBase,
  tf: Map<string, BanGhi[]>,
  issues: SoIssue,
): Promise<MucKiem> {
  const codes = (tf.get('sales.don_hang') ?? []).map((d) => String(d.code));
  const { rows: don } = await c.query<{
    id: string;
    code: string;
    trang_thai: string | null;
    tong_tien: string | null;
    gia_tri_gt: string | null;
    da_thu: string | null;
    con_lai: string | null;
    trang_thai_tt: string | null;
  }>(
    `select id, code, trang_thai, tong_tien, gia_tri_gt, da_thu, con_lai, trang_thai_tt
       from sales.don_hang where code = any($1::text[]) order by code`,
    [codes],
  );
  const { rows: phieu } = await c.query<{
    don_hang_id: string;
    loai: string | null;
    so_tien: string | null;
  }>(
    `select don_hang_id, loai, so_tien from fin.thanh_toan
      where deleted_at is null and don_hang_id is not null
        and (doi_tuong = 'khach_hang' or doi_tuong is null)`,
  );
  const phieu_cua = new Map<string, Array<{ loai: string | null; so_tien: number }>>();
  for (const p of phieu) {
    const ds = phieu_cua.get(p.don_hang_id) ?? [];
    ds.push({ loai: p.loai, so_tien: Number(p.so_tien) });
    phieu_cua.set(p.don_hang_id, ds);
  }

  const dong_rong = { thanh_tien: 0, tien_vat: 0, thanh_tien_nhap: 0, hhncc: 0, ncc_da_thu: false };
  const lech: string[] = [];
  for (const d of don) {
    // Công thức chạy trên tổng đang lưu: một dòng công ty bán, một dòng NCC thu trực tiếp.
    const t = tinh_don({
      trang_thai: d.trang_thai,
      co_nguoi_gioi_thieu: false,
      ty_le_hh: 0,
      hhngt_gt: 0,
      dong: [
        { ...dong_rong, ncc_thu: false, thanh_tien: Number(d.tong_tien) },
        { ...dong_rong, ncc_thu: true, thanh_tien: Number(d.gia_tri_gt) },
      ],
      da_thu: Number(d.da_thu),
      hh_da_nhan: 0,
    });
    const sai = [
      Number(d.da_thu) !== da_thu(phieu_cua.get(d.id) ?? []) && 'da_thu',
      Number(d.con_lai) !== t.con_lai && 'con_lai',
      d.trang_thai_tt !== t.trang_thai_tt && 'trang_thai_tt',
    ].filter((x): x is string => x !== false);
    if (sai.length === 0) continue;
    lech.push(`${d.code}: ${sai.join(', ')}`);
    issues.them({
      muc_do: 'canh_bao',
      bang: 'sales.don_hang',
      code: d.code,
      cot: sai.join(', '),
      ma_loi: 'lech_cong_thuc_don',
      thong_diep: 'Số thu, còn lại hoặc trạng thái thanh toán không khớp phiếu thu và công thức',
    });
  }
  return {
    ten: 'cong_thuc_don',
    ket_qua: 'PASS',
    chi_tiet: [`${don.length} đơn, ${lech.length} đơn lệch (cảnh báo)`, ...lech.slice(0, 50)],
  };
}

/** Khóa ngoại dạng mảng (Postgres không ràng buộc) và mã tham chiếu không có FK. */
async function kiem_khoa_ngoai(c: pg.ClientBase, issues: SoIssue): Promise<MucKiem> {
  const loi: string[] = [];
  const mang: Array<[string, string, string]> = [
    ['ops.du_an', 'thanh_vien', 'sys.users'],
    ['ops.cong_viec', 'nguoi_phoi_hop', 'sys.users'],
    ['ops.cong_viec', 'cho_viec', 'ops.cong_viec'],
  ];
  for (const [bang, cot, dich] of mang) {
    const { rows } = await c.query<{ n: number }>(
      `select count(*)::int as n from ${ten_bang(bang)} t, unnest(t.${cot}) v
        where not exists (select 1 from ${ten_bang(dich)} d where d.id = v)`,
    );
    if (rows[0]!.n > 0) loi.push(`${bang}.${cot}: ${rows[0]!.n} phần tử không có trong ${dich}`);
  }
  // MaDV không có FK (không duy nhất): chỉ cảnh báo.
  const ma_dv: Array<[string, string]> = [
    ['crm.kh_dich_vu', 'select t.code, t.ma_dv as v from crm.kh_dich_vu t'],
    ['sales.chi_tiet_don', 'select t.code, t.ma_dv as v from sales.chi_tiet_don t'],
    ['crm.co_hoi', 'select t.code, unnest(t.dich_vu) as v from crm.co_hoi t'],
  ];
  for (const [bang, sql] of ma_dv) {
    const { rows } = await c.query<{ code: string; v: string }>(
      `select q.code, q.v from (${sql}) q where q.v is not null
         and not exists (select 1 from sales.dich_vu d where d.ma_dv = q.v and d.deleted_at is null)`,
    );
    for (const r of rows) {
      issues.them({
        muc_do: 'canh_bao',
        bang,
        code: r.code,
        gia_tri: r.v,
        ma_loi: 'ma_dv_la',
        thong_diep: 'MaDV không có trong danh mục dịch vụ',
      });
    }
  }
  // Ràng buộc FK thật đã được Postgres kiểm khi commit; kiểm lại để báo rõ nếu có ai tắt trigger.
  const { rows } = await c.query<{ n: number }>(
    `select count(*)::int as n from pg_constraint con join pg_namespace n on n.oid = con.connamespace
      where con.contype = 'f' and not con.convalidated and n.nspname in ('sys','crm','sales','fin','ops')`,
  );
  if (rows[0]!.n > 0) loi.push(`${rows[0]!.n} khóa ngoại chưa được kiểm (NOT VALID)`);
  return { ten: 'khoa_ngoai', ket_qua: loi.length ? 'FAIL' : 'PASS', chi_tiet: loi };
}

function bang_bam(v: unknown): string {
  const sap = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(sap)
      : x && typeof x === 'object'
        ? Object.fromEntries(
            Object.keys(x as object)
              .sort()
              .map((k) => [k, sap((x as Record<string, unknown>)[k])]),
          )
        : x;
  return JSON.stringify(sap(v));
}

/** So một giá trị trong DB (qua `to_jsonb`) với giá trị transform. */
export function giong_nhau(db: unknown, tf: unknown, kieu: string): boolean {
  if (tf === null || tf === undefined) return db === null || db === undefined;
  if (db === null || db === undefined) return false;
  if (kieu.startsWith('timestamp')) return Date.parse(String(db)) === Date.parse(String(tf));
  if (
    kieu.startsWith('numeric') ||
    kieu === 'integer' ||
    kieu === 'smallint' ||
    kieu === 'bigint'
  ) {
    return Number(db) === Number(tf);
  }
  if (kieu === 'jsonb' || kieu.endsWith('[]')) return bang_bam(db) === bang_bam(tf);
  return String(db) === String(tf);
}

/** Mẫu tất định ~1% mỗi bảng (ít nhất 1 dòng): so từng trường DB với kết quả transform và nguồn. */
async function kiem_mau(
  c: pg.ClientBase,
  nguon: Map<string, Sheet>,
  tf: Map<string, BanGhi[]>,
  phan_tram: number,
): Promise<MucKiem> {
  const loi: string[] = [];
  let so_dong = 0;
  let so_truong = 0;
  for (const b of BANG) {
    const theo_code = new Map(lay_sheet(nguon, b.sheet).map((d) => [(d[b.khoa] ?? '').trim(), d]));
    for (const bang of b.sheet === 'CH_DanhMuc' ? ['sys.danh_muc', 'sys.cai_dat'] : [b.dich]) {
      const ds = tf.get(bang) ?? [];
      if (ds.length === 0) continue;
      const nguong = Math.max(1, Math.round((phan_tram / 100) * 256 * 256));
      let mau = ds.filter(
        (d) => createHash('sha256').update(String(d.code)).digest().readUInt16BE(0) < nguong,
      );
      if (mau.length === 0) mau = [ds[0]!];
      const { rows: kieu } = await c.query<{ ten: string; kieu: string }>(
        `select a.attname as ten, format_type(a.atttypid, a.atttypmod) as kieu from pg_attribute a
           join pg_class cl on cl.oid = a.attrelid join pg_namespace n on n.oid = cl.relnamespace
          where n.nspname = $1 and cl.relname = $2 and a.attnum > 0 and not a.attisdropped`,
        bang.split('.'),
      );
      const kieu_cua = new Map(kieu.map((r) => [r.ten, r.kieu]));
      const { rows } = await c.query<{ code: string; j: Record<string, unknown> }>(
        `select t.code, to_jsonb(t) as j from ${ten_bang(bang)} t where t.code = any($1::text[])`,
        [mau.map((d) => String(d.code))],
      );
      const db = new Map(rows.map((r) => [r.code, r.j]));
      for (const d of mau) {
        so_dong++;
        const r = db.get(String(d.code));
        if (!r) {
          loi.push(`${bang} ${String(d.code)}: không có trong DB`);
          continue;
        }
        for (const [k, v] of Object.entries(d)) {
          if (k === 'id' || k === 'created_at' || (bang === 'sys.users' && k === 'role_id'))
            continue;
          if (
            bang === 'sys.users' &&
            [
              'password_hash',
              'password_salt',
              'password_algo',
              'must_change_password',
              'last_login_at',
            ].includes(k) &&
            r.password_algo === 'argon2id'
          )
            continue;
          so_truong++;
          if (!giong_nhau(r[k], v, kieu_cua.get(k) ?? 'text')) {
            loi.push(
              `${bang} ${String(d.code)}.${k}: DB ${JSON.stringify(r[k])} ≠ ${JSON.stringify(v)}`,
            );
          }
        }
        // Cột giữ nguyên phải bằng đúng chuỗi gốc (bắt lỗi mất số 0, cắt chuỗi).
        const goc = theo_code.get(String(d.code));
        for (const [nguon_cot, dich, , qt] of b.cot) {
          if (!dich || !goc || dich === 'code') continue;
          if (qt !== 'giu' && qt !== 'giu!') continue;
          if (bang === 'sys.cai_dat') continue;
          const s = goc[nguon_cot] ?? '';
          const mong = s.trim() === '' ? null : s;
          if ((r[dich] ?? null) !== mong) {
            loi.push(
              `${bang} ${String(d.code)}.${dich}: DB ${JSON.stringify(r[dich])} ≠ nguồn ${JSON.stringify(mong)}`,
            );
          }
        }
      }
    }
  }
  return {
    ten: 'mau_1_phan_tram',
    ket_qua: loi.length ? 'FAIL' : 'PASS',
    chi_tiet: [`${so_dong} dòng, ${so_truong} trường`, ...loi.slice(0, 50)],
  };
}

/**
 * Cùng một người dùng thì hệ cũ (`Auth.js:scopeCustomers_`) và hệ mới (cây `quan_ly_truc_tiep`
 * theo `roles.pham_vi`, như `ScopeService`) thấy cùng tập khách.
 */
async function kiem_pham_vi(
  c: pg.ClientBase,
  nguon: Map<string, Sheet>,
  tf: Map<string, BanGhi[]>,
): Promise<MucKiem> {
  const loi: string[] = [];
  const nd_nap = new Set((tf.get('sys.users') ?? []).map((d) => String(d.code)));
  const kh_nap = new Set((tf.get('crm.khach_hang') ?? []).map((d) => String(d.code)));
  const nd = lay_sheet(nguon, 'NguoiDung').filter((d) => nd_nap.has((d.MaND ?? '').trim()));
  const kh = lay_sheet(nguon, 'KhachHang').filter((d) => kh_nap.has((d.MaKH ?? '').trim()));
  const nfc = (s: string | undefined) => (s ?? '').normalize('NFC').trim();
  const cap_duoi = new Map<string, string[]>();
  for (const u of nd) {
    const ql = (u.QuanLyTrucTiep ?? '').trim();
    if (ql) cap_duoi.set(ql, [...(cap_duoi.get(ql) ?? []), u.MaND!.trim()]);
  }
  const cay = (goc: string) => {
    const kq = new Set([goc]);
    const hang = [goc];
    while (hang.length) {
      for (const x of cap_duoi.get(hang.pop()!) ?? []) {
        if (kq.has(x)) continue; // dữ liệu lỗi có vòng quản lý
        kq.add(x);
        hang.push(x);
      }
    }
    return kq;
  };
  const cu = (u: Dong): Set<string> => {
    const vt = nfc(u.VaiTro);
    if (vt === 'Admin') return new Set(kh.map((k) => k.MaKH!.trim()));
    if (vt === 'Khách hàng') return new Set([(u.MaKH ?? '').trim()].filter((x) => kh_nap.has(x)));
    if (vt === 'Nhà cung cấp') return new Set();
    const us = vt === 'Nhân viên' ? new Set([u.MaND!.trim()]) : cay(u.MaND!.trim());
    return new Set(
      kh
        .filter((k) =>
          [k.NV_PhuTrach, k.TruongNhom, k.NV_PhapLy].some((x) => us.has((x ?? '').trim())),
        )
        .map((k) => k.MaKH!.trim()),
    );
  };
  for (const u of nd) {
    const { rows } = await c.query<{ code: string }>(
      `with recursive me as (
         select u.id, u.khach_hang_id, r.pham_vi from sys.users u join sys.roles r on r.id = u.role_id where u.code = $1),
       cay(id) as (
         select id from me
         union
         select u.id from sys.users u join cay on u.quan_ly_truc_tiep = cay.id
          where (select pham_vi from me) = 'cay_quan_ly')
       select kh.code from crm.khach_hang kh, me
        where kh.deleted_at is null and kh.code = any($2::text[]) and case me.pham_vi
          when 'tat_ca' then true
          when 'khach_hang' then kh.id = me.khach_hang_id
          when 'khong' then false
          else kh.nv_phu_trach in (select id from cay) or kh.truong_nhom in (select id from cay)
               or kh.nv_phap_ly in (select id from cay) end`,
      [u.MaND!.trim(), [...kh_nap]],
    );
    const moi = new Set(rows.map((r) => r.code));
    const a = cu(u);
    const thieu = [...a].filter((x) => !moi.has(x));
    const thua = [...moi].filter((x) => !a.has(x));
    if (thieu.length || thua.length) {
      loi.push(`${u.MaND}: hệ mới thiếu ${thieu.length}, thừa ${thua.length} khách so với hệ cũ`);
    }
  }
  return {
    ten: 'pham_vi',
    ket_qua: loi.length ? 'FAIL' : 'PASS',
    chi_tiet: [`${nd.length} người dùng`, ...loi],
  };
}

async function kiem_quyen(c: pg.ClientBase, mt: MaTranQuyen | null): Promise<MucKiem> {
  if (!mt) return { ten: 'phan_quyen', ket_qua: 'FAIL', chi_tiet: ['Không có CH_PhanQuyen'] };
  const loi: string[] = [];
  for (const [vt, ds] of Object.entries(mt.vai_tro)) {
    const { rows } = await c.query<{ p: string }>(
      `select rp.permission_code as p from sys.role_permissions rp join sys.roles r on r.id = rp.role_id
        where r.code = $1 order by 1`,
      [vt],
    );
    const db = rows.map((r) => r.p);
    if (bang_bam(db) !== bang_bam([...ds].sort()))
      loi.push(`${vt}: quyền trong DB khác CH_PhanQuyen`);
  }
  return { ten: 'phan_quyen', ket_qua: loi.length ? 'FAIL' : 'PASS', chi_tiet: loi };
}

export interface TuyChonVerify {
  vao: string;
  nguon: string;
  mau?: number;
  database_url?: string;
}

export interface KetQuaVerify {
  ket_qua: KetQuaKiem;
  muc: MucKiem[];
  issue_loi: number;
}

export async function lenh_verify(tc: TuyChonVerify): Promise<KetQuaVerify> {
  const nguon = doc_thu_muc_csv(tc.nguon);
  const tf = new Map<string, BanGhi[]>();
  for (const b of [...BANG_CHA, ...Object.keys(BANG_CON)]) {
    tf.set(b, doc_jsonl<BanGhi>(path.join(tc.vao, `${b}.jsonl`)));
  }
  const tk = JSON.parse(readFileSync(path.join(tc.vao, TEN_THONG_KE), 'utf8')) as Record<
    string,
    ThongKeSheet
  >;
  const mt = JSON.parse(readFileSync(path.join(tc.vao, TEN_MA_TRAN), 'utf8')) as MaTranQuyen | null;
  const truoc = doc_jsonl<Issue>(path.join(tc.vao, TEN_ISSUES));
  const issue_loi = truoc.filter((i) => i.muc_do === 'loi').length;
  const issues = new SoIssue('verify');

  const pool = tao_pool(tc.database_url ?? process.env.DATABASE_URL);
  try {
    const run_id = await bat_dau_run(pool, 'verify', { thu_muc: path.basename(tc.vao) });
    const c = await pool.connect();
    const muc: MucKiem[] = [];
    try {
      await c.query(`set timezone = 'Asia/Ho_Chi_Minh'`);
      muc.push(await kiem_trung_ma(c, tf));
      muc.push(await kiem_so_dong(c, nguon, tf, tk));
      muc.push(await kiem_tong_tien(c, nguon, tf));
      muc.push(await kiem_cong_thuc_don(c, tf, issues));
      muc.push(await kiem_khoa_ngoai(c, issues));
      muc.push(await kiem_mau(c, nguon, tf, tc.mau ?? 1));
      muc.push(await kiem_pham_vi(c, nguon, tf));
      muc.push(await kiem_quyen(c, mt));
    } finally {
      c.release();
    }
    muc.push({
      ten: 'issue_muc_loi',
      ket_qua: issue_loi > 0 ? 'FAIL' : 'PASS',
      chi_tiet: [`${issue_loi} issue mức lỗi từ extract/anonymize/transform`],
    });
    for (const m of muc) {
      if (m.ket_qua === 'FAIL') {
        issues.them({
          muc_do: 'loi',
          bang: m.ten,
          ma_loi: 'verify_fail',
          thong_diep: m.chi_tiet.slice(0, 5).join('; '),
        });
      }
    }
    await ghi_issue(pool, run_id, issues.ds);
    const ket_qua: KetQuaKiem = muc.every((m) => m.ket_qua === 'PASS') ? 'PASS' : 'FAIL';
    await ket_thuc_run(pool, run_id, ket_qua.toLowerCase(), muc);
    return { ket_qua, muc, issue_loi };
  } finally {
    await pool.end();
  }
}
