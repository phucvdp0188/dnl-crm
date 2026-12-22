import { NGUON_NHAN_CHUNG_TU } from '@dnl/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  text,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  cotBangCon,
  cotChuan,
  enumText,
  kiemEnum,
  nguoiDung,
  phanTram,
  thoiDiem,
  tien,
} from './_chung.js';
import { users } from './sys.js';
import { coHoi, khachHang } from './crm.js';
import { baoGia, chiTietDon, donHang } from './sales.js';

/** Dự án, công việc, mẫu (KE_HOACH 3.2). */
export const ops = pgSchema('ops');

/** DuAn – dự án. `DongDon` tách sang `du_an_dong_don`. */
export const duAn = ops.table(
  'du_an',
  {
    ...cotChuan(),
    tenDa: text('ten_da'),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    loaiDa: text('loai_da'),
    quanLyDa: nguoiDung('quan_ly_da'),
    /** Danh sách thành viên (sys.users.id). */
    thanhVien: uuid('thanh_vien').array(),
    ngayBatDau: date('ngay_bat_dau'),
    hanHoanThanh: date('han_hoan_thanh'),
    ngayKetThuc: date('ngay_ket_thuc'),
    trangThai: enumText('trang_thai'),
    giaTri: tien('gia_tri'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
    coHoiId: uuid('co_hoi_id').references((): AnyPgColumn => coHoi.id),
    thuMuc: text('thu_muc'),
    moTa: text('mo_ta'),
    ketLuan: text('ket_luan'),
    nhomHs: text('nhom_hs'),
    ngayNhanHs: date('ngay_nhan_hs'),
    phuTrachHs: nguoiDung('phu_trach_hs'),
    khongTinhKpi: boolean('khong_tinh_kpi'),
    ngayThuDu: date('ngay_thu_du'),
    ckSo: integer('ck_so'),
    ckDonVi: enumText('ck_don_vi'),
    ckNguon: text('ck_nguon'),
    hanCamKet: date('han_cam_ket'),
    ckNhac: text('ck_nhac'),
    baoGiaId: uuid('bao_gia_id').references((): AnyPgColumn => baoGia.id),
    dtLyDo: text('dt_ly_do'),
    nhomP3: text('nhom_p3'),
    thanhVienPh: nguoiDung('thanh_vien_ph'),
    soLoiHs: integer('so_loi_hs'),
    nguoiChot: nguoiDung('nguoi_chot'),
    chiaP3: text('chia_p3'),
  },
  (t) => [
    kiemEnum('du_an', t.trangThai, 'TT_DA'),
    kiemEnum('du_an', t.ckDonVi, 'TG_DONVI'),
    index('du_an_khach_hang_idx').on(t.khachHangId),
    index('du_an_quan_ly_da_idx').on(t.quanLyDa),
  ],
);

/** Phần tử của `DuAn.DongDon` (JSON mảng ID ChiTietDon). */
export const duAnDongDon = ops.table(
  'du_an_dong_don',
  {
    ...cotBangCon(),
    duAnId: uuid('du_an_id')
      .notNull()
      .references((): AnyPgColumn => duAn.id, { onDelete: 'cascade' }),
    chiTietDonId: uuid('chi_tiet_don_id')
      .notNull()
      .references((): AnyPgColumn => chiTietDon.id),
  },
  (t) => [
    unique('du_an_dong_don_du_an_stt_uq').on(t.duAnId, t.stt),
    index('du_an_dong_don_chi_tiet_don_idx').on(t.chiTietDonId),
  ],
);

/** CongViec – công việc. `Checklist` tách sang `cong_viec_checklist`. */
export const congViec = ops.table(
  'cong_viec',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    tieuDe: text('tieu_de'),
    danhMuc: text('danh_muc'),
    loai: enumText('loai'),
    mauCongViecCode: text('mau_cong_viec_code'),
    mauCongViecId: uuid('mau_cong_viec_id').references((): AnyPgColumn => mauCongViec.id),
    /** Kỳ của hệ cũ (thường `YYYY-MM`), giữ nguyên chuỗi. */
    ky: text('ky'),
    /** Ngày đầu của `ky` khi `ky` là tháng, quý hoặc năm; để sắp xếp, lọc khoảng (ADR-008). */
    ngayDauKy: date('ngay_dau_ky'),
    hanXuLy: date('han_xu_ly'),
    nguoiThucHien: nguoiDung('nguoi_thuc_hien'),
    nguoiPhoiHop: uuid('nguoi_phoi_hop').array(),
    nguoiGiamSat: nguoiDung('nguoi_giam_sat'),
    nguoiGiao: nguoiDung('nguoi_giao'),
    uuTien: enumText('uu_tien'),
    trangThai: enumText('trang_thai'),
    tienDo: phanTram('tien_do'),
    baoCaoCode: text('bao_cao_code'),
    baoCaoId: uuid('bao_cao_id').references((): AnyPgColumn => baoCao.id),
    fileDinhKem: text('file_dinh_kem'),
    ngayHoanThanh: date('ngay_hoan_thanh'),
    ghiChu: text('ghi_chu'),
    duAnId: uuid('du_an_id').references((): AnyPgColumn => duAn.id),
    noCode: text('no_code'),
    batDau: date('bat_dau'),
    /** Chờ xong các việc này (ops.cong_viec.id). */
    choViec: uuid('cho_viec').array(),
    soNgayBuoc: integer('so_ngay_buoc'),
    congDoanKpi: text('cong_doan_kpi'),
    ngayGuiDuyet: thoiDiem('ngay_gui_duyet'),
    nguoiDuyet: nguoiDung('nguoi_duyet'),
    ngayDuyet: thoiDiem('ngay_duyet'),
    lichSuDuyet: jsonb('lich_su_duyet'),
    soLanTraLai: integer('so_lan_tra_lai'),
    doiChieuTk: jsonb('doi_chieu_tk'),
    /** Dòng đến từ sheet lưu trữ `CongViec_LT` (`Archive.js`). */
    luuTru: boolean('luu_tru').notNull().default(false),
  },
  (t) => [
    kiemEnum('cong_viec', t.loai, 'LOAI_CV'),
    kiemEnum('cong_viec', t.uuTien, 'UU_TIEN'),
    kiemEnum('cong_viec', t.trangThai, 'TT_CV'),
    index('cong_viec_khach_hang_idx').on(t.khachHangId),
    index('cong_viec_nguoi_thuc_hien_idx').on(t.nguoiThucHien),
    index('cong_viec_du_an_idx').on(t.duAnId),
    index('cong_viec_bao_cao_idx').on(t.baoCaoId),
    /**
     * Chống sinh trùng việc định kỳ, tính cả việc đã hủy và đã lưu trữ (ADR-008 mục 5).
     * Việc sự vụ cùng mẫu cùng kỳ là hợp lệ (`Tasks.js:252-260`).
     */
    uniqueIndex('cong_viec_dinh_ky_uq')
      .on(t.khachHangId, t.mauCongViecId, t.ky)
      .where(sql`${t.deletedAt} is null and ${t.loai} = 'dinh_ky'`),
    /** Chỉ việc sinh từ mẫu: hệ cũ ghi chuỗi khác kỳ vào `Ky` của việc khác (`Assets.js:97,330`). */
    check(
      'cong_viec_ky_chk',
      sql`${t.loai} is distinct from 'dinh_ky' or ${t.mauCongViecId} is null or ${t.ky} is null or ${t.ky} ~ '^[0-9]{4}(-(0[1-9]|1[0-2])|-Q[1-4])?$'`,
    ),
  ],
);

/** Phần tử của `CongViec.Checklist` `[{t, x, u, at}]` (`Tasks.js:cl_parse_`). */
export const congViecChecklist = ops.table(
  'cong_viec_checklist',
  {
    ...cotBangCon(),
    congViecId: uuid('cong_viec_id')
      .notNull()
      .references((): AnyPgColumn => congViec.id, { onDelete: 'cascade' }),
    noiDung: text('noi_dung').notNull(),
    xong: boolean('xong').notNull().default(false),
    nguoiTick: uuid('nguoi_tick').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
    luc: thoiDiem('luc'),
  },
  (t) => [unique('cong_viec_checklist_cong_viec_stt_uq').on(t.congViecId, t.stt)],
);

/**
 * TraoDoiNB (`Loai` = CV) – bình luận nội bộ trên công việc (`Workflow.js:cmt_post_`). Không sửa, không xóa.
 * Không liên quan `crm.trao_doi` (trao đổi với khách, S7-M3).
 */
export const congViecBinhLuan = ops.table(
  'cong_viec_binh_luan',
  {
    ...cotChuan(),
    congViecId: uuid('cong_viec_id')
      .notNull()
      .references((): AnyPgColumn => congViec.id),
    luc: thoiDiem('luc'),
    nguoi: nguoiDung('nguoi'),
    noiDung: text('noi_dung'),
    /** Link http(s) hoặc `tep:<id>` của file gắn vào công việc. */
    fileDinhKem: text('file_dinh_kem'),
    /** Người được nhắc tên (sys.users.id). */
    nhacTen: uuid('nhac_ten').array(),
  },
  (t) => [index('cong_viec_binh_luan_cong_viec_idx').on(t.congViecId)],
);

/** DuAn_TraoDoi – trao đổi và file trên dự án (`Projects.js:da_post_`), gồm cả dòng đổi trạng thái. */
export const duAnBinhLuan = ops.table(
  'du_an_binh_luan',
  {
    ...cotChuan(),
    duAnId: uuid('du_an_id')
      .notNull()
      .references((): AnyPgColumn => duAn.id),
    luc: thoiDiem('luc'),
    nguoi: nguoiDung('nguoi'),
    noiDung: text('noi_dung'),
    fileDinhKem: text('file_dinh_kem'),
    nhacTen: uuid('nhac_ten').array(),
  },
  (t) => [index('du_an_binh_luan_du_an_idx').on(t.duAnId)],
);

/** CH_MauDuAn – bước mẫu theo loại dự án. */
export const mauDuAn = ops.table(
  'mau_du_an',
  {
    ...cotChuan(),
    loaiDa: text('loai_da'),
    thuTu: integer('thu_tu'),
    tenViec: text('ten_viec'),
    danhMuc: text('danh_muc'),
    batDauSau: integer('bat_dau_sau'),
    soNgay: integer('so_ngay'),
    /** Thứ tự các bước phải xong trước, VD "2,3". */
    sauBuoc: text('sau_buoc'),
    congDoanKpi: enumText('cong_doan_kpi'),
    giaoCho: enumText('giao_cho'),
    loaiBc: text('loai_bc'),
    /** Mỗi dòng một đầu mục (`Projects.js:da_genTasks_` → `cl_fromLines_`). */
    checklist: text('checklist').array(),
    kichHoat: boolean('kich_hoat').notNull().default(true),
  },
  (t) => [
    kiemEnum('mau_du_an', t.congDoanKpi, 'CONG_DOAN'),
    kiemEnum('mau_du_an', t.giaoCho, 'GIAO_CHO'),
  ],
);

/** CH_LichNam – lịch nghĩa vụ năm, nguồn tham chiếu hạn (ADR-008 mục 3.2). */
export const lichNghiaVu = ops.table(
  'lich_nghia_vu',
  {
    ...cotChuan(),
    loai: enumText('loai'),
    mang: enumText('mang'),
    tenViec: text('ten_viec').notNull(),
    chuKy: enumText('chu_ky'),
    thang: integer('thang').array(),
    /** Số ngày hoặc `cuoi`. */
    ngay: text('ngay').array(),
    khongLui: boolean('khong_lui').notNull().default(false),
    namTu: integer('nam_tu'),
    namDen: integer('nam_den'),
    apDung: text('ap_dung'),
    canCu: text('can_cu'),
    huongDan: text('huong_dan'),
    link: text('link'),
    phuTrach: text('phu_trach'),
    ngayRaSoat: date('ngay_ra_soat'),
    nguoiRaSoat: nguoiDung('nguoi_ra_soat'),
    thuTu: integer('thu_tu'),
    kichHoat: boolean('kich_hoat').notNull().default(true),
    ngaySua: thoiDiem('ngay_sua'),
  },
  (t) => [
    kiemEnum('lich_nghia_vu', t.loai, 'LOAI_LICH'),
    kiemEnum('lich_nghia_vu', t.mang, 'MANG_LICH'),
    kiemEnum('lich_nghia_vu', t.chuKy, 'CHU_KY_LICH'),
    check(
      'lich_nghia_vu_can_cu_chk',
      sql`${t.loai} is distinct from 'phap_luat' or coalesce(${t.canCu}, '') <> ''`,
    ),
    check(
      'lich_nghia_vu_mot_lan_chk',
      sql`${t.chuKy} is distinct from 'mot_lan' or ${t.namTu} is not null`,
    ),
    check(
      'lich_nghia_vu_ngay_chk',
      sql`array_to_string(${t.ngay}, ',') ~ '^((cuoi|[1-9]|[12][0-9]|3[01])(,|$))*$'`,
    ),
  ],
);

/** CH_MauCongViec – mẫu việc định kỳ và sự vụ (ADR-008 mục 3.1). */
export const mauCongViec = ops.table(
  'mau_cong_viec',
  {
    ...cotChuan(),
    tenViec: text('ten_viec').notNull(),
    chuKy: enumText('chu_ky'),
    thangSinh: integer('thang_sinh'),
    ngaySinh: integer('ngay_sinh'),
    /** Việc sự vụ: số ngày xử lý. */
    hanNgay: integer('han_ngay'),
    hanCongThang: integer('han_cong_thang'),
    /** Mã dịch vụ (`MaDV` không duy nhất trong `sales.dich_vu`). */
    apDungDichVu: text('ap_dung_dich_vu').array(),
    apDungKyKeKhai: enumText('ap_dung_ky_ke_khai'),
    apDungLinhVuc: text('ap_dung_linh_vuc').array(),
    apDungLaoDong: boolean('ap_dung_lao_dong').notNull().default(false),
    /** Chỉ sinh cho các khách này (`BangViec_CauHinh.chiKhach`); rỗng = mọi khách. */
    chiKhach: uuid('chi_khach').array(),
    loaiBc: text('loai_bc'),
    sinhHoSoChungTu: boolean('sinh_ho_so_chung_tu').notNull().default(false),
    uuTien: enumText('uu_tien'),
    danhMuc: text('danh_muc'),
    checklist: text('checklist').array(),
    lichNghiaVuId: uuid('lich_nghia_vu_id').references((): AnyPgColumn => lichNghiaVu.id),
    kichHoat: boolean('kich_hoat').notNull().default(true),
    /* Email gửi khách theo việc của mẫu (`ops/email-cong-viec.ts`). */
    emailKhCheDo: text('email_kh_che_do'),
    emailKhNgayGui: integer('email_kh_ngay_gui'),
    emailKhTieuDe: text('email_kh_tieu_de'),
    emailKhNoiDung: text('email_kh_noi_dung'),
  },
  (t) => [
    kiemEnum('mau_cong_viec', t.chuKy, 'CHU_KY_CV'),
    kiemEnum('mau_cong_viec', t.apDungKyKeKhai, 'KY_KE_KHAI'),
    kiemEnum('mau_cong_viec', t.uuTien, 'UU_TIEN'),
    check('mau_cong_viec_thang_sinh_chk', sql`${t.thangSinh} between 1 and 12`),
    check(
      'mau_cong_viec_ngay_chk',
      sql`${t.chuKy} = 'su_vu' or (coalesce(${t.ngaySinh}, 1) between 1 and 31 and coalesce(${t.hanNgay}, 1) between 1 and 31)`,
    ),
    check('mau_cong_viec_han_cong_thang_chk', sql`${t.hanCongThang} between 0 and 6`),
    uniqueIndex('mau_cong_viec_sinh_ho_so_uq')
      .on(t.sinhHoSoChungTu)
      .where(sql`${t.sinhHoSoChungTu} and ${t.deletedAt} is null`),
  ],
);

/** HoSoChungTu – checklist chứng từ khách phải nộp theo tháng. */
export const hoSoChungTu = ops.table(
  'ho_so_chung_tu',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    ky: text('ky').notNull(),
    loaiChungTu: text('loai_chung_tu').notNull(),
    trangThai: enumText('trang_thai'),
    ngayNhan: date('ngay_nhan'),
    linkFile: text('link_file'),
    nguoiCapNhat: nguoiDung('nguoi_cap_nhat'),
    ghiChu: text('ghi_chu'),
    luuTru: boolean('luu_tru').notNull().default(false),
  },
  (t) => [
    kiemEnum('ho_so_chung_tu', t.trangThai, 'TT_CT'),
    check('ho_so_chung_tu_ky_chk', sql`${t.ky} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    uniqueIndex('ho_so_chung_tu_uq')
      .on(t.khachHangId, t.ky, t.loaiChungTu)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/**
 * Một lần tiếp nhận chứng từ của khách (menu 05, `ctNhan`). Hệ cũ không lưu lịch sử này nên không có dữ liệu
 * chuyển. Kết quả của thư đã xếp đọc ở `sys.tin_di` (`nhom_id` = id lần nhận).
 */
export const lanNhanChungTu = ops.table(
  'lan_nhan_chung_tu',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    ky: text('ky').notNull(),
    /** Mã do client sinh: gửi lại cùng lần nhận không tạo bản thứ hai. */
    maLan: uuid('ma_lan').notNull().unique(),
    nguon: text('nguon', { enum: NGUON_NHAN_CHUNG_TU }).notNull(),
    nguoiNhan: nguoiDung('nguoi_nhan'),
    nhanLuc: thoiDiem('nhan_luc').notNull(),
    ghiChu: text('ghi_chu'),
    baoKhach: boolean('bao_khach').notNull().default(false),
    /** Vì sao lần báo gần nhất không xếp được thư; null khi đã xếp hoặc không yêu cầu báo. */
    baoLyDo: text('bao_ly_do'),
  },
  (t) => [
    check('lan_nhan_chung_tu_ky_chk', sql`${t.ky} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check('lan_nhan_chung_tu_nguon_chk', sql`${t.nguon} in ('truc_tiep', 'zalo', 'email', 'khac')`),
    index('lan_nhan_chung_tu_khach_idx').on(t.khachHangId, t.ky),
  ],
);

/** Loại chứng từ có trong một lần nhận; `tep_ids` là file (`sys.file`) nhận lần này, rỗng với bản giấy. */
export const lanNhanChungTuMuc = ops.table(
  'lan_nhan_chung_tu_muc',
  {
    ...cotBangCon(),
    lanNhanId: uuid('lan_nhan_id')
      .notNull()
      .references((): AnyPgColumn => lanNhanChungTu.id, { onDelete: 'cascade' }),
    hoSoId: uuid('ho_so_id')
      .notNull()
      .references((): AnyPgColumn => hoSoChungTu.id),
    loaiChungTu: text('loai_chung_tu').notNull(),
    trangThai: enumText('trang_thai').notNull(),
    tepIds: uuid('tep_ids').array().notNull(),
  },
  (t) => [
    kiemEnum('lan_nhan_chung_tu_muc', t.trangThai, 'TT_CT'),
    unique('lan_nhan_chung_tu_muc_stt_uq').on(t.lanNhanId, t.stt),
    index('lan_nhan_chung_tu_muc_ho_so_idx').on(t.hoSoId),
  ],
);

/** BaoCao – phiếu báo cáo, tờ khai (ADR-008 mục 3.4). Không có cột token khách duyệt. */
export const baoCao = ops.table(
  'bao_cao',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    loaiBc: text('loai_bc'),
    ky: text('ky'),
    ngayDauKy: date('ngay_dau_ky'),
    tinhTrangPs: enumText('tinh_trang_ps'),
    congViecId: uuid('cong_viec_id').references((): AnyPgColumn => congViec.id),
    nguoiLap: nguoiDung('nguoi_lap'),
    ngayLap: date('ngay_lap'),
    hanNop: date('han_nop'),
    fileDinhKem: text('file_dinh_kem').array(),
    boHoSo: jsonb('bo_ho_so'),
    ghiChu: text('ghi_chu'),
    /* Cờ quy trình, chốt lúc gửi duyệt. */
    canDuyetGd: boolean('can_duyet_gd').notNull(),
    canDuyetKh: boolean('can_duyet_kh').notNull(),
    canXacNhan: boolean('can_xac_nhan').notNull(),
    canNopCq: boolean('can_nop_cq').notNull(),
    canChapNhan: boolean('can_chap_nhan').notNull(),
    trangThai: enumText('trang_thai'),
    nguoiDuyetC1: nguoiDung('nguoi_duyet_c1'),
    ngayDuyetC1: date('ngay_duyet_c1'),
    nguoiDuyetC2: nguoiDung('nguoi_duyet_c2'),
    ngayDuyetC2: date('ngay_duyet_c2'),
    ngayGuiKh: thoiDiem('ngay_gui_kh'),
    khDuyetLuc: thoiDiem('kh_duyet_luc'),
    khDuyetBoi: text('kh_duyet_boi'),
    khYKien: text('kh_y_kien'),
    lanNop: integer('lan_nop'),
    ngayNopCq: date('ngay_nop_cq'),
    maGiaoDich: text('ma_giao_dich'),
    soTiepNhan: text('so_tiep_nhan'),
    fileDaKy: text('file_da_ky').array(),
    fileTiepNhan: text('file_tiep_nhan').array(),
    ketQuaCq: enumText('ket_qua_cq'),
    ngayChapNhan: date('ngay_chap_nhan'),
    fileChapNhan: text('file_chap_nhan').array(),
    nguoiXacNhan: nguoiDung('nguoi_xac_nhan'),
    ngayXacNhan: date('ngay_xac_nhan'),
    ngayGuiKetQua: thoiDiem('ngay_gui_ket_qua'),
    /** Nơi đã gửi, hệ cũ ghi chung với thời điểm ("… → email + kênh"). */
    guiKetQuaToi: text('gui_ket_qua_toi'),
    luuTru: boolean('luu_tru').notNull().default(false),
  },
  (t) => [
    kiemEnum('bao_cao', t.tinhTrangPs, 'TINH_TRANG_PS'),
    kiemEnum('bao_cao', t.trangThai, 'TT_BC'),
    kiemEnum('bao_cao', t.ketQuaCq, 'KQ_CQ'),
    index('bao_cao_khach_hang_idx').on(t.khachHangId),
    index('bao_cao_cong_viec_idx').on(t.congViecId),
    index('bao_cao_trang_thai_idx').on(t.trangThai),
  ],
);

/** BaoCao_LichSu – nhật ký của phiếu; `hanh_dong` là mã, không đếm bằng chuỗi tiếng Việt. */
export const baoCaoLichSu = ops.table(
  'bao_cao_lich_su',
  {
    ...cotChuan(),
    baoCaoId: uuid('bao_cao_id')
      .notNull()
      .references((): AnyPgColumn => baoCao.id),
    luc: thoiDiem('luc'),
    nguoiThaoTac: nguoiDung('nguoi_thao_tac'),
    hanhDong: enumText('hanh_dong').notNull(),
    noiDung: text('noi_dung'),
    file: text('file'),
    luuTru: boolean('luu_tru').notNull().default(false),
  },
  (t) => [
    kiemEnum('bao_cao_lich_su', t.hanhDong, 'HANH_DONG_BC'),
    index('bao_cao_lich_su_bao_cao_idx').on(t.baoCaoId),
  ],
);

/** BaoCao_YeuCau – yêu cầu bổ sung. `cap`: 1 TN, 2 GĐ, 3 khách, 4 cơ quan. */
export const baoCaoYeuCau = ops.table(
  'bao_cao_yeu_cau',
  {
    ...cotChuan(),
    baoCaoId: uuid('bao_cao_id')
      .notNull()
      .references((): AnyPgColumn => baoCao.id),
    cap: integer('cap'),
    noiDung: text('noi_dung'),
    hanXuLy: date('han_xu_ly'),
    nguoiYeuCau: nguoiDung('nguoi_yeu_cau'),
    trangThai: enumText('trang_thai'),
    ghiChuXuLy: text('ghi_chu_xu_ly'),
    ngayXuLy: date('ngay_xu_ly'),
    luuTru: boolean('luu_tru').notNull().default(false),
  },
  (t) => [
    kiemEnum('bao_cao_yeu_cau', t.trangThai, 'TT_YC'),
    check('bao_cao_yeu_cau_cap_chk', sql`${t.cap} between 1 and 4`),
    index('bao_cao_yeu_cau_bao_cao_idx').on(t.baoCaoId),
  ],
);

/** PMKT_KhoaSo – khóa sổ nhập liệu theo (khách, tháng). */
export const khoaSo = ops.table(
  'khoa_so',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    ky: text('ky').notNull(),
    trangThai: enumText('trang_thai'),
    nguoiKhoa: nguoiDung('nguoi_khoa'),
    ngayKhoa: thoiDiem('ngay_khoa'),
    nguoiMo: nguoiDung('nguoi_mo'),
    ngayMo: thoiDiem('ngay_mo'),
    lyDoMo: text('ly_do_mo'),
    congViecId: uuid('cong_viec_id').references((): AnyPgColumn => congViec.id),
  },
  (t) => [
    kiemEnum('khoa_so', t.trangThai, 'TT_KHOA_SO'),
    check('khoa_so_ky_chk', sql`${t.ky} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    uniqueIndex('khoa_so_uq')
      .on(t.khachHangId, t.ky)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/** Phần tử của `PMKT_KhoaSo.LichSu` `[{at, u, hd, ly}]`. */
export const khoaSoNhatKy = ops.table(
  'khoa_so_nhat_ky',
  {
    ...cotBangCon(),
    khoaSoId: uuid('khoa_so_id')
      .notNull()
      .references((): AnyPgColumn => khoaSo.id, { onDelete: 'cascade' }),
    hanhDong: enumText('hanh_dong'),
    luc: thoiDiem('luc'),
    nguoi: nguoiDung('nguoi'),
    lyDo: text('ly_do'),
  },
  (t) => [
    kiemEnum('khoa_so_nhat_ky', t.hanhDong, 'HANH_DONG_KHOA_SO'),
    unique('khoa_so_nhat_ky_khoa_so_stt_uq').on(t.khoaSoId, t.stt),
  ],
);

/** PMKT_ThongTin – phần mềm kế toán, phân quyền, tài khoản của khách (một dòng mỗi khách). */
export const pmktThongTin = ops.table(
  'pmkt_thong_tin',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    phanMem: enumText('phan_mem'),
    hinhThuc: enumText('hinh_thuc'),
    tenCsdl: text('ten_csdl'),
    hanBanQuyen: date('han_ban_quyen'),
    pqTaiKhoanRieng: enumText('pq_tai_khoan_rieng'),
    pqQuanLyKhoaSo: enumText('pq_quan_ly_khoa_so'),
    pqDoiMkQuanTri: enumText('pq_doi_mk_quan_tri'),
    pqKhachChiXem: enumText('pq_khach_chi_xem'),
    pqKhoaNvNghi: enumText('pq_khoa_nv_nghi'),
    ngaySaoLuu: date('ngay_sao_luu'),
    cheDoKt: enumText('che_do_kt'),
    taiKhoan: text('tai_khoan').array(),
    /** `{ "<số hiệu>": "<tên>" }`. */
    tkChiTiet: jsonb('tk_chi_tiet'),
    tkDoiChieu: text('tk_doi_chieu').array(),
    capNhatLuc: thoiDiem('cap_nhat_luc'),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    kiemEnum('pmkt_thong_tin', t.phanMem, 'PHAN_MEM_KT'),
    kiemEnum('pmkt_thong_tin', t.hinhThuc, 'HINH_THUC_PM'),
    kiemEnum('pmkt_thong_tin', t.pqTaiKhoanRieng, 'TT_PQ'),
    kiemEnum('pmkt_thong_tin', t.pqQuanLyKhoaSo, 'TT_PQ'),
    kiemEnum('pmkt_thong_tin', t.pqDoiMkQuanTri, 'TT_PQ'),
    kiemEnum('pmkt_thong_tin', t.pqKhachChiXem, 'TT_PQ'),
    kiemEnum('pmkt_thong_tin', t.pqKhoaNvNghi, 'TT_PQ'),
    kiemEnum('pmkt_thong_tin', t.cheDoKt, 'CHE_DO_KT'),
    uniqueIndex('pmkt_thong_tin_khach_hang_uq')
      .on(t.khachHangId)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/** Bản chốt điểm Bảng việc theo tháng (ADR-008 mục 3.6). Hệ cũ không lưu nên không có dữ liệu chuyển. */
export const diemBangViec = ops.table(
  'diem_bang_viec',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ky: text('ky').notNull(),
    nguoiDungId: uuid('nguoi_dung_id')
      .notNull()
      .references((): AnyPgColumn => users.id),
    diem: numeric('diem', { precision: 5, scale: 1 }),
    xepLoai: text('xep_loai'),
    chiTiet: jsonb('chi_tiet'),
    cauHinhTuKy: text('cau_hinh_tu_ky'),
    chotLuc: thoiDiem('chot_luc').notNull().defaultNow(),
    chotBoi: nguoiDung('chot_boi'),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    check('diem_bang_viec_ky_chk', sql`${t.ky} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    unique('diem_bang_viec_ky_nguoi_uq').on(t.ky, t.nguoiDungId),
  ],
);

/** Bảng nối thay `CongViec.MaNo` dạng chuỗi. `khoan_no_id` trỏ `fin.no_thue` hoặc `fin.no_bao_hiem` theo `loai`. */
export const congViecKhoanNo = ops.table(
  'cong_viec_khoan_no',
  {
    ...cotBangCon(),
    congViecId: uuid('cong_viec_id')
      .notNull()
      .references((): AnyPgColumn => congViec.id, { onDelete: 'cascade' }),
    loai: enumText('loai').notNull(),
    khoanNoId: uuid('khoan_no_id').notNull(),
  },
  (t) => [
    kiemEnum('cong_viec_khoan_no', t.loai, 'LOAI_KHOAN_NO'),
    unique('cong_viec_khoan_no_cong_viec_stt_uq').on(t.congViecId, t.stt),
    index('cong_viec_khoan_no_khoan_idx').on(t.khoanNoId),
  ],
);

/** CV_EmailKH – mốc "đã báo khách" theo công việc. */
export const congViecEmailKh = ops.table(
  'cong_viec_email_kh',
  {
    ...cotChuan(),
    congViecId: uuid('cong_viec_id').references((): AnyPgColumn => congViec.id),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    mauCongViecCode: text('mau_cong_viec_code'),
    thang: text('thang'),
    lanGui: integer('lan_gui'),
    luc: thoiDiem('luc'),
    nguoiGui: nguoiDung('nguoi_gui'),
    kieu: text('kieu'),
    guiToi: text('gui_toi'),
    tieuDe: text('tieu_de'),
    ketQua: text('ket_qua'),
  },
  (t) => [index('cong_viec_email_kh_cong_viec_idx').on(t.congViecId)],
);
