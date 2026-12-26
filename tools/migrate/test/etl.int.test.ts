import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doc_csv, doc_thu_muc_csv, ghi_csv } from '../src/io.js';
import { lenh_anonymize } from '../src/lenh/anonymize.js';
import { lenh_extract } from '../src/lenh/extract.js';
import { BI_MAT_GIA, lenh_fake } from '../src/lenh/fake.js';
import { BANG_CHA, BANG_CON, lenh_load, type KetQuaLoad } from '../src/lenh/load.js';
import { lenh_transform } from '../src/lenh/transform.js';
import { lenh_verify } from '../src/lenh/verify.js';
import { BANG } from '../src/mapping/spec.js';

/**
 * Toàn bộ chuỗi ETL trên dữ liệu giả, mỗi kịch bản một database riêng.
 * Xong khi (S3): load 3 lần ra kết quả giống nhau, verify PASS trên dữ liệu giả.
 */

const ADMIN_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://dnl:dnl_dev_only@127.0.0.1:5433/dnl_crm';
const API_CLI = fileURLToPath(new URL('../../../apps/api/dist/cli.js', import.meta.url));
const KHOA = 'khoa-kiem-thu-tich-hop-0123456789abcdef';
const MAT_KHAU_THU = 'matkhau-thu-123';

interface CsdlThu {
  url: string;
  pool: pg.Pool;
  xoa(): Promise<void>;
}

async function admin(sql: string) {
  const c = new pg.Client({ connectionString: ADMIN_URL });
  await c.connect();
  try {
    await c.query(sql);
  } finally {
    await c.end();
  }
}

/** `pool.end()` trả về trước khi server đóng xong; xóa ép lúc đó sinh lỗi 57P01 không ai bắt. */
async function cho_het_ket_noi(ten: string) {
  const c = new pg.Client({ connectionString: ADMIN_URL });
  await c.connect();
  try {
    for (let i = 0; i < 100; i++) {
      const { rows } = await c.query(
        `select 1 from pg_stat_activity where datname = $1 and backend_type = 'client backend' limit 1`,
        [ten],
      );
      if (rows.length === 0) return;
      await new Promise((r) => setTimeout(r, 50));
    }
  } finally {
    await c.end();
  }
}

/** Database mới, chạy migration và seed bằng CLI của @dnl/api (như người vận hành sẽ làm). */
async function tao_csdl(): Promise<CsdlThu> {
  const ten = `dnl_etl_${randomBytes(6).toString('hex')}`;
  await admin(`create database ${ten}`);
  const url = new URL(ADMIN_URL);
  url.pathname = `/${ten}`;
  for (const lenh of ['migrate', 'seed']) {
    const r = spawnSync(process.execPath, [API_CLI, lenh], {
      env: { ...process.env, DATABASE_URL: url.toString() },
      encoding: 'utf8',
    });
    if (r.status !== 0) throw new Error(`api ${lenh}: ${r.stderr || r.stdout}`);
  }
  const pool = new pg.Pool({ connectionString: url.toString(), max: 2 });
  return {
    url: url.toString(),
    pool,
    async xoa() {
      await pool.end();
      await cho_het_ket_noi(ten);
      await admin(`drop database if exists ${ten} with (force)`);
    },
  };
}

/** Ảnh chụp mọi bảng nghiệp vụ (gồm version, updated_at) để so giữa các lần nạp. */
async function chup(pool: pg.Pool): Promise<Record<string, unknown>> {
  const kq: Record<string, unknown> = {};
  for (const b of BANG_CHA) {
    const { rows } = await pool.query(
      `select coalesce(jsonb_agg(to_jsonb(t) order by t.code), '[]') as j from ${b} t`,
    );
    kq[b] = rows[0].j;
  }
  for (const [b, [, cha]] of Object.entries(BANG_CON)) {
    const { rows } = await pool.query(
      `select coalesce(jsonb_agg(to_jsonb(t) order by t.${cha}, t.stt), '[]') as j from ${b} t`,
    );
    kq[b] = rows[0].j;
  }
  for (const b of ['sys.role_permissions', 'sys.code_sequence', 'sys.permissions']) {
    const { rows } = await pool.query(
      `select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), '[]') as j from ${b} t`,
    );
    kq[b] = rows[0].j;
  }
  return kq;
}

const khong_doi = (r: KetQuaLoad) =>
  Object.values(r.thong_ke).every((t) => t.them === 0 && t.sua === 0 && t.xoa === 0);

let goc: string;
beforeAll(() => {
  // Thư mục tạm của hệ điều hành: ngoài repo, như yêu cầu của tools/migrate.
  goc = mkdtempSync(path.join(tmpdir(), 'dnl-etl-'));
});
afterAll(() => {
  rmSync(goc, { recursive: true, force: true });
});

async function chuan_bi(ten: string, loi = false) {
  const d = (x: string) => path.join(goc, ten, x);
  await lenh_fake({ ra: d('fake'), khach: 200, seed: 42, loi, dinh_dang: 'xlsx' });
  await lenh_extract({ vao: d('fake/dnl-fake.xlsx'), ra: d('extract') });
  lenh_anonymize({ vao: d('extract'), ra: d('anon'), khoa: KHOA, mat_khau_thu: MAT_KHAU_THU });
  lenh_transform({ vao: d('anon'), ra: d('tf') });
  return d;
}

describe('ETL trên dữ liệu giả sạch (~200 khách)', () => {
  let db: CsdlThu;
  let d: (x: string) => string;

  beforeAll(async () => {
    db = await tao_csdl();
    d = await chuan_bi('sach');
  });
  afterAll(async () => {
    await db?.xoa();
  });

  it('spec khớp schema: mọi cột đích tồn tại đúng kiểu', async () => {
    const { rows } = await db.pool.query<{ bang: string; cot: string; kieu: string }>(
      `select n.nspname || '.' || c.relname as bang, a.attname as cot,
              format_type(a.atttypid, a.atttypmod) as kieu
         from pg_attribute a join pg_class c on c.oid = a.attrelid
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname in ('sys','crm','sales','fin','ops','hr') and a.attnum > 0 and not a.attisdropped`,
    );
    const kieu = new Map(rows.map((r) => [`${r.bang}.${r.cot}`, r.kieu]));
    const doi = (k: string) =>
      k === 'timestamptz' ? 'timestamp with time zone' : k === 'text' ? 'text' : k;
    const lech: string[] = [];
    for (const b of BANG) {
      for (const [bang, cot] of [
        [b.dich, b.cot] as const,
        ...(b.con ?? []).map((c) => [c.dich, c.cot] as const),
      ]) {
        for (const [n, dich, k] of cot) {
          if (!dich || !k) continue;
          const bang_dich = b.sheet === 'CH_DanhMuc' ? 'sys.danh_muc' : bang;
          const that = kieu.get(`${bang_dich}.${dich}`);
          const mong =
            bang_dich === 'sys.users' && ['mang', 'status'].includes(dich) ? that : doi(k);
          if (that !== mong)
            lech.push(`${b.sheet}.${n} → ${bang_dich}.${dich}: spec ${k}, DB ${that}`);
        }
      }
    }
    expect(lech).toEqual([]);
  });

  it('load 3 lần ra kết quả giống hệt nhau', async () => {
    const lan1 = await lenh_load({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    expect(lan1.thong_ke['crm.khach_hang']).toEqual({ them: 200, sua: 0, xoa: 0 });
    const anh1 = await chup(db.pool);

    const lan2 = await lenh_load({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    expect(khong_doi(lan2), JSON.stringify(lan2.thong_ke)).toBe(true);
    expect(lan2.quyen_doi).toBe(0);
    const anh2 = await chup(db.pool);

    const lan3 = await lenh_load({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    expect(khong_doi(lan3)).toBe(true);
    const anh3 = await chup(db.pool);

    expect(anh2).toEqual(anh1);
    expect(anh3).toEqual(anh1);
  });

  it('ẩn danh thay số tiền phiếu chi lương nhập tay (không gắn bảng chốt)', () => {
    const goc = doc_thu_muc_csv(d('extract'));
    const da_gan = new Set(
      goc.get('KPI_Chot')!.dong.flatMap((x) => [x.MaTT1, x.MaTT2, x.MaTT].filter(Boolean)),
    );
    for (const x of goc.get('DeXuat')!.dong) da_gan.add(x.MaTT);
    const nhap_tay = goc
      .get('ThanhToan')!
      .dong.filter((x) => x.DoiTuong === 'Nhân viên' && !x.MaDon && !da_gan.has(x.MaTT));
    expect(nhap_tay.length).toBeGreaterThan(0);
    const gia = new Map(
      doc_thu_muc_csv(d('anon'))
        .get('ThanhToan')!
        .dong.map((x) => [x.MaTT, x.SoTien]),
    );
    for (const x of nhap_tay) expect(gia.get(x.MaTT), x.MaTT).not.toBe(x.SoTien);
  });

  it('verify PASS', async () => {
    const r = await lenh_verify({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    expect(r.muc.filter((m) => m.ket_qua === 'FAIL')).toEqual([]);
    expect(r.ket_qua).toBe('PASS');
    const run = await db.pool.query(
      `select ket_qua from mig.run where lenh = 'verify' order by bat_dau desc limit 1`,
    );
    expect(run.rows[0].ket_qua).toBe('pass');
  });

  it('mẫu văn bản: nạp nguyên văn, loại đổi sang mã, Có/Không thành boolean', async () => {
    const r = await db.pool.query(
      `select loai_vb, mac_dinh, kich_hoat, noi_dung from sales.mau_van_ban order by code`,
    );
    expect(r.rows.map((x) => x.loai_vb)).toEqual([
      'hop_dong',
      'hop_dong',
      'bao_gia',
      'phu_luc_hop_dong',
    ]);
    expect(r.rows.map((x) => x.mac_dinh)).toEqual([true, false, true, true]);
    expect(r.rows.every((x) => x.kich_hoat === true)).toBe(true);
    expect(r.rows[0].noi_dung).toContain('[QUOC_HIEU]');
    expect(r.rows[0].noi_dung).toContain('?{{XetRang}}');
  });

  it('thẻ website: tách vào crm.web_lead, bỏ khỏi ghi chú', async () => {
    const r = await db.pool.query(
      `select count(*)::int as n,
              count(*) filter (where h.ghi_chu like '%[WEB:%')::int as con_the
         from crm.web_lead w join crm.co_hoi h on h.id = w.co_hoi_id`,
    );
    expect(r.rows[0].n).toBeGreaterThan(0);
    expect(r.rows[0].con_the).toBe(0);
  });

  it('gia hạn dịch vụ: chữ ký số, dịch vụ có hạn đã nạp, chuỗi thay thế nối, bộ đếm mã, mục verify PASS', async () => {
    const cks = await db.pool.query(
      `select count(*)::int as n,
              count(*) filter (where trang_thai_sd = 'da_thay_the' and thay_bang_id is not null)::int as thay
         from crm.chu_ky_so`,
    );
    expect(cks.rows[0].n).toBe(240);
    expect(cks.rows[0].thay).toBeGreaterThan(0);
    const dv = await db.pool.query(`select count(*)::int as n from crm.dich_vu_co_han`);
    expect(dv.rows[0].n).toBe(140);
    const seq = await db.pool.query(
      `select bang, gia_tri_ke from sys.code_sequence where bang in ('crm.chu_ky_so', 'crm.dich_vu_co_han')`,
    );
    expect(Object.fromEntries(seq.rows.map((r) => [r.bang, Number(r.gia_tri_ke)]))).toEqual({
      'crm.chu_ky_so': 241,
      'crm.dich_vu_co_han': 141,
    });
    const r = await lenh_verify({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    expect(r.muc.find((m) => m.ten === 'gia_han_dich_vu')?.ket_qua).toBe('PASS');
  });

  it('việc định kỳ: mục viec_dinh_ky PASS, việc ↔ phiếu và cấu hình đã nạp', async () => {
    const v = await lenh_verify({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    const muc = v.muc.find((m) => m.ten === 'viec_dinh_ky')!;
    expect(muc.ket_qua, muc.chi_tiet.join('; ')).toBe('PASS');
    const { rows } = await db.pool.query<Record<string, number>>(
      `select
         (select count(*)::int from ops.cong_viec where bao_cao_id is not null) as viec_co_phieu,
         (select count(*)::int from ops.bao_cao where luu_tru) as phieu_luu_tru,
         (select count(*)::int from ops.khoa_so_nhat_ky) as nhat_ky_khoa,
         (select count(*)::int from ops.cong_viec_khoan_no) as khoan_no,
         (select count(*)::int from sys.cau_hinh_bang_viec) as cau_hinh,
         (select count(*)::int from sys.quy_trinh_duyet where code like 'QT-MD-%') as qt_sinh`,
    );
    for (const [ten, n] of Object.entries(rows[0]!)) expect(n, ten).toBeGreaterThan(0);
    expect(rows[0]!.cau_hinh).toBe(1);
    // S7-M2-b2: điểm Bảng việc và checklist nhập liệu đã được so.
    expect(muc.chi_tiet.join('; ')).toMatch(/Điểm Bảng việc: [1-9]\d* lượt/);
    expect(muc.chi_tiet.join('; ')).toMatch(/[1-9]\d* việc nhập liệu/);
    const cfg = await db.pool.query<{ so: Record<string, unknown>; n_cot: number }>(
      `select so, jsonb_array_length(cot) as n_cot from sys.cau_hinh_bang_viec`,
    );
    expect(cfg.rows[0]!.so).toMatchObject({ w_cl: 15, pmkt_mau: 'M04' });
    expect(cfg.rows[0]!.n_cot).toBeGreaterThan(2);
  });

  it('verify FAIL khi điểm Bảng việc hoặc số bước checklist trong DB lệch, PASS lại khi khôi phục', async () => {
    const chay = async () =>
      (await lenh_verify({ vao: d('tf'), nguon: d('anon'), database_url: db.url })).muc.find(
        (m) => m.ten === 'viec_dinh_ky',
      )!;

    // Dời hạn mọi việc của tháng gần nhất ra khỏi tháng: điểm của tháng đó đổi.
    const { rows: doi } = await db.pool.query<{ id: string; han_xu_ly: string }>(
      `select id, han_xu_ly::text from ops.cong_viec
        where to_char(han_xu_ly, 'YYYY-MM') = (
          select max(to_char(han_xu_ly, 'YYYY-MM')) from ops.cong_viec
           where han_xu_ly <= (now() at time zone 'Asia/Ho_Chi_Minh')::date)`,
    );
    expect(doi.length).toBeGreaterThan(0);
    await db.pool.query(
      `update ops.cong_viec set han_xu_ly = han_xu_ly - 40 where id = any($1::uuid[])`,
      [doi.map((r) => r.id)],
    );
    try {
      const m = await chay();
      expect(m.ket_qua).toBe('FAIL');
      expect(m.chi_tiet.join('; ')).toMatch(/Điểm \d{4}-\d{2} .*DB khác transform|chỉ có trong DB/);
    } finally {
      for (const r of doi) {
        await db.pool.query(`update ops.cong_viec set han_xu_ly = $2 where id = $1`, [
          r.id,
          r.han_xu_ly,
        ]);
      }
    }

    // Xóa một bước checklist của việc nhập liệu.
    const { rows: buoc } = await db.pool.query<{ j: unknown }>(
      `select to_jsonb(c) as j from ops.cong_viec_checklist c
         join ops.cong_viec v on v.id = c.cong_viec_id
         join ops.mau_cong_viec m on m.id = v.mau_cong_viec_id
        where m.code = 'M04' and v.loai = 'dinh_ky' and v.ky ~ '^\\d{4}-\\d{2}$'
        order by v.code, c.stt desc limit 1`,
    );
    const j = buoc[0]!.j as { id: string };
    await db.pool.query(`delete from ops.cong_viec_checklist where id = $1`, [j.id]);
    try {
      const m = await chay();
      expect(m.ket_qua).toBe('FAIL');
      expect(m.chi_tiet.join('; ')).toMatch(/Checklist nhập liệu CV\d+: DB \d+ bước ≠ transform/);
    } finally {
      await db.pool.query(
        `insert into ops.cong_viec_checklist
         select * from jsonb_populate_record(null::ops.cong_viec_checklist, $1::jsonb)`,
        [JSON.stringify(j)],
      );
    }

    expect((await chay()).ket_qua).toBe('PASS');
  });

  it('công nợ: cột sinh con_lai khớp nguồn, FK phân bổ đã điền, mục cong_no chỉ cảnh báo', async () => {
    const cn = doc_csv(path.join(d('anon'), 'CongNo.csv'));
    const lt = doc_csv(path.join(d('anon'), 'CongNo_LT.csv'));
    const nguon = new Map(
      [...cn.dong, ...lt.dong].map((x) => [x.MaCN!, [x.ConLai!, x.TrangThai!] as const]),
    );
    const { rows } = await db.pool.query<{
      code: string;
      con_lai: string;
      luu_tru: boolean;
      nguon: string;
    }>(`select code, con_lai::text, luu_tru, nguon from fin.cong_no`);
    expect(rows.length).toBe(nguon.size);
    for (const r of rows) expect(r.con_lai, r.code).toBe(nguon.get(r.code)![0]);
    expect(rows.some((r) => r.luu_tru)).toBe(true);
    expect(new Set(rows.map((r) => r.nguon))).toEqual(
      new Set(['phi_dinh_ky', 'no_cu', 'nhap_tay']),
    );

    // Mọi phân bổ phiếu thu của bộ giả đều trỏ vào một khoản công nợ có thật.
    const pb = await db.pool.query<{ tong: number; thieu: number }>(
      `select count(*)::int as tong,
              count(*) filter (where cong_no_id is null)::int as thieu
         from fin.phan_bo_thanh_toan`,
    );
    expect(pb.rows[0]!.tong).toBeGreaterThan(0);
    expect(pb.rows[0]!.thieu).toBe(0);

    const v = await lenh_verify({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    const muc = v.muc.find((m) => m.ten === 'cong_no')!;
    expect(muc.ket_qua).toBe('PASS');
    expect(muc.chi_tiet[0]).toContain('0 lệch ConLai, 0 lệch trạng thái');
  });

  it('đơn lệch công thức thanh toán: verify nêu mã đơn và ghi cảnh báo', async () => {
    const doi_soat = () => lenh_verify({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    const muc = (r: Awaited<ReturnType<typeof doi_soat>>) =>
      r.muc.find((m) => m.ten === 'cong_thuc_don')!;
    expect(muc(await doi_soat()).chi_tiet).toEqual([expect.stringContaining(' 0 đơn lệch')]);

    const { rows } = await db.pool.query<{ code: string; trang_thai_tt: string }>(
      `select code, trang_thai_tt from sales.don_hang
        where con_lai > 0 and trang_thai_tt <> 'da_thanh_toan' order by code limit 1`,
    );
    const { code, trang_thai_tt } = rows[0]!;
    const dat = (tt: string) =>
      db.pool.query(`update sales.don_hang set trang_thai_tt = $2 where code = $1`, [code, tt]);
    await dat('da_thanh_toan');
    try {
      const r = await doi_soat();
      expect(muc(r).ket_qua).toBe('PASS');
      expect(muc(r).chi_tiet.slice(1)).toEqual([`${code}: trang_thai_tt`]);
      const i = await db.pool.query(
        `select muc_do, code from mig.migration_issue where ma_loi = 'lech_cong_thuc_don'`,
      );
      expect(i.rows).toEqual([{ muc_do: 'canh_bao', code }]);
    } finally {
      await dat(trang_thai_tt);
    }
  });

  it('dữ liệu staging, bộ đếm mã và mật khẩu cũ được nạp', async () => {
    const st = await db.pool.query(`select count(*)::int as n from staging."KhachHang"`);
    expect(st.rows[0].n).toBe(200);
    const seq = await db.pool.query(
      `select gia_tri_ke from sys.code_sequence where bang = 'crm.khach_hang'`,
    );
    expect(Number(seq.rows[0].gia_tri_ke)).toBeGreaterThanOrEqual(201);
    const u = await db.pool.query(
      `select password_algo, length(password_salt) as l from sys.users where username = 'admin'`,
    );
    expect(u.rows[0]).toMatchObject({ l: 16 });
    expect(['legacy_pbkdf2', 'legacy_sha256']).toContain(u.rows[0].password_algo);
    const kh = await db.pool.query(
      `select count(*)::int as n from sys.users u join crm.khach_hang k on k.id = u.khach_hang_id`,
    );
    expect(kh.rows[0].n).toBe(2);
  });

  it('export sau: dòng bị xóa ở nguồn → xóa mềm, dòng sửa → version 2; verify vẫn PASS', async () => {
    const anon2 = d('anon2');
    lenh_anonymize({ vao: d('extract'), ra: anon2, khoa: KHOA, mat_khau_thu: MAT_KHAU_THU });
    const hd = doc_csv(path.join(anon2, 'CoHoi_HoatDong.csv'));
    const bo = hd.dong.shift()!;
    ghi_csv(path.join(anon2, 'CoHoi_HoatDong.csv'), hd.cot, hd.dong);
    const dh = doc_csv(path.join(anon2, 'DonHang.csv'));
    dh.dong[0]!.GhiChu = 'Đã sửa ở hệ cũ';
    ghi_csv(path.join(anon2, 'DonHang.csv'), dh.cot, dh.dong);
    lenh_transform({ vao: anon2, ra: d('tf2') });

    // Người dùng đã đăng nhập hệ mới (argon2id) không bị ghi đè mật khẩu.
    await db.pool.query(
      `update sys.users set password_hash = '$argon2id$v=19$thu', password_algo = 'argon2id',
              password_salt = null where username = 'admin'`,
    );

    const r = await lenh_load({ vao: d('tf2'), nguon: anon2, database_url: db.url });
    expect(r.thong_ke['crm.co_hoi_hoat_dong']).toEqual({ them: 0, sua: 0, xoa: 1 });
    expect(r.thong_ke['sales.don_hang']).toEqual({ them: 0, sua: 1, xoa: 0 });
    const xoa = await db.pool.query(
      `select deleted_at is not null as xoa, version from crm.co_hoi_hoat_dong where code = $1`,
      [bo.ID],
    );
    expect(xoa.rows[0]).toEqual({ xoa: true, version: 2 });
    const sua = await db.pool.query(`select ghi_chu, version from sales.don_hang where code = $1`, [
      dh.dong[0]!.MaDon,
    ]);
    expect(sua.rows[0]).toEqual({ ghi_chu: 'Đã sửa ở hệ cũ', version: 2 });
    const u = await db.pool.query(`select password_algo from sys.users where username = 'admin'`);
    expect(u.rows[0].password_algo).toBe('argon2id');

    const v = await lenh_verify({ vao: d('tf2'), nguon: anon2, database_url: db.url });
    expect(v.muc.filter((m) => m.ket_qua === 'FAIL')).toEqual([]);

    // Nạp lại bản cũ: dòng xóa mềm sống lại.
    await lenh_load({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    const lai = await db.pool.query(
      `select deleted_at is null as con from crm.co_hoi_hoat_dong where code = $1`,
      [bo.ID],
    );
    expect(lai.rows[0].con).toBe(true);
  });
});

describe('ETL khi khóa duy nhất đổi chủ giữa hai lần export', () => {
  let db: CsdlThu;
  let d: (x: string) => string;

  beforeAll(async () => {
    db = await tao_csdl();
    d = await chuan_bi('doi_khoa');
    await lenh_load({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
  });
  afterAll(async () => {
    await db?.xoa();
  });

  it('đổi MauSinhChecklist, hủy việc định kỳ rồi lập việc mới: nạp được, chạy lại không đổi', async () => {
    const anon2 = d('anon2');
    lenh_anonymize({ vao: d('extract'), ra: anon2, khoa: KHOA, mat_khau_thu: MAT_KHAU_THU });
    const sua = (ten: string, fn: (dong: Record<string, string>[]) => void) => {
      const f = path.join(anon2, `${ten}.csv`);
      const s = doc_csv(f);
      fn(s.dong);
      ghi_csv(f, s.cot, s.dong);
    };
    // M22 đứng sau M01, đổi cờ sang M02 rồi sang M22 để cả hai chiều thứ tự upsert đều gặp.
    const doi_mau = (ma: string) =>
      sua('CH_DanhMuc', (ds) => {
        const c = ds.find((x) => x.GiaTri!.startsWith('MauSinhChecklist='))!;
        c.GiaTri = `MauSinhChecklist=${ma}`;
      });
    let cu = '';
    sua('CongViec', (ds) => {
      const v = ds.find((x) => x.Loai === 'Định kỳ' && x.MaMau && x.Ky && !x.MaBC)!;
      cu = v.MaCV!;
      ds.unshift({ ...v, MaCV: 'CV999999', TrangThai: 'Đang làm', MaNo: '' });
      v.TrangThai = 'Hủy';
    });
    for (const ma of ['M22', 'M01', 'M02']) {
      doi_mau(ma);
      lenh_transform({ vao: anon2, ra: d('tf2') });
      await lenh_load({ vao: d('tf2'), nguon: anon2, database_url: db.url });
      const { rows } = await db.pool.query(
        `select code from ops.mau_cong_viec where sinh_ho_so_chung_tu`,
      );
      expect(rows).toEqual([{ code: ma }]);
    }
    const { rows } = await db.pool.query(
      `select code, mau_cong_viec_id is not null as noi from ops.cong_viec
        where code = any($1::text[]) order by code`,
      [[cu, 'CV999999']],
    );
    expect(rows).toEqual([
      { code: cu, noi: false },
      { code: 'CV999999', noi: true },
    ]);
    const lai = await lenh_load({ vao: d('tf2'), nguon: anon2, database_url: db.url });
    for (const t of Object.values(lai.thong_ke)) expect(t).toEqual({ them: 0, sua: 0, xoa: 0 });
    const v = await lenh_verify({ vao: d('tf2'), nguon: anon2, database_url: db.url });
    expect(v.muc.filter((m) => m.ket_qua === 'FAIL')).toEqual([]);
  });
});

describe('ETL không chép bí mật và không bật job', () => {
  let db: CsdlThu;
  let d: (x: string) => string;

  const nap = () => lenh_load({ vao: d('tf_cu'), nguon: d('anon_cu'), database_url: db.url });
  const muc_cai_dat = async () =>
    (await lenh_verify({ vao: d('tf_cu'), nguon: d('anon_cu'), database_url: db.url })).muc.find(
      (m) => m.ten === 'cai_dat',
    )!;
  const cai_dat = async () =>
    (await db.pool.query<{ ten: string; gia_tri: string }>(`select ten, gia_tri from sys.cai_dat`))
      .rows;
  /** Mọi nơi `load` ghi: bảng đích, bản chép `staging`, sổ lỗi, kết quả chạy. */
  const khong_co_bi_mat = async () => {
    for (const bang of [
      'sys.cai_dat',
      'sys.danh_muc',
      'staging."CH_DanhMuc"',
      'mig.migration_issue',
      'mig.run',
    ]) {
      const { rows } = await db.pool.query(`select to_jsonb(t) as j from ${bang} t`);
      const s = JSON.stringify(rows);
      for (const v of Object.values(BI_MAT_GIA)) expect(s, bang).not.toContain(v);
    }
  };

  beforeAll(async () => {
    db = await tao_csdl();
    d = await chuan_bi('cai_dat');
    // Thư mục nguồn tạo bằng bản ETL cũ: cài đặt còn nguyên bí mật.
    lenh_anonymize({ vao: d('extract'), ra: d('anon_cu'), khoa: KHOA, mat_khau_thu: MAT_KHAU_THU });
    const f = path.join(d('anon_cu'), 'CH_DanhMuc.csv');
    const s = doc_csv(f);
    for (const x of s.dong) {
      if (x.GiaTri === 'WebKhoa=') x.GiaTri = `WebKhoa=${BI_MAT_GIA.web}`;
    }
    expect(JSON.stringify(s.dong)).toContain(BI_MAT_GIA.web);
    ghi_csv(f, s.cot, s.dong);
    lenh_transform({ vao: d('anon_cu'), ra: d('tf_cu') });
    await nap();
  });
  afterAll(async () => {
    await db?.xoa();
  });

  it('sau khi nạp: không có bí mật, nhắc nợ và rủi ro nợ tắt, verify PASS', async () => {
    await khong_co_bi_mat();
    const cd = await cai_dat();
    expect(cd.map((x) => x.ten)).not.toContain('WebKhoa');
    for (const ten of ['NhacNo_CauHinh', 'RuiRoNo_CauHinh']) {
      expect(JSON.parse(cd.find((x) => x.ten === ten)!.gia_tri)).toMatchObject({ bat: false });
    }
    const v = await lenh_verify({ vao: d('tf_cu'), nguon: d('anon_cu'), database_url: db.url });
    expect(v.muc.filter((m) => m.ket_qua === 'FAIL')).toEqual([]);
    expect(v.ket_qua).toBe('PASS');
  });

  it('dòng bí mật do bản ETL cũ đã nạp: verify FAIL, load lại xóa hẳn', async () => {
    // Như bản cũ: dòng trong sys.cai_dat kèm sổ nạp, một dòng đã bị xóa mềm.
    await db.pool.query(
      `insert into sys.cai_dat (code, ten, gia_tri, deleted_at)
       values ('DM9001', 'WebKhoa', $1, null), ('DM9002', 'ZaloApp_ID', $2, now())`,
      [BI_MAT_GIA.web, BI_MAT_GIA.zalo],
    );
    await db.pool.query(
      `insert into mig.load_ledger (bang, code)
       values ('sys.cai_dat', 'DM9001'), ('sys.cai_dat', 'DM9002')`,
    );
    // Dòng tạo trên hệ mới (không có trong sổ nạp) không bị đụng.
    await db.pool.query(
      `insert into sys.cai_dat (code, ten, gia_tri) values ('KhoaHeMoi', 'KhoaHeMoi', 'x')`,
    );

    const hong = await muc_cai_dat();
    expect(hong.ket_qua).toBe('FAIL');
    expect(hong.chi_tiet.join('; ')).toMatch(/WebKhoa.*ZaloApp_ID/);
    expect(hong.chi_tiet.join('; ')).not.toContain(BI_MAT_GIA.web);

    const r = await nap();
    expect(r.thong_ke['sys.cai_dat']).toEqual({ them: 0, sua: 0, xoa: 2 });
    const ten = (await cai_dat()).map((x) => x.ten);
    expect(ten).not.toContain('WebKhoa');
    expect(ten).not.toContain('ZaloApp_ID');
    expect(ten).toContain('KhoaHeMoi');
    expect((await muc_cai_dat()).ket_qua).toBe('PASS');
  });

  it('công tắc đang bật: verify FAIL; load lại tắt cấu hình trùng tên', async () => {
    await db.pool.query(
      `update sys.cai_dat set gia_tri = '{"bat":true}' where ten = 'RuiRoNo_CauHinh'`,
    );
    await db.pool.query(
      `insert into sys.cai_dat (code, ten, gia_tri) values ('LapPhiTuDong', 'LapPhiTuDong', 'true')`,
    );
    const m = await muc_cai_dat();
    expect(m.ket_qua).toBe('FAIL');
    expect(m.chi_tiet).toEqual([
      'LapPhiTuDong: công tắc job đang bật',
      'RuiRoNo_CauHinh: công tắc job đang bật',
    ]);
    await nap();
    expect((await muc_cai_dat()).chi_tiet).toEqual(['LapPhiTuDong: công tắc job đang bật']);
    await db.pool.query(`delete from sys.cai_dat where ten = 'LapPhiTuDong'`);
    expect((await muc_cai_dat()).ket_qua).toBe('PASS');
  });
});

/** Hệ mới và hệ cũ chạy song song, cấp cùng một mã (ADR-005, bổ sung S4a). */
describe('ETL khi hệ mới đã cấp mã mà export sau cũng dùng', () => {
  let db: CsdlThu;
  let d: (x: string) => string;
  /** Mã khách cả hai hệ cùng cấp. */
  let ma: string;
  /** Mã một cơ hội ở export sau trỏ về khách mang mã đó. */
  let ma_ch: string;

  const khach_moi = async (code: string) =>
    (await db.pool.query(`select to_jsonb(k) as j from crm.khach_hang k where k.code = $1`, [code]))
      .rows[0]?.j as Record<string, unknown>;

  /** Ảnh chụp bảng nghiệp vụ và sổ nạp, để chứng minh lần nạp bị chặn không đổi gì. */
  const chup_ca_so = async () => ({
    ...(await chup(db.pool)),
    ledger: (await db.pool.query(`select bang, code from mig.load_ledger order by 1, 2`)).rows,
  });

  const nap = () => lenh_load({ vao: d('tf2'), nguon: d('anon2'), database_url: db.url });
  const doi_soat = () => lenh_verify({ vao: d('tf2'), nguon: d('anon2'), database_url: db.url });

  beforeAll(async () => {
    db = await tao_csdl();
    d = await chuan_bi('trung');
    await lenh_load({ vao: d('tf'), nguon: d('anon'), database_url: db.url });

    // Người dùng hệ mới tạo một khách: lấy mã từ bộ đếm như API, không ghi sổ nạp.
    const { rows } = await db.pool.query<{ code: string }>(
      `update sys.code_sequence set gia_tri_ke = gia_tri_ke + 1 where bang = 'crm.khach_hang'
       returning tien_to || lpad((gia_tri_ke - 1)::text, do_dem, '0') as code`,
    );
    ma = rows[0]!.code;
    await db.pool.query(
      `insert into crm.khach_hang (code, ten_dn) values ($1, 'Khách tạo trên hệ mới')`,
      [ma],
    );

    // Hệ cũ cấp đúng mã đó cho một khách khác, và gắn một cơ hội vào khách này.
    lenh_anonymize({ vao: d('extract'), ra: d('anon2'), khoa: KHOA, mat_khau_thu: MAT_KHAU_THU });
    const kh = doc_csv(path.join(d('anon2'), 'KhachHang.csv'));
    kh.dong.push({ ...kh.dong[0]!, MaKH: ma, TenDN: 'Khách của hệ cũ', MST: '0999999999' });
    ghi_csv(path.join(d('anon2'), 'KhachHang.csv'), kh.cot, kh.dong);
    const ch = doc_csv(path.join(d('anon2'), 'CoHoi.csv'));
    ch.dong[0]!.MaKH = ma;
    ma_ch = ch.dong[0]!.MaCH!;
    ghi_csv(path.join(d('anon2'), 'CoHoi.csv'), ch.cot, ch.dong);
    lenh_transform({ vao: d('anon2'), ra: d('tf2') });
  });
  afterAll(async () => {
    await db?.xoa();
  });

  it('load dừng, không đổi gì, ghi issue mức lỗi; chạy lại vẫn vậy', async () => {
    const truoc = await chup_ca_so();
    for (let lan = 0; lan < 2; lan++) {
      await expect(nap()).rejects.toThrow(ma);
      expect(await chup_ca_so()).toEqual(truoc);
    }
    const { rows } = await db.pool.query(
      `select i.buoc, i.muc_do, i.bang, i.code, i.gia_tri, r.ket_qua
         from mig.migration_issue i join mig.run r on r.id = i.run_id
        where i.ma_loi = 'trung_ma_he_moi'`,
    );
    const mong = {
      buoc: 'load',
      muc_do: 'loi',
      bang: 'crm.khach_hang',
      code: ma,
      gia_tri: null,
      ket_qua: 'loi',
    };
    expect(rows).toEqual([mong, mong]);
  });

  it('verify FAIL ở mục trung_ma', async () => {
    const v = await doi_soat();
    expect(v.ket_qua).toBe('FAIL');
    const muc = v.muc.find((m) => m.ten === 'trung_ma');
    expect(muc?.ket_qua).toBe('FAIL');
    expect(muc?.chi_tiet.join()).toContain(ma);
  });

  it('dòng hệ mới đã xóa mềm vẫn chặn, không bị hồi sinh', async () => {
    await db.pool.query(`update crm.khach_hang set deleted_at = now() where code = $1`, [ma]);
    const truoc = await khach_moi(ma);
    await expect(nap()).rejects.toThrow(ma);
    expect(await khach_moi(ma)).toEqual(truoc);
    await db.pool.query(`update crm.khach_hang set deleted_at = null where code = $1`, [ma]);
  });

  it('đổi mã dòng hệ mới rồi nạp lại: hai khách tách bạch, chạy lại không đổi gì', async () => {
    const ma_moi = `${ma}-M`;
    await db.pool.query(`update crm.khach_hang set code = $2 where code = $1`, [ma, ma_moi]);
    const truoc = await khach_moi(ma_moi);

    const r = await nap();
    expect(r.thong_ke['crm.khach_hang']).toEqual({ them: 1, sua: 0, xoa: 0 });
    expect(await khach_moi(ma_moi)).toEqual(truoc);
    expect((await khach_moi(ma)).ten_dn).toBe('Khách của hệ cũ');
    const ch = await db.pool.query(
      `select k.code from crm.co_hoi c join crm.khach_hang k on k.id = c.khach_hang_id
        where c.code = $1`,
      [ma_ch],
    );
    expect(ch.rows).toEqual([{ code: ma }]);

    const anh = await chup_ca_so();
    const lai = await nap();
    expect(khong_doi(lai), JSON.stringify(lai.thong_ke)).toBe(true);
    expect(await chup_ca_so()).toEqual(anh);
    const v = await doi_soat();
    expect(v.muc.filter((m) => m.ket_qua === 'FAIL')).toEqual([]);
  });
});

describe('ETL trên dữ liệu có lỗi chủ đích', () => {
  let db: CsdlThu;
  let d: (x: string) => string;

  beforeAll(async () => {
    db = await tao_csdl();
    d = await chuan_bi('loi', true);
  });
  afterAll(async () => {
    await db?.xoa();
  });

  it('load ghi migration_issue; verify FAIL vì còn lỗi', async () => {
    const r = await lenh_load({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    const { rows } = await db.pool.query<{ ma_loi: string; bang: string; muc_do: string }>(
      `select ma_loi, bang, muc_do from mig.migration_issue where run_id = $1`,
      [r.run_id],
    );
    const co = (ma: string, bang: string) => rows.some((x) => x.ma_loi === ma && x.bang === bang);
    expect(co('bo_dong', 'KH_LienHe')).toBe(true);
    expect(co('bo_dong', 'ChiTietDon')).toBe(true);
    expect(co('salt_hong', 'NguoiDung')).toBe(true);
    expect(co('mo_coi', 'CoHoi')).toBe(true);
    expect(co('o_so_trong_cot_chuoi', 'KhachHang')).toBe(true);
    // Giá trị gốc của issue extract không được đi theo sang dữ liệu đã ẩn danh.
    const goc = await db.pool.query(
      `select count(*)::int as n from mig.migration_issue where buoc = 'extract' and gia_tri is not null`,
    );
    expect(goc.rows[0].n).toBe(0);
    expect(co('mst_dem_so_0', 'KhachHang')).toBe(true);
    // S7-CN: lệch công thức tiền và `[DVK…]` mồ côi chỉ là cảnh báo, không chặn nạp.
    expect(co('lech_tong_tien_cn', 'CongNo')).toBe(true);
    expect(co('dvk_mo_coi', 'CongNo')).toBe(true);
    expect(co('bo_dong', 'HoaDonThang')).toBe(true);
    expect(co('bo_dong', 'HoSoChungTu')).toBe(true);
    expect(co('bo_dong', 'BaoCao_LichSu')).toBe(true);
    expect(co('hanh_dong_la', 'BaoCao_LichSu')).toBe(true);
    expect(co('viec_dinh_ky_trung', 'CongViec')).toBe(true);
    expect(rows.filter((x) => x.ma_loi === 'lech_tong_tien_cn').map((x) => x.muc_do)).toEqual([
      'canh_bao',
    ]);

    const v = await lenh_verify({ vao: d('tf'), nguon: d('anon'), database_url: db.url });
    expect(v.ket_qua).toBe('FAIL');
    expect(v.issue_loi).toBeGreaterThan(0);
    // Ngoài issue đã biết, dữ liệu nạp vẫn đối soát khớp.
    expect(v.muc.filter((m) => m.ket_qua === 'FAIL').map((m) => m.ten)).toEqual(['issue_muc_loi']);
    // Mục `cong_no` chỉ cảnh báo: nguồn lệch công thức vẫn PASS.
    const cn = v.muc.find((m) => m.ten === 'cong_no')!;
    expect(cn.ket_qua).toBe('PASS');
    expect(cn.chi_tiet.join()).toMatch(/[1-9]\d* lệch ConLai/);
    const w = await db.pool.query<{ ma_loi: string }>(
      `select distinct ma_loi from mig.migration_issue
        where buoc = 'verify' and ma_loi in ('lech_cong_thuc_cn', 'bac_thang_lo_hong',
              'cau_hinh_bac_thang_nam', 'checklist_lech_buoc', 'dich_vu_khong_lap_phi') order by 1`,
    );
    expect(w.rows.map((x) => x.ma_loi)).toEqual([
      'bac_thang_lo_hong',
      'cau_hinh_bac_thang_nam',
      'checklist_lech_buoc',
      'dich_vu_khong_lap_phi',
      'lech_cong_thuc_cn',
    ]);
    // Việc nhập liệu thiếu bước so với cấu hình chỉ cảnh báo: mục viec_dinh_ky vẫn PASS.
    expect(v.muc.find((m) => m.ten === 'viec_dinh_ky')!.chi_tiet.join()).toMatch(
      /[1-9]\d* việc lệch bước theo cấu hình/,
    );
  });

  it('MST bị Sheets mất số 0 được đệm lại', async () => {
    const { rows } = await db.pool.query<{ mst: string }>(
      `select mst from crm.khach_hang where mst is not null`,
    );
    expect(rows.every((r) => /^0\d{9}(-\d{3})?$/.test(r.mst))).toBe(true);
  });
});
