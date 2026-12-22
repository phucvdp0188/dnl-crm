/**
 * Cầu nối website WordPress (ADR-010 mục 5), giữ giao thức `Web.js`: thân `{ts, payload, sig}`, trả
 * `{ok, data}` / `{ok:false, error}` với thông điệp cũ. Không log, không gửi Sentry nội dung yêu cầu.
 */
import { LoiNghiepVu } from '@dnl/domain';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { AuditService, type RequestContext } from '../../audit/audit.service.js';
import { caiDatChu } from '../../common/du-lieu.js';
import { ENV, type Env } from '../../config/env.js';
import { DB, type Db } from '../../db/client.js';
import { REDIS } from '../../infra/infra.module.js';
import { baoLoi } from '../../observability/sentry.js';
import { chuKyWebDung, GIU_CHONG_LAP_GIAY, LECH_TOI_DA_GIAY } from './ky.js';
import { nhanLead } from './lead.js';
import { LoiWeb } from './loi.js';
import { webBat } from './nguoi-nhan.js';
import { docYeuCauTraCuu, giuLuot, LOI_TRACK, traCuu } from './tra-cuu.js';

export const KHOA_LAN_CUOI = 'web:lan_cuoi';
/** Phiên bản trả cho `ping` (hệ cũ trả `APP_VERSION`). */
export const PHIEN_BAN_WEB = '4.0';
const SAI_TOI_DA_MOI_PHUT = 30;

export type PhanHoiWeb = { ok: true; data: unknown } | { ok: false; error: string };

const laDoiTuong = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function docJson(s: string): Record<string, unknown> {
  let v: unknown;
  try {
    v = JSON.parse(s);
  } catch {
    throw new LoiWeb('Dữ liệu không hợp lệ.');
  }
  if (!laDoiTuong(v)) throw new LoiWeb('Dữ liệu không hợp lệ.');
  return v;
}

@Injectable()
export class WebsiteService {
  private readonly log = new Logger('WebsiteConnector');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
    private readonly audit: AuditService,
  ) {}

  async xuLy(than: unknown, ipMayChu: string, ctx: RequestContext): Promise<PhanHoiWeb> {
    try {
      return { ok: true, data: await this.chay(than, ipMayChu, ctx) };
    } catch (e) {
      if (e instanceof LoiWeb || e instanceof LoiNghiepVu) return { ok: false, error: e.message };
      // Chỉ tên lỗi: thông điệp của Postgres/JS có thể chứa dữ liệu khách.
      this.log.error(`Lỗi xử lý: ${e instanceof Error ? e.name : 'unknown'}`);
      baoLoi(e);
      return { ok: false, error: 'Có lỗi xảy ra, vui lòng thử lại sau.' };
    }
  }

  private async chay(than: unknown, ipMayChu: string, ctx: RequestContext): Promise<unknown> {
    if (!Buffer.isBuffer(than) || !than.length) throw new LoiWeb('Thiếu dữ liệu.');
    const b = docJson(than.toString('utf8'));
    // "Web nhanh" (`k:'api'`, `k:'shell'`) đã bỏ (Q9).
    if (b['k']) throw new LoiWeb('Thao tác không hỗ trợ');
    const p = docJson(await this.kiemChuKy(b, ipMayChu));
    switch (p['action']) {
      case 'ping':
        return {
          ten: await caiDatChu(this.db, 'TenCongTy'),
          phienBan: PHIEN_BAN_WEB,
          choNhung: false,
          url: this.env.WEB_BASE_URL,
        };
      case 'lead':
        return this.db.transaction((tx) => nhanLead(tx, this.audit, p, ctx));
      case 'track':
        return this.tra(p);
      default:
        throw new LoiWeb(`Thao tác không hỗ trợ: ${String(p['action']).slice(0, 40)}`);
    }
  }

  /** Kiểm theo đúng thứ tự `web_handle_`; trả chuỗi `payload` đã xác thực. */
  private async kiemChuKy(b: Record<string, unknown>, ipMayChu: string): Promise<string> {
    const khoa = [this.env.WEB_KET_NOI_KHOA, this.env.WEB_KET_NOI_KHOA_CU].filter(
      (k): k is string => !!k,
    );
    if (!khoa.length) {
      throw new LoiWeb('App chưa tạo khoá kết nối website (Cài đặt → Website).');
    }
    if (!(await webBat(this.db))) throw new LoiWeb('Kết nối website đang tắt trong app.');
    const kSai = `web:sai:${ipMayChu}`;
    const daSai = await this.redis.get(kSai).catch(() => null);
    if (Number(daSai ?? 0) >= SAI_TOI_DA_MOI_PHUT) {
      throw new LoiWeb('Sai khoá quá nhiều lần, thử lại sau ít phút.');
    }
    const ts = Number(b['ts']);
    if (!ts || Math.abs(Date.now() / 1000 - ts) > LECH_TOI_DA_GIAY) {
      throw new LoiWeb('Yêu cầu hết hạn – kiểm tra đồng hồ máy chủ website.');
    }
    const payload = typeof b['payload'] === 'string' ? b['payload'] : '';
    const mac = chuKyWebDung(b['sig'], ts, payload, khoa);
    if (!mac) {
      try {
        const n = await this.redis.incr(kSai);
        if (n === 1) await this.redis.expire(kSai, 60);
      } catch {
        /* Redis lỗi: vẫn từ chối */
      }
      throw new LoiWeb('Sai khoá kết nối – dán lại khoá trong plugin.');
    }
    // Chống lặp: Redis lỗi thì từ chối, không bỏ qua bước này.
    let moi: string | null;
    try {
      moi = await this.redis.set(`wn:${mac.slice(0, 48)}`, '1', 'EX', GIU_CHONG_LAP_GIAY, 'NX');
    } catch (e) {
      baoLoi(e);
      throw new LoiWeb('Không kiểm được yêu cầu, vui lòng thử lại sau.');
    }
    if (moi !== 'OK') throw new LoiWeb('Yêu cầu bị gửi lặp.');
    await this.redis.set(KHOA_LAN_CUOI, new Date().toISOString()).catch(() => undefined);
    return payload;
  }

  private async tra(p: Record<string, unknown>) {
    const yc = docYeuCauTraCuu(p);
    const traLai = await giuLuot(this.redis, yc);
    const kq = await traCuu(this.db, yc);
    if (!kq) throw new LoiWeb(LOI_TRACK);
    await traLai().catch(() => undefined);
    return kq;
  }
}
