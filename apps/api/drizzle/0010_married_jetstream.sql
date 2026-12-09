ALTER TABLE "sys"."thong_bao" ADD COLUMN "push_trang_thai" text DEFAULT 'cho' NOT NULL;--> statement-breakpoint
ALTER TABLE "sys"."thong_bao" ADD COLUMN "push_so_lan" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sys"."thong_bao" ADD COLUMN "push_lan_cuoi" timestamp with time zone;--> statement-breakpoint
-- Thông báo có trước S6i không gửi push (tránh bắn hàng loạt khi bật).
UPDATE "sys"."thong_bao" SET "push_trang_thai" = 'bo_qua';--> statement-breakpoint
CREATE INDEX "thong_bao_push_cho_idx" ON "sys"."thong_bao" USING btree ("created_at") WHERE "sys"."thong_bao"."push_trang_thai" = 'cho';