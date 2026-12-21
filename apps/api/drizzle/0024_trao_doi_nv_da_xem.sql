ALTER TABLE "crm"."trao_doi" ADD COLUMN "nv_da_xem_luc" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "trao_doi_chua_doc_idx" ON "crm"."trao_doi" USING btree ("khach_hang_id") WHERE "crm"."trao_doi"."ben_gui" = 'khach' and "crm"."trao_doi"."nv_da_xem_luc" is null and "crm"."trao_doi"."deleted_at" is null;--> statement-breakpoint
UPDATE "crm"."trao_doi" SET "nv_da_xem_luc" = "luc" WHERE "ben_gui" = 'khach' AND "nv_da_xem_luc" IS NULL;
