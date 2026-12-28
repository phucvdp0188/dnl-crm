/**
 * `ZaloThat`: gọi bốn host của Z1 bằng `fetch`, timeout 15 giây. URL cố định trong mã (không nhận URL từ dữ liệu).
 * Công thức token theo tài liệu OAuth v4 của Zalo (đọc 2026-12-15); thân/mã lỗi của `message/cs` và `getoa` lấy
 * theo mã cũ `Zalo.js` – chưa thử với OA thật, chỉ chạy khi `ZALO_CHE_DO=that`.
 */
import {
  LoiZalo,
  type ChiTietMauZns,
  type HanMucZns,
  type MauZnsZalo,
  MA_LOI_TOKEN,
  type NutZalo,
  type ThongTinOa,
  type TinZaloChat,
  type TokenZalo,
  type ZaloClient,
} from './zalo-client.js';

const HOST_TOKEN = 'https://oauth.zaloapp.com/v4/oa/access_token';
const URL_OA = 'https://openapi.zalo.me/v2.0/oa/getoa';
const URL_CS = 'https://openapi.zalo.me/v3.0/oa/message/cs';
const URL_ZNS = 'https://business.openapi.zalo.me/message/template';
const URL_GAN_DAY = 'https://openapi.zalo.me/v2.0/oa/listrecentchat';
const URL_MAU = 'https://business.openapi.zalo.me/template/all';
const URL_HAN_MUC = 'https://business.openapi.zalo.me/message/quota';
const URL_MAU_CT = 'https://business.openapi.zalo.me/template/info/v2';
const TIMEOUT_MS = 15_000;

type Json = Record<string, unknown>;
const chuoi = (v: unknown): string | null =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : null;

export interface CauHinhZaloThat {
  appId: string;
  appSecret: string;
  fetch?: typeof fetch;
}

export class ZaloThat implements ZaloClient {
  readonly che_do = 'that' as const;
  private readonly goi: typeof fetch;

  constructor(private readonly cfg: CauHinhZaloThat) {
    this.goi = cfg.fetch ?? fetch;
  }

  private async yeuCau(url: string, init: RequestInit): Promise<Json> {
    let res: Response;
    try {
      res = await this.goi(url, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'error',
      });
    } catch {
      throw new LoiZalo('tam', 'zalo_mang');
    }
    if (res.status >= 500) throw new LoiZalo('tam', `zalo_http_${res.status}`);
    let body: Json;
    try {
      body = (await res.json()) as Json;
    } catch {
      throw new LoiZalo('tam', 'zalo_phan_hoi');
    }
    return body;
  }

  private static kiemLoi(b: Json): void {
    const e = Number(b.error ?? 0);
    if (!e) return;
    if (MA_LOI_TOKEN.includes(e)) throw new LoiZalo('token', `zalo_token_${Math.abs(e)}`);
    throw new LoiZalo('tu_choi', `zalo_${e < 0 ? 'n' : ''}${Math.abs(e)}`);
  }

  private async token(form: Record<string, string>): Promise<TokenZalo> {
    const b = await this.yeuCau(HOST_TOKEN, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        secret_key: this.cfg.appSecret,
      },
      body: new URLSearchParams({ app_id: this.cfg.appId, ...form }).toString(),
    });
    // Lỗi OAuth: refresh/mã sai hoặc đã dùng. Không thử lại: Admin kết nối lại.
    if (typeof b.access_token !== 'string' || typeof b.refresh_token !== 'string') {
      throw new LoiZalo('tu_choi', 'zalo_oauth');
    }
    const s = Number(b.expires_in);
    return { access: b.access_token, refresh: b.refresh_token, hetHanSauGiay: s > 0 ? s : 90_000 };
  }

  doiMa(code: string, verifier: string): Promise<TokenZalo> {
    return this.token({ code, grant_type: 'authorization_code', code_verifier: verifier });
  }

  lamMoiToken(refresh: string): Promise<TokenZalo> {
    return this.token({ refresh_token: refresh, grant_type: 'refresh_token' });
  }

  async layThongTinOa(access: string): Promise<ThongTinOa> {
    const b = await this.yeuCau(URL_OA, { method: 'GET', headers: { access_token: access } });
    ZaloThat.kiemLoi(b);
    const d = (b.data ?? {}) as Json;
    return { ten: chuoi(d.name), oaId: chuoi(d.oa_id) };
  }

  async guiTuVan(
    access: string,
    uid: string,
    text: string,
    nut?: NutZalo,
  ): Promise<{ msgId: string | null }> {
    const message: Json = { text: text.slice(0, 2000) };
    if (nut) {
      message.attachment = {
        type: 'template',
        payload: {
          buttons: [
            { title: nut.tieuDe.slice(0, 35), type: 'oa.open.url', payload: { url: nut.url } },
          ],
        },
      };
    }
    const b = await this.yeuCau(URL_CS, {
      method: 'POST',
      headers: { 'content-type': 'application/json', access_token: access },
      body: JSON.stringify({ recipient: { user_id: uid }, message }),
    });
    ZaloThat.kiemLoi(b);
    return { msgId: chuoi(((b.data ?? {}) as Json).message_id) };
  }

  async guiZns(
    access: string,
    sdt: string,
    templateId: string,
    data: Record<string, string>,
    trackingId: string,
  ): Promise<{ msgId: string | null }> {
    const b = await this.yeuCau(URL_ZNS, {
      method: 'POST',
      headers: { 'content-type': 'application/json', access_token: access },
      body: JSON.stringify({
        phone: sdt,
        template_id: templateId,
        template_data: data,
        tracking_id: trackingId,
      }),
    });
    ZaloThat.kiemLoi(b);
    return { msgId: chuoi(((b.data ?? {}) as Json).msg_id) };
  }

  async danhSachMauZns(access: string): Promise<MauZnsZalo[]> {
    const b = await this.yeuCau(`${URL_MAU}?offset=0&limit=100&status=1`, {
      method: 'GET',
      headers: { access_token: access },
    });
    ZaloThat.kiemLoi(b);
    const ds = Array.isArray(b.data) ? (b.data as Json[]) : [];
    return ds.map((m) => ({
      templateId: chuoi(m.templateId) ?? '',
      ten: chuoi(m.templateName) ?? '',
      trangThai: chuoi(m.status) ?? '',
    }));
  }

  async chiTietMauZns(access: string, templateId: string): Promise<ChiTietMauZns> {
    const b = await this.yeuCau(`${URL_MAU_CT}?template_id=${encodeURIComponent(templateId)}`, {
      method: 'GET',
      headers: { access_token: access },
    });
    ZaloThat.kiemLoi(b);
    const d = (b.data ?? {}) as Json;
    const ts = Array.isArray(d.listParams) ? (d.listParams as Json[]) : [];
    return {
      ten: chuoi(d.templateName) ?? '',
      tag: chuoi(d.templateTag) ?? chuoi(d.tag) ?? '',
      donGia: Number(d.price) || 0,
      thamSo: ts.map((x) => chuoi(x.name) ?? '').filter(Boolean),
      trangThai: chuoi(d.status) ?? '',
    };
  }

  /** `zns_quota_`: thiếu `data` là lỗi, không đoán 0. */
  async hanMucZns(access: string): Promise<HanMucZns> {
    const b = await this.yeuCau(URL_HAN_MUC, {
      method: 'GET',
      headers: { access_token: access },
    });
    ZaloThat.kiemLoi(b);
    const d = b.data as Json | undefined;
    if (!d) throw new LoiZalo('tam', 'zalo_phan_hoi');
    return { tong: Number(d.dailyQuota) || 0, con: Number(d.remainingQuota) || 0 };
  }

  async danhSachChatGanDay(access: string, offset: number, count: number): Promise<TinZaloChat[]> {
    const data = JSON.stringify({ offset, count: Math.min(10, count) });
    const b = await this.yeuCau(`${URL_GAN_DAY}?data=${encodeURIComponent(data)}`, {
      method: 'GET',
      headers: { access_token: access },
    });
    ZaloThat.kiemLoi(b);
    const ds = Array.isArray(b.data) ? (b.data as Json[]) : [];
    return ds.map((m) => ({
      messageId: chuoi(m.message_id) ?? '',
      src: Number(m.src),
      fromId: chuoi(m.from_id) ?? '',
      fromTen: chuoi(m.from_display_name),
      time: Number(m.time),
      type: chuoi(m.type) ?? 'text',
      message: chuoi(m.message) ?? '',
      url: chuoi(m.url) ?? chuoi(m.thumb),
    }));
  }
}
