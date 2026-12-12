/**
 * Danh sách nhắc gia hạn (gom chữ ký số đang dùng và dịch vụ chưa ngừng) và ghi nhận liên hệ khách (S18).
 * Viết lại `Sales.js:gh_items_`, `gh_list_`, `gh_mark_`. Không gửi email hay Zalo: chỉ ghi nhận nhân viên đã
 * liên hệ (gửi thư nhắc hạn chờ lát b của S16). Đọc cần `GH_XEM`, ghi nhận liên hệ cần thêm `TK_SUA`.
 */
import {
  con_lai,
  ENUM_NGHIEP_VU,
  khong_gia_han_keo_theo,
  nhom_han,
  thong_ke_nhac,
  trong_danh_sach_nhac,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { iso, mangCuaActor, notFound, text } from '../common/chung.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { chuKySo, dichVuCoHan } from '../db/schema/index.js';
import { mangDichVuCoHan } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { homNay, khachTheoId, noiGhiChu, KenhNhac } from './chung.js';
import { dongViecNhac } from './viec-nhac.js';

const E = ENUM_NGHIEP_VU;
const TOI_DA_QUET = 5000;

export const RenewalsQuery = z.object({
  /** Còn tối đa số ngày này (mặc định 60). */
  days: z.coerce.number().int().min(0).max(3650).default(60),
  /** Chỉ mục đã hết hạn (tới 365 ngày). */
  chi_het: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  bo_het: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  /** Một trạng thái liên hệ, hoặc `chua` = chưa xử lý xong (khác đã gia hạn, không gia hạn). */
  trang_thai_lh: z.enum(['chua', ...E.TT_LH.ma] as [string, ...string[]]).optional(),
  loai: z.enum(['cks', 'dv']).optional(),
  nv: z.uuid().optional(),
  nha_cung_cap: z.string().trim().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** Vị trí bắt đầu (danh sách gom và sắp theo số ngày còn lại nên không dùng mã làm cursor). */
  cursor: z.coerce.number().int().min(0).max(100_000).optional(),
});

export const ContactBody = z
  .strictObject({
    trang_thai_lh: z.enum(E.TT_LH.ma as [string, ...string[]]).optional(),
    kenh: KenhNhac.optional(),
    ghi_chu: text(500),
  })
  .refine((b) => b.trang_thai_lh || b.kenh || b.ghi_chu, 'Gửi trạng thái, kênh hoặc ghi chú.');

@Injectable()
export class NhacGiaHanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: UserActor, query: z.infer<typeof RenewalsQuery>) {
    const hn = homNay();
    const xa = query.chi_het ? 0 : query.days;
    const tu = query.chi_het ? 365 : 60;
    const cua_so = (col: ReturnType<typeof sql>) =>
      sql`${col} is not null and ${col} <= ${hn}::date + ${xa}::int and ${col} >= ${hn}::date - ${tu}::int`;
    const cks =
      query.loai === 'dv'
        ? []
        : await this.db
            .select()
            .from(chuKySo)
            .where(
              and(
                isNull(chuKySo.deletedAt),
                this.scope.khachCondition(actor, sql`crm.chu_ky_so.khach_hang_id`),
                or(isNull(chuKySo.trangThaiSd), eq(chuKySo.trangThaiSd, 'dang_dung')),
                cua_so(sql`crm.chu_ky_so.den_ngay`),
              ),
            )
            .limit(TOI_DA_QUET);
    const dv =
      query.loai === 'cks'
        ? []
        : await this.db
            .select()
            .from(dichVuCoHan)
            .where(
              and(
                isNull(dichVuCoHan.deletedAt),
                this.scope.khachCondition(actor, sql`crm.dich_vu_co_han.khach_hang_id`),
                mangDichVuCoHan(mangCuaActor(actor)),
                or(isNull(dichVuCoHan.trangThai), sql`${dichVuCoHan.trangThai} <> 'ngung'`),
                cua_so(sql`crm.dich_vu_co_han.den_ngay`),
              ),
            )
            .limit(TOI_DA_QUET);
    const khach = await khachTheoId(this.db, [
      ...cks.map((r) => r.khachHangId),
      ...dv.map((r) => r.khachHangId),
    ]);
    const tenNv = new Map<string, string>();
    const nvIds = [
      ...new Set([...khach.values()].map((k) => k.nv_phu_trach).filter((x): x is string => !!x)),
    ];
    if (nvIds.length) {
      const nv = await this.db.execute<{ id: string; ho_ten: string | null }>(
        sql`select id, ho_ten from sys.users where id in (${sql.join(
          nvIds.map((i) => sql`${i}::uuid`),
          sql`, `,
        )})`,
      );
      for (const u of nv.rows) tenNv.set(u.id, u.ho_ten ?? '');
    }

    const muc = [
      ...cks.map((r) => ({ loai: 'cks' as const, r })),
      ...dv.map((r) => ({ loai: 'dv' as const, r })),
    ].map(({ loai, r }) => {
      const k = khach.get(r.khachHangId);
      const left = con_lai(r.denNgay!, hn);
      return {
        ref: `${loai}:${r.id}`,
        loai,
        id: r.id,
        code: r.code,
        version: r.version,
        khach_hang_id: r.khachHangId,
        khach_hang_code: k?.code ?? null,
        ten_khach_hang: k?.ten_dn ?? null,
        mst: k?.mst ?? null,
        sdt: k?.sdt ?? null,
        email: k?.email ?? null,
        nguoi_lien_he: k?.nguoi_dai_dien ?? null,
        nv_phu_trach: k?.nv_phu_trach ?? null,
        ten_nv_phu_trach: k?.nv_phu_trach ? (tenNv.get(k.nv_phu_trach) ?? null) : null,
        ten_dv:
          loai === 'cks'
            ? `Chữ ký số ${r.nhaCungCap ?? ''}${(r as typeof chuKySo.$inferSelect).goiNam ? ` ${E.GOI_CKS.nhan_cua_ma[(r as typeof chuKySo.$inferSelect).goiNam!] ?? ''}` : ''}`.trim()
            : ((r as typeof dichVuCoHan.$inferSelect).tenDv ?? null),
        ma_dv: loai === 'dv' ? (r as typeof dichVuCoHan.$inferSelect).maDv : null,
        nha_cung_cap: r.nhaCungCap,
        so_serial: r.soSerial,
        tu_ngay: r.tuNgay,
        den_ngay: r.denNgay!,
        con_lai: left,
        nhom_han: nhom_han(left),
        trang_thai_lh: r.trangThaiLh ?? 'chua_lien_he',
        lan_nhac_cuoi: iso(r.lanNhacCuoi),
        kenh_nhac_cuoi: r.kenhNhacCuoi,
        don_hang_id: r.donHangId,
        ghi_chu: r.ghiChu,
      };
    });
    const q = query.q?.toLowerCase();
    const ds = muc
      .filter((m) =>
        trong_danh_sach_nhac(
          { ref: m.ref, loai: m.loai, con_lai: m.con_lai, trang_thai_lh: m.trang_thai_lh },
          {
            days: query.days,
            chi_het: query.chi_het,
            bo_het: query.bo_het,
            trang_thai_lh: query.trang_thai_lh,
            loai: query.loai,
          },
        ),
      )
      .filter((m) => !query.nv || m.nv_phu_trach === query.nv)
      .filter((m) => !query.nha_cung_cap || m.nha_cung_cap === query.nha_cung_cap)
      .filter(
        (m) =>
          !q ||
          [
            m.khach_hang_code,
            m.ten_khach_hang,
            m.mst,
            m.sdt,
            m.email,
            m.nguoi_lien_he,
            m.so_serial,
            m.ten_dv,
          ]
            .join(' ')
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => a.con_lai - b.con_lai || a.code.localeCompare(b.code));
    const bat_dau = query.cursor ?? 0;
    const rows = ds.slice(bat_dau, bat_dau + query.limit);
    return {
      tong: ds.length,
      thong_ke: thong_ke_nhac(ds),
      rows,
      next_cursor: bat_dau + query.limit < ds.length ? bat_dau + query.limit : null,
    };
  }

  /** `gh_mark_`. `loai` quyết bảng; chỉ nhận bản ghi trong phạm vi. */
  async lienHe(
    tx: DbOrTx,
    actor: UserActor,
    loai: 'cks' | 'dv',
    id: string,
    version: number,
    input: z.infer<typeof ContactBody>,
    ctx: RequestContext,
  ) {
    const hn = homNay();
    const bang = loai === 'cks' ? chuKySo : dichVuCoHan;
    const [cu] = await tx
      .select()
      .from(bang)
      .where(
        and(
          eq(bang.id, id),
          isNull(bang.deletedAt),
          this.scope.khachCondition(
            actor,
            loai === 'cks'
              ? sql`crm.chu_ky_so.khach_hang_id`
              : sql`crm.dich_vu_co_han.khach_hang_id`,
          ),
          loai === 'dv' ? mangDichVuCoHan(mangCuaActor(actor)) : undefined,
        ),
      )
      .for('update');
    if (!cu) throw notFound('Không tìm thấy mục gia hạn hoặc bạn không có quyền với khách này.');
    if (cu.version !== version) throw versionConflict();
    if (loai === 'cks' && (cu as typeof chuKySo.$inferSelect).trangThaiSd === 'da_thay_the') {
      throw new ProblemError(409, 'da_thay_the', 'Chữ ký số này đã được thay bằng bản khác.');
    }
    const kenh = input.kenh ?? null;
    const patch: Record<string, unknown> = {
      ...(input.trang_thai_lh ? { trangThaiLh: input.trang_thai_lh } : {}),
      ...(kenh ? { lanNhacCuoi: new Date(), kenhNhacCuoi: kenh } : {}),
      ...(input.ghi_chu ? { ghiChu: noiGhiChu(cu.ghiChu, actor.hoTen, input.ghi_chu, hn) } : {}),
    };
    if (input.trang_thai_lh === 'khong_gia_han') {
      const keo = khong_gia_han_keo_theo(loai);
      if ('trang_thai' in keo) patch.trangThai = keo.trang_thai;
      else {
        patch.trangThaiSd = keo.trang_thai_sd;
        patch.ngayNgung = hn;
        patch.lyDoNgung = `Khách không gia hạn${input.ghi_chu ? `: ${input.ghi_chu.slice(0, 150)}` : ''}`;
      }
    }
    await tx
      .update(bang)
      .set({ ...patch, version: cu.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(bang.id, id));
    if (input.trang_thai_lh === 'da_gia_han' || input.trang_thai_lh === 'khong_gia_han') {
      await dongViecNhac(
        tx,
        loai === 'cks' ? 'CKS' : 'GH',
        cu.code,
        input.trang_thai_lh === 'da_gia_han' ? 'hoan_thanh' : 'huy',
        `Đóng: ${input.trang_thai_lh === 'da_gia_han' ? 'khách đã gia hạn' : 'khách không gia hạn'} (${actor.hoTen}, ${hn})`,
        hn,
      );
    }
    await this.audit.record(
      {
        actor,
        action: `${loai === 'cks' ? 'chu_ky_so' : 'dich_vu_co_han'}.lien_he`,
        entity: loai === 'cks' ? 'crm.chu_ky_so' : 'crm.dich_vu_co_han',
        entityId: id,
        before: { trang_thai_lh: cu.trangThaiLh },
        after: {
          trang_thai_lh: input.trang_thai_lh ?? cu.trangThaiLh,
          kenh,
          ghi_chu: input.ghi_chu ?? null,
        },
        ctx,
      },
      tx,
    );
    return { id, loai, version: cu.version + 1 };
  }
}
