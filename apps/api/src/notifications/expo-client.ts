/**
 * Phần thuần của việc gửi push Expo (S6i): dựng tin, giờ yên lặng, chia lô, gọi HTTP, đọc ticket.
 * Không biết gì về DB. `fetch` được tiêm vào để test không ra mạng.
 *
 * Quy tắc dữ liệu: tin push chỉ có tiêu đề cố định theo loại và `data` gồm loại + đường dẫn id.
 * Không bao giờ đưa `tieu_de`/`noi_dung` của thông báo (có thể chứa tên khách, tiền) vào push.
 * Token Expo coi như bí mật: không có trong lỗi trả ra ngoài.
 */

export const TOI_DA_MOI_LO = 100;

export type LoaiThongBao = 'bg' | 'hd' | 'ch' | 'da' | 'cv' | 'buoc';

const TIEU_DE_PUSH: Readonly<Record<LoaiThongBao, string>> = {
  cv: 'Bạn có công việc mới',
  buoc: 'Đến lượt bạn xử lý công việc',
  ch: 'Bạn có hẹn cơ hội cần xử lý',
  bg: 'Khách đã phản hồi báo giá',
  da: 'Có cập nhật về dự án',
  hd: 'Có cập nhật về hợp đồng',
};

export interface TinPush {
  to: string;
  title: string;
  sound: 'default';
  priority: 'high';
  ttl: number;
  data: { loai: string; link: string | null };
}

const LINK_HOP_LE = /^[a-z-]{1,30}\/[0-9a-f-]{36}$/;

export function tao_tin_push(token: string, loai: string, link: string | null): TinPush {
  return {
    to: token,
    title: TIEU_DE_PUSH[loai as LoaiThongBao] ?? 'Bạn có thông báo mới',
    sound: 'default',
    priority: 'high',
    ttl: 24 * 3600,
    data: { loai, link: link && LINK_HOP_LE.test(link) ? link : null },
  };
}

export function chia_lo<T>(xs: readonly T[], co = TOI_DA_MOI_LO): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += co) out.push(xs.slice(i, i + co));
  return out;
}

/** `HH:MM-HH:MM` theo giờ Việt Nam, đầu mút dưới tính, đầu mút trên không tính; rỗng = không có giờ yên lặng. */
export function trong_gio_yen_lang(now: Date, cau_hinh: string): boolean {
  if (!cau_hinh) return false;
  const [tu, den] = cau_hinh.split('-').map((h) => {
    const [g, p] = h!.split(':').map(Number);
    return g! * 60 + p!;
  }) as [number, number];
  if (tu === den) return false;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const g = Number(parts.find((p) => p.type === 'hour')!.value);
  const p = Number(parts.find((p) => p.type === 'minute')!.value);
  const phut = g * 60 + p;
  return tu < den ? phut >= tu && phut < den : phut >= tu || phut < den;
}

/** Lùi trước lần thử kế tiếp: 30 giây sau lần 1, 2 phút sau lần 2 (tối đa 3 lần thử). */
export function cho_truoc_lan_ke_giay(so_lan_da_thu: number): number {
  return [0, 30, 120][Math.min(so_lan_da_thu, 2)]!;
}

export const TOI_DA_LAN_THU = 3;

export interface TicketExpo {
  status: 'ok' | 'error';
  details?: { error?: string };
}

export type KetQuaLo =
  | { loai: 'ok'; tickets: TicketExpo[] }
  /** 429, 5xx, lỗi mạng, hết thời gian: thử lại sau. */
  | { loai: 'thu_lai'; ma: string }
  /** 4xx khác hoặc phản hồi sai: không thử lại. */
  | { loai: 'loi'; ma: string };

export interface CauHinhExpo {
  url: string;
  accessToken?: string | undefined;
  timeoutMs?: number;
}

export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

/** `ma` chỉ là mã ngắn (HTTP 503, timeout…), không bao giờ là nội dung phản hồi (có thể nhắc token). */
export async function gui_lo(
  cau_hinh: CauHinhExpo,
  tin: readonly TinPush[],
  fetchFn: FetchFn = fetch,
): Promise<KetQuaLo> {
  let res: Response;
  try {
    res = await fetchFn(cau_hinh.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        ...(cau_hinh.accessToken ? { authorization: `Bearer ${cau_hinh.accessToken}` } : {}),
      },
      body: JSON.stringify(tin),
      signal: AbortSignal.timeout(cau_hinh.timeoutMs ?? 10_000),
    });
  } catch (e) {
    const ten = e instanceof Error ? e.name : 'Error';
    return { loai: 'thu_lai', ma: ten === 'TimeoutError' ? 'timeout' : 'mang' };
  }
  if (res.status === 429 || res.status >= 500) {
    return { loai: 'thu_lai', ma: `http_${res.status}` };
  }
  if (!res.ok) return { loai: 'loi', ma: `http_${res.status}` };
  try {
    const body = (await res.json()) as { data?: unknown };
    if (!Array.isArray(body.data) || body.data.length !== tin.length) {
      return { loai: 'loi', ma: 'phan_hoi_sai' };
    }
    return {
      loai: 'ok',
      tickets: body.data.map((t: { status?: string; details?: { error?: string } }) =>
        t?.status === 'ok'
          ? { status: 'ok' as const }
          : {
              status: 'error' as const,
              details: t?.details?.error ? { error: String(t.details.error) } : {},
            },
      ),
    };
  } catch {
    return { loai: 'loi', ma: 'phan_hoi_sai' };
  }
}
