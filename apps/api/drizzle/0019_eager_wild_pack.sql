CREATE TABLE "ops"."lan_nhan_chung_tu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"ky" text NOT NULL,
	"ma_lan" uuid NOT NULL,
	"nguon" text NOT NULL,
	"nguoi_nhan" uuid,
	"nhan_luc" timestamp with time zone NOT NULL,
	"ghi_chu" text,
	"bao_khach" boolean DEFAULT false NOT NULL,
	"bao_ly_do" text,
	CONSTRAINT "lan_nhan_chung_tu_code_unique" UNIQUE("code"),
	CONSTRAINT "lan_nhan_chung_tu_ma_lan_unique" UNIQUE("ma_lan"),
	CONSTRAINT "lan_nhan_chung_tu_ky_chk" CHECK ("ops"."lan_nhan_chung_tu"."ky" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "lan_nhan_chung_tu_nguon_chk" CHECK ("ops"."lan_nhan_chung_tu"."nguon" in ('truc_tiep', 'zalo', 'email', 'khac'))
);
--> statement-breakpoint
CREATE TABLE "ops"."lan_nhan_chung_tu_muc" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lan_nhan_id" uuid NOT NULL,
	"ho_so_id" uuid NOT NULL,
	"loai_chung_tu" text NOT NULL,
	"trang_thai" text NOT NULL,
	"tep_ids" uuid[] NOT NULL,
	CONSTRAINT "lan_nhan_chung_tu_muc_stt_uq" UNIQUE("lan_nhan_id","stt"),
	CONSTRAINT "lan_nhan_chung_tu_muc_trang_thai_chk" CHECK ("ops"."lan_nhan_chung_tu_muc"."trang_thai" in ('chua_nhan', 'da_nhan', 'thieu', 'khong_phat_sinh'))
);
--> statement-breakpoint
ALTER TABLE "ops"."lan_nhan_chung_tu" ADD CONSTRAINT "lan_nhan_chung_tu_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."lan_nhan_chung_tu" ADD CONSTRAINT "lan_nhan_chung_tu_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."lan_nhan_chung_tu" ADD CONSTRAINT "lan_nhan_chung_tu_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."lan_nhan_chung_tu" ADD CONSTRAINT "lan_nhan_chung_tu_nguoi_nhan_users_id_fk" FOREIGN KEY ("nguoi_nhan") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."lan_nhan_chung_tu_muc" ADD CONSTRAINT "lan_nhan_chung_tu_muc_lan_nhan_id_lan_nhan_chung_tu_id_fk" FOREIGN KEY ("lan_nhan_id") REFERENCES "ops"."lan_nhan_chung_tu"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."lan_nhan_chung_tu_muc" ADD CONSTRAINT "lan_nhan_chung_tu_muc_ho_so_id_ho_so_chung_tu_id_fk" FOREIGN KEY ("ho_so_id") REFERENCES "ops"."ho_so_chung_tu"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lan_nhan_chung_tu_khach_idx" ON "ops"."lan_nhan_chung_tu" USING btree ("khach_hang_id","ky");--> statement-breakpoint
CREATE INDEX "lan_nhan_chung_tu_muc_ho_so_idx" ON "ops"."lan_nhan_chung_tu_muc" USING btree ("ho_so_id");--> statement-breakpoint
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
      AND c.relname IN ('lan_nhan_chung_tu', 'lan_nhan_chung_tu_muc')
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE',
      r.sch, r.tbl, r.fk
    );
  END LOOP;
END $$;
