CREATE TABLE "crm"."co_quan_quan_ly" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"loai" text,
	"ten_co_quan" text,
	"ma_co_quan" text,
	"ma_don_vi" text,
	"cu_phap_nop" text,
	"tai_khoan" jsonb,
	"can_bo" text,
	"sdt" text,
	"email" text,
	"dia_chi" text,
	"ghi_chu" text,
	"thu_tu" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "co_quan_quan_ly_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "crm"."goi_hddt" (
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
	"ky_hieu" text,
	"goi_so_luong" integer NOT NULL,
	"ngay_mua" date,
	"so_da_dung_dau_ky" integer DEFAULT 0 NOT NULL,
	"trang_thai" text DEFAULT 'dang_dung' NOT NULL,
	"file_hop_dong" text,
	"ghi_chu" text,
	"don_hang_id" uuid,
	CONSTRAINT "goi_hddt_code_unique" UNIQUE("code"),
	CONSTRAINT "goi_hddt_trang_thai_chk" CHECK ("crm"."goi_hddt"."trang_thai" in ('dang_dung', 'ngung_dung'))
);
--> statement-breakpoint
ALTER TABLE "sys"."file" DROP CONSTRAINT "file_loai_chk";--> statement-breakpoint
ALTER TABLE "crm"."co_quan_quan_ly" ADD CONSTRAINT "co_quan_quan_ly_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_quan_quan_ly" ADD CONSTRAINT "co_quan_quan_ly_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."co_quan_quan_ly" ADD CONSTRAINT "co_quan_quan_ly_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."goi_hddt" ADD CONSTRAINT "goi_hddt_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."goi_hddt" ADD CONSTRAINT "goi_hddt_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."goi_hddt" ADD CONSTRAINT "goi_hddt_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."goi_hddt" ADD CONSTRAINT "goi_hddt_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "co_quan_quan_ly_khach_hang_idx" ON "crm"."co_quan_quan_ly" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "goi_hddt_khach_hang_idx" ON "crm"."goi_hddt" USING btree ("khach_hang_id");--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_loai_chk" CHECK ("sys"."file"."loai" in ('chung_tu', 'bao_cao', 'hop_dong', 'cong_viec', 'du_an', 'goi_hddt'));--> statement-breakpoint
-- Khóa ngoại mới do Drizzle tạo không có DEFERRABLE; ETL nạp một lượt (như `0021`).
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
      AND (
        n.nspname IN ('crm', 'sales', 'fin', 'ops')
        OR (n.nspname = 'sys' AND c.relname IN ('users', 'danh_muc', 'cai_dat'))
      )
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE',
      r.sch, r.tbl, r.fk
    );
  END LOOP;
END $$;
