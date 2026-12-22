/**
 * Gửi thư nhắc gia hạn hàng loạt (menu 13; `Sales.js:gh_sendMail_`, `gh_bulk_`).
 * Chỉ **xếp** thư vào `sys.tin_di` qua hàng rào `EMAIL_CHE_DO` (mặc định `tat`: không xếp gì); tiến trình
 * hàng đợi mới gửi. Câu hỏi Q22 (nhà cung cấp email nước ngoài) chưa chốt nên chưa gửi thật cho khách.
 * Kết quả trả **từng dòng**; một dòng lỗi không làm hỏng dòng khác (mỗi dòng một savepoint).
 * Chỉ ghi nhận liên hệ khi thư thực sự được xếp.
 */
import { bang_kenh, con_lai, dung_thu_gia_han, email_theo_loai_tin } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { mangCuaActor, text } from '../common/chung.js';
import { caiDatChu } from '../common/du-lieu.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { chuKySo, dichVuCoHan } from '../db/schema/index.js';
import { mangDichVuCoHan } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { dung_thu } from '../tich-hop/email/mau-thu.js';
import { taoCongGui } from '../tich-hop/email/smtp-email-sender.js';
import { docNguoiLienHe } from '../tich-hop/gui-khach/nguoi-lien-he.js';
import { xepTin } from '../tich-hop/hang-doi/xep-tin.js';
import { homNay, noiGhiChu } from './chung.js';

/** Thư quá giờ này mà chưa gửi thì bỏ; nhân viên gửi lại. */
const HAN_GUI_MS = 48 * 3600_000;
export const TOI_DA_MUC_GUI = 100;

export const RenewalEmailBody = z.strictObject({
  muc: z
    .array(z.strictObject({ loai: z.enum(['cks', 'dv']), id: z.uuid() }))
    .min(1)
    .max(TOI_DA_MUC_GUI)
    .refine((a) => new Set(a.map((m) => `${m.loai}:${m.id}`)).size === a.length, 'Mục bị trùng'),
  loi_nhan: text(1000),
});

export type LyDoKhongGui =
  'kenh_tat' | 'khong_co_email' | 'chi_zalo' | 'dia_chi_sai' | 'bo_qua' | 'da_xep_hom_nay';
export type LoiMuc = 'khong_tim_thay' | 'khong_con_hieu_luc' | 'da_xu_ly' | 'khong_co_han';

export interface KetQuaMucGuiThu {
  loai: 'cks' | 'dv';
  id: string;
  code: string | null;
  /** `da_xep` = thư vào hàng đợi; `khong_gui` = không xếp (lý do trong `ly_do`); `loi` = mục không hợp lệ. */
  trang_thai: 'da_xep' | 'khong_gui' | 'loi';
  ly_do: LyDoKhongGui | LoiMuc | null;
  /** Số địa chỉ nhận khi `da_xep`. */
  so_nguoi_nhan: number;
}

@Injectable()
export class GuiThuGiaHanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  async guiHangLoat(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof RenewalEmailBody>,
    ctx: RequestContext,
  ) {
    const cong = taoCongGui(this.env);
    const ket_qua: KetQuaMucGuiThu[] = [];
    for (const m of input.muc) {
      // Một savepoint cho mỗi dòng: lỗi bất ngờ ở một dòng không kéo cả lô.
      const kq = await (tx as Db).transaction(async (sp) =>
        this.mot(sp, actor, cong, m, input.loi_nhan, ctx),
      );
      ket_qua.push(kq);
    }
    const dem = (tt: KetQuaMucGuiThu['trang_thai']) =>
      ket_qua.filter((k) => k.trang_thai === tt).length;
    return {
      ket_qua,
      tong: { da_xep: dem('da_xep'), khong_gui: dem('khong_gui'), loi: dem('loi') },
      /** Cổng email tắt: không dòng nào được xếp, kể cả khi dữ liệu hợp lệ. */
      kenh_email_bat: !!cong,
    };
  }

  private async mot(
    tx: DbOrTx,
    actor: UserActor,
    cong: ReturnType<typeof taoCongGui>,
    m: { loai: 'cks' | 'dv'; id: string },
    loiNhan: string | null | undefined,
    ctx: RequestContext,
  ): Promise<KetQuaMucGuiThu> {
    const base = { loai: m.loai, id: m.id, so_nguoi_nhan: 0 };
    const loi = (ly_do: LoiMuc, code: string | null = null): KetQuaMucGuiThu => ({
      ...base,
      code,
      trang_thai: 'loi',
      ly_do,
    });
    const bang = m.loai === 'cks' ? chuKySo : dichVuCoHan;
    const [r] = await tx
      .select()
      .from(bang)
      .where(
        and(
          eq(bang.id, m.id),
          isNull(bang.deletedAt),
          this.scope.khachCondition(
            actor,
            m.loai === 'cks'
              ? sql`crm.chu_ky_so.khach_hang_id`
              : sql`crm.dich_vu_co_han.khach_hang_id`,
          ),
          m.loai === 'dv' ? mangDichVuCoHan(mangCuaActor(actor)) : undefined,
        ),
      )
      .for('update');
    // Ngoài phạm vi và không tồn tại cho cùng một câu trả lời (không lộ khách ngoài phạm vi).
    if (!r) return loi('khong_tim_thay');
    const code = r.code;
    const het =
      m.loai === 'cks'
        ? (r as typeof chuKySo.$inferSelect).trangThaiSd !== 'dang_dung' &&
          (r as typeof chuKySo.$inferSelect).trangThaiSd !== null
        : (r as typeof dichVuCoHan.$inferSelect).trangThai === 'ngung';
    if (het) return loi('khong_con_hieu_luc', code);
    if (r.trangThaiLh === 'da_gia_han' || r.trangThaiLh === 'khong_gia_han') {
      return loi('da_xu_ly', code);
    }
    if (!r.denNgay) return loi('khong_co_han', code);
    const khongGui = (ly_do: LyDoKhongGui): KetQuaMucGuiThu => ({
      ...base,
      code,
      trang_thai: 'khong_gui',
      ly_do,
    });
    if (!cong) return khongGui('kenh_tat');

    const lh = await docNguoiLienHe(tx, r.khachHangId);
    if (!lh) return loi('khong_tim_thay', code);
    const nhan = email_theo_loai_tin(
      lh.nguoi,
      'giaHan',
      bang_kenh(await caiDatChu(tx, 'ZaloKenhKH')),
      lh.khach.email,
    );
    if (nhan.chi_zalo) return khongGui('chi_zalo');
    if (!nhan.den.length) return khongGui('khong_co_email');
    const den = nhan.den.join(',');
    const kiem = cong.kiemNguoiNhan(den);
    if (!kiem.ok) return khongGui(kiem.loi);

    const hn = homNay();
    const tenDv =
      m.loai === 'cks'
        ? `Chữ ký số ${(r as typeof chuKySo.$inferSelect).nhaCungCap ?? ''}`.trim()
        : ((r as typeof dichVuCoHan.$inferSelect).tenDv ?? 'Dịch vụ');
    const congTy = await caiDatChu(tx, 'TenCongTy');
    const thu = dung_thu_gia_han({
      ten_khach: lh.khach.tenDn ?? '',
      ten_dich_vu: tenDv,
      den_ngay: r.denNgay,
      con_lai_ngay: con_lai(r.denNgay, hn),
      loi_nhan: loiNhan ?? null,
      ten_cong_ty: congTy,
    });
    const xep = await xepTin(tx, {
      loai: 'gia_han',
      den,
      soNguoiNhan: kiem.so,
      noiDung: {
        tieu_de: thu.tieu_de,
        ...dung_thu({ ten_cong_ty: congTy, noi_dung: thu.noi_dung }),
      },
      // Một thư cho mỗi kỳ hạn mỗi ngày: bấm hai lần không gửi hai thư.
      khoaTrung: `gia-han-thu:${m.loai}:${r.id}:${r.denNgay}:${hn}`,
      khachHangId: r.khachHangId,
      hetHanLuc: new Date(Date.now() + HAN_GUI_MS),
      createdBy: actor.id,
    });
    if (!xep) return khongGui('da_xep_hom_nay');

    await tx
      .update(bang)
      .set({
        lanNhacCuoi: new Date(),
        kenhNhacCuoi: 'Email',
        ...(r.trangThaiLh === null || r.trangThaiLh === 'chua_lien_he'
          ? { trangThaiLh: 'da_gui_email' }
          : {}),
        ghiChu: noiGhiChu(r.ghiChu, actor.hoTen, `Đã xếp email nhắc gia hạn (${xep.code})`, hn),
        version: r.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(bang.id, r.id));
    await this.audit.record(
      {
        actor,
        action: `${m.loai === 'cks' ? 'chu_ky_so' : 'dich_vu_co_han'}.gui_email`,
        entity: m.loai === 'cks' ? 'crm.chu_ky_so' : 'crm.dich_vu_co_han',
        entityId: r.id,
        // Không ghi địa chỉ email hay nội dung thư vào nhật ký.
        after: { tin_di: xep.code, so_nguoi_nhan: kiem.so },
        ctx,
      },
      tx,
    );
    return { ...base, code, trang_thai: 'da_xep', ly_do: null, so_nguoi_nhan: kiem.so };
  }
}
