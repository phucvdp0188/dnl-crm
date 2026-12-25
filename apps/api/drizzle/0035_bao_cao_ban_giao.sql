CREATE TABLE "ops"."ban_giao_kh" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"ly_do" text NOT NULL,
	"ngay_ban_giao" date NOT NULL,
	"tu_ky" text,
	"den_ky" text,
	"nguoi_giao" uuid,
	"ben_nhan" text,
	"chuc_vu_nhan" text,
	"sdt_nhan" text,
	"chi_tiet" jsonb NOT NULL,
	"cam_ket" text,
	"trang_thai" text NOT NULL,
	"file_ky" text,
	"nguoi_lap" uuid,
	"ngay_lap" timestamp with time zone,
	"ghi_chu" text,
	CONSTRAINT "ban_giao_kh_code_unique" UNIQUE("code"),
	CONSTRAINT "ban_giao_kh_ly_do_chk" CHECK ("ops"."ban_giao_kh"."ly_do" in ('ket_thuc_hop_dong', 'khach_tu_lam_ke_toan', 'chuyen_sang_don_vi_khac', 'ban_giao_dinh_ky', 'khach_yeu_cau', 'khac')),
	CONSTRAINT "ban_giao_kh_trang_thai_chk" CHECK ("ops"."ban_giao_kh"."trang_thai" in ('nhap', 'da_ban_giao'))
);
--> statement-breakpoint
CREATE TABLE "ops"."ban_giao_nv" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"nguoi_giao" uuid,
	"nguoi_nhan" uuid,
	"nguoi_xac_nhan" uuid,
	"ly_do" text,
	"ngay_ban_giao" date,
	"tu_ngay" date NOT NULL,
	"tinh_den_ngay" date NOT NULL,
	"so_lieu" jsonb NOT NULL,
	"noi_dung_khac" text,
	"trang_thai" text NOT NULL,
	"ngay_chuyen_giao" timestamp with time zone,
	"khoa_tai_khoan" boolean DEFAULT false NOT NULL,
	"ket_qua" jsonb,
	"file_ky" text,
	"nguoi_lap" uuid,
	"ngay_lap" timestamp with time zone,
	CONSTRAINT "ban_giao_nv_code_unique" UNIQUE("code"),
	CONSTRAINT "ban_giao_nv_trang_thai_chk" CHECK ("ops"."ban_giao_nv"."trang_thai" in ('nhap', 'da_chot', 'da_chuyen_giao'))
);
--> statement-breakpoint
CREATE TABLE "ops"."bao_cao_nv" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"nhan_vien_id" uuid,
	"loai_ky" text NOT NULL,
	"ky" text NOT NULL,
	"tu_ngay" date NOT NULL,
	"den_ngay" date NOT NULL,
	"so_lieu" jsonb NOT NULL,
	"ket_qua" text,
	"kho_khan" text,
	"ke_hoach" text,
	"de_xuat" text,
	"trang_thai" text NOT NULL,
	"nguoi_nhan" uuid,
	"ngay_gui" timestamp with time zone,
	"nhan_xet" text,
	"nguoi_xem" uuid,
	"ngay_xem" timestamp with time zone,
	CONSTRAINT "bao_cao_nv_code_unique" UNIQUE("code"),
	CONSTRAINT "bao_cao_nv_loai_ky_chk" CHECK ("ops"."bao_cao_nv"."loai_ky" in ('tuan', 'thang', 'quy', 'nam')),
	CONSTRAINT "bao_cao_nv_trang_thai_chk" CHECK ("ops"."bao_cao_nv"."trang_thai" in ('nhap', 'da_gui', 'da_xem'))
);
--> statement-breakpoint
CREATE TABLE "ops"."mau_ban_giao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"thu_tu" integer NOT NULL,
	"nhom" text NOT NULL,
	"ten_ho_so" text NOT NULL,
	"don_vi" text,
	"hinh_thuc" text NOT NULL,
	"nguon" text,
	"kich_hoat" boolean DEFAULT true NOT NULL,
	CONSTRAINT "mau_ban_giao_code_unique" UNIQUE("code"),
	CONSTRAINT "mau_ban_giao_hinh_thuc_chk" CHECK ("ops"."mau_ban_giao"."hinh_thuc" in ('ban_goc', 'ban_sao', 'file_dien_tu', 'ban_goc_file_dien_tu', 'thiet_bi')),
	CONSTRAINT "mau_ban_giao_nguon_chk" CHECK ("ops"."mau_ban_giao"."nguon" in ('bao_cao_da_nop', 'chung_tu_da_nhan', 'chu_ky_so', 'tai_khoan_dang_nhap', 'hop_dong', 'giay_phep_kd', 'goi_hoa_don_dien_tu'))
);
--> statement-breakpoint
ALTER TABLE "sys"."file" DROP CONSTRAINT "file_loai_chk";--> statement-breakpoint
ALTER TABLE "sys"."file" DROP CONSTRAINT "file_khach_hang_chk";--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_kh" ADD CONSTRAINT "ban_giao_kh_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_kh" ADD CONSTRAINT "ban_giao_kh_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_kh" ADD CONSTRAINT "ban_giao_kh_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_kh" ADD CONSTRAINT "ban_giao_kh_nguoi_giao_users_id_fk" FOREIGN KEY ("nguoi_giao") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_kh" ADD CONSTRAINT "ban_giao_kh_nguoi_lap_users_id_fk" FOREIGN KEY ("nguoi_lap") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_nv" ADD CONSTRAINT "ban_giao_nv_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_nv" ADD CONSTRAINT "ban_giao_nv_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_nv" ADD CONSTRAINT "ban_giao_nv_nguoi_giao_users_id_fk" FOREIGN KEY ("nguoi_giao") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_nv" ADD CONSTRAINT "ban_giao_nv_nguoi_nhan_users_id_fk" FOREIGN KEY ("nguoi_nhan") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_nv" ADD CONSTRAINT "ban_giao_nv_nguoi_xac_nhan_users_id_fk" FOREIGN KEY ("nguoi_xac_nhan") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ban_giao_nv" ADD CONSTRAINT "ban_giao_nv_nguoi_lap_users_id_fk" FOREIGN KEY ("nguoi_lap") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_nv" ADD CONSTRAINT "bao_cao_nv_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_nv" ADD CONSTRAINT "bao_cao_nv_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_nv" ADD CONSTRAINT "bao_cao_nv_nhan_vien_id_users_id_fk" FOREIGN KEY ("nhan_vien_id") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_nv" ADD CONSTRAINT "bao_cao_nv_nguoi_nhan_users_id_fk" FOREIGN KEY ("nguoi_nhan") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_nv" ADD CONSTRAINT "bao_cao_nv_nguoi_xem_users_id_fk" FOREIGN KEY ("nguoi_xem") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."mau_ban_giao" ADD CONSTRAINT "mau_ban_giao_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."mau_ban_giao" ADD CONSTRAINT "mau_ban_giao_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ban_giao_kh_khach_hang_idx" ON "ops"."ban_giao_kh" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "ban_giao_nv_nguoi_giao_idx" ON "ops"."ban_giao_nv" USING btree ("nguoi_giao");--> statement-breakpoint
CREATE INDEX "ban_giao_nv_nguoi_nhan_idx" ON "ops"."ban_giao_nv" USING btree ("nguoi_nhan");--> statement-breakpoint
CREATE UNIQUE INDEX "bao_cao_nv_ky_uq" ON "ops"."bao_cao_nv" USING btree ("nhan_vien_id","loai_ky","ky") WHERE "ops"."bao_cao_nv"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "bao_cao_nv_nguoi_nhan_idx" ON "ops"."bao_cao_nv" USING btree ("nguoi_nhan");--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_loai_chk" CHECK ("sys"."file"."loai" in ('chung_tu', 'bao_cao', 'hop_dong', 'cong_viec', 'du_an', 'goi_hddt', 'thu_chi', 'de_xuat', 'ban_giao_nv', 'ban_giao_kh'));--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_khach_hang_chk" CHECK ("sys"."file"."khach_hang_id" is not null or "sys"."file"."loai" in ('thu_chi', 'de_xuat', 'ban_giao_nv'));