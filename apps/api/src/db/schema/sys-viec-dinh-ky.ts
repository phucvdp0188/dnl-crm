/**
 * Cấu hình của việc định kỳ, Bảng việc, báo cáo thuế (ADR-008). Tách khỏi `sys.ts` vì dùng `_chung.ts`,
 * mà `_chung.ts` lại phụ thuộc `sys.users`.
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { cotChuan, enumText, kiemEnum, nguoiDung } from './_chung.js';
import { sys } from './sys.js';

/** CH_QuyTrinhDuyet – quy trình kiểm tra và duyệt theo loại báo cáo (Q7). */
export const quyTrinhDuyet = sys.table(
  'quy_trinh_duyet',
  {
    ...cotChuan(),
    loaiBc: text('loai_bc').notNull(),
    ky: enumText('ky'),
    tinhTrangPs: enumText('tinh_trang_ps').notNull(),
    duyetTn: boolean('duyet_tn').notNull(),
    duyetGd: boolean('duyet_gd').notNull(),
    duyetKh: boolean('duyet_kh').notNull(),
    xacNhanSauNop: boolean('xac_nhan_sau_nop').notNull(),
    nopCq: boolean('nop_cq').notNull(),
    choChapNhan: boolean('cho_chap_nhan').notNull(),
    batBuocFile: boolean('bat_buoc_file').notNull(),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    kiemEnum('quy_trinh_duyet', t.ky, 'KY_BC'),
    kiemEnum('quy_trinh_duyet', t.tinhTrangPs, 'TINH_TRANG_PS_CH'),
    uniqueIndex('quy_trinh_duyet_uq')
      .on(t.loaiBc, t.tinhTrangPs)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/** CH_HeThongTK – danh mục tài khoản kế toán TT 133 / TT 99. */
export const heThongTk = sys.table(
  'he_thong_tk',
  {
    ...cotChuan(),
    cheDo: enumText('che_do'),
    soHieu: text('so_hieu').notNull(),
    cap: integer('cap'),
    tkCha: text('tk_cha'),
    ten: text('ten'),
    nhom: text('nhom'),
    thuTu: integer('thu_tu'),
    kichHoat: boolean('kich_hoat').notNull().default(true),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    kiemEnum('he_thong_tk', t.cheDo, 'HE_THONG_TK'),
    uniqueIndex('he_thong_tk_uq')
      .on(t.cheDo, t.soHieu)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/** CH_MauTK – bộ tài khoản mẫu theo lĩnh vực. */
export const mauTk = sys.table(
  'mau_tk',
  {
    ...cotChuan(),
    cheDo: enumText('che_do'),
    linhVuc: enumText('linh_vuc'),
    danhSach: text('danh_sach').array(),
    doiChieu: text('doi_chieu').array(),
    ghiChu: text('ghi_chu'),
  },
  (t) => [kiemEnum('mau_tk', t.cheDo, 'HE_THONG_TK'), kiemEnum('mau_tk', t.linhVuc, 'LINH_VUC')],
);

/**
 * Cấu hình Bảng việc, có hiệu lực từ tháng `tu_ky` (ADR-008 mục 3.6): sửa cấu hình không đổi điểm
 * tháng đã qua. Cấu trúc nhóm, cột, bước do người dùng tự định nghĩa nên giữ JSONB.
 */
export const cauHinhBangViec = sys.table(
  'cau_hinh_bang_viec',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tuKy: text('tu_ky').notNull().unique(),
    /** Tăng dần trên toàn bảng ở mỗi lần lưu từ API (S13), dùng cho `If-Match`. */
    version: integer('version').notNull().default(1),
    nhom: jsonb('nhom'),
    cot: jsonb('cot'),
    buoc: jsonb('buoc'),
    duyetMuc: text('duyet_muc').array(),
    /** Trọng số, hạn và các khóa số khác của `BangViec_CauHinh`. */
    so: jsonb('so'),
    nguoiTao: nguoiDung('nguoi_tao'),
    taoLuc: timestamp('tao_luc', { withTimezone: true }).notNull().defaultNow(),
    ghiChu: text('ghi_chu'),
  },
  (t) => [check('cau_hinh_bang_viec_ky_chk', sql`${t.tuKy} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`)],
);

/**
 * CH_MangNghiepVu – giá trị dữ liệu thuộc riêng mảng Kế toán / Pháp lý (S53, `Auth.js:mang_map_`).
 * Mỗi dòng một (mảng, loại dữ liệu). Bảng trống thì dùng bảng mặc định trong `@dnl/domain`.
 */
export const mangNghiepVu = sys.table(
  'mang_nghiep_vu',
  {
    ...cotChuan(),
    mang: text('mang').notNull(),
    loaiDuLieu: text('loai_du_lieu').notNull(),
    giaTri: text('gia_tri')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    check('mang_nghiep_vu_mang_chk', sql`${t.mang} in ('ke_toan', 'phap_ly')`),
    check(
      'mang_nghiep_vu_loai_chk',
      sql`${t.loaiDuLieu} in ('DanhMucCV', 'NhomDV', 'LoaiHD', 'LoaiDA', 'LoaiBC', 'LoaiTK', 'Bang')`,
    ),
    uniqueIndex('mang_nghiep_vu_uq')
      .on(t.mang, t.loaiDuLieu)
      .where(sql`${t.deletedAt} is null`),
  ],
);
