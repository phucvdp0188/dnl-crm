/**
 * OAuth v4 + PKCE cho Zalo OA (Z5, ADR-010 mục 4.2). `state` sinh ngẫu nhiên, lưu Redis 20 phút cùng
 * `code_verifier` và người bấm; callback đọc bằng GETDEL nên dùng một lần. Callback không tin tham số nào ngoài
 * `code`, `state`, `oa_id`, và chỉ chuyển hướng về đường dẫn cố định.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { AuditService } from '../../audit/audit.service.js';
import { defineSystemActor } from '../../auth/system-actor.js';
import { LoiZalo } from './zalo-client.js';
import type { ZaloCtx } from './zalo-ctx.js';

const HAN_STATE_GIAY = 20 * 60;
const TIEN_TO = 'zalo:oauth:';
const ACTOR = defineSystemActor('zalo-oauth', []);

export function taoPkce(): { verifier: string; challenge: string } {
  // 32 byte → đúng 43 ký tự base64url (độ dài Zalo yêu cầu).
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier, 'ascii').digest('base64url');
  return { verifier, challenge };
}

export type KetQuaCallback = 'thanh_cong' | 'loi';

export class ZaloOAuth {
  constructor(
    private readonly ctx: ZaloCtx,
    private readonly redis: Redis,
    private readonly audit: AuditService,
    private readonly webBaseUrl: string,
  ) {}

  /** Địa chỉ đăng ký ở Zalo for Developers (cùng hostname với web, ADR-002). */
  get redirectUri(): string {
    return `${this.webBaseUrl.replace(/\/+$/, '')}/v1/integrations/zalo/oauth/callback`;
  }

  async batDau(userId: string): Promise<{ url: string; het_han_giay: number }> {
    const { verifier, challenge } = taoPkce();
    const state = randomBytes(32).toString('base64url');
    await this.redis.set(
      `${TIEN_TO}${state}`,
      JSON.stringify({ v: verifier, u: userId }),
      'EX',
      HAN_STATE_GIAY,
    );
    const q = new URLSearchParams({
      app_id: this.ctx.appId,
      redirect_uri: this.redirectUri,
      code_challenge: challenge,
      state,
    });
    return {
      url: `https://oauth.zaloapp.com/v4/oa/permission?${q.toString()}`,
      het_han_giay: HAN_STATE_GIAY,
    };
  }

  async callback(q: { code?: unknown; state?: unknown; oa_id?: unknown }): Promise<KetQuaCallback> {
    const state =
      typeof q.state === 'string' && /^[A-Za-z0-9_-]{20,100}$/.test(q.state) ? q.state : null;
    const code =
      typeof q.code === 'string' && q.code.length > 0 && q.code.length <= 2000 ? q.code : null;
    if (!state || !code) return 'loi';
    // Dùng một lần: đọc là xóa, nên state lạ, hết hạn hay dùng lại đều không tới được lệnh gọi Zalo.
    const tho = await this.redis.getdel(`${TIEN_TO}${state}`);
    if (!tho) return 'loi';
    let phien: { v: string; u: string };
    try {
      phien = JSON.parse(tho) as { v: string; u: string };
    } catch {
      return 'loi';
    }
    const oaId = typeof q.oa_id === 'string' && /^\d{1,30}$/.test(q.oa_id) ? q.oa_id : null;
    try {
      const t = await this.ctx.client.doiMa(code, phien.v);
      await this.ctx.tokens.luuSauOAuth(t, oaId, 'oauth');
    } catch (e) {
      if (!(e instanceof LoiZalo)) throw e;
      await this.audit.record({
        actor: ACTOR,
        action: 'zalo.ket_noi_loi',
        entity: 'sys.bi_mat_tich_hop',
        after: { ma: e.ma, nguoi_bam: phien.u },
      });
      return 'loi';
    }
    // Không ghi token; chỉ ai bấm và OA nào.
    await this.audit.record({
      actor: ACTOR,
      action: 'zalo.ket_noi',
      entity: 'sys.bi_mat_tich_hop',
      after: { oa_id: oaId, nguoi_bam: phien.u },
    });
    return 'thanh_cong';
  }
}
