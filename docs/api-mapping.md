# Ánh xạ action hệ cũ → endpoint mới

Hợp đồng chi tiết: `packages/contracts/openapi/openapi.yaml`. Mỗi phiên API cập nhật bảng này.
Action là tên trong `Api.js:api_dispatch_` của hệ cũ.

Trạng thái: ✓ xong · ◐ xong một phần · – chưa làm (ghi phiên dự kiến).

## Xác thực (S2)

| Action cũ                | Endpoint                             | Trạng thái |
| ------------------------ | ------------------------------------ | ---------- |
| đăng nhập (`auth_login_`) | `POST /v1/auth/login`                | ✓          |
| –                        | `POST /v1/auth/refresh`              | ✓          |
| đăng xuất                | `POST /v1/auth/logout`               | ✓          |
| `changePassword`         | `POST /v1/auth/change-password`      | ✓          |
| `me`                     | `GET /v1/me`                         | ✓          |

## Người liên hệ (S4a)

| Action cũ                                   | Hàm cũ                            | Endpoint                  | Quyền  | Trạng thái |
| ------------------------------------------- | --------------------------------- | ------------------------- | ------ | ---------- |
| `contacts`                                  | `lh_list_`                        | `GET /v1/contacts`        | CO_HOI | ◐ không có lọc "là người giới thiệu" |
| `contactGet`                                | `lh_get_`                         | `GET /v1/contacts/{id}`   | CO_HOI | ◐ không có phần giới thiệu, hoa hồng |
| `contactSave` (tạo)                         | `lh_save_`                        | `POST /v1/contacts`       | CO_HOI | ◐ không có ô "là người giới thiệu" |
| `contactSave` (sửa)                         | `lh_save_`                        | `PATCH /v1/contacts/{id}` | CO_HOI | ◐ như trên |
| `khLienHe`                                  | `lk_khList_`                      | phần `lien_he` của `GET /v1/customers/{id}` | KH_XEM | ◐ chỉ đọc |
| `khLienHeSave`, `khLienHeDel`               | `lk_khSave_`, `lk_khRemove_`      | –                         |        | – chưa xếp phiên |

## Cơ hội (S4a)

| Action cũ         | Hàm cũ                           | Endpoint                          | Quyền           | Trạng thái |
| ----------------- | -------------------------------- | --------------------------------- | --------------- | ---------- |
| `leads`           | `ch_list_`                       | `GET /v1/leads`                   | CO_HOI          | ✓ |
| `leadGet`         | `ch_get_`                        | `GET /v1/leads/{id}`              | CO_HOI          | ✓ |
| `leadSave` (tạo)  | `ch_save_`                       | `POST /v1/leads`                  | CO_HOI          | ✓ |
| `leadSave` (sửa)  | `ch_save_`                       | `PATCH /v1/leads/{id}`            | CO_HOI          | ◐ không nhận `lien_he` nhập trực tiếp khi sửa |
| `leadStage`       | `ch_stage_`                      | `POST /v1/leads/{id}:move-stage`  | CO_HOI          | ✓ |
| `leadActivity`    | `ch_activity_`                   | `POST /v1/leads/{id}/activities`  | CO_HOI          | ✓ |
| `leadConvert`     | `ch_convert_`                    | `POST /v1/leads/{id}:convert`     | CO_HOI + HD_SUA | ◐ không tạo thư mục Drive |
| `leadLink`        | `ch_link_`                       | –                                 |                 | – S4b |
| `leadQuote`       | `ch_quote_`, `ch_onQuote_`       | –                                 |                 | – S4b |
| (trigger)         | `ch_daily_`                      | –                                 |                 | – S4b (thông báo) |
| (website)         | `Web.js:web_lead_`               | –                                 |                 | – P7 (tích hợp) |

## Khách hàng (S4a)

| Action cũ                            | Hàm cũ       | Endpoint                   | Quyền  | Trạng thái |
| ------------------------------------ | ------------ | -------------------------- | ------ | ---------- |
| `customers`                          | `kh_list_`   | `GET /v1/customers`        | KH_XEM | ◐ không có công nợ, nợ thuế/BH, lọc theo dịch vụ/thời gian/mảng phục vụ, người giới thiệu |
| `customer360`                        | `kh_360_`    | `GET /v1/customers/{id}`   | KH_XEM | ◐ rút gọn: chỉ bảng pilot |
| `save` bảng `KhachHang` (tạo)        | `kh_save_`   | `POST /v1/customers`       | KH_SUA | ◐ không tạo thư mục Drive |
| `save` bảng `KhachHang` (sửa)        | `kh_save_`   | `PATCH /v1/customers/{id}` | KH_SUA | ◐ không sửa `ngt_code`, giấy phép, Zalo, bộ chứng từ |
| `khToDNInfo`, `khToDN`               | `kh_toDN_`   | –                          |        | – P7 |
| `khHtdvList`, `khHtdvApply`          | `kh_htdv*`   | –                          |        | – P7 |

## Đổi tên trường

Tên trường API là tên cột mới (`docs/migration-mapping.md`), ví dụ `TenDN` → `ten_dn`, `MaKH` → `code`.
Tham chiếu dùng `id` (uuid), không dùng mã cũ: `MaLH` → `lien_he_id`, `NV_PhuTrach` → `nv_phu_trach`.
Enum trả mã không dấu (`Tư vấn` → `tu_van`); nhãn lấy từ `nhan_enum()` trong `@dnl/domain`.

## Quy tắc khác hệ cũ (S4a)

| Quy tắc | Hệ cũ | Hệ mới |
| ------- | ----- | ------ |
| Trùng MST | chỉ chặn khi tạo, so nguyên chuỗi | chặn cả khi sửa, bỏ dấu cách và dấu chấm |
| Gắn `lien_he_id` có sẵn | chỉ kiểm tồn tại | phải trong phạm vi (nhập SĐT trực tiếp vẫn gắn vào liên hệ đã có) |
| Gắn khách đã xóa | xóa cứng nên không gặp | khách xóa mềm bị từ chối |
| Giao người liên hệ | không kiểm | chỉ trong nhóm của mình; người được gán phải là nhân viên |
| Bỏ trống NV phụ trách khi sửa | cho phép | từ chối (khách, người liên hệ, cơ hội) |
| Hình thức chăm sóc nhập tay | mọi giá trị trong danh sách | không nhận "Đổi giai đoạn", "Báo giá" |
| Chọn mảng nghiệp vụ | sheet `CH_MangNghiepVu` | bảng mặc định `mang_macDinh_` trong `@dnl/domain` |
