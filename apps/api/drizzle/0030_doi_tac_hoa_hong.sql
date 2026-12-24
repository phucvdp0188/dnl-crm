CREATE TABLE "crm"."doi_tac" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ten_dt" text NOT NULL,
	"mst" text,
	"dia_chi" text,
	"nguoi_dai_dien" text,
	"sdt" text,
	"email" text,
	"ngan_hang" text,
	"so_tk" text,
	"chu_tk" text,
	"cong_no_dau_ky" numeric(18, 0),
	"ngay_dau_ky" date,
	"trang_thai" text,
	"ghi_chu" text,
	"hh_gioi_thieu" text,
	"zalo_uid" text,
	"zalo_ten" text,
	"zalo_tuong_tac_cuoi" timestamp with time zone,
	CONSTRAINT "doi_tac_code_unique" UNIQUE("code"),
	CONSTRAINT "doi_tac_trang_thai_chk" CHECK ("crm"."doi_tac"."trang_thai" in ('dang_hop_tac', 'ngung'))
);
--> statement-breakpoint
CREATE TABLE "crm"."nguoi_gioi_thieu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ho_ten" text NOT NULL,
	"sdt" text,
	"email" text,
	"quan_he" text,
	"ty_le_hh" numeric(5, 2),
	"ngan_hang" text,
	"so_tk" text,
	"chu_tk" text,
	"ngay_tao" date,
	"trang_thai" text,
	"ghi_chu" text,
	"hhgt_kieu" text,
	"hhgt_muc" numeric(18, 2),
	"cho_duyet" boolean DEFAULT false NOT NULL,
	"zalo_uid" text,
	"zalo_ten" text,
	"zalo_tuong_tac_cuoi" timestamp with time zone,
	CONSTRAINT "nguoi_gioi_thieu_code_unique" UNIQUE("code"),
	CONSTRAINT "nguoi_gioi_thieu_trang_thai_chk" CHECK ("crm"."nguoi_gioi_thieu"."trang_thai" in ('dang_hop_tac', 'ngung')),
	CONSTRAINT "nguoi_gioi_thieu_hhgt_kieu_chk" CHECK ("crm"."nguoi_gioi_thieu"."hhgt_kieu" in ('hoa_hong_cong_ty_nhan', 'gia_ncc_ban', 'so_tien_moi_don', 'khong_tinh'))
);
--> statement-breakpoint
CREATE TABLE "sales"."gioi_thieu_dt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ngay_gui" timestamp with time zone,
	"khach_hang_id" uuid,
	"doi_tac_code" text,
	"dich_vu" text,
	"kenh" text,
	"nguoi_gui" uuid,
	"tieu_de" text,
	"noi_dung" text,
	"tai_lieu" text,
	"dong_y_chia_se" boolean DEFAULT false NOT NULL,
	"trang_thai" text,
	"ghi_chu_dt" text,
	"ngay_cap_nhat" timestamp with time zone,
	"don_hang_id" uuid,
	CONSTRAINT "gioi_thieu_dt_code_unique" UNIQUE("code"),
	CONSTRAINT "gioi_thieu_dt_trang_thai_chk" CHECK ("sales"."gioi_thieu_dt"."trang_thai" in ('da_gui', 'doi_tac_da_lien_he_khach', 'khach_dong_y_dung', 'khach_khong_dung'))
);
--> statement-breakpoint
CREATE TABLE "fin"."hoa_hong" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ky" text,
	"tu_ngay" date,
	"den_ngay" date,
	"ngt_code" text NOT NULL,
	"so_don" integer,
	"doanh_thu_da_thu" numeric(18, 0),
	"so_tien_tinh" numeric(18, 0),
	"dieu_chinh" numeric(18, 0),
	"so_tien" numeric(18, 0),
	"trang_thai" text,
	"ngay_chi" date,
	"phieu_chi_id" uuid,
	"nguoi_chot" uuid,
	"ngay_chot" timestamp with time zone,
	"ghi_chu" text,
	CONSTRAINT "hoa_hong_code_unique" UNIQUE("code"),
	CONSTRAINT "hoa_hong_trang_thai_chk" CHECK ("fin"."hoa_hong"."trang_thai" in ('chua_chi', 'da_chi'))
);
--> statement-breakpoint
CREATE TABLE "fin"."hoa_hong_khoan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"hoa_hong_id" uuid NOT NULL,
	"phieu_code" text NOT NULL,
	"don_code" text,
	"co_so" numeric(18, 0),
	"ty_le" numeric(5, 2),
	"hoa_hong" numeric(18, 0),
	CONSTRAINT "hoa_hong_khoan_hoa_hong_stt_uq" UNIQUE("hoa_hong_id","stt"),
	CONSTRAINT "hoa_hong_khoan_phieu_uq" UNIQUE("phieu_code")
);
--> statement-breakpoint
ALTER TABLE "crm"."doi_tac" ADD CONSTRAINT "doi_tac_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."doi_tac" ADD CONSTRAINT "doi_tac_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."nguoi_gioi_thieu" ADD CONSTRAINT "nguoi_gioi_thieu_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."nguoi_gioi_thieu" ADD CONSTRAINT "nguoi_gioi_thieu_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."gioi_thieu_dt" ADD CONSTRAINT "gioi_thieu_dt_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."gioi_thieu_dt" ADD CONSTRAINT "gioi_thieu_dt_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."gioi_thieu_dt" ADD CONSTRAINT "gioi_thieu_dt_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."gioi_thieu_dt" ADD CONSTRAINT "gioi_thieu_dt_nguoi_gui_users_id_fk" FOREIGN KEY ("nguoi_gui") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."gioi_thieu_dt" ADD CONSTRAINT "gioi_thieu_dt_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."hoa_hong" ADD CONSTRAINT "hoa_hong_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."hoa_hong" ADD CONSTRAINT "hoa_hong_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."hoa_hong" ADD CONSTRAINT "hoa_hong_phieu_chi_id_thanh_toan_id_fk" FOREIGN KEY ("phieu_chi_id") REFERENCES "fin"."thanh_toan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."hoa_hong" ADD CONSTRAINT "hoa_hong_nguoi_chot_users_id_fk" FOREIGN KEY ("nguoi_chot") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."hoa_hong_khoan" ADD CONSTRAINT "hoa_hong_khoan_hoa_hong_id_hoa_hong_id_fk" FOREIGN KEY ("hoa_hong_id") REFERENCES "fin"."hoa_hong"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gioi_thieu_dt_khach_hang_idx" ON "sales"."gioi_thieu_dt" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "hoa_hong_ngt_idx" ON "fin"."hoa_hong" USING btree ("ngt_code");