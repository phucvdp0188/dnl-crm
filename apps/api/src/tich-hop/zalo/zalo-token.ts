/**
 * Token Zalo đơn luồng (ADR-010 mục 4.2, Z6, Z7, Z8, R10). Refresh token chỉ dùng một lần nên chỉ một tiến trình
 * được làm mới tại một thời điểm: khóa `pg_advisory_xact_lock` ở Postgres, đúng cho cả tiến trình API lẫn CLI
 * `jobs:daily`. Trong khóa đọc lại; tiến trình khác vừa làm mới thì dùng luôn. Hai token mới ghi cùng transaction
 * với lời gọi Zalo thành công; lỗi thì rollback, token cũ còn nguyên.
 */
import { sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import {
  docBiMat,
  ghiBiMat,
  sieuDuLieu,
  TEN_ACCESS,
  TEN_OA_ID,
  TEN_REFRESH,
  type BoKhoa,
} from '../bi-mat/bi-mat.js';
import { LoiZalo, type TokenZalo, type ZaloClient } from './zalo-client.js';

const CON_HAN_TOI_THIEU_MS = 10 * 60_000;
const REFRESH_SONG_MS = 90 * 86_400_000;

export interface TrangThaiToken {
  da_ket_noi: boolean;
  access_het_han: string | null;
  refresh_het_han: string | null;
  oa_id: string | null;
}

export class ZaloTokenService {
  constructor(
    private readonly db: Db,
    private readonly khoa: BoKhoa,
    private readonly client: ZaloClient,
    private readonly bayGio: () => Date = () => new Date(),
  ) {}

  /**
   * Access token còn hạn. `ep`: bắt buộc làm mới (bước hằng ngày, hoặc sau lỗi token); `dung`: token vừa bị Zalo
   * từ chối, nếu tiến trình khác đã đổi sang token mới thì dùng token đó thay vì tiêu thêm refresh token.
   */
  async layAccess(opt: { ep?: boolean; dung?: string } = {}): Promise<string> {
    if (!opt.ep) {
      const a = await docBiMat(this.db, this.khoa, TEN_ACCESS);
      if (a?.hetHan && a.hetHan.getTime() > this.bayGio().getTime() + CON_HAN_TOI_THIEU_MS) {
        return a.giaTri;
      }
    }
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('zalo.token'))`);
      const a = await docBiMat(tx, this.khoa, TEN_ACCESS);
      const con =
        !!a?.hetHan && a.hetHan.getTime() > this.bayGio().getTime() + CON_HAN_TOI_THIEU_MS;
      if (a && con && (!opt.ep || (opt.dung !== undefined && a.giaTri !== opt.dung)))
        return a.giaTri;
      const r = await docBiMat(tx, this.khoa, TEN_REFRESH);
      if (!r) throw new LoiZalo('tu_choi', 'chua_ket_noi');
      // Lỗi ở đây rollback cả transaction: không ghi nửa chừng.
      const moi = await this.client.lamMoiToken(r.giaTri);
      await this.luu(tx, moi, 'he-thong');
      return moi.access;
    });
  }

  private async luu(
    tx: Parameters<Parameters<Db['transaction']>[0]>[0],
    t: TokenZalo,
    boi: string,
  ) {
    const now = this.bayGio().getTime();
    await ghiBiMat(
      tx,
      this.khoa,
      TEN_ACCESS,
      t.access,
      new Date(now + t.hetHanSauGiay * 1000),
      boi,
    );
    await ghiBiMat(tx, this.khoa, TEN_REFRESH, t.refresh, new Date(now + REFRESH_SONG_MS), boi);
  }

  /** Sau OAuth: lưu cặp token đầu tiên và OA ID. Cùng khóa với làm mới để không đè nhau. */
  async luuSauOAuth(t: TokenZalo, oaId: string | null, boi: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('zalo.token'))`);
      await this.luu(tx, t, boi);
      if (oaId) await ghiBiMat(tx, this.khoa, TEN_OA_ID, oaId, null, boi);
    });
  }

  /** Gọi Zalo bằng access token; lỗi token thì làm mới và thử lại đúng một lần (Z8). */
  async goi<T>(fn: (access: string) => Promise<T>): Promise<T> {
    const tk = await this.layAccess();
    try {
      return await fn(tk);
    } catch (e) {
      if (!(e instanceof LoiZalo) || e.kieu !== 'token') throw e;
      return fn(await this.layAccess({ ep: true, dung: tk }));
    }
  }

  async oaId(): Promise<string | null> {
    return (await docBiMat(this.db, this.khoa, TEN_OA_ID))?.giaTri ?? null;
  }

  async trangThai(): Promise<TrangThaiToken> {
    const [a, r, o] = await Promise.all([
      sieuDuLieu(this.db, TEN_ACCESS),
      sieuDuLieu(this.db, TEN_REFRESH),
      this.oaId(),
    ]);
    return {
      da_ket_noi: !!r,
      access_het_han: a?.hetHan?.toISOString() ?? null,
      refresh_het_han: r?.hetHan?.toISOString() ?? null,
      oa_id: o,
    };
  }
}
