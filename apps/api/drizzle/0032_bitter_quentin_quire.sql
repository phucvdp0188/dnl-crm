ALTER TABLE "sys"."file" DROP CONSTRAINT "file_loai_chk";--> statement-breakpoint
ALTER TABLE "sys"."file" ALTER COLUMN "khach_hang_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "fin"."thanh_toan" ADD COLUMN "nguon_cu" text;--> statement-breakpoint
CREATE INDEX "thanh_toan_ngay_idx" ON "fin"."thanh_toan" USING btree ("ngay_tt");--> statement-breakpoint
ALTER TABLE "fin"."thanh_toan" ADD CONSTRAINT "thanh_toan_nguon_cu_chk" CHECK ("fin"."thanh_toan"."nguon_cu" in ('de_xuat', 'kpi'));--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_khach_hang_chk" CHECK ("sys"."file"."khach_hang_id" is not null or "sys"."file"."loai" = 'thu_chi');--> statement-breakpoint
ALTER TABLE "sys"."file" ADD CONSTRAINT "file_loai_chk" CHECK ("sys"."file"."loai" in ('chung_tu', 'bao_cao', 'hop_dong', 'cong_viec', 'du_an', 'goi_hddt', 'thu_chi'));