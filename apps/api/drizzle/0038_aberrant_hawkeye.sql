CREATE TABLE "sys"."huong_dan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loai" text NOT NULL,
	"ma" text,
	"tieu_de" text,
	"vai_tro" text,
	"noi_dung" text NOT NULL,
	"phien_ban" text,
	"an" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	CONSTRAINT "huong_dan_loai_chk" CHECK ("sys"."huong_dan"."loai" in ('muc', 'tin')),
	CONSTRAINT "huong_dan_muc_chk" CHECK ("sys"."huong_dan"."loai" = 'tin' or ("sys"."huong_dan"."ma" is not null and "sys"."huong_dan"."vai_tro" is not null))
);
--> statement-breakpoint
ALTER TABLE "sys"."huong_dan" ADD CONSTRAINT "huong_dan_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."huong_dan" ADD CONSTRAINT "huong_dan_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "huong_dan_ma_uq" ON "sys"."huong_dan" USING btree ("ma") WHERE "sys"."huong_dan"."loai" = 'muc' and "sys"."huong_dan"."deleted_at" is null;