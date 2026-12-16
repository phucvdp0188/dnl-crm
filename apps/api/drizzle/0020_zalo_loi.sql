CREATE TABLE "sys"."bi_mat_tich_hop" (
	"ten" text PRIMARY KEY NOT NULL,
	"gia_tri" "bytea" NOT NULL,
	"phien_ban_khoa" text NOT NULL,
	"het_han" timestamp with time zone,
	"cap_nhat_luc" timestamp with time zone DEFAULT now() NOT NULL,
	"cap_nhat_boi" text
);
--> statement-breakpoint
CREATE TABLE "crm"."trao_doi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"khach_hang_id" uuid NOT NULL,
	"ben_gui" text NOT NULL,
	"nguoi_gui" uuid,
	"kenh" text NOT NULL,
	"noi_dung" text,
	"ma_ngoai" text,
	"luc" timestamp with time zone NOT NULL,
	"xoa_noi_dung_luc" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "trao_doi_code_unique" UNIQUE("code"),
	CONSTRAINT "trao_doi_ben_gui_chk" CHECK ("crm"."trao_doi"."ben_gui" in ('khach','nhan_vien')),
	CONSTRAINT "trao_doi_kenh_chk" CHECK ("crm"."trao_doi"."kenh" in ('zalo','cong_khach','email'))
);
--> statement-breakpoint
CREATE TABLE "crm"."zalo_su_kien" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"ma_ngoai" text NOT NULL,
	"nguon" text NOT NULL,
	"uid" text NOT NULL,
	"ten_zalo" text,
	"loai" text NOT NULL,
	"noi_dung" text,
	"luc_gui" timestamp with time zone NOT NULL,
	"trang_thai" text DEFAULT 'cho_xu_ly' NOT NULL,
	"ket_qua_ma" text,
	"khach_hang_id" uuid,
	"lien_he_id" uuid,
	"xoa_noi_dung_luc" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "zalo_su_kien_code_unique" UNIQUE("code"),
	CONSTRAINT "zalo_su_kien_trang_thai_chk" CHECK ("crm"."zalo_su_kien"."trang_thai" in ('cho_xu_ly','da_xu_ly','chua_lien_ket','bo_qua','loi')),
	CONSTRAINT "zalo_su_kien_nguon_chk" CHECK ("crm"."zalo_su_kien"."nguon" in ('webhook','doi_soat','chuyen_du_lieu'))
);
--> statement-breakpoint
ALTER TABLE "crm"."trao_doi" ADD CONSTRAINT "trao_doi_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."trao_doi" ADD CONSTRAINT "trao_doi_nguoi_gui_users_id_fk" FOREIGN KEY ("nguoi_gui") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zalo_su_kien" ADD CONSTRAINT "zalo_su_kien_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."zalo_su_kien" ADD CONSTRAINT "zalo_su_kien_lien_he_id_lien_he_id_fk" FOREIGN KEY ("lien_he_id") REFERENCES "crm"."lien_he"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "trao_doi_ma_ngoai_uq" ON "crm"."trao_doi" USING btree ("ma_ngoai");--> statement-breakpoint
CREATE INDEX "trao_doi_khach_hang_idx" ON "crm"."trao_doi" USING btree ("khach_hang_id","luc");--> statement-breakpoint
CREATE UNIQUE INDEX "zalo_su_kien_ma_ngoai_uq" ON "crm"."zalo_su_kien" USING btree ("ma_ngoai");--> statement-breakpoint
CREATE INDEX "zalo_su_kien_trang_thai_idx" ON "crm"."zalo_su_kien" USING btree ("trang_thai","luc_gui");--> statement-breakpoint
CREATE INDEX "zalo_su_kien_uid_idx" ON "crm"."zalo_su_kien" USING btree ("uid");