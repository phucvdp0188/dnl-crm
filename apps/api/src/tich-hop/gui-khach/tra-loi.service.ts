/**
 * Nhân viên trả lời khách (ADR-010 mục 4.4; `Chat.js` → `zlkh_notify_` loại `chat`). Cần `TD_GUI`, khách trong phạm
 * vi. Tin và dòng `crm.trao_doi` cùng một transaction; không kênh nào gửi được thì không ghi gì.
 */
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../../audit/audit.service.js';
import type { UserActor } from '../../auth/actor.js';
import { KH_COLS } from '../../common/chung.js';
import { nextCode } from '../../common/code-sequence.js';
import { caiDatChu, chiNhanVien } from '../../common/du-lieu.js';
import { ProblemError } from '../../common/problem.js';
import { ENV, type Env } from '../../config/env.js';
import type { DbOrTx } from '../../db/client.js';
import { khachHang, traoDoi, users } from '../../db/schema/index.js';
import { REDIS } from '../../infra/infra.module.js';
import { ScopeService } from '../../scope/scope.service.js';
import { taoCongGui } from '../email/smtp-email-sender.js';
import { ZALO_CTX, type ZaloCtx } from '../zalo/zalo-ctx.js';
import { guiChoKhach } from './thong-bao-khach.js';

export const TraLoiBody = z.strictObject({ noi_dung: z.string().trim().min(1).max(2000) });

/** Số tin trả lời tối đa mỗi người mỗi giờ. */
const TOI_DA_MOI_GIO = 60;

@Injectable()
export class TraLoiService {
  constructor(
    @Inject(ZALO_CTX) private readonly ctx: ZaloCtx | null,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  /** Redis lỗi thì không chặn (đã đăng nhập, có quyền). */
  private async gioiHan(actor: UserActor): Promise<void> {
    try {
      const k = `zalo:tra_loi:${actor.id}`;
      const n = await this.redis.incr(k);
      if (n === 1) await this.redis.expire(k, 3600);
      if (n > TOI_DA_MOI_GIO) {
        throw new ProblemError(429, 'rate_limited', 'Gửi quá nhiều tin, thử lại sau.');
      }
    } catch (e) {
      if (e instanceof ProblemError) throw e;
    }
  }

  async gui(
    tx: DbOrTx,
    actor: UserActor,
    khachId: string,
    body: z.infer<typeof TraLoiBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const [k] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(
        and(
          eq(khachHang.id, khachId),
          isNull(khachHang.deletedAt),
          this.scope.customerCondition(actor, KH_COLS),
        ),
      );
    if (!k) throw new ProblemError(404, 'not_found', 'Không tìm thấy.');
    await this.gioiHan(actor);
    const [nguoi] = await tx
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, actor.id));
    const zalo = !!this.ctx && (await this.ctx.tokens.trangThai()).da_ket_noi;
    const congTy = await caiDatChu(tx, 'TenCongTy');
    const kq = await guiChoKhach(tx, {
      khachId: k.id,
      loai: 'chat',
      noiDung: body.noi_dung,
      tieuDeThu: `Tin nhắn từ ${congTy || 'chúng tôi'}`,
      ...(nguoi?.email ? { replyTo: nguoi.email } : {}),
      zalo,
      email: taoCongGui(this.env) ?? null,
      createdBy: actor.id,
    });
    if (!kq.nhom_id) {
      throw new ProblemError(
        422,
        'khong_gui_duoc',
        kq.khong_gui_zalo.length
          ? 'Cửa sổ Zalo của khách đã đóng và không gửi được email.'
          : 'Khách chưa liên kết Zalo và không gửi được email.',
      );
    }
    const [row] = await tx
      .insert(traoDoi)
      .values({
        code: await nextCode(tx, 'crm.trao_doi'),
        khachHangId: k.id,
        benGui: 'nhan_vien',
        nguoiGui: actor.id,
        kenh: kq.tin_zalo || kq.zns ? 'zalo' : 'email',
        noiDung: body.noi_dung,
        nhomTinId: kq.nhom_id,
        luc: new Date(),
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'trao_doi.gui',
        entity: 'crm.trao_doi',
        entityId: row!.id,
        // Không chép nội dung vào nhật ký: nhật ký không bị xóa sau 90 ngày (Q20).
        after: { khach_hang_id: k.id, tin_zalo: kq.tin_zalo, email: kq.email },
        ctx,
      },
      tx,
    );
    return {
      id: row!.id,
      code: row!.code,
      ben_gui: row!.benGui,
      kenh: row!.kenh,
      noi_dung: row!.noiDung,
      luc: row!.luc.toISOString(),
      gui: { trang_thai: 'dang_gui' as const },
      tin_zalo: kq.tin_zalo,
      zns: kq.zns,
      email: kq.email,
      khong_gui_zalo: kq.khong_gui_zalo,
    };
  }
}
