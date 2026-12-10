/**
 * Khóa sổ nhập liệu PMKT theo (khách, tháng), viết lại `BangViec.js:pm_view_` (một tháng), `pm_lock_`,
 * `pm_unlock_`. Quy tắc ở `@dnl/domain` `khoa-so.ts`. Khóa và sửa việc nhập liệu dùng chung advisory lock
 * `khoa_so.<khách>|<tháng>` (`DuyetViecService.kiemChuaKhoa`).
 */
import { randomUUID } from 'node:crypto';
import {
  chon_viec_nhap_lieu,
  kiem_khoa_so,
  ky_nhap_lieu_mac_dinh,
  LoiNghiepVu,
  mo_khoa_so,
  ngay_viet_nam,
  o_thang_nhap_lieu,
  type BanGhiKhoa,
  type MucLichSuDuyet,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, max } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { KH_COLS, khoaGhi, tenNguoiDung } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { guiThongBao } from '../common/thong-bao.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congViec, khachHang, khoaSo, khoaSoNhatKy, mauCongViec } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { cauHinhCuaKy, gioVn, mauChoBang } from './du-lieu-thang.js';

const KY = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const PeriodLockQuery = z.object({ ky: KY.optional() });
export const LockBody = z.strictObject({
  items: z
    .array(z.strictObject({ khach_hang_id: z.uuid(), ky: KY }))
    .min(1)
    .max(300),
});
export const UnlockBody = z.strictObject({
  khach_hang_id: z.uuid(),
  ky: KY,
  ly_do: z.string().trim().min(1).max(300),
});

type KhoaRow = typeof khoaSo.$inferSelect;
type ViecRow = typeof congViec.$inferSelect;

const banGhi = (k: KhoaRow | undefined): BanGhiKhoa | null =>
  k
    ? {
        trang_thai: k.trangThai === 'da_khoa' ? 'da_khoa' : 'da_mo_khoa',
        ngay_khoa: k.ngayKhoa ? gioVn(k.ngayKhoa.toISOString()) : null,
      }
    : null;
const lichSu = (x: unknown): MucLichSuDuyet[] => (Array.isArray(x) ? (x as MucLichSuDuyet[]) : []);

@Injectable()
export class KhoaSoService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private dieuKienKhach(actor: UserActor) {
    return this.scope.customerCondition(actor, KH_COLS);
  }

  /** Mã mẫu nhập liệu PMKT của cấu hình tháng `ky` (rỗng = chưa khai, không có việc nhập liệu). */
  private async mauNhapLieu(tx: DbOrTx, ky: string): Promise<string | null> {
    const { cfg } = await cauHinhCuaKy(tx, ky, await mauChoBang(tx));
    return cfg.pmkt_mau || null;
  }

  /** Việc nhập liệu của (khách, tháng) (`pm_tasks_`). */
  private async viecNhapLieu(
    tx: DbOrTx,
    khIds: readonly string[],
    ky: string,
    lock = false,
  ): Promise<Map<string, ViecRow>> {
    const ma = await this.mauNhapLieu(tx, ky);
    if (!ma || !khIds.length) return new Map();
    // Không join khi khóa: Drizzle sinh `FOR UPDATE OF "ops"."cong_viec"` (có schema), Postgres không nhận.
    const mauIds = (
      await tx.select({ id: mauCongViec.id }).from(mauCongViec).where(eq(mauCongViec.code, ma))
    ).map((m) => m.id);
    if (!mauIds.length) return new Map();
    const q = tx
      .select()
      .from(congViec)
      .where(
        and(
          isNull(congViec.deletedAt),
          eq(congViec.luuTru, false),
          eq(congViec.loai, 'dinh_ky'),
          eq(congViec.ky, ky),
          inArray(congViec.mauCongViecId, mauIds),
          inArray(congViec.khachHangId, [...khIds]),
        ),
      )
      .orderBy(asc(congViec.code));
    const ds = await (lock ? q.for('update') : q);
    const theoKh = new Map<string, ViecRow[]>();
    for (const v of ds) theoKh.set(v.khachHangId!, [...(theoKh.get(v.khachHangId!) ?? []), v]);
    return new Map(
      [...theoKh.entries()].map(([k, a]) => [
        k,
        chon_viec_nhap_lieu(a.map((v) => ({ ...v, trang_thai: v.trangThai ?? '' })))!,
      ]),
    );
  }

  private async khoaCua(tx: DbOrTx, khIds: readonly string[], ky: string) {
    const ds = khIds.length
      ? await tx
          .select()
          .from(khoaSo)
          .where(
            and(
              inArray(khoaSo.khachHangId, [...khIds]),
              eq(khoaSo.ky, ky),
              isNull(khoaSo.deletedAt),
            ),
          )
      : [];
    return new Map(ds.map((k) => [k.khachHangId, k]));
  }

  /** Trạng thái nhập liệu một tháng của các khách đang hợp tác trong phạm vi. */
  async list(actor: UserActor, q: z.infer<typeof PeriodLockQuery>) {
    chiNhanVien(actor);
    const ky = q.ky ?? ky_nhap_lieu_mac_dinh(ngay_viet_nam());
    const kh = await this.db
      .select({
        id: khachHang.id,
        code: khachHang.code,
        ten: khachHang.tenDn,
        nv: khachHang.nvPhuTrach,
      })
      .from(khachHang)
      .where(
        and(
          isNull(khachHang.deletedAt),
          eq(khachHang.trangThai, 'dang_hop_tac'),
          this.dieuKienKhach(actor),
        ),
      )
      .orderBy(asc(khachHang.tenDn));
    const ids = kh.map((k) => k.id);
    const viec = await this.viecNhapLieu(this.db, ids, ky);
    const khoa = await this.khoaCua(this.db, ids, ky);
    const ten = await tenNguoiDung(this.db, [
      ...kh.map((k) => k.nv),
      ...[...khoa.values()].flatMap((k) => [k.nguoiKhoa, k.nguoiMo]),
    ]);
    const homNay = ngay_viet_nam();
    return {
      ky,
      duoc_khoa: can(actor, 'BV_KHOASO'),
      duoc_mo: can(actor, 'BV_MOKHOA'),
      rows: kh.map((k) => {
        const v = viec.get(k.id);
        const l = khoa.get(k.id);
        const ls = lichSu(v?.lichSuDuyet);
        const o = o_thang_nhap_lieu(
          v
            ? {
                trang_thai: v.trangThai ?? '',
                han: v.hanXuLy,
                tien_do: v.tienDo === null ? null : Number(v.tienDo),
                ngay_gui_duyet: v.ngayGuiDuyet ? gioVn(v.ngayGuiDuyet.toISOString()) : null,
                ngay_hoan_thanh: v.ngayHoanThanh,
                ngay_duyet: v.ngayDuyet ? gioVn(v.ngayDuyet.toISOString()) : null,
                hanh_dong_cuoi: ls.at(-1)?.hd ?? null,
              }
            : null,
          banGhi(l),
          homNay,
        );
        return {
          khach_hang_id: k.id,
          ma_khach_hang: k.code,
          ten_khach_hang: k.ten,
          nv_phu_trach: k.nv,
          ten_nv_phu_trach: ten(k.nv),
          viec_id: v?.id ?? null,
          ma_viec: v?.code ?? null,
          trang_thai_viec: v?.trangThai ?? null,
          o: { st: o.st, ngay: o.ngay ?? null, tre: o.tre ?? false, tra_lai: o.tra_lai ?? false },
          khoa: l
            ? {
                trang_thai: l.trangThai,
                nguoi_khoa: l.nguoiKhoa,
                ten_nguoi_khoa: ten(l.nguoiKhoa),
                ngay_khoa: l.ngayKhoa?.toISOString() ?? null,
                nguoi_mo: l.nguoiMo,
                ten_nguoi_mo: ten(l.nguoiMo),
                ngay_mo: l.ngayMo?.toISOString() ?? null,
                ly_do_mo: l.lyDoMo,
              }
            : null,
        };
      }),
    };
  }

  private async trongPhamVi(tx: DbOrTx, actor: UserActor, khachHangId: string) {
    const [k] = await tx
      .select({ id: khachHang.id, ten: khachHang.tenDn })
      .from(khachHang)
      .where(
        and(eq(khachHang.id, khachHangId), isNull(khachHang.deletedAt), this.dieuKienKhach(actor)),
      );
    return k ?? null;
  }

  private async nhatKy(
    tx: DbOrTx,
    khoaSoId: string,
    hanhDong: 'khoa' | 'mo',
    nguoi: string,
    lyDo: string | null,
  ) {
    const [m] = await tx
      .select({ stt: max(khoaSoNhatKy.stt) })
      .from(khoaSoNhatKy)
      .where(eq(khoaSoNhatKy.khoaSoId, khoaSoId));
    await tx.insert(khoaSoNhatKy).values({
      khoaSoId,
      stt: (m?.stt ?? 0) + 1,
      hanhDong,
      luc: new Date(),
      nguoi,
      lyDo,
    });
  }

  /** `pm_lock_`: khóa nhiều (khách, tháng); dòng lỗi không làm hỏng dòng khác. */
  async lock(tx: DbOrTx, actor: UserActor, input: z.infer<typeof LockBody>, ctx: RequestContext) {
    chiNhanVien(actor);
    const da_khoa: { khach_hang_id: string; ky: string }[] = [];
    const loi: { khach_hang_id: string; ky: string; code: string; detail: string }[] = [];
    // Sắp và bỏ trùng theo (khách, tháng): advisory lock giữ đến hết transaction, hai lô cùng thứ tự thì không
    // chờ nhau ngược chiều.
    const items = [
      ...new Map(input.items.map((it) => [`${it.khach_hang_id}|${it.ky}`, it])).entries(),
    ]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([, it]) => it);
    for (const it of items) {
      try {
        await tx.transaction(async (sp) => {
          await khoaGhi(sp, `khoa_so.${it.khach_hang_id}|${it.ky}`);
          const kh = await this.trongPhamVi(sp, actor, it.khach_hang_id);
          const cur = (await this.khoaCua(sp, [it.khach_hang_id], it.ky)).get(it.khach_hang_id);
          const v = (await this.viecNhapLieu(sp, [it.khach_hang_id], it.ky, true)).get(
            it.khach_hang_id,
          );
          kiem_khoa_so({
            co_quyen: can(actor, 'BV_KHOASO'),
            trong_pham_vi: !!kh,
            khoa: banGhi(cur),
            trang_thai_viec: v ? (v.trangThai ?? '') : null,
          });
          const now = new Date();
          const gia = {
            trangThai: 'da_khoa',
            nguoiKhoa: actor.id,
            ngayKhoa: now,
            congViecId: v?.id ?? null,
            updatedAt: now,
            updatedBy: actor.id,
          };
          const [row] = cur
            ? await sp
                .update(khoaSo)
                .set({ ...gia, version: cur.version + 1 })
                .where(eq(khoaSo.id, cur.id))
                .returning()
            : await sp
                .insert(khoaSo)
                .values({
                  ...gia,
                  code: randomUUID(),
                  khachHangId: it.khach_hang_id,
                  ky: it.ky,
                  createdBy: actor.id,
                })
                .returning();
          await this.nhatKy(sp, row!.id, 'khoa', actor.id, null);
          if (v?.trangThai === 'hoan_thanh') {
            await sp
              .update(congViec)
              .set({
                lichSuDuyet: [
                  ...lichSu(v.lichSuDuyet),
                  { at: gioVn(now.toISOString())!, u: actor.id, hd: 'khoa' },
                ].slice(-60),
                version: v.version + 1,
                updatedAt: now,
                updatedBy: actor.id,
              })
              .where(eq(congViec.id, v.id));
          }
          await this.audit.record(
            {
              actor,
              action: 'khoa_so.khoa',
              entity: 'ops.khoa_so',
              entityId: row!.id,
              before: cur ?? null,
              after: row,
              ctx,
            },
            sp,
          );
        });
        da_khoa.push({ khach_hang_id: it.khach_hang_id, ky: it.ky });
      } catch (e) {
        if (!(e instanceof LoiNghiepVu)) throw e;
        loi.push({ khach_hang_id: it.khach_hang_id, ky: it.ky, code: e.ma, detail: e.message });
      }
    }
    return { da_khoa, loi };
  }

  /** `pm_unlock_`: mở khóa bắt lý do; việc nhập liệu đã hoàn thành quay về Đang làm. */
  async unlock(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof UnlockBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    await khoaGhi(tx, `khoa_so.${input.khach_hang_id}|${input.ky}`);
    const kh = await this.trongPhamVi(tx, actor, input.khach_hang_id);
    const cur = (await this.khoaCua(tx, [input.khach_hang_id], input.ky)).get(input.khach_hang_id);
    const v = (await this.viecNhapLieu(tx, [input.khach_hang_id], input.ky, true)).get(
      input.khach_hang_id,
    );
    const kq = mo_khoa_so({
      co_quyen: can(actor, 'BV_MOKHOA'),
      trong_pham_vi: !!kh,
      khoa: banGhi(cur),
      ly_do: input.ly_do,
      trang_thai_viec: v ? (v.trangThai ?? '') : null,
    });
    const now = new Date();
    const [row] = await tx
      .update(khoaSo)
      .set({
        trangThai: 'da_mo_khoa',
        nguoiMo: actor.id,
        ngayMo: now,
        lyDoMo: kq.ly_do,
        version: cur!.version + 1,
        updatedAt: now,
        updatedBy: actor.id,
      })
      .where(eq(khoaSo.id, cur!.id))
      .returning();
    await this.nhatKy(tx, cur!.id, 'mo', actor.id, kq.ly_do);
    await this.audit.record(
      {
        actor,
        action: 'khoa_so.mo',
        entity: 'ops.khoa_so',
        entityId: cur!.id,
        before: cur,
        after: row,
        ctx,
      },
      tx,
    );
    if (v && kq.viec) {
      const [sau] = await tx
        .update(congViec)
        .set({
          trangThai: kq.viec.trang_thai,
          ngayHoanThanh: kq.viec.ngay_hoan_thanh,
          lichSuDuyet: [
            ...lichSu(v.lichSuDuyet),
            { at: gioVn(now.toISOString())!, u: actor.id, hd: 'mo', ly: kq.ly_do },
          ].slice(-60),
          version: v.version + 1,
          updatedAt: now,
          updatedBy: actor.id,
        })
        .where(eq(congViec.id, v.id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'cong_viec.mo_khoa_so',
          entity: 'ops.cong_viec',
          entityId: v.id,
          before: v,
          after: sau,
          ctx,
        },
        tx,
      );
      await guiThongBao(tx, {
        den: [v.nguoiThucHien],
        nguoiGui: actor.id,
        loai: 'cv',
        tieuDe: `Mở khóa sổ ${input.ky}: ${kh!.ten ?? ''}`,
        noiDung: `Lý do: ${kq.ly_do}. Sửa xong gửi duyệt lại để khóa sổ.`,
        link: `tasks/${v.id}`,
      });
    }
    return {
      khach_hang_id: input.khach_hang_id,
      ky: input.ky,
      trang_thai: row!.trangThai,
      viec_id: v?.id ?? null,
      trang_thai_viec: kq.viec ? kq.viec.trang_thai : (v?.trangThai ?? null),
    };
  }
}
