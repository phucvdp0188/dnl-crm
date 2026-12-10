/**
 * Sinh việc định kỳ (`Tasks.js:task_generate_`, `task_recurPreview_`): nạp dữ liệu, gọi
 * `lap_ke_hoach_viec_dinh_ky` của `@dnl/domain`, ghi việc, phiếu báo cáo nháp và hồ sơ chứng từ.
 * Dùng chung cho xem trước, chạy tay và job hằng ngày, nên xem trước luôn khớp kết quả chạy thật.
 * Chạy lại không thêm dòng: chống trùng `(khách, mẫu, kỳ)` trên mọi việc chưa xóa, kể cả đã hủy và
 * lưu trữ (Q5), cộng unique `cong_viec_dinh_ky_uq`, `ho_so_chung_tu_uq`.
 */
import {
  chon_quy_trinh,
  chot_co_quy_trinh,
  chuan_hoa_cau_hinh,
  doc_quy_tac_chung_tu,
  ky_va_han_cua_mau,
  lap_ke_hoach_viec_dinh_ky,
  ngay_dau_ky,
  type CauHinhBangViecCu,
  type ChuKyMau,
  type KhachSinhViec,
  type MauViec,
  type ThemBo,
} from '@dnl/domain';
import { and, asc, desc, eq, inArray, isNotNull, isNull, lte, sql, type SQL } from 'drizzle-orm';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { Actor } from '../auth/actor.js';
import { invalid, khoaGhi, outOfScope, tenNguoiDung } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { caiDatChu, ngayLe } from '../common/du-lieu.js';
import { thangTruoc } from '../cong-no/lap-phi.js';
import type { DbOrTx } from '../db/client.js';
import {
  baoCao,
  cauHinhBangViec,
  congViec,
  congViecChecklist,
  danhMuc,
  hoSoChungTu,
  khachHang,
  khDichVu,
  khoaSo,
  mauCongViec,
  pmktThongTin,
  quyTrinhDuyet,
} from '../db/schema/index.js';

export interface YeuCauSinhViec {
  ngay: string;
  mau_ids?: readonly string[];
  khach_hang_ids?: readonly string[];
  nhan_vien_id?: string;
  /** Bỏ qua "ngày sinh việc" trong tháng (vẫn giữ tháng của kỳ quý, năm). */
  bo_qua_ngay_sinh?: boolean;
}

export interface ViecSinh {
  /** null khi xem trước. */
  id: string | null;
  code: string | null;
  khach_hang_id: string;
  ma_khach_hang: string;
  ten_khach_hang: string | null;
  mau_id: string;
  ma_mau: string;
  ky: string;
  han: string;
  tieu_de: string;
  nguoi_thuc_hien: string | null;
  ten_nguoi_thuc_hien: string | null;
  uu_tien: string;
  danh_muc: string | null;
  checklist: string[];
  loai_bc: string | null;
  bao_cao_id: string | null;
}

export interface ThongKeMau {
  mau_id: string;
  code: string;
  ten_viec: string;
  chu_ky: string;
  ky: string | null;
  han: string | null;
  so_viec: number;
  da_co: number;
  /** Vì sao mẫu không sinh ở ngày chạy; null = có sinh. */
  ly_do: 'mau_tat' | 'chua_toi_ngay' | 'khong_phai_thang_sinh' | null;
}

export interface KetQuaSinhViec {
  ngay: string;
  xem_truoc: boolean;
  so_viec: number;
  so_bao_cao: number;
  so_chung_tu: number;
  bo_qua: { da_co: number; khong_khop: number; chua_toi_ngay: number };
  theo_mau: ThongKeMau[];
  viec: ViecSinh[];
  chung_tu: { khach_hang_id: string; ma_khach_hang: string; ky: string; loai_chung_tu: string }[];
}

type Mau = typeof mauCongViec.$inferSelect;
type Khach = typeof khachHang.$inferSelect;

const nguoi = (actor: Actor) => (actor.kind === 'user' ? actor.id : null);
const khoa = (...x: (string | null)[]) => x.join('|');
const laThang = (ky: string) => /^\d{4}-\d{2}$/.test(ky);

export function raMauViec(m: Mau): MauViec {
  return {
    ma: m.code,
    ten_viec: m.tenViec,
    loai_bc: m.loaiBc || null,
    ap_dung_dich_vu: m.apDungDichVu ?? [],
    ap_dung_ky_ke_khai: m.apDungKyKeKhai,
    ap_dung_linh_vuc: m.apDungLinhVuc ?? [],
    chi_khi_co_lao_dong: m.apDungLaoDong,
    chu_ky: m.chuKy as ChuKyMau | null,
    thang_sinh: m.thangSinh,
    ngay_sinh: m.ngaySinh,
    han_ngay: m.hanNgay,
    han_cong_thang: m.hanCongThang,
    uu_tien: m.uuTien,
    kich_hoat: m.kichHoat,
    danh_muc: m.danhMuc,
    checklist: m.checklist ?? [],
  };
}

/** `KhachHang.BoChungTu`, `NhapLieuRieng`: JSON người dùng nhập, có thể sai hình dạng. */
function themBo(v: unknown): ThemBo | null {
  if (!v || typeof v !== 'object') return null;
  const { them, bo } = v as { them?: unknown; bo?: unknown };
  const ds = (x: unknown) => (Array.isArray(x) ? x.map(String) : []);
  return { them: ds(them), bo: ds(bo) };
}

const raKhach = (k: Khach): KhachSinhViec => ({
  ma: k.code,
  trang_thai: k.trangThai,
  ngay_bat_dau: k.ngayBatDau,
  ky_ke_khai_thue: k.kyKeKhaiThue,
  co_lao_dong: k.coLaoDong,
  co_xnk: k.coXnk,
  linh_vuc: k.linhVuc,
  nv_phu_trach: k.nvPhuTrach,
  nv_phap_ly: k.nvPhapLy,
  bo_chung_tu: themBo(k.boChungTu),
  nhap_lieu_rieng: themBo(k.nhapLieuRieng),
  ky_ket_xuat: k.kyKetXuat,
  ky_kiem_ke: k.kyKiemKe,
});

/**
 * Cấu hình Bảng việc hiệu lực ở `thang`: dòng `tu_ky` lớn nhất không sau tháng đó (Q11). ETL ghi mẫu
 * nhập liệu vào `so` bằng `pmkt_mau`, `pmkt_tu` (bản cấu hình mở rộng) hoặc `pmktMau`, `pmktTu`
 * (chép nguyên hệ cũ); domain đọc tên cũ.
 */
async function cauHinhThang(tx: DbOrTx, thang: string): Promise<CauHinhBangViecCu> {
  const [row] = await tx
    .select()
    .from(cauHinhBangViec)
    .where(lte(cauHinhBangViec.tuKy, thang))
    .orderBy(desc(cauHinhBangViec.tuKy))
    .limit(1);
  if (!row) return {};
  const { pmkt_mau, pmkt_tu, ...so } = (row.so ?? {}) as Record<string, unknown>;
  return {
    ...so,
    ...(typeof pmkt_mau === 'string' ? { pmktMau: pmkt_mau } : {}),
    ...(typeof pmkt_tu === 'string' ? { pmktTu: pmkt_tu } : {}),
    ...(row.nhom ? { nhom: row.nhom } : {}),
    ...(row.cot ? { cot: row.cot } : {}),
    ...(row.buoc ? { buoc: row.buoc } : {}),
    ...(row.duyetMuc ? { duyetMuc: row.duyetMuc } : {}),
  } as CauHinhBangViecCu;
}

async function loaiChungTu(tx: DbOrTx): Promise<string[]> {
  const rows = await tx
    .select({ gt: danhMuc.giaTri })
    .from(danhMuc)
    .where(and(eq(danhMuc.nhom, 'LoaiChungTu'), isNull(danhMuc.deletedAt)))
    .orderBy(sql`length(${danhMuc.code})`, asc(danhMuc.code));
  return [...new Set(rows.map((r) => r.gt))];
}

/**
 * `phamVi`: điều kiện khách trong phạm vi người gọi (`ScopeService.customerCondition`);
 * job hệ thống không truyền. `xemTruoc`: chỉ tính, không ghi.
 */
export async function sinhViecDinhKy(
  tx: DbOrTx,
  audit: AuditService,
  actor: Actor,
  p: YeuCauSinhViec & { xemTruoc: boolean; phamVi?: SQL; ctx?: RequestContext },
): Promise<KetQuaSinhViec> {
  if (!p.xemTruoc) await khoaGhi(tx, 'viec_dinh_ky.sinh');

  const dsMau = await tx
    .select()
    .from(mauCongViec)
    .where(isNull(mauCongViec.deletedAt))
    .orderBy(sql`length(${mauCongViec.code})`, asc(mauCongViec.code));
  const dsKhach = await tx
    .select()
    .from(khachHang)
    .where(and(isNull(khachHang.deletedAt), p.phamVi))
    .orderBy(sql`length(${khachHang.code})`, asc(khachHang.code));
  const mauTheoMa = new Map(dsMau.map((m) => [m.code, m]));
  const khachTheoMa = new Map(dsKhach.map((k) => [k.code, k]));
  const maKhach = new Map(dsKhach.map((k) => [k.id, k.code]));

  const locMau = (p.mau_ids ?? []).map((id) => {
    const m = dsMau.find((x) => x.id === id);
    if (!m) throw invalid('Mẫu việc không tồn tại.');
    return m.code;
  });
  const locKhach = (p.khach_hang_ids ?? []).map((id) => {
    const ma = maKhach.get(id);
    if (!ma) throw outOfScope('Bạn không có quyền với khách hàng này.');
    return ma;
  });

  const khIds = dsKhach.map((k) => k.id);
  const trongKhach = khIds.length > 0;
  const dichVu = trongKhach
    ? await tx
        .select()
        .from(khDichVu)
        .where(and(inArray(khDichVu.khachHangId, khIds), isNull(khDichVu.deletedAt)))
    : [];
  const viecDaCo = trongKhach
    ? await tx
        .select({ kh: congViec.khachHangId, mau: mauCongViec.code, ky: congViec.ky })
        .from(congViec)
        .innerJoin(mauCongViec, eq(mauCongViec.id, congViec.mauCongViecId))
        .where(
          and(
            inArray(congViec.khachHangId, khIds),
            isNotNull(congViec.mauCongViecId),
            isNull(congViec.deletedAt),
          ),
        )
    : [];
  const chungTuDaCo = trongKhach
    ? await tx
        .select({
          kh: hoSoChungTu.khachHangId,
          ky: hoSoChungTu.ky,
          loai: hoSoChungTu.loaiChungTu,
        })
        .from(hoSoChungTu)
        .where(and(inArray(hoSoChungTu.khachHangId, khIds), isNull(hoSoChungTu.deletedAt)))
    : [];
  const pmkt = trongKhach
    ? await tx
        .select({ kh: pmktThongTin.khachHangId, tk: pmktThongTin.taiKhoan })
        .from(pmktThongTin)
        .where(and(inArray(pmktThongTin.khachHangId, khIds), isNull(pmktThongTin.deletedAt)))
    : [];

  const le = await ngayLe(tx);
  const mauSinhChungTu = dsMau.find((m) => m.sinhHoSoChungTu)?.code;
  const cauHinh = chuan_hoa_cau_hinh(
    await cauHinhThang(tx, thangTruoc(p.ngay)),
    dsMau.map((m) => ({
      ma: m.code,
      ten_viec: m.tenViec,
      loai_bc: m.loaiBc,
      danh_muc: m.danhMuc,
      chu_ky: m.chuKy,
      kich_hoat: m.kichHoat,
    })),
    mauSinhChungTu,
  );
  // Khách đã xóa hoặc ngoài phạm vi vẫn giữ chỗ trong danh sách: danh sách rỗng nghĩa là mọi khách.
  const chiKhach = Object.fromEntries(
    dsMau
      .filter((m) => m.chiKhach?.length)
      .map((m) => [m.code, m.chiKhach!.map((id) => maKhach.get(id) ?? id)]),
  );
  const mauViec = dsMau.map(raMauViec);

  const daCo = viecDaCo.map((v) => ({ ma_kh: maKhach.get(v.kh!)!, ma_mau: v.mau, ky: v.ky }));
  // Tháng đã khóa sổ (S7-M2-d) không sinh việc nhập liệu: việc sinh ra sẽ không sửa, không đóng được.
  // Coi như "đã có" để kế hoạch bỏ qua (đếm vào `bo_qua.da_co`).
  if (trongKhach && cauHinh.pmkt_mau) {
    const daKhoa = await tx
      .select({ kh: khoaSo.khachHangId, ky: khoaSo.ky })
      .from(khoaSo)
      .where(
        and(
          inArray(khoaSo.khachHangId, khIds),
          eq(khoaSo.trangThai, 'da_khoa'),
          isNull(khoaSo.deletedAt),
        ),
      );
    for (const k of daKhoa)
      daCo.push({ ma_kh: maKhach.get(k.kh)!, ma_mau: cauHinh.pmkt_mau, ky: k.ky });
  }
  const keHoach = lap_ke_hoach_viec_dinh_ky({
    ngay_chay: p.ngay,
    ngay_le: le,
    ep: p.bo_qua_ngay_sinh ?? false,
    mau: mauViec,
    khach: dsKhach.map(raKhach),
    dich_vu: dichVu.map((s) => ({
      ma_kh: maKhach.get(s.khachHangId)!,
      ma_dv: s.maDv,
      trang_thai: s.trangThai,
      tu_ngay: s.tuNgay,
      den_ngay: s.denNgay,
    })),
    viec_da_co: daCo,
    chung_tu_da_co: chungTuDaCo.map((c) => ({
      ma_kh: maKhach.get(c.kh)!,
      ky: c.ky,
      loai: c.loai,
    })),
    loai_chung_tu: await loaiChungTu(tx),
    quy_tac_chung_tu: doc_quy_tac_chung_tu(await caiDatChu(tx, 'BoChungTu')),
    // Không mẫu nào bật cờ thì không sinh chứng từ (domain mặc định `M01` khi để trống).
    mau_sinh_chung_tu: mauSinhChungTu ?? '-',
    cau_hinh: {
      pmkt_mau: cauHinh.pmkt_mau,
      pmkt_tu: cauHinh.pmkt_tu,
      buoc: cauHinh.buoc,
      chi_khach: chiKhach,
    },
    tai_khoan: Object.fromEntries(pmkt.map((x) => [maKhach.get(x.kh)!, x.tk ?? []])),
    loc: {
      mau: locMau,
      khach: locKhach,
      ...(p.nhan_vien_id ? { nhan_vien: p.nhan_vien_id } : {}),
    },
  });

  const ten = await tenNguoiDung(
    tx,
    keHoach.viec.map((v) => v.nguoi_thuc_hien),
  );
  const dong: ViecSinh[] = keHoach.viec.map((v) => {
    const k = khachTheoMa.get(v.ma_kh)!;
    return {
      id: null,
      code: null,
      khach_hang_id: k.id,
      ma_khach_hang: k.code,
      ten_khach_hang: k.tenDn,
      mau_id: mauTheoMa.get(v.ma_mau)!.id,
      ma_mau: v.ma_mau,
      ky: v.ky,
      han: v.han,
      tieu_de: v.tieu_de,
      nguoi_thuc_hien: v.nguoi_thuc_hien,
      ten_nguoi_thuc_hien: ten(v.nguoi_thuc_hien),
      uu_tien: v.uu_tien,
      danh_muc: v.danh_muc || null,
      checklist: v.checklist,
      loai_bc: v.bao_cao?.loai_bc ?? null,
      bao_cao_id: null,
    };
  });
  // Hồ sơ chứng từ chỉ theo tháng (`ho_so_chung_tu_ky_chk`).
  const chungTu = keHoach.chung_tu
    .filter((c) => laThang(c.ky))
    .map((c) => ({
      khach_hang_id: khachTheoMa.get(c.ma_kh)!.id,
      ma_khach_hang: c.ma_kh,
      ky: c.ky,
      loai_chung_tu: c.loai,
    }));

  const ghi = p.xemTruoc
    ? { viec: dong, chung_tu: chungTu }
    : {
        viec: await ghiViec(tx, audit, actor, p, dong),
        chung_tu: await ghiChungTu(tx, actor, chungTu),
      };
  if (!p.xemTruoc && (ghi.viec.length || ghi.chung_tu.length)) {
    await audit.record(
      {
        actor,
        action: 'viec_dinh_ky.sinh',
        after: {
          ngay: p.ngay,
          so_viec: ghi.viec.length,
          so_chung_tu: ghi.chung_tu.length,
        },
        ...(p.ctx ? { ctx: p.ctx } : {}),
      },
      tx,
    );
  }

  const khachLoc = dsKhach.filter(
    (k) =>
      k.trangThai === 'dang_hop_tac' &&
      (!locKhach.length || locKhach.includes(k.code)) &&
      (!p.nhan_vien_id || k.nvPhuTrach === p.nhan_vien_id || k.nvPhapLy === p.nhan_vien_id),
  );
  const khoaDaCo = new Set(daCo.map((c) => khoa(c.ma_kh, c.ma_mau, c.ky)));
  const theoMau: ThongKeMau[] = mauViec
    .filter((m) => m.chu_ky && m.chu_ky !== 'su_vu' && (!locMau.length || locMau.includes(m.ma)))
    .map((m) => {
      const ky = m.kich_hoat ? ky_va_han_cua_mau(m, p.ngay, le, p.bo_qua_ngay_sinh) : null;
      return {
        mau_id: mauTheoMa.get(m.ma)!.id,
        code: m.ma,
        ten_viec: m.ten_viec,
        chu_ky: m.chu_ky!,
        ky: ky?.ky ?? null,
        han: ky?.han ?? null,
        so_viec: ghi.viec.filter((v) => v.ma_mau === m.ma).length,
        da_co: ky ? khachLoc.filter((k) => khoaDaCo.has(khoa(k.code, m.ma, ky.ky))).length : 0,
        ly_do: !m.kich_hoat
          ? 'mau_tat'
          : ky
            ? null
            : m.chu_ky === 'thang'
              ? 'chua_toi_ngay'
              : 'khong_phai_thang_sinh',
      };
    });

  return {
    ngay: p.ngay,
    xem_truoc: p.xemTruoc,
    so_viec: ghi.viec.length,
    so_bao_cao: ghi.viec.filter((v) => v.loai_bc).length,
    so_chung_tu: ghi.chung_tu.length,
    bo_qua: keHoach.bo_qua,
    theo_mau: theoMau,
    viec: ghi.viec,
    chung_tu: ghi.chung_tu,
  };
}

/** Việc, checklist và phiếu báo cáo nháp nối hai chiều. Trả các việc thực sự tạo. */
async function ghiViec(
  tx: DbOrTx,
  audit: AuditService,
  actor: Actor,
  p: { ngay: string; ctx?: RequestContext },
  ds: readonly ViecSinh[],
): Promise<ViecSinh[]> {
  const quyTrinh = (
    await tx.select().from(quyTrinhDuyet).where(isNull(quyTrinhDuyet.deletedAt))
  ).map((q) => ({
    loai_bc: q.loaiBc,
    tinh_trang_ps: q.tinhTrangPs,
    duyet_tn: q.duyetTn,
    duyet_gd: q.duyetGd,
    duyet_kh: q.duyetKh,
    xac_nhan_sau_nop: q.xacNhanSauNop,
    nop_cq: q.nopCq,
    cho_chap_nhan: q.choChapNhan,
    bat_buoc_file: q.batBuocFile,
  }));
  const by = nguoi(actor);
  const tao: ViecSinh[] = [];
  for (const v of ds) {
    const [row] = await tx
      .insert(congViec)
      .values({
        code: await nextCode(tx, 'ops.cong_viec'),
        khachHangId: v.khach_hang_id,
        tieuDe: v.tieu_de,
        danhMuc: v.danh_muc,
        loai: 'dinh_ky',
        mauCongViecId: v.mau_id,
        mauCongViecCode: v.ma_mau,
        ky: v.ky,
        ngayDauKy: ngay_dau_ky(v.ky),
        hanXuLy: v.han,
        nguoiThucHien: v.nguoi_thuc_hien,
        uuTien: v.uu_tien,
        trangThai: 'chua_bat_dau',
        tienDo: '0',
        createdBy: by,
        updatedBy: by,
      })
      .onConflictDoNothing()
      .returning({ id: congViec.id, code: congViec.code });
    if (!row) continue;
    if (v.checklist.length) {
      await tx
        .insert(congViecChecklist)
        .values(v.checklist.map((noiDung, i) => ({ congViecId: row.id, stt: i + 1, noiDung })));
    }
    let baoCaoId: string | null = null;
    if (v.loai_bc) {
      const co = chot_co_quy_trinh(chon_quy_trinh(quyTrinh, v.loai_bc, 'co_phat_sinh'));
      const [bc] = await tx
        .insert(baoCao)
        .values({
          code: await nextCode(tx, 'ops.bao_cao'),
          khachHangId: v.khach_hang_id,
          loaiBc: v.loai_bc,
          ky: v.ky,
          ngayDauKy: ngay_dau_ky(v.ky),
          tinhTrangPs: 'co_phat_sinh',
          congViecId: row.id,
          nguoiLap: v.nguoi_thuc_hien,
          ngayLap: p.ngay,
          hanNop: v.han,
          trangThai: 'nhap',
          canDuyetGd: co.can_duyet_gd,
          canDuyetKh: co.can_duyet_kh,
          canXacNhan: co.can_xac_nhan,
          canNopCq: co.can_nop_cq,
          canChapNhan: co.can_chap_nhan,
          createdBy: by,
          updatedBy: by,
        })
        .returning({ id: baoCao.id, code: baoCao.code });
      baoCaoId = bc!.id;
      await tx
        .update(congViec)
        .set({ baoCaoId, baoCaoCode: bc!.code })
        .where(eq(congViec.id, row.id));
    }
    await audit.record(
      {
        actor,
        action: 'cong_viec.sinh_dinh_ky',
        entity: 'ops.cong_viec',
        entityId: row.id,
        after: { code: row.code, mau: v.ma_mau, ky: v.ky, bao_cao_id: baoCaoId },
        ...(p.ctx ? { ctx: p.ctx } : {}),
      },
      tx,
    );
    tao.push({ ...v, id: row.id, code: row.code, bao_cao_id: baoCaoId });
  }
  return tao;
}

async function ghiChungTu(
  tx: DbOrTx,
  actor: Actor,
  ds: KetQuaSinhViec['chung_tu'],
): Promise<KetQuaSinhViec['chung_tu']> {
  const tao: KetQuaSinhViec['chung_tu'] = [];
  for (const c of ds) {
    const [row] = await tx
      .insert(hoSoChungTu)
      .values({
        code: await nextCode(tx, 'ops.ho_so_chung_tu'),
        khachHangId: c.khach_hang_id,
        ky: c.ky,
        loaiChungTu: c.loai_chung_tu,
        trangThai: 'chua_nhan',
        createdBy: nguoi(actor),
        updatedBy: nguoi(actor),
      })
      .onConflictDoNothing()
      .returning({ id: hoSoChungTu.id });
    if (row) tao.push(c);
  }
  return tao;
}
