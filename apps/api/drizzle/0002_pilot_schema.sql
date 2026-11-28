CREATE SCHEMA "crm";
--> statement-breakpoint
CREATE SCHEMA "sales";
--> statement-breakpoint
CREATE SCHEMA "fin";
--> statement-breakpoint
CREATE SCHEMA "ops";
--> statement-breakpoint
CREATE SCHEMA "mig";
--> statement-breakpoint
CREATE TABLE "sys"."cai_dat" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"ten" text NOT NULL,
	"gia_tri" text NOT NULL,
	"mo_ta" text,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	CONSTRAINT "cai_dat_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "sys"."code_sequence" (
	"bang" text PRIMARY KEY NOT NULL,
	"tien_to" text NOT NULL,
	"do_dem" integer NOT NULL,
	"gia_tri_ke" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sys"."danh_muc" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"nhom" text NOT NULL,
	"gia_tri" text NOT NULL,
	"mo_ta" text,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	CONSTRAINT "danh_muc_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "crm"."co_hoi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ten_ch" text,
	"lien_he_id" uuid,
	"khach_hang_id" uuid,
	"ten_dn_moi" text,
	"dich_vu" text[],
	"gia_tri_du_kien" numeric(18, 0),
	"giai_doan" text,
	"nguon_khach" text,
	"ngt_code" text,
	"nguoi_phu_trach" uuid,
	"ngay_du_kien_chot" date,
	"ngay_hen_tiep" date,
	"ngay_chot" date,
	"ly_do_thua" text,
	"don_hang_id" uuid,
	"du_an_id" uuid,
	"ghi_chu" text,
	CONSTRAINT "co_hoi_code_unique" UNIQUE("code"),
	CONSTRAINT "co_hoi_giai_doan_chk" CHECK ("crm"."co_hoi"."giai_doan" in ('moi', 'tu_van', 'bao_gia', 'dam_phan', 'thang', 'thua')),
	CONSTRAINT "co_hoi_nguon_khach_chk" CHECK ("crm"."co_hoi"."nguon_khach" in ('tu_tim', 'gioi_thieu', 'facebook', 'zalo', 'website', 'khach_cu', 'khac'))
);
--> statement-breakpoint
CREATE TABLE "crm"."co_hoi_hoat_dong" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"co_hoi_id" uuid NOT NULL,
	"thoi_gian" timestamp with time zone,
	"nguoi_thuc_hien" uuid,
	"loai" text,
	"noi_dung" text,
	"ngay_hen_tiep" date,
	CONSTRAINT "co_hoi_hoat_dong_code_unique" UNIQUE("code"),
	CONSTRAINT "co_hoi_hoat_dong_loai_chk" CHECK ("crm"."co_hoi_hoat_dong"."loai" in ('goi_dien', 'zalo', 'gap_truc_tiep', 'email', 'ghi_chu', 'doi_giai_doan', 'bao_gia'))
);
--> statement-breakpoint
CREATE TABLE "crm"."kh_dich_vu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"ma_dv" text NOT NULL,
	"muc_phi_rieng" numeric(18, 0),
	"tu_ngay" date,
	"den_ngay" date,
	"trang_thai" text,
	"ghi_chu" text,
	"ky_thu_phi" text,
	"giam_gia" text,
	"han_thu_ngay" integer,
	CONSTRAINT "kh_dich_vu_code_unique" UNIQUE("code"),
	CONSTRAINT "kh_dich_vu_trang_thai_chk" CHECK ("crm"."kh_dich_vu"."trang_thai" in ('dang_dung', 'tam_dung', 'ket_thuc')),
	CONSTRAINT "kh_dich_vu_ky_thu_phi_chk" CHECK ("crm"."kh_dich_vu"."ky_thu_phi" in ('thang', 'quy'))
);
--> statement-breakpoint
CREATE TABLE "crm"."kh_lien_he" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"lien_he_id" uuid NOT NULL,
	"vai_tro" text,
	"nhan_tb" boolean DEFAULT false NOT NULL,
	"ghi_chu" text,
	"loai_tin" text[],
	"kenh_tin" text,
	CONSTRAINT "kh_lien_he_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "crm"."khach_hang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ten_dn" text,
	"mst" text,
	"ma_dinh_danh" text,
	"dia_chi" text,
	"nguoi_dai_dien" text,
	"chuc_vu_ndd" text,
	"sdt" text,
	"email" text,
	"loai_hinh" text,
	"linh_vuc" text,
	"co_xnk" boolean,
	"phu_thu_xnk" numeric(5, 2),
	"thue_vat" text,
	"ky_ke_khai_thue" text,
	"co_lao_dong" boolean,
	"ngay_bat_dau" date,
	"tinh_trang" text,
	"trang_thai" text,
	"loai_kh" text,
	"nguon_khach" text,
	"ngt_code" text,
	"lien_he_id" uuid,
	"giay_phep_kd" text,
	"nv_phu_trach" uuid,
	"truong_nhom" uuid,
	"nv_phap_ly" uuid,
	"thu_muc_drive" text,
	"ghi_chu" text,
	"zalo_uid" text,
	"zalo_ten" text,
	"zalo_tuong_tac_cuoi" timestamp with time zone,
	"zalo_nhac_giu_luc" timestamp with time zone,
	"bo_chung_tu" jsonb,
	"ky_ket_xuat" text,
	"ky_kiem_ke" text,
	"nhap_lieu_rieng" jsonb,
	"tam_ngung_no" date,
	"dong_kpcd" boolean,
	"han_nop_bh" text,
	"cccd" text,
	"ngay_cap_cccd" date,
	"noi_cap_cccd" text,
	"ten_dn_du_kien" text,
	"chuyen_tu_ca_nhan" jsonb,
	"ngay_doi_tt" date,
	"ly_do_tt" text,
	"la_doi_tac_gui" boolean DEFAULT false NOT NULL,
	"dau_moi_dt" text,
	"kh_gui_id" uuid,
	CONSTRAINT "khach_hang_code_unique" UNIQUE("code"),
	CONSTRAINT "khach_hang_loai_hinh_chk" CHECK ("crm"."khach_hang"."loai_hinh" in ('tnhh_1_tv', 'tnhh_2_tv_tro_len', 'co_phan', 'doanh_nghiep_tu_nhan', 'ho_kinh_doanh', 'khac')),
	CONSTRAINT "khach_hang_linh_vuc_chk" CHECK ("crm"."khach_hang"."linh_vuc" in ('dich_vu', 'thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'xay_dung', 'thi_cong', 'gia_cong', 'san_xuat', 'van_tai', 'an_uong', 'khac')),
	CONSTRAINT "khach_hang_thue_vat_chk" CHECK ("crm"."khach_hang"."thue_vat" in ('vat_0', 'vat_5', 'vat_8', 'vat_10', 'kct', 'kkknt')),
	CONSTRAINT "khach_hang_ky_ke_khai_thue_chk" CHECK ("crm"."khach_hang"."ky_ke_khai_thue" in ('thang', 'quy')),
	CONSTRAINT "khach_hang_tinh_trang_chk" CHECK ("crm"."khach_hang"."tinh_trang" in ('dang_hoat_dong', 'tam_ngung_kinh_doanh', 'giai_the', 'khoa_mst', 'bo_ngang')),
	CONSTRAINT "khach_hang_trang_thai_chk" CHECK ("crm"."khach_hang"."trang_thai" in ('dang_hop_tac', 'tam_dung', 'hoan_thanh_dich_vu', 'da_thanh_ly', 'ngung')),
	CONSTRAINT "khach_hang_loai_kh_chk" CHECK ("crm"."khach_hang"."loai_kh" in ('doanh_nghiep', 'ho_kinh_doanh', 'ca_nhan')),
	CONSTRAINT "khach_hang_nguon_khach_chk" CHECK ("crm"."khach_hang"."nguon_khach" in ('tu_tim', 'gioi_thieu', 'facebook', 'zalo', 'website', 'khach_cu', 'khac')),
	CONSTRAINT "khach_hang_ky_ket_xuat_chk" CHECK ("crm"."khach_hang"."ky_ket_xuat" in ('thang', 'quy', 'nam', 'theo_yeu_cau')),
	CONSTRAINT "khach_hang_ky_kiem_ke_chk" CHECK ("crm"."khach_hang"."ky_kiem_ke" in ('thang', 'quy', 'nam')),
	CONSTRAINT "khach_hang_han_nop_bh_chk" CHECK ("crm"."khach_hang"."han_nop_bh" in ('ngay_20', 'ngay_30'))
);
--> statement-breakpoint
CREATE TABLE "crm"."lien_he" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ho_ten" text,
	"sdt" text,
	"email" text,
	"chuc_danh" text,
	"dia_chi" text,
	"ngt_code" text,
	"nguoi_phu_trach" uuid,
	"ghi_chu" text,
	"zalo_uid" text,
	"zalo_ten" text,
	"zalo_tuong_tac_cuoi" timestamp with time zone,
	"zalo_khong_ph" integer,
	"zalo_uu_tien_email" boolean,
	"zalo_nhac_luc" timestamp with time zone,
	"zalo_ma_moi" text,
	CONSTRAINT "lien_he_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "sales"."bao_gia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid,
	"ten_khach" text,
	"mst" text,
	"dia_chi" text,
	"nguoi_lien_he" text,
	"chuc_vu_ndd" text,
	"sdt" text,
	"email" text,
	"linh_vuc" text,
	"thue_vat" text,
	"ngay_lap" date,
	"hieu_luc_den" date,
	"tong_truoc_thue" numeric(18, 0),
	"tien_vat" numeric(18, 0),
	"tong_tien" numeric(18, 0),
	"trang_thai" text,
	"link_file" text,
	"nguoi_lap" uuid,
	"ghi_chu" text,
	"don_hang_id" uuid,
	"gia_tri_gt" numeric(18, 0),
	"kh_luc" timestamp with time zone,
	"kh_ten" text,
	"kh_y_kien" text,
	"tg_cach" text,
	"tg_hien_ngay" text,
	"tg_moc_ngay" date,
	"loai_kh" text,
	"cccd" text,
	"ngay_cap_cccd" date,
	"noi_cap_cccd" text,
	"ten_dn_du_kien" text,
	"loi_mo_dau" text,
	"co_hoi_id" uuid,
	"mau_vb" text,
	"tv_vv" text,
	"tv_hien_trang" text,
	"tv_de_xuat" text,
	"tv_luu_y" text,
	"tv_cam_ket_hoan" text,
	CONSTRAINT "bao_gia_code_unique" UNIQUE("code"),
	CONSTRAINT "bao_gia_linh_vuc_chk" CHECK ("sales"."bao_gia"."linh_vuc" in ('dich_vu', 'thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'xay_dung', 'thi_cong', 'gia_cong', 'san_xuat', 'van_tai', 'an_uong', 'khac')),
	CONSTRAINT "bao_gia_thue_vat_chk" CHECK ("sales"."bao_gia"."thue_vat" in ('vat_0', 'vat_5', 'vat_8', 'vat_10', 'kct', 'kkknt')),
	CONSTRAINT "bao_gia_trang_thai_chk" CHECK ("sales"."bao_gia"."trang_thai" in ('nhap', 'da_gui', 'khach_dong_y', 'yeu_cau_sua', 'chap_nhan', 'tu_choi', 'het_hieu_luc')),
	CONSTRAINT "bao_gia_tg_cach_chk" CHECK ("sales"."bao_gia"."tg_cach" in ('song_song', 'lan_luot')),
	CONSTRAINT "bao_gia_tg_hien_ngay_chk" CHECK ("sales"."bao_gia"."tg_hien_ngay" in ('theo_tung_dich_vu', 'hien_ngay_cu_the', 'chi_ghi_thoi_gian')),
	CONSTRAINT "bao_gia_loai_kh_chk" CHECK ("sales"."bao_gia"."loai_kh" in ('doanh_nghiep', 'ho_kinh_doanh', 'ca_nhan')),
	CONSTRAINT "bao_gia_mau_vb_chk" CHECK ("sales"."bao_gia"."mau_vb" in ('bao_gia_chuan', 'thu_de_xuat_dich_vu', 'bao_gia_thuong_hieu')),
	CONSTRAINT "bao_gia_tv_cam_ket_hoan_chk" CHECK ("sales"."bao_gia"."tv_cam_ket_hoan" in ('hoan_tra_toan_bo_phi_dich_vu', 'lam_lai_ho_so_mien_phi', 'khong_ghi_cam_ket'))
);
--> statement-breakpoint
CREATE TABLE "sales"."bao_gia_dong" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"bao_gia_id" uuid NOT NULL,
	"ma_dv" text,
	"ten_dv" text,
	"cach_tinh_phi" text,
	"chu_ky_thu" text,
	"don_gia" numeric(18, 0),
	"so_luong" numeric(12, 2),
	"thanh_tien" numeric(18, 0),
	"ghi_chu" text,
	"thue_vat" text,
	"tien_vat" numeric(18, 0),
	"tuy_chon" boolean DEFAULT false NOT NULL,
	"khach_hang_cuoi_id" uuid,
	"nhan_ket_qua" text,
	"tg_set" boolean DEFAULT false NOT NULL,
	"tg_tu" integer,
	"tg_den" integer,
	"tg_don_vi" text,
	"tg_hien_ngay" text,
	"tg_ghi_chu" text,
	"doi_tac_code" text,
	"hhncc_muc" text,
	"gia_ncc" numeric(18, 0),
	"cach_ban" text,
	"extra" jsonb,
	CONSTRAINT "bao_gia_dong_bao_gia_stt_uq" UNIQUE("bao_gia_id","stt"),
	CONSTRAINT "bao_gia_dong_cach_tinh_phi_chk" CHECK ("sales"."bao_gia_dong"."cach_tinh_phi" in ('co_dinh', 'bac_thang', 'bang_phi_thang_12')),
	CONSTRAINT "bao_gia_dong_chu_ky_thu_chk" CHECK ("sales"."bao_gia_dong"."chu_ky_thu" in ('thang', 'quy', 'nam', 'mot_lan')),
	CONSTRAINT "bao_gia_dong_thue_vat_chk" CHECK ("sales"."bao_gia_dong"."thue_vat" in ('vat_0', 'vat_5', 'vat_8', 'vat_10', 'kct', 'kkknt')),
	CONSTRAINT "bao_gia_dong_tg_don_vi_chk" CHECK ("sales"."bao_gia_dong"."tg_don_vi" in ('ngay_lam_viec', 'ngay', 'thang')),
	CONSTRAINT "bao_gia_dong_cach_ban_chk" CHECK ("sales"."bao_gia_dong"."cach_ban" in ('cong_ty_ban', 'gioi_thieu_ncc_thu'))
);
--> statement-breakpoint
CREATE TABLE "sales"."chi_tiet_don" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"don_hang_id" uuid NOT NULL,
	"khach_hang_id" uuid,
	"ma_dv" text,
	"ten_dv" text,
	"doi_tac_code" text,
	"so_luong" numeric(12, 2),
	"don_gia" numeric(18, 0),
	"thanh_tien" numeric(18, 0),
	"thue_vat" text,
	"tien_vat" numeric(18, 0),
	"don_gia_nhap" numeric(18, 0),
	"thanh_tien_nhap" numeric(18, 0),
	"thoi_han_thang" integer,
	"ngay_bat_dau" date,
	"ngay_het_han" date,
	"so_serial" text,
	"nha_cung_cap" text,
	"gia_han_tu" text,
	"tai_san" text,
	"khoi_phuc" jsonb,
	"ghi_chu" text,
	"trang_thai_ncc" text,
	"ghi_chu_ncc" text,
	"ngay_ncc_cap_nhat" timestamp with time zone,
	"file_ncc" text,
	"cach_ban" text,
	"hhncc_muc" text,
	"hhncc" numeric(18, 0),
	"ncc_da_thu" date,
	"khach_hang_cuoi_id" uuid,
	"nhan_ket_qua" text,
	"ngay_htdv" date,
	CONSTRAINT "chi_tiet_don_code_unique" UNIQUE("code"),
	CONSTRAINT "chi_tiet_don_thue_vat_chk" CHECK ("sales"."chi_tiet_don"."thue_vat" in ('vat_0', 'vat_5', 'vat_8', 'vat_10', 'kct', 'kkknt')),
	CONSTRAINT "chi_tiet_don_trang_thai_ncc_chk" CHECK ("sales"."chi_tiet_don"."trang_thai_ncc" in ('cho_xu_ly', 'dang_xu_ly', 'da_hoan_thanh', 'tu_choi')),
	CONSTRAINT "chi_tiet_don_cach_ban_chk" CHECK ("sales"."chi_tiet_don"."cach_ban" in ('cong_ty_ban', 'gioi_thieu_ncc_thu'))
);
--> statement-breakpoint
CREATE TABLE "sales"."dich_vu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ma_dv" text NOT NULL,
	"ten_dv" text,
	"nhom_dv" text,
	"cach_tinh_phi" text,
	"don_gia" numeric(18, 0),
	"chu_ky_thu" text,
	"khach_hang_id" uuid,
	"linh_vuc" text,
	"kich_hoat" boolean DEFAULT true NOT NULL,
	"don_gia_nhap" numeric(18, 0),
	"doi_tac_code" text,
	"thue_vat_ban" text,
	"loai_sp" text,
	"thoi_han_thang" integer,
	"goi_so_luong" integer,
	"nha_cung_cap" text,
	"ho_so_can_chuan_bi" text,
	"dvt" text,
	"mo_ta" text,
	"tv_de_xuat" text,
	"tv_luu_y" text,
	"tv_cong_viec" text,
	"tv_noi_nop" text,
	"tv_cam_ket_hoan" text,
	"hd_xet_rang" text,
	"tg_tu" integer,
	"tg_den" integer,
	"tg_don_vi" text,
	"tg_hien_ngay" boolean,
	"tg_ghi_chu" text,
	"cach_ban" text,
	"hh_gioi_thieu" text,
	"hoa_hong_nv" numeric(18, 0),
	"gioi_thieu_bg" text,
	CONSTRAINT "dich_vu_code_unique" UNIQUE("code"),
	CONSTRAINT "dich_vu_nhom_dv_chk" CHECK ("sales"."dich_vu"."nhom_dv" in ('ke_toan', 'thue', 'bao_hiem', 'phap_ly', 'san_pham_so', 'khac')),
	CONSTRAINT "dich_vu_cach_tinh_phi_chk" CHECK ("sales"."dich_vu"."cach_tinh_phi" in ('co_dinh', 'bac_thang', 'bang_phi_thang_12')),
	CONSTRAINT "dich_vu_chu_ky_thu_chk" CHECK ("sales"."dich_vu"."chu_ky_thu" in ('thang', 'quy', 'nam', 'mot_lan')),
	CONSTRAINT "dich_vu_linh_vuc_chk" CHECK ("sales"."dich_vu"."linh_vuc" in ('dich_vu', 'thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'xay_dung', 'thi_cong', 'gia_cong', 'san_xuat', 'van_tai', 'an_uong', 'khac')),
	CONSTRAINT "dich_vu_thue_vat_ban_chk" CHECK ("sales"."dich_vu"."thue_vat_ban" in ('vat_0', 'vat_5', 'vat_8', 'vat_10', 'kct', 'kkknt')),
	CONSTRAINT "dich_vu_loai_sp_chk" CHECK ("sales"."dich_vu"."loai_sp" in ('chu_ky_so', 'hoa_don_dien_tu', 'co_thoi_han_khac')),
	CONSTRAINT "dich_vu_tv_cam_ket_hoan_chk" CHECK ("sales"."dich_vu"."tv_cam_ket_hoan" in ('hoan_tra_toan_bo_phi_dich_vu', 'lam_lai_ho_so_mien_phi', 'khong_ghi_cam_ket')),
	CONSTRAINT "dich_vu_tg_don_vi_chk" CHECK ("sales"."dich_vu"."tg_don_vi" in ('ngay_lam_viec', 'ngay', 'thang')),
	CONSTRAINT "dich_vu_cach_ban_chk" CHECK ("sales"."dich_vu"."cach_ban" in ('cong_ty_ban', 'gioi_thieu_ncc_thu'))
);
--> statement-breakpoint
CREATE TABLE "sales"."don_hang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ngay_dang_ky" date,
	"khach_hang_id" uuid,
	"nguoi_phu_trach" uuid,
	"ngt_code" text,
	"ty_le_hh" numeric(5, 2),
	"ngay_giao" date,
	"hinh_thuc_giao" text,
	"don_vi_vc" text,
	"ma_van_don" text,
	"tong_tien_hang" numeric(18, 0),
	"tien_vat" numeric(18, 0),
	"tong_tien" numeric(18, 0),
	"tong_gia_nhap" numeric(18, 0),
	"hoa_hong" numeric(18, 0),
	"loi_nhuan" numeric(18, 0),
	"da_thu" numeric(18, 0),
	"con_lai" numeric(18, 0),
	"trang_thai" text,
	"trang_thai_tt" text,
	"ghi_chu" text,
	"bao_gia_id" uuid,
	"hop_dong_id" uuid,
	"gia_tri_gt" numeric(18, 0),
	"hoa_hong_ncc" numeric(18, 0),
	"hhncc_da_xn" numeric(18, 0),
	"hhncc_da_nhan" numeric(18, 0),
	"tt_hoa_hong_ncc" text,
	"hhngt_gt" numeric(18, 0),
	"hhngt_gt_tay" text,
	"so_hd_xuat" text,
	"ngay_hd_xuat" date,
	"file_hd_xuat" text,
	"ben_thanh_toan" text,
	"cach_thanh_toan" text,
	"tam_ung_pt" numeric(5, 2),
	CONSTRAINT "don_hang_code_unique" UNIQUE("code"),
	CONSTRAINT "don_hang_hinh_thuc_giao_chk" CHECK ("sales"."don_hang"."hinh_thuc_giao" in ('truc_tiep', 'chuyen_phat', 'email', 'online', 'khac')),
	CONSTRAINT "don_hang_trang_thai_chk" CHECK ("sales"."don_hang"."trang_thai" in ('moi', 'dang_xu_ly', 'cho_ho_so', 'da_giao', 'hoan_thanh', 'huy')),
	CONSTRAINT "don_hang_trang_thai_tt_chk" CHECK ("sales"."don_hang"."trang_thai_tt" in ('chua_thanh_toan', 'thanh_toan_mot_phan', 'da_thanh_toan', 'ncc_thu_truc_tiep')),
	CONSTRAINT "don_hang_tt_hoa_hong_ncc_chk" CHECK ("sales"."don_hang"."tt_hoa_hong_ncc" in ('cho_ncc_xac_nhan', 'cho_nhan_hoa_hong', 'nhan_mot_phan', 'da_nhan_du')),
	CONSTRAINT "don_hang_ben_thanh_toan_chk" CHECK ("sales"."don_hang"."ben_thanh_toan" in ('ben_a', 'khach_cuoi')),
	CONSTRAINT "don_hang_cach_thanh_toan_chk" CHECK ("sales"."don_hang"."cach_thanh_toan" in ('tra_truoc_tung_vu', 'doi_soat_cuoi_thang'))
);
--> statement-breakpoint
CREATE TABLE "sales"."hop_dong" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid,
	"bao_gia_id" uuid,
	"so_hd" text,
	"loai_hd" text,
	"mau_vb" text,
	"xet_rang" text,
	"ngay_ky" date,
	"tu_ngay" date,
	"den_ngay" date,
	"gia_tri" numeric(18, 0),
	"trang_thai" text,
	"link_file" text,
	"link_ban_ky" text,
	"ghi_chu" text,
	"don_hang_id" uuid,
	"ngay_thanh_ly" date,
	"ly_do_thanh_ly" text,
	CONSTRAINT "hop_dong_code_unique" UNIQUE("code"),
	CONSTRAINT "hop_dong_loai_hd_chk" CHECK ("sales"."hop_dong"."loai_hd" in ('dich_vu_ke_toan', 'dich_vu_phap_ly_dkkd', 'khac')),
	CONSTRAINT "hop_dong_mau_vb_chk" CHECK ("sales"."hop_dong"."mau_vb" in ('hop_dong_chuan', 'hop_dong_kem_dieu_khoan_chung', 'nguyen_tac_doi_tac', 'dich_vu_doi_tac_tung_vu')),
	CONSTRAINT "hop_dong_trang_thai_chk" CHECK ("sales"."hop_dong"."trang_thai" in ('nhap', 'hieu_luc', 'sap_het_han', 'het_han', 'thanh_ly'))
);
--> statement-breakpoint
CREATE TABLE "fin"."phan_bo_thanh_toan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"thanh_toan_id" uuid NOT NULL,
	"cong_no_code" text NOT NULL,
	"so_tien" numeric(18, 0) NOT NULL,
	CONSTRAINT "phan_bo_thanh_toan_thanh_toan_stt_uq" UNIQUE("thanh_toan_id","stt")
);
--> statement-breakpoint
CREATE TABLE "fin"."thanh_toan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"loai" text,
	"khach_hang_id" uuid,
	"ngay_tt" date,
	"so_tien" numeric(18, 0),
	"hinh_thuc" text,
	"nguoi_thu" uuid,
	"doi_tuong" text,
	"ma_doi_tuong" text,
	"don_hang_id" uuid,
	"link_chung_tu" text,
	"ghi_chu" text,
	"khoan_muc" text,
	"ten_doi_tuong" text,
	CONSTRAINT "thanh_toan_code_unique" UNIQUE("code"),
	CONSTRAINT "thanh_toan_loai_chk" CHECK ("fin"."thanh_toan"."loai" in ('thu', 'chi')),
	CONSTRAINT "thanh_toan_hinh_thuc_chk" CHECK ("fin"."thanh_toan"."hinh_thuc" in ('chuyen_khoan', 'tien_mat')),
	CONSTRAINT "thanh_toan_doi_tuong_chk" CHECK ("fin"."thanh_toan"."doi_tuong" in ('khach_hang', 'doi_tac', 'nguoi_gioi_thieu', 'nhan_vien', 'khac'))
);
--> statement-breakpoint
CREATE TABLE "ops"."cong_viec" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid,
	"tieu_de" text,
	"danh_muc" text,
	"loai" text,
	"mau_cong_viec_code" text,
	"ky" text,
	"han_xu_ly" date,
	"nguoi_thuc_hien" uuid,
	"nguoi_phoi_hop" uuid[],
	"nguoi_giam_sat" uuid,
	"nguoi_giao" uuid,
	"uu_tien" text,
	"trang_thai" text,
	"tien_do" numeric(5, 2),
	"bao_cao_code" text,
	"file_dinh_kem" text,
	"ngay_hoan_thanh" date,
	"ghi_chu" text,
	"du_an_id" uuid,
	"no_code" text,
	"bat_dau" date,
	"cho_viec" uuid[],
	"so_ngay_buoc" integer,
	"cong_doan_kpi" text,
	"ngay_gui_duyet" timestamp with time zone,
	"nguoi_duyet" uuid,
	"ngay_duyet" timestamp with time zone,
	"lich_su_duyet" jsonb,
	"so_lan_tra_lai" integer,
	"doi_chieu_tk" jsonb,
	"luu_tru" boolean DEFAULT false NOT NULL,
	CONSTRAINT "cong_viec_code_unique" UNIQUE("code"),
	CONSTRAINT "cong_viec_loai_chk" CHECK ("ops"."cong_viec"."loai" in ('dinh_ky', 'su_vu')),
	CONSTRAINT "cong_viec_uu_tien_chk" CHECK ("ops"."cong_viec"."uu_tien" in ('thap', 'trung_binh', 'cao')),
	CONSTRAINT "cong_viec_trang_thai_chk" CHECK ("ops"."cong_viec"."trang_thai" in ('chua_bat_dau', 'dang_lam', 'cho_khach_bo_sung', 'cho_duyet', 'hoan_thanh', 'huy'))
);
--> statement-breakpoint
CREATE TABLE "ops"."cong_viec_checklist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cong_viec_id" uuid NOT NULL,
	"noi_dung" text NOT NULL,
	"xong" boolean DEFAULT false NOT NULL,
	"nguoi_tick" uuid,
	"luc" timestamp with time zone,
	CONSTRAINT "cong_viec_checklist_cong_viec_stt_uq" UNIQUE("cong_viec_id","stt")
);
--> statement-breakpoint
CREATE TABLE "ops"."du_an" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ten_da" text,
	"khach_hang_id" uuid,
	"loai_da" text,
	"quan_ly_da" uuid,
	"thanh_vien" uuid[],
	"ngay_bat_dau" date,
	"han_hoan_thanh" date,
	"ngay_ket_thuc" date,
	"trang_thai" text,
	"gia_tri" numeric(18, 0),
	"don_hang_id" uuid,
	"co_hoi_id" uuid,
	"thu_muc" text,
	"mo_ta" text,
	"ket_luan" text,
	"nhom_hs" text,
	"ngay_nhan_hs" date,
	"phu_trach_hs" uuid,
	"khong_tinh_kpi" boolean,
	"ngay_thu_du" date,
	"ck_so" integer,
	"ck_don_vi" text,
	"ck_nguon" text,
	"han_cam_ket" date,
	"ck_nhac" text,
	"bao_gia_id" uuid,
	"dt_ly_do" text,
	"nhom_p3" text,
	"thanh_vien_ph" uuid,
	"so_loi_hs" integer,
	"nguoi_chot" uuid,
	"chia_p3" text,
	CONSTRAINT "du_an_code_unique" UNIQUE("code"),
	CONSTRAINT "du_an_trang_thai_chk" CHECK ("ops"."du_an"."trang_thai" in ('moi', 'dang_thuc_hien', 'cho_khach', 'tam_dung', 'hoan_thanh', 'huy')),
	CONSTRAINT "du_an_ck_don_vi_chk" CHECK ("ops"."du_an"."ck_don_vi" in ('ngay_lam_viec', 'ngay', 'thang'))
);
--> statement-breakpoint
CREATE TABLE "ops"."du_an_dong_don" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"du_an_id" uuid NOT NULL,
	"chi_tiet_don_id" uuid NOT NULL,
	CONSTRAINT "du_an_dong_don_du_an_stt_uq" UNIQUE("du_an_id","stt")
);
--> statement-breakpoint
CREATE TABLE "ops"."mau_du_an" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"loai_da" text,
	"thu_tu" integer,
	"ten_viec" text,
	"danh_muc" text,
	"bat_dau_sau" integer,
	"so_ngay" integer,
	"sau_buoc" text,
	"cong_doan_kpi" text,
	"giao_cho" text,
	"loai_bc" text,
	"checklist" text[],
	"kich_hoat" boolean DEFAULT true NOT NULL,
	CONSTRAINT "mau_du_an_code_unique" UNIQUE("code"),
	CONSTRAINT "mau_du_an_cong_doan_kpi_chk" CHECK ("ops"."mau_du_an"."cong_doan_kpi" in ('soan', 'nop_ra_gp', 'ban_giao')),
	CONSTRAINT "mau_du_an_giao_cho_chk" CHECK ("ops"."mau_du_an"."giao_cho" in ('quan_ly_du_an', 'thanh_vien_lan_luot', 'nv_ke_toan_phu_trach_khach', 'nv_phap_ly_phu_trach_khach'))
);
--> statement-breakpoint
CREATE TABLE "mig"."load_ledger" (
	"bang" text NOT NULL,
	"code" text NOT NULL,
	"lan_dau" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "load_ledger_bang_code_pk" PRIMARY KEY("bang","code")
);
--> statement-breakpoint
CREATE TABLE "mig"."migration_issue" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"run_id" uuid,
	"buoc" text NOT NULL,
	"muc_do" text NOT NULL,
	"bang" text NOT NULL,
	"code" text,
	"cot" text,
	"gia_tri" text,
	"ma_loi" text NOT NULL,
	"thong_diep" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "migration_issue_muc_do_chk" CHECK ("mig"."migration_issue"."muc_do" in ('loi', 'canh_bao', 'thong_tin'))
);
--> statement-breakpoint
CREATE TABLE "mig"."run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lenh" text NOT NULL,
	"bat_dau" timestamp with time zone DEFAULT now() NOT NULL,
	"ket_thuc" timestamp with time zone,
	"ket_qua" text DEFAULT 'dang_chay' NOT NULL,
	"nguon" jsonb,
	"tom_tat" jsonb
);
--> statement-breakpoint
ALTER TABLE "sys"."users" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "sys"."users" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sys"."users" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "sys"."users" ADD COLUMN "updated_by" uuid;--> statement-breakpoint
ALTER TABLE "sys"."cai_dat" ADD CONSTRAINT "cai_dat_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."cai_dat" ADD CONSTRAINT "cai_dat_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."danh_muc" ADD CONSTRAINT "danh_muc_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."danh_muc" ADD CONSTRAINT "danh_muc_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi" ADD CONSTRAINT "co_hoi_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi" ADD CONSTRAINT "co_hoi_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi" ADD CONSTRAINT "co_hoi_lien_he_id_lien_he_id_fk" FOREIGN KEY ("lien_he_id") REFERENCES "crm"."lien_he"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi" ADD CONSTRAINT "co_hoi_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi" ADD CONSTRAINT "co_hoi_nguoi_phu_trach_users_id_fk" FOREIGN KEY ("nguoi_phu_trach") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi" ADD CONSTRAINT "co_hoi_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi" ADD CONSTRAINT "co_hoi_du_an_id_du_an_id_fk" FOREIGN KEY ("du_an_id") REFERENCES "ops"."du_an"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi_hoat_dong" ADD CONSTRAINT "co_hoi_hoat_dong_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi_hoat_dong" ADD CONSTRAINT "co_hoi_hoat_dong_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi_hoat_dong" ADD CONSTRAINT "co_hoi_hoat_dong_co_hoi_id_co_hoi_id_fk" FOREIGN KEY ("co_hoi_id") REFERENCES "crm"."co_hoi"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_hoi_hoat_dong" ADD CONSTRAINT "co_hoi_hoat_dong_nguoi_thuc_hien_users_id_fk" FOREIGN KEY ("nguoi_thuc_hien") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."kh_dich_vu" ADD CONSTRAINT "kh_dich_vu_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."kh_dich_vu" ADD CONSTRAINT "kh_dich_vu_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."kh_dich_vu" ADD CONSTRAINT "kh_dich_vu_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."kh_lien_he" ADD CONSTRAINT "kh_lien_he_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."kh_lien_he" ADD CONSTRAINT "kh_lien_he_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."kh_lien_he" ADD CONSTRAINT "kh_lien_he_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."kh_lien_he" ADD CONSTRAINT "kh_lien_he_lien_he_id_lien_he_id_fk" FOREIGN KEY ("lien_he_id") REFERENCES "crm"."lien_he"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khach_hang" ADD CONSTRAINT "khach_hang_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khach_hang" ADD CONSTRAINT "khach_hang_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khach_hang" ADD CONSTRAINT "khach_hang_lien_he_id_lien_he_id_fk" FOREIGN KEY ("lien_he_id") REFERENCES "crm"."lien_he"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khach_hang" ADD CONSTRAINT "khach_hang_nv_phu_trach_users_id_fk" FOREIGN KEY ("nv_phu_trach") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khach_hang" ADD CONSTRAINT "khach_hang_truong_nhom_users_id_fk" FOREIGN KEY ("truong_nhom") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khach_hang" ADD CONSTRAINT "khach_hang_nv_phap_ly_users_id_fk" FOREIGN KEY ("nv_phap_ly") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khach_hang" ADD CONSTRAINT "khach_hang_kh_gui_id_khach_hang_id_fk" FOREIGN KEY ("kh_gui_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."lien_he" ADD CONSTRAINT "lien_he_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."lien_he" ADD CONSTRAINT "lien_he_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."lien_he" ADD CONSTRAINT "lien_he_nguoi_phu_trach_users_id_fk" FOREIGN KEY ("nguoi_phu_trach") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD CONSTRAINT "bao_gia_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD CONSTRAINT "bao_gia_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD CONSTRAINT "bao_gia_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD CONSTRAINT "bao_gia_nguoi_lap_users_id_fk" FOREIGN KEY ("nguoi_lap") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD CONSTRAINT "bao_gia_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD CONSTRAINT "bao_gia_co_hoi_id_co_hoi_id_fk" FOREIGN KEY ("co_hoi_id") REFERENCES "crm"."co_hoi"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia_dong" ADD CONSTRAINT "bao_gia_dong_bao_gia_id_bao_gia_id_fk" FOREIGN KEY ("bao_gia_id") REFERENCES "sales"."bao_gia"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia_dong" ADD CONSTRAINT "bao_gia_dong_khach_hang_cuoi_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_cuoi_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."chi_tiet_don" ADD CONSTRAINT "chi_tiet_don_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."chi_tiet_don" ADD CONSTRAINT "chi_tiet_don_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."chi_tiet_don" ADD CONSTRAINT "chi_tiet_don_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."chi_tiet_don" ADD CONSTRAINT "chi_tiet_don_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."chi_tiet_don" ADD CONSTRAINT "chi_tiet_don_khach_hang_cuoi_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_cuoi_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" ADD CONSTRAINT "dich_vu_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" ADD CONSTRAINT "dich_vu_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" ADD CONSTRAINT "dich_vu_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."don_hang" ADD CONSTRAINT "don_hang_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."don_hang" ADD CONSTRAINT "don_hang_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."don_hang" ADD CONSTRAINT "don_hang_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."don_hang" ADD CONSTRAINT "don_hang_nguoi_phu_trach_users_id_fk" FOREIGN KEY ("nguoi_phu_trach") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."don_hang" ADD CONSTRAINT "don_hang_bao_gia_id_bao_gia_id_fk" FOREIGN KEY ("bao_gia_id") REFERENCES "sales"."bao_gia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."don_hang" ADD CONSTRAINT "don_hang_hop_dong_id_hop_dong_id_fk" FOREIGN KEY ("hop_dong_id") REFERENCES "sales"."hop_dong"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong" ADD CONSTRAINT "hop_dong_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong" ADD CONSTRAINT "hop_dong_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong" ADD CONSTRAINT "hop_dong_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong" ADD CONSTRAINT "hop_dong_bao_gia_id_bao_gia_id_fk" FOREIGN KEY ("bao_gia_id") REFERENCES "sales"."bao_gia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong" ADD CONSTRAINT "hop_dong_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."phan_bo_thanh_toan" ADD CONSTRAINT "phan_bo_thanh_toan_thanh_toan_id_thanh_toan_id_fk" FOREIGN KEY ("thanh_toan_id") REFERENCES "fin"."thanh_toan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."thanh_toan" ADD CONSTRAINT "thanh_toan_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."thanh_toan" ADD CONSTRAINT "thanh_toan_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."thanh_toan" ADD CONSTRAINT "thanh_toan_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."thanh_toan" ADD CONSTRAINT "thanh_toan_nguoi_thu_users_id_fk" FOREIGN KEY ("nguoi_thu") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."thanh_toan" ADD CONSTRAINT "thanh_toan_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_nguoi_thuc_hien_users_id_fk" FOREIGN KEY ("nguoi_thuc_hien") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_nguoi_giam_sat_users_id_fk" FOREIGN KEY ("nguoi_giam_sat") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_nguoi_giao_users_id_fk" FOREIGN KEY ("nguoi_giao") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_du_an_id_du_an_id_fk" FOREIGN KEY ("du_an_id") REFERENCES "ops"."du_an"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_nguoi_duyet_users_id_fk" FOREIGN KEY ("nguoi_duyet") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_checklist" ADD CONSTRAINT "cong_viec_checklist_cong_viec_id_cong_viec_id_fk" FOREIGN KEY ("cong_viec_id") REFERENCES "ops"."cong_viec"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_checklist" ADD CONSTRAINT "cong_viec_checklist_nguoi_tick_users_id_fk" FOREIGN KEY ("nguoi_tick") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_quan_ly_da_users_id_fk" FOREIGN KEY ("quan_ly_da") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_co_hoi_id_co_hoi_id_fk" FOREIGN KEY ("co_hoi_id") REFERENCES "crm"."co_hoi"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_phu_trach_hs_users_id_fk" FOREIGN KEY ("phu_trach_hs") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_bao_gia_id_bao_gia_id_fk" FOREIGN KEY ("bao_gia_id") REFERENCES "sales"."bao_gia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_thanh_vien_ph_users_id_fk" FOREIGN KEY ("thanh_vien_ph") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an" ADD CONSTRAINT "du_an_nguoi_chot_users_id_fk" FOREIGN KEY ("nguoi_chot") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an_dong_don" ADD CONSTRAINT "du_an_dong_don_du_an_id_du_an_id_fk" FOREIGN KEY ("du_an_id") REFERENCES "ops"."du_an"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an_dong_don" ADD CONSTRAINT "du_an_dong_don_chi_tiet_don_id_chi_tiet_don_id_fk" FOREIGN KEY ("chi_tiet_don_id") REFERENCES "sales"."chi_tiet_don"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."mau_du_an" ADD CONSTRAINT "mau_du_an_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."mau_du_an" ADD CONSTRAINT "mau_du_an_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mig"."migration_issue" ADD CONSTRAINT "migration_issue_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "mig"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cai_dat_ten_uq" ON "sys"."cai_dat" USING btree ("ten") WHERE "sys"."cai_dat"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "danh_muc_nhom_idx" ON "sys"."danh_muc" USING btree ("nhom");--> statement-breakpoint
CREATE INDEX "co_hoi_nguoi_phu_trach_idx" ON "crm"."co_hoi" USING btree ("nguoi_phu_trach");--> statement-breakpoint
CREATE INDEX "co_hoi_khach_hang_idx" ON "crm"."co_hoi" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "co_hoi_hoat_dong_co_hoi_idx" ON "crm"."co_hoi_hoat_dong" USING btree ("co_hoi_id");--> statement-breakpoint
CREATE INDEX "kh_dich_vu_khach_hang_idx" ON "crm"."kh_dich_vu" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "kh_lien_he_khach_hang_idx" ON "crm"."kh_lien_he" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "kh_lien_he_lien_he_idx" ON "crm"."kh_lien_he" USING btree ("lien_he_id");--> statement-breakpoint
CREATE INDEX "khach_hang_mst_idx" ON "crm"."khach_hang" USING btree ("mst");--> statement-breakpoint
CREATE INDEX "khach_hang_nv_phu_trach_idx" ON "crm"."khach_hang" USING btree ("nv_phu_trach");--> statement-breakpoint
CREATE INDEX "khach_hang_truong_nhom_idx" ON "crm"."khach_hang" USING btree ("truong_nhom");--> statement-breakpoint
CREATE INDEX "khach_hang_nv_phap_ly_idx" ON "crm"."khach_hang" USING btree ("nv_phap_ly");--> statement-breakpoint
CREATE INDEX "lien_he_nguoi_phu_trach_idx" ON "crm"."lien_he" USING btree ("nguoi_phu_trach");--> statement-breakpoint
CREATE INDEX "bao_gia_khach_hang_idx" ON "sales"."bao_gia" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "bao_gia_nguoi_lap_idx" ON "sales"."bao_gia" USING btree ("nguoi_lap");--> statement-breakpoint
CREATE INDEX "chi_tiet_don_don_hang_idx" ON "sales"."chi_tiet_don" USING btree ("don_hang_id");--> statement-breakpoint
CREATE INDEX "dich_vu_ma_dv_idx" ON "sales"."dich_vu" USING btree ("ma_dv");--> statement-breakpoint
CREATE INDEX "don_hang_khach_hang_idx" ON "sales"."don_hang" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "don_hang_nguoi_phu_trach_idx" ON "sales"."don_hang" USING btree ("nguoi_phu_trach");--> statement-breakpoint
CREATE INDEX "hop_dong_khach_hang_idx" ON "sales"."hop_dong" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "phan_bo_thanh_toan_cong_no_idx" ON "fin"."phan_bo_thanh_toan" USING btree ("cong_no_code");--> statement-breakpoint
CREATE INDEX "thanh_toan_khach_hang_idx" ON "fin"."thanh_toan" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "thanh_toan_don_hang_idx" ON "fin"."thanh_toan" USING btree ("don_hang_id");--> statement-breakpoint
CREATE INDEX "cong_viec_khach_hang_idx" ON "ops"."cong_viec" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "cong_viec_nguoi_thuc_hien_idx" ON "ops"."cong_viec" USING btree ("nguoi_thuc_hien");--> statement-breakpoint
CREATE INDEX "cong_viec_du_an_idx" ON "ops"."cong_viec" USING btree ("du_an_id");--> statement-breakpoint
CREATE INDEX "du_an_khach_hang_idx" ON "ops"."du_an" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "du_an_quan_ly_da_idx" ON "ops"."du_an" USING btree ("quan_ly_da");--> statement-breakpoint
CREATE INDEX "du_an_dong_don_chi_tiet_don_idx" ON "ops"."du_an_dong_don" USING btree ("chi_tiet_don_id");--> statement-breakpoint
CREATE INDEX "migration_issue_run_idx" ON "mig"."migration_issue" USING btree ("run_id");--> statement-breakpoint
ALTER TABLE "sys"."users" ADD CONSTRAINT "users_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."users" ADD CONSTRAINT "users_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."users" ADD CONSTRAINT "users_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;