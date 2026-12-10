/**
 * Phần dùng chung của gia hạn thanh toán và hồ sơ rủi ro nợ (`Finance.js:rr_case_`, `rr_log_`,
 * `rr_task_`, `rr_closeTasks_`, `rr_cancelGH_`). Mọi hàm chạy trong transaction của phía gọi.
 */
import { VIEC_RUI_RO } from '@dnl/domain';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { nextCode } from '../common/code-sequence.js';
import type { DbOrTx } from '../db/client.js';
import {
  congNo,
  congViec,
  giaHanTt,
  giaHanTtCongNo,
  ruiRoNo,
  ruiRoNoNhatKy,
} from '../db/schema/index.js';

export type RuiRoRow = typeof ruiRoNo.$inferSelect;

/** Hồ sơ đang mở của khách (`rui_ro_no_dang_mo_uq`: tối đa một). */
export async function hoSoDangMo(tx: DbOrTx, khachId: string, khoa = false) {
  const q = tx
    .select()
    .from(ruiRoNo)
    .where(
      and(
        eq(ruiRoNo.khachHangId, khachId),
        sql`${ruiRoNo.trangThai} <> 'da_giai_quyet'`,
        isNull(ruiRoNo.deletedAt),
      ),
    );
  const [row] = await (khoa ? q.for('update') : q);
  return row;
}

type Patch = Partial<
  Pick<
    RuiRoRow,
    | 'muc'
    | 'ngayLenMuc'
    | 'soThang'
    | 'tongNo'
    | 'buocTiep'
    | 'hanBuoc'
    | 'nguoiXuLy'
    | 'trangThai'
    | 'ngayDong'
  >
>;

/** `rr_log_`: thêm dòng nhật ký (giữ hết, không cắt 80 như hệ cũ) và cập nhật hồ sơ. */
export async function ghiNhatKyRR(
  tx: DbOrTx,
  cs: RuiRoRow,
  nguoi: string | null,
  noiDung: string,
  patch: Patch = {},
): Promise<RuiRoRow> {
  const [dong] = await tx
    .select({ stt: sql<number>`coalesce(max(${ruiRoNoNhatKy.stt}), 0)::int` })
    .from(ruiRoNoNhatKy)
    .where(eq(ruiRoNoNhatKy.ruiRoNoId, cs.id));
  await tx.insert(ruiRoNoNhatKy).values({
    ruiRoNoId: cs.id,
    stt: (dong?.stt ?? 0) + 1,
    luc: new Date(),
    nguoi,
    noiDung: noiDung.slice(0, 600),
  });
  const [moi] = await tx
    .update(ruiRoNo)
    .set({ ...patch, version: cs.version + 1, updatedAt: new Date(), updatedBy: nguoi })
    .where(eq(ruiRoNo.id, cs.id))
    .returning();
  return moi!;
}

/** `rr_closeTasks_`: hủy việc nhắc nợ hệ thống đã tạo (mức ≥ `tuMuc`); trạng thái `huy` để không tính KPI. */
export async function huyViecRuiRo(
  tx: DbOrTx,
  khachId: string,
  tuMuc: 1 | 2,
  ghiChu: string,
): Promise<number> {
  const ten = ([1, 2] as const).filter((m) => m >= tuMuc).map((m) => VIEC_RUI_RO[m]);
  const rows = await tx
    .select()
    .from(congViec)
    .where(
      and(
        eq(congViec.khachHangId, khachId),
        isNull(congViec.deletedAt),
        isNull(congViec.nguoiGiao),
        inArray(congViec.tieuDe, ten),
        sql`${congViec.trangThai} not in ('hoan_thanh', 'huy')`,
      ),
    )
    .for('update');
  for (const t of rows) {
    await tx
      .update(congViec)
      .set({
        trangThai: 'huy',
        ghiChu: [t.ghiChu, `Tự đóng: ${ghiChu}`].filter(Boolean).join(' · ').slice(0, 1500),
        version: t.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(congViec.id, t.id));
  }
  return rows.length;
}

/** `rr_task_`: việc nhắc nợ do hệ thống tạo (người giao null = hệ thống). */
export async function taoViecRuiRo(
  tx: DbOrTx,
  p: {
    khachId: string;
    tieuDe: string;
    nguoiThucHien: string | null;
    phoiHop: string | null;
    han: string;
    ghiChu: string;
  },
) {
  const [row] = await tx
    .insert(congViec)
    .values({
      code: await nextCode(tx, 'ops.cong_viec'),
      khachHangId: p.khachId,
      tieuDe: p.tieuDe,
      danhMuc: 'Kế toán',
      loai: 'su_vu',
      hanXuLy: p.han,
      nguoiThucHien: p.nguoiThucHien,
      nguoiPhoiHop: p.phoiHop ? [p.phoiHop] : null,
      nguoiGiao: null,
      uuTien: 'cao',
      trangThai: 'chua_bat_dau',
      tienDo: '0',
      ghiChu: p.ghiChu,
    })
    .returning({ code: congViec.code });
  return row!.code;
}

/** `rr_cancelGH_`: hủy đề nghị gia hạn chờ duyệt mà mọi khoản trong đề nghị đã thu đủ. */
export async function huyGiaHanDaThuDu(
  tx: DbOrTx,
  khachId: string,
  nguoi: string | null,
): Promise<number> {
  const cho = await tx
    .select()
    .from(giaHanTt)
    .where(
      and(
        eq(giaHanTt.khachHangId, khachId),
        eq(giaHanTt.trangThai, 'cho_duyet'),
        isNull(giaHanTt.deletedAt),
      ),
    )
    .for('update');
  let n = 0;
  for (const g of cho) {
    const khoan = await tx
      .select({ conLai: congNo.conLai })
      .from(giaHanTtCongNo)
      .innerJoin(congNo, eq(congNo.id, giaHanTtCongNo.congNoId))
      .where(eq(giaHanTtCongNo.giaHanTtId, g.id));
    if (khoan.length && khoan.every((k) => Number(k.conLai) <= 0)) {
      await tx
        .update(giaHanTt)
        .set({
          trangThai: 'huy',
          nguoiQuyetDinh: nguoi,
          ngayQuyetDinh: new Date(),
          yKien: 'Tự hủy: khách đã thanh toán',
          version: g.version + 1,
          updatedAt: new Date(),
          updatedBy: nguoi,
        })
        .where(eq(giaHanTt.id, g.id));
      n++;
    }
  }
  return n;
}
