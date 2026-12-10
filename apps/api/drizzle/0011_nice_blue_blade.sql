CREATE TABLE "fin"."no_bao_hiem" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid,
	"ky" text,
	"so_lao_dong" integer,
	"so_phai_nop" numeric(18, 0),
	"so_da_nop" numeric(18, 0),
	"con_no" numeric(18, 0),
	"han_nop" date,
	"trang_thai" text,
	"ghi_chu" text,
	"khoan" text,
	"ky_truoc_no" numeric(18, 0),
	"phat_sinh" numeric(18, 0),
	"tien_lai" numeric(18, 0),
	"so_thua" numeric(18, 0),
	"quy_luong" numeric(18, 0),
	"chi_tiet" jsonb,
	"ma_don_vi" text,
	"ngay_thong_bao" date,
	"file_thong_bao" text[],
	CONSTRAINT "no_bao_hiem_code_unique" UNIQUE("code"),
	CONSTRAINT "no_bao_hiem_trang_thai_chk" CHECK ("fin"."no_bao_hiem"."trang_thai" in ('con_no', 'da_nop_du', 'da_chuyen_ky_sau')),
	CONSTRAINT "no_bao_hiem_khoan_chk" CHECK ("fin"."no_bao_hiem"."khoan" in ('bhxh_bhyt_bhtn', 'kinh_phi_cong_doan'))
);
--> statement-breakpoint
CREATE TABLE "fin"."no_thue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid,
	"loai_thue" text,
	"ky" text,
	"so_phai_nop" numeric(18, 0),
	"so_da_nop" numeric(18, 0),
	"con_no" numeric(18, 0),
	"han_nop" date,
	"tien_phat" numeric(18, 0),
	"trang_thai" text,
	"ghi_chu" text,
	CONSTRAINT "no_thue_code_unique" UNIQUE("code"),
	CONSTRAINT "no_thue_loai_thue_chk" CHECK ("fin"."no_thue"."loai_thue" in ('gtgt', 'tndn', 'tncn', 'ttdb', 'nha_thau', 'khac')),
	CONSTRAINT "no_thue_trang_thai_chk" CHECK ("fin"."no_thue"."trang_thai" in ('con_no', 'da_nop_du'))
);
--> statement-breakpoint
CREATE TABLE "ops"."bao_cao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid,
	"loai_bc" text,
	"ky" text,
	"ngay_dau_ky" date,
	"tinh_trang_ps" text,
	"cong_viec_id" uuid,
	"nguoi_lap" uuid,
	"ngay_lap" date,
	"han_nop" date,
	"file_dinh_kem" text[],
	"bo_ho_so" jsonb,
	"ghi_chu" text,
	"can_duyet_gd" boolean NOT NULL,
	"can_duyet_kh" boolean NOT NULL,
	"can_xac_nhan" boolean NOT NULL,
	"can_nop_cq" boolean NOT NULL,
	"can_chap_nhan" boolean NOT NULL,
	"trang_thai" text,
	"nguoi_duyet_c1" uuid,
	"ngay_duyet_c1" date,
	"nguoi_duyet_c2" uuid,
	"ngay_duyet_c2" date,
	"ngay_gui_kh" timestamp with time zone,
	"kh_duyet_luc" timestamp with time zone,
	"kh_duyet_boi" text,
	"kh_y_kien" text,
	"lan_nop" integer,
	"ngay_nop_cq" date,
	"ma_giao_dich" text,
	"so_tiep_nhan" text,
	"file_da_ky" text[],
	"file_tiep_nhan" text[],
	"ket_qua_cq" text,
	"ngay_chap_nhan" date,
	"file_chap_nhan" text[],
	"nguoi_xac_nhan" uuid,
	"ngay_xac_nhan" date,
	"ngay_gui_ket_qua" timestamp with time zone,
	"gui_ket_qua_toi" text,
	"luu_tru" boolean DEFAULT false NOT NULL,
	CONSTRAINT "bao_cao_code_unique" UNIQUE("code"),
	CONSTRAINT "bao_cao_tinh_trang_ps_chk" CHECK ("ops"."bao_cao"."tinh_trang_ps" in ('co_phat_sinh', 'khong_phat_sinh')),
	CONSTRAINT "bao_cao_trang_thai_chk" CHECK ("ops"."bao_cao"."trang_thai" in ('nhap', 'cho_tn_duyet', 'cho_gd_duyet', 'cho_kh_duyet', 'tra_ve', 'da_duyet', 'da_nop_cho_chap_nhan', 'cho_ql_xac_nhan', 'hoan_tat')),
	CONSTRAINT "bao_cao_ket_qua_cq_chk" CHECK ("ops"."bao_cao"."ket_qua_cq" in ('chap_nhan', 'khong_chap_nhan'))
);
--> statement-breakpoint
CREATE TABLE "ops"."bao_cao_lich_su" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"bao_cao_id" uuid NOT NULL,
	"luc" timestamp with time zone,
	"nguoi_thao_tac" uuid,
	"hanh_dong" text NOT NULL,
	"noi_dung" text,
	"file" text,
	"luu_tru" boolean DEFAULT false NOT NULL,
	CONSTRAINT "bao_cao_lich_su_code_unique" UNIQUE("code"),
	CONSTRAINT "bao_cao_lich_su_hanh_dong_chk" CHECK ("ops"."bao_cao_lich_su"."hanh_dong" in ('tao', 'gui_duyet', 'gui_lai', 'duyet_tn', 'duyet_gd', 'tra_ve', 'gui_kh', 'kh_duyet', 'kh_yeu_cau_sua', 'nop_cq', 'cq_chap_nhan', 'cq_tu_choi', 'ql_xac_nhan', 'kiem_tra_lai', 'hoan_tat', 'gui_ket_qua', 'ghi_no_thue', 'ql_xac_nhan_bang_viec', 'khac'))
);
--> statement-breakpoint
CREATE TABLE "ops"."bao_cao_yeu_cau" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"bao_cao_id" uuid NOT NULL,
	"cap" integer,
	"noi_dung" text,
	"han_xu_ly" date,
	"nguoi_yeu_cau" uuid,
	"trang_thai" text,
	"ghi_chu_xu_ly" text,
	"ngay_xu_ly" date,
	"luu_tru" boolean DEFAULT false NOT NULL,
	CONSTRAINT "bao_cao_yeu_cau_code_unique" UNIQUE("code"),
	CONSTRAINT "bao_cao_yeu_cau_trang_thai_chk" CHECK ("ops"."bao_cao_yeu_cau"."trang_thai" in ('chua_xu_ly', 'da_xu_ly')),
	CONSTRAINT "bao_cao_yeu_cau_cap_chk" CHECK ("ops"."bao_cao_yeu_cau"."cap" between 1 and 4)
);
--> statement-breakpoint
CREATE TABLE "ops"."cong_viec_email_kh" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"cong_viec_id" uuid,
	"khach_hang_id" uuid,
	"mau_cong_viec_code" text,
	"thang" text,
	"lan_gui" integer,
	"luc" timestamp with time zone,
	"nguoi_gui" uuid,
	"kieu" text,
	"gui_toi" text,
	"tieu_de" text,
	"ket_qua" text,
	CONSTRAINT "cong_viec_email_kh_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "ops"."cong_viec_khoan_no" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cong_viec_id" uuid NOT NULL,
	"loai" text NOT NULL,
	"khoan_no_id" uuid NOT NULL,
	CONSTRAINT "cong_viec_khoan_no_cong_viec_stt_uq" UNIQUE("cong_viec_id","stt"),
	CONSTRAINT "cong_viec_khoan_no_loai_chk" CHECK ("ops"."cong_viec_khoan_no"."loai" in ('thue', 'bao_hiem'))
);
--> statement-breakpoint
CREATE TABLE "ops"."diem_bang_viec" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ky" text NOT NULL,
	"nguoi_dung_id" uuid NOT NULL,
	"diem" numeric(5, 1),
	"xep_loai" text,
	"chi_tiet" jsonb,
	"cau_hinh_tu_ky" text,
	"chot_luc" timestamp with time zone DEFAULT now() NOT NULL,
	"chot_boi" uuid,
	"ghi_chu" text,
	CONSTRAINT "diem_bang_viec_ky_nguoi_uq" UNIQUE("ky","nguoi_dung_id"),
	CONSTRAINT "diem_bang_viec_ky_chk" CHECK ("ops"."diem_bang_viec"."ky" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
CREATE TABLE "ops"."ho_so_chung_tu" (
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
	"loai_chung_tu" text NOT NULL,
	"trang_thai" text,
	"ngay_nhan" date,
	"link_file" text,
	"nguoi_cap_nhat" uuid,
	"ghi_chu" text,
	"luu_tru" boolean DEFAULT false NOT NULL,
	CONSTRAINT "ho_so_chung_tu_code_unique" UNIQUE("code"),
	CONSTRAINT "ho_so_chung_tu_trang_thai_chk" CHECK ("ops"."ho_so_chung_tu"."trang_thai" in ('chua_nhan', 'da_nhan', 'thieu', 'khong_phat_sinh')),
	CONSTRAINT "ho_so_chung_tu_ky_chk" CHECK ("ops"."ho_so_chung_tu"."ky" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
CREATE TABLE "ops"."khoa_so" (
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
	"trang_thai" text,
	"nguoi_khoa" uuid,
	"ngay_khoa" timestamp with time zone,
	"nguoi_mo" uuid,
	"ngay_mo" timestamp with time zone,
	"ly_do_mo" text,
	"cong_viec_id" uuid,
	CONSTRAINT "khoa_so_code_unique" UNIQUE("code"),
	CONSTRAINT "khoa_so_trang_thai_chk" CHECK ("ops"."khoa_so"."trang_thai" in ('da_khoa', 'da_mo_khoa')),
	CONSTRAINT "khoa_so_ky_chk" CHECK ("ops"."khoa_so"."ky" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
CREATE TABLE "ops"."khoa_so_nhat_ky" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stt" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"khoa_so_id" uuid NOT NULL,
	"hanh_dong" text,
	"luc" timestamp with time zone,
	"nguoi" uuid,
	"ly_do" text,
	CONSTRAINT "khoa_so_nhat_ky_khoa_so_stt_uq" UNIQUE("khoa_so_id","stt"),
	CONSTRAINT "khoa_so_nhat_ky_hanh_dong_chk" CHECK ("ops"."khoa_so_nhat_ky"."hanh_dong" in ('khoa', 'mo'))
);
--> statement-breakpoint
CREATE TABLE "ops"."lich_nghia_vu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"loai" text,
	"mang" text,
	"ten_viec" text NOT NULL,
	"chu_ky" text,
	"thang" integer[],
	"ngay" text[],
	"khong_lui" boolean DEFAULT false NOT NULL,
	"nam_tu" integer,
	"nam_den" integer,
	"ap_dung" text,
	"can_cu" text,
	"huong_dan" text,
	"link" text,
	"phu_trach" text,
	"ngay_ra_soat" date,
	"nguoi_ra_soat" uuid,
	"thu_tu" integer,
	"kich_hoat" boolean DEFAULT true NOT NULL,
	"ngay_sua" timestamp with time zone,
	CONSTRAINT "lich_nghia_vu_code_unique" UNIQUE("code"),
	CONSTRAINT "lich_nghia_vu_loai_chk" CHECK ("ops"."lich_nghia_vu"."loai" in ('phap_luat', 'quan_ly_dnl')),
	CONSTRAINT "lich_nghia_vu_mang_chk" CHECK ("ops"."lich_nghia_vu"."mang" in ('thue', 'ke_toan_kiem_toan', 'bao_hiem_lao_dong', 'dau_tu_doanh_nghiep', 'moi_truong_khac', 'noi_bo_dnl')),
	CONSTRAINT "lich_nghia_vu_chu_ky_chk" CHECK ("ops"."lich_nghia_vu"."chu_ky" in ('thang', 'quy', 'sau_thang', 'nam', 'mot_lan')),
	CONSTRAINT "lich_nghia_vu_can_cu_chk" CHECK ("ops"."lich_nghia_vu"."loai" is distinct from 'phap_luat' or coalesce("ops"."lich_nghia_vu"."can_cu", '') <> ''),
	CONSTRAINT "lich_nghia_vu_mot_lan_chk" CHECK ("ops"."lich_nghia_vu"."chu_ky" is distinct from 'mot_lan' or "ops"."lich_nghia_vu"."nam_tu" is not null),
	CONSTRAINT "lich_nghia_vu_ngay_chk" CHECK (array_to_string("ops"."lich_nghia_vu"."ngay", ',') ~ '^((cuoi|[1-9]|[12][0-9]|3[01])(,|$))*$')
);
--> statement-breakpoint
CREATE TABLE "ops"."mau_cong_viec" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"ten_viec" text NOT NULL,
	"chu_ky" text,
	"thang_sinh" integer,
	"ngay_sinh" integer,
	"han_ngay" integer,
	"han_cong_thang" integer,
	"ap_dung_dich_vu" text[],
	"ap_dung_ky_ke_khai" text,
	"ap_dung_linh_vuc" text[],
	"ap_dung_lao_dong" boolean DEFAULT false NOT NULL,
	"chi_khach" uuid[],
	"loai_bc" text,
	"sinh_ho_so_chung_tu" boolean DEFAULT false NOT NULL,
	"uu_tien" text,
	"danh_muc" text,
	"checklist" text[],
	"lich_nghia_vu_id" uuid,
	"kich_hoat" boolean DEFAULT true NOT NULL,
	"email_kh_che_do" text,
	"email_kh_ngay_gui" integer,
	"email_kh_tieu_de" text,
	"email_kh_noi_dung" text,
	CONSTRAINT "mau_cong_viec_code_unique" UNIQUE("code"),
	CONSTRAINT "mau_cong_viec_chu_ky_chk" CHECK ("ops"."mau_cong_viec"."chu_ky" in ('thang', 'quy', 'nam', 'su_vu')),
	CONSTRAINT "mau_cong_viec_ap_dung_ky_ke_khai_chk" CHECK ("ops"."mau_cong_viec"."ap_dung_ky_ke_khai" in ('thang', 'quy')),
	CONSTRAINT "mau_cong_viec_uu_tien_chk" CHECK ("ops"."mau_cong_viec"."uu_tien" in ('thap', 'trung_binh', 'cao')),
	CONSTRAINT "mau_cong_viec_thang_sinh_chk" CHECK ("ops"."mau_cong_viec"."thang_sinh" between 1 and 12),
	CONSTRAINT "mau_cong_viec_ngay_chk" CHECK ("ops"."mau_cong_viec"."chu_ky" = 'su_vu' or (coalesce("ops"."mau_cong_viec"."ngay_sinh", 1) between 1 and 31 and coalesce("ops"."mau_cong_viec"."han_ngay", 1) between 1 and 31)),
	CONSTRAINT "mau_cong_viec_han_cong_thang_chk" CHECK ("ops"."mau_cong_viec"."han_cong_thang" between 0 and 6)
);
--> statement-breakpoint
CREATE TABLE "ops"."pmkt_thong_tin" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"khach_hang_id" uuid NOT NULL,
	"phan_mem" text,
	"hinh_thuc" text,
	"ten_csdl" text,
	"han_ban_quyen" date,
	"pq_tai_khoan_rieng" text,
	"pq_quan_ly_khoa_so" text,
	"pq_doi_mk_quan_tri" text,
	"pq_khach_chi_xem" text,
	"pq_khoa_nv_nghi" text,
	"ngay_sao_luu" date,
	"che_do_kt" text,
	"tai_khoan" text[],
	"tk_chi_tiet" jsonb,
	"tk_doi_chieu" text[],
	"cap_nhat_luc" timestamp with time zone,
	"ghi_chu" text,
	CONSTRAINT "pmkt_thong_tin_code_unique" UNIQUE("code"),
	CONSTRAINT "pmkt_thong_tin_phan_mem_chk" CHECK ("ops"."pmkt_thong_tin"."phan_mem" in ('misa_sme', 'misa_amis', 'fast_accounting', 'smart_pro', 'bravo', 'effect', 'excel', 'khac')),
	CONSTRAINT "pmkt_thong_tin_hinh_thuc_chk" CHECK ("ops"."pmkt_thong_tin"."hinh_thuc" in ('online', 'cai_may')),
	CONSTRAINT "pmkt_thong_tin_pq_tai_khoan_rieng_chk" CHECK ("ops"."pmkt_thong_tin"."pq_tai_khoan_rieng" in ('co', 'chua', 'khong_ap_dung')),
	CONSTRAINT "pmkt_thong_tin_pq_quan_ly_khoa_so_chk" CHECK ("ops"."pmkt_thong_tin"."pq_quan_ly_khoa_so" in ('co', 'chua', 'khong_ap_dung')),
	CONSTRAINT "pmkt_thong_tin_pq_doi_mk_quan_tri_chk" CHECK ("ops"."pmkt_thong_tin"."pq_doi_mk_quan_tri" in ('co', 'chua', 'khong_ap_dung')),
	CONSTRAINT "pmkt_thong_tin_pq_khach_chi_xem_chk" CHECK ("ops"."pmkt_thong_tin"."pq_khach_chi_xem" in ('co', 'chua', 'khong_ap_dung')),
	CONSTRAINT "pmkt_thong_tin_pq_khoa_nv_nghi_chk" CHECK ("ops"."pmkt_thong_tin"."pq_khoa_nv_nghi" in ('co', 'chua', 'khong_ap_dung')),
	CONSTRAINT "pmkt_thong_tin_che_do_kt_chk" CHECK ("ops"."pmkt_thong_tin"."che_do_kt" in ('tt_133', 'tt_99', 'tt_200'))
);
--> statement-breakpoint
CREATE TABLE "sys"."cau_hinh_bang_viec" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tu_ky" text NOT NULL,
	"nhom" jsonb,
	"cot" jsonb,
	"buoc" jsonb,
	"duyet_muc" text[],
	"so" jsonb,
	"nguoi_tao" uuid,
	"tao_luc" timestamp with time zone DEFAULT now() NOT NULL,
	"ghi_chu" text,
	CONSTRAINT "cau_hinh_bang_viec_tu_ky_unique" UNIQUE("tu_ky"),
	CONSTRAINT "cau_hinh_bang_viec_ky_chk" CHECK ("sys"."cau_hinh_bang_viec"."tu_ky" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
CREATE TABLE "sys"."he_thong_tk" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"che_do" text,
	"so_hieu" text NOT NULL,
	"cap" integer,
	"tk_cha" text,
	"ten" text,
	"nhom" text,
	"thu_tu" integer,
	"kich_hoat" boolean DEFAULT true NOT NULL,
	"ghi_chu" text,
	CONSTRAINT "he_thong_tk_code_unique" UNIQUE("code"),
	CONSTRAINT "he_thong_tk_che_do_chk" CHECK ("sys"."he_thong_tk"."che_do" in ('tt_133', 'tt_99'))
);
--> statement-breakpoint
CREATE TABLE "sys"."mau_tk" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"che_do" text,
	"linh_vuc" text,
	"danh_sach" text[],
	"doi_chieu" text[],
	"ghi_chu" text,
	CONSTRAINT "mau_tk_code_unique" UNIQUE("code"),
	CONSTRAINT "mau_tk_che_do_chk" CHECK ("sys"."mau_tk"."che_do" in ('tt_133', 'tt_99')),
	CONSTRAINT "mau_tk_linh_vuc_chk" CHECK ("sys"."mau_tk"."linh_vuc" in ('dich_vu', 'thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'xay_dung', 'thi_cong', 'gia_cong', 'san_xuat', 'van_tai', 'an_uong', 'khac', 'thuong_mai'))
);
--> statement-breakpoint
CREATE TABLE "sys"."quy_trinh_duyet" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"loai_bc" text NOT NULL,
	"ky" text,
	"tinh_trang_ps" text NOT NULL,
	"duyet_tn" boolean NOT NULL,
	"duyet_gd" boolean NOT NULL,
	"duyet_kh" boolean NOT NULL,
	"xac_nhan_sau_nop" boolean NOT NULL,
	"nop_cq" boolean NOT NULL,
	"cho_chap_nhan" boolean NOT NULL,
	"bat_buoc_file" boolean NOT NULL,
	"ghi_chu" text,
	CONSTRAINT "quy_trinh_duyet_code_unique" UNIQUE("code"),
	CONSTRAINT "quy_trinh_duyet_ky_chk" CHECK ("sys"."quy_trinh_duyet"."ky" in ('thang', 'quy', 'thang_quy', 'nam', 'lan_phat_sinh')),
	CONSTRAINT "quy_trinh_duyet_tinh_trang_ps_chk" CHECK ("sys"."quy_trinh_duyet"."tinh_trang_ps" in ('tat_ca', 'co_phat_sinh', 'khong_phat_sinh'))
);
--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD COLUMN "mau_cong_viec_id" uuid;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD COLUMN "ngay_dau_ky" date;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD COLUMN "bao_cao_id" uuid;--> statement-breakpoint
ALTER TABLE "fin"."no_bao_hiem" ADD CONSTRAINT "no_bao_hiem_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."no_bao_hiem" ADD CONSTRAINT "no_bao_hiem_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."no_bao_hiem" ADD CONSTRAINT "no_bao_hiem_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."no_thue" ADD CONSTRAINT "no_thue_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."no_thue" ADD CONSTRAINT "no_thue_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin"."no_thue" ADD CONSTRAINT "no_thue_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao" ADD CONSTRAINT "bao_cao_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao" ADD CONSTRAINT "bao_cao_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao" ADD CONSTRAINT "bao_cao_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao" ADD CONSTRAINT "bao_cao_cong_viec_id_cong_viec_id_fk" FOREIGN KEY ("cong_viec_id") REFERENCES "ops"."cong_viec"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao" ADD CONSTRAINT "bao_cao_nguoi_lap_users_id_fk" FOREIGN KEY ("nguoi_lap") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao" ADD CONSTRAINT "bao_cao_nguoi_duyet_c1_users_id_fk" FOREIGN KEY ("nguoi_duyet_c1") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao" ADD CONSTRAINT "bao_cao_nguoi_duyet_c2_users_id_fk" FOREIGN KEY ("nguoi_duyet_c2") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao" ADD CONSTRAINT "bao_cao_nguoi_xac_nhan_users_id_fk" FOREIGN KEY ("nguoi_xac_nhan") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_lich_su" ADD CONSTRAINT "bao_cao_lich_su_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_lich_su" ADD CONSTRAINT "bao_cao_lich_su_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_lich_su" ADD CONSTRAINT "bao_cao_lich_su_bao_cao_id_bao_cao_id_fk" FOREIGN KEY ("bao_cao_id") REFERENCES "ops"."bao_cao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_lich_su" ADD CONSTRAINT "bao_cao_lich_su_nguoi_thao_tac_users_id_fk" FOREIGN KEY ("nguoi_thao_tac") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_yeu_cau" ADD CONSTRAINT "bao_cao_yeu_cau_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_yeu_cau" ADD CONSTRAINT "bao_cao_yeu_cau_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_yeu_cau" ADD CONSTRAINT "bao_cao_yeu_cau_bao_cao_id_bao_cao_id_fk" FOREIGN KEY ("bao_cao_id") REFERENCES "ops"."bao_cao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."bao_cao_yeu_cau" ADD CONSTRAINT "bao_cao_yeu_cau_nguoi_yeu_cau_users_id_fk" FOREIGN KEY ("nguoi_yeu_cau") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_email_kh" ADD CONSTRAINT "cong_viec_email_kh_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_email_kh" ADD CONSTRAINT "cong_viec_email_kh_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_email_kh" ADD CONSTRAINT "cong_viec_email_kh_cong_viec_id_cong_viec_id_fk" FOREIGN KEY ("cong_viec_id") REFERENCES "ops"."cong_viec"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_email_kh" ADD CONSTRAINT "cong_viec_email_kh_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_email_kh" ADD CONSTRAINT "cong_viec_email_kh_nguoi_gui_users_id_fk" FOREIGN KEY ("nguoi_gui") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec_khoan_no" ADD CONSTRAINT "cong_viec_khoan_no_cong_viec_id_cong_viec_id_fk" FOREIGN KEY ("cong_viec_id") REFERENCES "ops"."cong_viec"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."diem_bang_viec" ADD CONSTRAINT "diem_bang_viec_nguoi_dung_id_users_id_fk" FOREIGN KEY ("nguoi_dung_id") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."diem_bang_viec" ADD CONSTRAINT "diem_bang_viec_chot_boi_users_id_fk" FOREIGN KEY ("chot_boi") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ho_so_chung_tu" ADD CONSTRAINT "ho_so_chung_tu_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ho_so_chung_tu" ADD CONSTRAINT "ho_so_chung_tu_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ho_so_chung_tu" ADD CONSTRAINT "ho_so_chung_tu_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."ho_so_chung_tu" ADD CONSTRAINT "ho_so_chung_tu_nguoi_cap_nhat_users_id_fk" FOREIGN KEY ("nguoi_cap_nhat") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."khoa_so" ADD CONSTRAINT "khoa_so_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."khoa_so" ADD CONSTRAINT "khoa_so_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."khoa_so" ADD CONSTRAINT "khoa_so_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."khoa_so" ADD CONSTRAINT "khoa_so_nguoi_khoa_users_id_fk" FOREIGN KEY ("nguoi_khoa") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."khoa_so" ADD CONSTRAINT "khoa_so_nguoi_mo_users_id_fk" FOREIGN KEY ("nguoi_mo") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."khoa_so" ADD CONSTRAINT "khoa_so_cong_viec_id_cong_viec_id_fk" FOREIGN KEY ("cong_viec_id") REFERENCES "ops"."cong_viec"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."khoa_so_nhat_ky" ADD CONSTRAINT "khoa_so_nhat_ky_khoa_so_id_khoa_so_id_fk" FOREIGN KEY ("khoa_so_id") REFERENCES "ops"."khoa_so"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."khoa_so_nhat_ky" ADD CONSTRAINT "khoa_so_nhat_ky_nguoi_users_id_fk" FOREIGN KEY ("nguoi") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."lich_nghia_vu" ADD CONSTRAINT "lich_nghia_vu_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."lich_nghia_vu" ADD CONSTRAINT "lich_nghia_vu_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."lich_nghia_vu" ADD CONSTRAINT "lich_nghia_vu_nguoi_ra_soat_users_id_fk" FOREIGN KEY ("nguoi_ra_soat") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."mau_cong_viec" ADD CONSTRAINT "mau_cong_viec_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."mau_cong_viec" ADD CONSTRAINT "mau_cong_viec_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."mau_cong_viec" ADD CONSTRAINT "mau_cong_viec_lich_nghia_vu_id_lich_nghia_vu_id_fk" FOREIGN KEY ("lich_nghia_vu_id") REFERENCES "ops"."lich_nghia_vu"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."pmkt_thong_tin" ADD CONSTRAINT "pmkt_thong_tin_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."pmkt_thong_tin" ADD CONSTRAINT "pmkt_thong_tin_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."pmkt_thong_tin" ADD CONSTRAINT "pmkt_thong_tin_khach_hang_id_khach_hang_id_fk" FOREIGN KEY ("khach_hang_id") REFERENCES "crm"."khach_hang"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."cau_hinh_bang_viec" ADD CONSTRAINT "cau_hinh_bang_viec_nguoi_tao_users_id_fk" FOREIGN KEY ("nguoi_tao") REFERENCES "sys"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."he_thong_tk" ADD CONSTRAINT "he_thong_tk_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."he_thong_tk" ADD CONSTRAINT "he_thong_tk_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."mau_tk" ADD CONSTRAINT "mau_tk_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."mau_tk" ADD CONSTRAINT "mau_tk_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."quy_trinh_duyet" ADD CONSTRAINT "quy_trinh_duyet_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sys"."quy_trinh_duyet" ADD CONSTRAINT "quy_trinh_duyet_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "sys"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "no_bao_hiem_khach_hang_idx" ON "fin"."no_bao_hiem" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "no_thue_khach_hang_idx" ON "fin"."no_thue" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "bao_cao_khach_hang_idx" ON "ops"."bao_cao" USING btree ("khach_hang_id");--> statement-breakpoint
CREATE INDEX "bao_cao_cong_viec_idx" ON "ops"."bao_cao" USING btree ("cong_viec_id");--> statement-breakpoint
CREATE INDEX "bao_cao_trang_thai_idx" ON "ops"."bao_cao" USING btree ("trang_thai");--> statement-breakpoint
CREATE INDEX "bao_cao_lich_su_bao_cao_idx" ON "ops"."bao_cao_lich_su" USING btree ("bao_cao_id");--> statement-breakpoint
CREATE INDEX "bao_cao_yeu_cau_bao_cao_idx" ON "ops"."bao_cao_yeu_cau" USING btree ("bao_cao_id");--> statement-breakpoint
CREATE INDEX "cong_viec_email_kh_cong_viec_idx" ON "ops"."cong_viec_email_kh" USING btree ("cong_viec_id");--> statement-breakpoint
CREATE INDEX "cong_viec_khoan_no_khoan_idx" ON "ops"."cong_viec_khoan_no" USING btree ("khoan_no_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ho_so_chung_tu_uq" ON "ops"."ho_so_chung_tu" USING btree ("khach_hang_id","ky","loai_chung_tu") WHERE "ops"."ho_so_chung_tu"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "khoa_so_uq" ON "ops"."khoa_so" USING btree ("khach_hang_id","ky") WHERE "ops"."khoa_so"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "mau_cong_viec_sinh_ho_so_uq" ON "ops"."mau_cong_viec" USING btree ("sinh_ho_so_chung_tu") WHERE "ops"."mau_cong_viec"."sinh_ho_so_chung_tu" and "ops"."mau_cong_viec"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "pmkt_thong_tin_khach_hang_uq" ON "ops"."pmkt_thong_tin" USING btree ("khach_hang_id") WHERE "ops"."pmkt_thong_tin"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "he_thong_tk_uq" ON "sys"."he_thong_tk" USING btree ("che_do","so_hieu") WHERE "sys"."he_thong_tk"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "quy_trinh_duyet_uq" ON "sys"."quy_trinh_duyet" USING btree ("loai_bc","tinh_trang_ps") WHERE "sys"."quy_trinh_duyet"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_mau_cong_viec_id_mau_cong_viec_id_fk" FOREIGN KEY ("mau_cong_viec_id") REFERENCES "ops"."mau_cong_viec"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_bao_cao_id_bao_cao_id_fk" FOREIGN KEY ("bao_cao_id") REFERENCES "ops"."bao_cao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cong_viec_bao_cao_idx" ON "ops"."cong_viec" USING btree ("bao_cao_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cong_viec_dinh_ky_uq" ON "ops"."cong_viec" USING btree ("khach_hang_id","mau_cong_viec_id","ky") WHERE "ops"."cong_viec"."deleted_at" is null and "ops"."cong_viec"."loai" = 'dinh_ky';--> statement-breakpoint
ALTER TABLE "ops"."cong_viec" ADD CONSTRAINT "cong_viec_ky_chk" CHECK ("ops"."cong_viec"."loai" is distinct from 'dinh_ky' or "ops"."cong_viec"."mau_cong_viec_id" is null or "ops"."cong_viec"."ky" is null or "ops"."cong_viec"."ky" ~ '^[0-9]{4}(-(0[1-9]|1[0-2])|-Q[1-4])?$');