/**
 * Sổ ZNS (`crm.zns_gui`, menu 07): đọc cấu hình và số đã chi, kiểm trước mỗi tin, ghi và cập nhật nhật ký.
 * Quy tắc ở `@dnl/domain` `zns.ts`.
 *
 * **Khóa ngân sách:** đọc số đã chi và xếp tin phải cùng một transaction dưới `khoaNganSach`. Lấy khóa **trước khi**
 * xếp bất kỳ tin nào trong transaction đó (bộ đếm mã `sys.tin_di` cũng là khóa; ngược thứ tự thì deadlock).
 */
import {
  cong_ngay,
  da_dung_zns,
  doc_cau_hinh_zns,
  kiem_gui_zns,
  muc_canh_bao_zns,
  ngay_viet_nam,
  TEN_CAI_DAT_ZNS,
  thong_bao_canh_bao_zns,
  type CauHinhZns,
  type DaDungZns,
  type KetQuaKiemZns,
  type NguonZns,
  type TinZns,
  type TrangThaiTinZns,
} from '@dnl/domain';
import { and, eq, gte, inArray, isNull, ne } from 'drizzle-orm';
import { khoaGhi } from '../../common/chung.js';
import { nextCode } from '../../common/code-sequence.js';
import { caiDatChu } from '../../common/du-lieu.js';
import { guiThongBao } from '../../common/thong-bao.js';
import type { DbOrTx } from '../../db/client.js';
import { roles, users, znsGui, znsMau } from '../../db/schema/index.js';

export const khoaNganSach = (tx: DbOrTx) => khoaGhi(tx, 'zns.ngan_sach');

export async function docCauHinhZns(tx: DbOrTx): Promise<CauHinhZns> {
  const tho: Record<string, string> = {};
  for (const ten of Object.values(TEN_CAI_DAT_ZNS)) tho[ten] = await caiDatChu(tx, ten);
  return doc_cau_hinh_zns(tho);
}

export type MauRow = typeof znsMau.$inferSelect;
export type ZnsGuiRow = typeof znsGui.$inferSelect;

export async function docMau(tx: DbOrTx, templateId: string): Promise<MauRow | null> {
  if (!templateId) return null;
  const [m] = await tx
    .select()
    .from(znsMau)
    .where(and(eq(znsMau.templateId, templateId), isNull(znsMau.deletedAt)));
  return m ?? null;
}

export const ghepCuaMau = (m: MauRow | null): Record<string, string> =>
  m && m.ghepTruong && typeof m.ghepTruong === 'object'
    ? Object.fromEntries(
        Object.entries(m.ghepTruong as Record<string, unknown>).map(([k, v]) => [
          k,
          String(v ?? ''),
        ]),
      )
    : {};

export const tinTuRow = (r: ZnsGuiRow): TinZns => ({
  luc: r.luc,
  nguon: r.nguon as NguonZns,
  trang_thai: r.trangThai as TrangThaiTinZns,
  don_gia: Number(r.chiPhi),
  khach_id: r.khachHangId,
  mau_id: r.templateId ?? '',
  loai_tin: r.loaiTin,
  qua_oa: r.quaOa,
});

const dauNgay = (ngay: string) => new Date(`${ngay}T00:00:00+07:00`);
export const dauThang = (now: Date) => dauNgay(`${ngay_viet_nam(now).slice(0, 7)}-01`);

/** Các dòng đã hoặc có thể đã đi: chỉ chúng tính tiền và giới hạn. */
const DA_DI = ['dang_cho', 'thanh_cong', 'khong_ro'];

export async function docDaDung(tx: DbOrTx, now: Date): Promise<DaDungZns> {
  const rows = await tx
    .select()
    .from(znsGui)
    .where(
      and(
        isNull(znsGui.deletedAt),
        inArray(znsGui.trangThai, DA_DI),
        gte(znsGui.luc, dauThang(now)),
      ),
    );
  return da_dung_zns(rows.map(tinTuRow), now);
}

export interface TinCanKiem {
  nguon: NguonZns;
  khachId: string | null;
  templateId: string;
  loaiTin?: string | null;
  gap?: boolean;
  /** Dòng của chính tin đang gửi lại: không tính là trùng mẫu hay một tin của khách. */
  boQuaId?: string | undefined;
  now: Date;
}

/** `zns_allow_` với số liệu đọc từ sổ. Gọi dưới `khoaNganSach`. */
export async function kiemTinZns(
  tx: DbOrTx,
  t: TinCanKiem,
  cfg?: CauHinhZns,
): Promise<KetQuaKiemZns> {
  const c = cfg ?? (await docCauHinhZns(tx));
  const mau = await docMau(tx, t.templateId);
  let cuaKhach: TinZns[] = [];
  if (t.khachId) {
    const thang = dauThang(t.now);
    const lui = dauNgay(cong_ngay(ngay_viet_nam(t.now), -c.khong_trung));
    const rows = await tx
      .select()
      .from(znsGui)
      .where(
        and(
          eq(znsGui.khachHangId, t.khachId),
          isNull(znsGui.deletedAt),
          inArray(znsGui.trangThai, DA_DI),
          gte(znsGui.luc, lui < thang ? lui : thang),
          t.boQuaId ? ne(znsGui.id, t.boQuaId) : undefined,
        ),
      );
    cuaKhach = rows.map(tinTuRow);
  }
  return kiem_gui_zns({
    nguon: t.nguon,
    khach_id: t.khachId,
    template_id: t.templateId,
    mau: mau
      ? {
          template_id: mau.templateId,
          don_gia: Number(mau.donGia),
          chi_chien_dich: mau.chiChienDich,
        }
      : null,
    gap: t.gap ?? false,
    loai_tin: t.loaiTin ?? null,
    cau_hinh: c,
    da_dung: await docDaDung(tx, t.now),
    tin_cua_khach: cuaKhach,
    now: t.now,
  });
}

export type ZnsGuiMoi = Omit<typeof znsGui.$inferInsert, 'code' | 'createdAt' | 'luc'> & {
  luc: Date;
};

export async function ghiTinZns(tx: DbOrTx, v: ZnsGuiMoi): Promise<string> {
  const [r] = await tx
    .insert(znsGui)
    .values({ ...v, code: await nextCode(tx, 'crm.zns_gui'), createdAt: v.luc })
    .returning({ id: znsGui.id });
  return r!.id;
}

export interface KetQuaTinZns {
  trangThai: 'dang_gui' | 'da_gui' | 'loi' | 'bo_qua' | 'khong_ro' | 'het_han';
  ma: string | null;
}

/**
 * Đưa kết quả của `sys.tin_di` sang sổ. Tin lỗi, hết hạn không tính tiền; tin bị bỏ trước khi gửi là `chan`;
 * không rõ kết quả vẫn tính như đã chi.
 */
export async function dongBoZnsGui(
  tx: DbOrTx,
  tin: { id: string; lanCuoi: Date | null; ketQuaId: string | null },
  kq: KetQuaTinZns,
): Promise<void> {
  let set: Partial<typeof znsGui.$inferInsert>;
  switch (kq.trangThai) {
    case 'da_gui':
      set = {
        trangThai: 'thanh_cong',
        msgId: tin.ketQuaId,
        maLoi: null,
        ...(tin.lanCuoi ? { luc: tin.lanCuoi } : {}),
      };
      break;
    case 'khong_ro':
      set = { trangThai: 'khong_ro', maLoi: kq.ma };
      break;
    case 'loi':
    case 'het_han':
      set = { trangThai: 'loi', chiPhi: '0', maLoi: kq.ma };
      break;
    case 'bo_qua':
      set = { trangThai: 'chan', chiPhi: '0', ghiChu: kq.ma };
      break;
    default:
      return;
  }
  const rows = await tx
    .update(znsGui)
    .set({ ...set, updatedAt: new Date() })
    .where(eq(znsGui.tinDiId, tin.id))
    .returning({ quaOa: znsGui.quaOa });
  if (kq.trangThai === 'da_gui' && rows.length && !rows[0]!.quaOa) {
    await canhBaoNganSach(tx, tin.lanCuoi ?? new Date());
  }
}

/** `zns_warn_`: báo Admin, Quản lý một lần mỗi mức mỗi tháng (khóa chống trùng của thông báo). */
export async function canhBaoNganSach(tx: DbOrTx, now: Date): Promise<void> {
  const c = await docCauHinhZns(tx);
  const da = await docDaDung(tx, now);
  const cb = muc_canh_bao_zns(da.thang, c, 0);
  if (!cb) return;
  const thang = ngay_viet_nam(now).slice(0, 7);
  const nhan = await tx
    .select({ id: users.id })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(inArray(roles.code, ['AD', 'QL']), isNull(users.deletedAt)));
  const tb = thong_bao_canh_bao_zns(cb, da.thang, c.ngan_sach, thang);
  await guiThongBao(tx, {
    den: nhan.map((u) => u.id),
    nguoiGui: null,
    loai: 'nhac',
    tieuDe: tb.tieu_de,
    noiDung: tb.noi_dung,
    link: 'zns',
    khoaTrung: `zns-nguong:${thang}:${cb.muc}`,
  });
}
