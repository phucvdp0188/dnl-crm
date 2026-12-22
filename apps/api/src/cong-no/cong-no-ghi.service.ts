/**
 * Ghi công nợ: ghi nhận thu (`Billing.js:debt_quickPay_`), giảm trừ (`cn_adjust_`), lập phí tháng
 * (`debt_generate_`) và tính lại (`debt_recalc_`), đều có xem trước khi lập, tính lại.
 */
import {
  ENUM_NGHIEP_VU,
  kiem_giam_tru,
  ngay_viet_nam,
  phan_bo_thu,
  tinh_dong_cong_no,
  day_thang,
  ky_lien_quan,
  type Ky,
  type KyThu,
  type TrangThaiCongNo,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { dongBoSauGhiTien } from './rui-ro.service.js';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { KH_COLS, khachTrongPhamVi, notFound, outOfScope, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congNo, khachHang, phanBoThanhToan, thanhToan } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { lapPhiThang, tinhLaiKhach } from './lap-phi.js';
import { KY_THU, ReceivablesService } from './receivables.service.js';

const E = ENUM_NGHIEP_VU;
const KY_THANG = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ phải dạng YYYY-MM');

export const ReceivablePaymentBody = z.strictObject({
  khach_hang_id: z.uuid(),
  cong_no_ids: z
    .array(z.uuid())
    .min(1)
    .max(100)
    .refine((a) => new Set(a).size === a.length, 'Dòng công nợ bị trùng'),
  /** Không gửi thì thu hết phần còn lại của các dòng đã chọn. */
  so_tien: z.number().int().positive().max(999_999_999_999_999).optional(),
  ngay: z.iso.date().optional(),
  hinh_thuc: z.enum(E.HINH_THUC_TT.ma as [string, ...string[]]).optional(),
  ghi_chu: text(1000),
  link_chung_tu: text(1000),
});

export const AdjustBody = z.strictObject({
  loai: z.enum(E.LOAI_GIAM_TRU.ma as [string, ...string[]]).optional(),
  /** Tổng giảm trừ của dòng (ghi đè); 0 = bỏ giảm trừ. */
  so_tien: z.number().int().min(0).max(999_999_999_999_999),
  ly_do: text(1000),
});

export const GenerateBody = z.strictObject({
  ky: KY_THANG,
  khach_hang_id: z.uuid().optional(),
  xem_truoc: z.boolean().default(false),
});

/** Lập nhiều tháng (`Billing.js:debt_generateRange_`): từ tháng, đến tháng (mặc định = `tu`), tối đa 36. */
export const GenerateRangeBody = z.strictObject({
  tu: KY_THANG,
  den: KY_THANG.optional(),
  /** Tính lại các dòng phí định kỳ chưa thu đủ của những tháng đó. */
  tinh_lai: z.boolean().default(false),
  khach_hang_id: z.uuid().optional(),
  xem_truoc: z.boolean().default(false),
});

export const RecalculateBody = z.strictObject({
  khach_hang_id: z.uuid(),
  ky: KY_THU,
  xem_truoc: z.boolean().default(false),
});

@Injectable()
export class CongNoGhiService {
  constructor(
    @Inject(DB) readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly receivables: ReceivablesService,
  ) {}

  /** Khách đích phải trong phạm vi: ngoài phạm vi là 403 (lệnh ghi, như S4a). */
  private async khach(tx: DbOrTx, actor: UserActor, id: string) {
    chiNhanVien(actor);
    const [kh] = await tx
      .select({ id: khachHang.id, code: khachHang.code })
      .from(khachHang)
      .where(and(eq(khachHang.id, id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
    return kh;
  }

  /**
   * Thu một khoản cho một hoặc nhiều dòng của **một** khách. Khóa các dòng `FOR UPDATE` theo id
   * (không deadlock), rồi mới đọc số còn lại, nên hai phiếu đồng thời không thu vượt.
   * Không cần If-Match: thu tiền không ghi đè thay đổi của ai.
   */
  async pay(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ReceivablePaymentBody>,
    ctx: RequestContext,
  ) {
    const kh = await this.khach(tx, actor, input.khach_hang_id);
    const ids = [...input.cong_no_ids].sort();
    const rows = await tx
      .select()
      .from(congNo)
      .where(and(inArray(congNo.id, ids), this.receivables.trongPhamVi(actor)))
      .orderBy(congNo.id)
      .for('update');
    if (rows.length !== ids.length) {
      throw notFound('Không tìm thấy dòng công nợ hoặc bạn không có quyền.');
    }
    if (rows.some((r) => r.luuTru)) {
      throw new ProblemError(
        409,
        'cong_no_luu_tru',
        'Dòng công nợ đã lưu trữ, không ghi nhận thu được.',
      );
    }
    const homNay = ngay_viet_nam();
    const ngay = input.ngay ?? homNay;
    if (rows.some((r) => r.khachHangId !== kh.id)) {
      throw new ProblemError(
        400,
        'khac_khach_hang',
        'Chỉ thanh toán gộp các dòng công nợ của khách hàng đã chọn.',
      );
    }
    const dong = rows.map((r) => ({
      id: r.id,
      khach_hang_id: r.khachHangId,
      ky: r.ky as KyThu,
      han_tt: r.hanTt,
      con_lai: Number(r.conLai),
      trang_thai: r.trangThai as TrangThaiCongNo,
    }));
    const pb = phan_bo_thu(dong, input.so_tien ?? null, { ngay_thu: ngay, hom_nay: homNay });

    const theoId = new Map(rows.map((r) => [r.id, r]));
    const [phieu] = await tx
      .insert(thanhToan)
      .values({
        code: await nextCode(tx, 'fin.thanh_toan'),
        loai: 'thu',
        khachHangId: kh.id,
        ngayTt: ngay,
        soTien: String(pb.so_tien),
        hinhThuc: input.hinh_thuc ?? 'chuyen_khoan',
        nguoiThu: actor.id,
        doiTuong: 'khach_hang',
        maDoiTuong: kh.code,
        linkChungTu: input.link_chung_tu ?? null,
        ghiChu:
          input.ghi_chu ||
          `Thu công nợ ${pb.phan_bo.map((p) => theoId.get(p.cong_no_id)!.code).join(', ')}`,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await tx.insert(phanBoThanhToan).values(
      pb.phan_bo.map((p, i) => ({
        thanhToanId: phieu!.id,
        stt: i + 1,
        congNoCode: theoId.get(p.cong_no_id)!.code,
        congNoId: p.cong_no_id,
        soTien: String(p.so_tien),
      })),
    );
    await this.audit.record(
      {
        actor,
        action: 'thanh_toan.thu_cong_no',
        entity: 'fin.thanh_toan',
        entityId: phieu!.id,
        after: { ...phieu, phan_bo: pb.phan_bo },
        ctx,
      },
      tx,
    );
    const capNhat = await capNhatDaThu(
      tx,
      pb.phan_bo.map((p) => theoId.get(p.cong_no_id)!),
      actor.id,
    );
    // `Finance.js:rr_touchFlush_`: đồng bộ hồ sơ rủi ro của khách trong cùng giao dịch (chỉ khi cấu hình rủi ro bật).
    await dongBoSauGhiTien(tx, this.audit, actor, kh.id, ctx);
    return {
      phieu: {
        id: phieu!.id,
        code: phieu!.code,
        khach_hang_id: kh.id,
        ngay_tt: phieu!.ngayTt,
        so_tien: Number(phieu!.soTien),
        hinh_thuc: phieu!.hinhThuc,
        ghi_chu: phieu!.ghiChu,
        link_chung_tu: phieu!.linkChungTu,
        phan_bo: pb.phan_bo.map((p) => ({
          cong_no_id: p.cong_no_id,
          code: theoId.get(p.cong_no_id)!.code,
          so_tien: p.so_tien,
        })),
      },
      cong_no: await this.receivables.views(tx, actor, capNhat),
    };
  }

  /** `cn_adjust_`: ghi đè tổng giảm trừ của dòng. Quyền `CN_GIAMTRU` (Q13). */
  async adjust(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof AdjustBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.receivables.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    const kq = kiem_giam_tru({
      tong_tien: Number(cur.tongTien),
      da_thu: Number(cur.daThu),
      trang_thai: cur.trangThai as TrangThaiCongNo,
      so_tien: input.so_tien,
      loai: input.loai ?? null,
      ly_do: input.ly_do ?? null,
      co_quyen: can(actor, 'CN_GIAMTRU'),
    });
    const [row] = await tx
      .update(congNo)
      .set({
        giamTru: String(kq.giam_tru),
        loaiGiamTru: kq.loai_giam_tru,
        lyDoGiamTru: kq.ly_do_giam_tru || null,
        giamTruBoi: kq.giam_tru ? actor.id : null,
        giamTruLuc: kq.giam_tru ? new Date() : null,
        trangThai: kq.trang_thai,
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(congNo.id, id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'cong_no.giam_tru',
        entity: 'fin.cong_no',
        entityId: id,
        before: { giam_tru: cur.giamTru, loai: cur.loaiGiamTru, ly_do: cur.lyDoGiamTru },
        after: { giam_tru: kq.giam_tru, loai: kq.loai_giam_tru, ly_do: kq.ly_do_giam_tru },
        ctx,
      },
      tx,
    );
    await dongBoSauGhiTien(tx, this.audit, actor, row!.khachHangId, ctx);
    return this.receivables.detail(tx, actor, row!);
  }

  /**
   * Khách được lập phí: một khách (phải trong phạm vi) hoặc mọi khách trong phạm vi của người gọi
   * (Admin: mọi khách). `null` = không giới hạn.
   */
  private async khachDuocLap(tx: DbOrTx, actor: UserActor, khachHangId?: string) {
    if (khachHangId) return [(await this.khach(tx, actor, khachHangId)).id];
    chiNhanVien(actor);
    if (actor.phamVi === 'tat_ca') return null;
    const rows = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(and(isNull(khachHang.deletedAt), this.scope.customerCondition(actor, KH_COLS)));
    return rows.map((r) => r.id);
  }

  async generate(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof GenerateBody>,
    ctx: RequestContext,
  ) {
    return lapPhiThang(tx, this.audit, actor, {
      thang: input.ky as Ky,
      khachIds: await this.khachDuocLap(tx, actor, input.khach_hang_id),
      xemTruoc: input.xem_truoc,
      ctx,
    });
  }

  async generateRange(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof GenerateRangeBody>,
    ctx: RequestContext,
  ) {
    return this.lapNhieuThang(
      tx,
      actor,
      input,
      await this.khachDuocLap(tx, actor, input.khach_hang_id),
      ctx,
    );
  }

  /**
   * `debt_generateRange_`: lập lần lượt từng tháng trong **một** transaction (lỗi giữa chừng không để lại
   * nửa chừng). Chạy lại không tạo thêm dòng. `tinh_lai`: sau khi lập, tính lại các dòng phí định kỳ chưa
   * thu đủ của khách trong kỳ các tháng đó (đúng như hệ cũ).
   */
  private async lapNhieuThang(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof GenerateRangeBody>,
    khachIds: readonly string[] | null,
    ctx: RequestContext,
  ) {
    const cacThang = day_thang(input.tu, input.den ?? input.tu, ngay_viet_nam().slice(0, 7));
    const thang = [];
    for (const t of cacThang) {
      thang.push(
        await lapPhiThang(tx, this.audit, actor, {
          thang: t,
          khachIds,
          xemTruoc: input.xem_truoc,
          ctx,
        }),
      );
    }
    let tinhLai = 0;
    const dongTinhLai: { khach_hang_id: string; ky: string; so_dong_doi: number }[] = [];
    if (input.tinh_lai) {
      for (const t of cacThang) {
        const kys = ky_lien_quan(t);
        const khs = await tx
          .selectDistinct({ id: congNo.khachHangId })
          .from(congNo)
          .where(
            and(
              this.receivables.trongPhamVi(actor),
              eq(congNo.nguon, 'phi_dinh_ky'),
              eq(congNo.luuTru, false),
              inArray(congNo.ky, kys),
              sql`${congNo.trangThai} <> 'da_thu'`,
              khachIds ? inArray(congNo.khachHangId, [...khachIds]) : undefined,
            ),
          )
          .orderBy(congNo.khachHangId);
        for (const k of khs) {
          const r = await tinhLaiKhach(tx, this.audit, actor, {
            khachHangId: k.id,
            ky: t as KyThu,
            xemTruoc: input.xem_truoc,
            ctx,
          });
          tinhLai += r.so_dong_doi;
          if (r.so_dong_doi) {
            dongTinhLai.push({ khach_hang_id: k.id, ky: t, so_dong_doi: r.so_dong_doi });
          }
        }
      }
    }
    return {
      tu: cacThang[0]!,
      den: cacThang[cacThang.length - 1]!,
      xem_truoc: input.xem_truoc,
      thang: thang.map((k) => ({ ky: k.ky, so_dong: k.so_dong, tong_tien: k.tong_tien })),
      so_dong: thang.reduce((a, k) => a + k.so_dong, 0),
      tong_tien: thang.reduce((a, k) => a + k.tong_tien, 0),
      chi_tiet: thang,
      tinh_lai: { so_dong_doi: tinhLai, dong: dongTinhLai },
    };
  }

  async recalculate(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof RecalculateBody>,
    ctx: RequestContext,
  ) {
    await this.khach(tx, actor, input.khach_hang_id);
    return tinhLaiKhach(tx, this.audit, actor, {
      khachHangId: input.khach_hang_id,
      ky: input.ky as KyThu,
      xemTruoc: input.xem_truoc,
      ctx,
    });
  }
}

/**
 * Tính lại `da_thu` = `da_thu_khi_lap` + tổng phân bổ của phiếu thu còn hiệu lực, rồi trạng thái
 * (`Billing.js:cn_tinh_`). Dòng phải đã bị khóa trong transaction.
 */
export async function capNhatDaThu(
  tx: DbOrTx,
  rows: readonly (typeof congNo.$inferSelect)[],
  nguoi: string | null,
) {
  const ids = rows.map((r) => r.id);
  const tong = new Map(
    (
      await tx
        .select({
          id: phanBoThanhToan.congNoId,
          tong: sql<string>`coalesce(sum(${phanBoThanhToan.soTien}), 0)`,
        })
        .from(phanBoThanhToan)
        .innerJoin(thanhToan, eq(thanhToan.id, phanBoThanhToan.thanhToanId))
        .where(
          and(
            inArray(phanBoThanhToan.congNoId, ids),
            isNull(thanhToan.deletedAt),
            eq(thanhToan.loai, 'thu'),
          ),
        )
        .groupBy(phanBoThanhToan.congNoId)
    ).map((r) => [r.id, Number(r.tong)]),
  );
  const out: (typeof congNo.$inferSelect)[] = [];
  for (const r of rows) {
    const tinh = tinh_dong_cong_no({
      tong_tien: Number(r.tongTien),
      da_thu: Number(r.daThuKhiLap) + (tong.get(r.id) ?? 0),
      giam_tru: Number(r.giamTru),
    });
    const [moi] = await tx
      .update(congNo)
      .set({
        daThu: String(tinh.da_thu),
        trangThai: r.trangThai === 'cho_so_lieu' ? 'cho_so_lieu' : tinh.trang_thai,
        version: r.version + 1,
        updatedAt: new Date(),
        updatedBy: nguoi,
      })
      .where(eq(congNo.id, r.id))
      .returning();
    out.push(moi!);
  }
  return out;
}
