CREATE TABLE "sys"."nhom_tin" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"khach_hang_id" uuid,
	"loai" text NOT NULL,
	"du_phong" jsonb,
	"doi_tuong" text,
	"doi_tuong_id" uuid,
	"co_the_da_giao" boolean DEFAULT false NOT NULL,
	"xong_luc" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm"."trao_doi" ADD COLUMN "nhom_tin_id" uuid;--> statement-breakpoint
ALTER TABLE "sys"."nhom_tin" ADD CONSTRAINT "nhom_tin_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."nhom_tin" ADD CONSTRAINT "nhom_tin_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "nhom_tin_khach_hang_idx" ON "sys"."nhom_tin" USING btree ("khach_hang_id");