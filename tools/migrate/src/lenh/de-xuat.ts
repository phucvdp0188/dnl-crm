/**
 * Đề xuất nội bộ: đổi JSON của `CH_LoaiDeXuat`, `DeXuat` sang hình dạng hệ mới (mã người, khách → id;
 * nhãn kết quả, chế độ → mã). Trao đổi `TraoDoiNB` `Loai=DX` chuyển cùng phiếu (`Workflow.js:dx_*`).
 */
import { MA_VAI_TRO, TRU_TAM_UNG, VAI_TRO, type MaVaiTro } from '@dnl/domain';
import { chuan_thoi_diem } from '../chuan-hoa.js';
import { id_cua_ma } from '../uuid.js';
import type { BanGhi } from './transform.js';
import type { NguCanh } from '../mapping/quy-tac.js';
import type { CotSpec } from '../mapping/kieu.js';

export const COT_BINH_LUAN_DX: readonly CotSpec[] = [
  ['MaDT', 'de_xuat_id', 'uuid', 'fk:ops.de_xuat!'],
  ['ThoiGian', 'luc', 'timestamptz', 'thoi_diem'],
  ['MaND', 'nguoi', 'uuid', 'fk:sys.users'],
  ['NoiDung', 'noi_dung', 'text', 'giu'],
  ['FileDinhKem', 'file_dinh_kem', 'text', 'giu'],
  ['NhacTen', 'nhac_ten', 'uuid[]', 'ds_ma:sys.users'],
];

const KET_QUA: Record<string, string> = {
  Duyệt: 'duyet',
  'Từ chối': 'tu_choi',
  'Trả về': 'tra_ve',
  'Bỏ qua': 'bo_qua',
};

const la_object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const chu = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');

/** Mã nhân viên cũ → id; mã không có thì bỏ và cảnh báo. */
function id_nguoi(ma: unknown, cot: string, ctx: NguCanh): string | null {
  const m = chu(ma).trim();
  if (m === '') return null;
  if (ctx.ma_hop_le('sys.users').has(m)) return id_cua_ma('sys.users', m);
  ctx.issues.them({
    muc_do: 'canh_bao',
    bang: ctx.sheet,
    code: ctx.code,
    cot,
    gia_tri: m,
    ma_loi: 'mo_coi',
    thong_diep: `Không có ${m} trong sys.users, bỏ`,
  });
  return null;
}

/** `ROLE:Quản lý` → `ROLE:QL`, `ND:<mã>` → `ND:<id>`. */
function chuyen_ai(ai: unknown, ctx: NguCanh): string {
  const v = chu(ai).trim().normalize('NFC');
  if (v.startsWith('ROLE:')) {
    const ten = v.slice(5);
    const ma = MA_VAI_TRO.find((m: MaVaiTro) => m === ten || VAI_TRO[m] === ten);
    return `ROLE:${ma ?? ten}`;
  }
  if (v.startsWith('ND:')) {
    const ids = v
      .slice(3)
      .split(/[,;\s]+/)
      .map((x) => id_nguoi(x, 'LuongDuyet', ctx))
      .filter((x): x is string => !!x);
    return `ND:${ids.join(',')}`;
  }
  return v;
}

export function chuyen_loai_de_xuat(b: BanGhi, ctx: NguCanh): void {
  b.nhom ??= 'khac';
  b.che_do ??= 'noi_tiep';
  const truong = Array.isArray(b.truong) ? b.truong.filter(la_object) : [];
  b.truong = truong;
  b.luong_duyet = (Array.isArray(b.luong_duyet) ? b.luong_duyet.filter(la_object) : []).map(
    (c) => ({ ten: chu(c.ten), ai: chuyen_ai(c.ai, ctx) }),
  );
  // Hệ cũ không có khái niệm này: suy từ biểu mẫu và tên loại.
  const hoanUng = truong.some(
    (f) =>
      f.type === 'select' &&
      chu(f.opts)
        .split(/\r?\n|;/)
        .includes(TRU_TAM_UNG),
  );
  b.vai_tam_ung = hoanUng
    ? 'hoan_ung'
    : chu(b.ten_loai).trim().toLowerCase() === 'tạm ứng'
      ? 'tam_ung'
      : null;
}

export function chuyen_de_xuat(
  b: BanGhi,
  ctx: NguCanh,
  loai: ReadonlyMap<string, BanGhi>,
): string | undefined {
  const l = loai.get(chu(b.loai_id));
  if (!l) return 'Loại đề xuất không được chuyển';
  b.ten_loai ??= l.ten_loai;
  b.tieu_de ??= b.ten_loai;
  b.che_do ??= 'noi_tiep';
  b.chi_ho = l.chi_ho;
  b.can_chi = l.can_chi;
  // Chủ dự án chốt 2026-12-25: không nối ngược tạm ứng – hoàn ứng cho dữ liệu cũ.
  b.vai_tam_ung = null;
  b.nguoi_duyet ??= [];

  const du_lieu = la_object(b.du_lieu) ? { ...b.du_lieu } : {};
  for (const f of (l.truong as Record<string, unknown>[]) ?? []) {
    const k = chu(f.k);
    const v = chu(du_lieu[k]).trim();
    if (v === '') continue;
    const bang = f.type === 'kh' ? 'crm.khach_hang' : f.type === 'user' ? 'sys.users' : null;
    if (!bang) continue;
    if (ctx.ma_hop_le(bang).has(v)) du_lieu[k] = id_cua_ma(bang, v);
  }
  b.du_lieu = du_lieu;

  b.buoc = (Array.isArray(b.buoc) ? b.buoc.filter(la_object) : []).map((s) => {
    const luc = (v: unknown) => chuan_thoi_diem(chu(v)).gia_tri ?? '';
    const by = id_nguoi(s.by, 'Buoc', ctx);
    const fw = (Array.isArray(s.fw) ? s.fw.filter(la_object) : []).map((f) => ({
      from: id_nguoi(f.from, 'Buoc', ctx) ?? '',
      to: id_nguoi(f.to, 'Buoc', ctx) ?? '',
      at: luc(f.at),
      gc: chu(f.gc),
    }));
    return {
      ten: chu(s.ten) || 'Duyệt',
      ai: chuyen_ai(s.ai, ctx),
      nguoi: (Array.isArray(s.nguoi) ? s.nguoi : [])
        .map((x) => id_nguoi(x, 'Buoc', ctx))
        .filter((x): x is string => !!x),
      kq: KET_QUA[chu(s.kq).normalize('NFC')] ?? '',
      gc: chu(s.gc),
      ...(by && { by }),
      ...(chu(s.at) && { at: luc(s.at) }),
      ...(fw.length && { fw }),
    };
  });
  return undefined;
}
