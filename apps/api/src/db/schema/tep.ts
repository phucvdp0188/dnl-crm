import { LOAI_TEP } from '@dnl/domain';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { khachHang } from './crm.js';
import { sys, users } from './sys.js';

/**
 * File tải lên kho S3-compatible (ADR-003). Mỗi lần tải là một dòng và một khóa mới: không ghi đè,
 * không xóa, nên mọi phiên bản còn nguyên. Bản ghi nghiệp vụ trỏ tới bằng `tep:<id>` trong trường link.
 */
export const tepTin = sys.table(
  'file',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Null chỉ với file sổ thu chi, đề xuất nội bộ, bàn giao nhân viên (không gắn khách). */
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    loai: text('loai', { enum: LOAI_TEP }).notNull(),
    /** Bản ghi đích theo `loai`: hồ sơ chứng từ, báo cáo, hợp đồng, công việc, dự án, gói HĐĐT, phiếu thu chi, đề xuất hoặc biên bản bàn giao. */
    doiTuongId: uuid('doi_tuong_id').notNull(),
    khoa: text('khoa').notNull().unique(),
    tenGoc: text('ten_goc').notNull(),
    contentType: text('content_type').notNull(),
    kichThuoc: integer('kich_thuoc').notNull(),
    trangThai: text('trang_thai', { enum: ['cho_tai', 'san_sang'] })
      .notNull()
      .default('cho_tai'),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    hoanTatLuc: timestamp('hoan_tat_luc', { withTimezone: true }),
  },
  (t) => [
    index('file_doi_tuong_idx').on(t.loai, t.doiTuongId),
    check(
      'file_loai_chk',
      sql`${t.loai} in ('chung_tu', 'bao_cao', 'hop_dong', 'cong_viec', 'du_an', 'goi_hddt', 'no_bao_hiem', 'thu_chi', 'de_xuat', 'ban_giao_nv', 'ban_giao_kh')`,
    ),
    check(
      'file_khach_hang_chk',
      sql`${t.khachHangId} is not null or ${t.loai} in ('thu_chi', 'de_xuat', 'ban_giao_nv')`,
    ),
    check('file_trang_thai_chk', sql`${t.trangThai} in ('cho_tai', 'san_sang')`),
  ],
);
