/**
 * Báo cáo công việc (`StaffOps.js:nv_stats_`): đổi `SoLieu` đã chụp sang khóa của hệ mới. Số giữ
 * nguyên, không tính lại; nhãn trạng thái việc, báo cáo đổi sang mã.
 */
import { ma_enum, type TenEnum } from '@dnl/domain';
import { chuan_thoi_diem } from '../chuan-hoa.js';
import type { NguCanh } from '../mapping/quy-tac.js';
import type { BanGhi } from './transform.js';

type O = Record<string, unknown>;

const obj = (v: unknown): O =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as O) : {};
const ds = (v: unknown): O[] => (Array.isArray(v) ? v.map(obj) : []);
const chu = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const hoac_null = (v: unknown) => chu(v) || null;
const so = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const trang_thai = (ten: TenEnum, v: unknown) => ma_enum(ten, chu(v)) ?? hoac_null(v);

const dong_viec = (r: O) => ({
  ma: chu(r.MaCV),
  ma_kh: hoac_null(r.MaKH),
  ten_kh: hoac_null(r.TenKH),
  tieu_de: hoac_null(r.TieuDe),
  danh_muc: chu(r.DanhMuc),
  han_xu_ly: hoac_null(r.HanXuLy),
  ngay_hoan_thanh: hoac_null(r.NgayHoanThanh),
  trang_thai: trang_thai('TT_CV', r.TrangThai),
  tien_do: so(r.TienDo),
  qua_han: r.QuaHan === true,
});

export function chuyen_so_lieu(cu: unknown, tu: string, den: string) {
  const s = obj(cu);
  const kh = obj(s.khach);
  const cv = obj(s.congViec);
  const bc = obj(s.baoCao);
  const tc = obj(s.taiChinh);
  return {
    tu: chu(s.tu) || tu,
    den: chu(s.den) || den,
    tinh_luc: chuan_thoi_diem(chu(s.tinhLuc)).gia_tri ?? `${den}T00:00:00+07:00`,
    khach: { tong: so(kh.tong), dang_hop_tac: so(kh.dangHopTac) },
    cong_viec: {
      hoan_thanh: so(cv.hoanThanh),
      dung_han: so(cv.dungHan),
      ty_le_dung_han:
        cv.tyLeDungHan === null || cv.tyLeDungHan === undefined ? null : so(cv.tyLeDungHan),
      moi_giao: so(cv.moiGiao),
      dang_mo: so(cv.dangMo),
      qua_han: so(cv.quaHan),
      phoi_hop: so(cv.phoiHop),
      theo_danh_muc: Object.fromEntries(
        Object.entries(obj(cv.theoDanhMuc)).map(([k, v]) => [k, so(v)]),
      ),
    },
    bao_cao: { da_nop: so(bc.daNop), hoan_tat: so(bc.hoanTat), dang_xu_ly: so(bc.dangXuLy) },
    tai_chinh: {
      da_thu: so(tc.daThu),
      so_phieu_thu: so(tc.soPhieuThu),
      cong_no_con_lai: so(tc.congNoConLai),
    },
    chung_tu_thieu: so(s.chungTuThieu),
    ds_hoan_thanh: ds(s.dsHoanThanh).map(dong_viec),
    ds_dang_mo: ds(s.dsDangMo).map(dong_viec),
    ds_bao_cao_dang: ds(s.dsBaoCaoDang).map((r) => ({
      ma: chu(r.MaBC),
      ma_kh: hoac_null(r.MaKH),
      ten_kh: hoac_null(r.TenKH),
      loai_bc: hoac_null(r.LoaiBC),
      ky: hoac_null(r.Ky),
      han_nop: hoac_null(r.HanNop),
      trang_thai: trang_thai('TT_BC', r.TrangThai),
    })),
  };
}

/** Trả lý do bỏ dòng. Hệ mới giữ một báo cáo cho một người, một kỳ. */
export function chuyen_bao_cao_nv(
  b: BanGhi,
  ctx: NguCanh,
  da_chuyen: readonly BanGhi[],
): string | undefined {
  const trung = da_chuyen.some(
    (c) => c.nhan_vien_id === b.nhan_vien_id && c.loai_ky === b.loai_ky && c.ky === b.ky,
  );
  if (trung) return `Trùng báo cáo của cùng người cho kỳ ${chu(b.ky)}`;
  if (b.so_lieu === null || b.so_lieu === undefined) {
    ctx.issues.them({
      muc_do: 'canh_bao',
      bang: ctx.sheet,
      code: ctx.code,
      cot: 'SoLieu',
      ma_loi: 'thieu_so_lieu',
      thong_diep: 'Không có số liệu đã chụp, ghi số 0',
    });
  }
  b.so_lieu = chuyen_so_lieu(b.so_lieu, chu(b.tu_ngay), chu(b.den_ngay));
  return undefined;
}
