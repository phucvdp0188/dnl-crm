CREATE TYPE "sys"."tin_kenh" AS ENUM('email', 'zalo_tu_van', 'zns');--> statement-breakpoint
CREATE TYPE "sys"."tin_trang_thai" AS ENUM('cho', 'dang_gui', 'da_gui', 'loi', 'bo_qua', 'khong_ro', 'het_han');--> statement-breakpoint
CREATE TYPE "sys"."tin_uu_tien" AS ENUM('khach', 'noi_bo');--> statement-breakpoint
CREATE TABLE "sys"."tin_di" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"kenh" "sys"."tin_kenh" NOT NULL,
	"loai" text NOT NULL,
	"nhom_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"khoa_trung" text,
	"den" text NOT NULL,
	"so_nguoi_nhan" integer DEFAULT 1 NOT NULL,
	"khach_hang_id" uuid,
	"lien_he_id" uuid,
	"user_id" uuid,
	"noi_dung" jsonb,
	"uu_tien" "sys"."tin_uu_tien" DEFAULT 'khach' NOT NULL,
	"trang_thai" "sys"."tin_trang_thai" DEFAULT 'cho' NOT NULL,
	"so_lan" integer DEFAULT 0 NOT NULL,
	"lan_cuoi" timestamp with time zone,
	"gui_sau" timestamp with time zone DEFAULT now() NOT NULL,
	"het_han_luc" timestamp with time zone,
	"ket_qua_ma" text,
	"ket_qua_id" text,
	"doi_tuong" text,
	"doi_tuong_id" uuid,
	"xoa_noi_dung_luc" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tin_di_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "sys"."tin_di" ADD CONSTRAINT "tin_di_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."tin_di" ADD CONSTRAINT "tin_di_lien_he_id_lien_he_id_fk" FOREIGN KEY ("lien_he_id") REFERENCES "crm"."lien_he"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."tin_di" ADD CONSTRAINT "tin_di_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."tin_di" ADD CONSTRAINT "tin_di_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tin_di_khoa_trung_uq" ON "sys"."tin_di" USING btree ("khoa_trung");--> statement-breakpoint
CREATE INDEX "tin_di_cho_idx" ON "sys"."tin_di" USING btree ("gui_sau") WHERE "sys"."tin_di"."trang_thai" = 'cho';--> statement-breakpoint
CREATE INDEX "tin_di_lan_cuoi_idx" ON "sys"."tin_di" USING btree ("lan_cuoi");--> statement-breakpoint
CREATE INDEX "tin_di_khach_hang_idx" ON "sys"."tin_di" USING btree ("khach_hang_id");