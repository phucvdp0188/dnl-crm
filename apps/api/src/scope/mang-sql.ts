/**
 * Lọc mảng nghiệp vụ bằng SQL, viết lại `Auth.js:mang_row_`, `mang_filter_`: giá trị chưa gán
 * mảng nào thì dùng chung, nên điều kiện là "không thuộc riêng mảng kia".
 * `mang = null` (Admin, tài khoản không giới hạn) thì không lọc.
 */
import { cau_hinh_mang, type LoaiDuLieuMang, type MangRieng } from '@dnl/domain';
import { sql, type SQL } from 'drizzle-orm';

const MANG_KIA: Record<MangRieng, MangRieng> = { ke_toan: 'phap_ly', phap_ly: 'ke_toan' };

/** Danh sách cho `in (...)`: rỗng thì dùng giá trị không thể trùng (`in ()` là lỗi cú pháp). */
export function danhSachSql(ds: readonly string[]): SQL {
  const v = ds.length ? ds : ['__khong_co_gia_tri__'];
  return sql`(${sql.join(
    v.map((x) => sql`${x}`),
    sql`, `,
  )})`;
}

/** Giá trị thuộc riêng mảng kia. */
function loaiTru(mang: MangRieng, loai: LoaiDuLieuMang): SQL {
  const cau_hinh = cau_hinh_mang();
  const kia = cau_hinh[loai][MANG_KIA[mang]];
  const minh = cau_hinh[loai][mang];
  return danhSachSql(kia.filter((v) => !minh.includes(v)));
}

/** Báo giá: chưa có dòng, hoặc có ít nhất một dòng dịch vụ thuộc mảng. */
export function mangBaoGia(mang: MangRieng | null): SQL | undefined {
  if (!mang) return undefined;
  return sql`(not exists (select 1 from sales.bao_gia_dong d where d.bao_gia_id = sales.bao_gia.id)
    or exists (select 1 from sales.bao_gia_dong d where d.bao_gia_id = sales.bao_gia.id
      and coalesce((select v.nhom_dv from sales.dich_vu v
        where v.ma_dv = d.ma_dv and v.deleted_at is null
        order by (v.khach_hang_id is null and v.linh_vuc is null) desc, length(v.code), v.code
        limit 1), '') not in ${loaiTru(mang, 'NhomDV')}))`;
}

export function mangHopDong(mang: MangRieng | null): SQL | undefined {
  if (!mang) return undefined;
  return sql`coalesce(sales.hop_dong.loai_hd, '') not in ${loaiTru(mang, 'LoaiHD')}`;
}

/** Dự án mình là quản lý hoặc thành viên luôn hiện. */
export function mangDuAn(mang: MangRieng | null, userId: string): SQL | undefined {
  if (!mang) return undefined;
  const me = sql`${userId}::uuid`;
  return sql`(coalesce(ops.du_an.loai_da, '') not in ${loaiTru(mang, 'LoaiDA')}
    or ops.du_an.quan_ly_da = ${me} or ${me} = any(ops.du_an.thanh_vien))`;
}

/** Danh mục việc; để trống thì đoán như `cv_guessCat_` (cùng quy tắc `doan_danh_muc_cv`). */
const DANH_MUC_CV = sql`coalesce(nullif(ops.cong_viec.danh_muc, ''), case
  when ops.cong_viec.mau_cong_viec_code = 'CKS'
    or lower(ops.cong_viec.tieu_de) like '%chữ ký số%' then 'Chữ ký số'
  when ops.cong_viec.mau_cong_viec_code = 'HDDT'
    or lower(ops.cong_viec.tieu_de) like '%hóa đơn%' then 'Hóa đơn'
  when lower(ops.cong_viec.tieu_de) like any (array['%bhxh%', '%bảo hiểm%', '%lao động%'])
    then 'Bảo hiểm'
  when lower(ops.cong_viec.tieu_de) like '%thuế%' then 'Thuế'
  when lower(ops.cong_viec.tieu_de)
    like any (array['%tài chính%', '%chứng từ%', '%sổ sách%', '%kế toán%']) then 'Kế toán'
  when lower(ops.cong_viec.tieu_de) like any (array['%giấy phép%', '%đăng ký%', '%pháp lý%'])
    then 'Pháp lý – ĐKKD'
  else '' end)`;

/** Việc giao đích danh (thực hiện, giám sát, phối hợp) luôn hiện. */
export function mangCongViec(mang: MangRieng | null, userId: string): SQL | undefined {
  if (!mang) return undefined;
  const me = sql`${userId}::uuid`;
  return sql`(${DANH_MUC_CV} not in ${loaiTru(mang, 'DanhMucCV')}
    or ops.cong_viec.nguoi_thuc_hien = ${me} or ops.cong_viec.nguoi_giam_sat = ${me}
    or ${me} = any(ops.cong_viec.nguoi_phoi_hop))`;
}

/** `mang_don_`: đơn chưa có dòng, hoặc có dòng thuộc mảng; đơn mình phụ trách hay tạo luôn hiện. */
export function mangDonHang(mang: MangRieng | null, userId: string): SQL | undefined {
  if (!mang) return undefined;
  const me = sql`${userId}::uuid`;
  const nhom = sql`coalesce((select v.nhom_dv from sales.dich_vu v
    where v.ma_dv = l.ma_dv and v.deleted_at is null
    order by (v.khach_hang_id is null and v.linh_vuc is null) desc, length(v.code), v.code
    limit 1), '')`;
  return sql`(sales.don_hang.nguoi_phu_trach = ${me} or sales.don_hang.created_by = ${me}
    or not exists (select 1 from sales.chi_tiet_don l
      where l.don_hang_id = sales.don_hang.id and l.deleted_at is null)
    or exists (select 1 from sales.chi_tiet_don l
      where l.don_hang_id = sales.don_hang.id and l.deleted_at is null
        and ${nhom} not in ${loaiTru(mang, 'NhomDV')}))`;
}

/**
 * `mang_row_` cho `CongNo`: nhóm của mã dịch vụ (`mang_svcGroup_` qua `dv_catalog_`) không thuộc
 * riêng mảng kia. Dòng không có mã dịch vụ (nợ cũ, nhập tay) dùng chung.
 */
export function mangCongNo(mang: MangRieng | null): SQL | undefined {
  if (!mang) return undefined;
  return sql`coalesce((select v.nhom_dv from sales.dich_vu v
    where v.ma_dv = fin.cong_no.ma_dv and v.deleted_at is null
    order by (v.khach_hang_id is null and v.linh_vuc is null) desc, length(v.code), v.code
    limit 1), '') not in ${loaiTru(mang, 'NhomDV')}`;
}

/**
 * `mang_row_` cho `DichVuCoHan` (`Auth.js:357`): nhóm của mã dịch vụ không thuộc riêng mảng kia.
 * Dòng không có mã dịch vụ dùng chung. `ChuKySo` thuộc nhóm `Sản phẩm số` (chung cho mọi mảng) nên không lọc.
 */
export function mangDichVuCoHan(mang: MangRieng | null): SQL | undefined {
  if (!mang) return undefined;
  return sql`coalesce((select v.nhom_dv from sales.dich_vu v
    where v.ma_dv = crm.dich_vu_co_han.ma_dv and v.deleted_at is null
    order by (v.khach_hang_id is null and v.linh_vuc is null) desc, length(v.code), v.code
    limit 1), '') not in ${loaiTru(mang, 'NhomDV')}`;
}
