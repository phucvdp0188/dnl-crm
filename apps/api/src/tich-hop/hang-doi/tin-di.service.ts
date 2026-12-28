/**
 * Theo dõi tin đi (`CAIDAT`, ADR-010 mục 8). Danh sách chỉ trả siêu dữ liệu và tiêu đề, không trả thân thư.
 * Gửi lại là thao tác tay cho tin `loi` hoặc `khong_ro`: người bấm chịu trách nhiệm việc khách có thể nhận hai thư.
 * Tin Zalo, ZNS có thêm điều kiện ở `gui-lai-zalo.ts`.
 */
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../../audit/audit.service.js';
import type { UserActor } from '../../auth/actor.js';
import { iso, notFound } from '../../common/chung.js';
import { moiNhatTruoc, truocCursor } from '../../common/cursor-ma.js';
import { pageQuery, paginate } from '../../common/cursor.js';
import { ProblemError } from '../../common/problem.js';
import { ENV, type Env } from '../../config/env.js';
import { DB, type Db, type DbOrTx } from '../../db/client.js';
import { khachHang, nhacNo, nhomTin, tinDi, znsGui } from '../../db/schema/index.js';
import { HAN_ZALO_MS } from '../gui-khach/nhom-tin.js';
import type { NoiDungZns } from '../zalo/xep-tin-zalo.js';
import { ZALO_CTX, type ZaloCtx } from '../zalo/zalo-ctx.js';
import { LOAI_CHIEN_DICH, LOAI_GUI_THU } from '../zns/loai-tin.js';
import { ghiTinZns, khoaNganSach, kiemTinZns } from '../zns/so-zns.js';
import { baoKetQua, CHUA_GUI, type TinRow } from './doi-tuong.js';
import { kiemGuiLaiZalo } from './gui-lai-zalo.js';
import type { NoiDungEmail } from './xep-tin.js';

export const OutboxQuery = z.object({
  ...pageQuery,
  trang_thai: z.enum(tinDi.trangThai.enumValues).optional(),
  kenh: z.enum(tinDi.kenh.enumValues).optional(),
  loai: z.string().trim().max(50).optional(),
  khach_hang_id: z.uuid().optional(),
});

const HAN_GUI_LAI_MS = 48 * 3600_000;

const khongGuiLai = (code: string, message: string) => new ProblemError(409, code, message);

/**
 * Gửi lại tay một ZNS vẫn tính vào ngân sách: kiểm như tin mới, giữ dòng cũ trong sổ (tin không rõ kết quả có
 * thể đã tính phí) và ghi dòng mới.
 */
async function ghiLaiZns(tx: DbOrTx, t: TinRow, luc: Date): Promise<void> {
  await khoaNganSach(tx);
  const [cu] = await tx.select().from(znsGui).where(eq(znsGui.tinDiId, t.id));
  const templateId = (t.noiDung as NoiDungZns).template_id;
  const v = await kiemTinZns(tx, {
    nguon: 'tu_dong',
    khachId: t.khachHangId,
    templateId,
    loaiTin: t.loai,
    boQuaId: cu?.id,
    now: luc,
  });
  if (!v.duoc) throw khongGuiLai('zns_bi_chan', v.thong_bao);
  if (cu) await tx.update(znsGui).set({ tinDiId: null }).where(eq(znsGui.id, cu.id));
  await ghiTinZns(tx, {
    luc,
    nguon: 'tu_dong',
    loaiTin: t.loai,
    khachHangId: t.khachHangId,
    sdt: t.den,
    templateId,
    chiPhi: String(v.gia),
    trangThai: 'dang_cho',
    tinDiId: t.id,
  });
}

@Injectable()
export class TinDiService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly audit: AuditService,
    @Inject(ZALO_CTX) private readonly zalo: ZaloCtx | null,
  ) {}

  private view(t: TinRow, kh: { code: string; ten: string | null } | null) {
    const nd = t.noiDung as NoiDungEmail | null;
    return {
      id: t.id,
      code: t.code,
      kenh: t.kenh,
      loai: t.loai,
      den: t.den,
      khach_hang_id: t.khachHangId,
      ma_khach_hang: kh?.code ?? null,
      ten_khach_hang: kh?.ten ?? null,
      uu_tien: t.uuTien,
      trang_thai: t.trangThai,
      so_lan: t.soLan,
      lan_cuoi: iso(t.lanCuoi),
      gui_sau: iso(t.guiSau),
      het_han_luc: iso(t.hetHanLuc),
      ket_qua_ma: t.ketQuaMa,
      ket_qua_id: t.ketQuaId,
      tieu_de: nd?.tieu_de ?? null,
      co_noi_dung: !!nd,
      created_at: iso(t.createdAt),
    };
  }

  private chon(tx: DbOrTx) {
    return tx
      .select({ tin: tinDi, ma: khachHang.code, ten: khachHang.tenDn })
      .from(tinDi)
      .leftJoin(khachHang, eq(khachHang.id, tinDi.khachHangId));
  }

  private dong(r: { tin: TinRow; ma: string | null; ten: string | null }) {
    return this.view(r.tin, r.ma ? { code: r.ma, ten: r.ten } : null);
  }

  async list(q: z.infer<typeof OutboxQuery>) {
    const rows = await this.chon(this.db)
      .where(
        and(
          q.trang_thai ? eq(tinDi.trangThai, q.trang_thai) : undefined,
          q.kenh ? eq(tinDi.kenh, q.kenh) : undefined,
          q.loai ? eq(tinDi.loai, q.loai) : undefined,
          q.khach_hang_id ? eq(tinDi.khachHangId, q.khach_hang_id) : undefined,
          truocCursor(tinDi.code, q.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(tinDi.code))
      .limit(q.limit + 1);
    const trang = paginate(
      rows.map((r) => ({ ...r, code: r.tin.code })),
      q.limit,
    );
    return { rows: trang.rows.map((r) => this.dong(r)), next_cursor: trang.next_cursor };
  }

  /** Đã có thư khác cho cùng việc (job xếp lại sau khi tin này bị coi là chưa gửi) thì không gửi lại. */
  private async coThuKhac(tx: DbOrTx, t: TinRow): Promise<boolean> {
    // Báo nhận chứng từ: đã báo lại (cùng `nhom_id`) thì không gửi lại thư cũ.
    if (t.loai === 'nhan_chung_tu') {
      const rows = await tx
        .select({ id: tinDi.id })
        .from(tinDi)
        .where(
          and(
            ne(tinDi.id, t.id),
            eq(tinDi.nhomId, t.nhomId),
            sql`${tinDi.trangThai} in ('cho', 'dang_gui', 'da_gui')`,
          ),
        )
        .limit(1);
      return rows.length > 0;
    }
    let { doiTuong, doiTuongId } = t;
    if (doiTuong === 'sys.nhom_tin') {
      const [n] = await tx.select().from(nhomTin).where(eq(nhomTin.id, t.nhomId));
      doiTuong = n?.doiTuong ?? null;
      doiTuongId = n?.doiTuongId ?? null;
    }
    if (doiTuong !== 'fin.nhac_no' || !doiTuongId) return false;
    const [goc] = await tx.select().from(nhacNo).where(eq(nhacNo.id, doiTuongId));
    if (!goc) return true;
    const rows = await tx
      .select({ id: nhacNo.id })
      .from(nhacNo)
      .where(
        and(
          ne(nhacNo.id, goc.id),
          eq(nhacNo.khachHangId, goc.khachHangId),
          eq(nhacNo.loai, goc.loai),
          gt(nhacNo.luc, goc.luc!),
          sql`coalesce(${nhacNo.ketQua}, '') not like ${`${CHUA_GUI}%`}`,
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  async guiLai(tx: DbOrTx, actor: UserActor, id: string, ctx: RequestContext) {
    const [t] = await tx.select().from(tinDi).where(eq(tinDi.id, id)).for('update');
    if (!t) throw notFound();
    if (t.trangThai !== 'loi' && t.trangThai !== 'khong_ro') {
      throw khongGuiLai('tin_khong_gui_lai_duoc', 'Chỉ gửi lại được tin lỗi hoặc không rõ đã gửi.');
    }
    if (!t.noiDung) throw khongGuiLai('noi_dung_da_xoa', 'Nội dung tin đã bị xóa sau 90 ngày.');
    const luc = new Date();
    if (t.loai === LOAI_CHIEN_DICH || t.loai === LOAI_GUI_THU) {
      throw khongGuiLai('tin_khong_gui_lai_duoc', 'Tin của chiến dịch ZNS không gửi lại được.');
    }
    if (t.kenh !== 'email') await kiemGuiLaiZalo(tx, this.zalo, t, luc);
    else if (this.env.EMAIL_CHE_DO === 'tat') {
      throw khongGuiLai('email_chua_bat', 'Kênh gửi của tin này đang tắt.');
    }
    if (await this.coThuKhac(tx, t)) {
      throw khongGuiLai('da_co_thu_khac', 'Khách đã có thư mới hơn cho việc này.');
    }
    if (t.kenh === 'zns') await ghiLaiZns(tx, t, luc);
    const han = t.kenh === 'email' ? HAN_GUI_LAI_MS : HAN_ZALO_MS;
    const [moi] = await tx
      .update(tinDi)
      .set({
        trangThai: 'cho',
        soLan: 0,
        guiSau: luc,
        hetHanLuc: new Date(luc.getTime() + han),
        ketQuaMa: null,
        ketQuaId: null,
      })
      .where(eq(tinDi.id, t.id))
      .returning();
    await baoKetQua(tx, moi!, { trangThai: 'dang_gui', ma: null, chuaGiao: false });
    await this.audit.record(
      {
        actor,
        action: 'tin_di.gui_lai',
        entity: 'sys.tin_di',
        entityId: t.id,
        before: { trang_thai: t.trangThai, ket_qua_ma: t.ketQuaMa },
        after: { trang_thai: 'cho' },
        ctx,
      },
      tx,
    );
    const [r] = await this.chon(tx).where(eq(tinDi.id, t.id));
    return this.dong(r!);
  }
}
