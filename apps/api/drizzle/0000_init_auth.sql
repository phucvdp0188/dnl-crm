CREATE SCHEMA "sys";
--> statement-breakpoint
CREATE TYPE "sys"."actor_type" AS ENUM('staff', 'customer', 'supplier');--> statement-breakpoint
CREATE TYPE "sys"."audit_actor_type" AS ENUM('user', 'system', 'anonymous');--> statement-breakpoint
CREATE TYPE "sys"."client_kind" AS ENUM('web', 'mobile');--> statement-breakpoint
CREATE TYPE "sys"."mang" AS ENUM('tat_ca', 'ke_toan', 'phap_ly');--> statement-breakpoint
CREATE TYPE "sys"."password_algo" AS ENUM('legacy_sha256', 'legacy_pbkdf2', 'argon2id');--> statement-breakpoint
CREATE TYPE "sys"."pham_vi" AS ENUM('tat_ca', 'cay_quan_ly', 'ban_than', 'khach_hang', 'khong');--> statement-breakpoint
CREATE TYPE "sys"."user_status" AS ENUM('hoat_dong', 'khoa');--> statement-breakpoint
CREATE TABLE "sys"."audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_type" "sys"."audit_actor_type" NOT NULL,
	"actor_id" uuid,
	"actor_name" text NOT NULL,
	"action" text NOT NULL,
	"entity" text,
	"entity_id" text,
	"before" jsonb,
	"after" jsonb,
	"ip" "inet",
	"user_agent" text,
	"request_id" text
);
--> statement-breakpoint
CREATE TABLE "sys"."permissions" (
	"code" text PRIMARY KEY NOT NULL,
	"mo_ta" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sys"."refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"client" "sys"."client_kind" NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"family_expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoke_reason" text,
	"replaced_by" uuid,
	"ip" "inet",
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refresh_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "sys"."role_permissions" (
	"role_id" smallint NOT NULL,
	"permission_code" text NOT NULL,
	CONSTRAINT "role_permissions_role_id_permission_code_pk" PRIMARY KEY("role_id","permission_code")
);
--> statement-breakpoint
CREATE TABLE "sys"."roles" (
	"id" smallint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sys"."roles_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767 START WITH 1 CACHE 1),
	"code" text NOT NULL,
	"ten" text NOT NULL,
	"actor_type" "sys"."actor_type" NOT NULL,
	"pham_vi" "sys"."pham_vi" NOT NULL,
	CONSTRAINT "roles_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "sys"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"username" text NOT NULL,
	"password_hash" text,
	"password_salt" text,
	"password_algo" "sys"."password_algo",
	"ho_ten" text NOT NULL,
	"sdt" text,
	"email" text,
	"role_id" smallint NOT NULL,
	"quan_ly_truc_tiep" uuid,
	"mang" "sys"."mang" DEFAULT 'tat_ca' NOT NULL,
	"khach_hang_id" uuid,
	"doi_tac_id" uuid,
	"status" "sys"."user_status" DEFAULT 'hoat_dong' NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"session_version" integer DEFAULT 1 NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_code_unique" UNIQUE("code"),
	CONSTRAINT "users_username_unique" UNIQUE("username"),
	CONSTRAINT "users_username_lower" CHECK ("sys"."users"."username" = lower("sys"."users"."username")),
	CONSTRAINT "users_password_complete" CHECK (("sys"."users"."password_hash" is null) = ("sys"."users"."password_algo" is null)),
	CONSTRAINT "users_not_own_manager" CHECK ("sys"."users"."quan_ly_truc_tiep" is distinct from "sys"."users"."id")
);
--> statement-breakpoint
ALTER TABLE "sys"."refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "sys"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."refresh_tokens" ADD CONSTRAINT "refresh_tokens_replaced_by_refresh_tokens_id_fk" FOREIGN KEY ("replaced_by") REFERENCES "sys"."refresh_tokens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "sys"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."role_permissions" ADD CONSTRAINT "role_permissions_permission_code_permissions_code_fk" FOREIGN KEY ("permission_code") REFERENCES "sys"."permissions"("code") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "sys"."users" ADD CONSTRAINT "users_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "sys"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."users" ADD CONSTRAINT "users_quan_ly_truc_tiep_users_id_fk" FOREIGN KEY ("quan_ly_truc_tiep") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_at_idx" ON "sys"."audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "audit_log_entity_idx" ON "sys"."audit_log" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "audit_log_actor_idx" ON "sys"."audit_log" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_user_idx" ON "sys"."refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_family_idx" ON "sys"."refresh_tokens" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "users_quan_ly_truc_tiep_idx" ON "sys"."users" USING btree ("quan_ly_truc_tiep");