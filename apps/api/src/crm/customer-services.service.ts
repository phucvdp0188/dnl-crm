/**
 * Dịch vụ của khách (`crm.kh_dich_vu`): thêm và sửa. Không xóa: kết thúc bằng ngày và trạng thái.
 * Sửa dịch vụ cần `KH_SUA`; mức phí riêng, giảm giá, kỳ thu cần thêm `KH_PHI` (S35).
 * Đổi giá không tính lại công nợ đã lập: kỳ lập sau mới dùng giá mới (`cong-no/lap-phi.ts`).
 */
import { doc_giam_gia_quy, ENUM_NGHIEP_VU, ngay_viet_nam, thuoc_mang } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import {
  daGui,
  danhMucDichVu,
  invalid,
  mangCuaActor,
  maEnum,
  ngay,
  notFound,
  outOfScope,
  so,
  text,
  tienVnd,
} from '../common/chung.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { khDichVu } from '../db/schema/index.js';
import { kichHoatKhach } from '../sales/don-hang-ghi.js';
import { CustomersService } from './customers.service.js';

const E = ENUM_NGHIEP_VU;

const truong = {
  muc_phi_rieng: tienVnd,
  /** "5%" mỗi quý hoặc số tiền mỗi quý (`KH_DichVu.GiamGia`). */
  giam_gia: text(50),
  ky_thu_phi: maEnum(E.KY_THU_KH.ma),
  tu_ngay: ngay,
  den_ngay: ngay,
  trang_thai: maEnum(E.TT_DV.ma),
  han_thu_ngay: z.number().int().min(1).max(31).nullable().optional(),
  ghi_chu: text(2000),
};

export const ServiceCreateBody = z.strictObject({
  ma_dv: z.string().trim().min(1).max(100),
  ...truong,
});
export const ServiceUpdateBody = z.strictObject(truong);
type ServiceInput = z.infer<typeof ServiceUpdateBody>;

/** Trường quyết định số tiền phải thu. */
const TRUONG_GIA = ['muc_phi_rieng', 'giam_gia', 'ky_thu_phi'] as const;

const COT = {
  muc_phi_rieng: 'mucPhiRieng',
  giam_gia: 'giamGia',
  ky_thu_phi: 'kyThuPhi',
  tu_ngay: 'tuNgay',
  den_ngay: 'denNgay',
  trang_thai: 'trangThai',
  han_thu_ngay: 'hanThuNgay',
  ghi_chu: 'ghiChu',
} as const satisfies Record<keyof ServiceInput, keyof typeof khDichVu.$inferInsert>;

function toColumns(input: ServiceInput): Partial<typeof khDichVu.$inferInsert> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(daGui(input))) {
    out[COT[k as keyof ServiceInput]] = k === 'muc_phi_rieng' && v !== null ? String(v) : v;
  }
  return out;
}

export function toKhDichVu(r: typeof khDichVu.$inferSelect, tenDv: string) {
  return {
    id: r.id,
    code: r.code,
    version: r.version,
    ma_dv: r.maDv,
    ten_dv: tenDv,
    muc_phi_rieng: so(r.mucPhiRieng),
    tu_ngay: r.tuNgay,
    den_ngay: r.denNgay,
    trang_thai: r.trangThai,
    ky_thu_phi: r.kyThuPhi,
    giam_gia: r.giamGia,
    han_thu_ngay: r.hanThuNgay,
    ghi_chu: r.ghiChu,
  };
}

const coGiaRieng = (r: typeof khDichVu.$inferSelect) =>
  r.mucPhiRieng !== null || !!r.giamGia || r.kyThuPhi !== null;

const canKhPhi = (detail: string) => new ProblemError(403, 'can_kh_phi', detail);

function kiemGiaTri(input: ServiceInput, tu: string | null, den: string | null) {
  if (input.giam_gia) {
    const g = doc_giam_gia_quy(input.giam_gia);
    if (!g || (g.loai === 'phan_tram' && (g.gia_tri < 0 || g.gia_tri > 10_000))) {
      throw invalid('Giảm giá ghi dạng "5%" (tối đa 100%) hoặc số tiền mỗi quý.');
    }
  }
  if (tu && den && den < tu) throw invalid('Ngày kết thúc phải từ ngày bắt đầu trở đi.');
}

@Injectable()
export class CustomerServicesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly customers: CustomersService,
  ) {}

  /** Mảng nghiệp vụ như hồ sơ 360: nhân viên mảng riêng chỉ thấy và sửa dịch vụ mảng mình. */
  private async danhMuc(tx: DbOrTx, actor: UserActor, maDv: string) {
    const dv = (await danhMucDichVu(tx, [maDv])).get(maDv);
    return { dv, trongMang: thuoc_mang(mangCuaActor(actor), 'NhomDV', dv?.nhom ?? null) };
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    khachHangId: string,
    raw: z.infer<typeof ServiceCreateBody>,
    ctx: RequestContext,
  ) {
    const { ma_dv, ...input } = raw;
    // Khóa dòng khách: hai lệnh thêm cùng lúc không qua mặt được kiểm giá riêng bên dưới.
    const kh = await this.customers.find(actor, khachHangId, tx, true);
    const { dv, trongMang } = await this.danhMuc(tx, actor, ma_dv);
    if (!dv) throw invalid(`Không có dịch vụ mã ${ma_dv} trong danh mục.`);
    if (!trongMang) throw outOfScope('Dịch vụ này thuộc mảng khác.');
    if (!can(actor, 'KH_PHI')) {
      if (TRUONG_GIA.some((k) => input[k] !== undefined && input[k] !== null)) {
        throw canKhPhi('Bạn không có quyền đặt mức phí, giảm giá hoặc kỳ thu.');
      }
      const cu = await tx
        .select()
        .from(khDichVu)
        .where(
          and(
            eq(khDichVu.khachHangId, kh.id),
            eq(khDichVu.maDv, ma_dv),
            isNull(khDichVu.deletedAt),
          ),
        );
      if (cu.some(coGiaRieng)) {
        throw canKhPhi('Khách đang có giá riêng cho dịch vụ này; nhờ người có quyền sửa phí thêm.');
      }
    }
    kiemGiaTri(input, input.tu_ngay ?? null, input.den_ngay ?? null);
    const [row] = await tx
      .insert(khDichVu)
      .values({
        ...toColumns(input),
        trangThai: input.trang_thai ?? 'dang_dung',
        code: await nextCode(tx, 'crm.kh_dich_vu'),
        khachHangId: kh.id,
        maDv: ma_dv,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'kh_dich_vu.tao',
        entity: 'crm.kh_dich_vu',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    await kichHoatKhach(tx, this.audit, actor, kh.id, `thêm dịch vụ ${ma_dv}`, ctx);
    return toKhDichVu(row!, dv.ten ?? ma_dv);
  }

  async update(
    actor: UserActor,
    khachHangId: string,
    id: string,
    version: number,
    input: ServiceInput,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const kh = await this.customers.find(actor, khachHangId, tx, true);
      const [cur] = await tx
        .select()
        .from(khDichVu)
        .where(
          and(eq(khDichVu.id, id), eq(khDichVu.khachHangId, kh.id), isNull(khDichVu.deletedAt)),
        )
        .for('update');
      const khongThay = notFound('Không tìm thấy dịch vụ của khách hoặc bạn không có quyền.');
      if (!cur) throw khongThay;
      const { dv, trongMang } = await this.danhMuc(tx, actor, cur.maDv);
      if (!trongMang) throw khongThay;
      if (cur.version !== version) throw versionConflict();
      if (!can(actor, 'KH_PHI')) {
        if (TRUONG_GIA.some((k) => input[k] !== undefined)) {
          throw canKhPhi('Bạn không có quyền sửa mức phí, giảm giá hoặc kỳ thu.');
        }
        const doiHieuLuc =
          (input.trang_thai !== undefined && input.trang_thai !== cur.trangThai) ||
          (input.tu_ngay !== undefined && input.tu_ngay !== cur.tuNgay) ||
          (input.den_ngay !== undefined && input.den_ngay !== cur.denNgay);
        if (doiHieuLuc) {
          // Lập phí lấy dòng còn hiệu lực có mã nhỏ nhất của cùng dịch vụ, nên bật, tắt hay dời
          // ngày một dòng có thể đổi dòng giá đang được tính.
          const khac = await tx
            .select()
            .from(khDichVu)
            .where(
              and(
                eq(khDichVu.khachHangId, kh.id),
                eq(khDichVu.maDv, cur.maDv),
                ne(khDichVu.id, cur.id),
                isNull(khDichVu.deletedAt),
              ),
            );
          if (khac.length && [cur, ...khac].some(coGiaRieng)) {
            throw canKhPhi(
              'Khách có nhiều dòng cho dịch vụ này và có giá riêng; nhờ người có quyền sửa phí đổi.',
            );
          }
          // Mở lại dòng đã hết là dùng lại giá cũ của dòng đó.
          const daHet =
            cur.trangThai === 'ket_thuc' || (!!cur.denNgay && cur.denNgay < ngay_viet_nam());
          if (daHet && input.trang_thai !== 'ket_thuc' && coGiaRieng(cur)) {
            throw canKhPhi('Dịch vụ đã kết thúc có giá riêng; nhờ người có quyền sửa phí mở lại.');
          }
        }
      }
      kiemGiaTri(
        input,
        input.tu_ngay !== undefined ? input.tu_ngay : cur.tuNgay,
        input.den_ngay !== undefined ? input.den_ngay : cur.denNgay,
      );
      const [row] = await tx
        .update(khDichVu)
        .set({
          ...toColumns(input),
          version: cur.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(khDichVu.id, cur.id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'kh_dich_vu.sua',
          entity: 'crm.kh_dich_vu',
          entityId: id,
          before: cur,
          after: row,
          ctx,
        },
        tx,
      );
      return toKhDichVu(row!, dv?.ten ?? row!.maDv);
    });
  }
}
