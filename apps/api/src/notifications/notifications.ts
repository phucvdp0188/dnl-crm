/** Thông báo trong app (`tbList`, `tbRead` của `Workflow.js`): mỗi người chỉ thấy của mình. */
import { Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { and, count, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { UserActor } from '../auth/actor.js';
import { Authenticated, CurrentActor } from '../auth/decorators.js';
import { notFound, parseId } from '../common/chung.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { parseBody } from '../common/problem.js';
import { DB, type Db } from '../db/client.js';
import { thongBao, users } from '../db/schema/index.js';

const NotificationQuery = z.object({
  chua_doc: z.enum(['true', 'false']).optional(),
  ...pageQuery,
});

/** Đánh dấu đã đọc gửi lại không đổi gì, nên không cần Idempotency-Key. */
@Controller()
@Authenticated()
export class NotificationsController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get('notifications')
  async list(@CurrentActor() actor: UserActor, @Query() raw: unknown) {
    chiNhanVien(actor);
    const query = parseBody(NotificationQuery, raw);
    const cuaToi = eq(thongBao.userId, actor.id);
    const rows = await this.db
      .select({ tb: thongBao, tenGui: users.hoTen })
      .from(thongBao)
      .leftJoin(users, eq(users.id, thongBao.nguoiGui))
      .where(
        and(
          cuaToi,
          query.chua_doc === 'true' ? isNull(thongBao.daDocLuc) : undefined,
          truocCursor(thongBao.code, query.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(thongBao.code))
      .limit(query.limit + 1);
    const [dem] = await this.db
      .select({ n: count() })
      .from(thongBao)
      .where(and(cuaToi, isNull(thongBao.daDocLuc)));
    const page = paginate(
      rows.map((r) => ({ ...r, code: r.tb.code })),
      query.limit,
    );
    return {
      rows: page.rows.map(({ tb, tenGui }) => ({
        id: tb.id,
        code: tb.code,
        loai: tb.loai,
        tieu_de: tb.tieuDe,
        noi_dung: tb.noiDung,
        link: tb.link,
        ten_nguoi_gui: tenGui,
        da_doc: !!tb.daDocLuc,
        created_at: tb.createdAt.toISOString(),
      })),
      next_cursor: page.next_cursor,
      chua_doc: dem!.n,
    };
  }

  @Post('notifications::read-all')
  @HttpCode(200)
  async readAll(@CurrentActor() actor: UserActor) {
    chiNhanVien(actor);
    const rows = await this.db
      .update(thongBao)
      .set({ daDocLuc: new Date() })
      .where(and(eq(thongBao.userId, actor.id), isNull(thongBao.daDocLuc)))
      .returning({ id: thongBao.id });
    return { so_luong: rows.length };
  }

  @Post('notifications/:id([^:/]+)::read')
  @HttpCode(200)
  async read(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    chiNhanVien(actor);
    const tbId = parseId(id);
    const cuaToi = and(eq(thongBao.id, tbId), eq(thongBao.userId, actor.id));
    const [co] = await this.db.select({ id: thongBao.id }).from(thongBao).where(cuaToi);
    if (!co) throw notFound();
    const rows = await this.db
      .update(thongBao)
      .set({ daDocLuc: new Date() })
      .where(and(cuaToi, isNull(thongBao.daDocLuc)))
      .returning({ id: thongBao.id });
    return { so_luong: rows.length };
  }
}
