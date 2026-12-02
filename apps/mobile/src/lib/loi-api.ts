/** Lỗi RFC 7807 từ API. `message` là câu tiếng Việt cho người dùng. */
export class LoiApi extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Số giây phải chờ (header `Retry-After`) khi bị khóa tạm. */
    readonly thuLaiSau?: number,
  ) {
    super(message);
    this.name = 'LoiApi';
  }
}

export const MAT_KET_NOI = 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';

export function thanhLoi(loi: unknown, status: number, thuLaiSau?: number): LoiApi {
  const p = (loi ?? {}) as { code?: string; detail?: string; title?: string };
  return new LoiApi(
    status,
    p.code ?? 'loi',
    p.detail ?? p.title ?? `Máy chủ trả lỗi ${status}. Vui lòng thử lại.`,
    thuLaiSau,
  );
}

/** Đọc `Retry-After` dạng số giây; giá trị khác thì bỏ qua. */
export function doiThuLaiSau(res: Response): number | undefined {
  const v = Number(res.headers.get('retry-after'));
  return Number.isFinite(v) && v > 0 ? v : undefined;
}

interface KetQua<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/** Bỏ vỏ `{ data, error }` của openapi-fetch: lỗi thì ném `LoiApi`. */
export async function lay<T>(goi: Promise<KetQua<T>>): Promise<T> {
  let kq: KetQua<T>;
  try {
    kq = await goi;
  } catch {
    throw new LoiApi(0, 'mat_ket_noi', MAT_KET_NOI);
  }
  if (!kq.response.ok) throw thanhLoi(kq.error, kq.response.status, doiThuLaiSau(kq.response));
  return kq.data as T;
}

/** Câu tiếng Việt cho lỗi bất kỳ, dùng ở màn hình lỗi. */
export function thongDiepLoi(loi: unknown): string {
  if (loi instanceof LoiApi) {
    if (loi.status === 403) return loi.message || 'Bạn không có quyền xem mục này.';
    return loi.message;
  }
  return 'Đã xảy ra lỗi. Vui lòng thử lại.';
}
