CREATE TABLE "sales"."bac_thang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ma_dv" text NOT NULL,
	"khach_hang_id" uuid,
	"linh_vuc" text,
	"tu_so_hd" integer DEFAULT 0 NOT NULL,
	"den_so_hd" integer,
	"chi_khi_khong_hd" boolean DEFAULT false NOT NULL,
	"muc_phi" numeric(18, 0) DEFAULT '0' NOT NULL,
	"moi_them_hd" integer,
	"phi_them" numeric(18, 0),
	"thu_tu" integer,
	CONSTRAINT "bac_thang_code_unique" UNIQUE("code"),
	CONSTRAINT "bac_thang_linh_vuc_chk" CHECK ("sales"."bac_thang"."linh_vuc" in ('dich_vu', 'thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'xay_dung', 'thi_cong', 'gia_cong', 'san_xuat', 'van_tai', 'an_uong', 'khac', 'thuong_mai')),
	CONSTRAINT "bac_thang_tu_so_hd_chk" CHECK ("sales"."bac_thang"."tu_so_hd" >= 0),
	CONSTRAINT "bac_thang_den_so_hd_chk" CHECK ("sales"."bac_thang"."den_so_hd" is null or "sales"."bac_thang"."den_so_hd" >= "sales"."bac_thang"."tu_so_hd"),
	CONSTRAINT "bac_thang_vuot_muc_chk" CHECK (("sales"."bac_thang"."moi_them_hd" is null) = ("sales"."bac_thang"."phi_them" is null) and ("sales"."bac_thang"."moi_them_hd" is null or "sales"."bac_thang"."moi_them_hd" > 0))
);
--> statement-breakpoint
CREATE TABLE "fin"."cong_no" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"nguon" text NOT NULL,
	"kh_dich_vu_id" uuid,
	"ma_dv" text,
	"ky" text NOT NULL,
	"loai_ky" text NOT NULL,
	"ngay_dau_ky" date NOT NULL,
	"so_luong_hd" integer,
	"don_gia" numeric(18, 0) DEFAULT '0' NOT NULL,
	"phu_thu" numeric(18, 0) DEFAULT '0' NOT NULL,
	"giam_gia" numeric(18, 0) DEFAULT '0' NOT NULL,
	"so_tien" numeric(18, 0) DEFAULT '0' NOT NULL,
	"thue_vat" text,
	"tien_vat" numeric(18, 0) DEFAULT '0' NOT NULL,
	"tong_tien" numeric(18, 0) DEFAULT '0' NOT NULL,
	"da_thu_khi_lap" numeric(18, 0) DEFAULT '0' NOT NULL,
	"da_thu" numeric(18, 0) DEFAULT '0' NOT NULL,
	"giam_tru" numeric(18, 0) DEFAULT '0' NOT NULL,
	"loai_giam_tru" text,
	"ly_do_giam_tru" text,
	"giam_tru_boi" uuid,
	"giam_tru_luc" timestamp with time zone,
	"con_lai" numeric(18, 0) GENERATED ALWAYS AS (tong_tien - da_thu - giam_tru) STORED,
	"han_tt" date,
	"han_gia_han" date,
	"gia_han_lan" integer DEFAULT 0 NOT NULL,
	"trang_thai" text NOT NULL,
	"quy_thu" text,
	"dien_giai" text,
	"so_hd_xuat" text,
	"ngay_hd_xuat" date,
	"file_hd_xuat" text,
	"luu_tru" boolean DEFAULT false NOT NULL,
	CONSTRAINT "cong_no_code_unique" UNIQUE("code"),
	CONSTRAINT "cong_no_nguon_chk" CHECK ("fin"."cong_no"."nguon" in ('phi_dinh_ky', 'no_cu', 'nhap_tay')),
	CONSTRAINT "cong_no_loai_ky_chk" CHECK ("fin"."cong_no"."loai_ky" in ('thang', 'quy', 'nam')),
	CONSTRAINT "cong_no_thue_vat_chk" CHECK ("fin"."cong_no"."thue_vat" in ('vat_0', 'vat_5', 'vat_8', 'vat_10', 'kct', 'kkknt')),
	CONSTRAINT "cong_no_loai_giam_tru_chk" CHECK ("fin"."cong_no"."loai_giam_tru" in ('xoa_no', 'no_dau_ky_da_thu', 'dieu_chinh_khac')),
	CONSTRAINT "cong_no_trang_thai_chk" CHECK ("fin"."cong_no"."trang_thai" in ('cho_so_lieu', 'chua_thu', 'thu_mot_phan', 'da_thu')),
	CONSTRAINT "cong_no_ky_chk" CHECK ("fin"."cong_no"."ky" ~ '^[0-9]{4}(-(0[1-9]|1[0-2])|-Q[1-4])?$'),
	CONSTRAINT "cong_no_quy_thu_chk" CHECK ("fin"."cong_no"."quy_thu" is null or "fin"."cong_no"."quy_thu" ~ '^[0-9]{4}-Q[1-4]$'),
	CONSTRAINT "cong_no_tong_tien_chk" CHECK ("fin"."cong_no"."tong_tien" = "fin"."cong_no"."so_tien" + "fin"."cong_no"."tien_vat"),
	CONSTRAINT "cong_no_kh_dich_vu_chk" CHECK ("fin"."cong_no"."nguon" <> 'phi_dinh_ky' or "fin"."cong_no"."kh_dich_vu_id" is not null),
	CONSTRAINT "cong_no_gia_han_lan_chk" CHECK ("fin"."cong_no"."gia_han_lan" >= 0),
	CONSTRAINT "cong_no_giam_tru_chk" CHECK ("fin"."cong_no"."giam_tru" >= 0 and "fin"."cong_no"."da_thu_khi_lap" >= 0)
);
--> statement-breakpoint
CREATE TABLE "fin"."doi_chieu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"tu_ngay" date,
	"den_ngay" date,
	"dau_ky" numeric(18, 0) DEFAULT '0' NOT NULL,
	"phat_sinh" numeric(18, 0) DEFAULT '0' NOT NULL,
	"da_thu" numeric(18, 0) DEFAULT '0' NOT NULL,
	"cuoi_ky" numeric(18, 0) DEFAULT '0' NOT NULL,
	"chi_tiet" jsonb,
	"nguoi_lap" uuid,
	"ngay_lap" timestamp with time zone,
	"trang_thai" text NOT NULL,
	"ngay_gui" timestamp with time zone,
	"kenh" text,
	"kh_luc" timestamp with time zone,
	"kh_ten" text,
	"kh_so_tien" numeric(18, 0),
	"kh_y_kien" text,
	"kh_file" text,
	"xu_ly" text,
	"nhac_lan" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "doi_chieu_code_unique" UNIQUE("code"),
	CONSTRAINT "doi_chieu_trang_thai_chk" CHECK ("fin"."doi_chieu"."trang_thai" in ('nhap', 'da_gui', 'khach_dong_y', 'co_chenh_lech', 'da_xu_ly')),
	CONSTRAINT "doi_chieu_kenh_chk" CHECK ("fin"."doi_chieu"."kenh" in ('email', 'zalo_tay', 'ghi_nhan'))
);
--> statement-breakpoint
CREATE TABLE "fin"."gia_han_tt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"so_tien" numeric(18, 0) DEFAULT '0' NOT NULL,
	"han_cu" date,
	"han_moi" date,
	"thoa_thuan" text,
	"file_dinh_kem" text,
	"lan" integer DEFAULT 1 NOT NULL,
	"cap_duyet" text,
	"nguoi_de_nghi" uuid,
	"ngay_de_nghi" timestamp with time zone,
	"nguoi_duyet_du_kien" uuid,
	"trang_thai" text NOT NULL,
	"nguoi_quyet_dinh" uuid,
	"ngay_quyet_dinh" timestamp with time zone,
	"y_kien" text,
	CONSTRAINT "gia_han_tt_code_unique" UNIQUE("code"),
	CONSTRAINT "gia_han_tt_cap_duyet_chk" CHECK ("fin"."gia_han_tt"."cap_duyet" in ('truong_nhom', 'giam_doc')),
	CONSTRAINT "gia_han_tt_trang_thai_chk" CHECK ("fin"."gia_han_tt"."trang_thai" in ('cho_duyet', 'da_duyet', 'tu_choi', 'huy')),
	CONSTRAINT "gia_han_tt_lan_chk" CHECK ("fin"."gia_han_tt"."lan" >= 1)
);
--> statement-breakpoint
CREATE TABLE "fin"."gia_han_tt_cong_no" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"gia_han_tt_id" uuid NOT NULL,
	"cong_no_id" uuid NOT NULL,
	CONSTRAINT "gia_han_tt_cong_no_cha_stt_uq" UNIQUE("gia_han_tt_id","stt")
);
--> statement-breakpoint
CREATE TABLE "fin"."hoa_don_thang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"ky" text NOT NULL,
	"so_hd_dau_vao" integer DEFAULT 0 NOT NULL,
	"so_hd_dau_ra" integer DEFAULT 0 NOT NULL,
	"tong_tien_dau_vao" numeric(18, 0),
	"tong_tien_dau_ra" numeric(18, 0),
	"thue_gtgt_dau_vao" numeric(18, 0),
	"thue_gtgt_dau_ra" numeric(18, 0),
	"to_khai_xnk" integer,
	"khong_phat_sinh" boolean DEFAULT false NOT NULL,
	"ghi_chu" text,
	CONSTRAINT "hoa_don_thang_code_unique" UNIQUE("code"),
	CONSTRAINT "hoa_don_thang_ky_chk" CHECK ("fin"."hoa_don_thang"."ky" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "hoa_don_thang_so_hd_chk" CHECK ("fin"."hoa_don_thang"."so_hd_dau_vao" >= 0 and "fin"."hoa_don_thang"."so_hd_dau_ra" >= 0),
	CONSTRAINT "hoa_don_thang_to_khai_chk" CHECK ("fin"."hoa_don_thang"."to_khai_xnk" is null or "fin"."hoa_don_thang"."to_khai_xnk" >= 0)
);
--> statement-breakpoint
CREATE TABLE "fin"."nhac_no" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"luc" timestamp with time zone,
	"loai" text NOT NULL,
	"loai_goc" text,
	"moc" integer,
	"so_tien" numeric(18, 0),
	"kenh" text,
	"nguoi_thuc_hien" uuid,
	"ket_qua" text,
	"ghi_chu" text,
	"hen_tra" date,
	CONSTRAINT "nhac_no_code_unique" UNIQUE("code"),
	CONSTRAINT "nhac_no_loai_chk" CHECK ("fin"."nhac_no"."loai" in ('tu_dong', 'gui_tay', 'goi_dien', 'zalo', 'gap_truc_tiep', 'gui_van_ban', 'gia_han', 'thong_bao_no_1', 'thong_bao_no_2', 'thong_bao_tam_ngung', 'rui_ro_ket_qua', 'khac')),
	CONSTRAINT "nhac_no_kenh_chk" CHECK ("fin"."nhac_no"."kenh" in ('email', 'dien_thoai', 'zalo', 'truc_tiep', 'gui_van_ban', 'noi_bo', 'khac'))
);
--> statement-breakpoint
CREATE TABLE "fin"."rui_ro_no" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"muc" integer NOT NULL,
	"ngay_vao" timestamp with time zone,
	"ngay_len_muc" timestamp with time zone,
	"so_thang" integer,
	"tong_no" numeric(18, 0),
	"buoc_tiep" text,
	"han_buoc" date,
	"nguoi_xu_ly" uuid,
	"trang_thai" text NOT NULL,
	"ngay_dong" timestamp with time zone,
	CONSTRAINT "rui_ro_no_code_unique" UNIQUE("code"),
	CONSTRAINT "rui_ro_no_trang_thai_chk" CHECK ("fin"."rui_ro_no"."trang_thai" in ('dang_xu_ly', 'cho_gd_duyet_tam_ngung', 'da_tam_ngung', 'da_giai_quyet')),
	CONSTRAINT "rui_ro_no_muc_chk" CHECK ("fin"."rui_ro_no"."muc" between 1 and 3)
);
--> statement-breakpoint
CREATE TABLE "fin"."rui_ro_no_nhat_ky" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"rui_ro_no_id" uuid NOT NULL,
	"luc" timestamp with time zone,
	"nguoi" uuid,
	"noi_dung" text,
	CONSTRAINT "rui_ro_no_nhat_ky_cha_stt_uq" UNIQUE("rui_ro_no_id","stt")
);
--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" ADD COLUMN "thu_tu" integer;--> statement-breakpoint
ALTER TABLE "fin"."phan_bo_thanh_toan" ADD COLUMN "cong_no_id" uuid;--> statement-breakpoint
ALTER TABLE "sales"."bac_thang" ADD CONSTRAINT "bac_thang_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bac_thang" ADD CONSTRAINT "bac_thang_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."bac_thang" ADD CONSTRAINT "bac_thang_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."cong_no" ADD CONSTRAINT "cong_no_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."cong_no" ADD CONSTRAINT "cong_no_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."cong_no" ADD CONSTRAINT "cong_no_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."cong_no" ADD CONSTRAINT "cong_no_kh_dich_vu_id_kh_dich_vu_id_fk" FOREIGN KEY ("kh_dich_vu_id") REFERENCES "crm"."kh_dich_vu"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."cong_no" ADD CONSTRAINT "cong_no_giam_tru_boi_users_id_fk" FOREIGN KEY ("giam_tru_boi") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."doi_chieu" ADD CONSTRAINT "doi_chieu_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."doi_chieu" ADD CONSTRAINT "doi_chieu_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."doi_chieu" ADD CONSTRAINT "doi_chieu_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."doi_chieu" ADD CONSTRAINT "doi_chieu_nguoi_lap_users_id_fk" FOREIGN KEY ("nguoi_lap") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."gia_han_tt" ADD CONSTRAINT "gia_han_tt_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."gia_han_tt" ADD CONSTRAINT "gia_han_tt_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."gia_han_tt" ADD CONSTRAINT "gia_han_tt_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."gia_han_tt" ADD CONSTRAINT "gia_han_tt_nguoi_de_nghi_users_id_fk" FOREIGN KEY ("nguoi_de_nghi") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."gia_han_tt" ADD CONSTRAINT "gia_han_tt_nguoi_duyet_du_kien_users_id_fk" FOREIGN KEY ("nguoi_duyet_du_kien") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."gia_han_tt" ADD CONSTRAINT "gia_han_tt_nguoi_quyet_dinh_users_id_fk" FOREIGN KEY ("nguoi_quyet_dinh") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."gia_han_tt_cong_no" ADD CONSTRAINT "gia_han_tt_cong_no_gia_han_tt_id_gia_han_tt_id_fk" FOREIGN KEY ("gia_han_tt_id") REFERENCES "fin"."gia_han_tt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."gia_han_tt_cong_no" ADD CONSTRAINT "gia_han_tt_cong_no_cong_no_id_cong_no_id_fk" FOREIGN KEY ("cong_no_id") REFERENCES "fin"."cong_no"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."hoa_don_thang" ADD CONSTRAINT "hoa_don_thang_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."hoa_don_thang" ADD CONSTRAINT "hoa_don_thang_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."hoa_don_thang" ADD CONSTRAINT "hoa_don_thang_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."nhac_no" ADD CONSTRAINT "nhac_no_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."nhac_no" ADD CONSTRAINT "nhac_no_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."nhac_no" ADD CONSTRAINT "nhac_no_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."nhac_no" ADD CONSTRAINT "nhac_no_nguoi_thuc_hien_users_id_fk" FOREIGN KEY ("nguoi_thuc_hien") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."rui_ro_no" ADD CONSTRAINT "rui_ro_no_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."rui_ro_no" ADD CONSTRAINT "rui_ro_no_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."rui_ro_no" ADD CONSTRAINT "rui_ro_no_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."rui_ro_no" ADD CONSTRAINT "rui_ro_no_nguoi_xu_ly_users_id_fk" FOREIGN KEY ("nguoi_xu_ly") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."rui_ro_no_nhat_ky" ADD CONSTRAINT "rui_ro_no_nhat_ky_rui_ro_no_id_rui_ro_no_id_fk" FOREIGN KEY ("rui_ro_no_id") REFERENCES "fin"."rui_ro_no"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."rui_ro_no_nhat_ky" ADD CONSTRAINT "rui_ro_no_nhat_ky_nguoi_users_id_fk" FOREIGN KEY ("nguoi") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bac_thang_ma_dv_idx" ON "sales"."bac_thang" USING btree ("ma_dv");--> statement-breakpoint
CREATE INDEX "bac_thang_khach_hang_idx" ON "sales"."bac_thang" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cong_no_phi_dinh_ky_uq" ON "fin"."cong_no" USING btree ("khach_hang_id","ma_dv","ky") WHERE "fin"."cong_no"."nguon" = 'phi_dinh_ky' and "fin"."cong_no"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "cong_no_khach_ky_idx" ON "fin"."cong_no" USING btree ("khach_hang_id","ngay_dau_ky");--> statement-breakpoint
CREATE INDEX "cong_no_han_tt_idx" ON "fin"."cong_no" USING btree ("han_tt");--> statement-breakpoint
CREATE INDEX "cong_no_kh_dich_vu_idx" ON "fin"."cong_no" USING btree ("kh_dich_vu_id");--> statement-breakpoint
CREATE INDEX "cong_no_con_no_idx" ON "fin"."cong_no" USING btree ("trang_thai") WHERE "fin"."cong_no"."con_lai" > 0;--> statement-breakpoint
CREATE INDEX "doi_chieu_khach_hang_idx" ON "fin"."doi_chieu" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "gia_han_tt_khach_hang_idx" ON "fin"."gia_han_tt" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "gia_han_tt_trang_thai_idx" ON "fin"."gia_han_tt" USING btree ("trang_thai");--> statement-breakpoint
CREATE INDEX "gia_han_tt_cong_no_cong_no_idx" ON "fin"."gia_han_tt_cong_no" USING btree ("cong_no_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hoa_don_thang_khach_ky_uq" ON "fin"."hoa_don_thang" USING btree ("khach_hang_id","ky") WHERE "fin"."hoa_don_thang"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "hoa_don_thang_ky_idx" ON "fin"."hoa_don_thang" USING btree ("ky");--> statement-breakpoint
CREATE INDEX "nhac_no_khach_hang_idx" ON "fin"."nhac_no" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "nhac_no_luc_idx" ON "fin"."nhac_no" USING btree ("luc");--> statement-breakpoint
CREATE UNIQUE INDEX "rui_ro_no_dang_mo_uq" ON "fin"."rui_ro_no" USING btree ("khach_hang_id") WHERE "fin"."rui_ro_no"."trang_thai" <> 'da_giai_quyet' and "fin"."rui_ro_no"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "rui_ro_no_khach_hang_idx" ON "fin"."rui_ro_no" USING btree ("khach_hang_id");--> statement-breakpoint
ALTER TABLE "fin"."phan_bo_thanh_toan" ADD CONSTRAINT "phan_bo_thanh_toan_cong_no_id_cong_no_id_fk" FOREIGN KEY ("cong_no_id") REFERENCES "fin"."cong_no"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "phan_bo_thanh_toan_cong_no_id_idx" ON "fin"."phan_bo_thanh_toan" USING btree ("cong_no_id");