CREATE TABLE "sales"."hop_dong_phu_luc" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"hop_dong_id" uuid NOT NULL,
	"so_pl" text NOT NULL,
	"tieu_de" text NOT NULL,
	"noi_dung" text,
	"hieu_luc_tu" date,
	"den_ngay_moi" date,
	"gia_tri_them" numeric(18, 0),
	"van_ban_id" uuid,
	"trang_thai" text DEFAULT 'nhap' NOT NULL,
	"ngay_ky" date,
	"link_ban_ky" text,
	CONSTRAINT "hop_dong_phu_luc_code_unique" UNIQUE("code"),
	CONSTRAINT "hop_dong_phu_luc_so_uq" UNIQUE("hop_dong_id","so_pl"),
	CONSTRAINT "hop_dong_phu_luc_trang_thai_chk" CHECK ("sales"."hop_dong_phu_luc"."trang_thai" in ('nhap', 'da_ky'))
);
--> statement-breakpoint
CREATE TABLE "sales"."mau_van_ban" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ten_mau" text NOT NULL,
	"loai_vb" text NOT NULL,
	"ap_dung" text,
	"mac_dinh" boolean DEFAULT false NOT NULL,
	"kich_hoat" boolean DEFAULT true NOT NULL,
	"ma_goc" text,
	"noi_dung" text NOT NULL,
	"cap_nhat" text,
	CONSTRAINT "mau_van_ban_code_unique" UNIQUE("code"),
	CONSTRAINT "mau_van_ban_loai_vb_chk" CHECK ("sales"."mau_van_ban"."loai_vb" in ('bao_gia', 'xac_nhan_don_hang', 'hop_dong', 'phu_luc_hop_dong', 'de_nghi_thanh_toan', 'de_nghi_tam_ung', 'bien_ban_thanh_ly_hop_dong', 'phieu_yeu_cau_dich_vu', 'bien_ban_doi_soat', 'giay_uy_quyen'))
);
--> statement-breakpoint
CREATE TABLE "sales"."van_ban" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"loai_vb" text NOT NULL,
	"tieu_de" text,
	"khach_hang_id" uuid,
	"bao_gia_id" uuid,
	"don_hang_id" uuid,
	"hop_dong_id" uuid,
	"phu_luc_id" uuid,
	"mau_id" uuid,
	"mau_code" text,
	"mau_ten" text,
	"mau_noi_dung" text NOT NULL,
	"du_lieu" jsonb NOT NULL,
	"goc_id" uuid,
	"phien_ban" integer DEFAULT 1 NOT NULL,
	"trang_thai" text DEFAULT 'nhap' NOT NULL,
	"ngay_gui" date,
	"ngay_ky" date,
	"link_ban_ky" text,
	CONSTRAINT "van_ban_code_unique" UNIQUE("code"),
	CONSTRAINT "van_ban_goc_phien_ban_uq" UNIQUE("goc_id","phien_ban"),
	CONSTRAINT "van_ban_loai_vb_chk" CHECK ("sales"."van_ban"."loai_vb" in ('bao_gia', 'xac_nhan_don_hang', 'hop_dong', 'phu_luc_hop_dong', 'de_nghi_thanh_toan', 'de_nghi_tam_ung', 'bien_ban_thanh_ly_hop_dong', 'phieu_yeu_cau_dich_vu', 'bien_ban_doi_soat', 'giay_uy_quyen')),
	CONSTRAINT "van_ban_trang_thai_chk" CHECK ("sales"."van_ban"."trang_thai" in ('nhap', 'da_gui', 'da_ky', 'thay_the'))
);
--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" DROP CONSTRAINT "bao_gia_trang_thai_chk";--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD COLUMN "goc_id" uuid;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD COLUMN "phien_ban" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong" ADD COLUMN "cach_tinh_gia" text DEFAULT 'tron_goi' NOT NULL;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong_phu_luc" ADD CONSTRAINT "hop_dong_phu_luc_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong_phu_luc" ADD CONSTRAINT "hop_dong_phu_luc_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong_phu_luc" ADD CONSTRAINT "hop_dong_phu_luc_hop_dong_id_hop_dong_id_fk" FOREIGN KEY ("hop_dong_id") REFERENCES "sales"."hop_dong"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."hop_dong_phu_luc" ADD CONSTRAINT "hop_dong_phu_luc_van_ban_id_van_ban_id_fk" FOREIGN KEY ("van_ban_id") REFERENCES "sales"."van_ban"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."mau_van_ban" ADD CONSTRAINT "mau_van_ban_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."mau_van_ban" ADD CONSTRAINT "mau_van_ban_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."van_ban" ADD CONSTRAINT "van_ban_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."van_ban" ADD CONSTRAINT "van_ban_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."van_ban" ADD CONSTRAINT "van_ban_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."van_ban" ADD CONSTRAINT "van_ban_bao_gia_id_bao_gia_id_fk" FOREIGN KEY ("bao_gia_id") REFERENCES "sales"."bao_gia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."van_ban" ADD CONSTRAINT "van_ban_don_hang_id_don_hang_id_fk" FOREIGN KEY ("don_hang_id") REFERENCES "sales"."don_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."van_ban" ADD CONSTRAINT "van_ban_hop_dong_id_hop_dong_id_fk" FOREIGN KEY ("hop_dong_id") REFERENCES "sales"."hop_dong"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."van_ban" ADD CONSTRAINT "van_ban_mau_id_mau_van_ban_id_fk" FOREIGN KEY ("mau_id") REFERENCES "sales"."mau_van_ban"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."van_ban" ADD CONSTRAINT "van_ban_goc_id_van_ban_id_fk" FOREIGN KEY ("goc_id") REFERENCES "sales"."van_ban"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hop_dong_phu_luc_hop_dong_idx" ON "sales"."hop_dong_phu_luc" USING btree ("hop_dong_id");--> statement-breakpoint
CREATE INDEX "mau_van_ban_loai_idx" ON "sales"."mau_van_ban" USING btree ("loai_vb");--> statement-breakpoint
CREATE INDEX "van_ban_khach_hang_idx" ON "sales"."van_ban" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "van_ban_hop_dong_idx" ON "sales"."van_ban" USING btree ("hop_dong_id");--> statement-breakpoint
CREATE INDEX "van_ban_bao_gia_idx" ON "sales"."van_ban" USING btree ("bao_gia_id");--> statement-breakpoint
CREATE INDEX "van_ban_don_hang_idx" ON "sales"."van_ban" USING btree ("don_hang_id");--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD CONSTRAINT "bao_gia_goc_id_bao_gia_id_fk" FOREIGN KEY ("goc_id") REFERENCES "sales"."bao_gia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD CONSTRAINT "bao_gia_trang_thai_chk" CHECK ("sales"."bao_gia"."trang_thai" in ('nhap', 'da_gui', 'khach_dong_y', 'yeu_cau_sua', 'chap_nhan', 'tu_choi', 'het_hieu_luc', 'thay_the'));--> statement-breakpoint
ALTER TABLE "sales"."hop_dong" ADD CONSTRAINT "hop_dong_cach_tinh_gia_chk" CHECK ("sales"."hop_dong"."cach_tinh_gia" in ('tron_goi', 'theo_thang'));
--> statement-breakpoint
-- Khóa ngoại bảng nghiệp vụ phải DEFERRABLE như 0003 (test pilot-schema).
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
