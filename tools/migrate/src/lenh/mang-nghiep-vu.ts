/**
 * `CH_MangNghiepVu` → `sys.mang_nghiep_vu` (S53): mỗi dòng gán các giá trị dữ liệu cho một mảng
 * (`Auth.js:mang_map_`). Hệ mới lưu mã enum cho `NhomDV`, `LoaiHD`; các loại còn lại giữ nhãn.
 */
import { ENUM_NGHIEP_VU, LOAI_DU_LIEU_MANG, ma_enum } from '@dnl/domain';
import { BO_DONG, type SoIssue } from '../issue.js';
import type { Dong } from '../io.js';
import type { NguCanh } from '../mapping/quy-tac.js';
import type { BanGhi, ThongKeSheet } from './transform.js';

const MANG: Record<string, 'ke_toan' | 'phap_ly'> = { 'kế toán': 'ke_toan', 'pháp lý': 'phap_ly' };
const ENUM_THEO_LOAI: Record<string, 'NHOM_DV' | 'LOAI_HD'> = {
  NhomDV: 'NHOM_DV',
  LoaiHD: 'LOAI_HD',
};

/** Trả lý do bỏ dòng (hoặc undefined). */
export function chuyen_mang_nghiep_vu(b: BanGhi, dong: Dong, ctx: NguCanh): string | undefined {
  const mang = MANG[(dong.Mang ?? '').trim().normalize('NFC').toLowerCase()];
  const loai = (dong.LoaiDuLieu ?? '').trim();
  if (!mang) return `Mảng "${dong.Mang ?? ''}" không phải Kế toán hay Pháp lý`;
  if (!(LOAI_DU_LIEU_MANG as readonly string[]).includes(loai)) {
    return `Loại dữ liệu "${loai}" không có trong hệ mới`;
  }
  b.mang = mang;
  b.loai_du_lieu = loai;
  const ten_enum = ENUM_THEO_LOAI[loai];
  const gia_tri: string[] = [];
  for (const v of (dong.GiaTri ?? '')
    .split(/[,;\n]/)
    .map((x) => x.trim().normalize('NFC'))
    .filter(Boolean)) {
    if (!ten_enum) {
      gia_tri.push(v);
      continue;
    }
    const ma = ENUM_NGHIEP_VU[ten_enum].ma.includes(v) ? v : ma_enum(ten_enum, v);
    if (ma) gia_tri.push(ma);
    else {
      ctx.issues.them({
        muc_do: 'canh_bao',
        bang: ctx.sheet,
        code: ctx.code,
        cot: 'GiaTri',
        gia_tri: v,
        ma_loi: 'gia_tri_la',
        thong_diep: `Giá trị không thuộc ${ten_enum}, bỏ phần đó`,
      });
    }
  }
  b.gia_tri = [...new Set(gia_tri)];
  b.ghi_chu = (dong.GhiChu ?? '').trim() || null;
  return undefined;
}

interface NguonHau {
  bang: Map<string, BanGhi[]>;
  thong_ke: Record<string, ThongKeSheet>;
  issues: SoIssue;
}

/** Hệ mới duy nhất theo (mảng, loại): dòng trùng gộp vào dòng mã nhỏ nhất, dòng còn lại bỏ có issue `bo_dong`. */
export function hau_mang_nghiep_vu(n: NguonHau): void {
  const ds = [...(n.bang.get('sys.mang_nghiep_vu') ?? [])].sort(
    (a, b) =>
      Number(String(a.code).replace(/\D/g, '') || 0) -
      Number(String(b.code).replace(/\D/g, '') || 0),
  );
  const giu = new Map<string, BanGhi>();
  const con: BanGhi[] = [];
  for (const b of ds) {
    const k = `${String(b.mang)}|${String(b.loai_du_lieu)}`;
    const truoc = giu.get(k);
    if (!truoc) {
      giu.set(k, b);
      con.push(b);
      continue;
    }
    truoc.gia_tri = [
      ...new Set([...(truoc.gia_tri as string[]), ...((b.gia_tri as string[] | null) ?? [])]),
    ];
    n.thong_ke.CH_MangNghiepVu!.so_bo++;
    n.issues.them({
      muc_do: 'loi',
      bang: 'CH_MangNghiepVu',
      code: String(b.code),
      ma_loi: BO_DONG,
      thong_diep: `Trùng (mảng, loại) với ${String(truoc.code)}: gộp giá trị vào ${String(truoc.code)}`,
    });
  }
  n.bang.set('sys.mang_nghiep_vu', con);
}
