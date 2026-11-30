/** Client sinh từ OpenAPI, dùng chung phiên đăng nhập. */
import { createApiClient } from '@dnl/contracts';
import { taoPhien } from './phien';
import { dia_chi_api } from './ung-dung';

// Next chỉ thay giá trị khi viết đủ `process.env.NEXT_PUBLIC_*`.
export const API_URL = dia_chi_api({ NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL });

export const phien = taoPhien({ api: API_URL });

export const api = createApiClient({
  baseUrl: API_URL,
  credentials: 'include',
  fetch: phien.fetch,
});

/** Lỗi RFC 7807 từ API. `message` là câu tiếng Việt cho người dùng. */
export class LoiApi extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'LoiApi';
  }
}

export function thanhLoi(loi: unknown, status: number): LoiApi {
  const p = (loi ?? {}) as { code?: string; detail?: string; title?: string };
  return new LoiApi(
    status,
    p.code ?? 'loi',
    p.detail ?? p.title ?? `Máy chủ trả lỗi ${status}. Vui lòng thử lại.`,
  );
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
    throw new LoiApi(0, 'mat_ket_noi', 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  if (!kq.response.ok) throw thanhLoi(kq.error, kq.response.status);
  return kq.data as T;
}

export const khop = (version: number) => `"${version}"`;
