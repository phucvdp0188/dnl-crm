/**
 * Nhập nợ cũ (`Billing.js:debt_oldAnalyze_`, `debt_oldCommit_`): phân tích rồi ghi các dòng `moi`.
 * Web đọc Excel/dán rồi gửi `rows[]`; API không đọc file. Chỉ khách trong phạm vi được khớp (khách ngoài
 * phạm vi báo như chưa có, không lộ tồn tại). Khóa chống trùng `khách + kỳ + tổng tiền` (cũng là unique index
 * một phần `cong_no_no_cu_uq`), nên nhập hai lần hay hai người nhập cùng lúc không nhân đôi.
 */
import {
  khoa_no_cu,
  loai_ky,
  ngay_dau_ky,
  ngay_viet_nam,
  phan_tich_no_cu,
  TOI_DA_DONG_NO_CU,
  trang_thai_cong_no,
  type DongNoCuKetQua,
  type KetQuaNoCu,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { KH_COLS, khoaGhi, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congNo, khachHang } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';

const cell = z.union([z.string().max(300), z.number(), z.null()]).optional();

export const ImportOldBody = z.strictObject({
  rows: z
    .array(
      z.strictObject({
        ten_khach: cell,
        mst: cell,
        ma_khach: cell,
        ky: cell,
        so_tien: cell,
        da_thu: cell,
        dien_giai: cell,
        han_tt: cell,
      }),
    )
    .min(1)
    .max(TOI_DA_DONG_NO_CU),
  ky_mac_dinh: cell,
  han_tt: cell,
  dien_giai: text(300),
  /** Chỉ ghi các dòng này (theo `stt`); bỏ trống: mọi dòng `moi`. */
  chon: z.array(z.number().int().min(1).max(TOI_DA_DONG_NO_CU)).max(TOI_DA_DONG_NO_CU).optional(),
  xem_truoc: z.boolean().default(false),
});

@Injectable()
export class NoCuService {
  constructor(
    @Inject(DB) readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private async phanTich(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ImportOldBody>,
  ): Promise<KetQuaNoCu> {
    chiNhanVien(actor);
    const khach = await tx
      .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn, mst: khachHang.mst })
      .from(khachHang)
      .where(and(isNull(khachHang.deletedAt), this.scope.customerCondition(actor, KH_COLS)));
    const co = await tx
      .select({ khach: congNo.khachHangId, ky: congNo.ky, tong: congNo.tongTien })
      .from(congNo)
      .where(and(eq(congNo.nguon, 'no_cu'), isNull(congNo.deletedAt)));
    return phan_tich_no_cu({
      dong: input.rows.map((r) => ({
        ten_khach: r.ten_khach,
        mst: r.mst,
        ma_khach: r.ma_khach,
        ky: r.ky,
        so_tien: r.so_tien,
        da_thu: r.da_thu,
        dien_giai: r.dien_giai,
        han_tt: r.han_tt,
      })),
      khach,
      da_co: new Set(co.map((c) => khoa_no_cu(c.khach, c.ky, Number(c.tong)))),
      ky_mac_dinh: input.ky_mac_dinh,
      han_tt_mac_dinh: input.han_tt == null ? null : String(input.han_tt),
      dien_giai_mac_dinh: input.dien_giai ?? null,
      hom_nay: ngay_viet_nam(),
    });
  }

  async nhap(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ImportOldBody>,
    ctx: RequestContext,
  ) {
    if (!input.xem_truoc) await khoaGhi(tx, 'cong_no.lap');
    const kq = await this.phanTich(tx, actor, input);
    if (input.xem_truoc) return { xem_truoc: true as const, ...kq, da_ghi: 0, ma: [] as string[] };

    const chon = input.chon ? new Set(input.chon) : null;
    const ghi = kq.dong.filter((d) => d.trang_thai === 'moi' && (!chon || chon.has(d.stt)));
    if (!ghi.length) {
      throw new ProblemError(409, 'khong_co_dong_moi', 'Không có dòng nợ cũ nào để nhập.');
    }
    const ma: string[] = [];
    let tong = 0;
    for (const d of ghi) {
      const ky = d.ky!;
      const tien = d.so_tien!;
      const [row] = await tx
        .insert(congNo)
        .values({
          code: await nextCode(tx, 'fin.cong_no'),
          khachHangId: d.khach_hang_id!,
          nguon: 'no_cu',
          maDv: null,
          ky,
          loaiKy: loai_ky(ky)!,
          ngayDauKy: ngay_dau_ky(ky),
          donGia: String(tien),
          soTien: String(tien),
          tongTien: String(tien),
          daThuKhiLap: String(d.da_thu),
          daThu: String(d.da_thu),
          hanTt: d.han_tt,
          trangThai: trang_thai_cong_no(tien, d.da_thu),
          dienGiai: d.dien_giai,
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .onConflictDoNothing()
        .returning({ code: congNo.code });
      // Người khác vừa nhập đúng dòng này: không nhân đôi, báo như đã có.
      if (!row) continue;
      ma.push(row.code);
      tong += tien - d.da_thu;
    }
    await this.audit.record(
      {
        actor,
        action: 'cong_no.nhap_no_cu',
        entity: 'fin.cong_no',
        entityId: null,
        after: { so_dong: ma.length, tong_con_lai: tong },
        ctx,
      },
      tx,
    );
    return { xem_truoc: false as const, ...kq, da_ghi: ma.length, ma };
  }
}

export type DongNoCuApi = DongNoCuKetQua;
