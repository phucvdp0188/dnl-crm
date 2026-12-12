CREATE TABLE "crm"."chu_ky_so" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"nha_cung_cap" text,
	"ten_tren_cks" text,
	"so_serial" text,
	"goi_nam" text,
	"tu_ngay" date,
	"den_ngay" date,
	"nguoi_giu_token" text,
	"file_chung_thu" text,
	"ghi_chu" text,
	"don_hang_id" uuid,
	"trang_thai_lh" text,
	"lan_nhac_cuoi" timestamp with time zone,
	"kenh_nhac_cuoi" text,
	"trang_thai_sd" text,
	"ngay_ngung" date,
	"ly_do_ngung" text,
	"thay_bang_id" uuid,
	"lich_su" jsonb,
	CONSTRAINT "chu_ky_so_code_unique" UNIQUE("code"),
	CONSTRAINT "chu_ky_so_goi_nam_chk" CHECK ("crm"."chu_ky_so"."goi_nam" in ('nam_1', 'nam_2', 'nam_3', 'nam_4')),
	CONSTRAINT "chu_ky_so_trang_thai_lh_chk" CHECK ("crm"."chu_ky_so"."trang_thai_lh" in ('chua_lien_he', 'da_gui_email', 'da_nhan_zalo', 'da_goi', 'khach_hen', 'da_gia_han', 'khong_gia_han')),
	CONSTRAINT "chu_ky_so_trang_thai_sd_chk" CHECK ("crm"."chu_ky_so"."trang_thai_sd" in ('dang_dung', 'da_thay_the', 'ngung_su_dung'))
);
--> statement-breakpoint
CREATE TABLE "crm"."dich_vu_co_han" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"ma_dv" text,
	"ten_dv" text,
	"doi_tac_code" text,
	"nha_cung_cap" text,
	"so_serial" text,
	"tu_ngay" date,
	"den_ngay" date,
	"don_hang_id" uuid,
	"trang_thai" text,
	"trang_thai_lh" text,
	"lan_nhac_cuoi" timestamp with time zone,
	"kenh_nhac_cuoi" text,
	"ghi_chu" text,
	CONSTRAINT "dich_vu_co_han_code_unique" UNIQUE("code"),
	CONSTRAINT "dich_vu_co_han_trang_thai_chk" CHECK ("crm"."dich_vu_co_han"."trang_thai" in ('dang_dung', 'da_gia_han', 'ngung')),
	CONSTRAINT "dich_vu_co_han_trang_thai_lh_chk" CHECK ("crm"."dich_vu_co_han"."trang_thai_lh" in ('chua_lien_he', 'da_gui_email', 'da_nhan_zalo', 'da_goi', 'khach_hen', 'da_gia_han', 'khong_gia_han'))
);
--> statement-breakpoint
ALTER TABLE "crm"."chu_ky_so" ADD CONSTRAINT "chu_ky_so_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."chu_ky_so" ADD CONSTRAINT "chu_ky_so_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."chu_ky_so" ADD CONSTRAINT "chu_ky_so_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."chu_ky_so" ADD CONSTRAINT "chu_ky_so_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."chu_ky_so" ADD CONSTRAINT "chu_ky_so_thay_bang_id_chu_ky_so_id_fk" FOREIGN KEY ("thay_bang_id") REFERENCES "crm"."chu_ky_so"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."dich_vu_co_han" ADD CONSTRAINT "dich_vu_co_han_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."dich_vu_co_han" ADD CONSTRAINT "dich_vu_co_han_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."dich_vu_co_han" ADD CONSTRAINT "dich_vu_co_han_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."dich_vu_co_han" ADD CONSTRAINT "dich_vu_co_han_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chu_ky_so_khach_hang_idx" ON "crm"."chu_ky_so" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "chu_ky_so_den_ngay_idx" ON "crm"."chu_ky_so" USING btree ("den_ngay");--> statement-breakpoint
CREATE INDEX "dich_vu_co_han_khach_hang_idx" ON "crm"."dich_vu_co_han" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "dich_vu_co_han_den_ngay_idx" ON "crm"."dich_vu_co_han" USING btree ("den_ngay");--> statement-breakpoint
-- Như `0012`: khóa ngoại mới do Drizzle tạo không có DEFERRABLE; ETL nạp một lượt (chữ ký số trỏ vòng qua `thay_bang_id`).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT n.nspname AS sch, c.relname AS tbl, con.conname AS fk
    FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.contype = 'f'
      AND NOT con.condeferrable
      AND n.nspname = 'crm'
      AND c.relname IN ('chu_ky_so', 'dich_vu_co_han')
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE',
      r.sch, r.tbl, r.fk
    );
  END LOOP;
END $$;
