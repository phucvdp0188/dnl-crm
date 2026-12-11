CREATE TABLE "sys"."file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"khach_hang_id" uuid NOT NULL,
	"loai" text NOT NULL,
	"doi_tuong_id" uuid NOT NULL,
	"khoa" text NOT NULL,
	"ten_goc" text NOT NULL,
	"content_type" text NOT NULL,
	"kich_thuoc" integer NOT NULL,
	"trang_thai" text DEFAULT 'cho_tai' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"hoan_tat_luc" timestamp with time zone,
	CONSTRAINT "file_khoa_unique" UNIQUE("khoa"),
	CONSTRAINT "file_loai_chk" CHECK ("sys"."file"."loai" in ('chung_tu', 'bao_cao', 'hop_dong')),
	CONSTRAINT "file_trang_thai_chk" CHECK ("sys"."file"."trang_thai" in ('cho_tai', 'san_sang'))
);
--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_doi_tuong_idx" ON "sys"."file" USING btree ("loai","doi_tuong_id");