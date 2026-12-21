CREATE TABLE "sys"."mang_nghiep_vu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"mang" text NOT NULL,
	"loai_du_lieu" text NOT NULL,
	"gia_tri" text[] DEFAULT '{}'::text[] NOT NULL,
	"ghi_chu" text,
	CONSTRAINT "mang_nghiep_vu_code_unique" UNIQUE("code"),
	CONSTRAINT "mang_nghiep_vu_mang_chk" CHECK ("sys"."mang_nghiep_vu"."mang" in ('ke_toan', 'phap_ly')),
	CONSTRAINT "mang_nghiep_vu_loai_chk" CHECK ("sys"."mang_nghiep_vu"."loai_du_lieu" in ('DanhMucCV', 'NhomDV', 'LoaiHD', 'LoaiDA', 'LoaiBC', 'LoaiTK', 'Bang'))
);
--> statement-breakpoint
ALTER TABLE "sys"."mang_nghiep_vu" ADD CONSTRAINT "mang_nghiep_vu_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."mang_nghiep_vu" ADD CONSTRAINT "mang_nghiep_vu_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mang_nghiep_vu_uq" ON "sys"."mang_nghiep_vu" USING btree ("mang","loai_du_lieu") WHERE "sys"."mang_nghiep_vu"."deleted_at" is null;