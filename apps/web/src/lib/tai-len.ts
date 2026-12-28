/** Tải file lên kho và mở file (ADR-003): khai báo → `PUT` thẳng lên kho → `:complete` → `tep:<id>`. */
import { kiem_tep, THAM_CHIEU_TEP } from '@dnl/domain';
import { api, lay, LoiApi } from './api';
import type { MaQuyen, S } from './kieu';

export type LoaiTep = S['FileOwner'];

/** Quyền ghi theo loại bản ghi; API kiểm lại và còn kiểm phạm vi. */
export const QUYEN_TAI: Record<LoaiTep, MaQuyen> = {
  thu_chi: 'DT_QL',
  de_xuat: 'DX_TAO',
  chung_tu: 'HS_SUA',
  bao_cao: 'BC_LAP',
  hop_dong: 'HD_SUA',
  cong_viec: 'CV_SUA',
  // Ai mở được dự án đều đính file vào trao đổi.
  du_an: 'DA_XEM',
  goi_hddt: 'HS_SUA',
  no_bao_hiem: 'HS_SUA',
  ban_giao_nv: 'BG_NV',
  ban_giao_kh: 'BG_KH',
};

export const laTep = (dong: string): boolean => THAM_CHIEU_TEP.test(dong.trim());
export const idTep = (dong: string): string => dong.trim().slice('tep:'.length);

/** Tách một trường nhiều dòng thành tham chiếu file và phần chữ (link) đang gõ dở. */
export function tachTep(s: string): { tep: string[]; link: string } {
  const dong = s.split('\n');
  return {
    tep: dong.filter(laTep).map((x) => x.trim()),
    link: dong.filter((x) => !laTep(x)).join('\n'),
  };
}

export const gopTep = (tep: readonly string[], link: string): string =>
  [...tep, ...(link === '' ? [] : [link])].join('\n');

export interface ViecTaiTep {
  khaiBao: (body: S['FileCreate'], khoa: string) => Promise<S['FileUpload']>;
  gui: (url: string, init: RequestInit) => Promise<Response>;
  hoanTat: (id: string) => Promise<S['FileInfo']>;
}

const VIEC: ViecTaiTep = {
  khaiBao: (body, khoa) =>
    lay(api.POST('/v1/files', { params: { header: { 'Idempotency-Key': khoa } }, body })),
  gui: (url, init) => fetch(url, init),
  hoanTat: (id) =>
    lay(
      api.POST('/v1/files/{id}:complete', {
        params: { path: { id }, header: { 'Idempotency-Key': crypto.randomUUID() } },
      }),
    ),
};

/**
 * `khoa` là Idempotency-Key của một lần chọn file: thử lại với cùng khóa không tạo file thứ hai, chỉ
 * lấy URL ký mới. `PUT` lỗi hoặc mất phản hồi thì vẫn hỏi `:complete`, vì kho có thể đã nhận đủ.
 */
export async function taiTep(
  p: { loai: LoaiTep; doiTuongId: string; file: File; khoa: string },
  viec: ViecTaiTep = VIEC,
): Promise<S['FileInfo']> {
  const khai = { ten_file: p.file.name, kich_thuoc: p.file.size };
  kiem_tep(khai); // sai đuôi hoặc quá cỡ: báo ngay, không gọi máy chủ
  const { file, tai_len } = await viec.khaiBao(
    { loai: p.loai, doi_tuong_id: p.doiTuongId, ...khai },
    p.khoa,
  );
  let loiGui: LoiApi | null = null;
  try {
    const res = await viec.gui(tai_len.url, {
      method: tai_len.method,
      headers: tai_len.headers as Record<string, string>,
      body: p.file,
      credentials: 'omit',
    });
    if (!res.ok) {
      loiGui = new LoiApi(
        res.status,
        'tai_len',
        `Kho file từ chối (lỗi ${res.status}). Bấm Thử lại.`,
      );
    }
  } catch {
    loiGui = new LoiApi(
      0,
      'mat_ket_noi',
      'Mất kết nối khi đang tải file lên. Kiểm tra mạng rồi bấm Thử lại.',
    );
  }
  try {
    return await viec.hoanTat(file.id);
  } catch (e) {
    if (loiGui && e instanceof LoiApi && (e.code === 'tep_chua_tai' || e.status === 0)) {
      throw loiGui;
    }
    throw e;
  }
}

/** Mở file bằng URL ngắn hạn. Cửa sổ mở ngay lúc bấm, nếu chờ xong mới mở thì trình duyệt chặn. */
export async function moTep(id: string): Promise<void> {
  const cuaSo = window.open('', '_blank');
  try {
    const { url } = await lay(api.GET('/v1/files/{id}/download-url', { params: { path: { id } } }));
    if (cuaSo) {
      cuaSo.opener = null;
      cuaSo.location.replace(url);
    } else {
      window.location.assign(url);
    }
  } catch (e) {
    cuaSo?.close();
    throw e;
  }
}

export function coTep(byte: number): string {
  if (byte < 1024) return `${byte} B`;
  const kb = byte / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB`;
}
