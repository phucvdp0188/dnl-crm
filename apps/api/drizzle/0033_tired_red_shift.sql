CREATE TABLE "ops"."de_xuat" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"loai_id" uuid NOT NULL,
	"ten_loai" text NOT NULL,
	"tieu_de" text NOT NULL,
	"nguoi_tao" uuid,
	"ngay_gui" timestamp with time zone,
	"du_lieu" jsonb NOT NULL,
	"so_tien" numeric(18, 0),
	"khach_hang_id" uuid,
	"tu_ngay" date,
	"den_ngay" date,
	"che_do" text NOT NULL,
	"chi_ho" boolean DEFAULT false NOT NULL,
	"can_chi" boolean DEFAULT false NOT NULL,
	"vai_tam_ung" text,
	"buoc" jsonb NOT NULL,
	"nguoi_duyet" uuid[] DEFAULT '{}' NOT NULL,
	"trang_thai" text NOT NULL,
	"ngay_xong" timestamp with time zone,
	"cong_no_id" uuid,
	"phieu_chi_id" uuid,
	"phieu_thu_id" uuid,
	"tam_ung_id" uuid,
	"so_tru_tam_ung" numeric(18, 0),
	"so_thu_tam_ung" numeric(18, 0),
	"file_dinh_kem" text,
	"ghi_chu" text,
	CONSTRAINT "de_xuat_code_unique" UNIQUE("code"),
	CONSTRAINT "de_xuat_trang_thai_chk" CHECK ("ops"."de_xuat"."trang_thai" in ('cho_duyet', 'can_bo_sung', 'da_duyet', 'da_chi', 'tu_choi', 'da_huy')),
	CONSTRAINT "de_xuat_che_do_chk" CHECK ("ops"."de_xuat"."che_do" in ('noi_tiep', 'song_song')),
	CONSTRAINT "de_xuat_vai_tam_ung_chk" CHECK ("ops"."de_xuat"."vai_tam_ung" in ('tam_ung', 'hoan_ung'))
);
--> statement-breakpoint
CREATE TABLE "ops"."de_xuat_binh_luan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"de_xuat_id" uuid NOT NULL,
	"luc" timestamp with time zone,
	"nguoi" uuid,
	"noi_dung" text,
	"file_dinh_kem" text,
	"nhac_ten" uuid[],
	CONSTRAINT "de_xuat_binh_luan_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "ops"."loai_de_xuat" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ten_loai" text NOT NULL,
	"nhom" text NOT NULL,
	"icon" text,
	"mo_ta" text,
	"truong" jsonb NOT NULL,
	"luong_duyet" jsonb NOT NULL,
	"che_do" text NOT NULL,
	"chi_ho" boolean DEFAULT false NOT NULL,
	"can_chi" boolean DEFAULT false NOT NULL,
	"vai_tam_ung" text,
	"kich_hoat" boolean DEFAULT true NOT NULL,
	"thu_tu" integer,
	CONSTRAINT "loai_de_xuat_code_unique" UNIQUE("code"),
	CONSTRAINT "loai_de_xuat_nhom_chk" CHECK ("ops"."loai_de_xuat"."nhom" in ('nhan_su', 'tai_chinh', 'hanh_chinh', 'nghiep_vu', 'khac')),
	CONSTRAINT "loai_de_xuat_che_do_chk" CHECK ("ops"."loai_de_xuat"."che_do" in ('noi_tiep', 'song_song')),
	CONSTRAINT "loai_de_xuat_vai_tam_ung_chk" CHECK ("ops"."loai_de_xuat"."vai_tam_ung" in ('tam_ung', 'hoan_ung'))
);
--> statement-breakpoint
ALTER TABLE "sys"."file" DROP CONSTRAINT "file_loai_chk";--> statement-breakpoint
ALTER TABLE "sys"."file" DROP CONSTRAINT "file_khach_hang_chk";--> statement-breakpoint
ALTER TABLE "ops"."de_xuat" ADD CONSTRAINT "de_xuat_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat" ADD CONSTRAINT "de_xuat_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat" ADD CONSTRAINT "de_xuat_loai_id_loai_de_xuat_id_fk" FOREIGN KEY ("loai_id") REFERENCES "ops"."loai_de_xuat"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat" ADD CONSTRAINT "de_xuat_nguoi_tao_users_id_fk" FOREIGN KEY ("nguoi_tao") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat" ADD CONSTRAINT "de_xuat_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat" ADD CONSTRAINT "de_xuat_cong_no_id_cong_no_id_fk" FOREIGN KEY ("cong_no_id") REFERENCES "fin"."cong_no"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat" ADD CONSTRAINT "de_xuat_phieu_chi_id_thanh_toan_id_fk" FOREIGN KEY ("phieu_chi_id") REFERENCES "fin"."thanh_toan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat" ADD CONSTRAINT "de_xuat_phieu_thu_id_thanh_toan_id_fk" FOREIGN KEY ("phieu_thu_id") REFERENCES "fin"."thanh_toan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat" ADD CONSTRAINT "de_xuat_tam_ung_id_de_xuat_id_fk" FOREIGN KEY ("tam_ung_id") REFERENCES "ops"."de_xuat"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat_binh_luan" ADD CONSTRAINT "de_xuat_binh_luan_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat_binh_luan" ADD CONSTRAINT "de_xuat_binh_luan_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat_binh_luan" ADD CONSTRAINT "de_xuat_binh_luan_de_xuat_id_de_xuat_id_fk" FOREIGN KEY ("de_xuat_id") REFERENCES "ops"."de_xuat"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."de_xuat_binh_luan" ADD CONSTRAINT "de_xuat_binh_luan_nguoi_users_id_fk" FOREIGN KEY ("nguoi") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."loai_de_xuat" ADD CONSTRAINT "loai_de_xuat_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."loai_de_xuat" ADD CONSTRAINT "loai_de_xuat_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "de_xuat_cong_no_uq" ON "ops"."de_xuat" USING btree ("cong_no_id");--> statement-breakpoint
CREATE UNIQUE INDEX "de_xuat_phieu_chi_uq" ON "ops"."de_xuat" USING btree ("phieu_chi_id");--> statement-breakpoint
CREATE INDEX "de_xuat_nguoi_tao_idx" ON "ops"."de_xuat" USING btree ("nguoi_tao");--> statement-breakpoint
CREATE INDEX "de_xuat_trang_thai_idx" ON "ops"."de_xuat" USING btree ("trang_thai");--> statement-breakpoint
CREATE INDEX "de_xuat_khach_hang_idx" ON "ops"."de_xuat" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "de_xuat_tam_ung_idx" ON "ops"."de_xuat" USING btree ("tam_ung_id");--> statement-breakpoint
CREATE INDEX "de_xuat_nguoi_duyet_idx" ON "ops"."de_xuat" USING gin ("nguoi_duyet");--> statement-breakpoint
CREATE INDEX "de_xuat_binh_luan_de_xuat_idx" ON "ops"."de_xuat_binh_luan" USING btree ("de_xuat_id");--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_loai_chk" CHECK ("sys"."file"."loai" in ('chung_tu', 'bao_cao', 'hop_dong', 'cong_viec', 'du_an', 'goi_hddt', 'thu_chi', 'de_xuat'));--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_khach_hang_chk" CHECK ("sys"."file"."khach_hang_id" is not null or "sys"."file"."loai" in ('thu_chi', 'de_xuat'));