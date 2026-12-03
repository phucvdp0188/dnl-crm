CREATE TYPE "sys"."push_platform" AS ENUM('ios', 'android');--> statement-breakpoint
CREATE TABLE "sys"."push_token" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"platform" "sys"."push_platform" NOT NULL,
	"device_id" text,
	"device_name" text,
	"app_version" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_token_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "sys"."push_token" ADD CONSTRAINT "push_token_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "sys"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "push_token_user_idx" ON "sys"."push_token" USING btree ("user_id");