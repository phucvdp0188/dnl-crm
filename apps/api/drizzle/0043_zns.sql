CREATE TABLE "crm"."zns_chien_dich" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ten" text NOT NULL,
	"template_id" text NOT NULL,
	"tham_so" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"bo_loc" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"noi_dung_oa" text,
	"lich" text DEFAULT 'ngay' NOT NULL,
	"hen_luc" timestamp with time zone,
	"moi_ngay" integer DEFAULT 0 NOT NULL,
	"trang_thai" text DEFAULT 'nhap' NOT NULL,
	"nguoi_duyet" uuid,
	"ngay_duyet" timestamp with time zone,
	"ly_do" text,
	"uoc_tinh" integer DEFAULT 0 NOT NULL,
	"uoc_oa" integer DEFAULT 0 NOT NULL,
	"uoc_chi_phi" numeric(18, 0) DEFAULT '0' NOT NULL,
	CONSTRAINT "zns_chien_dich_code_unique" UNIQUE("code"),
	CONSTRAINT "zns_chien_dich_lich_chk" CHECK ("crm"."zns_chien_dich"."lich" in ('ngay', 'hen', 'chia_dot')),
	CONSTRAINT "zns_chien_dich_trang_thai_chk" CHECK ("crm"."zns_chien_dich"."trang_thai" in ('nhap', 'cho_duyet', 'tu_choi', 'da_duyet', 'dang_gui', 'dung', 'xong'))
);
--> statement-breakpoint
CREATE TABLE "crm"."zns_gui" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"luc" timestamp with time zone NOT NULL,
	"nguon" text NOT NULL,
	"loai_tin" text,
	"chien_dich_id" uuid,
	"khach_hang_id" uuid,
	"sdt" text,
	"qua_oa" boolean DEFAULT false NOT NULL,
	"template_id" text,
	"chi_phi" numeric(18, 0) DEFAULT '0' NOT NULL,
	"trang_thai" text NOT NULL,
	"ma_loi" text,
	"ghi_chu" text,
	"msg_id" text,
	"tin_di_id" uuid,
	CONSTRAINT "zns_gui_code_unique" UNIQUE("code"),
	CONSTRAINT "zns_gui_nguon_chk" CHECK ("crm"."zns_gui"."nguon" in ('tu_dong', 'chien_dich')),
	CONSTRAINT "zns_gui_trang_thai_chk" CHECK ("crm"."zns_gui"."trang_thai" in ('dang_cho', 'thanh_cong', 'loi', 'chan', 'khong_ro')),
	CONSTRAINT "zns_gui_chi_phi_chk" CHECK ("crm"."zns_gui"."chi_phi" >= 0)
);
--> statement-breakpoint
CREATE TABLE "crm"."zns_mau" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"template_id" text NOT NULL,
	"ten" text,
	"tag" text,
	"don_gia" numeric(18, 0) DEFAULT '0' NOT NULL,
	"gia_tay" boolean DEFAULT false NOT NULL,
	"tham_so" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ghep_truong" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"da_duyet" boolean DEFAULT false NOT NULL,
	"chi_chien_dich" boolean DEFAULT false NOT NULL,
	"dong_bo_luc" timestamp with time zone,
	CONSTRAINT "zns_mau_code_unique" UNIQUE("code"),
	CONSTRAINT "zns_mau_tag_chk" CHECK ("crm"."zns_mau"."tag" in ('giao_dich', 'cham_soc', 'quang_ba')),
	CONSTRAINT "zns_mau_don_gia_chk" CHECK ("crm"."zns_mau"."don_gia" >= 0)
);
--> statement-breakpoint
CREATE TABLE "crm"."zns_nguoi_nhan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"chien_dich_id" uuid NOT NULL,
	"khach_hang_id" uuid NOT NULL,
	"sdt" text,
	"uid" text,
	CONSTRAINT "zns_nguoi_nhan_dich_chk" CHECK (num_nonnulls("crm"."zns_nguoi_nhan"."sdt", "crm"."zns_nguoi_nhan"."uid") = 1)
);
--> statement-breakpoint
ALTER TABLE "crm"."khach_hang" ADD COLUMN "zns_tu_choi" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "crm"."zns_chien_dich" ADD CONSTRAINT "zns_chien_dich_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_chien_dich" ADD CONSTRAINT "zns_chien_dich_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_chien_dich" ADD CONSTRAINT "zns_chien_dich_nguoi_duyet_users_id_fk" FOREIGN KEY ("nguoi_duyet") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_gui" ADD CONSTRAINT "zns_gui_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_gui" ADD CONSTRAINT "zns_gui_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_gui" ADD CONSTRAINT "zns_gui_chien_dich_id_zns_chien_dich_id_fk" FOREIGN KEY ("chien_dich_id") REFERENCES "crm"."zns_chien_dich"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_gui" ADD CONSTRAINT "zns_gui_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_gui" ADD CONSTRAINT "zns_gui_tin_di_id_tin_di_id_fk" FOREIGN KEY ("tin_di_id") REFERENCES "sys"."tin_di"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_mau" ADD CONSTRAINT "zns_mau_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_mau" ADD CONSTRAINT "zns_mau_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_nguoi_nhan" ADD CONSTRAINT "zns_nguoi_nhan_chien_dich_id_zns_chien_dich_id_fk" FOREIGN KEY ("chien_dich_id") REFERENCES "crm"."zns_chien_dich"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zns_nguoi_nhan" ADD CONSTRAINT "zns_nguoi_nhan_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "zns_chien_dich_trang_thai_idx" ON "crm"."zns_chien_dich" USING btree ("trang_thai");--> statement-breakpoint
CREATE INDEX "zns_gui_luc_idx" ON "crm"."zns_gui" USING btree ("luc");--> statement-breakpoint
CREATE INDEX "zns_gui_khach_idx" ON "crm"."zns_gui" USING btree ("khach_hang_id","luc");--> statement-breakpoint
CREATE INDEX "zns_gui_chien_dich_idx" ON "crm"."zns_gui" USING btree ("chien_dich_id");--> statement-breakpoint
CREATE UNIQUE INDEX "zns_gui_tin_di_uq" ON "crm"."zns_gui" USING btree ("tin_di_id");--> statement-breakpoint
CREATE UNIQUE INDEX "zns_mau_template_uq" ON "crm"."zns_mau" USING btree ("template_id") WHERE "crm"."zns_mau"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "zns_nguoi_nhan_khach_uq" ON "crm"."zns_nguoi_nhan" USING btree ("chien_dich_id","khach_hang_id");--> statement-breakpoint
CREATE UNIQUE INDEX "zns_nguoi_nhan_stt_uq" ON "crm"."zns_nguoi_nhan" USING btree ("chien_dich_id","stt");