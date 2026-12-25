/**
 * Gom dữ liệu điền cho văn bản sinh từ mẫu (S71). Viết lại `Docs.js:doc_ctx_`, `doc_item_`,
 * `doc_hdDKVars_`, `Templates.js:tpl_data_`, `tpl_tiers_`; phần tính ở `@dnl/domain`.
 * Người gọi (`VanBanService`) đã kiểm quyền với hồ sơ gốc. Không bao giờ đưa giá nhập, hoa hồng.
 */
import {
  bang_ho_so,
  bien_ten_du_kien,
  cam_ket,
  chon_dong_gia,
  de_xuat_theo_dich_vu,
  dieu_khoan_thoi_gian,
  dieu_khoan_vat,
  doc_phan_tram_tam_ung,
  dong_ben_khach,
  gia_co_dinh,
  khoi_tien_do,
  lam_tron_tien,
  lap_tien_do,
  luu_y_theo_dich_vu,
  moc_mac_dinh,
  nhan_enum,
  noi_dung_ck_ascii,
  noi_dung_ck_van_ban,
  pham_vi_cong_viec,
  so_bao_gia_day_du,
  so_tien_thanh_chu,
  thoi_gian_cua,
  thong_tin_chuyen_khoan,
  ti_le_vat,
  tim_ngan_hang,
  tinh_tam_ung,
  tuy_chon_tien_do,
  viet_hoa_chu_dau,
  xet_rang_tu_dong,
  cong_ngay,
  type BenKhach,
  type DichVuVanBan,
} from '@dnl/domain';
import { and, asc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { caiDatChu, ngayLe } from '../common/du-lieu.js';
import type { DbOrTx } from '../db/client.js';
import { bacThang, dichVu, khDichVu, khachHang, users } from '../db/schema/index.js';
import { mau_hop_le } from '../common/pdf/kieu-pdf.js';
import { DU_LIEU_KHOI_TRONG, type DuLieuKhoiVb } from './van-ban-pdf.js';

export type Obj = Record<string, unknown>;
export const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
export const num = (v: unknown): number | null =>
  typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? Number(v) : null;

const vn = (n: string | null | undefined) => (n ? n.split('-').reverse().join('/') : '');
const tienVn = (n: number) => n.toLocaleString('vi-VN');
const ngayChu = (n: string) => {
  const [y, m, d] = n.split('-');
  return `ngày ${Number(d)} tháng ${Number(m)} năm ${y}`;
};
const chu = (n: number) => viet_hoa_chu_dau(so_tien_thanh_chu(n));

const DIEU_KIEN_TT_MAC_DINH =
  'Tạm ứng 50% giá trị khi xác nhận báo giá; thanh toán 50% còn lại khi bàn giao kết quả. Thanh toán bằng chuyển khoản hoặc tiền mặt.';

export interface PhuLucNguon {
  soPl: string;
  tieuDe: string | null;
  noiDung: string | null;
  hieuLucTu: string | null;
  denNgayMoi: string | null;
  giaTriThem: string | null;
}

export interface NguonDuLieu {
  loai_vb: string;
  hom_nay: string;
  /** Báo giá chọn, hoặc báo giá của hợp đồng / đơn. */
  bg: Obj | null;
  /** Đơn chọn, hoặc đơn còn hiệu lực của hợp đồng. */
  dh: Obj | null;
  hd: Obj | null;
  pl: PhuLucNguon | null;
  kh: typeof khachHang.$inferSelect | undefined;
}

type DongDanhMuc = typeof dichVu.$inferSelect;

/** Một dòng dịch vụ đã chuẩn hóa (`doc_item_`). */
interface Dong {
  ma_dv: string;
  nguon: Obj;
  danh_muc: DongDanhMuc | null;
  ten_dv: string;
  mo_ta: string | null;
  dvt: string;
  so_luong: number;
  don_gia: number;
  thanh_tien: number;
  thue_vat: string | null;
  tien_vat: number;
  bac_thang: boolean;
}

/** Cài đặt đọc một lần cho cả văn bản. */
async function docCaiDat(tx: DbOrTx) {
  const c = (ten: string, md = '') => caiDatChu(tx, ten, md);
  return {
    ten: await c('TenCongTy'),
    viet_tat: await c('TenVietTat'),
    dia_chi: (await c('DiaChiCongTy')) || (await c('VanPhongGiaoDich')),
    van_phong: await c('VanPhongGiaoDich'),
    mst: await c('MSTCongTy'),
    sdt: await c('SDTCongTy'),
    email: await c('EmailCongTy'),
    website: await c('WebsiteCongTy'),
    gcn: await c('GCNKeToan'),
    dai_dien: await c('NguoiDaiDienCongTy'),
    chuc_vu_dai_dien: await c('ChucVuDaiDien'),
    dia_danh: await c('DiaDanh'),
    ky_hieu_dntt: (await c('KyHieuDNTT')) || 'TT',
    ky_hieu_dntu: (await c('KyHieuDNTU')) || 'TU',
    mau: mau_hop_le(await c('MauThuongHieu')),
    khau_hieu: await c('KhauHieuLogo'),
    so_tk: (await c('SoTK')).replace(/\s/g, ''),
    ngan_hang: await c('NganHang'),
    bin: (await c('NganHang_BIN')).replace(/\D/g, ''),
    chu_tk: await c('ChuTaiKhoan'),
    mau_ck: await c('NoiDungCK_Mau'),
    xet_rang: await c('HD_XetRang'),
    phat: await c('PhatViPhamPhanTram', '8'),
    tam_ung: await c('TamUngPhanTram'),
    dieu_kien_tt: await c('DieuKienThanhToan', DIEU_KIEN_TT_MAC_DINH),
    hieu_luc_bg: Number(await c('HieuLucBaoGiaNgay', '15')) || 15,
    han_tt_don: Number(await c('HanThanhToanDonNgay', '15')) || 15,
    han_tt_ngay: await c('HanThanhToanNgay'),
    han_nop: await c('HanNopChungTu'),
    dvt: await c('DVT_MacDinh', 'gói'),
    chuc_vu_kh: await c('ChucVuKH_MacDinh', 'Giám đốc'),
    cam_ket: (await c('TV_CamKet')) || null,
    mau_so_bg: await c('MauSoBaoGia'),
  };
}
type CaiDat = Awaited<ReturnType<typeof docCaiDat>>;

async function docDanhMuc(tx: DbOrTx, maDv: string[]) {
  const map = new Map<string, DongDanhMuc[]>();
  if (!maDv.length) return map;
  const rows = await tx
    .select()
    .from(dichVu)
    .where(and(inArray(dichVu.maDv, maDv), isNull(dichVu.deletedAt)))
    .orderBy(asc(dichVu.thuTu), asc(dichVu.code));
  for (const r of rows) map.set(r.maDv, [...(map.get(r.maDv) ?? []), r]);
  return map;
}

const theoKhach = (rows: readonly DongDanhMuc[]) =>
  rows.map((r) => ({
    r,
    khach_hang_id: r.khachHangId,
    linh_vuc: r.linhVuc,
    don_gia: Number(r.donGia ?? 0),
    kich_hoat: r.kichHoat,
  }));

/** Dịch vụ đang dùng của khách làm dòng hợp đồng chưa có báo giá, đơn (`tpl_data_`). */
async function dongTuDichVuKhach(tx: DbOrTx, kh: typeof khachHang.$inferSelect): Promise<Obj[]> {
  const ds = await tx
    .select()
    .from(khDichVu)
    .where(
      and(
        eq(khDichVu.khachHangId, kh.id),
        isNull(khDichVu.deletedAt),
        or(isNull(khDichVu.trangThai), ne(khDichVu.trangThai, 'ket_thuc')),
      ),
    )
    .orderBy(asc(khDichVu.code));
  const dm = await docDanhMuc(tx, [...new Set(ds.map((d) => d.maDv))]);
  const khach = { id: kh.id, linh_vuc: kh.linhVuc };
  return ds.map((s) => {
    const rows = theoKhach(dm.get(s.maDv) ?? []);
    const c = chon_dong_gia(rows, khach)[0]?.r ?? rows[0]?.r;
    const gia =
      Number(s.mucPhiRieng ?? 0) || (c?.cachTinhPhi === 'bac_thang' ? 0 : gia_co_dinh(rows, khach));
    const vat = lam_tron_tien((gia * ti_le_vat(kh.thueVat)) / 100);
    return {
      ma_dv: s.maDv,
      ten_dv: c?.tenDv ?? s.maDv,
      so_luong: 1,
      don_gia: gia,
      thanh_tien: gia,
      thue_vat: kh.thueVat,
      tien_vat: vat,
      chu_ky_thu: c?.chuKyThu,
    };
  });
}

export async function gomDuLieu(tx: DbOrTx, p: NguonDuLieu) {
  const { bg, dh, hd, pl, kh, loai_vb, hom_nay } = p;
  const cd = await docCaiDat(tx);
  const laPl = loai_vb === 'phu_luc_hop_dong';

  // Dòng nguồn: đơn, rồi báo giá, rồi (hợp đồng) dịch vụ đang dùng của khách.
  let dongNguon: Obj[] = (dh?.dong ?? (laPl ? [] : (bg?.dong ?? []))) as Obj[];
  const tuDichVuKhach = !dongNguon.length && !dh && !bg && !!hd && !!kh && loai_vb === 'hop_dong';
  if (tuDichVuKhach) dongNguon = await dongTuDichVuKhach(tx, kh);

  const dongBg = (bg?.dong ?? []) as Obj[];
  const maDv = [
    ...new Set([...dongNguon, ...dongBg].map((d) => str(d.ma_dv)).filter((x): x is string => !!x)),
  ];
  const dm = await docDanhMuc(tx, maDv);
  const loaiKh = str(bg?.loai_kh) ?? kh?.loaiKh ?? null;
  const khach = { id: kh?.id ?? null, linh_vuc: kh?.linhVuc ?? str(bg?.linh_vuc) };
  const danhMuc = (ma: string) => {
    const rows = theoKhach(dm.get(ma) ?? []);
    return chon_dong_gia(rows, khach)[0]?.r ?? rows[0]?.r ?? null;
  };

  const chuanHoa = (x: Obj): Dong => {
    const ma = str(x.ma_dv) ?? '';
    const c = danhMuc(ma);
    const don_gia = num(x.don_gia) ?? 0;
    const chuKy = str(x.chu_ky_thu) ?? c?.chuKyThu;
    return {
      ma_dv: ma,
      nguon: x,
      danh_muc: c,
      ten_dv: str(x.ten_dv) ?? c?.tenDv ?? ma,
      mo_ta: c?.moTa ?? null,
      dvt: c?.dvt || (chuKy === 'thang' ? 'tháng' : chuKy === 'nam' ? 'năm' : cd.dvt),
      so_luong: num(x.so_luong) || 1,
      don_gia,
      thanh_tien: num(x.thanh_tien) ?? 0,
      thue_vat: str(x.thue_vat) ?? str(bg?.thue_vat),
      tien_vat: num(x.tien_vat) ?? 0,
      bac_thang: (str(x.cach_tinh_phi) ?? c?.cachTinhPhi) === 'bac_thang' && !don_gia,
    };
  };
  const tatCa = dongNguon.map(chuanHoa);
  const laNcc = (d: Dong) => d.nguon.cach_ban === 'gioi_thieu_ncc_thu';
  const nccThu = tatCa.filter(laNcc);
  const tuyChon = tatCa.filter((d) => !laNcc(d) && d.nguon.tuy_chon === true);
  const items = tatCa.filter((d) => !laNcc(d) && d.nguon.tuy_chon !== true);

  // Tổng tiền: đơn, rồi báo giá, rồi cộng từ dịch vụ của khách.
  const nguonTong = dh ?? (laPl ? null : bg);
  let tong = nguonTong
    ? {
        truoc_thue: num(nguonTong.tong_tien_hang ?? nguonTong.tong_truoc_thue) ?? 0,
        tien_vat: num(nguonTong.tien_vat) ?? 0,
        tong_tien: num(nguonTong.tong_tien) ?? 0,
      }
    : null;
  if (!tong && tuDichVuKhach && items.length) {
    const truoc = items.reduce((a, d) => a + d.thanh_tien, 0);
    const vat = items.reduce((a, d) => a + d.tien_vat, 0);
    tong = { truoc_thue: truoc, tien_vat: vat, tong_tien: truoc + vat };
  }
  const giaTriThem = pl ? (num(pl.giaTriThem) ?? 0) : 0;
  const giaTri = laPl
    ? giaTriThem || tong?.tong_tien || num(hd?.gia_tri) || 0
    : (num(hd?.gia_tri) ?? tong?.tong_tien ?? 0);

  const nhanKh = dong_ben_khach(khachVanBan(kh, bg, loaiKh, cd));
  const bienKhach = khachVanBan(kh, bg, loaiKh, cd);
  const bien: Record<string, string> = {};
  const dat = (ten: string, gt: string | null | undefined) => {
    if (gt) bien[ten] = gt;
  };

  Object.assign(bien, {
    NgayVB: vn(hom_nay),
    NgayVBChu: ngayChu(hom_nay),
    TenCongTy: cd.ten,
    TenCongTyHoa: cd.ten.toUpperCase(),
    TenVietTat: cd.viet_tat,
    TenVietTatHoa: (cd.viet_tat || cd.ten || 'BÊN BÁN').toUpperCase(),
    TenNgan: cd.viet_tat || 'chúng tôi',
    TenBenB: 'Bên B',
    DiaChiCongTy: cd.dia_chi,
    MSTCongTy: cd.mst,
    NguoiDaiDienCongTy: cd.dai_dien,
    DiaDanh: cd.dia_danh,
    DiaDanhKy: cd.dia_danh || 'TP. Hồ Chí Minh',
    ThongTinCK: thong_tin_chuyen_khoan(cd.so_tk, cd.ten, cd.ngan_hang),
    PhatViPham: cd.phat,
    HanThanhToanNgay: cd.han_tt_ngay,
    HanNopChungTu: cd.han_nop,
    DieuKienThanhToan: cd.dieu_kien_tt,
    TenKH: bienKhach.ten ?? '',
    TenKHHoa: (bienKhach.ten ?? '').toUpperCase(),
    MST: bienKhach.mst ?? '',
    NguoiDaiDienKH: bienKhach.dai_dien ?? (loaiKh === 'ca_nhan' ? (bienKhach.ten ?? '') : ''),
    ...bien_ten_du_kien(loaiKh, bienKhach.ten_dn_du_kien),
    NhanBenKhach:
      loai_vb === 'hop_dong' || laPl || loai_vb === 'bien_ban_thanh_ly_hop_dong'
        ? 'Bên A'
        : items.length && items.every((d) => !d.danh_muc?.loaiSp)
          ? 'Bên sử dụng dịch vụ'
          : 'Bên mua',
    TongTien: tienVn(giaTri),
    TongTienChu: chu(giaTri),
    CoDichVu: items.length ? '1' : '',
  });

  // Số, ngày của chứng từ gốc.
  const pbBg = Number(bg?.phien_ban ?? 1);
  if (bg) dat('SoBaoGia', `${String(bg.code)}${pbBg > 1 ? ` (phiên bản ${pbBg})` : ''}`);
  if (dh) dat('MaDon', String(dh.code));
  if (hd) {
    dat('SoVB', str(hd.so_hd));
    dat('SoHDGoc', str(hd.so_hd));
    dat('NgayKyHDGoc', vn(str(hd.ngay_ky)));
    dat('TuNgay', vn(str(hd.tu_ngay)));
    dat('DenNgay', vn(str(hd.den_ngay)));
    dat('TuNgayHD', bien.TuNgay);
    dat('DenNgayHD', bien.DenNgay);
    dat(
      'CanCu',
      `hợp đồng số ${str(hd.so_hd) ?? String(hd.code)}${hd.ngay_ky ? ` ký ngày ${vn(str(hd.ngay_ky))}` : ''}`,
    );
  } else {
    // Xác nhận đơn, đề nghị thanh toán/tạm ứng đánh số theo đơn (`Docs.js:doc_ctx_`).
    const ma_don = dh ? String(dh.code) : '';
    const so_theo_don =
      loai_vb === 'xac_nhan_don_hang'
        ? ma_don
        : loai_vb === 'de_nghi_thanh_toan'
          ? ma_don.replace(/^DH/, cd.ky_hieu_dntt)
          : loai_vb === 'de_nghi_tam_ung'
            ? ma_don.replace(/^DH/, cd.ky_hieu_dntu)
            : '';
    dat('SoVB', so_theo_don || String(bg?.code ?? dh?.code ?? ''));
    if (dh) dat('CanCu', `đơn hàng số ${String(dh.code)} ngày ${vn(str(dh.ngay_dang_ky))}`);
    else if (bg) dat('CanCu', `báo giá số ${String(bg.code)} ngày ${vn(str(bg.ngay_lap))}`);
  }
  if (bg?.hieu_luc_den) bien.HieuLucDen = vn(str(bg.hieu_luc_den));
  else if (loai_vb === 'bao_gia') bien.HieuLucDen = vn(cong_ngay(hom_nay, cd.hieu_luc_bg));
  if (loai_vb === 'xac_nhan_don_hang') {
    bien.HanThanhToan = vn(cong_ngay(str(dh?.ngay_dang_ky) ?? hom_nay, cd.han_tt_don));
  } else if (loai_vb === 'de_nghi_thanh_toan' || loai_vb === 'de_nghi_tam_ung') {
    bien.HanThanhToan = vn(cong_ngay(hom_nay, cd.han_tt_don));
  }
  if (bg) dat('GhiChu', str(bg.ghi_chu));
  if (kh?.coXnk) {
    bien.GhiChuXNK = `Bên A có hoạt động xuất nhập khẩu${Number(kh.phuThuXnk) ? `: phí kế toán được cộng thêm ${Number(kh.phuThuXnk)}% phụ thu` : ''}.`;
  }
  if (pl) {
    bien.SoPL = pl.soPl;
    bien.SoVB = pl.soPl;
    dat('TieuDePL', pl.tieuDe);
    bien.NgayPLChu = ngayChu(pl.hieuLucTu ?? hom_nay);
    bien.HieuLucPL = vn(pl.hieuLucTu ?? hom_nay);
    if (pl.denNgayMoi) bien.DenNgayMoi = vn(pl.denNgayMoi);
  }

  // Thuế.
  const nhanVat = (ma: string) => nhan_enum('VAT', ma) ?? ma;
  const vats = [...new Set(items.map((d) => d.thue_vat).filter((x): x is string => !!x))];
  const thueVat = vats.length
    ? vats.map(nhanVat).join(', ')
    : nhanVat(str(bg?.thue_vat) ?? kh?.thueVat ?? '');
  dat('ThueVAT', thueVat);
  if (tong) {
    bien.TongTienHang = tienVn(tong.truoc_thue);
    bien.TienVAT = tienVn(tong.tien_vat);
    dat('VATDaGom', tong.tien_vat ? thueVat : '');
    dat('DieuKhoanVAT', dieu_khoan_vat(items, tong.tien_vat));
  }

  // Thanh toán, chuyển khoản.
  const daThu = num(dh?.da_thu) ?? 0;
  const conLai = dh ? (num(dh.con_lai) ?? giaTri) : giaTri;
  if (daThu) {
    bien.DaThu = tienVn(daThu);
    bien.ConLai = tienVn(conLai);
  }
  const tu = tinh_tam_ung(giaTri, doc_phan_tram_tam_ung(cd.tam_ung));
  if (tu.phan_tram) {
    bien.TamUngPT = String(tu.phan_tram);
    bien.TienTamUng = tienVn(tu.tam_ung);
  } else bien.KhongTamUng = 'Có';
  bien.TienConLai = tienVn(tu.con_lai);
  const deNghi =
    loai_vb === 'de_nghi_tam_ung'
      ? tu.tam_ung
      : loai_vb === 'de_nghi_thanh_toan' || loai_vb === 'xac_nhan_don_hang'
        ? conLai
        : giaTri;
  bien.SoTienDeNghi = tienVn(deNghi);
  bien.SoTienDeNghiChu = chu(deNghi);
  dat('NoiDungCK', noi_dung_ck_van_ban(cd.mau_ck, bien));
  const chuTk = cd.chu_tk || noi_dung_ck_ascii(cd.ten);
  const coQr = /^\d{6}$/.test(cd.bin) && cd.so_tk.length > 0;
  if (coQr) {
    bien.CoQR = 'Có';
    bien.ChuTaiKhoan = chuTk;
  }

  // Danh mục của các dịch vụ trên văn bản.
  const dichVuVb: DichVuVanBan[] = items.map((d) => ({
    ma_dv: d.ma_dv,
    ten_dv: d.ten_dv,
    nhom: d.danh_muc?.nhomDv ? (nhan_enum('NHOM_DV', d.danh_muc.nhomDv) ?? '') : '',
    hd_xet_rang: d.danh_muc?.hdXetRang ?? null,
    tv_de_xuat: d.danh_muc?.tvDeXuat ?? null,
    tv_luu_y: d.danh_muc?.tvLuuY ?? null,
    tv_cong_viec: d.danh_muc?.tvCongViec ?? null,
    tv_noi_nop: d.danh_muc?.tvNoiNop ?? null,
    tv_cam_ket_hoan: d.danh_muc?.tvCamKetHoan
      ? (nhan_enum('CAM_KET_HOAN', d.danh_muc.tvCamKetHoan) ?? null)
      : null,
  }));
  const hoSo = items
    .map((d) => ({ ten: d.ten_dv, ho_so: d.danh_muc?.hoSoCanChuanBi ?? '' }))
    .filter((x) => x.ho_so.trim());
  if (hoSo.length) bien.CoHoSo = 'Có';

  // Tiến độ thực hiện (báo giá, xác nhận đơn, hợp đồng, phụ lục).
  const coLoaiTienDo = ['bao_gia', 'xac_nhan_don_hang', 'hop_dong', 'phu_luc_hop_dong'].includes(
    loai_vb,
  );
  const le = await ngayLe(tx);
  const moc = moc_mac_dinh(hom_nay, le);
  const opt = tuy_chon_tien_do(
    bg
      ? {
          tg_cach: str(bg.tg_cach),
          tg_hien_ngay: str(bg.tg_hien_ngay),
          tg_moc_ngay: str(bg.tg_moc_ngay),
        }
      : null,
    moc,
    loai_vb === 'bao_gia',
  );
  const keHoach = lap_tien_do(
    coLoaiTienDo
      ? items.map((d) => {
          const chinh = dongBg.find((x) => x.tg_set && x.ma_dv === d.ma_dv) ?? null;
          const c = d.danh_muc;
          return {
            ten: d.ten_dv,
            tg: thoi_gian_cua(
              chinh,
              c
                ? {
                    tg_tu: c.tgTu,
                    tg_den: c.tgDen,
                    tg_don_vi: c.tgDonVi,
                    tg_hien_ngay: c.tgHienNgay,
                    tg_ghi_chu: c.tgGhiChu,
                    chu_ky_thu: str(d.nguon.chu_ky_thu) ?? c.chuKyThu,
                  }
                : null,
            ),
          };
        })
      : [],
    opt,
    le,
  );
  const coTienDo = keHoach.dong.length > 0;
  if (coTienDo) bien.CoTienDo = 'Có';
  Object.assign(bien, dieu_khoan_thoi_gian(coTienDo, bien.NgayVB!));

  // Thư đề xuất, phạm vi công việc, "Xét rằng".
  const buoc = pham_vi_cong_viec(dichVuVb);
  if (buoc.length) bien.CoPhamVi = 'Có';
  else if (coTienDo) bien.TienDoKhongPhamVi = 'Có';
  if (loai_vb === 'bao_gia') {
    dat('TV_VV', str(bg?.tv_vv));
    dat('TV_HienTrang', str(bg?.tv_hien_trang));
    dat('TV_DeXuat', de_xuat_theo_dich_vu(str(bg?.tv_de_xuat), dichVuVb));
    dat('TV_LuuY', luu_y_theo_dich_vu(str(bg?.tv_luu_y), dichVuVb));
    const gioiThieu = [
      ...new Set(items.map((d) => d.danh_muc?.gioiThieuBg?.trim()).filter(Boolean)),
    ].join('\n');
    dat('LoiMoDau', str(bg?.loi_mo_dau)?.trim() || gioiThieu);
    if (!bien.LoiMoDau) bien.KhongLoiMoDau = 'Có';
    const ck = cam_ket({
      mau_cai_dat: cd.cam_ket,
      hoan_bao_gia: bg?.tv_cam_ket_hoan
        ? (nhan_enum('CAM_KET_HOAN', String(bg.tv_cam_ket_hoan)) ?? null)
        : null,
      dich_vu: dichVuVb,
      ten_viet_tat: cd.viet_tat,
    });
    if (ck) {
      bien.TV_CamKet = ck;
      bien.CoCamKet = 'Có';
    }
    const [nl] = bg?.nguoi_lap
      ? await tx
          .select({ ten: users.hoTen, sdt: users.sdt, email: users.email })
          .from(users)
          .where(eq(users.id, String(bg.nguoi_lap)))
      : [];
    if (nl) {
      dat('PhuTrach', nl.ten);
      dat('SDTPhuTrach', nl.sdt);
      bien.NguoiLienHeDNL = [
        nl.ten,
        nl.sdt ? `ĐT/Zalo: ${nl.sdt}` : '',
        nl.email ? `Email: ${nl.email}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    if (bg) {
      bien.SoBGDayDu = so_bao_gia_day_du({
        ma: String(bg.code),
        ngay_lap: str(bg.ngay_lap) ?? hom_nay,
        ten_viet_tat: cd.viet_tat,
        mau: cd.mau_so_bg,
      });
    }
  }
  if (loai_vb === 'hop_dong') {
    // Ô trên hợp đồng thắng; "-" = không in.
    const tay = (str(hd?.xet_rang) ?? '').trim();
    const xr =
      tay === '-'
        ? ''
        : tay
          ? tay.replace(/^xét rằng,?\s*/i, '')
          : items.length
            ? xet_rang_tu_dong({
                hien_trang: str(bg?.tv_hien_trang),
                dich_vu: dichVuVb,
                mau_cai_dat: cd.xet_rang,
              })
            : cd.xet_rang;
    dat('XetRang', xr);
  }

  // Biểu phí bậc thang (`tpl_tiers_`).
  const dvBac = items.find((d) => d.bac_thang);
  let bacThangDong: DuLieuKhoiVb['bac_thang'] = [];
  if (dvBac) {
    const rows = await tx
      .select()
      .from(bacThang)
      .where(and(eq(bacThang.maDv, dvBac.ma_dv), isNull(bacThang.deletedAt)))
      .orderBy(asc(bacThang.thuTu), asc(bacThang.code));
    bacThangDong = chon_dong_gia(
      rows.map((r) => ({ r, khach_hang_id: r.khachHangId, linh_vuc: r.linhVuc })),
      khach,
    )
      .sort((a, b) => a.r.tuSoHd - b.r.tuSoHd)
      .map(({ r }) => ({
        khoang: `${r.tuSoHd} – ${r.denSoHd ?? 'trở lên'}`,
        muc_phi: Number(r.mucPhi),
      }));
    if (bacThangDong.length) bien.CoBacThang = 'Có';
  }

  const khoi: DuLieuKhoiVb = {
    ...DU_LIEU_KHOI_TRONG,
    ten_cong_ty: cd.ten,
    dia_chi_cong_ty: cd.dia_chi,
    cong_ty: [
      { nhan: 'Tên công ty', gia_tri: cd.ten },
      { nhan: 'Mã số thuế', gia_tri: cd.mst },
      { nhan: 'Địa chỉ', gia_tri: cd.dia_chi },
      { nhan: 'Điện thoại', gia_tri: cd.sdt },
      { nhan: 'Email', gia_tri: cd.email },
      {
        nhan: 'Người đại diện',
        gia_tri: [cd.dai_dien, cd.chuc_vu_dai_dien].filter(Boolean).join(' – '),
      },
      { nhan: 'Tài khoản', gia_tri: bien.ThongTinCK ?? '' },
    ].filter((x) => x.gia_tri),
    ben_khach: nhanKh,
    dich_vu: items.map((d) => dongKhoi(d, nhanVat)),
    ncc_thu: nccThu.map((d) => ({
      ten_dv: d.ten_dv,
      ncc: tenNcc(d, dm.get(d.ma_dv) ?? []),
      so_luong: d.so_luong,
      // Đơn: tiền nhà cung cấp gồm VAT; báo giá: giá NCC ghi trên dòng.
      so_tien: dh ? d.thanh_tien + d.tien_vat : (num(d.nguon.gia_ncc) ?? 0),
    })),
    tuy_chon: tuyChon.map((d) => dongKhoi(d, nhanVat)),
    tong,
    bac_thang: bacThangDong,
    ho_so_dv: hoSo,
    ho_so_bang: bang_ho_so(hoSo),
    so_dich_vu: items.length,
    noi_dung_phu_luc: pl?.noiDung ?? '',
    tien_do: khoi_tien_do(keHoach, loai_vb === 'hop_dong' || laPl ? 'Bên A' : 'Quý khách'),
    tien_do_dong: keHoach.dong.map((r) => ({ ten: r.ten, text: r.text })),
    buoc,
    qr: coQr
      ? {
          bin: cd.bin,
          so_tk: cd.so_tk,
          chu_tk: chuTk,
          ten_ngan_hang: tim_ngan_hang(cd.bin)?.ten ?? cd.ngan_hang,
          so_tien: {
            TongTien: giaTri,
            TienTamUng: tu.tam_ung,
            TienConLai: giaTri - (tu.phan_tram ? tu.tam_ung : 0),
            ConLai: conLai,
            SoTienDeNghi: deNghi,
          },
        }
      : null,
    cong_ty_in: {
      mau: cd.mau,
      khau_hieu: cd.khau_hieu,
      van_phong: cd.van_phong === cd.dia_chi ? '' : cd.van_phong,
      mst: cd.mst,
      sdt: cd.sdt,
      email: cd.email,
      website: cd.website,
      gcn: cd.gcn,
      ten_viet_tat: cd.viet_tat,
      dai_dien: cd.dai_dien,
      chuc_vu_dai_dien: cd.chuc_vu_dai_dien,
    },
  };

  const nhom = [...new Set(items.map((d) => d.danh_muc?.nhomDv ?? null))];
  return { bien, khoi, nhom_dv: nhom };
}

function khachVanBan(
  kh: typeof khachHang.$inferSelect | undefined,
  bg: Obj | null,
  loaiKh: string | null,
  cd: CaiDat,
): BenKhach {
  return {
    loai_kh: loaiKh,
    ten: kh?.tenDn ?? str(bg?.ten_khach),
    ten_dn_du_kien: kh?.tenDnDuKien ?? str(bg?.ten_dn_du_kien),
    mst: kh?.mst ?? str(bg?.mst),
    dia_chi: kh?.diaChi ?? str(bg?.dia_chi),
    dai_dien: kh?.nguoiDaiDien ?? str(bg?.nguoi_lien_he),
    chuc_vu:
      kh?.chucVuNdd ??
      str(bg?.chuc_vu_ndd) ??
      ((loaiKh === 'doanh_nghiep' || !loaiKh) && (kh?.nguoiDaiDien ?? str(bg?.nguoi_lien_he))
        ? cd.chuc_vu_kh
        : null),
    sdt: kh?.sdt ?? str(bg?.sdt),
    email: kh?.email ?? str(bg?.email),
    cccd: kh?.cccd ?? str(bg?.cccd),
    ngay_cap_cccd: kh?.ngayCapCccd ?? str(bg?.ngay_cap_cccd),
    noi_cap_cccd: kh?.noiCapCccd ?? str(bg?.noi_cap_cccd),
  };
}

function dongKhoi(d: Dong, nhanVat: (ma: string) => string): DuLieuKhoiVb['dich_vu'][number] {
  const mien = !d.bac_thang && !d.don_gia && !d.thanh_tien;
  const giaThuong = mien ? Number(d.danh_muc?.donGia ?? 0) : 0;
  const han = str(d.nguon.ngay_het_han);
  return {
    ten_dv: d.ten_dv,
    so_luong: d.so_luong,
    don_gia: d.don_gia,
    thanh_tien: d.thanh_tien,
    ghi_chu: str(d.nguon.ghi_chu),
    mo_ta: d.mo_ta,
    dvt: d.dvt,
    thue_vat: d.thue_vat ? nhanVat(d.thue_vat) : '',
    tien_vat: d.tien_vat,
    bac_thang: d.bac_thang,
    gia_thuong: giaThuong || null,
    serial: str(d.nguon.so_serial),
    han_dung: han ? `${vn(str(d.nguon.ngay_bat_dau))} – ${vn(han)}` : null,
  };
}

function tenNcc(d: Dong, rows: readonly DongDanhMuc[]) {
  const ma = str(d.nguon.doi_tac_code);
  return (
    rows.find((r) => r.doiTacCode === ma && r.nhaCungCap)?.nhaCungCap ??
    str(d.nguon.nha_cung_cap) ??
    ma ??
    ''
  );
}
