/**
 * Lập phí tháng và tính lại công nợ: nối hàm thuần `lap_cong_no_thang`, `tinh_lai_cong_no`
 * (`Billing.js:debt_generate_`, `debt_recalc_`) với bảng `fin.cong_no`. Dùng chung cho API
 * (người dùng có `CN_LAP`), job hằng ngày (system actor) và lưu hóa đơn tháng.
 * Phạm vi khách do phía gọi lọc; mảng nghiệp vụ (ADR-007 mục 6) lọc ở đây khi actor là người dùng.
 * Mọi lệnh ghi (lập phí, tính lại, lưu hóa đơn tháng) giữ khóa `cong_no.lap` trước khi nạp bối cảnh,
 * để hóa đơn tháng lưu giữa lúc lập phí không làm dòng bậc thang mới lập kẹt "chờ số liệu".
 */
import {
  ky_lien_quan,
  lap_cong_no_thang,
  quy_cua_thang,
  thuoc_mang,
  tinh_lai_cong_no,
  type DichVuKhach,
  type DongGiaDichVu,
  type CongNoDaCo,
  type Ky,
  type KyThu,
  type LyDoBoQuaLapPhi,
  type TrangThaiCongNo,
} from '@dnl/domain';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { Actor } from '../auth/actor.js';
import { khoaGhi, mangCuaActor } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import type { DbOrTx } from '../db/client.js';
import { congNo, khachHang, khDichVu } from '../db/schema/index.js';
import { mangCongNo } from '../scope/mang-sql.js';
import { napBoiCanh } from './boi-canh.js';
import { dienGiai, soTienDong, type CongNoRow } from './cong-no-view.js';

const nguoi = (actor: Actor) => (actor.kind === 'user' ? actor.id : null);
/** Mảng của người dùng; actor hệ thống (job) không giới hạn. */
const mangCua = (actor: Actor) => (actor.kind === 'user' ? mangCuaActor(actor) : null);

/**
 * Dịch vụ của khách thuộc mảng (nhóm dịch vụ của dòng danh mục chung, giống `mangCongNo`):
 * người mảng này không lập phí dịch vụ riêng của mảng kia.
 */
function locDichVuTheoMang(
  ds: readonly DichVuKhach[],
  gia: readonly DongGiaDichVu[],
  actor: Actor,
): DichVuKhach[] {
  const mang = mangCua(actor);
  if (!mang) return [...ds];
  // `gia` đã theo thứ tự mã; dòng chung (không khách, không lĩnh vực) được ưu tiên.
  const nhom = new Map<string, string | null>();
  for (const g of gia) {
    if (g.khach_hang_id === null && g.linh_vuc === null && !nhom.has(g.ma_dv)) {
      nhom.set(g.ma_dv, g.nhom_dv ?? null);
    }
  }
  for (const g of gia) if (!nhom.has(g.ma_dv)) nhom.set(g.ma_dv, g.nhom_dv ?? null);
  return ds.filter((s) => thuoc_mang(mang, 'NhomDV', nhom.get(s.ma_dv) ?? null));
}

export interface DongDuKien {
  khach_hang_id: string;
  ma_khach_hang: string | null;
  ten_khach_hang: string | null;
  kh_dich_vu_id: string;
  ma_dv: string;
  ky: string;
  so_luong_hd: number | null;
  don_gia: number;
  phu_thu: number;
  giam_gia: number;
  so_tien: number;
  thue_vat: string | null;
  tien_vat: number;
  tong_tien: number;
  han_tt: string;
  trang_thai: string;
  quy_thu: string | null;
  dien_giai: string;
}

export interface KetQuaLap {
  ky: Ky;
  xem_truoc: boolean;
  so_dong: number;
  tong_tien: number;
  dong: (DongDuKien & { id: string | null; code: string | null })[];
  bo_qua: { kh_dich_vu_id: string; khach_hang_id: string; ma_dv: string; ly_do: LyDoBoQuaLapPhi }[];
  dich_vu_ket_thuc: { kh_dich_vu_id: string; den_ngay: string }[];
}

/** Lý do bỏ qua chỉ để thông tin, không đáng báo (dịch vụ đã ngừng từ trước, chu kỳ không tới kỳ). */
const BO_QUA_IM_LANG = new Set<LyDoBoQuaLapPhi>([
  'dich_vu_ket_thuc',
  'chu_ky_khong_lap',
  'mot_lan_da_lap',
  'ngoai_hieu_luc',
]);

/**
 * Dòng đã có dùng để chống trùng (Q6, Q19): mọi dòng chưa xóa của kỳ tháng, quý, năm chứa tháng
 * (kể cả `nhap_tay`, `luu_tru`), và mọi dòng phí định kỳ của các dịch vụ "1 lần".
 */
async function congNoDaCo(
  tx: DbOrTx,
  thang: Ky,
  khachIds: readonly string[] | null,
  dvMotLan: readonly string[],
): Promise<CongNoDaCo[]> {
  const cacKy = [thang, quy_cua_thang(thang), thang.slice(0, 4)];
  return tx
    .select({
      khach_hang_id: congNo.khachHangId,
      ma_dv: congNo.maDv,
      ky: congNo.ky,
      kh_dich_vu_id: congNo.khDichVuId,
    })
    .from(congNo)
    .where(
      and(
        isNull(congNo.deletedAt),
        khachIds ? inArray(congNo.khachHangId, [...khachIds]) : undefined,
        or(
          inArray(congNo.ky, cacKy),
          dvMotLan.length ? inArray(congNo.khDichVuId, [...dvMotLan]) : undefined,
        ),
      ),
    );
}

/**
 * `debt_generate_` cho một tháng. `xemTruoc`: chỉ tính, không ghi.
 * Ghi: khóa `cong_no.lap`, tạo dòng, đóng dịch vụ "1 lần", ghi nhật ký. Chạy lại không tạo thêm dòng
 * (chống trùng theo khóa khách + mã dịch vụ + kỳ, và unique `cong_no_phi_dinh_ky_uq`).
 */
export async function lapPhiThang(
  tx: DbOrTx,
  audit: AuditService,
  actor: Actor,
  p: { thang: Ky; khachIds: readonly string[] | null; xemTruoc: boolean; ctx?: RequestContext },
): Promise<KetQuaLap> {
  if (!p.xemTruoc) {
    await khoaGhi(tx, 'cong_no.lap');
  }
  const bc = await napBoiCanh(tx, p.thang, p.khachIds);
  bc.dich_vu_khach = locDichVuTheoMang(bc.dich_vu_khach, bc.boi_canh.gia_dich_vu, actor);
  const motLan = new Set(
    bc.boi_canh.gia_dich_vu.filter((g) => g.chu_ky_thu === 'mot_lan').map((g) => g.ma_dv),
  );
  const dvMotLan = bc.dich_vu_khach.filter((s) => motLan.has(s.ma_dv)).map((s) => s.id);
  const kq = lap_cong_no_thang({
    thang: p.thang,
    khach: bc.khach,
    dich_vu_khach: bc.dich_vu_khach,
    cong_no_da_co: await congNoDaCo(tx, p.thang, p.khachIds, dvMotLan),
    boi_canh: bc.boi_canh,
    ngay_le: bc.ngay_le,
  });

  const khIds = [...new Set(kq.dong.map((d) => d.khach_hang_id))];
  const kh = new Map(
    (khIds.length
      ? await tx
          .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, khIds))
      : []
    ).map((k) => [k.id, k]),
  );
  const dvTheoId = new Map(bc.dich_vu_khach.map((s) => [s.id, s]));

  const dong: KetQuaLap['dong'] = [];
  for (const d of kq.dong) {
    const du_kien: DongDuKien = {
      khach_hang_id: d.khach_hang_id,
      ma_khach_hang: kh.get(d.khach_hang_id)?.code ?? null,
      ten_khach_hang: kh.get(d.khach_hang_id)?.ten ?? null,
      kh_dich_vu_id: d.kh_dich_vu_id,
      ma_dv: d.ma_dv,
      ky: d.ky,
      so_luong_hd: d.so_luong_hd,
      don_gia: d.don_gia,
      phu_thu: d.phu_thu,
      giam_gia: d.giam_gia,
      so_tien: d.so_tien,
      thue_vat: d.thue_vat,
      tien_vat: d.tien_vat,
      tong_tien: d.tong_tien,
      han_tt: d.han_tt,
      trang_thai: d.trang_thai,
      quy_thu: d.quy_thu,
      dien_giai: dienGiai(d.ten_dv, d.ky, d.chi_tiet, d.quy_thu),
    };
    if (p.xemTruoc) {
      dong.push({ ...du_kien, id: null, code: null });
      continue;
    }
    const [row] = await tx
      .insert(congNo)
      .values({
        code: await nextCode(tx, 'fin.cong_no'),
        khachHangId: d.khach_hang_id,
        nguon: 'phi_dinh_ky',
        khDichVuId: d.kh_dich_vu_id,
        maDv: d.ma_dv,
        ky: d.ky,
        loaiKy: d.loai_ky,
        ngayDauKy: d.ngay_dau_ky,
        soLuongHd: d.so_luong_hd,
        donGia: String(d.don_gia),
        phuThu: String(d.phu_thu),
        giamGia: String(d.giam_gia),
        soTien: String(d.so_tien),
        thueVat: d.thue_vat,
        tienVat: String(d.tien_vat),
        tongTien: String(d.tong_tien),
        hanTt: d.han_tt,
        trangThai: d.trang_thai,
        quyThu: d.quy_thu,
        dienGiai: du_kien.dien_giai,
        createdBy: nguoi(actor),
        updatedBy: nguoi(actor),
      })
      .onConflictDoNothing()
      .returning();
    if (!row) continue;
    dong.push({ ...du_kien, id: row.id, code: row.code });
    await audit.record(
      {
        actor,
        action: 'cong_no.lap',
        entity: 'fin.cong_no',
        entityId: row.id,
        after: { code: row.code, ky: row.ky, ma_dv: row.maDv, tong_tien: row.tongTien },
        ...(p.ctx ? { ctx: p.ctx } : {}),
      },
      tx,
    );
  }

  const ketThuc: KetQuaLap['dich_vu_ket_thuc'] = [];
  for (const k of kq.dich_vu_ket_thuc) {
    // Chỉ đóng dịch vụ đã thực sự lập dòng ở lần này.
    if (!p.xemTruoc && !dong.some((d) => d.kh_dich_vu_id === k.id && d.id)) continue;
    ketThuc.push({ kh_dich_vu_id: k.id, den_ngay: k.den_ngay });
    if (p.xemTruoc) continue;
    const [cu] = await tx
      .update(khDichVu)
      .set({
        trangThai: 'ket_thuc',
        denNgay: k.den_ngay,
        version: sql`${khDichVu.version} + 1`,
        updatedAt: new Date(),
        updatedBy: nguoi(actor),
      })
      .where(eq(khDichVu.id, k.id))
      .returning({ id: khDichVu.id });
    if (cu) {
      await audit.record(
        {
          actor,
          action: 'kh_dich_vu.ket_thuc_mot_lan',
          entity: 'crm.kh_dich_vu',
          entityId: k.id,
          after: { trang_thai: 'ket_thuc', den_ngay: k.den_ngay },
        },
        tx,
      );
    }
  }

  return {
    ky: p.thang,
    xem_truoc: p.xemTruoc,
    so_dong: dong.length,
    tong_tien: dong.reduce((a, d) => a + d.tong_tien, 0),
    dong,
    bo_qua: kq.bo_qua
      .filter((b) => !BO_QUA_IM_LANG.has(b.ly_do))
      .map((b) => {
        const s = dvTheoId.get(b.kh_dich_vu_id);
        return {
          kh_dich_vu_id: b.kh_dich_vu_id,
          khach_hang_id: s?.khach_hang_id ?? '',
          ma_dv: s?.ma_dv ?? '',
          ly_do: b.ly_do,
        };
      }),
    dich_vu_ket_thuc: ketThuc,
  };
}

export interface DongTinhLai {
  id: string;
  code: string;
  ky: string;
  ma_dv: string | null;
  thay_doi: boolean;
  cu: ReturnType<typeof soTienDong>;
  moi: ReturnType<typeof soTienDong>;
}

export interface KetQuaTinhLai {
  khach_hang_id: string;
  ky: string;
  xem_truoc: boolean;
  so_dong_doi: number;
  dong: DongTinhLai[];
}

/**
 * `debt_recalc_(maKH, ky)`: tính lại các dòng chưa thu đủ của khách trong kỳ (tháng kéo theo quý,
 * và năm nếu là tháng 12). Khóa các dòng `FOR UPDATE` (theo id) để không lệch với ghi nhận thu.
 * Dòng lưu trữ không tính lại (hệ cũ chỉ tính trên sheet `CongNo`).
 */
export async function tinhLaiKhach(
  tx: DbOrTx,
  audit: AuditService,
  actor: Actor,
  p: { khachHangId: string; ky: KyThu; xemTruoc: boolean; ctx?: RequestContext },
): Promise<KetQuaTinhLai> {
  if (!p.xemTruoc) {
    await khoaGhi(tx, 'cong_no.lap');
  }
  const thangGoc = (/^\d{4}-\d{2}$/.test(p.ky) ? p.ky : `${p.ky.slice(0, 4)}-12`) as Ky;
  const bc = await napBoiCanh(tx, thangGoc, [p.khachHangId]);
  const khach = bc.khach[0];
  const out: KetQuaTinhLai = {
    khach_hang_id: p.khachHangId,
    ky: p.ky,
    xem_truoc: p.xemTruoc,
    so_dong_doi: 0,
    dong: [],
  };
  if (!khach) return out;

  const rows = await tx
    .select()
    .from(congNo)
    .where(
      and(
        eq(congNo.khachHangId, p.khachHangId),
        isNull(congNo.deletedAt),
        eq(congNo.luuTru, false),
        inArray(congNo.ky, ky_lien_quan(p.ky)),
        mangCongNo(mangCua(actor)),
      ),
    )
    .orderBy(congNo.id)
    .for('update');
  const patches = tinh_lai_cong_no({
    khach,
    ky: p.ky,
    cong_no: rows.map((r) => ({
      id: r.id,
      khach_hang_id: r.khachHangId,
      ky: r.ky as KyThu,
      ma_dv: r.maDv,
      kh_dich_vu_id: r.khDichVuId,
      da_thu: Number(r.daThu),
      giam_tru: Number(r.giamTru),
      trang_thai: r.trangThai as TrangThaiCongNo,
      han_tt: r.hanTt,
    })),
    dich_vu_khach: bc.dich_vu_khach,
    boi_canh: bc.boi_canh,
    ngay_le: bc.ngay_le,
  });
  const theoId = new Map(rows.map((r) => [r.id, r]));

  for (const pt of patches) {
    const r = theoId.get(pt.id)!;
    const cu = soTienDong(r);
    const moi = {
      so_luong_hd: pt.so_luong_hd,
      don_gia: pt.don_gia,
      phu_thu: pt.phu_thu,
      giam_gia: pt.giam_gia,
      so_tien: pt.so_tien,
      thue_vat: pt.thue_vat,
      tien_vat: pt.tien_vat,
      tong_tien: pt.tong_tien,
      con_lai: pt.con_lai,
      trang_thai: pt.trang_thai,
      han_tt: pt.han_tt ?? r.hanTt,
      quy_thu: pt.quy_thu,
    };
    const thay_doi = (Object.keys(moi) as (keyof typeof moi)[]).some((k) => moi[k] !== cu[k]);
    out.dong.push({ id: r.id, code: r.code, ky: r.ky, ma_dv: r.maDv, thay_doi, cu, moi });
    if (!thay_doi) continue;
    out.so_dong_doi++;
    if (p.xemTruoc) continue;
    await ghiTinhLai(tx, audit, actor, r, moi, dienGiai(pt.ten_dv, r.ky, pt.chi_tiet, pt.quy_thu), p.ctx); // prettier-ignore
  }
  return out;
}

async function ghiTinhLai(
  tx: DbOrTx,
  audit: AuditService,
  actor: Actor,
  r: CongNoRow,
  moi: ReturnType<typeof soTienDong>,
  dien_giai: string,
  ctx: RequestContext | undefined,
) {
  await tx
    .update(congNo)
    .set({
      soLuongHd: moi.so_luong_hd,
      donGia: String(moi.don_gia),
      phuThu: String(moi.phu_thu),
      giamGia: String(moi.giam_gia),
      soTien: String(moi.so_tien),
      thueVat: moi.thue_vat,
      tienVat: String(moi.tien_vat),
      tongTien: String(moi.tong_tien),
      trangThai: moi.trang_thai,
      hanTt: moi.han_tt,
      quyThu: moi.quy_thu,
      // Dòng nhập tay giữ diễn giải của người nhập.
      ...(r.nguon === 'phi_dinh_ky' ? { dienGiai: dien_giai } : {}),
      version: r.version + 1,
      updatedAt: new Date(),
      updatedBy: nguoi(actor),
    })
    .where(eq(congNo.id, r.id));
  await audit.record(
    {
      actor,
      action: 'cong_no.tinh_lai',
      entity: 'fin.cong_no',
      entityId: r.id,
      before: soTienDong(r),
      after: moi,
      ...(ctx ? { ctx } : {}),
    },
    tx,
  );
}

/** Kỳ tháng trước của ngày (job lập phí cho tháng trước, như `chayHangNgay`). */
export function thangTruoc(ngay: string): Ky {
  const y = Number(ngay.slice(0, 4));
  const m = Number(ngay.slice(5, 7));
  const [yy, mm] = m === 1 ? [y - 1, 12] : [y, m - 1];
  return `${yy}-${String(mm).padStart(2, '0')}` as Ky;
}
