CREATE TABLE "crm"."khao_sat" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"loai" text NOT NULL,
	"nguon" text,
	"tu_dong" boolean DEFAULT false NOT NULL,
	"kenh" text,
	"ngay_gui" timestamp with time zone,
	"het_han" date,
	"trang_thai" text DEFAULT 'cho_tra_loi' NOT NULL,
	"diem" integer,
	"nps" integer,
	"tieu_chi" jsonb,
	"y_kien" text,
	"luc_tra_loi" timestamp with time zone,
	"nguoi_tra_loi" text,
	"nv_id" uuid,
	"xu_ly" text,
	"nguoi_xu_ly" uuid,
	"ngay_xu_ly" timestamp with time zone,
	"nguoi_gui" uuid,
	CONSTRAINT "khao_sat_code_unique" UNIQUE("code"),
	CONSTRAINT "khao_sat_loai_chk" CHECK ("crm"."khao_sat"."loai" in ('sau_ho_so', 'dinh_ky')),
	CONSTRAINT "khao_sat_kenh_chk" CHECK ("crm"."khao_sat"."kenh" in ('email', 'zalo', 'link')),
	CONSTRAINT "khao_sat_trang_thai_chk" CHECK ("crm"."khao_sat"."trang_thai" in ('cho_tra_loi', 'da_tra_loi', 'can_xu_ly', 'da_xu_ly', 'het_han')),
	CONSTRAINT "khao_sat_diem_chk" CHECK ("crm"."khao_sat"."diem" between 1 and 5),
	CONSTRAINT "khao_sat_nps_chk" CHECK ("crm"."khao_sat"."nps" between 0 and 10)
);
--> statement-breakpoint
ALTER TABLE "crm"."khao_sat" ADD CONSTRAINT "khao_sat_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khao_sat" ADD CONSTRAINT "khao_sat_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khao_sat" ADD CONSTRAINT "khao_sat_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khao_sat" ADD CONSTRAINT "khao_sat_nv_id_users_id_fk" FOREIGN KEY ("nv_id") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khao_sat" ADD CONSTRAINT "khao_sat_nguoi_xu_ly_users_id_fk" FOREIGN KEY ("nguoi_xu_ly") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."khao_sat" ADD CONSTRAINT "khao_sat_nguoi_gui_users_id_fk" FOREIGN KEY ("nguoi_gui") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "khao_sat_khach_hang_idx" ON "crm"."khao_sat" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "khao_sat_nv_tra_loi_idx" ON "crm"."khao_sat" USING btree ("nv_id","luc_tra_loi");--> statement-breakpoint
CREATE UNIQUE INDEX "khao_sat_tu_dong_idx" ON "crm"."khao_sat" USING btree ("khach_hang_id","loai","nguon") WHERE "crm"."khao_sat"."tu_dong" and "crm"."khao_sat"."deleted_at" is null;