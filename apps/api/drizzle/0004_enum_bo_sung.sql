ALTER TABLE "crm"."khach_hang" DROP CONSTRAINT "khach_hang_linh_vuc_chk";--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" DROP CONSTRAINT "bao_gia_linh_vuc_chk";--> statement-breakpoint
ALTER TABLE "sales"."bao_gia_dong" DROP CONSTRAINT "bao_gia_dong_chu_ky_thu_chk";--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" DROP CONSTRAINT "dich_vu_chu_ky_thu_chk";--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" DROP CONSTRAINT "dich_vu_linh_vuc_chk";--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" DROP CONSTRAINT "dich_vu_loai_sp_chk";--> statement-breakpoint
ALTER TABLE "crm"."khach_hang" ADD CONSTRAINT "khach_hang_linh_vuc_chk" CHECK ("crm"."khach_hang"."linh_vuc" in ('dich_vu', 'thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'xay_dung', 'thi_cong', 'gia_cong', 'san_xuat', 'van_tai', 'an_uong', 'khac', 'thuong_mai'));--> statement-breakpoint
ALTER TABLE "sales"."bao_gia" ADD CONSTRAINT "bao_gia_linh_vuc_chk" CHECK ("sales"."bao_gia"."linh_vuc" in ('dich_vu', 'thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'xay_dung', 'thi_cong', 'gia_cong', 'san_xuat', 'van_tai', 'an_uong', 'khac', 'thuong_mai'));--> statement-breakpoint
ALTER TABLE "sales"."bao_gia_dong" ADD CONSTRAINT "bao_gia_dong_chu_ky_thu_chk" CHECK ("sales"."bao_gia_dong"."chu_ky_thu" in ('thang', 'quy', 'nam', 'mot_lan', 'goi', 'hai_lan', 'ba_lan', 'bon_lan', 'nam_lan'));--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" ADD CONSTRAINT "dich_vu_chu_ky_thu_chk" CHECK ("sales"."dich_vu"."chu_ky_thu" in ('thang', 'quy', 'nam', 'mot_lan', 'goi', 'hai_lan', 'ba_lan', 'bon_lan', 'nam_lan'));--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" ADD CONSTRAINT "dich_vu_linh_vuc_chk" CHECK ("sales"."dich_vu"."linh_vuc" in ('dich_vu', 'thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'xay_dung', 'thi_cong', 'gia_cong', 'san_xuat', 'van_tai', 'an_uong', 'khac', 'thuong_mai'));--> statement-breakpoint
ALTER TABLE "sales"."dich_vu" ADD CONSTRAINT "dich_vu_loai_sp_chk" CHECK ("sales"."dich_vu"."loai_sp" in ('chu_ky_so', 'hoa_don_dien_tu', 'co_thoi_han_khac', 'chung_tu_khau_tru_thue'));