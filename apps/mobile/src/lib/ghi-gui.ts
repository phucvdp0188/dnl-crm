/** Gửi một mục của hàng đợi bằng client sinh từ OpenAPI. Không import module native: `api` được tiêm vào. */
import type { createApiClient } from '@dnl/contracts';
import type { KetQuaGui, Muc } from './hang-doi';
import { doiThuLaiSau, thanhLoi } from './loi-api';

type Api = ReturnType<typeof createApiClient>;

const khop = (version: number) => `"${version}"`;

/** 5xx, 408 và 429 là tạm thời: giữ mục và thử lại. 401 còn lại sau khi đã làm mới nghĩa là hết phiên: cũng giữ. */
export function phanLoaiTraLoi(status: number, loi: unknown, thuLaiSau?: number): KetQuaGui {
  if (status >= 500 || status === 408 || status === 429 || status === 401) return { kq: 'mang' };
  const e = thanhLoi(loi, status, thuLaiSau);
  return { kq: 'loi', status, thong_diep: e.message };
}

interface Tra {
  data?: unknown;
  error?: unknown;
  response: Response;
}

function ketQua(r: Tra): KetQuaGui {
  if (r.response.ok) {
    const v = (r.data as { version?: unknown } | undefined)?.version;
    return { kq: 'xong', version: typeof v === 'number' ? v : undefined };
  }
  return phanLoaiTraLoi(r.response.status, r.error, doiThuLaiSau(r.response));
}

/** Số phiên bản hiện tại của việc, để gửi lại sau xung đột. */
async function phienBanViec(api: Api, id: string): Promise<number | KetQuaGui> {
  const r = await api.GET('/v1/tasks/{id}', { params: { path: { id } } });
  if (!r.response.ok) return ketQua(r);
  return (r.data as { version: number }).version;
}

/** Lỗi ném ra nhanh hơn ngưỡng này (ms) là lỗi mạng tức thì: yêu cầu chưa rời khỏi máy (đang offline). */
export const NGUONG_LOI_TUC_THI_MS = 1500;

export function taoGui(api: Api, bayGio: () => number = Date.now) {
  return async function gui(m: Muc): Promise<KetQuaGui> {
    const bat_dau = bayGio();
    try {
      const t = m.thao_tac;
      const header = { 'Idempotency-Key': m.khoa };
      switch (t.loai) {
        case 'doc_thong_bao':
          return ketQua(
            await api.POST('/v1/notifications/{id}:read', { params: { path: { id: t.id } } }),
          );
        case 'doc_tat_ca':
          return ketQua(await api.POST('/v1/notifications:read-all', {}));
        case 'tick_checklist':
          return ketQua(
            await api.POST('/v1/tasks/{id}/checklist/{itemId}:check', {
              params: { path: { id: t.id, itemId: t.item_id }, header },
              body: { xong: t.xong },
            }),
          );
        case 'doi_trang_thai_viec': {
          let version = m.if_match;
          if (version === 'moi_nhat') {
            const v = await phienBanViec(api, t.id);
            if (typeof v !== 'number') return v;
            version = v;
          }
          if (typeof version !== 'number') {
            return {
              kq: 'loi',
              status: 428,
              thong_diep: 'Thiếu phiên bản để đổi trạng thái việc.',
            };
          }
          return ketQua(
            await api.POST('/v1/tasks/{id}:move-status', {
              params: { path: { id: t.id }, header: { ...header, 'If-Match': khop(version) } },
              body: { trang_thai: t.trang_thai as never },
            }),
          );
        }
        case 'ghi_hoat_dong':
          return ketQua(
            await api.POST('/v1/leads/{id}/activities', {
              params: { path: { id: t.id }, header },
              body: {
                loai: t.hinh_thuc as never,
                noi_dung: t.noi_dung,
                ...(t.ngay_hen_tiep !== undefined ? { ngay_hen_tiep: t.ngay_hen_tiep } : {}),
              },
            }),
          );
        case 'doi_giai_doan':
          return ketQua(
            await api.POST('/v1/leads/{id}:move-stage', {
              params: { path: { id: t.id }, header },
              body: {
                giai_doan: t.giai_doan as never,
                ...(t.ly_do != null ? { ly_do: t.ly_do } : {}),
                ...(t.ghi_chu != null ? { ghi_chu: t.ghi_chu } : {}),
              },
            }),
          );
      }
    } catch {
      // Heuristic: fetch ném ngay (offline) thì chưa gửi gì; ném sau lâu (hết giờ, ngắt kết nối) thì có thể đã tới máy chủ.
      return { kq: 'mang', chua_ra_may: bayGio() - bat_dau < NGUONG_LOI_TUC_THI_MS };
    }
  };
}
