/**
 * Cột dẫn xuất của ba sheet ZNS (`ZaloZNS.js` 3.16.30, K35a). Chiến dịch đang `Đã duyệt` / `Đang gửi` chuyển
 * thành `Dừng`: chỉ gửi tiếp khi người dùng bấm tiếp tục trên hệ mới, để không có tin nào tự đi sau chuyển.
 */
import { ma_enum } from '@dnl/domain';
import type { Dong } from '../io.js';
import type { SoIssue } from '../issue.js';
import { BO_DONG } from '../issue.js';
import type { NguCanh } from '../mapping/quy-tac.js';
import { id_cua_ma } from '../uuid.js';
import type { BanGhi } from './cong-no.js';

const chu = (s: unknown) =>
  String(s ?? '')
    .normalize('NFC')
    .trim();

/** `zns_save_`: `Tag` 1 giao dịch, 2 chăm sóc, 3 quảng bá; khác để trống. */
const TAG: Record<string, string> = { '1': 'giao_dich', '2': 'cham_soc', '3': 'quang_ba' };
const LICH: Record<string, string> = { ngay: 'ngay', hen: 'hen', chiaDot: 'chia_dot' };
const NGUON: Record<string, string> = { tuDong: 'tu_dong', chienDich: 'chien_dich' };

export function chuyen_zns_mau(ban_ghi: BanGhi, dong: Dong): void {
  ban_ghi.tag = TAG[chu(dong.Tag)] ?? null;
  ban_ghi.da_duyet = chu(dong.TrangThai) === 'Đã duyệt';
  ban_ghi.tham_so = Array.isArray(ban_ghi.tham_so) ? ban_ghi.tham_so : [];
  ban_ghi.ghep_truong = la_object(ban_ghi.ghep_truong) ? ban_ghi.ghep_truong : {};
  ban_ghi.ten ??= '';
  ban_ghi.don_gia ??= 0;
}

const la_object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

/** `zns_targets_`: khóa bộ lọc cũ → `BoLocZns`. Thiếu `trangThai` = mặc định (đang hợp tác). */
export function chuyen_bo_loc(raw: string, ctx: NguCanh): Record<string, unknown> {
  const canh_bao = (thong_diep: string, gia_tri?: string) =>
    ctx.issues.them({
      muc_do: 'canh_bao',
      bang: ctx.sheet,
      code: ctx.code,
      cot: 'BoLoc',
      ...(gia_tri === undefined ? {} : { gia_tri }),
      ma_loi: 'bo_loc_la',
      thong_diep,
    });
  let f: unknown = {};
  if (raw.trim() !== '') {
    try {
      f = JSON.parse(raw);
    } catch {
      canh_bao('Bộ lọc không đọc được, lấy mặc định');
    }
  }
  if (!la_object(f)) return {};
  const kq: Record<string, unknown> = {};
  if (f.trangThai) {
    kq.trang_thai = [f.trangThai].flat().flatMap((x) => {
      const m = ma_enum('TT_KH', chu(x));
      if (m === undefined) canh_bao('Trạng thái khách không nhận ra, bỏ', chu(x));
      return m === undefined ? [] : [m];
    });
  }
  if (f.keToan) kq.ke_toan = true;
  if (chu(f.loaiKH)) {
    // Giữ nguyên nhãn lạ: bộ lọc không khớp ai, không được mở rộng người nhận.
    kq.loai_kh = ma_enum('LOAI_KH', chu(f.loaiKH)) ?? chu(f.loaiKH);
  }
  if (chu(f.nv)) {
    const nv = chu(f.nv);
    if (!ctx.ma_hop_le('sys.users').has(nv)) canh_bao('Người phụ trách không còn, giữ lọc', nv);
    kq.nv_id = id_cua_ma('sys.users', nv);
  }
  if (f.mst) kq.co_mst = true;
  if (Number(f.khongNhanNgay) > 0) kq.khong_nhan_ngay = Math.trunc(Number(f.khongNhanNgay));
  if (f.boNoQuaHan) kq.bo_no_qua_han = true;
  if (f.oaMienPhi) kq.oa_mien_phi = true;
  return kq;
}

export function chuyen_zns_chien_dich(ban_ghi: BanGhi, dong: Dong, ctx: NguCanh): void {
  ban_ghi.ten ??= '';
  ban_ghi.template_id ??= '';
  ban_ghi.bo_loc = chuyen_bo_loc(dong.BoLoc ?? '', ctx);
  ban_ghi.tham_so = la_object(ban_ghi.tham_so) ? ban_ghi.tham_so : {};
  ban_ghi.lich = LICH[chu(dong.Lich)] ?? 'ngay';
  ban_ghi.moi_ngay ??= 0;
  ban_ghi.uoc_tinh ??= 0;
  ban_ghi.uoc_oa ??= 0;
  ban_ghi.uoc_chi_phi ??= 0;
  const tt = ma_enum('TT_ZNS_CD', chu(dong.TrangThai));
  if (tt === 'da_duyet' || tt === 'dang_gui') {
    ban_ghi.trang_thai = 'dung';
    ban_ghi.ly_do = 'Dừng khi chuyển sang hệ mới, bấm tiếp tục để gửi';
    ctx.issues.them({
      muc_do: 'thong_tin',
      bang: ctx.sheet,
      code: ctx.code,
      cot: 'TrangThai',
      ma_loi: 'chien_dich_tam_dung',
      thong_diep: 'Chiến dịch đang chạy được chuyển thành Dừng',
    });
  } else {
    ban_ghi.trang_thai = tt ?? 'nhap';
  }
}

/** Dòng nhật ký không có thời điểm thì không tính được vào tháng nào: bỏ. */
export function chuyen_zns_gui(ban_ghi: BanGhi, dong: Dong): string | undefined {
  if (!ban_ghi.luc) return 'Thiếu ThoiGian';
  const tt = ma_enum('TT_ZNS_GUI', chu(dong.TrangThai));
  if (tt === undefined) return `TrangThai không hợp lệ: "${chu(dong.TrangThai)}"`;
  ban_ghi.trang_thai = tt;
  ban_ghi.nguon = NGUON[chu(dong.Nguon)] ?? 'tu_dong';
  const oa = chu(dong.SDT) === 'OA' || chu(dong.TemplateID) === 'OA';
  ban_ghi.qua_oa = oa;
  ban_ghi.sdt = oa ? null : chu(dong.SDT) || null;
  ban_ghi.template_id = oa ? null : chu(dong.TemplateID) || null;
  ban_ghi.chi_phi ??= 0;
  // `zns_send_`: cột KetQua là loại tin của tin tự động gửi được, là "thu" với tin gửi thử, còn lại là lỗi.
  const kq = chu(dong.KetQua);
  const la_loai =
    kq === 'thu' || (tt === 'thanh_cong' && ban_ghi.nguon === 'tu_dong' && /^\w+$/.test(kq));
  ban_ghi.loai_tin = la_loai ? kq : null;
  ban_ghi.ghi_chu = la_loai ? null : kq || null;
  ban_ghi.tin_di_id = null;
  return undefined;
}

/** Trùng `TemplateID` và người nhận lặp: giữ dòng đầu. */
export function hau_zns(vao: {
  bang: Map<string, BanGhi[]>;
  thong_ke: Record<string, { so_bo: number }>;
  issues: SoIssue;
}): void {
  const { bang, thong_ke, issues } = vao;
  const da = new Set<unknown>();
  const giu: BanGhi[] = [];
  for (const m of bang.get('crm.zns_mau') ?? []) {
    if (da.has(m.template_id)) {
      thong_ke.ZNS_Mau!.so_bo++;
      issues.them({
        muc_do: 'canh_bao',
        bang: 'ZNS_Mau',
        code: String(m.code),
        cot: 'TemplateID',
        ma_loi: BO_DONG,
        thong_diep: 'Trùng TemplateID, giữ dòng đầu',
      });
      continue;
    }
    da.add(m.template_id);
    giu.push(m);
  }
  bang.set('crm.zns_mau', giu);

  const khach = new Set<string>();
  const nguoi: BanGhi[] = [];
  for (const n of bang.get('crm.zns_nguoi_nhan') ?? []) {
    const khoa = `${String(n.chien_dich_id)}|${String(n.khach_hang_id)}`;
    if (n.uid) n.sdt = null;
    n.sdt ??= null;
    n.uid ??= null;
    if (khach.has(khoa) || (!n.sdt && !n.uid)) continue;
    khach.add(khoa);
    nguoi.push(n);
  }
  bang.set('crm.zns_nguoi_nhan', nguoi);
}
