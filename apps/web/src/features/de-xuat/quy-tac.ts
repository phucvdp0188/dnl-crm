/**
 * Quy tắc thuần của màn Đề xuất nội bộ: nhãn, giá trị form ↔ thân yêu cầu, kiểm trước khi gửi bằng
 * đúng hàm domain mà API dùng. Quyền và nút bấm lấy từ `quyen` của API, không tự suy ở đây.
 */
import {
  can_chon_tam_ung,
  chuan_bieu_mau,
  kiem_chi_ho,
  tieu_de_de_xuat,
  type VaiTamUng,
} from '@dnl/domain';
import type { MauNhan } from '../../components/ui';
import { ngay, phanTichTien, tien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

export type Hop = S['InternalRequestList']['hop'];
export type TrangThaiDx = S['RequestStatus'];
export type Truong = S['RequestField'];
export type NhomLoai = S['RequestType']['nhom'];

export const TRANG_THAI: Record<TrangThaiDx, { nhan: string; mau: MauNhan }> = {
  cho_duyet: { nhan: 'Chờ duyệt', mau: 'chinh' },
  can_bo_sung: { nhan: 'Cần bổ sung', mau: 'canh' },
  da_duyet: { nhan: 'Đã duyệt', mau: 'tot' },
  da_chi: { nhan: 'Đã chi', mau: 'tot' },
  tu_choi: { nhan: 'Từ chối', mau: 'xau' },
  da_huy: { nhan: 'Đã hủy', mau: 'thuong' },
};

export const NHOM_LOAI: Record<NhomLoai, string> = {
  nhan_su: 'Nhân sự',
  tai_chinh: 'Tài chính',
  hanh_chinh: 'Hành chính',
  nghiep_vu: 'Nghiệp vụ',
  khac: 'Khác',
};

export const KET_QUA_CAP: Record<S['RequestStep']['kq'], string> = {
  '': 'Chờ duyệt',
  duyet: 'Đã duyệt',
  tu_choi: 'Từ chối',
  tra_ve: 'Trả về',
  bo_qua: 'Bỏ qua',
};

/** Các hộp người dùng được thấy; `chi` cần `DX_CHI`, `tat` cần `DX_XEM`. */
export function cacHop(quyen: readonly string[]): { ma: Hop; ten: string }[] {
  const ds: { ma: Hop; ten: string; can?: string }[] = [
    { ma: 'cho', ten: 'Chờ tôi duyệt' },
    { ma: 'gui', ten: 'Tôi gửi' },
    { ma: 'xuly', ten: 'Tôi đã xử lý' },
    { ma: 'chi', ten: 'Chờ chi', can: 'DX_CHI' },
    { ma: 'tat', ten: 'Tất cả', can: 'DX_XEM' },
  ];
  return ds.filter((h) => !h.can || quyen.includes(h.can));
}

export const luaChonCua = (opts: string | undefined): string[] =>
  String(opts ?? '')
    .split(/\r?\n|;/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Giá trị đang gõ của form, mọi trường là chuỗi. */
export type GiaTriForm = Record<string, string>;

export function giaTriBanDau(
  truong: readonly Truong[],
  du_lieu: Readonly<Record<string, unknown>> = {},
): GiaTriForm {
  return Object.fromEntries(
    truong.map((f) => {
      const v = du_lieu[f.k];
      const s = v === null || v === undefined ? '' : String(v);
      return [f.k, f.type === 'money' && s ? Number(s).toLocaleString('vi-VN') : s];
    }),
  );
}

export type KetQuaForm =
  { du_lieu: Record<string, string | number>; loi: null } | { du_lieu: null; loi: string };

/** Chuyển giá trị form thành `du_lieu` và kiểm bằng `chuan_bieu_mau`, `kiem_chi_ho` như API. */
export function docBieuMau(
  loai: Pick<S['RequestType'], 'truong' | 'chi_ho'>,
  v: GiaTriForm,
): KetQuaForm {
  const du_lieu: Record<string, string | number> = {};
  for (const f of loai.truong) {
    const s = (v[f.k] ?? '').trim();
    if (f.type === 'money' && s) {
      const t = phanTichTien(s);
      if (t.loi) return { du_lieu: null, loi: `"${f.t}" phải là số tiền nguyên đồng.` };
      du_lieu[f.k] = t.gia_tri ?? '';
    } else du_lieu[f.k] = s;
  }
  try {
    kiem_chi_ho(loai.chi_ho, chuan_bieu_mau(loai.truong, du_lieu));
  } catch (e) {
    return { du_lieu: null, loi: (e as Error).message };
  }
  return { du_lieu, loi: null };
}

export const canTamUng = (vai: VaiTamUng, v: GiaTriForm) => can_chon_tam_ung(vai, v);

/** Tiêu đề người dùng tự đặt; rỗng nếu tiêu đề hiện tại là bản hệ thống dựng (gửi lại sẽ dựng mới). */
export function tieuDeTuDat(
  p: Pick<
    S['InternalRequest'],
    'tieu_de' | 'ten_loai' | 'so_tien' | 'ten_khach' | 'tu_ngay' | 'den_ngay' | 'ten_nguoi_tao'
  >,
): string {
  const tuDung = tieu_de_de_xuat({
    ten_loai: p.ten_loai,
    so_tien: p.so_tien,
    ten_khach: p.ten_khach,
    tu_ngay: p.tu_ngay,
    den_ngay: p.den_ngay,
    ho_ten: p.ten_nguoi_tao ?? '',
  });
  return p.tieu_de === tuDung ? '' : p.tieu_de;
}

/** Một trường của phiếu đã gửi, để hiện; trường `kh`, `user` hiện tên. */
export function hienGiaTri(
  f: Pick<Truong, 'k' | 'type'>,
  du_lieu: S['InternalRequest']['du_lieu'],
  du_lieu_ten: S['InternalRequest']['du_lieu_ten'],
): string | null {
  const v = du_lieu[f.k];
  if (v === null || v === undefined || v === '') return null;
  if (f.type === 'money') return tien(Number(v));
  if (f.type === 'number') return Number(v).toLocaleString('vi-VN');
  if (f.type === 'date') return ngay(String(v));
  if (f.type === 'kh' || f.type === 'user') return du_lieu_ten[f.k] ?? '—';
  return String(v);
}

/** Xem trước quyết toán khi xác nhận chi phiếu hoàn ứng trừ vào tạm ứng. */
export function xemTruocQuyetToan(so_tien: number, con_du: number, het: boolean) {
  const tru = Math.max(0, Math.min(so_tien, con_du));
  return { tru, chi: so_tien - tru, thu: het ? Math.max(0, con_du - tru) : 0 };
}

// ── Soạn loại đề xuất ─────────────────────────────────────────────────────────────────

/** Mã trường sinh từ nhãn (không dấu, viết hoa chữ đầu), không trùng mã đã có. */
export function maTruong(nhan: string, daCo: readonly string[]): string {
  const goc =
    nhan
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .split(/[^A-Za-z0-9]+/)
      .filter(Boolean)
      .map((t) => t[0]!.toUpperCase() + t.slice(1))
      .join('')
      .replace(/^[0-9]+/, '')
      .slice(0, 36) || 'Truong';
  let ma = goc;
  for (let i = 2; daCo.includes(ma); i++) ma = `${goc}${i}`;
  return ma;
}

export type KieuNguoiDuyet = 'QLTT' | 'QLTT2' | 'ROLE' | 'PERM' | 'ND';

export function tachNguoiDuyet(ai: string): { kieu: KieuNguoiDuyet; ma: string } {
  if (ai === 'QLTT' || ai === 'QLTT2') return { kieu: ai, ma: '' };
  const i = ai.indexOf(':');
  return { kieu: ai.slice(0, i) as KieuNguoiDuyet, ma: ai.slice(i + 1) };
}

export const gopNguoiDuyet = (kieu: KieuNguoiDuyet, ma: string): string =>
  kieu === 'QLTT' || kieu === 'QLTT2' ? kieu : `${kieu}:${ma}`;
