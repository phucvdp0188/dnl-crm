CREATE SCHEMA "hr";
--> statement-breakpoint
CREATE TABLE "hr"."bang_kpi_ke_toan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"nhan_vien_id" uuid,
	"ky" text NOT NULL,
	"trang_thai" text NOT NULL,
	"phieu" jsonb NOT NULL,
	"du_lieu_cu" jsonb,
	"diem" numeric(5, 2),
	"xep_loai" text,
	"thu_lao" numeric(18, 0) NOT NULL,
	"dieu_chinh" numeric(18, 0) DEFAULT '0' NOT NULL,
	"ghi_chu" text,
	"nguoi_chot" uuid,
	"ngay_chot" timestamp with time zone,
	CONSTRAINT "bang_kpi_ke_toan_code_unique" UNIQUE("code"),
	CONSTRAINT "bang_kpi_ke_toan_trang_thai_chk" CHECK ("hr"."bang_kpi_ke_toan"."trang_thai" in ('da_chot', 'nv_xac_nhan', 'da_chi_dot_1', 'da_chi_du'))
);
--> statement-breakpoint
CREATE TABLE "hr"."bang_luong" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"nhan_vien_id" uuid,
	"ky" text NOT NULL,
	"trang_thai" text NOT NULL,
	"phuong_phap" text NOT NULL,
	"phieu" jsonb NOT NULL,
	"du_lieu_cu" jsonb,
	"dieu_chinh" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"keys" text[] DEFAULT '{}' NOT NULL,
	"thuc_linh" numeric(18, 0) NOT NULL,
	"dot1" numeric(18, 0) NOT NULL,
	"dot2" numeric(18, 0) NOT NULL,
	"quy_tet" numeric(18, 0) NOT NULL,
	"nguoi_chot" uuid,
	"ngay_chot" timestamp with time zone,
	"ngay_xac_nhan" timestamp with time zone,
	"ma_tt1" text,
	"ma_tt2" text,
	"ghi_chu" text,
	CONSTRAINT "bang_luong_code_unique" UNIQUE("code"),
	CONSTRAINT "bang_luong_trang_thai_chk" CHECK ("hr"."bang_luong"."trang_thai" in ('da_chot', 'nv_xac_nhan', 'da_chi_dot_1', 'da_chi_du'))
);
--> statement-breakpoint
CREATE TABLE "hr"."cau_hinh_3p" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"loai" text NOT NULL,
	"ma" text DEFAULT '' NOT NULL,
	"ten" text DEFAULT '' NOT NULL,
	"so_tien" numeric(18, 2),
	"dieu_kien" text DEFAULT '' NOT NULL,
	"tinh_theo_cong" boolean,
	"dong_bhxh" boolean,
	"chiu_thue" boolean,
	"tu_thang" text,
	"thu_tu" integer,
	"kich_hoat" boolean DEFAULT true NOT NULL,
	"ghi_chu" text,
	CONSTRAINT "cau_hinh_3p_code_unique" UNIQUE("code"),
	CONSTRAINT "cau_hinh_3p_loai_chk" CHECK ("hr"."cau_hinh_3p"."loai" in ('tham_so', 'bac_p2', 'phu_cap', 'nhom_p3', 'thuong_chot'))
);
--> statement-breakpoint
CREATE TABLE "hr"."che_do_luong" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"nhan_vien_id" uuid,
	"tu_thang" text,
	"cap_bac" text,
	"luong_cb" numeric(18, 0),
	"luong_hq" numeric(18, 0),
	"dinh_muc" integer,
	"bhxh_pt" numeric(5, 2),
	"tru_khac" numeric(18, 0),
	"quy_tet_pt" numeric(5, 2),
	"phan_tram_nhom" numeric(5, 2),
	"ngay_vao_lam" date,
	"ghi_chu" text,
	"che_do_luong" text,
	"bac_p2" text,
	"thu_viec_den" date,
	"dong_bhxh" boolean,
	"so_npt" integer,
	"cach_thue" text,
	"phu_cap_rieng" text,
	CONSTRAINT "che_do_luong_code_unique" UNIQUE("code"),
	CONSTRAINT "che_do_luong_che_do_luong_chk" CHECK ("hr"."che_do_luong"."che_do_luong" in ('luong_3p', 'cong_doan', 'khong_ap_dung')),
	CONSTRAINT "che_do_luong_cach_thue_chk" CHECK ("hr"."che_do_luong"."cach_thue" in ('luy_tien', 'khau_tru_10', 'khong_khau_tru'))
);
--> statement-breakpoint
CREATE TABLE "hr"."cong_thang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"nhan_vien_id" uuid,
	"ky" text NOT NULL,
	"ngay_cong" numeric(5, 2),
	"di_tre" numeric(5, 2),
	"so_loi" numeric(5, 2),
	"ghi_chu" text,
	"nguoi_nhap" uuid,
	"ngay_nhap" timestamp with time zone,
	CONSTRAINT "cong_thang_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "hr"."don_gia_cong_doan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"thu_tu" integer,
	"nhom_hs" text NOT NULL,
	"ky_hieu" text DEFAULT '' NOT NULL,
	"loai_da" text DEFAULT '' NOT NULL,
	"cach_tinh" text NOT NULL,
	"cd1" numeric(18, 2),
	"cd2" numeric(18, 2),
	"cd3" numeric(18, 2),
	"cd4" numeric(18, 2),
	"phan_tram_gia_ban" numeric(5, 2),
	"tran_phan_tram" numeric(5, 2),
	"tu_ngay" date,
	"kich_hoat" boolean DEFAULT true NOT NULL,
	"ghi_chu" text,
	CONSTRAINT "don_gia_cong_doan_code_unique" UNIQUE("code"),
	CONSTRAINT "don_gia_cong_doan_cach_tinh_chk" CHECK ("hr"."don_gia_cong_doan"."cach_tinh" in ('co_dinh', 'phan_tram'))
);
--> statement-breakpoint
ALTER TABLE "hr"."bang_kpi_ke_toan" ADD CONSTRAINT "bang_kpi_ke_toan_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."bang_kpi_ke_toan" ADD CONSTRAINT "bang_kpi_ke_toan_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."bang_kpi_ke_toan" ADD CONSTRAINT "bang_kpi_ke_toan_nhan_vien_id_users_id_fk" FOREIGN KEY ("nhan_vien_id") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."bang_kpi_ke_toan" ADD CONSTRAINT "bang_kpi_ke_toan_nguoi_chot_users_id_fk" FOREIGN KEY ("nguoi_chot") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."bang_luong" ADD CONSTRAINT "bang_luong_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."bang_luong" ADD CONSTRAINT "bang_luong_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."bang_luong" ADD CONSTRAINT "bang_luong_nhan_vien_id_users_id_fk" FOREIGN KEY ("nhan_vien_id") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."bang_luong" ADD CONSTRAINT "bang_luong_nguoi_chot_users_id_fk" FOREIGN KEY ("nguoi_chot") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."cau_hinh_3p" ADD CONSTRAINT "cau_hinh_3p_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."cau_hinh_3p" ADD CONSTRAINT "cau_hinh_3p_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."che_do_luong" ADD CONSTRAINT "che_do_luong_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."che_do_luong" ADD CONSTRAINT "che_do_luong_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."che_do_luong" ADD CONSTRAINT "che_do_luong_nhan_vien_id_users_id_fk" FOREIGN KEY ("nhan_vien_id") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."cong_thang" ADD CONSTRAINT "cong_thang_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."cong_thang" ADD CONSTRAINT "cong_thang_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."cong_thang" ADD CONSTRAINT "cong_thang_nhan_vien_id_users_id_fk" FOREIGN KEY ("nhan_vien_id") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."cong_thang" ADD CONSTRAINT "cong_thang_nguoi_nhap_users_id_fk" FOREIGN KEY ("nguoi_nhap") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."don_gia_cong_doan" ADD CONSTRAINT "don_gia_cong_doan_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr"."don_gia_cong_doan" ADD CONSTRAINT "don_gia_cong_doan_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bang_kpi_ke_toan_nv_ky_uq" ON "hr"."bang_kpi_ke_toan" USING btree ("nhan_vien_id","ky") WHERE "hr"."bang_kpi_ke_toan"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "bang_luong_nv_ky_uq" ON "hr"."bang_luong" USING btree ("nhan_vien_id","ky") WHERE "hr"."bang_luong"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "che_do_luong_nv_idx" ON "hr"."che_do_luong" USING btree ("nhan_vien_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cong_thang_nv_ky_uq" ON "hr"."cong_thang" USING btree ("nhan_vien_id","ky") WHERE "hr"."cong_thang"."deleted_at" is null;