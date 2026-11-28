CREATE TABLE "sys"."public_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"muc_dich" text NOT NULL,
	"doi_tuong_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"het_han" date NOT NULL,
	"thu_hoi_luc" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "public_link_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "sys"."thong_bao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"user_id" uuid NOT NULL,
	"loai" text NOT NULL,
	"tieu_de" text NOT NULL,
	"noi_dung" text,
	"link" text,
	"nguoi_gui" uuid,
	"da_doc_luc" timestamp with time zone,
	"khoa_trung" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "thong_bao_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "sys"."public_link" ADD CONSTRAINT "public_link_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."thong_bao" ADD CONSTRAINT "thong_bao_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "sys"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."thong_bao" ADD CONSTRAINT "thong_bao_nguoi_gui_users_id_fk" FOREIGN KEY ("nguoi_gui") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "public_link_doi_tuong_idx" ON "sys"."public_link" USING btree ("muc_dich","doi_tuong_id");--> statement-breakpoint
CREATE INDEX "thong_bao_user_idx" ON "sys"."thong_bao" USING btree ("user_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "thong_bao_khoa_trung_uq" ON "sys"."thong_bao" USING btree ("user_id","khoa_trung");