/**
 * Sức khỏe hệ thống (menu 36, `Health.js:hl_system_`). Chỉ tính khi gọi. Chỉ trả chế độ và có/không: không URL,
 * khóa, DSN hay chuỗi kết nối. Đối chiếu tệp với kho theo từng lô, chỉ đọc.
 */
import { LOAI_SAO_LUU, qua_han, trang_thai_sao_luu, type LoaiSaoLuu } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import type { UserActor } from '../auth/actor.js';
import { CongTacJobService } from '../cai-dat/cong-tac-job.service.js';
import { invalid } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db } from '../db/client.js';
import { tepTin } from '../db/schema/index.js';
import { REDIS } from '../infra/infra.module.js';
import { cauHinhKho, KhoFile } from '../tep/kho-file.js';
import { docLanChayJob, docSaoLuu } from './trang-thai.js';

const LO_TEP = 100;
/** Số `HEAD` chạy cùng lúc. */
const SONG_SONG = 10;

@Injectable()
export class SucKhoeService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
    private readonly congTac: CongTacJobService,
    private readonly kho: KhoFile,
  ) {}

  private async saoLuu(loai: LoaiSaoLuu, bayGio: Date) {
    const g = await docSaoLuu(this.db, loai);
    return {
      trang_thai: trang_thai_sao_luu(g, bayGio),
      lan_cuoi: g?.lan_cuoi ?? null,
      ket_qua: g?.ket_qua ?? null,
      thanh_cong_cuoi: g?.thanh_cong_cuoi ?? null,
    };
  }

  async tongQuan(actor: UserActor) {
    chiNhanVien(actor);
    const bayGio = new Date();
    const redis = await this.redis.ping().then(
      () => 'ok' as const,
      () => 'fail' as const,
    );
    const dungLuong = await this.db.execute<{ so: string }>(
      sql`select pg_database_size(current_database()) as so`,
    );
    const migration = await this.db.execute<{ so: string }>(
      sql`select count(*) as so from drizzle.__drizzle_migrations`,
    );
    const bang = await this.db.execute<{ ten: string; so_dong: string }>(
      sql`select schemaname || '.' || relname as ten, n_live_tup as so_dong from pg_stat_user_tables
          where schemaname <> 'drizzle' order by n_live_tup desc, 1 limit 15`,
    );
    const tin = await this.db.execute<{ dang_cho: string; loi: string }>(
      sql`select count(*) filter (where trang_thai = 'cho') as dang_cho,
            count(*) filter (where trang_thai = 'loi' and created_at > now() - interval '7 days') as loi
          from sys.tin_di`,
    );
    const job = await docLanChayJob(this.db);
    const [db, tep] = await Promise.all(LOAI_SAO_LUU.map((l) => this.saoLuu(l, bayGio)));
    return {
      phien_ban: this.env.SENTRY_RELEASE ?? null,
      database: {
        dung_luong_byte: Number(dungLuong.rows[0]!.so),
        so_migration: Number(migration.rows[0]!.so),
        bang: bang.rows.map((r) => ({ ten: r.ten, so_dong: Number(r.so_dong) })),
      },
      redis,
      job_hang_ngay: {
        lan_cuoi: job?.lan_cuoi ?? null,
        qua_han: !!job && qua_han(job.lan_cuoi, bayGio),
        buoc_loi: job?.buoc_loi ?? [],
      },
      cong_tac_job: await this.congTac.get(actor),
      tin_di: {
        dang_cho: Number(tin.rows[0]!.dang_cho),
        loi_7_ngay: Number(tin.rows[0]!.loi),
      },
      email_che_do: this.env.EMAIL_CHE_DO,
      zalo_che_do: this.env.ZALO_CHE_DO,
      kho_tep: cauHinhKho(this.env) !== null,
      sentry: !!this.env.SENTRY_DSN,
      sao_luu: { db: db!, tep: tep! },
    };
  }

  async kiemTep(actor: UserActor, cursor?: string) {
    chiNhanVien(actor);
    if (cursor !== undefined && !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(cursor)) {
      throw invalid('cursor không hợp lệ.');
    }
    this.kho.yeuCau();
    const rows = await this.db
      .select()
      .from(tepTin)
      .where(and(eq(tepTin.trangThai, 'san_sang'), cursor ? gt(tepTin.id, cursor) : undefined))
      .orderBy(asc(tepTin.id))
      .limit(LO_TEP + 1);
    const lo = rows.slice(0, LO_TEP);
    const loi: {
      id: string;
      loai: string;
      ten_goc: string;
      doi_tuong_id: string;
      loi: 'mat' | 'lech_kich_thuoc';
    }[] = [];
    for (let i = 0; i < lo.length; i += SONG_SONG) {
      const phan = lo.slice(i, i + SONG_SONG);
      const thay = await Promise.all(phan.map((t) => this.kho.thongTin(t.khoa))).catch(() => {
        // Không chuyển lỗi của kho ra ngoài: có thể kèm URL.
        throw new ProblemError(503, 'kho_file_loi', 'Không hỏi được kho tệp, thử lại sau.');
      });
      phan.forEach((t, j) => {
        const o = thay[j];
        if (o && o.kich_thuoc === t.kichThuoc) return;
        loi.push({
          id: t.id,
          loai: t.loai,
          ten_goc: t.tenGoc,
          doi_tuong_id: t.doiTuongId,
          loi: o ? 'lech_kich_thuoc' : 'mat',
        });
      });
    }
    return {
      so_da_kiem: lo.length,
      loi,
      next_cursor: rows.length > LO_TEP ? lo.at(-1)!.id : null,
    };
  }
}
