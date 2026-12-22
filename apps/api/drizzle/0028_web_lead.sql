CREATE TABLE "crm"."web_lead" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ref" text,
	"co_hoi_id" uuid NOT NULL,
	"lien_he_id" uuid,
	"nguon" text,
	"trang" text,
	"ip" text,
	"luc" timestamp with time zone,
	CONSTRAINT "web_lead_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "crm"."web_lead" ADD CONSTRAINT "web_lead_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."web_lead" ADD CONSTRAINT "web_lead_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."web_lead" ADD CONSTRAINT "web_lead_co_hoi_id_co_hoi_id_fk" FOREIGN KEY ("co_hoi_id") REFERENCES "crm"."co_hoi"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm"."web_lead" ADD CONSTRAINT "web_lead_lien_he_id_lien_he_id_fk" FOREIGN KEY ("lien_he_id") REFERENCES "crm"."lien_he"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "web_lead_ref_uq" ON "crm"."web_lead" USING btree ("ref");--> statement-breakpoint
CREATE INDEX "web_lead_co_hoi_idx" ON "crm"."web_lead" USING btree ("co_hoi_id");--> statement-breakpoint
CREATE INDEX "web_lead_luc_idx" ON "crm"."web_lead" USING btree ("luc");