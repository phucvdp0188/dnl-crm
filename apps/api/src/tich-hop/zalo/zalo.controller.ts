import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  type RawBodyRequest,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AuditService } from '../../audit/audit.service.js';
import type { UserActor } from '../../auth/actor.js';
import { requestContext } from '../../auth/auth.controller.js';
import { CurrentActor, Public, RequirePermission } from '../../auth/decorators.js';
import { parseId } from '../../common/chung.js';
import { gioiHanIp } from '../../common/gioi-han-ip.js';
import { IdempotencyService } from '../../common/idempotency.service.js';
import { suaCauHinhZalo, xemCauHinhZalo, ZaloConfigBody } from '../gui-khach/sua-cau-hinh.js';
import { TraLoiBody, TraLoiService } from '../gui-khach/tra-loi.service.js';
import { parseBody, ProblemError } from '../../common/problem.js';
import { ENV, type Env } from '../../config/env.js';
import { REDIS } from '../../infra/infra.module.js';
import { baoLoi } from '../../observability/sentry.js';
import { ghiSuKien } from './su-kien.js';
import { DB, type Db } from '../../db/client.js';
import { ZaloLienKetService, ChuaLienKetQuery, GanBody } from './lien-ket.service.js';
import { ZaloOAuth } from './oauth.js';
import {
  CUA_SO_THOI_GIAN_MS,
  chuanHoaNoiDung,
  chuKyDung,
  docSuKien,
  HEADER_CHU_KY,
  laTinKhach,
  tinhMac,
} from './webhook.js';
import { LoiZalo } from './zalo-client.js';
import { ZALO_CTX, type ZaloCtx } from './zalo-ctx.js';

const tat = () => new ProblemError(503, 'zalo_tat', 'Tính năng Zalo đang tắt.');
/** Thân và thông điệp giống hệt nhau cho mọi lý do từ chối: người gọi không biết sai ở bước nào. */
const tuChoi = () => new ProblemError(401, 'unauthorized', 'Không hợp lệ.');
/** Số yêu cầu sai chữ ký tối đa mỗi phút cho một IP (lưu lượng hợp lệ của Zalo không bị đếm). */
const SAI_TOI_DA_MOI_PHUT = 30;

/** Bề mặt không đăng nhập của Zalo: webhook (chữ ký) và callback OAuth (state một lần). */
@Controller('integrations/zalo')
export class ZaloPublicController {
  constructor(
    @Inject(ZALO_CTX) private readonly ctx: ZaloCtx | null,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly audit: AuditService,
  ) {}

  @Post('webhook')
  @Public()
  @HttpCode(200)
  async webhook(
    @Req() req: RawBodyRequest<FastifyRequest>,
    @Headers(HEADER_CHU_KY) chuKy: string | undefined,
  ) {
    const ctx = this.ctx;
    if (!ctx) throw tat();
    const ip = req.ip;
    // Chặn đoán chữ ký: chỉ đếm request sai, nên Zalo gửi nhiều tin hợp lệ không bao giờ bị 429.
    const kSai = `zalo:wh:sai:${ip}`;
    try {
      if (Number((await this.redis.get(kSai)) ?? 0) >= SAI_TOI_DA_MOI_PHUT) {
        throw new ProblemError(429, 'rate_limited', 'Thử lại sau ít phút.', {
          'retry-after': '60',
        });
      }
    } catch (e) {
      if (e instanceof ProblemError) throw e;
    }
    const sai = async (): Promise<never> => {
      try {
        const n = await this.redis.incr(kSai);
        if (n === 1) await this.redis.expire(kSai, 60);
      } catch {
        /* Redis lỗi: vẫn từ chối */
      }
      throw tuChoi();
    };
    const tho = req.rawBody;
    if (!tho) return sai();
    const data = tho.toString('utf8');
    const d = docSuKien(data);
    if (!d.ok) return sai();
    const ok = chuKyDung(chuKy, tinhMac(ctx.appId, data, d.timestamp, ctx.oaSecret));
    if (!ok || d.su_kien.app_id !== ctx.appId) return sai();
    const luc = Number(d.timestamp);
    if (!Number.isFinite(luc) || Math.abs(Date.now() - luc) > CUA_SO_THOI_GIAN_MS) return sai();
    const ev = d.su_kien;
    // Sự kiện khác (theo dõi, bấm nút…) hợp lệ nhưng lát này chưa dùng: trả 200 để Zalo không coi là lỗi.
    if (!laTinKhach(ev.event_name) || !ev.message) return {};
    await ghiSuKien(this.db, {
      maNgoai: `z:${ev.message.msg_id}`,
      nguon: 'webhook',
      uid: ev.sender.id,
      loai: ev.event_name,
      noiDung: chuanHoaNoiDung(ev),
      lucGui: new Date(luc),
    });
    return {};
  }

  @Get('oauth/callback')
  @Public()
  async callback(
    @Req() req: FastifyRequest,
    @Query() q: Record<string, unknown>,
    @Res() reply: FastifyReply,
  ) {
    const ctx = this.ctx;
    if (!ctx) throw tat();
    await gioiHanIp(this.redis, req.ip);
    let kq: 'thanh_cong' | 'loi' = 'loi';
    try {
      kq = await new ZaloOAuth(ctx, this.redis, this.audit, this.env.WEB_BASE_URL).callback(q);
    } catch (e) {
      baoLoi(e);
    }
    // Đường dẫn cố định, chỉ ghép kết quả; không lấy gì từ tham số của người gọi.
    const dich = `${this.env.WEB_BASE_URL.replace(/\/+$/, '')}/cai-dat/zalo?ket-qua=${kq === 'thanh_cong' ? 'thanh-cong' : 'loi'}`;
    return reply.status(302).header('cache-control', 'no-store').redirect(dich);
  }
}

/** Cấu hình, trạng thái, kết nối: chỉ `CAIDAT`. Không route nào trả token hay secret. */
@Controller('integrations')
export class ZaloAdminController {
  constructor(
    @Inject(ZALO_CTX) private readonly ctx: ZaloCtx | null,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
    private readonly audit: AuditService,
    @Inject(DB) private readonly db: Db,
  ) {}

  @Patch('zalo')
  @RequirePermission('CAIDAT')
  async suaCauHinh(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    await suaCauHinhZalo(
      this.db,
      this.audit,
      actor,
      parseBody(ZaloConfigBody, body),
      requestContext(req),
    );
    return this.trangThai();
  }

  @Get('zalo')
  @RequirePermission('CAIDAT')
  async trangThai() {
    const cau_hinh = await xemCauHinhZalo(this.db);
    if (!this.ctx)
      return {
        che_do: 'tat',
        da_ket_noi: false,
        access_het_han: null,
        refresh_het_han: null,
        oa_id: null,
        webhook_url: this.webhookUrl(),
        cau_hinh,
      };
    return {
      cau_hinh,
      che_do: this.ctx.che_do,
      ...(await this.ctx.tokens.trangThai()),
      webhook_url: this.webhookUrl(),
    };
  }

  private webhookUrl(): string {
    return `${this.env.WEB_BASE_URL.replace(/\/+$/, '')}/v1/integrations/zalo/webhook`;
  }

  @Post('zalo/oauth::start')
  @HttpCode(200)
  @RequirePermission('CAIDAT')
  async batDau(@CurrentActor() actor: UserActor) {
    if (!this.ctx) throw tat();
    const o = new ZaloOAuth(this.ctx, this.redis, this.audit, this.env.WEB_BASE_URL);
    return { ...(await o.batDau(actor.id)), redirect_uri: o.redirectUri };
  }

  @Post('zalo::test')
  @HttpCode(200)
  @RequirePermission('CAIDAT')
  async thu() {
    const ctx = this.ctx;
    if (!ctx) throw tat();
    try {
      const oa = await ctx.tokens.goi((a) => ctx.client.layThongTinOa(a));
      return { ok: true, ten_oa: oa.ten, ...(await ctx.tokens.trangThai()) };
    } catch (e) {
      if (e instanceof LoiZalo) return { ok: false, loi: e.ma };
      throw e;
    }
  }
}

const UidParam = z.string().regex(/^\d{6,25}$/);

@Controller()
export class ZaloLienKetController {
  constructor(
    private readonly svc: ZaloLienKetService,
    private readonly traLoi: TraLoiService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post('customers/:id/conversations')
  @RequirePermission('TD_GUI')
  gui(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const khachId = parseId(id);
    const input = parseBody(TraLoiBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.traLoi.gui(tx, actor, khachId, input, requestContext(req)),
    });
  }

  @Get('contacts/:id/zalo')
  @RequirePermission('TD_GUI')
  xem(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.svc.xemLienHe(actor, parseId(id));
  }

  @Post('contacts/:id/zalo::reset-code')
  @HttpCode(200)
  @RequirePermission('TD_GUI')
  doiMa(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.svc.doiMa(actor, parseId(id), requestContext(req));
  }

  @Post('contacts/:id/zalo::unlink')
  @HttpCode(200)
  @RequirePermission('TD_GUI')
  go(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.svc.goLienKet(actor, parseId(id), requestContext(req));
  }

  @Get('zalo/expiring-contacts')
  @RequirePermission('TD_GUI')
  sapMat(@CurrentActor() actor: UserActor) {
    return this.svc.sapMat(actor);
  }

  @Get('zalo/unlinked')
  @RequirePermission('TD_GUI')
  hop(@CurrentActor() actor: UserActor, @Query() q: unknown) {
    return this.svc.hopChuaLienKet(actor, parseBody(ChuaLienKetQuery, q));
  }

  @Post('zalo/unlinked/:uid([^:/]+)::assign')
  @HttpCode(200)
  @RequirePermission('TD_GUI')
  gan(
    @CurrentActor() actor: UserActor,
    @Param('uid') uid: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const u = UidParam.safeParse(uid);
    if (!u.success) throw new ProblemError(400, 'validation', 'Mã Zalo không hợp lệ.');
    return this.svc.gan(actor, u.data, parseBody(GanBody, body), requestContext(req));
  }

  @Get('customers/:id/conversations')
  @RequirePermission('TD_GUI')
  traoDoi(@CurrentActor() actor: UserActor, @Param('id') id: string, @Query() q: unknown) {
    const p = parseBody(
      z.object({
        limit: z.coerce.number().int().min(1).max(100).default(50),
        cursor: z.string().max(200).optional(),
      }),
      q,
    );
    return this.svc.traoDoiCuaKhach(actor, parseId(id), p.limit, p.cursor);
  }
}
