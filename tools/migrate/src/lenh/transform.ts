import { MA_QUYEN, MA_TRAN_MAC_DINH, type MaQuyen } from '@dnl/domain';
import { chuyen_bao_cao_nv } from './bao-cao-nv.js';
import { chuyen_bang_luong, chuyen_kpi_ke_toan } from './kpi.js';
import { chuyen_de_xuat, chuyen_loai_de_xuat, COT_BINH_LUAN_DX } from './de-xuat.js';
import path from 'node:path';
import { chuan_mat_khau, chuan_mot_la_true, salt_hop_le, tach_danh_sach } from '../chuan-hoa.js';
import { chuyen_mang_nghiep_vu, hau_mang_nghiep_vu } from './mang-nghiep-vu.js';
import {
  doc_jsonl,
  doc_manifest,
  doc_seq,
  doc_thu_muc_csv,
  ghi_jsonl,
  ghi_manifest,
  kiem_tra_nguon,
  tao_thu_muc,
  type Dong,
  type Sheet,
} from '../io.js';
import { BO_DONG, SoIssue, type Issue } from '../issue.js';
import {
  co_cong_tac_json,
  duoc_chuyen,
  la_cai_dat,
  tach_cai_dat,
  tat_cong_tac,
} from '../mapping/cai-dat.js';
import { SHEET_LUU_TRU } from '../legacy/sheets.js';
import type { BangConSpec, BangSpec, CotSpec } from '../mapping/kieu.js';
import { chuyen_o, phan_tich_quy_tac, type NguCanh } from '../mapping/quy-tac.js';
import { BANG } from '../mapping/spec.js';
import { id_cua_con, id_cua_ma } from '../uuid.js';
import {
  chuyen_bac_thang,
  chuyen_cong_no,
  chuyen_doi_chieu,
  chuyen_gia_han,
  chuyen_hoa_don_thang,
  chuyen_nhac_no,
  chuyen_rui_ro,
  hau_bac_thang,
  hau_da_thu_khi_lap,
  hau_rui_ro_trung,
  hau_trung_hoa_don_thang,
  hau_trung_lap_phi,
  hau_trung_no_cu,
} from './cong-no.js';
import {
  chuyen_bao_cao,
  chuyen_lich_nghia_vu,
  chuyen_lich_su_bao_cao,
  chuyen_mau_cong_viec,
  chuyen_quy_trinh,
  chuyen_yeu_cau,
  hau_viec_dinh_ky,
} from './viec-dinh-ky.js';
import { chuyen_khao_sat } from './khao-sat.js';
import { hau_web_lead } from './web-lead-du-lieu.js';
import { chuyen_trao_doi, chuyen_zalo_log } from './zalo-du-lieu.js';
import { writeFileSync } from 'node:fs';

export type BanGhi = Record<string, unknown>;

/** Vai trò có cột trong CH_PhanQuyen. AD có mọi quyền, NCC không có quyền nào (`Config.js`). */
export const COT_VAI_TRO = {
  NhanVien: 'NV',
  TruongNhom: 'TN',
  QuanLy: 'QL',
  KhachHang: 'KH',
} as const;
export type VaiTroCoCot = (typeof COT_VAI_TRO)[keyof typeof COT_VAI_TRO];

export interface MaTranQuyen {
  /** Vai trò → mã quyền được cấp. */
  vai_tro: Record<VaiTroCoCot, MaQuyen[]>;
  /** Mã quyền → mô tả trên sheet. */
  mo_ta: Record<string, string>;
}

export interface ThongKeSheet {
  /** Số dòng nguồn (gồm cả sheet lưu trữ `_LT`). */
  so_dong: number;
  /** Số dòng bị bỏ (mỗi dòng có đúng một issue `bo_dong`). */
  so_bo: number;
  /** Số dòng ETL tự sinh thêm vào bảng đích (quy trình duyệt, Q7). */
  so_sinh?: number;
}

export interface SeqBang {
  bang: string;
  sheet: string;
  tien_to: string;
  do_dem: number;
  /** Giá trị `seq_<Sheet>` xuất từ Script Properties, nếu có. */
  seq: number | null;
}

export interface KetQuaTransform {
  /** `schema.bang` → bản ghi, theo thứ tự nạp. */
  bang: Map<string, BanGhi[]>;
  ma_tran_quyen: MaTranQuyen | null;
  thong_ke: Record<string, ThongKeSheet>;
  seq: SeqBang[];
  issues: SoIssue;
}

const MANG: Record<string, string> = {
  'Tất cả': 'tat_ca',
  'Kế toán': 'ke_toan',
  'Pháp lý': 'phap_ly',
};
const TRANG_THAI_ND: Record<string, string> = { 'Hoạt động': 'hoat_dong', Khóa: 'khoa' };
const VAI_TRO_ND: Record<string, string> = {
  'Nhân viên': 'NV',
  'Trưởng nhóm': 'TN',
  'Quản lý': 'QL',
  Admin: 'AD',
  'Khách hàng': 'KH',
  'Nhà cung cấp': 'NCC',
};

const nfc = (s: string) => s.normalize('NFC').trim();

/** Mã hợp lệ của mỗi bảng đích: đầu tiên theo vòng 1 (mã không rỗng, không trùng), sau đó thay bằng tập cuối. */
class SoMa {
  private readonly ma = new Map<string, Set<string>>();
  dat(bang: string, ds: Set<string>) {
    this.ma.set(bang, ds);
  }
  lay(bang: string): ReadonlySet<string> {
    return this.ma.get(bang) ?? new Set();
  }
}

interface DongNguon {
  code: string;
  dong: Dong;
  luu_tru: boolean;
  /** Thứ tự dòng trên Sheet (1-based) sau khi bỏ dòng thiếu mã, trùng mã. */
  thu_tu: number;
}

/** Vòng 1: lấy các dòng có mã hợp lệ, bỏ dòng thiếu mã hoặc trùng mã. */
function loc_dong(spec: BangSpec, sheets: Map<string, Sheet>, issues: SoIssue, tk: ThongKeSheet) {
  const kq: DongNguon[] = [];
  const da_co = new Set<string>();
  const nguon: Array<[Sheet | undefined, boolean]> = [[sheets.get(spec.sheet), false]];
  const lt = SHEET_LUU_TRU[spec.sheet];
  if (lt) nguon.push([sheets.get(lt), true]);
  for (const [sheet, luu_tru] of nguon) {
    if (!sheet) continue;
    sheet.dong.forEach((dong, i) => {
      tk.so_dong++;
      const code = (dong[spec.khoa] ?? '').trim();
      const bo = (ly_do: string) => {
        tk.so_bo++;
        issues.them({
          muc_do: 'loi',
          bang: spec.sheet,
          code: code || `#${i + 2}`,
          cot: spec.khoa,
          ma_loi: BO_DONG,
          thong_diep: ly_do,
        });
      };
      if (code === '') return bo(`Dòng ${i + 2}${luu_tru ? ' (lưu trữ)' : ''} thiếu ${spec.khoa}`);
      if (da_co.has(code))
        return bo(`Trùng mã ${code}${luu_tru ? ' giữa sheet chính và _LT' : ''}`);
      da_co.add(code);
      kq.push({ code, dong, luu_tru, thu_tu: kq.length + 1 });
    });
  }
  return kq;
}

function chuyen_nguoi_dung(dong: Dong, ban_ghi: BanGhi, ctx: NguCanh): string | undefined {
  const mk = chuan_mat_khau(dong.MatKhauHash ?? '');
  const salt = (dong.Salt ?? '').trim();
  ban_ghi.password_hash = null;
  ban_ghi.password_algo = null;
  ban_ghi.password_salt = null;
  if (mk === undefined) {
    ctx.issues.them({
      muc_do: 'loi',
      bang: ctx.sheet,
      code: ctx.code,
      cot: 'MatKhauHash',
      ma_loi: 'mat_khau_sai_dinh_dang',
      thong_diep:
        'Hash mật khẩu không đúng định dạng của Auth.js; người dùng phải đặt lại mật khẩu',
    });
  } else if (mk) {
    if (!salt_hop_le(salt)) {
      ctx.issues.them({
        muc_do: 'loi',
        bang: ctx.sheet,
        code: ctx.code,
        cot: 'Salt',
        ma_loi: 'salt_hong',
        thong_diep:
          'Salt không phải 16 ký tự hex (Sheets có thể đã đổi thành số); người dùng phải đặt lại mật khẩu',
      });
    } else {
      ban_ghi.password_hash = mk.hash;
      ban_ghi.password_algo = mk.algo;
      ban_ghi.password_salt = salt;
    }
  }

  const vt = VAI_TRO_ND[nfc(dong.VaiTro ?? '')];
  if (!vt) return `VaiTro không hợp lệ: "${dong.VaiTro ?? ''}"`;
  ban_ghi.role_id = vt;

  const mang = nfc(dong.Mang ?? '');
  ban_ghi.mang = mang === '' ? 'tat_ca' : MANG[mang];
  if (!ban_ghi.mang) {
    ctx.issues.them({
      muc_do: 'canh_bao',
      bang: ctx.sheet,
      code: ctx.code,
      cot: 'Mang',
      gia_tri: mang,
      ma_loi: 'enum_la',
      thong_diep: 'Mảng không hợp lệ, lấy "Tất cả"',
    });
    ban_ghi.mang = 'tat_ca';
  }
  const tt = nfc(dong.TrangThai ?? '');
  ban_ghi.status = tt === '' ? 'hoat_dong' : (TRANG_THAI_ND[tt] ?? 'khoa');
  if (tt !== '' && !TRANG_THAI_ND[tt]) {
    ctx.issues.them({
      muc_do: 'canh_bao',
      bang: ctx.sheet,
      code: ctx.code,
      cot: 'TrangThai',
      gia_tri: tt,
      ma_loi: 'enum_la',
      thong_diep: 'Trạng thái không hợp lệ, khóa tài khoản cho an toàn',
    });
  }
  return undefined;
}

/** Phần tử của cột nguồn bảng con, dạng object khóa → giá trị. */
function tach_phan_tu(con: BangConSpec, raw: string, ctx: NguCanh): Array<Record<string, unknown>> {
  const s = raw.trim();
  if (s === '') return [];
  const json_loi = () =>
    ctx.issues.them({
      muc_do: 'canh_bao',
      bang: ctx.sheet,
      code: ctx.code,
      cot: con.nguon,
      gia_tri: s,
      ma_loi: 'json_loi',
      thong_diep: `Không đọc được ${con.nguon}`,
    });
  switch (con.dang) {
    case 'json_mang': {
      try {
        const v = JSON.parse(s) as unknown;
        if (Array.isArray(v)) {
          return v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
        }
      } catch {
        // rơi xuống báo lỗi
      }
      json_loi();
      return [];
    }
    case 'cap_ma_tien': {
      const kq: Array<Record<string, unknown>> = [];
      for (const cap of s.split(/[,;]/)) {
        const t = cap.trim();
        if (t === '') continue;
        const m = t.match(/^([^:\s]+)\s*:\s*(-?[\d.]+)$/);
        if (!m) {
          ctx.issues.them({
            muc_do: 'canh_bao',
            bang: ctx.sheet,
            code: ctx.code,
            cot: con.nguon,
            gia_tri: t,
            ma_loi: 'phan_bo_sai',
            thong_diep: 'Cặp MaCN:số tiền sai định dạng, bỏ qua',
          });
          continue;
        }
        kq.push({ MaCN: m[1], SoTien: m[2] });
      }
      return kq;
    }
    case 'mang_ma': {
      let ds: unknown[];
      try {
        const v = JSON.parse(s) as unknown;
        ds = Array.isArray(v) ? v : [v];
      } catch {
        ds = tach_danh_sach(s);
      }
      return ds.map((x) => ({ '*': String(x) }));
    }
    case 'khoan_no': {
      const kq: Array<Record<string, unknown>> = [];
      for (const ma of tach_danh_sach(s)) {
        const bao_hiem = ma.startsWith('NB');
        const bang = bao_hiem ? 'fin.no_bao_hiem' : 'fin.no_thue';
        if (!ctx.ma_hop_le(bang).has(ma)) {
          ctx.issues.them({
            muc_do: 'canh_bao',
            bang: ctx.sheet,
            code: ctx.code,
            cot: con.nguon,
            gia_tri: ma,
            ma_loi: 'mo_coi',
            thong_diep: `Không có ${ma} trong ${bang}, không nối`,
          });
          continue;
        }
        kq.push({ loai: bao_hiem ? 'bao_hiem' : 'thue', id: id_cua_ma(bang, ma) });
      }
      return kq;
    }
    case 'checklist': {
      try {
        const v = JSON.parse(s) as unknown;
        if (Array.isArray(v)) {
          return v.map((x) => (typeof x === 'string' ? { t: x } : (x as Record<string, unknown>)));
        }
      } catch {
        // `Tasks.js:cl_parse_`: không phải JSON thì mỗi dòng một mục
      }
      return s
        .split(/\r?\n/)
        .map((x) => x.replace(/^\s*[-•*+]\s*/, '').trim())
        .filter((x) => x !== '')
        .map((t) => ({ t }));
    }
  }
}

/** Cột `not null` mà ô nguồn hay để trống: lấy mặc định của schema. */
const MAC_DINH_COT: Record<string, number | string> = {
  'crm.goi_hddt.so_da_dung_dau_ky': 0,
  'crm.goi_hddt.trang_thai': 'dang_dung',
  'crm.co_quan_quan_ly.thu_tu': 0,
  'ops.mau_ban_giao.thu_tu': 0,
  'hr.cau_hinh_3p.ma': '',
  'hr.cau_hinh_3p.ten': '',
  'hr.cau_hinh_3p.dieu_kien': '',
  'hr.don_gia_cong_doan.ky_hieu': '',
  'hr.don_gia_cong_doan.loai_da': '',
};

function chuyen_con(con: BangConSpec, dong: Dong, id_cha: string, ctx: NguCanh): BanGhi[] {
  const kq: BanGhi[] = [];
  const co_khoa = new Set(con.cot.map((c) => c[0]));
  let stt = 0;
  for (const pt of tach_phan_tu(con, dong[con.nguon] ?? '', ctx)) {
    const ban_ghi: BanGhi = {};
    let bo: string | undefined;
    for (const spec of con.cot) {
      const [khoa, dich, , qt] = spec;
      if (!dich) continue;
      if (khoa === '*' && con.dang === 'json_mang') {
        const extra = Object.fromEntries(Object.entries(pt).filter(([k]) => !co_khoa.has(k)));
        ban_ghi[dich] = Object.keys(extra).length ? extra : null;
        continue;
      }
      const v = pt[khoa];
      if (phan_tich_quy_tac(qt).ten === 'mot_la_true') {
        ban_ghi[dich] = chuan_mot_la_true(v);
        continue;
      }
      const raw = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      const r = chuyen_o(spec, raw, ctx);
      if (r.bo_dong) {
        bo = r.bo_dong;
        break;
      }
      ban_ghi[dich] = r.gia_tri;
    }
    if (bo) {
      ctx.issues.them({
        // Danh sách mã (DongDon): phần tử trỏ tới dòng đã xóa ở hệ cũ chỉ cảnh báo.
        muc_do: con.dang === 'mang_ma' ? 'canh_bao' : 'loi',
        bang: con.dich,
        code: ctx.code,
        cot: con.nguon,
        ma_loi: 'bo_phan_tu',
        thong_diep: `Bỏ phần tử của ${con.nguon}: ${bo}`,
      });
      continue;
    }
    if (con.dang === 'checklist' && !ban_ghi.noi_dung) continue;
    stt++;
    kq.push({ id: id_cua_con(con.dich, ctx.code, stt), [con.cha]: id_cha, stt, ...ban_ghi });
  }
  return kq;
}

/** `ZaloZNS.js:zns_ensure_` (3.16.30) tự ghi vào `CH_PhanQuyen`; hệ mới chưa có chức năng ZNS. */
const QUYEN_CHUA_CHUYEN = new Set(['ZNS_CD', 'ZNS_DUYET']);

function chuyen_ma_tran_quyen(sheet: Sheet | undefined, issues: SoIssue): MaTranQuyen | null {
  if (!sheet) return null;
  const vai_tro: Record<VaiTroCoCot, Set<MaQuyen>> = {
    NV: new Set(),
    TN: new Set(),
    QL: new Set(),
    KH: new Set(),
  };
  const mo_ta: Record<string, string> = {};
  const da_co = new Map<string, string>();
  for (const dong of sheet.dong) {
    const ma = (dong.ChucNang ?? '').trim();
    if (ma === '') continue;
    if (QUYEN_CHUA_CHUYEN.has(ma)) {
      issues.them({
        muc_do: 'thong_tin',
        bang: 'CH_PhanQuyen',
        code: ma,
        cot: 'ChucNang',
        ma_loi: 'quyen_chua_chuyen',
        thong_diep: 'Quyền chiến dịch ZNS chưa có ở hệ mới, không chuyển',
      });
      continue;
    }
    if (!(MA_QUYEN as readonly string[]).includes(ma)) {
      issues.them({
        muc_do: 'loi',
        bang: 'CH_PhanQuyen',
        code: ma,
        cot: 'ChucNang',
        ma_loi: 'ma_quyen_la',
        thong_diep: 'Mã quyền không có trong 42 mã của hệ cũ, bỏ qua',
      });
      continue;
    }
    const dau_vet = Object.keys(COT_VAI_TRO)
      .map((c) => nfc(dong[c] ?? ''))
      .join('|');
    if (da_co.has(ma)) {
      const khac = da_co.get(ma) !== dau_vet;
      issues.them({
        muc_do: khac ? 'loi' : 'canh_bao',
        bang: 'CH_PhanQuyen',
        code: ma,
        ma_loi: 'quyen_trung',
        thong_diep: khac
          ? 'Mã quyền lặp lại với giá trị khác; giữ dòng đầu (như Auth.js đọc dòng đầu)'
          : 'Mã quyền lặp lại, cùng giá trị',
      });
      continue;
    }
    da_co.set(ma, dau_vet);
    mo_ta[ma] = (dong.MoTa ?? '').trim();
    for (const [cot, vt] of Object.entries(COT_VAI_TRO) as Array<[string, VaiTroCoCot]>) {
      if (nfc(dong[cot] ?? '') === 'Có') vai_tro[vt].add(ma as MaQuyen);
    }
  }
  for (const ma of MA_QUYEN) {
    if (da_co.has(ma)) continue;
    issues.them({
      muc_do: 'canh_bao',
      bang: 'CH_PhanQuyen',
      code: ma,
      ma_loi: 'quyen_thieu',
      thong_diep: 'Sheet thiếu mã quyền, dùng ma trận mặc định',
    });
    for (const vt of Object.values(COT_VAI_TRO)) {
      if (MA_TRAN_MAC_DINH[vt].has(ma)) vai_tro[vt].add(ma);
    }
  }
  const sap = (s: Set<MaQuyen>) => [...s].sort();
  return {
    vai_tro: { NV: sap(vai_tro.NV), TN: sap(vai_tro.TN), QL: sap(vai_tro.QL), KH: sap(vai_tro.KH) },
    mo_ta,
  };
}

/** Transform thuần: CSV đã extract → bản ghi theo schema mới. Không cần DB. */
export function transform(
  sheets: Map<string, Sheet>,
  seq_cu: Map<string, number>,
): KetQuaTransform {
  const issues = new SoIssue('transform');
  const so_ma = new SoMa();
  const thong_ke: Record<string, ThongKeSheet> = {};
  const loc = new Map<string, DongNguon[]>();

  // Vòng 1: mã hợp lệ của mọi bảng (để kiểm khóa ngoại tùy chọn, kể cả quan hệ vòng).
  for (const spec of BANG) {
    const tk: ThongKeSheet = { so_dong: 0, so_bo: 0 };
    thong_ke[spec.sheet] = tk;
    const ds = loc_dong(spec, sheets, issues, tk);
    loc.set(spec.sheet, ds);
    if (spec.sheet === 'CH_DanhMuc') continue;
    so_ma.dat(spec.dich, new Set(ds.map((d) => d.code)));
  }
  const ma_dv = new Set(
    (loc.get('CH_DichVu') ?? []).map((d) => (d.dong.MaDV ?? '').trim()).filter((x) => x !== ''),
  );

  const bang = new Map<string, BanGhi[]>();
  bang.set('ops.de_xuat_binh_luan', []);
  const them = (ten: string, b: BanGhi) => {
    const ds = bang.get(ten) ?? [];
    ds.push(b);
    bang.set(ten, ds);
  };

  // Vòng 2: chuyển từng dòng theo thứ tự phụ thuộc của khóa ngoại bắt buộc.
  for (const spec of BANG) {
    const tk = thong_ke[spec.sheet]!;
    const nhan = new Set<string>();
    bang.set(spec.dich, bang.get(spec.dich) ?? []);
    for (const { code, dong, luu_tru, thu_tu } of loc.get(spec.sheet)!) {
      const ctx: NguCanh = {
        sheet: spec.sheet,
        code,
        issues,
        ma_hop_le: (b) => so_ma.lay(b),
        ma_dv,
      };
      const id = id_cua_ma(spec.dich, code);
      const ban_ghi: BanGhi = { id, code };
      let bo: string | undefined;

      // Trao đổi của đề xuất đi cùng phiếu đề xuất, sang bảng riêng.
      if (spec.sheet === 'TraoDoiNB' && (dong.Loai ?? '').trim() === 'DX') {
        const bl: BanGhi = { id: id_cua_ma('ops.de_xuat_binh_luan', code), code };
        for (const cot of COT_BINH_LUAN_DX) {
          const r = chuyen_o(cot, dong[cot[0]] ?? '', ctx);
          if (r.bo_dong) {
            bo = r.bo_dong;
            break;
          }
          bl[cot[1]!] = r.gia_tri ?? null;
        }
        if (bo) {
          tk.so_bo++;
          issues.them({ muc_do: 'loi', bang: spec.sheet, code, ma_loi: BO_DONG, thong_diep: bo });
        } else them('ops.de_xuat_binh_luan', bl);
        continue;
      }

      for (const cot of spec.cot) {
        const [nguon, dich, , qt_chuoi] = cot;
        const qt = phan_tich_quy_tac(qt_chuoi);
        if (nguon === spec.khoa || !dich || ['bo', 'tach', 'mat_khau', 'salt'].includes(qt.ten)) {
          continue;
        }
        if (['vai_tro', 'mang', 'trang_thai_nd'].includes(qt.ten)) continue;
        const r = chuyen_o(cot as CotSpec, dong[nguon] ?? '', ctx);
        if (r.bo_dong) {
          bo = r.bo_dong;
          break;
        }
        ban_ghi[dich] = r.gia_tri ?? MAC_DINH_COT[`${spec.dich}.${dich}`] ?? null;
      }
      if (!bo && spec.sheet === 'NguoiDung') bo = chuyen_nguoi_dung(dong, ban_ghi, ctx);
      if (!bo && spec.sheet === 'NguoiDung' && !ban_ghi.ho_ten) {
        ban_ghi.ho_ten = ban_ghi.username ?? code;
      }
      if (!bo && spec.sheet === 'ZaloLog') bo = chuyen_zalo_log(ban_ghi, dong, ctx);
      if (!bo && spec.sheet === 'CH_MangNghiepVu') bo = chuyen_mang_nghiep_vu(ban_ghi, dong, ctx);
      if (!bo && spec.sheet === 'TraoDoi') bo = chuyen_trao_doi(ban_ghi, dong, ctx);
      if (!bo && spec.sheet === 'CH_LoaiDeXuat') chuyen_loai_de_xuat(ban_ghi, ctx);
      if (!bo && spec.sheet === 'DeXuat') {
        const loai = new Map((bang.get('ops.loai_de_xuat') ?? []).map((l) => [String(l.id), l]));
        bo = chuyen_de_xuat(ban_ghi, ctx, loai);
      }
      if (!bo && spec.sheet === 'BaoCaoNV') {
        bo = chuyen_bao_cao_nv(ban_ghi, ctx, bang.get(spec.dich) ?? []);
      }
      if (!bo && spec.sheet === 'KPI_Chot') {
        bo = chuyen_bang_luong(ban_ghi, ctx, bang.get(spec.dich) ?? []);
      }
      if (!bo && spec.sheet === 'KPI_KT') {
        bo = chuyen_kpi_ke_toan(ban_ghi, ctx, bang.get(spec.dich) ?? []);
      }
      if (bo) {
        tk.so_bo++;
        issues.them({ muc_do: 'loi', bang: spec.sheet, code, ma_loi: BO_DONG, thong_diep: bo });
        continue;
      }
      if (spec.sheet in SHEET_LUU_TRU) ban_ghi.luu_tru = luu_tru;
      // Cột dẫn xuất của phí định kỳ và công nợ (ADR-007 mục 3), xem `cong-no.ts`.
      if (spec.sheet === 'CH_DichVu') ban_ghi.thu_tu = thu_tu;
      else if (spec.sheet === 'CH_BacThang') chuyen_bac_thang(ban_ghi, thu_tu);
      else if (spec.sheet === 'HoaDonThang') chuyen_hoa_don_thang(ban_ghi);
      else if (spec.sheet === 'CongNo') chuyen_cong_no(ban_ghi, dong, ctx, luu_tru);
      else if (spec.sheet === 'DoiChieuCN') chuyen_doi_chieu(ban_ghi);
      else if (spec.sheet === 'KhaoSat') chuyen_khao_sat(ban_ghi, dong, nhan);
      else if (spec.sheet === 'NhacNo') chuyen_nhac_no(ban_ghi, dong);
      else if (spec.sheet === 'GiaHanTT') chuyen_gia_han(ban_ghi);
      else if (spec.sheet === 'RuiRoNo') chuyen_rui_ro(ban_ghi, dong, ctx);
      // Việc định kỳ, báo cáo thuế (ADR-008), xem `viec-dinh-ky.ts`.
      else if (spec.sheet === 'CH_LichNam') chuyen_lich_nghia_vu(ban_ghi, dong, ctx);
      else if (spec.sheet === 'CH_MauCongViec') chuyen_mau_cong_viec(ban_ghi, ctx);
      else if (spec.sheet === 'CH_QuyTrinhDuyet') chuyen_quy_trinh(ban_ghi, dong);
      else if (spec.sheet === 'BaoCao') chuyen_bao_cao(ban_ghi, dong, ctx);
      else if (spec.sheet === 'BaoCao_LichSu') chuyen_lich_su_bao_cao(ban_ghi, dong, ctx);
      else if (spec.sheet === 'BaoCao_YeuCau') chuyen_yeu_cau(ban_ghi, ctx);

      if (spec.sheet === 'CH_DanhMuc' && la_cai_dat(ban_ghi.nhom)) {
        const gt = String(ban_ghi.gia_tri ?? '');
        const { ten, gia_tri } = tach_cai_dat(gt);
        // Issue không bao giờ mang giá trị cài đặt: có thể là bí mật.
        const bo_cai_dat = (muc_do: 'canh_bao' | 'thong_tin', thong_diep: string) => {
          tk.so_bo++;
          issues.them({
            muc_do,
            bang: spec.sheet,
            code,
            cot: 'GiaTri',
            ma_loi: BO_DONG,
            thong_diep,
          });
        };
        if (ten === '') bo_cai_dat('canh_bao', 'Cài đặt không có tên');
        else if (!duoc_chuyen(ten))
          bo_cai_dat('thong_tin', `Cài đặt "${ten}" không thuộc danh sách được chuyển`);
        else if (nhan.has(`cai_dat:${ten}`))
          bo_cai_dat('canh_bao', `Cài đặt "${ten}" lặp lại, giữ dòng đầu`);
        else {
          nhan.add(`cai_dat:${ten}`);
          let ghi = gia_tri;
          if (co_cong_tac_json(ten)) {
            const t = tat_cong_tac(gia_tri);
            ghi = t.gia_tri;
            if (t.hong) {
              issues.them({
                muc_do: 'canh_bao',
                bang: spec.sheet,
                code,
                cot: 'GiaTri',
                ma_loi: 'cau_hinh_hong',
                thong_diep: `Cài đặt "${ten}" không đọc được, chỉ giữ công tắc tắt`,
              });
            }
          }
          them('sys.cai_dat', {
            id: id_cua_ma('sys.cai_dat', code),
            code,
            ten,
            gia_tri: ghi,
            mo_ta: ban_ghi.mo_ta ?? null,
          });
        }
        continue;
      }
      if (spec.sheet === 'CH_DanhMuc') ban_ghi.gia_tri = ban_ghi.gia_tri ?? '';

      nhan.add(code);
      them(spec.dich, ban_ghi);
      for (const con of spec.con ?? []) {
        bang.set(con.dich, bang.get(con.dich) ?? []);
        for (const b of chuyen_con(con, dong, id, ctx)) them(con.dich, b);
      }
    }
    if (spec.sheet !== 'CH_DanhMuc') so_ma.dat(spec.dich, nhan);
    // Tên đăng nhập trùng sau khi đổi chữ thường: không nạp được (unique), bỏ dòng sau.
    if (spec.sheet === 'NguoiDung') {
      const ds = bang.get(spec.dich)!;
      const gap = new Set<string>();
      const giu: BanGhi[] = [];
      for (const b of ds) {
        const u = String(b.username ?? '');
        if (u === '' || gap.has(u)) {
          tk.so_bo++;
          nhan.delete(String(b.code));
          issues.them({
            muc_do: 'loi',
            bang: 'NguoiDung',
            code: String(b.code),
            cot: 'TenDangNhap',
            gia_tri: u,
            ma_loi: BO_DONG,
            thong_diep: u === '' ? 'Thiếu tên đăng nhập' : 'Tên đăng nhập trùng',
          });
          continue;
        }
        gap.add(u);
        giu.push(b);
      }
      bang.set(spec.dich, giu);
    }
  }

  // Sau khi đã chuyển hết các sheet: các bước cần nhiều bảng cùng lúc (ADR-007 mục 7).
  hau_bac_thang(bang.get('sales.bac_thang') ?? []);
  hau_da_thu_khi_lap(
    bang.get('fin.cong_no') ?? [],
    bang.get('fin.phan_bo_thanh_toan') ?? [],
    issues,
  );
  hau_nguon_cu(bang.get('fin.thanh_toan') ?? [], sheets);
  hau_trung_lap_phi(bang.get('fin.cong_no') ?? [], issues);
  hau_trung_no_cu(bang.get('fin.cong_no') ?? [], issues);
  hau_rui_ro_trung(bang.get('fin.rui_ro_no') ?? [], issues);
  {
    const hdt = hau_trung_hoa_don_thang(bang.get('fin.hoa_don_thang') ?? [], issues);
    bang.set('fin.hoa_don_thang', hdt.giu);
    thong_ke.HoaDonThang!.so_bo += hdt.so_bo;
    so_ma.dat('fin.hoa_don_thang', new Set(hdt.giu.map((b) => String(b.code))));
  }

  hau_mang_nghiep_vu({ bang, thong_ke, issues });
  hau_web_lead(bang, issues);
  hau_viec_dinh_ky({
    bang,
    thong_ke,
    issues,
    nguon: (sheet) => new Map(loc.get(sheet)!.map((d) => [d.code, d.dong])),
  });

  const seq: SeqBang[] = BANG.map((b) => ({
    bang: b.dich,
    sheet: b.sheet,
    tien_to: b.tien_to,
    do_dem: b.do_dem,
    seq: seq_cu.get(b.sheet) ?? null,
  }));

  for (const sheet of ['BanGiaoNV', 'BanGiaoKH']) {
    const so = sheets.get(sheet)?.dong.length ?? 0;
    if (so === 0) continue;
    issues.them({
      muc_do: 'canh_bao',
      bang: sheet,
      ma_loi: 'khong_chuyen',
      thong_diep: `${so} biên bản chưa được chuyển: báo lại để bổ sung ETL trước khi chuyển hẳn`,
    });
  }

  return {
    bang,
    ma_tran_quyen: chuyen_ma_tran_quyen(sheets.get('CH_PhanQuyen'), issues),
    thong_ke,
    seq,
    issues,
  };
}

/** Phiếu chi do đề xuất hoặc chi lương sinh ra (`Sales.js:tc_source_`). */
export function hau_nguon_cu(phieu: BanGhi[], sheets: Map<string, Sheet>): void {
  const nguon = new Map<string, 'de_xuat' | 'kpi'>();
  const gan = (sheet: string, cot: string, loai: 'de_xuat' | 'kpi') => {
    for (const d of sheets.get(sheet)?.dong ?? []) {
      for (const ma of (d[cot] ?? '').split(/[,;\s]+/)) if (ma) nguon.set(ma, loai);
    }
  };
  gan('DeXuat', 'MaTT', 'de_xuat');
  gan('KPI_Chot', 'MaTT1', 'kpi');
  gan('KPI_Chot', 'MaTT2', 'kpi');
  for (const p of phieu) p.nguon_cu = nguon.get(String(p.code)) ?? null;
}

export const TEN_MA_TRAN = 'sys.role_permissions.json';
export const TEN_THONG_KE = 'thong-ke.json';
export const TEN_SEQ_JSON = 'seq.json';
export const TEN_ISSUES = 'issues.jsonl';

export interface TuyChonTransform {
  vao: string;
  ra: string;
  cho_phep_du_lieu_that?: boolean;
}

/** Lệnh `transform --in <thư mục extract/anon> --out <thư mục>`. */
export function lenh_transform(tc: TuyChonTransform): KetQuaTransform {
  const m = doc_manifest(tc.vao);
  kiem_tra_nguon(m, !!tc.cho_phep_du_lieu_that);
  const kq = transform(doc_thu_muc_csv(tc.vao), doc_seq(tc.vao));
  // Giữ issue của các bước trước (extract, anonymize) để load ghi một lần.
  kq.issues.ds.unshift(...doc_jsonl<Issue>(path.join(tc.vao, TEN_ISSUES)));
  tao_thu_muc(tc.ra);
  for (const [ten, ds] of kq.bang) ghi_jsonl(path.join(tc.ra, `${ten}.jsonl`), ds);
  writeFileSync(path.join(tc.ra, TEN_MA_TRAN), JSON.stringify(kq.ma_tran_quyen, null, 2) + '\n');
  writeFileSync(path.join(tc.ra, TEN_THONG_KE), JSON.stringify(kq.thong_ke, null, 2) + '\n');
  writeFileSync(path.join(tc.ra, TEN_SEQ_JSON), JSON.stringify(kq.seq, null, 2) + '\n');
  ghi_jsonl(path.join(tc.ra, TEN_ISSUES), kq.issues.ds);
  ghi_manifest(tc.ra, {
    phien_ban: 1,
    buoc: 'transform',
    nguon: m.nguon,
    tao_luc: new Date().toISOString(),
    sheet: m.sheet,
  });
  return kq;
}
