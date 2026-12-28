/**
 * Ghi Nợ thuế từ tờ khai XML (menu 22, K33; `TaxData.js:tk_match_`, `tk_apply_`, `tk_ruleSave_`). Trình duyệt
 * đọc XML bằng `@dnl/domain` `to-khai.ts`; ở đây nhận khách theo MST, tính hạn, ghi và giữ quy tắc đọc riêng.
 * Máy chủ không nhận và không ghi nhật ký nội dung file.
 */
import {
  chon_khach_theo_mst,
  han_nop_to_khai,
  lech_mst,
  MAU_CONG_THUC,
  nhan_enum,
  tinh_no,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { khoaGhi, ngay, text } from '../common/chung.js';
import { ngayLe } from '../common/du-lieu.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { danhMuc, khachHang, noThue } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { chiKeToan, khachDeGhi } from './chung.js';
import { kyThue, maLoaiThue } from './no.service.js';

const NHOM = 'ToKhaiXML';
const chuoi = (max: number) => z.string().trim().max(max).default('');
const ngayHoacTrong = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/)
  .default('');

export const DeclarationPreviewBody = z.strictObject({
  /** Khách đã biết (mở từ hồ sơ khách hoặc phiếu báo cáo); bỏ trống thì nhận theo MST. */
  khach_hang_id: z.uuid().optional(),
  items: z
    .array(
      z.strictObject({
        khach_hang_id: z.uuid().optional(),
        mst: chuoi(20),
        kieu_ky: chuoi(2),
        ky: chuoi(10),
        tu_ngay: ngayHoacTrong,
        den_ngay: ngayHoacTrong,
        loai_thue: z.enum(maLoaiThue).optional(),
      }),
    )
    .min(1)
    .max(60),
});

export const DeclarationApplyBody = z.strictObject({
  /** Tạo cả dòng "Đã nộp đủ" khi số phải nộp bằng 0. */
  ghi_ca_0: z.boolean().default(false),
  items: z
    .array(
      z.strictObject({
        khach_hang_id: z.uuid(),
        loai_thue: z.enum(maLoaiThue),
        ky: kyThue,
        so_phai_nop: z.number().int().min(0).max(999_999_999_999_999),
        han_nop: ngay,
        ghi_chu: text(200),
        nguon: z.enum(['xml', 'tay']),
        mau: text(40),
        /** Mã phiếu báo cáo thuế chứa file, chỉ để ghi trong ghi chú. */
        ma_bao_cao: text(30),
      }),
    )
    .min(1)
    .max(60),
});

export const TaxXmlRuleBody = z.strictObject({
  /** Mã tờ khai (`maTKhai`) hoặc mẫu số. */
  ma: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[^|]+$/, 'Mã không được chứa dấu "|".'),
  loai_thue: z.enum(maLoaiThue),
  cong_thuc: z
    .string()
    .max(200)
    .transform((v) => v.replace(/\s+/g, ''))
    .pipe(z.string().regex(MAU_CONG_THUC, 'Công thức không hợp lệ (ví dụ: ct40 hoặc ctE-ctG).')),
  chi_tieu_tham_khao: z
    .string()
    .trim()
    .max(40)
    .regex(/^([A-Za-z_]\w*)?$/, 'Chỉ tiêu tham khảo không hợp lệ.')
    .default(''),
  ghi_chu: chuoi(200),
});

const soTien = (v: string | null) => Number(v ?? 0);
const gioPhut = (d = new Date()) =>
  new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
const tien = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

@Injectable()
export class ToKhaiService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private khachTrongPhamVi(tx: DbOrTx, actor: UserActor) {
    return tx
      .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn, mst: khachHang.mst })
      .from(khachHang)
      .where(
        and(isNull(khachHang.deletedAt), this.scope.khachCondition(actor, sql`crm.khach_hang.id`)),
      )
      .orderBy(asc(khachHang.code));
  }

  private async khoanCu(
    tx: DbOrTx,
    khachHangId: string,
    loaiThue: string,
    ky: string,
    khoa = false,
  ) {
    const q = tx
      .select()
      .from(noThue)
      .where(
        and(
          isNull(noThue.deletedAt),
          eq(noThue.khachHangId, khachHangId),
          eq(noThue.loaiThue, loaiThue),
          eq(noThue.ky, ky),
        ),
      )
      .orderBy(noThue.code);
    const [row] = await (khoa ? q.for('update') : q);
    return row;
  }

  async preview(actor: UserActor, input: z.infer<typeof DeclarationPreviewBody>) {
    chiKeToan(actor);
    const khach = await this.khachTrongPhamVi(this.db, actor);
    const le = await ngayLe(this.db);
    const items = [];
    for (const it of input.items) {
      const chon = it.khach_hang_id ?? input.khach_hang_id;
      const kh = chon ? khach.find((k) => k.id === chon) : chon_khach_theo_mst(khach, it.mst);
      const canh_bao: string[] = [];
      if (!kh) {
        canh_bao.push(
          it.mst && !chon
            ? `Không tìm thấy khách có MST ${it.mst} – chọn khách trước khi ghi.`
            : 'Chọn khách trước khi ghi.',
        );
      }
      const mst_lech = !!kh && lech_mst(it.mst, kh.mst);
      if (mst_lech) {
        canh_bao.push(`MST trên tờ khai (${it.mst}) khác MST của khách ${kh!.ten} (${kh!.mst}).`);
      }
      const cu =
        kh && it.loai_thue && it.ky
          ? await this.khoanCu(this.db, kh.id, it.loai_thue, it.ky)
          : undefined;
      items.push({
        khach_hang_id: kh?.id ?? null,
        khach_hang_code: kh?.code ?? null,
        ten_khach_hang: kh?.ten ?? null,
        mst_lech,
        han_nop:
          han_nop_to_khai(
            { kieu: it.kieu_ky, ky: it.ky, den: it.den_ngay || null, tu: it.tu_ngay || null },
            le,
          ) || null,
        khoan_cu: cu
          ? {
              id: cu.id,
              code: cu.code,
              so_phai_nop: soTien(cu.soPhaiNop),
              so_da_nop: soTien(cu.soDaNop),
              con_no: soTien(cu.conNo),
              han_nop: cu.hanNop,
              trang_thai: cu.trangThai,
            }
          : null,
        canh_bao,
      });
    }
    return { items };
  }

  async apply(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof DeclarationApplyBody>,
    ctx: RequestContext,
  ) {
    chiKeToan(actor);
    const out = {
      them: 0,
      sua: 0,
      bo_qua: 0,
      chi_tiet: [] as string[],
      khoan_no_ids: [] as string[],
    };
    // Khóa khách theo một thứ tự để hai lần ghi cùng lúc không khóa chéo nhau.
    const khachIds = [...new Set(input.items.map((i) => i.khach_hang_id))].sort();
    for (const id of khachIds) {
      await khachDeGhi(tx, this.scope, actor, id);
      await khoaGhi(tx, `ho_so.${id}`);
    }
    for (const it of input.items) {
      const nhan = `${nhan_enum('LOAI_THUE', it.loai_thue)} ${it.ky}`;
      const nguon = it.nguon === 'xml' ? `Từ tờ khai XML${it.mau ? ` ${it.mau}` : ''}` : 'Nhập tay';
      const phieu = it.ma_bao_cao ? ` – phiếu ${it.ma_bao_cao}` : '';
      let ghiChu = `${nguon}${phieu} (${gioPhut()}, ${actor.code})`;
      if (it.ghi_chu) ghiChu = `${it.ghi_chu} · ${ghiChu}`;
      const cu = await this.khoanCu(tx, it.khach_hang_id, it.loai_thue, it.ky, true);
      if (cu) {
        const tinh = tinh_no({
          so_phai_nop: it.so_phai_nop,
          so_da_nop: soTien(cu.soDaNop),
          tien_phat: soTien(cu.tienPhat),
        });
        const [row] = await tx
          .update(noThue)
          .set({
            soPhaiNop: String(it.so_phai_nop),
            conNo: String(tinh.con_no),
            trangThai: tinh.trang_thai,
            hanNop: it.han_nop || cu.hanNop,
            ghiChu: [ghiChu, cu.ghiChu].filter(Boolean).join('\n').slice(0, 2000),
            version: cu.version + 1,
            updatedAt: new Date(),
            updatedBy: actor.id,
          })
          .where(eq(noThue.id, cu.id))
          .returning();
        await this.audit.record(
          { actor, action: 'no_thue.tu_to_khai', entity: 'fin.no_thue', entityId: cu.id, before: cu, after: row, ctx }, // prettier-ignore
          tx,
        );
        out.sua += 1;
        out.khoan_no_ids.push(cu.id);
        out.chi_tiet.push(`${cu.code}: cập nhật ${nhan} = ${tien(it.so_phai_nop)} đ`);
        continue;
      }
      if (!it.so_phai_nop && !input.ghi_ca_0) {
        out.bo_qua += 1;
        out.chi_tiet.push(`${nhan}: không phải nộp – không tạo dòng nợ`);
        continue;
      }
      const tinh = tinh_no({ so_phai_nop: it.so_phai_nop, so_da_nop: 0, tien_phat: 0 });
      const [row] = await tx
        .insert(noThue)
        .values({
          code: await nextCode(tx, 'fin.no_thue'),
          khachHangId: it.khach_hang_id,
          loaiThue: it.loai_thue,
          ky: it.ky,
          soPhaiNop: String(it.so_phai_nop),
          soDaNop: '0',
          tienPhat: '0',
          conNo: String(tinh.con_no),
          trangThai: tinh.trang_thai,
          hanNop: it.han_nop || null,
          ghiChu,
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();
      await this.audit.record(
        { actor, action: 'no_thue.tu_to_khai', entity: 'fin.no_thue', entityId: row!.id, after: row, ctx }, // prettier-ignore
        tx,
      );
      out.them += 1;
      out.khoan_no_ids.push(row!.id);
      out.chi_tiet.push(`${row!.code}: thêm ${nhan} = ${tien(it.so_phai_nop)} đ`);
    }
    return out;
  }

  /* ---------- Quy tắc đọc riêng (`sys.danh_muc` nhóm ToKhaiXML) ---------- */

  private quyTacRows(tx: DbOrTx) {
    return tx
      .select()
      .from(danhMuc)
      .where(and(eq(danhMuc.nhom, NHOM), isNull(danhMuc.deletedAt)))
      .orderBy(danhMuc.code);
  }

  async quyTac(actor: UserActor, tx: DbOrTx = this.db) {
    chiKeToan(actor);
    const rows = await this.quyTacRows(tx);
    return { rows: rows.map((r) => ({ id: r.id, gia_tri: r.giaTri, mo_ta: r.moTa })) };
  }

  /** `tk_ruleSave_`: một quy tắc cho mỗi mã; lưu lại thì ghi đè. */
  async luuQuyTac(actor: UserActor, input: z.infer<typeof TaxXmlRuleBody>, ctx: RequestContext) {
    return this.db.transaction(async (tx) => {
      chiKeToan(actor);
      await khoaGhi(tx, 'danh_muc.to_khai_xml');
      const giaTri = [
        input.ma,
        nhan_enum('LOAI_THUE', input.loai_thue),
        input.cong_thuc,
        ...(input.chi_tieu_tham_khao ? [input.chi_tieu_tham_khao] : []),
      ].join(' | ');
      const cu = (await this.quyTacRows(tx)).find(
        (r) => r.giaTri.split('|')[0]!.trim() === input.ma,
      );
      const moTa = input.ghi_chu || cu?.moTa || `Số phải nộp = ${input.cong_thuc}`;
      const [row] = cu
        ? await tx
            .update(danhMuc)
            .set({
              giaTri,
              moTa,
              version: cu.version + 1,
              updatedAt: new Date(),
              updatedBy: actor.id,
            })
            .where(eq(danhMuc.id, cu.id))
            .returning()
        : await tx
            .insert(danhMuc)
            .values({
              code: await nextCode(tx, 'sys.danh_muc'),
              nhom: NHOM,
              giaTri,
              moTa,
              createdBy: actor.id,
              updatedBy: actor.id,
            })
            .returning();
      await this.audit.record(
        { actor, action: 'danh_muc.to_khai_xml', entity: 'sys.danh_muc', entityId: row!.id, before: cu, after: row, ctx }, // prettier-ignore
        tx,
      );
      return this.quyTac(actor, tx);
    });
  }
}
