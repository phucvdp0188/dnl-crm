CREATE TABLE "ops"."cong_viec_binh_luan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"cong_viec_id" uuid NOT NULL,
	"luc" timestamp with time zone,
	"nguoi" uuid,
	"noi_dung" text,
	"file_dinh_kem" text,
	"nhac_ten" uuid[],
	CONSTRAINT "cong_viec_binh_luan_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "ops"."du_an_binh_luan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"du_an_id" uuid NOT NULL,
	"luc" timestamp with time zone,
	"nguoi" uuid,
	"noi_dung" text,
	"file_dinh_kem" text,
	"nhac_ten" uuid[],
	CONSTRAINT "du_an_binh_luan_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "sys"."file" DROP CONSTRAINT "file_loai_chk";--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_binh_luan" ADD CONSTRAINT "cong_viec_binh_luan_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_binh_luan" ADD CONSTRAINT "cong_viec_binh_luan_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_binh_luan" ADD CONSTRAINT "cong_viec_binh_luan_cong_viec_id_cong_viec_id_fk" FOREIGN KEY ("cong_viec_id") REFERENCES "ops"."cong_viec"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_binh_luan" ADD CONSTRAINT "cong_viec_binh_luan_nguoi_users_id_fk" FOREIGN KEY ("nguoi") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an_binh_luan" ADD CONSTRAINT "du_an_binh_luan_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an_binh_luan" ADD CONSTRAINT "du_an_binh_luan_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an_binh_luan" ADD CONSTRAINT "du_an_binh_luan_du_an_id_du_an_id_fk" FOREIGN KEY ("du_an_id") REFERENCES "ops"."du_an"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."du_an_binh_luan" ADD CONSTRAINT "du_an_binh_luan_nguoi_users_id_fk" FOREIGN KEY ("nguoi") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cong_viec_binh_luan_cong_viec_idx" ON "ops"."cong_viec_binh_luan" USING btree ("cong_viec_id");--> statement-breakpoint
CREATE INDEX "du_an_binh_luan_du_an_idx" ON "ops"."du_an_binh_luan" USING btree ("du_an_id");--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_loai_chk" CHECK ("sys"."file"."loai" in ('chung_tu', 'bao_cao', 'hop_dong', 'cong_viec', 'du_an'));--> statement-breakpoint
-- Như `0012`: khóa ngoại mới do Drizzle tạo không có DEFERRABLE; ETL nạp một lượt.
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
      AND n.nspname = 'ops'
      AND c.relname IN ('cong_viec_binh_luan', 'du_an_binh_luan')
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE',
      r.sch, r.tbl, r.fk
    );
  END LOOP;
END $$;
