/**
 * Bảng lương, thù lao đã chốt (`KPI_Chot`) và KPI kế toán đã chốt (`KPI_KT`): đổi `DuLieu` của hệ cũ
 * (`Kpi.js:kpi_compute_`, `l3p_compute_`, `Manage.js:kk_compute_`, `kk_compute2_`) sang hình dạng domain.
 * Số giữ nguyên, không tính lại; bản gốc nằm ở `du_lieu_cu`. Chiều ngược của `phieu_3p_cu`, `phieu_cd_cu`
 * trong `packages/domain/src/luong.golden.test.ts`.
 */
import { ma_enum, type PhieuKpiKeToan, type PhieuLuong } from '@dnl/domain';
import type { NguCanh } from '../mapping/quy-tac.js';
import type { BanGhi } from './transform.js';

type O = Record<string, unknown>;

const obj = (v: unknown): O =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as O) : {};
const ds = (v: unknown): O[] => (Array.isArray(v) ? v.map(obj) : []);
const chu = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? String(v) : '';
const so = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const so_null = (v: unknown) => (v === null || v === undefined || v === '' ? null : so(v));
const co = (v: unknown) => v === true || v === 'Có';
const dong_chu = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map((x) => (typeof x === 'object' && x ? Object.values(x).map(chu).join(' · ') : chu(x)))
    : [];
const theo_ten = <T extends string>(bang: Record<string, T>, v: unknown, md: T): T =>
  bang[chu(v)] ?? md;

const CACH_THUE = { 'Lũy tiến': 'luy_tien', 'Khấu trừ 10%': 'khau_tru_10', 'Không khấu trừ': 'khong_khau_tru' } as const; // prettier-ignore
const VAI = { 'Chính': 'chinh', 'Phối hợp': 'phoi_hop', 'Tư vấn – chốt': 'tu_van_chot', 'Phụ trách đơn': 'phu_trach_don' } as const; // prettier-ignore
const LOAI_TREO = { 'Dự án': 'du_an', 'Tư vấn – chốt': 'tu_van_chot', 'Đơn lẻ': 'don_le' } as const;

const ngay_xt = (x: O) => ({ ngay_xong: chu(x.NgayXong), ngay_thu: chu(x.NgayThu) });

/** `DieuChinh`: `[{ten, soTien, dot, lyDo, by, at}]`. */
export const dieu_chinh_moi = (v: unknown) =>
  ds(v)
    .filter((x) => chu(x.ten))
    .map((x) => ({
      ten: chu(x.ten),
      so_tien: so(x.soTien ?? x.so_tien),
      dot: so(x.dot) === 2 ? (2 as const) : (1 as const),
      ly_do: chu(x.lyDo ?? x.ly_do),
      boi: chu(x.by ?? x.boi),
      luc: chu(x.at ?? x.luc),
    }));

function phieu_3p(d: O): PhieuLuong {
  const c = obj(d.CheDo);
  const k = obj(d.cong);
  const t = obj(d.tong);
  return {
    phuong_phap: '3p',
    ky: chu(d.Ky),
    nguoi: chu(d.MaND),
    ten: chu(d.HoTen),
    thu_nghiem: co(d.ThuNghiem),
    che_do: {
      id: chu(c.ID),
      cap_bac: chu(c.CapBac),
      bac: chu(c.Bac),
      bac_goi_y: chu(c.BacGoiY),
      nang_bac: co(c.NangBac),
      tham_nien: so_null(c.ThamNien),
      ngay_vao_lam: chu(c.NgayVaoLam),
      thu_viec: co(c.ThuViec),
      dong_bhxh: co(c.DongBHXH),
      cach_thue: theo_ten(CACH_THUE, c.CachThue, 'luy_tien'),
      so_npt: so(c.SoNPT),
      co_che_do: co(c.coCheDo),
    },
    cong: {
      chuan: so(k.Chuan),
      ngay_cong: so(k.NgayCong),
      di_tre: so(k.DiTre),
      so_loi_tay: so(k.SoLoiTay),
      so_loi_du_an: so(k.SoLoiDA),
      so_loi: so(k.SoLoi),
      chua_nhap: co(k.chuaNhap),
      ghi_chu: chu(k.GhiChu),
    },
    p3: ds(d.p3).map((x) => ({
      ma_da: chu(x.MaDA),
      ten: chu(x.TenDA),
      ma_don: chu(x.MaDon),
      nhom_p3: chu(x.NhomP3),
      nhom_tu_dong: co(x.NhomTuDong),
      vai_tro: x.VaiTro === 'Phối hợp' ? 'phoi_hop' : 'chinh',
      ty_le: so(x.TyLe),
      phan_viec: chu(x.PhanViec),
      don_gia: so(x.DonGia),
      tien: so(x.Tien),
      ...ngay_xt(x),
      ngay: chu(x.ngay),
      so_loi: so(x.SoLoi),
      // Hệ cũ chụp chuỗi tên, không còn mã.
      nguoi_khac: chu(x.NguoiKhac) ? chu(x.NguoiKhac).split(', ') : [],
      canh_bao: chu(x.canhBao),
    })),
    tu_van_chot: ds(d.tvChot).map((x) => ({
      ma_da: chu(x.MaDA),
      ten: chu(x.TenDA),
      ma_don: chu(x.MaDon),
      nhom_p3: chu(x.NhomP3),
      doanh_thu: so(x.DoanhThu),
      tien: so(x.Tien),
      ...ngay_xt(x),
      ngay: chu(x.ngay),
    })),
    don_le: ds(d.donLe).map((x) => ({
      ma_don: chu(x.MaDon),
      ma_kh: chu(x.MaKH) || null,
      ten_kh: chu(x.TenKH),
      ten_dv: chu(x.TenDV),
      doanh_thu: so(x.DoanhThu),
      ty_le: so(x.TyLe),
      tien: so(x.Tien),
      ...ngay_xt(x),
      ngay: chu(x.ngay),
    })),
    treo: ds(d.treo).map((x) => {
      const loai = theo_ten(LOAI_TREO, x.Loai, 'du_an');
      return {
        loai,
        ma: chu(x.Ma),
        ten: chu(x.Ten),
        nhom_p3: chu(x.NhomP3) || null,
        vai_tro: theo_ten(VAI, x.VaiTro, 'chinh'),
        ty_le: so(x.TyLe),
        phan_viec: chu(x.PhanViec) || null,
        tien: so(x.Tien),
        trang_thai: chu(x.TrangThai).startsWith('Xong') ? 'xong_cho_thu' : 'thu_cho_xong',
        ...ngay_xt(x),
        ma_don: chu(x.MaDon),
        con_no: so_null(x.ConNo),
      };
    }),
    chua_nhom: ds(d.chuaNhom).map((x) => ({
      ma_da: chu(x.MaDA),
      ten: chu(x.TenDA),
      chinh: chu(x.Chinh),
      xong: chu(x.xong),
    })),
    phu_cap: ds(d.phuCap).map((x) => ({
      ma: chu(x.Ma),
      ten: chu(x.Ten),
      muc: so(x.Muc),
      muc_chung: so(x.MucChung),
      rieng: co(x.Rieng),
      tien: so(x.Tien),
      chiu_thue: co(x.ChiuThue),
      dong_bhxh: co(x.DongBHXH),
    })),
    phu_cap_tat_ca: ds(d.pcAll).map((x) => ({
      ma: chu(x.Ma),
      ten: chu(x.Ten),
      muc_chung: so(x.MucChung),
      muc: so(x.Muc),
    })),
    dieu_chinh: dieu_chinh_moi(d.dieuChinh),
    so_hs: so(d.soHS),
    tong: {
      p1: so(t.p1),
      p1_muc: so(t.p1Muc),
      p2: so(t.p2),
      p2_muc: so(t.p2Muc),
      phu_cap: so(t.phuCap),
      chuyen_can: so(t.chuyenCan),
      p3: so(t.p3),
      chot: so(t.chot),
      don_le: so(t.donLe),
      kpi_thuong: so(t.kpiThuong),
      kpi_tru: so(t.kpiTru),
      dieu_chinh: so(t.dieuChinh),
      gross: so(t.gross),
      bhxh_base: so(t.bhxhBase),
      bhxh: so(t.bhxh),
      ct_bhxh: so(t.ctBHXH),
      mien_thue: so(t.mienThue),
      tnct: so(t.tnct),
      giam_tru: so(t.giamTru),
      tntt: so(t.tntt),
      thue: so(t.thue),
      net: so(t.net),
      treo: so(t.treoSum),
      dot1: so(t.dot1),
      dot2: so(t.dot2),
      quy_tet: so(t.quyTet),
    },
    keys: dong_chu(d.keys),
  };
}

function phieu_cong_doan(d: O): PhieuLuong {
  const c = obj(d.CheDo);
  const t = obj(d.tong);
  const thu = d.thu3P ? phieu_3p(obj(d.thu3P)) : undefined;
  return {
    phuong_phap: 'cong_doan',
    ky: chu(d.Ky),
    nguoi: chu(d.MaND),
    ten: chu(d.HoTen),
    che_do: {
      cap_bac: chu(c.CapBac),
      luong_cb: so(c.LuongCB),
      luong_hq: so(c.LuongHQ),
      dinh_muc: so(c.DinhMuc),
      bhxh_pt: so(c.BHXH_PT),
      tru_khac: so(c.TruKhac),
      quy_tet_pt: so(c.QuyTet_PT),
      phan_tram_nhom: so(c.PhanTramNhom),
      co_che_do: co(c.coCheDo),
    },
    so_hs: so(d.soHS),
    vuot: so(d.vuot),
    ho_so: ds(d.rows).map((h) => ({
      ma_da: chu(h.MaDA),
      ten: chu(h.TenDA),
      ma_kh: chu(h.MaKH) || null,
      nhom_hs: chu(h.NhomHS),
      nhom_tu_dong: co(h.NhomTuDong),
      ngay_nhan: chu(h.NgayNhan),
      thu_tu: so(h.ThuTu),
      vuot: co(h.Vuot),
      trang_thai: ma_enum('TT_DA', chu(h.TrangThai)) ?? chu(h.TrangThai),
      khong_tinh: co(h.KhongTinh),
      cong_doan: (Array.isArray(h.cd) ? h.cd : []).map((s) => {
        if (!s) return null;
        const x = obj(s);
        return {
          tien: so(x.tien),
          tra: so(x.tra),
          ...(x.ngay ? { ngay: chu(x.ngay) } : {}),
          ...(x.trongDM === undefined ? {} : { trong_dm: co(x.trongDM) }),
          ...(x.tuDong === undefined ? {} : { tu_dong: co(x.tuDong) }),
          ...(x.giu === undefined ? {} : { giu: co(x.giu) }),
        };
      }),
      dt: so(h.dt),
      dt_chinh: so(h.dtChinh),
      von: so(h.von),
      vat: so(h.vat),
      lai_gop: so(h.laiGop),
      thu_du: chu(h.thuDu),
      tong: so(h.tong),
      canh_bao: chu(h.canhBao),
      ty_le: so_null(h.tyLe),
    })),
    up_sell: ds(d.upsell).map((x) => ({
      ma_da: chu(x.MaDA),
      ten_da: chu(x.TenDA),
      ten_dv: chu(x.TenDV),
      so_luong: so(x.SoLuong),
      hoa_hong: so(x.HoaHong),
      ngay: chu(x.ngay),
    })),
    giu: ds(d.held).map((x) => ({
      ma_da: chu(x.MaDA),
      ten: chu(x.TenDA),
      nhom_hs: chu(x.NhomHS),
      tien: so(x.tien),
      ma_don: chu(x.MaDon),
      con_no: so_null(x.conNo),
    })),
    tong: {
      cd13: so(t.cd13),
      cd4: so(t.cd4),
      up_sell: so(t.upsell),
      thuong_nhom: so(t.thuongNhom),
      ds_nhom: so(t.dsNhom),
      giu: so(t.heldSum),
      cd_trong_dinh_muc: so(t.cdTrongDinhMuc),
      dieu_chinh: so(t.dieuChinh),
      gross: so(t.gross),
      bhxh: so(t.bhxh),
      tru_khac: so(t.truKhac),
      net: so(t.net),
      dot1: so(t.dot1),
      dot2: so(t.dot2),
      quy_tet: so(t.quyTet),
      dt: so(t.dt),
      lai_gop: so(t.laiGop),
    },
    dieu_chinh: dieu_chinh_moi(d.dieuChinh),
    keys: dong_chu(d.keys),
    ...(thu && thu.phuong_phap === '3p' ? { thu_3p: thu } : {}),
  };
}

export const phieu_luong_moi = (cu: unknown): PhieuLuong => {
  const d = obj(cu);
  return d.CheDoLuong === '3P' ? phieu_3p(d) : phieu_cong_doan(d);
};

/** Cả công thức trước 2026-11 (`kk_compute_`, không có hệ số độ khó): chỉ để hiển thị. */
export function phieu_ke_toan_moi(cu: unknown): PhieuKpiKeToan {
  const d = obj(cu);
  const muc = obj(d.mucChuan);
  const bc = obj(d.baoCao);
  const viec = obj(d.viec);
  const tra = obj(d.traVe);
  const xl = chu(d.xepLoai);
  return {
    ky: chu(d.ky),
    nguoi: chu(d.nv),
    so_kh: so(d.soKH),
    khach: ds(d.khach).map((k) => ({
      ma_kh: chu(k.MaKH),
      ten: chu(k.TenDN),
      so_hd: so(k.soHD),
      he_so: so(k.heSo),
      linh_vuc: ma_enum('LINH_VUC', chu(k.linhVuc)) ?? chu(k.linhVuc),
    })),
    he_so: so(d.heSo),
    so_hd: so(d.soHD),
    diem: so(d.diem),
    xep_loai: xl === 'A' || xl === 'B' || xl === 'C' ? xl : 'D',
    muc_chuan: { muc: so(muc.muc), tu: chu(muc.tu), rieng: co(muc.rieng) },
    ty_le: so(d.tyLe),
    bao_cao: {
      tong: so(bc.tong),
      dung: so(bc.dung),
      tre: so(bc.tre),
      ty_le: so(bc.tyLe),
      ds_tre: dong_chu(bc.dsTre),
    },
    viec: { tong: so(viec.tong), dung: so(viec.dung), ty_le: so(viec.tyLe) },
    tra_ve: { so: so(tra.so), ds: dong_chu(tra.ds) },
    dong: (Array.isArray(d.thuLaoDong) ? d.thuLaoDong : []).map((x) => {
      const a = Array.isArray(x) ? x : [];
      return { ten: chu(a[0]), dien_giai: chu(a[1]), tien: so(a[2]) };
    }),
    thu_lao: so(d.thuLao),
  };
}

const trung = (b: BanGhi, da_co: readonly BanGhi[]) =>
  da_co.some((x) => x.nhan_vien_id === b.nhan_vien_id && x.ky === b.ky);

const doc_duoc = (v: unknown) => Object.keys(obj(v)).length > 0;

/** Trả lý do bỏ dòng. Hệ mới giữ một bảng cho một người, một tháng (hệ cũ đọc dòng đầu). */
export function chuyen_bang_luong(
  b: BanGhi,
  _ctx: NguCanh,
  da_co: readonly BanGhi[],
): string | undefined {
  if (trung(b, da_co)) return 'Trùng người và tháng với bảng đã chốt trước';
  if (!doc_duoc(b.du_lieu_cu)) return 'DuLieu không đọc được';
  const phieu = phieu_luong_moi(b.du_lieu_cu);
  const dieu_chinh = dieu_chinh_moi(b.dieu_chinh);
  b.phuong_phap = phieu.phuong_phap;
  b.phieu = { ...phieu, dieu_chinh };
  b.dieu_chinh = dieu_chinh;
  b.keys = phieu.keys;
  b.thuc_linh ??= String(phieu.tong.net);
  b.dot1 ??= String(phieu.tong.dot1);
  b.dot2 ??= String(phieu.tong.dot2);
  b.quy_tet ??= String(phieu.tong.quy_tet);
}

export function chuyen_kpi_ke_toan(
  b: BanGhi,
  _ctx: NguCanh,
  da_co: readonly BanGhi[],
): string | undefined {
  if (trung(b, da_co)) return 'Trùng người và tháng với bảng đã chốt trước';
  if (!doc_duoc(b.du_lieu_cu)) return 'DuLieu không đọc được';
  const phieu = phieu_ke_toan_moi(b.du_lieu_cu);
  b.phieu = phieu;
  b.thu_lao ??= String(phieu.thu_lao);
  b.dieu_chinh ??= '0';
}
