import { da_thu, HANH_DONG_TRA_VE, ma_enum, tinh_don, tach_the_ref_web } from '@dnl/domain';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type pg from 'pg';
import { chuan_ky_thang, chuan_ky_thu, chuan_tien } from '../chuan-hoa.js';
import { bat_dau_run, ghi_issue, ket_thuc_run, tao_pool, ten_bang } from '../db.js';
import { doc_jsonl, doc_thu_muc_csv, type Dong, type Sheet } from '../io.js';
import { SoIssue, type Issue } from '../issue.js';
import { SHEET_LUU_TRU } from '../legacy/sheets.js';
import { CAI_DAT_DUOC_CHUYEN, CONG_TAC_JOB, cong_tac_bat } from '../mapping/cai-dat.js';
import { BANG } from '../mapping/spec.js';
import {
  checklist_nhap_lieu,
  diem_thang,
  dung_nguon,
  so_diem_he_cu,
  tom_tat_diem,
  type DiemNhanVien,
  type NguonBangViec,
} from './bang-viec-du-lieu.js';
import { trang_thai_tu_so } from './cong-no.js';
import { BANG_CHA, BANG_CON, tim_trung_ma, doi_theo_ma_da_co } from './load.js';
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

/** Dòng nguồn của một sheet, gộp cả sheet lưu trữ `<Sheet>_LT` nếu export có. */
const lay_sheet = (nguon: Map<string, Sheet>, ten: string): Dong[] => {
  const lt = SHEET_LUU_TRU[ten];
  return [...(nguon.get(ten)?.dong ?? []), ...(lt ? (nguon.get(lt)?.dong ?? []) : [])];
};

/** Đếm dòng: nguồn = nạp + bỏ (có issue) − ETL sinh thêm; DB = kết quả transform; không còn dòng ETL thừa. */
async function kiem_so_dong(
  c: pg.ClientBase,
  nguon: Map<string, Sheet>,
  tf: Map<string, BanGhi[]>,
  tk: Record<string, ThongKeSheet>,
): Promise<MucKiem> {
  const loi: string[] = [];
  const bang_cua_sheet = (sheet: string, dich: string) =>
    sheet === 'CH_DanhMuc'
      ? ['sys.danh_muc', 'sys.cai_dat']
      : sheet === 'TraoDoiNB'
        ? [dich, 'ops.de_xuat_binh_luan']
        : [dich];
  const kiem_ma = async (x: string) => {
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
  };
  for (const b of BANG) {
    const so_nguon = lay_sheet(nguon, b.sheet).length;
    const bang = bang_cua_sheet(b.sheet, b.dich);
    const so_tf = bang.reduce((s, x) => s + (tf.get(x)?.length ?? 0), 0);
    const so_bo = tk[b.sheet]?.so_bo ?? 0;
    const so_sinh = tk[b.sheet]?.so_sinh ?? 0;
    if (so_nguon !== so_tf + so_bo - so_sinh) {
      loi.push(
        `${b.sheet}: nguồn ${so_nguon} ≠ nạp ${so_tf} + bỏ ${so_bo}` +
          (so_sinh ? ` − sinh ${so_sinh}` : ''),
      );
    }
    for (const x of bang) await kiem_ma(x);
  }
  // Bảng dẫn xuất, không có sheet riêng.
  await kiem_ma('crm.web_lead');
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
    co_khach = true,
  ) => {
    const nap = da_nap(bang);
    const a: TongNhom = new Map();
    for (const d of lay_sheet(nguon, sheet)) {
      if (!nap.has((d[khoa] ?? '').trim())) continue;
      cong(a, nhom_nguon(d), chuan_tien(d[cot_nguon] ?? '').gia_tri);
    }
    const { rows } = await c.query<{ k: string; s: string | null }>(
      `select ${nhom_db} as k, sum(t.${cot_db})::text as s
         from ${ten_bang(bang)} t
         ${co_khach ? 'left join crm.khach_hang kh on kh.id = t.khach_hang_id' : ''}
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
  // Chi phí ZNS theo tháng và khách (K35a): là số trừ vào ngân sách.
  await kiem(
    'ZNS_Gui.DonGia',
    'ZNS_Gui',
    'ID',
    'crm.zns_gui',
    'DonGia',
    'chi_phi',
    nhom_ky_kh('ThoiGian'),
    `coalesce(to_char(t.luc at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM'), '-') || '|' || coalesce(kh.code, '-')`,
  );
  // Lương, thù lao đã chốt (K26): số giữ nguyên, không tính lại.
  for (const [sheet, bang, cot_nguon, cot_db] of [
    ['KPI_Chot', 'hr.bang_luong', 'ThucLinh', 'thuc_linh'],
    ['KPI_KT', 'hr.bang_kpi_ke_toan', 'ThuLao', 'thu_lao'],
  ] as const) {
    await kiem(
      `${sheet}.${cot_nguon}`,
      sheet,
      'ID',
      bang,
      cot_nguon,
      cot_db,
      (d) => (d.Ky ?? '').trim(),
      't.ky',
      false,
    );
  }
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

  // Đối tác: phải trả (đầu kỳ, giá nhập trên đơn, đã chi) theo đối tác; hoa hồng theo người giới thiệu.
  const theo = (cot: string) => (d: Dong) => (d[cot] ?? '').trim() || '-';
  await kiem(
    'DoiTac.CongNoDauKy',
    'DoiTac',
    'MaDT',
    'crm.doi_tac',
    'CongNoDauKy',
    'cong_no_dau_ky',
    theo('MaDT'),
    't.code',
    false,
  );
  await kiem(
    'ChiTietDon.ThanhTienNhap',
    'ChiTietDon',
    'ID',
    'sales.chi_tiet_don',
    'ThanhTienNhap',
    'thanh_tien_nhap',
    theo('MaDT'),
    `coalesce(t.doi_tac_code, '-')`,
  );
  await kiem(
    'ThanhToan.MaDoiTuong',
    'ThanhToan',
    'MaTT',
    'fin.thanh_toan',
    'SoTien',
    'so_tien',
    theo('MaDoiTuong'),
    `coalesce(t.ma_doi_tuong, '-')`,
  );
  for (const [cn, cd] of [
    ['SoTienTinh', 'so_tien_tinh'],
    ['SoTien', 'so_tien'],
  ] as const) {
    await kiem(
      `HoaHong.${cn}`,
      'HoaHong',
      'MaHH',
      'fin.hoa_hong',
      cn,
      cd,
      theo('MaNGT'),
      't.ngt_code',
      false,
    );
  }

  // Công nợ: tổng theo kỳ × khách. `ConLai` là cột sinh nên để `kiem_cong_no` đối soát (cảnh báo).
  const ky_thu = (d: Dong) => chuan_ky_thu(d.Ky ?? '').gia_tri ?? '-';
  const sql_ky_kh_text = `coalesce(t.ky, '-') || '|' || coalesce(kh.code, '-')`;
  for (const [cn, cd] of [
    ['TongTien', 'tong_tien'],
    ['DaThu', 'da_thu'],
    ['GiamTru', 'giam_tru'],
  ] as const) {
    await kiem(
      `CongNo.${cn}`,
      'CongNo',
      'MaCN',
      'fin.cong_no',
      cn,
      cd,
      (d) => `${ky_thu(d)}|${ma_kh(d)}`,
      sql_ky_kh_text,
    );
  }
  for (const [cn, cd] of [
    ['TongTien_DauVao', 'tong_tien_dau_vao'],
    ['TongTien_DauRa', 'tong_tien_dau_ra'],
    ['ThueGTGT_DauVao', 'thue_gtgt_dau_vao'],
    ['ThueGTGT_DauRa', 'thue_gtgt_dau_ra'],
  ] as const) {
    await kiem(
      `HoaDonThang.${cn}`,
      'HoaDonThang',
      'ID',
      'fin.hoa_don_thang',
      cn,
      cd,
      (d) => `${(d.Ky ?? '').trim() || '-'}|${ma_kh(d)}`,
      sql_ky_kh_text,
    );
  }
  await kiem(
    'CH_BacThang.MucPhi',
    'CH_BacThang',
    'ID',
    'sales.bac_thang',
    'MucPhi',
    'muc_phi',
    (d) => (d.MaDV ?? '').trim() || '-',
    `coalesce(t.ma_dv, '-')`,
  );

  for (const [sheet, bang, cot] of [
    ['NoThue', 'fin.no_thue', ['SoPhaiNop:so_phai_nop', 'SoDaNop:so_da_nop', 'ConNo:con_no']],
    [
      'NoBaoHiem',
      'fin.no_bao_hiem',
      ['SoPhaiNop:so_phai_nop', 'SoDaNop:so_da_nop', 'ConNo:con_no'],
    ],
  ] as const) {
    for (const cap of cot) {
      const [cn, cd] = cap.split(':') as [string, string];
      await kiem(
        `${sheet}.${cn}`,
        sheet,
        'ID',
        bang,
        cn,
        cd,
        (d) => `${(d.Ky ?? '').trim() || '-'}|${ma_kh(d)}`,
        `coalesce(btrim(t.ky), '-') || '|' || coalesce(kh.code, '-')`,
      );
    }
  }

  // Dòng báo giá và phân bổ thanh toán: tổng theo phiếu cha khớp JSON nguồn.
  const con = async (
    ten: string,
    bang: string,
    cha: string,
    cot_cha: string,
    tf_con: string,
    cot_tien = 'so_tien',
  ) => {
    const a: TongNhom = new Map();
    const code_cua = new Map((tf.get(cha) ?? []).map((d) => [String(d.id), String(d.code)]));
    for (const d of tf.get(tf_con) ?? [])
      cong(a, code_cua.get(String(d[cot_cha]))!, d[cot_tien] as string | null);
    const { rows } = await c.query<{ k: string; s: string }>(
      `select p.code as k, sum(coalesce(t.${cot_tien}, 0))::text as s from ${ten_bang(bang)} t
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
  await con(
    'HoaHong.ChiTiet',
    'fin.hoa_hong_khoan',
    'fin.hoa_hong',
    'hoa_hong_id',
    'fin.hoa_hong_khoan',
    'hoa_hong',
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
      hhngt_gt_tay: false,
      hhgt_kieu: null,
      hhgt_muc: null,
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

/**
 * Công nợ và phí định kỳ: những chỗ **số nguồn tự lệch** hoặc cấu hình cũ không nhất quán.
 * ETL chép nguyên số của hệ cũ (ADR-007 mục 7) nên các lệch này không làm verify FAIL,
 * chỉ ghi `migration_issue` mức cảnh báo để chủ dự án rà trước khi chuyển hẳn.
 */
async function kiem_cong_no(
  c: pg.ClientBase,
  nguon: Map<string, Sheet>,
  tf: Map<string, BanGhi[]>,
  issues: SoIssue,
): Promise<MucKiem> {
  const chi_tiet: string[] = [];
  const canh_bao = (bang: string, code: string, cot: string, ma_loi: string, thong_diep: string) =>
    issues.them({ muc_do: 'canh_bao', bang, code, cot, ma_loi, thong_diep });

  // 1. `con_lai` sinh trong DB so với `ConLai` của nguồn, và trạng thái so với số tiền.
  const codes = (tf.get('fin.cong_no') ?? []).map((d) => String(d.code));
  const { rows } = await c.query<{ code: string; con_lai: string | null }>(
    `select code, con_lai::text from fin.cong_no where code = any($1::text[])`,
    [codes],
  );
  const con_lai_db = new Map(rows.map((r) => [r.code, BigInt(r.con_lai ?? '0')]));
  let lech_so = 0;
  let lech_tt = 0;
  for (const d of lay_sheet(nguon, 'CongNo')) {
    const code = (d.MaCN ?? '').trim();
    const db = con_lai_db.get(code);
    if (db === undefined) continue;
    const nguon_con_lai = chuan_tien(d.ConLai ?? '').gia_tri;
    if (nguon_con_lai != null && BigInt(nguon_con_lai) !== db) {
      lech_so++;
      canh_bao(
        'CongNo',
        code,
        'ConLai',
        'lech_cong_thuc_cn',
        `ConLai nguồn ${nguon_con_lai} ≠ con_lai sinh trong DB ${db}`,
      );
    }
    const tong = BigInt(chuan_tien(d.TongTien ?? '').gia_tri ?? '0');
    const thu = BigInt(chuan_tien(d.DaThu ?? '').gia_tri ?? '0');
    const gt = BigInt(chuan_tien(d.GiamTru ?? '').gia_tri ?? '0');
    const nhan = (d.TrangThai ?? '').trim();
    const suy = trang_thai_tu_so(tong, thu, gt);
    if (nhan !== '' && nhan !== 'Chờ số liệu' && ma_enum('TT_CN', nhan) !== suy) {
      lech_tt++;
      canh_bao(
        'CongNo',
        code,
        'TrangThai',
        'lech_trang_thai_cn',
        `TrangThai nguồn "${nhan}" khác trạng thái suy từ số tiền (${suy})`,
      );
    }
  }
  chi_tiet.push(
    `${con_lai_db.size} khoản công nợ: ${lech_so} lệch ConLai, ${lech_tt} lệch trạng thái`,
  );

  // 2. Q5: dịch vụ tính phí bậc thang có chu kỳ thu không tính được (năm, gói, 2 lần…).
  let bt_nam = 0;
  for (const d of lay_sheet(nguon, 'CH_DichVu')) {
    if ((d.CachTinhPhi ?? '').trim() !== 'Bậc thang') continue;
    const chu_ky = (d.ChuKyThu ?? '').trim();
    if (['', 'Tháng', 'Quý', '1 lần'].includes(chu_ky)) continue;
    bt_nam++;
    canh_bao(
      'CH_DichVu',
      (d.ID ?? '').trim(),
      'ChuKyThu',
      'cau_hinh_bac_thang_nam',
      `Dịch vụ ${(d.MaDV ?? '').trim()} tính phí bậc thang nhưng chu kỳ thu "${chu_ky}" nên không tính được phí (Q5)`,
    );
  }

  // Dịch vụ khách đang dùng mà lập phí định kỳ không ra tiền. Dòng danh mục mặc định như `dv_catalog_`.
  // `2 lần`…`5 lần` là thu chia đợt cho một việc (chủ dự án, 2026-12-14): không phải thiếu sót.
  const danh_muc = new Map<string, Dong>();
  for (const d of lay_sheet(nguon, 'CH_DichVu')) {
    const ma = (d.MaDV ?? '').trim();
    const mac_dinh = !(d.MaKH ?? '').trim() && !(d.LinhVuc ?? '').trim();
    if (mac_dinh ? !danh_muc.get(`md|${ma}`) : !danh_muc.has(ma)) {
      danh_muc.set(mac_dinh ? `md|${ma}` : ma, d);
    }
  }
  let khong_lap = 0;
  for (const s of lay_sheet(nguon, 'KH_DichVu')) {
    if (['Tạm dừng', 'Kết thúc'].includes((s.TrangThai ?? '').trim())) continue;
    const ma = (s.MaDV ?? '').trim();
    const dv = danh_muc.get(`md|${ma}`) ?? danh_muc.get(ma);
    const chu_ky = (dv?.ChuKyThu ?? '').trim();
    // Chu kỳ `Năm` vẫn lập dòng, nhưng bậc thang không tính được trừ khi có phí riêng.
    const bac_thang_nam =
      chu_ky === 'Năm' &&
      (dv?.CachTinhPhi ?? '').trim() === 'Bậc thang' &&
      !(Number(chuan_tien(s.MucPhiRieng ?? '').gia_tri ?? 0) > 0);
    if (['', 'Tháng', 'Quý', 'Năm', '1 lần'].includes(chu_ky) && !bac_thang_nam) continue;
    khong_lap++;
    canh_bao(
      'KH_DichVu',
      (s.ID ?? '').trim(),
      'MaDV',
      'dich_vu_khong_lap_phi',
      /^[2-5] lần$/.test(chu_ky)
        ? `Khách ${(s.MaKH ?? '').trim()} dùng ${ma}: "${chu_ky}" là thu chia đợt cho một việc, không lập phí định kỳ (thu qua đơn hàng)`
        : `Khách ${(s.MaKH ?? '').trim()} dùng ${ma} (chu kỳ "${chu_ky}") sẽ không được tính phí định kỳ`,
    );
  }

  // 3. Q2: khung bậc thang có lỗ hổng hoặc chồng lấn bậc.
  const khung = new Map<string, Array<{ id: string; tu: number; den: number | null }>>();
  for (const d of lay_sheet(nguon, 'CH_BacThang')) {
    const k = `${(d.MaDV ?? '').trim()}|${(d.MaKH ?? '').trim()}|${(d.LinhVuc ?? '').trim()}`;
    const tu = Math.max(0, Number((d.TuSoHD ?? '').trim() || 0) || 0);
    const den_so = Number((d.DenSoHD ?? '').trim() || 0) || 0;
    const g = khung.get(k) ?? [];
    g.push({ id: (d.ID ?? '').trim(), tu, den: den_so > 0 ? den_so : null });
    khung.set(k, g);
  }
  let lo_hong = 0;
  for (const [k, g] of khung) {
    const bac = g.filter((x) => x.tu > 0 || x.den !== null).sort((a, b) => a.tu - b.tu);
    for (let i = 0; i < bac.length; i++) {
      const x = bac[i]!;
      const truoc = i === 0 ? null : bac[i - 1]!;
      const ly_do =
        truoc === null
          ? x.tu > 1
            ? `bậc đầu bắt đầu từ ${x.tu}, bỏ trống 1–${x.tu - 1}`
            : null
          : truoc.den === null
            ? 'có bậc sau một bậc "trở lên"'
            : x.tu > truoc.den + 1
              ? `trống ${truoc.den + 1}–${x.tu - 1}`
              : x.tu <= truoc.den
                ? `chồng lấn với bậc ${truoc.tu}–${truoc.den}`
                : null;
      if (ly_do === null) continue;
      lo_hong++;
      canh_bao('CH_BacThang', x.id, 'TuSoHD', 'bac_thang_lo_hong', `Khung ${k}: ${ly_do} (Q2)`);
    }
  }
  chi_tiet.push(
    `${khung.size} khung bậc thang: ${lo_hong} lỗ hổng/chồng lấn, ${bt_nam} dịch vụ bậc thang không tính được phí`,
    `${khong_lap} dịch vụ khách đang dùng không được lập phí định kỳ`,
  );
  return { ten: 'cong_no', ket_qua: 'PASS', chi_tiet: chi_tiet.slice(0, 50) };
}

/** `BangViec.js:bv_qIdx_`: chuỗi hành động hệ cũ tính là "bị trả về". */
const TRA_VE_CU = /^(Trả về|Khách yêu cầu chỉnh sửa|Cơ quan KHÔNG chấp nhận)/;

/** Các bảng Bảng việc đọc (`bang-viec-du-lieu.ts`). */
const BANG_BANG_VIEC = [
  'crm.khao_sat',
  'sys.users',
  'sys.cau_hinh_bang_viec',
  'ops.mau_cong_viec',
  'crm.khach_hang',
  'crm.kh_dich_vu',
  'sales.dich_vu',
  'ops.pmkt_thong_tin',
  'ops.cong_viec',
  'ops.cong_viec_checklist',
  'ops.cong_viec_khoan_no',
  'ops.cong_viec_email_kh',
  'ops.bao_cao',
  'ops.bao_cao_lich_su',
  'ops.ho_so_chung_tu',
  'fin.hoa_don_thang',
  'fin.cong_no',
  'fin.no_thue',
  'fin.no_bao_hiem',
] as const;

/** Đọc lại từ DB đúng các dòng ETL đã nạp (dòng tạo trên hệ mới không tính), cột như kết quả transform. */
async function doc_bang_viec_db(
  c: pg.ClientBase,
  tf: Map<string, BanGhi[]>,
): Promise<Map<string, BanGhi[]>> {
  const kq = new Map<string, BanGhi[]>();
  const ids = (bang: string) => (tf.get(bang) ?? []).map((d) => String(d.id));
  for (const bang of BANG_BANG_VIEC) {
    const [dieu_kien, tham_so] =
      bang === 'sys.cau_hinh_bang_viec'
        ? ['t.id = any($1::uuid[])', ids(bang)]
        : bang === 'ops.cong_viec_checklist' || bang === 'ops.cong_viec_khoan_no'
          ? ['t.cong_viec_id = any($1::uuid[])', ids('ops.cong_viec')]
          : [
              't.code = any($1::text[]) and t.deleted_at is null',
              (tf.get(bang) ?? []).map((d) => String(d.code)),
            ];
    const { rows } = await c.query<{ j: BanGhi }>(
      `select to_jsonb(t) as j from ${ten_bang(bang)} t where ${dieu_kien}`,
      [tham_so],
    );
    kq.set(
      bang,
      rows.map((r) => r.j),
    );
  }
  return kq;
}

const hom_nay_vn = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/**
 * Điểm Bảng việc (ADR-008 mục 7, Q11): tính lại bằng `@dnl/domain` từ kết quả transform và từ DB đã nạp,
 * với cấu hình theo `tu_ky`, rồi so điểm tổng và từng nhóm của mọi nhân viên × tối đa 12 tháng gần nhất.
 * Có `BangViec_Diem.csv` (`Ky, MaND, Diem`, tùy chọn `KhaoSatTB`: điểm hệ cũ) trong thư mục nguồn thì so
 * thêm với điểm DB.
 * Checklist việc nhập liệu: số bước DB = transform (FAIL), khác `buoc_cua_viec` theo cấu hình chỉ cảnh báo.
 */
function kiem_bang_viec(
  nguon: Map<string, Sheet>,
  tf: Map<string, BanGhi[]>,
  db: Map<string, BanGhi[]>,
  hom_nay: string,
  issues: SoIssue,
  loi: string[],
  chi_tiet: string[],
): void {
  const n_tf = dung_nguon(tf);
  const n_db = dung_nguon(db);
  const ma_nd = new Map((tf.get('sys.users') ?? []).map((u) => [String(u.id), String(u.code)]));
  const ten_nv = (id: string) => ma_nd.get(id) ?? id;

  if (bang_bam(n_tf.cau_hinh) !== bang_bam(n_db.cau_hinh)) {
    loi.push('Cấu hình Bảng việc trong DB khác kết quả transform');
  }

  const thang = [
    ...new Set(
      n_tf.viec
        .map((v) => (v.han ?? '').slice(0, 7))
        .filter((k) => /^\d{4}-\d{2}$/.test(k) && k <= hom_nay.slice(0, 7)),
    ),
  ]
    .sort()
    .slice(-12);
  const diem_db = new Map<string, DiemNhanVien[] | null>();
  const tinh_db = (ky: string) => {
    if (!diem_db.has(ky)) diem_db.set(ky, diem_thang(n_db, ky, hom_nay));
    return diem_db.get(ky)!;
  };
  let so_so = 0;
  let chua_cau_hinh = 0;
  const lech_diem: string[] = [];
  for (const ky of thang) {
    const a = diem_thang(n_tf, ky, hom_nay);
    const b = tinh_db(ky);
    if (!a && !b) {
      chua_cau_hinh++;
      continue;
    }
    const bb = new Map((b ?? []).map((x) => [x.nv, bang_bam(tom_tat_diem(x.diem))]));
    for (const x of a ?? []) {
      so_so++;
      const db_x = bb.get(x.nv);
      bb.delete(x.nv);
      if (db_x !== bang_bam(tom_tat_diem(x.diem))) {
        lech_diem.push(`Điểm ${ky} ${ten_nv(x.nv)}: DB khác transform`);
      }
    }
    for (const nv of bb.keys()) lech_diem.push(`Điểm ${ky} ${ten_nv(nv)}: chỉ có trong DB`);
  }
  loi.push(...lech_diem);
  chi_tiet.push(
    `Điểm Bảng việc: ${so_so} lượt nhân viên × tháng trên ${thang.length} tháng (hôm nay ${hom_nay})` +
      (chua_cau_hinh ? `, ${chua_cau_hinh} tháng trước cấu hình đầu tiên bỏ qua` : ''),
  );

  const cu = lay_sheet(nguon, 'BangViec_Diem');
  if (cu.length === 0) chi_tiet.push('Chưa có điểm hệ cũ (BangViec_Diem.csv), bỏ qua so với hệ cũ');
  else {
    const kq = so_diem_he_cu({
      n: n_db,
      cu,
      co_cot_ks: nguon.get('BangViec_Diem')?.cot.includes('KhaoSatTB') ?? false,
      id_nd: new Map([...ma_nd].map(([id, ma]) => [ma, id])),
      hom_nay,
      diem_goc: tinh_db,
    });
    loi.push(...kq.lech);
    chi_tiet.push(kq.tom_tat);
  }

  // Checklist việc nhập liệu.
  const dem = (n: NguonBangViec) =>
    new Map(checklist_nhap_lieu(n).map((x) => [x.code, x] as const));
  const ck_tf = dem(n_tf);
  const ck_db = dem(n_db);
  let lech_buoc = 0;
  for (const [code, x] of ck_tf) {
    const y = ck_db.get(code);
    if (!y || y.buoc.length !== x.buoc.length) {
      loi.push(
        `Checklist nhập liệu ${code}: DB ${y ? y.buoc.length : 'không có'} bước ≠ transform ${x.buoc.length}`,
      );
      continue;
    }
    if (y.mong && bang_bam(y.mong) !== bang_bam(y.buoc)) {
      lech_buoc++;
      issues.them({
        muc_do: 'canh_bao',
        bang: 'ops.cong_viec',
        code,
        cot: 'checklist',
        gia_tri: `${y.buoc.length}/${y.mong.length}`,
        ma_loi: 'checklist_lech_buoc',
        thong_diep: `Checklist ${y.buoc.length} bước, cấu hình kỳ ${y.ky} cho ${y.mong.length} bước (${y.mong.filter((b) => !y.buoc.includes(b)).join(', ') || 'khác thứ tự / tên'})`,
      });
    }
  }
  for (const code of ck_db.keys()) {
    if (!ck_tf.has(code)) loi.push(`Checklist nhập liệu ${code}: chỉ có trong DB`);
  }
  chi_tiet.push(
    `${ck_tf.size} việc nhập liệu, ${lech_buoc} việc lệch bước theo cấu hình (cảnh báo)`,
  );
}

/**
 * Việc định kỳ, báo cáo, chứng từ, khóa sổ (ADR-008 mục 7): đếm theo nhóm giữa nguồn (chỉ dòng được nạp)
 * và DB, các liên kết mà Postgres không ràng buộc, điểm Bảng việc và checklist nhập liệu.
 */
async function kiem_viec_dinh_ky(
  c: pg.ClientBase,
  nguon: Map<string, Sheet>,
  tf: Map<string, BanGhi[]>,
  hom_nay: string,
  issues: SoIssue,
): Promise<MucKiem> {
  const loi: string[] = [];
  const chi_tiet: string[] = [];
  const ma_nap = (bang: string) => (tf.get(bang) ?? []).map((d) => String(d.code));
  const dong_nap = (sheet: string, khoa: string, bang: string) => {
    const nap = new Set(ma_nap(bang));
    return lay_sheet(nguon, sheet).filter((d) => nap.has((d[khoa] ?? '').trim()));
  };
  const dem = (ds: readonly string[]) => {
    const m: TongNhom = new Map();
    for (const k of ds) cong(m, k, '1');
    return m;
  };
  const dem_db = async (bang: string, nhom: string, dieu_kien = 'true') => {
    const { rows } = await c.query<{ k: string; s: string }>(
      `select ${nhom} as k, count(*)::text as s from ${ten_bang(bang)} t
        where t.code = any($1::text[]) and t.deleted_at is null and ${dieu_kien} group by 1`,
      [ma_nap(bang)],
    );
    const m: TongNhom = new Map();
    for (const r of rows) cong(m, r.k, r.s);
    return m;
  };

  // Việc sinh từ mẫu theo (kỳ × mẫu): liên kết trong DB khớp kết quả transform.
  const mau_theo_id = new Map(
    (tf.get('ops.mau_cong_viec') ?? []).map((d) => [String(d.id), String(d.code)]),
  );
  const viec = (tf.get('ops.cong_viec') ?? []).filter((v) => v.mau_cong_viec_id);
  const viec_tf = dem(
    viec.map((v) => `${String(v.ky ?? '-')}|${mau_theo_id.get(String(v.mau_cong_viec_id))}`),
  );
  const { rows: viec_db } = await c.query<{ k: string; s: string }>(
    `select coalesce(t.ky, '-') || '|' || m.code as k, count(*)::text as s
       from ops.cong_viec t join ops.mau_cong_viec m on m.id = t.mau_cong_viec_id
      where t.code = any($1::text[]) and t.deleted_at is null group by 1`,
    [ma_nap('ops.cong_viec')],
  );
  so_sanh_tong('Việc theo kỳ × mẫu', viec_tf, new Map(viec_db.map((r) => [r.k, BigInt(r.s)])), loi);
  chi_tiet.push(`${viec.length} việc nối mẫu, ${viec_tf.size} nhóm (kỳ × mẫu)`);

  const bc = dong_nap('BaoCao', 'MaBC', 'ops.bao_cao');
  so_sanh_tong(
    'Phiếu báo cáo theo trạng thái',
    dem(bc.map((d) => ma_enum('TT_BC', d.TrangThai ?? '') ?? '-')),
    await dem_db('ops.bao_cao', `coalesce(t.trang_thai, '-')`),
    loi,
  );
  const ct = dong_nap('HoSoChungTu', 'ID', 'ops.ho_so_chung_tu');
  so_sanh_tong(
    'Chứng từ theo kỳ',
    dem(ct.map((d) => chuan_ky_thang(d.Ky ?? '').gia_tri ?? '-')),
    await dem_db('ops.ho_so_chung_tu', 't.ky'),
    loi,
  );
  const ks = dong_nap('PMKT_KhoaSo', 'ID', 'ops.khoa_so');
  const da_khoa = ks.filter((d) => ma_enum('TT_KHOA_SO', d.TrangThai ?? '') === 'da_khoa').length;
  so_sanh_tong(
    'Tháng đã khóa sổ',
    new Map([['da_khoa', BigInt(da_khoa)]]),
    await dem_db('ops.khoa_so', `'da_khoa'::text`, `t.trang_thai = 'da_khoa'`),
    loi,
  );
  chi_tiet.push(`${bc.length} phiếu, ${ct.length} dòng chứng từ, ${da_khoa} tháng đã khóa sổ`);

  const ls = dong_nap('BaoCao_LichSu', 'ID', 'ops.bao_cao_lich_su');
  const tra_ve = ls.filter((d) => TRA_VE_CU.test((d.HanhDong ?? '').normalize('NFC'))).length;
  const { rows: tv } = await c.query<{ n: number }>(
    `select count(*)::int as n from ops.bao_cao_lich_su
      where code = any($1::text[]) and deleted_at is null and hanh_dong = any($2::text[])`,
    [ma_nap('ops.bao_cao_lich_su'), HANH_DONG_TRA_VE],
  );
  if (tv[0]!.n !== tra_ve) loi.push(`Lần bị trả về: nguồn ${tra_ve} ≠ DB ${tv[0]!.n}`);
  chi_tiet.push(`${tra_ve} lần bị trả về`);

  const { rows: lien_ket } = await c.query<{ ten: string; n: number }>(
    `select 'phiếu có việc nhưng việc không trỏ phiếu' as ten, count(*)::int as n
       from ops.bao_cao b join ops.cong_viec v on v.id = b.cong_viec_id
      where b.deleted_at is null and v.deleted_at is null and v.bao_cao_id is null
     union all
     select 'việc có phiếu nhưng phiếu không trỏ việc', count(*)::int
       from ops.cong_viec v join ops.bao_cao b on b.id = v.bao_cao_id
      where b.deleted_at is null and v.deleted_at is null and b.cong_viec_id is null
     union all
     select 'khoản nợ của việc không tồn tại', count(*)::int from ops.cong_viec_khoan_no k
      where not exists (select 1 from fin.no_thue t where k.loai = 'thue' and t.id = k.khoan_no_id)
        and not exists
            (select 1 from fin.no_bao_hiem t where k.loai = 'bao_hiem' and t.id = k.khoan_no_id)`,
  );
  for (const r of lien_ket) if (r.n > 0) loi.push(`${r.ten}: ${r.n}`);

  kiem_bang_viec(nguon, tf, await doc_bang_viec_db(c, tf), hom_nay, issues, loi, chi_tiet);

  return {
    ten: 'viec_dinh_ky',
    ket_qua: loi.length ? 'FAIL' : 'PASS',
    chi_tiet: [...chi_tiet, ...loi.slice(0, 50)],
  };
}

/** Khóa ngoại dạng mảng (Postgres không ràng buộc) và mã tham chiếu không có FK. */
/** Số trao đổi trên mỗi việc, dự án, đề xuất khớp số dòng nguồn. */
async function kiem_binh_luan(c: pg.ClientBase, nguon: Map<string, Sheet>): Promise<MucKiem> {
  const loi: string[] = [];
  const chi_tiet: string[] = [];
  for (const [sheet, bang, cha, cot_cha, cot_nguon] of [
    ['TraoDoiNB', 'ops.cong_viec_binh_luan', 'ops.cong_viec', 'cong_viec_id', 'MaDT'],
    ['TraoDoiNB', 'ops.de_xuat_binh_luan', 'ops.de_xuat', 'de_xuat_id', 'MaDT'],
    ['DuAn_TraoDoi', 'ops.du_an_binh_luan', 'ops.du_an', 'du_an_id', 'MaDA'],
  ] as const) {
    const cuaDeXuat = bang === 'ops.de_xuat_binh_luan';
    const ds = lay_sheet(nguon, sheet).filter(
      (d) => ((d.Loai ?? '').trim() === 'DX') === cuaDeXuat,
    );
    const can: TongNhom = new Map();
    for (const d of ds) cong(can, (d[cot_nguon] ?? '').trim(), '1');
    const { rows } = await c.query<{ k: string; s: string }>(
      `select p.code as k, count(*)::text as s from ${ten_bang(bang)} t
         join ${ten_bang(cha)} p on p.id = t.${cot_cha}
        where t.code = any($1::text[]) and t.deleted_at is null group by 1`,
      [ds.map((d) => (d.ID ?? '').trim())],
    );
    so_sanh_tong(`${sheet} theo bản ghi`, can, new Map(rows.map((r) => [r.k, BigInt(r.s)])), loi);
    chi_tiet.push(`${sheet}: ${ds.length} dòng nguồn cần chuyển`);
  }
  return {
    ten: 'binh_luan',
    ket_qua: loi.length ? 'FAIL' : 'PASS',
    chi_tiet: loi.length ? loi.slice(0, 50) : chi_tiet,
  };
}

async function kiem_khoa_ngoai(c: pg.ClientBase, issues: SoIssue): Promise<MucKiem> {
  const loi: string[] = [];
  const mang: Array<[string, string, string]> = [
    ['ops.du_an', 'thanh_vien', 'sys.users'],
    ['ops.cong_viec', 'nguoi_phoi_hop', 'sys.users'],
    ['ops.cong_viec', 'cho_viec', 'ops.cong_viec'],
    ['ops.mau_cong_viec', 'chi_khach', 'crm.khach_hang'],
    ['ops.de_xuat', 'nguoi_duyet', 'sys.users'],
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
      where con.contype = 'f' and not con.convalidated and n.nspname in ('sys','crm','sales','fin','ops','hr')`,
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

/** Cột spec ghi `giu` nhưng ETL còn dẫn xuất tiếp (`viec-dinh-ky.ts`): không so với chuỗi gốc. */
const DAN_XUAT = new Set([
  // ZNS (K35a, `zns-du-lieu.ts`).
  'crm.zns_mau.tag',
  'crm.zns_mau.da_duyet',
  'crm.zns_chien_dich.bo_loc',
  'crm.zns_chien_dich.lich',
  'crm.zns_chien_dich.trang_thai',
  'crm.zns_chien_dich.ly_do',
  'crm.zns_gui.nguon',
  'crm.zns_gui.sdt',
  'crm.zns_gui.template_id',
  'crm.zns_gui.trang_thai',
  'crm.zns_gui.ghi_chu',
  'sys.mang_nghiep_vu.mang',
  'sys.mang_nghiep_vu.loai_du_lieu',
  'ops.cong_viec.ky',
  'ops.lich_nghia_vu.thang',
  'ops.lich_nghia_vu.ngay',
  'ops.lich_nghia_vu.can_cu',
  'ops.bao_cao.ngay_gui_ket_qua',
  'ops.bao_cao_lich_su.hanh_dong',
  'ops.bao_cao_lich_su.noi_dung',
  // Nội dung Zalo chỉ giữ 90 ngày; uid trống thành chuỗi rỗng (`zalo-du-lieu.ts`).
  'crm.zalo_su_kien.noi_dung',
  'crm.zalo_su_kien.uid',
  'crm.trao_doi.noi_dung',
]);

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
          if (bang === 'sys.cai_dat' || DAN_XUAT.has(`${bang}.${dich}`)) continue;
          let s = goc[nguon_cot] ?? '';
          // Thẻ `[WEB:ref]` đã tách sang `crm.web_lead` (`hau_web_lead`).
          if (bang === 'crm.co_hoi' && dich === 'ghi_chu') {
            const tach = tach_the_ref_web(s);
            if (tach.ref.length) s = tach.ghi_chu;
          }
          const mong = s.trim() === '' ? null : s;
          // Cột `not null default ''`: ô trống ở nguồn thành chuỗi rỗng.
          if (mong === null && r[dich] === '') continue;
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

/**
 * Cài đặt ngay sau khi nạp: không còn dòng ETL nào ngoài danh sách được chuyển (kể cả đã xóa mềm,
 * giá trị vẫn nằm đó) và mọi công tắc job đang tắt. Chỉ in tên khóa, không in giá trị.
 */
/** Gia hạn dịch vụ, chữ ký số (S18): hạn không đảo ngược, chuỗi `thay_bang` không vòng, đếm theo trạng thái. */
async function kiem_gia_han_dich_vu(c: pg.ClientBase): Promise<MucKiem> {
  const loi: string[] = [];
  for (const bang of ['crm.chu_ky_so', 'crm.dich_vu_co_han']) {
    const { rows } = await c.query<{ code: string }>(
      `select code from ${bang} where deleted_at is null and tu_ngay is not null
         and den_ngay is not null and den_ngay < tu_ngay order by 1 limit 5`,
    );
    for (const r of rows) loi.push(`${bang} ${r.code}: hạn trước ngày bắt đầu`);
  }
  const vong = await c.query<{ code: string }>(
    `with recursive d(goc, id, buoc, vong) as (
       select id, thay_bang_id, 1, false from crm.chu_ky_so where thay_bang_id is not null
       union all
       select d.goc, c.thay_bang_id, d.buoc + 1, c.thay_bang_id = d.goc
         from d join crm.chu_ky_so c on c.id = d.id
        where c.thay_bang_id is not null and not d.vong and d.buoc < 50
     )
     select distinct s.code from d join crm.chu_ky_so s on s.id = d.goc where d.vong order by 1 limit 5`,
  );
  for (const r of vong.rows) loi.push(`crm.chu_ky_so ${r.code}: chuỗi thay thế bị vòng`);
  const tu_tro = await c.query<{ code: string }>(
    `select code from crm.chu_ky_so where thay_bang_id = id limit 5`,
  );
  for (const r of tu_tro.rows) loi.push(`crm.chu_ky_so ${r.code}: tự thay bằng chính nó`);
  const dem = await c.query<{ k: string; n: number }>(
    `select 'chu_ky_so.' || coalesce(trang_thai_sd, 'trong') as k, count(*)::int as n
       from crm.chu_ky_so where deleted_at is null group by 1
     union all
     select 'dich_vu_co_han.' || coalesce(trang_thai, 'trong'), count(*)::int
       from crm.dich_vu_co_han where deleted_at is null group by 1 order by 1`,
  );
  const chi_tiet = [...loi, ...dem.rows.map((r) => `${r.k}: ${r.n}`)];
  return { ten: 'gia_han_dich_vu', ket_qua: loi.length ? 'FAIL' : 'PASS', chi_tiet };
}

async function kiem_cai_dat(c: pg.ClientBase): Promise<MucKiem> {
  const cam = await c.query<{ ten: string }>(
    `select t.ten from sys.cai_dat t
       join mig.load_ledger l on l.bang = 'sys.cai_dat' and l.code = t.code
      where t.ten <> all($1::text[]) order by 1`,
    [CAI_DAT_DUOC_CHUYEN],
  );
  const ct = await c.query<{ ten: string; gia_tri: string }>(
    `select ten, gia_tri from sys.cai_dat where ten = any($1::text[]) and deleted_at is null
      order by 1`,
    [CONG_TAC_JOB],
  );
  const loi = [
    ...cam.rows.map((r) => `${r.ten}: không thuộc danh sách được chuyển mà còn trong sys.cai_dat`),
    ...ct.rows
      .filter((r) => cong_tac_bat(r.ten, r.gia_tri))
      .map((r) => `${r.ten}: công tắc job đang bật`),
  ];
  return { ten: 'cai_dat', ket_qua: loi.length ? 'FAIL' : 'PASS', chi_tiet: loi };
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
  /** Ngày chấm điểm Bảng việc (`yyyy-MM-dd`); mặc định hôm nay giờ Việt Nam. */
  hom_nay?: string;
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
  tf.set(
    'sys.cau_hinh_bang_viec',
    doc_jsonl<BanGhi>(path.join(tc.vao, 'sys.cau_hinh_bang_viec.jsonl')),
  );
  const hom_nay = tc.hom_nay ?? hom_nay_vn();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hom_nay)) throw new Error('--hom-nay phải dạng yyyy-MM-dd');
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
      await doi_theo_ma_da_co(c, tf);
      muc.push(await kiem_trung_ma(c, tf));
      muc.push(await kiem_so_dong(c, nguon, tf, tk));
      muc.push(await kiem_tong_tien(c, nguon, tf));
      muc.push(await kiem_cong_thuc_don(c, tf, issues));
      muc.push(await kiem_cong_no(c, nguon, tf, issues));
      muc.push(await kiem_viec_dinh_ky(c, nguon, tf, hom_nay, issues));
      muc.push(await kiem_binh_luan(c, nguon));
      muc.push(await kiem_khoa_ngoai(c, issues));
      muc.push(await kiem_mau(c, nguon, tf, tc.mau ?? 1));
      muc.push(await kiem_pham_vi(c, nguon, tf));
      muc.push(await kiem_quyen(c, mt));
      muc.push(await kiem_cai_dat(c));
      muc.push(await kiem_gia_han_dich_vu(c));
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
