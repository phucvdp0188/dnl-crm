/** Chốt và chi hoa hồng người giới thiệu: `Sales.js:hh_close_`, `hh_adjust_`, `hh_pay_`, `hh_delete_`. Quyền `HH_QL`. */
import {
  ENUM_NGHIEP_VU,
  gom_chot_hoa_hong,
  kiem_hoa_hong_chua_chi,
  ngay_viet_nam,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, khoaGhi, notFound, tenNguoiDung, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { raApi } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { hoaHong, hoaHongKhoan, nguoiGioiThieu, thanhToan } from '../db/schema/index.js';
import { khoanHoaHong, so, tenNguoiGioiThieu } from './du-lieu.js';

const E = ENUM_NGHIEP_VU;
const SO = ['so_don', 'doanh_thu_da_thu', 'so_tien_tinh', 'dieu_chinh', 'so_tien'];
const tien = z.number().int().min(-999_999_999_999_999).max(999_999_999_999_999);

export const CommissionCloseBody = z.strictObject({
  tu_ngay: z.iso.date().optional(),
  den_ngay: z.iso.date(),
  /** Mặc định là tháng của `den_ngay`. */
  ky: z.string().trim().min(1).max(20).optional(),
  /** Chốt riêng một người; chỉ khi đó mới có `dieu_chinh`. */
  ngt_code: z.string().trim().max(40).optional(),
  dieu_chinh: tien.optional(),
  ghi_chu: text(1000),
});
export const CommissionPatchBody = z.strictObject({ dieu_chinh: tien, ghi_chu: text(1000) });
export const CommissionPayBody = z.strictObject({
  ngay: z.iso.date().optional(),
  hinh_thuc: z.enum(E.HINH_THUC_TT.ma as [string, ...string[]]).optional(),
});
export const CommissionQuery = z.object({
  ngt_code: z.string().trim().max(40).optional(),
  trang_thai: z.enum(E.TT_HH.ma as [string, ...string[]]).optional(),
  ky: z.string().trim().max(20).optional(),
});

type Row = typeof hoaHong.$inferSelect;

@Injectable()
export class HoaHongService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  private async view(tx: DbOrTx, rows: Row[]) {
    const tenNgt = await tenNguoiGioiThieu(
      tx,
      rows.map((r) => r.ngtCode),
    );
    const ten = await tenNguoiDung(
      tx,
      rows.map((r) => r.nguoiChot),
    );
    return rows.map((r) => ({
      ...raApi(r, SO),
      id: r.id,
      version: r.version,
      ten_ngt: tenNgt(r.ngtCode),
      ten_nguoi_chot: ten(r.nguoiChot),
    }));
  }

  async list(actor: UserActor, query: z.infer<typeof CommissionQuery>) {
    chiNhanVien(actor);
    const rows = await this.db
      .select()
      .from(hoaHong)
      .where(
        and(
          isNull(hoaHong.deletedAt),
          query.ngt_code ? eq(hoaHong.ngtCode, query.ngt_code) : undefined,
          query.trang_thai ? eq(hoaHong.trangThai, query.trang_thai) : undefined,
          query.ky ? eq(hoaHong.ky, query.ky) : undefined,
        ),
      )
      .orderBy(sql`length(${hoaHong.code}) desc`, sql`${hoaHong.code} desc`);
    const cong = (ds: Row[]) => ds.reduce((a, r) => a + so(r.soTien), 0);
    return {
      rows: await this.view(this.db, rows),
      tong: {
        da_chi: cong(rows.filter((r) => r.trangThai === 'da_chi')),
        chua_chi: cong(rows.filter((r) => r.trangThai !== 'da_chi')),
      },
    };
  }

  private async tim(tx: DbOrTx, id: string, lock = false): Promise<Row> {
    const q = tx
      .select()
      .from(hoaHong)
      .where(and(eq(hoaHong.id, id), isNull(hoaHong.deletedAt)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy bảng hoa hồng.');
    return row;
  }

  async get(actor: UserActor, id: string) {
    chiNhanVien(actor);
    const row = await this.tim(this.db, id);
    const khoan = await this.db
      .select()
      .from(hoaHongKhoan)
      .where(eq(hoaHongKhoan.hoaHongId, id))
      .orderBy(asc(hoaHongKhoan.stt));
    const [out] = await this.view(this.db, [row]);
    return {
      ...out!,
      khoan: khoan.map((k) => ({
        phieu: k.phieuCode,
        don: k.donCode,
        co_so: so(k.coSo),
        ty_le: so(k.tyLe),
        hoa_hong: so(k.hoaHong),
      })),
    };
  }

  /** `hh_close_`. Một lần chốt một lúc; mỗi phiếu chỉ vào một bảng (ràng buộc duy nhất). */
  async close(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof CommissionCloseBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    if (input.tu_ngay && input.tu_ngay > input.den_ngay) {
      throw invalid('Từ ngày phải trước đến ngày.');
    }
    await khoaGhi(tx, 'hoa_hong.chot');
    const khoan = await khoanHoaHong(tx, {
      tu: input.tu_ngay,
      den: input.den_ngay,
      ngt: input.ngt_code,
    });
    const bang = gom_chot_hoa_hong({
      khoan,
      ngt_code: input.ngt_code,
      dieu_chinh: input.dieu_chinh,
    });
    const rows: Row[] = [];
    for (const b of bang) {
      const [row] = await tx
        .insert(hoaHong)
        .values({
          code: await nextCode(tx, 'fin.hoa_hong'),
          ky: input.ky ?? input.den_ngay.slice(0, 7),
          tuNgay: input.tu_ngay ?? null,
          denNgay: input.den_ngay,
          ngtCode: b.ngt_code,
          soDon: b.so_don,
          doanhThuDaThu: String(b.doanh_thu_da_thu),
          soTienTinh: String(b.so_tien_tinh),
          dieuChinh: String(b.dieu_chinh),
          soTien: String(b.so_tien),
          trangThai: 'chua_chi',
          nguoiChot: actor.id,
          ngayChot: new Date(),
          ghiChu: input.ghi_chu ?? null,
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();
      await tx.insert(hoaHongKhoan).values(
        b.khoan.map((k, i) => ({
          hoaHongId: row!.id,
          stt: i + 1,
          phieuCode: k.phieu,
          donCode: k.don,
          coSo: String(k.co_so),
          tyLe: String(k.ty_le),
          hoaHong: String(k.hoa_hong),
        })),
      );
      await this.audit.record(
        { actor, action: 'hoa_hong.chot', entity: 'fin.hoa_hong', entityId: row!.id, after: row, ctx }, // prettier-ignore
        tx,
      );
      rows.push(row!);
    }
    return { rows: await this.view(tx, rows) };
  }

  private async khoa(tx: DbOrTx, id: string, version: number) {
    const cur = await this.tim(tx, id, true);
    if (cur.version !== version) throw versionConflict();
    kiem_hoa_hong_chua_chi(cur.trangThai);
    return cur;
  }

  private async sua(
    tx: DbOrTx,
    actor: UserActor,
    cur: Row,
    doi: Partial<typeof hoaHong.$inferInsert>,
    action: string,
    ctx: RequestContext,
  ) {
    const [row] = await tx
      .update(hoaHong)
      .set({ ...doi, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(hoaHong.id, cur.id))
      .returning();
    await this.audit.record(
      { actor, action, entity: 'fin.hoa_hong', entityId: cur.id, before: cur, after: row, ctx },
      tx,
    );
    const [out] = await this.view(tx, [row!]);
    return out!;
  }

  /** `hh_adjust_`. */
  async adjust(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CommissionPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cur = await this.khoa(tx, id, version);
      return this.sua(
        tx,
        actor,
        cur,
        {
          dieuChinh: String(input.dieu_chinh),
          soTien: String(so(cur.soTienTinh) + input.dieu_chinh),
          ...(input.ghi_chu !== undefined ? { ghiChu: input.ghi_chu } : {}),
        },
        'hoa_hong.dieu_chinh',
        ctx,
      );
    });
  }

  /** `hh_pay_`: lập phiếu chi cho người giới thiệu (số âm là thu hồi, như hệ cũ). */
  async pay(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CommissionPayBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.khoa(tx, id, version);
    const homNay = ngay_viet_nam();
    const ngay = input.ngay ?? homNay;
    if (ngay > homNay) throw invalid('Ngày chi ở tương lai.');
    const [n] = await tx
      .select({ ten: nguoiGioiThieu.hoTen })
      .from(nguoiGioiThieu)
      .where(eq(nguoiGioiThieu.code, cur.ngtCode));
    const [phieu] = await tx
      .insert(thanhToan)
      .values({
        code: await nextCode(tx, 'fin.thanh_toan'),
        loai: 'chi',
        doiTuong: 'nguoi_gioi_thieu',
        maDoiTuong: cur.ngtCode,
        ngayTt: ngay,
        soTien: cur.soTien ?? '0',
        hinhThuc: input.hinh_thuc ?? 'chuyen_khoan',
        nguoiThu: actor.id,
        ghiChu: `Chi hoa hồng ${cur.ky} – ${n?.ten ?? cur.ngtCode} (${cur.code})`,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'hoa_hong.phieu_chi', entity: 'fin.thanh_toan', entityId: phieu!.id, after: phieu, ctx }, // prettier-ignore
      tx,
    );
    return this.sua(
      tx,
      actor,
      cur,
      { trangThai: 'da_chi', ngayChi: ngay, phieuChiId: phieu!.id },
      'hoa_hong.chi',
      ctx,
    );
  }

  /** `hh_delete_`: hủy chốt khi chưa chi; các khoản thu quay lại "chưa chốt". */
  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'hoa_hong.chot');
      const cur = await this.khoa(tx, id, version);
      const khoan = await tx.delete(hoaHongKhoan).where(eq(hoaHongKhoan.hoaHongId, id)).returning();
      await tx
        .update(hoaHong)
        .set({ deletedAt: new Date(), version: cur.version + 1, updatedBy: actor.id })
        .where(eq(hoaHong.id, id));
      await this.audit.record(
        { actor, action: 'hoa_hong.huy_chot', entity: 'fin.hoa_hong', entityId: id, before: { ...cur, khoan }, ctx }, // prettier-ignore
        tx,
      );
    });
  }
}
