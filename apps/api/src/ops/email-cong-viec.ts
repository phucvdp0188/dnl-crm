/**
 * Email gửi khách theo công việc (`MailKH.js`, E30–E38; ADR-010 mục 3.3): đọc dữ liệu cho bản nháp, xếp thư vào
 * `sys.tin_di` cùng dòng nhật ký `ops.cong_viec_email_kh`, và bước tự động của `jobs:daily`. Quy tắc điền mẫu và
 * chống gửi trùng ở `@dnl/domain`. Không gọi mạng; log chỉ có số đếm và tên lỗi.
 *
 * Người gọi phải giữ `khoaHanMuc` trước khi đọc lịch sử rồi gửi: khóa đó chống gửi đôi, gửi quá số lần và vượt
 * hạn mức ngày, và mọi đường gửi lấy khóa theo cùng một thứ tự.
 */
import {
  ban_nhap_email,
  bien_thong_bao_nop,
  cong_ngay,
  du_lieu_mau_email,
  lich_su_cung_viec,
  loai_thong_bao_nop,
  mau_email_sang_html,
  ngay_viet_nam,
  nhan_enum,
  quy_tac_gui_email,
  quyet_dinh_gui_email,
  type BienThongBaoNop,
  type CauHinhEmailCongViec,
  type DuLieuMau,
  type LoaiKhoanNop,
} from '@dnl/domain';
import { and, asc, eq, gte, inArray, isNull, notInArray, or, sql } from 'drizzle-orm';
import { nextCode } from '../common/code-sequence.js';
import { caiDatBat, caiDatChu } from '../common/du-lieu.js';
import type { Db, DbOrTx } from '../db/client.js';
import {
  congViec,
  congViecChecklist,
  congViecEmailKh,
  congViecKhoanNo,
  coQuanQuanLy,
  hoSoChungTu,
  khachHang,
  khLienHe,
  lienHe,
  mauCongViec,
  noBaoHiem,
  noThue,
  users,
} from '../db/schema/index.js';
import type { EmailSender } from '../tich-hop/email/email-sender.js';
import { la_dia_chi } from '../tich-hop/email/dia-chi.js';
import { conLaiDeXep, khoaHanMuc } from '../tich-hop/hang-doi/han-muc.js';
import { xepTin } from '../tich-hop/hang-doi/xep-tin.js';

/** Giá trị cột `email_kh_che_do` giữ nguyên chữ của hệ cũ (ETL); API dùng mã. */
export const CHE_DO_EMAIL = {
  khong: 'Không',
  nhan_vien: 'Nhân viên gửi',
  tu_dong: 'Tự động',
} as const;
export type CheDoEmail = keyof typeof CHE_DO_EMAIL;

export function ma_che_do(gia_tri: string | null): CheDoEmail {
  const s = (gia_tri ?? '').normalize('NFC');
  if (s === CHE_DO_EMAIL.tu_dong) return 'tu_dong';
  return s === CHE_DO_EMAIL.nhan_vien ? 'nhan_vien' : 'khong';
}

/** Quá số này trong một ô người nhận là lạm dụng ô "gửi tới". */
export const TOI_DA_NGUOI_NHAN = 10;
/** Thư chưa gửi được sau 48 giờ thì bỏ: nội dung (số nợ, checklist) đã cũ. */
const HAN_GUI_MS = 48 * 3600_000;
/** `mk_daily_`: chỉ việc tạo trong số ngày này. */
const TU_DONG_TRONG_NGAY = 40;

export type KieuGui = 'Thủ công' | 'Hàng loạt' | 'Tự động';
export type CongViecRow = typeof congViec.$inferSelect;
export type MauViecRow = typeof mauCongViec.$inferSelect;

/* ===================== Cài đặt (`mk_caiDat_`) ===================== */

export interface CaiDatEmailCV extends CauHinhEmailCongViec {
  readonly tu_dong: boolean;
  readonly tu_dong_moi_ngay: number;
  readonly giu_lai: number;
}

export async function docCaiDatEmailCV(tx: DbOrTx): Promise<CaiDatEmailCV> {
  const so = async (ten: string, mac_dinh: number, it_nhat = 0) => {
    const n = Number(await caiDatChu(tx, ten, String(mac_dinh)));
    return Number.isInteger(n) && n >= it_nhat ? n : mac_dinh;
  };
  return {
    tu_dong: await caiDatBat(tx, 'EmailCV_TuDong'),
    toi_da_thang: await so('EmailCV_ToiDaThang', 3, 1),
    cach_ngay: await so('EmailCV_CachNgay', 3),
    tu_dong_moi_ngay: await so('EmailCV_TuDongMoiNgay', 40),
    giu_lai: await so('EmailCV_GiuLai', 20),
  };
}

/* ===================== Dữ liệu ===================== */

/** Mẫu của việc: theo id, việc cũ chỉ có mã thì theo mã. */
export async function mauCuaViec(tx: DbOrTx, cv: CongViecRow): Promise<MauViecRow | null> {
  const dk = cv.mauCongViecId
    ? eq(mauCongViec.id, cv.mauCongViecId)
    : cv.mauCongViecCode
      ? eq(mauCongViec.code, cv.mauCongViecCode)
      : null;
  if (!dk) return null;
  const [m] = await tx
    .select()
    .from(mauCongViec)
    .where(and(dk, isNull(mauCongViec.deletedAt)));
  return m ?? null;
}

/** `mk_key_`: mã mẫu của việc; việc tạo tay thì null (chống trùng theo chính việc). */
export const maMau = (cv: CongViecRow, mau: MauViecRow | null) =>
  cv.mauCongViecCode ?? mau?.code ?? null;

/** `mk_logs_`: các lần đã gửi (không tính lần lỗi) cùng khách và cùng mẫu trong tháng. */
export async function lichSuThang(
  tx: DbOrTx,
  cv: CongViecRow & { khachHangId: string },
  mauCode: string | null,
  thang: string,
) {
  const rows = await tx
    .select()
    .from(congViecEmailKh)
    .where(
      and(
        eq(congViecEmailKh.khachHangId, cv.khachHangId),
        eq(congViecEmailKh.thang, thang),
        isNull(congViecEmailKh.deletedAt),
      ),
    );
  return lich_su_cung_viec(
    rows.map((r) => ({
      cong_viec_id: r.congViecId ?? '',
      khach_hang_id: cv.khachHangId,
      mau_code: r.mauCongViecCode,
      thang,
      luc: r.luc ?? r.createdAt,
      ket_qua: r.ketQua,
    })),
    { id: cv.id, khach_hang_id: cv.khachHangId, mau_code: mauCode },
    thang,
  );
}

const hopLe = (s: string | null | undefined) => {
  const t = (s ?? '').trim();
  return la_dia_chi(t) ? t.toLowerCase() : null;
};

/**
 * `Leads.js:kh_mailTo_`: người liên hệ bật nhận thông báo → email hồ sơ khách (giữ nguyên chữ đã nhập) → email
 * người liên hệ chính. Khách không có địa chỉ thì không có trong kết quả.
 */
export async function nguoiNhanMacDinh(
  tx: DbOrTx,
  khachIds: readonly string[],
): Promise<Map<string, string>> {
  const ra = new Map<string, string>();
  if (!khachIds.length) return ra;
  const ids = [...new Set(khachIds)];
  const nhan = await tx
    .select({ khach: khLienHe.khachHangId, email: lienHe.email })
    .from(khLienHe)
    .innerJoin(lienHe, eq(lienHe.id, khLienHe.lienHeId))
    .where(
      and(
        inArray(khLienHe.khachHangId, ids),
        eq(khLienHe.nhanTb, true),
        isNull(khLienHe.deletedAt),
        isNull(lienHe.deletedAt),
      ),
    )
    .orderBy(asc(khLienHe.code));
  const ds = new Map<string, Set<string>>();
  for (const r of nhan) {
    const e = hopLe(r.email);
    if (e) ds.set(r.khach!, (ds.get(r.khach!) ?? new Set()).add(e));
  }
  for (const [k, v] of ds) ra.set(k, [...v].slice(0, TOI_DA_NGUOI_NHAN).join(', '));
  const con = ids.filter((id) => !ra.has(id));
  if (!con.length) return ra;
  const hoSo = await tx
    .select({ id: khachHang.id, email: khachHang.email, lh: lienHe.email })
    .from(khachHang)
    .leftJoin(lienHe, and(eq(lienHe.id, khachHang.lienHeId), isNull(lienHe.deletedAt)))
    .where(inArray(khachHang.id, con));
  for (const r of hoSo) {
    const e = r.email?.trim() || hopLe(r.lh);
    if (e) ra.set(r.id, e);
  }
  return ra;
}

/** `bs_noRows_` + `bs_noCtx_`: khoản nợ việc đã gắn; chưa gắn thì theo tên việc "Thông báo nộp …". */
async function bienThongBaoNop(
  tx: DbOrTx,
  cv: CongViecRow & { khachHangId: string },
  mau: MauViecRow | null,
  kh: { ten_dn: string | null; mst: string | null },
  homNay: string,
): Promise<BienThongBaoNop> {
  const gan = await tx
    .select({ loai: congViecKhoanNo.loai, id: congViecKhoanNo.khoanNoId })
    .from(congViecKhoanNo)
    .where(eq(congViecKhoanNo.congViecId, cv.id));
  const theoTen = gan.length
    ? null
    : (loai_thong_bao_nop(cv.tieuDe) ?? loai_thong_bao_nop(mau?.tenViec));
  const can = (loai: LoaiKhoanNop) =>
    gan.length ? gan.some((g) => g.loai === loai) : theoTen === loai;
  const ids = (loai: LoaiKhoanNop) => gan.filter((g) => g.loai === loai).map((g) => g.id);

  const thue = can('thue')
    ? await tx
        .select()
        .from(noThue)
        .where(
          and(
            eq(noThue.khachHangId, cv.khachHangId),
            isNull(noThue.deletedAt),
            gan.length ? inArray(noThue.id, ids('thue')) : undefined,
          ),
        )
    : [];
  const bh = can('bao_hiem')
    ? await tx
        .select()
        .from(noBaoHiem)
        .where(
          and(
            eq(noBaoHiem.khachHangId, cv.khachHangId),
            isNull(noBaoHiem.deletedAt),
            gan.length ? inArray(noBaoHiem.id, ids('bao_hiem')) : undefined,
          ),
        )
    : [];
  if (!thue.length && !bh.length) return {};
  const coQuan = await tx
    .select()
    .from(coQuanQuanLy)
    .where(and(eq(coQuanQuanLy.khachHangId, cv.khachHangId), isNull(coQuanQuanLy.deletedAt)))
    .orderBy(asc(coQuanQuanLy.thuTu), asc(coQuanQuanLy.code));
  const n = (x: string | number | null) => Number(x ?? 0);
  const tyLe = Number((await caiDatChu(tx, 'KPCD_TyLe', '2')).replace(',', '.'));
  return bien_thong_bao_nop({
    khoan: [
      ...thue.map((r) => ({
        loai: 'thue' as const,
        loai_thue: r.loaiThue ? (nhan_enum('LOAI_THUE', r.loaiThue) ?? r.loaiThue) : null,
        khoan: null,
        ky: r.ky,
        con_no: n(r.conNo),
        tien_phat: n(r.tienPhat),
        so_lao_dong: 0,
        quy_luong: 0,
        han_nop: r.hanNop,
      })),
      ...bh.map((r) => ({
        loai: 'bao_hiem' as const,
        loai_thue: null,
        khoan: r.khoan,
        ky: r.ky,
        con_no: n(r.conNo),
        tien_phat: 0,
        so_lao_dong: r.soLaoDong ?? 0,
        quy_luong: n(r.quyLuong),
        han_nop: r.hanNop,
      })),
    ],
    co_quan: coQuan.map((r) => ({
      loai: r.loai,
      ten_co_quan: r.tenCoQuan,
      ma_co_quan: r.maCoQuan,
      ma_don_vi: r.maDonVi,
      cu_phap_nop: r.cuPhapNop,
      tai_khoan: Array.isArray(r.taiKhoan) ? (r.taiKhoan as { so?: string }[]) : [],
    })),
    khach: kh,
    ty_le_kpcd: tyLe > 0 && tyLe <= 10 ? tyLe : 2,
    hom_nay: homNay,
  });
}

/** Mẫu dùng số tiền nợ ngoài dòng điều kiện: thiếu dữ liệu thì thư ra chỗ trống. */
export function mau_can_so_no(mau: MauViecRow | null): boolean {
  const s = `${mau?.emailKhTieuDe ?? ''}\n${mau?.emailKhNoiDung ?? ''}`
    .replace(/^\?\{\{\w+\}\}.*$/gm, '')
    .replace(/\?\{\{\w+\}\}\[[^\]]*\]/g, '');
  return /\{\{(NoCanNop|TongNo)\}\}/.test(s);
}

export interface NgoCanhGui {
  readonly webUrl: string;
  readonly homNay: string;
  /** Người mảng Pháp lý không xem nợ thuế, BHXH (`ho-so`). */
  readonly xemNo: boolean;
}

export interface BanNhap {
  tieu_de: string;
  noi_dung: string;
  du_lieu: DuLieuMau;
  /** Mẫu cần số nợ mà không lấy được. */
  thieu_so_no: boolean;
  ten_khach: string | null;
  trang_thai_khach: string | null;
  /** Người thực hiện việc, không có thì nhân viên phụ trách khách. */
  nhan_vien: { ho_ten: string | null; sdt: string | null; email: string | null } | null;
}

/** `mk_ctx_` + phần dựng nội dung của `mk_status_`. */
export async function dungBanNhap(
  tx: DbOrTx,
  cv: CongViecRow & { khachHangId: string },
  mau: MauViecRow | null,
  lan: number,
  nc: NgoCanhGui,
): Promise<BanNhap> {
  const [kh] = await tx.select().from(khachHang).where(eq(khachHang.id, cv.khachHangId));
  const checklist = await tx
    .select({ ten: congViecChecklist.noiDung, xong: congViecChecklist.xong })
    .from(congViecChecklist)
    .where(eq(congViecChecklist.congViecId, cv.id))
    .orderBy(asc(congViecChecklist.stt));
  const chungTu = cv.ky
    ? await tx
        .select({ loai: hoSoChungTu.loaiChungTu, tt: hoSoChungTu.trangThai })
        .from(hoSoChungTu)
        .where(
          and(
            eq(hoSoChungTu.khachHangId, cv.khachHangId),
            eq(hoSoChungTu.ky, cv.ky),
            isNull(hoSoChungTu.deletedAt),
          ),
        )
        .orderBy(asc(hoSoChungTu.code))
    : [];
  const nvId = cv.nguoiThucHien ?? kh?.nvPhuTrach ?? null;
  const [nv] = nvId
    ? await tx
        .select({ ho_ten: users.hoTen, sdt: users.sdt, email: users.email })
        .from(users)
        .where(eq(users.id, nvId))
    : [];
  const no = nc.xemNo
    ? await bienThongBaoNop(
        tx,
        cv,
        mau,
        { ten_dn: kh?.tenDn ?? null, mst: kh?.mst ?? null },
        nc.homNay,
      )
    : {};
  const du_lieu = du_lieu_mau_email({
    khach: {
      ten: kh?.tenDn ?? null,
      mst: kh?.mst ?? null,
      nguoi_dai_dien: kh?.nguoiDaiDien ?? null,
    },
    cong_viec: {
      tieu_de: cv.tieuDe,
      ky: cv.ky,
      han_xu_ly: cv.hanXuLy,
      checklist: checklist.map((c) => ({ ten: c.ten ?? '', xong: c.xong === true })),
    },
    chung_tu: chungTu.map((c) => ({
      loai: c.loai,
      trang_thai: c.tt ?? '',
    })),
    nhan_vien: nv ?? null,
    cong_ty: {
      ten: await caiDatChu(tx, 'TenCongTy'),
      sdt: await caiDatChu(tx, 'SDTCongTy'),
    },
    link_cong_khach: nc.webUrl,
    hom_nay: nc.homNay,
    lan,
    thong_bao_nop: no,
  });
  const nhap = ban_nhap_email(
    mau ? { tieu_de: mau.emailKhTieuDe, noi_dung: mau.emailKhNoiDung } : null,
    du_lieu,
    lan,
  );
  return {
    ...nhap,
    du_lieu,
    thieu_so_no: mau_can_so_no(mau) && !no.TongNo,
    ten_khach: kh?.tenDn ?? null,
    trang_thai_khach: kh?.trangThai ?? null,
    nhan_vien: nv ?? null,
  };
}

/* ===================== Xếp thư (`mk_sendCore_`) ===================== */

export interface ThuKhach {
  cv: CongViecRow & { khachHangId: string };
  mauCode: string | null;
  lan: number;
  thang: string;
  den: string;
  tieu_de: string;
  noi_dung: string;
  kieu: KieuGui;
  /** null = tự động. */
  nguoi: { id: string; email: string | null } | null;
  emailNv: string | null;
  /** Lượt hạn mức phải còn lại sau thư này. */
  chua: number;
}

export type KetQuaXep =
  | { kq: 'da_xep'; id: string; lan: number; ket_qua: string }
  | { kq: 'hang_rao'; id: string; lan: number; ket_qua: string }
  | { kq: 'dia_chi_sai' }
  | { kq: 'het_han_muc' };

export async function xepEmailCongViec(
  tx: DbOrTx,
  cong: EmailSender,
  p: ThuKhach,
): Promise<KetQuaXep> {
  const kiem = cong.kiemNguoiNhan(p.den);
  if (!kiem.ok && kiem.loi === 'dia_chi_sai') return { kq: 'dia_chi_sai' };
  if (kiem.ok) {
    const conLai = await conLaiDeXep(tx, cong.gioiHanNgay);
    if (conLai !== null && conLai - kiem.so < p.chua) return { kq: 'het_han_muc' };
  }
  // Hàng rào chặn: vẫn ghi lần gửi (E36), kết quả "Lỗi" nên không tính vào số lần.
  const ket_qua = kiem.ok ? 'Đang gửi' : 'Lỗi: hàng rào không cho gửi tới địa chỉ này';
  const [row] = await tx
    .insert(congViecEmailKh)
    .values({
      code: await nextCode(tx, 'ops.cong_viec_email_kh'),
      congViecId: p.cv.id,
      khachHangId: p.cv.khachHangId,
      mauCongViecCode: p.mauCode,
      thang: p.thang,
      lanGui: p.lan,
      luc: new Date(),
      nguoiGui: p.nguoi?.id ?? null,
      kieu: p.kieu,
      guiToi: p.den,
      tieuDe: p.tieu_de.slice(0, 250),
      ketQua: ket_qua,
      createdBy: p.nguoi?.id ?? null,
      updatedBy: p.nguoi?.id ?? null,
    })
    .returning({ id: congViecEmailKh.id });
  const id = row!.id;
  if (!kiem.ok) return { kq: 'hang_rao', id, lan: p.lan, ket_qua };
  const replyTo = [p.nguoi?.email, p.emailNv, await caiDatChu(tx, 'EmailCongTy')]
    .map((x) => x?.trim() ?? '')
    .find(la_dia_chi);
  await xepTin(tx, {
    loai: 'email_cong_viec',
    den: p.den,
    soNguoiNhan: kiem.so,
    noiDung: {
      // `StaffOps.js:doc_send_`: tiêu đề mang tên viết tắt của công ty.
      tieu_de: `[${await caiDatChu(tx, 'TenVietTat', 'CRM')}] ${p.tieu_de}`,
      text: p.noi_dung.replace(/\*\*(.+?)\*\*/g, '$1'),
      html: mau_email_sang_html(p.noi_dung),
      ...(replyTo ? { reply_to: replyTo } : {}),
    },
    khachHangId: p.cv.khachHangId,
    doiTuong: 'ops.cong_viec_email_kh',
    doiTuongId: id,
    hetHanLuc: new Date(Date.now() + HAN_GUI_MS),
    createdBy: p.nguoi?.id ?? null,
  });
  return { kq: 'da_xep', id, lan: p.lan, ket_qua };
}

/* ===================== Bước job `email_khach_cong_viec` (`mk_daily_`) ===================== */

export interface KetQuaEmailTuDong {
  bat: boolean;
  da_xep: number;
  bo_qua: number;
  loi: number;
  het_han_muc: boolean;
}

export async function guiEmailCongViecTuDong(
  db: Db,
  cong: EmailSender | null,
  homNay: string,
  webUrl: string,
): Promise<KetQuaEmailTuDong> {
  const cd = await docCaiDatEmailCV(db);
  const kq: KetQuaEmailTuDong = {
    bat: cd.tu_dong,
    da_xep: 0,
    bo_qua: 0,
    loi: 0,
    het_han_muc: false,
  };
  if (!cd.tu_dong || !cong) return kq;
  const ngay = Number(homNay.slice(8, 10));
  const tu = new Date(`${cong_ngay(homNay, -TU_DONG_TRONG_NGAY)}T00:00:00+07:00`);
  const viec = await db
    .select({ cv: congViec, mau: mauCongViec })
    .from(congViec)
    .innerJoin(
      mauCongViec,
      or(
        eq(mauCongViec.id, congViec.mauCongViecId),
        and(isNull(congViec.mauCongViecId), eq(mauCongViec.code, congViec.mauCongViecCode)),
      ),
    )
    .innerJoin(khachHang, eq(khachHang.id, congViec.khachHangId))
    .where(
      and(
        isNull(congViec.deletedAt),
        eq(congViec.luuTru, false),
        or(isNull(congViec.trangThai), notInArray(congViec.trangThai, ['hoan_thanh', 'huy'])),
        gte(congViec.createdAt, tu),
        isNull(mauCongViec.deletedAt),
        eq(mauCongViec.kichHoat, true),
        eq(mauCongViec.emailKhCheDo, CHE_DO_EMAIL.tu_dong),
        sql`trim(coalesce(${mauCongViec.emailKhNoiDung}, '')) <> ''`,
        isNull(khachHang.deletedAt),
        eq(khachHang.trangThai, 'dang_hop_tac'),
      ),
    )
    .orderBy(asc(congViec.createdAt), asc(congViec.code));
  const thang = homNay.slice(0, 7);
  for (const { cv: dau, mau } of viec) {
    if (kq.da_xep >= cd.tu_dong_moi_ngay) break;
    const denNgay = mau.emailKhNgayGui
      ? ngay >= mau.emailKhNgayGui
      : ngay_viet_nam(dau.createdAt) <= homNay;
    if (!denNgay) continue;
    try {
      const r = await db.transaction(async (tx) => {
        await khoaHanMuc(tx);
        const cv = { ...dau, khachHangId: dau.khachHangId! };
        const mauCode = maMau(cv, mau);
        // E33: tự động chỉ gửi lần 1 trong tháng.
        const lichSu = await lichSuThang(tx, cv, mauCode, thang);
        const qt = quy_tac_gui_email(lichSu, new Date(), false, cd);
        if (quyet_dinh_gui_email(qt, 'tu_dong', false) !== 'gui') return 'bo_qua';
        const den = (await nguoiNhanMacDinh(tx, [cv.khachHangId])).get(cv.khachHangId);
        if (!den) return 'bo_qua';
        const nhap = await dungBanNhap(tx, cv, mau, 1, { webUrl, homNay, xemNo: true });
        if (nhap.thieu_so_no || !nhap.noi_dung) return 'bo_qua';
        const x = await xepEmailCongViec(tx, cong, {
          cv,
          mauCode,
          lan: 1,
          thang,
          den,
          tieu_de: nhap.tieu_de,
          noi_dung: nhap.noi_dung,
          kieu: 'Tự động',
          nguoi: null,
          emailNv: nhap.nhan_vien?.email ?? null,
          chua: cd.giu_lai,
        });
        return x.kq;
      });
      if (r === 'da_xep') kq.da_xep++;
      else if (r === 'het_han_muc') {
        kq.het_han_muc = true;
        break;
      } else kq.bo_qua++;
    } catch (e) {
      // Không ghi message: lỗi Postgres có thể kèm giá trị dòng (dữ liệu khách).
      kq.loi++;
      process.stderr.write(
        `Email theo công việc lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua một việc\n`,
      );
    }
  }
  return kq;
}
