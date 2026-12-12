# Runbook chuyển hẳn và quay lui

> Phiên S11 (2026-12-11), bản nháp theo ADR-005 mục 4–5 và `KE_HOACH_DNL_CRM.md` mục 5.3. **Chưa diễn tập lần nào.**
> Chỉ mới thử trên máy dev bằng dữ liệu giả: chuỗi `fake` → `extract` → thay `CH_PhanQuyen.csv` → `transform` → `load` →
> `verify --mau 100` (PASS) → `seed-he-thong-tk`, câu SQL công tắc job và khối lệnh xuất ở mục 7.3. **Chưa thử** các lệnh
> `docker compose`, các bước trên hệ cũ và dữ liệu thật.
> Phạm vi tab nào được chuyển: [`ra-tab-cu.md`](ra-tab-cu.md). Cài đặt máy chủ: [`runbook-staging.md`](runbook-staging.md).
> Các câu **C1–C12** (mục 1) là quyết định của chủ dự án; runbook không tự chốt. Chỗ ghi "đề xuất" chỉ là đề xuất.
>
> Dữ liệu thật chỉ do chủ dự án (hoặc người được giao) xử lý. **Phiên Claude không đọc dữ liệu thật và không chạm hệ cũ.**

## 0. Chưa sẵn sàng để chuyển hẳn

| # | Thiếu | Hệ quả | Cần làm |
|---|---|---|---|
| B1 | Chưa có môi trường production (compose, tên miền, sao lưu vùng khác). Staging **cấm dữ liệu thật** | Không có nơi để chuyển tới | C2, rồi một phiên hạ tầng |
| B2 | `load` luôn nạp **mọi bảng** và ghi đè theo `code`, kể cả `sys.cai_dat`, vai trò, trạng thái tài khoản | Chuyển module B bằng cách "chạy lại toàn bộ ETL" (ADR-005 mục 4) sẽ **đè dữ liệu module A đã sửa trên hệ mới** | C1. Nếu chuyển từng module: thêm tùy chọn chọn module cho `load` |
| B3 | Lệnh `export-since` chưa cài đặt | Quay lui phải xuất bằng SQL (mục 7.3) và nhập tay | Làm lệnh, hoặc chấp nhận SQL |
| B4 | Hệ mới chưa gửi được email | Không nhắc nợ, không gửi khách, không email tổng hợp | Kế hoạch hoàn thiện 2.1 |
| B5 | **Đã sửa ở S14.** ETL chỉ chuyển cài đặt trong danh sách cho phép, bí mật không rời file export (`migration-mapping.md` mục 4.3) | Database nạp bằng bản ETL cũ vẫn còn bí mật | Staging: `runbook-staging.md` mục 7.5 |
| B6 | **Đã sửa ở S14.** `NhacNo_CauHinh`, `RuiRoNo_CauHinh` được nạp với `"bat": false`; bốn công tắc `…TuDong` không chuyển | Muốn dùng job thì phải bật tay trên hệ mới | `verify` mục `cai_dat` kiểm; bật ở mục 4 bước 12 |
| B7 | File vẫn trên Drive; V12 chưa xác minh | Người dùng cần giữ quyền Drive | V12, kế hoạch 1.2 |
| B8 | Đợt 1 của kế hoạch hoàn thiện và UAT trên staging chưa xong | Nhóm chưa dùng được hằng ngày | `ke-hoach-hoan-thien.md` mục 2 |

## 1. Câu hỏi cho chủ dự án

- **C1. Chuyển một lần hay từng module?** ADR-005 và kế hoạch ghi từng module, nhưng xem B2: ETL hiện chỉ an toàn cho
  **một lần duy nhất vào database trắng**. Đề xuất: chuyển một lần, khi đợt 1 và 2 đủ dùng.
- **C2. Production chạy ở đâu**, tên miền nào, ai quản trị? (ADR-002 đề xuất một VM riêng.)
- **C3. Đóng băng hệ cũ bằng cách nào?** (a) tắt bản triển khai web app: chặn mọi đường ghi, nhưng không ai xem được app
  cũ (vẫn xem Sheet); (b) khóa quyền ghi trong `CH_PhanQuyen`: còn xem được, nhưng **Admin vẫn ghi được**
  (`Auth.js:can_`), trang công khai theo token và form website vẫn ghi.
- **C4. Trigger `chayHangNgay` của hệ cũ**: tắt hẳn thì mất cả nhắc của phần chưa chuyển (gói hóa đơn,
  gia hạn, email khách, khảo sát, cam kết dự án). Chấp nhận nhắc tay, hay chờ làm xong các phần đó?
- **C5. Bật job tự động nào, từ ngày nào?** (mục 4 bước 12)
- **C6. Ngày chuyển.** Đề xuất: ngoài hạn nộp thuế và đầu tháng lập phí, tối thứ Sáu.
- **C7. Cửa sổ quay lui** có giữ 72 giờ (ADR-005) không, ai được quyết quay lui, ngưỡng nào thì quay?
- **C8. Mật khẩu**: dùng tiếp mật khẩu cũ (D4) hay bắt đổi khi đăng nhập lần đầu? Ai giữ tài khoản Admin?
- **C9. Số liệu lệch công thức** (`lech_cong_thuc_don`, `lech_cong_thuc_cn`) hiện chỉ cảnh báo. Khi chuyển thật có phải
  sửa hết trước không? Kèm hai câu còn mở của S7b: ETL được sửa `tien_vat` cho khớp tổng không; giữ mã `gui_van_ban` không?
- **C10. Cài đặt cũ**: **đã chốt ở S14** – chỉ chuyển danh sách cho phép (`migration-mapping.md` mục 4.3).
- **C11. Link khách đang chờ** (báo giá, xác nhận công nợ, duyệt báo cáo) không dùng được trên hệ mới. Ai gửi lại,
  có báo trước cho khách không?
- **C12. Phần chưa chuyển** (câu T1–T7 trong `ra-tab-cu.md`): tab nào chặn việc chuyển hẳn?

## 2. Điều kiện trước (go / no-go)

Thiếu một dòng thì **không chuyển**.

- [ ] B1–B8 đã xử lý hoặc chủ dự án ký chấp nhận từng mục; C1–C12 đã trả lời.
- [ ] CI xanh trên đúng commit sẽ triển khai.
- [ ] Đã diễn tập mục 6 trên bản ẩn danh mới nhất: `verify` PASS, quay lui chạy được, có biên bản.
- [ ] `verification-status.md`: V1 (bản deploy), V2 (trigger), V3 (`seq_*`), V11 (`SECRET_KEY`), V12 (Drive) và sheet
      `*_LT` đã xác minh.
- [ ] Production đã sao lưu được **và khôi phục thử được**.
- [ ] Người dùng đã được hướng dẫn, có kênh báo lỗi trong ngày chuyển.
- [ ] Golden bộ C (so tháng N giữa hai hệ) đạt cho công nợ và việc định kỳ: chênh 0 đồng, khớp số việc, hạn, người làm.

## 3. Trước ngày chuyển (T-14 đến T-1)

1. Đếm lại số dòng từng tab; tab trong `ra-tab-cu.md` mục 3 và 4 có thêm dữ liệu thì xem lại phân loại.
2. Ghi lại trigger đang cài (tên hàm, lịch, chủ sở hữu), deployment ID và version, tên các khóa Script Properties.
3. Lấy `seq.csv` (`khoa,gia_tri`) từ Script Properties. Không lấy được thì ghi vào biên bản và chấp nhận bộ đếm =
   mã lớn nhất + 1.
4. Dựng database production **trắng**: `migrate`, rồi `seed`. **Không tạo tài khoản hay bản ghi nào trước khi nạp**
   (trùng mã làm `load` dừng, ADR-005 bổ sung S4a).
5. Tắt timer `jobs:daily` trên production.
6. Báo trước cho nhân viên (và khách nếu C11 cần): giờ ngừng, giờ mở.

## 4. Ngày chuyển (T0)

Ghi giờ bắt đầu và kết thúc từng bước vào biên bản. Dừng ngay khi một bước không đạt.

| # | Ai | Việc | Đạt khi |
|---|---|---|---|
| 1 | Chủ dự án | Sao lưu hệ cũ: *File → Make a copy* có ghi thời gian; tải bản mã đang triển khai | Có bản sao, mở được |
| 2 | Chủ dự án | **Trước khi khóa quyền**: xuất riêng tab `CH_PhanQuyen` ra `CH_PhanQuyen.csv` | Có file |
| 3 | Chủ dự án | Đóng băng ghi theo C3; thông báo nhân viên ngừng nhập | Thử ghi bằng một tài khoản thường: bị chặn |
| 4 | Chủ dự án | Gỡ trigger `chayHangNgay` (theo C4) và `zaloDongBo` | Trang Triggers không còn hai hàm đó |
| 5 | Chủ dự án | Tạo bản sao mới **sau khi đóng băng**, tải `.xlsx` về `E:\Home_PC\dnl-data\raw\<ngày>\`, đặt `seq.csv` cạnh file | File có cả các sheet `_LT` nếu tồn tại |
| 6 | Chủ dự án | `extract`, thay `CH_PhanQuyen.csv`, `transform` (lệnh dưới) | 0 lỗi mức `loi`; đã đọc `issues.jsonl` |
| 7 | Người vận hành | Chép `extract` và `transform` lên production (kênh mã hóa), `load` | In `Load xong` |
| 8 | Người vận hành | `verify`, rồi `seed-he-thong-tk` | `Verify PASS` |
| 9 | Người vận hành | Xác nhận công tắc job đang tắt (mục 4.2) | `verify` mục `cai_dat` PASS |
| 10 | Chủ dự án + TN | Đối chiếu tay (mục 5) | Mọi dòng đạt |
| 11 | Chủ dự án | **Go / No-go.** Go: ghi giờ mở `T_MO`, sao lưu database, mở link hệ mới | Có `T_MO` trong biên bản |
| 12 | Người vận hành | Bật timer `jobs:daily` và từng công tắc theo C5, **chỉ sau khi** bước tương ứng bên cũ đã tắt | Log job đúng số mong đợi |

Phần email, WordPress, Zalo chuyển riêng theo `s07-m3-ke-hoach.md` mục 2.4.

### 4.1 Lệnh ETL

Bước 6, trên máy giữ dữ liệu thật (PowerShell, `pnpm --filter @dnl/migrate build` trước). Thay `<ngày>`.

```powershell
pnpm --filter @dnl/migrate start extract --in E:\Home_PC\dnl-data\raw\<ngày>\crm.xlsx --out E:\Home_PC\dnl-data\raw\<ngày>\extract
```

Bước đóng băng kiểu C3(b) đã sửa quyền trong Sheet, mà ETL đặt quyền hệ mới **đúng bằng** sheet. Thay bằng bản chụp
ở bước 2:

```powershell
Copy-Item E:\Home_PC\dnl-data\raw\<ngày>\CH_PhanQuyen.csv E:\Home_PC\dnl-data\raw\<ngày>\extract\CH_PhanQuyen.csv
```

```powershell
pnpm --filter @dnl/migrate start transform --in E:\Home_PC\dnl-data\raw\<ngày>\extract --out E:\Home_PC\dnl-data\raw\<ngày>\transform --cho-phep-du-lieu-that
```

Bước 7–8, trên production. `<compose>` là file compose của production (B1, chưa có); dữ liệu mount vào `/data` như
staging.

```bash
docker compose -f <compose> --profile etl run --rm migrate load --in /data/transform --nguon /data/extract --cho-phep-du-lieu-that
```

```bash
docker compose -f <compose> --profile etl run --rm migrate verify --in /data/transform --nguon /data/extract --mau 100
```

`--mau 100` so từng trường trên toàn bộ dòng (dữ liệu nhỏ).

```bash
docker compose -f <compose> exec api node dist/cli.js seed-he-thong-tk
```

`load --nguon` tạo schema `staging` chứa bản chép nguyên dữ liệu cũ, kể cả hash mật khẩu. Xóa sau khi `verify` PASS:

```bash
docker compose -f <compose> exec -T postgres psql -U dnl -d dnl_crm -c 'drop schema if exists staging cascade;'
```

### 4.2 Công tắc job

ETL nạp `NhacNo_CauHinh`, `RuiRoNo_CauHinh` ở trạng thái tắt và không chuyển bốn khóa `…TuDong`; `verify` mục `cai_dat`
FAIL nếu một trong sáu công tắc đang bật. Xem lại bất cứ lúc nào:

```bash
docker compose -f <compose> exec -T postgres psql -U dnl -d dnl_crm -c "select ten, gia_tri from sys.cai_dat where ten in ('LapPhiTuDong','SinhViecTuDong','NhacBaoCaoTuDong','NhacGiaHanTuDong','NhacNo_CauHinh','RuiRoNo_CauHinh') and deleted_at is null;"
```

Bật ở bước 12: nhắc nợ và rủi ro nợ qua `PUT /v1/settings/dunning`, `PUT /v1/settings/debt-risk` (quyền `CAIDAT`; tham số
cũ được giữ sẵn). `verify` chạy sau khi đã bật sẽ FAIL ở mục này.

`load` lại sẽ **tắt lại** nhắc nợ và rủi ro nợ: bật lại sau mọi lần nạp.

## 5. Kiểm đối chiếu

**Tự động.** `verify` phải PASS (số dòng, tổng tiền, khóa ngoại, mẫu, phạm vi khách, phân quyền, trùng mã, việc định
kỳ; `migration-mapping.md` mục 7). Cảnh báo không làm FAIL nhưng **phải đọc**, đặc biệt: `enum_la` (trạng thái thành
trống), `bo_phan_tu`, `phan_bo_mo_coi`, `lech_cong_thuc_don`, `lech_cong_thuc_cn`, `lech_trang_thai_cn`,
`checklist_lech_buoc`, `quy_trinh`. Có `BangViec_Diem.csv` (điểm hệ cũ) đặt trong thư mục nguồn thì `verify` so cả điểm.

**Bằng tay**, trên bản sao Sheet đã đóng băng (cộng cả sheet `_LT`):

| Kiểm | Cách | Đạt khi |
|---|---|---|
| Tổng còn nợ phí | Tổng `CongNo.ConLai` ↔ màn Công nợ | Chênh 0 đồng, hoặc giải thích được bằng cảnh báo đã ghi |
| Thu trong tháng | `ThanhToan` tháng hiện tại theo loại | Chênh 0 đồng |
| Đơn còn phải thu | Tổng `DonHang.ConLai` | Chênh 0 đồng |
| 10 khách | 5 khách lớn, 5 ngẫu nhiên: thông tin, dịch vụ, nợ, hợp đồng, việc đang mở | Khớp |
| Phạm vi | Đăng nhập 1 nhân viên, 1 trưởng nhóm, 1 quản lý: số khách thấy được | Bằng hệ cũ |
| Mảng | Một người mảng Kế toán, một người mảng Pháp lý | Thấy đúng như hệ cũ (T2) |
| Bảng việc | Tháng hiện tại của 2 nhân viên: số việc, quá hạn, điểm | Khớp (điểm trừ phần khảo sát) |
| Mã mới | Tạo thử rồi xóa một liên hệ | Mã nối tiếp mã lớn nhất cũ |

Dòng "Mã mới" làm **sau cùng**, ngay trước Go.

**Ngưỡng dừng (đề xuất, C7):** `verify` FAIL; chênh tiền không giải thích được; người dùng thấy khách ngoài phạm vi;
không đăng nhập được.

## 6. Diễn tập (bắt buộc, ít nhất một lần)

Trên staging, **chỉ dữ liệu ẩn danh**:

1. Chủ dự án xuất `.xlsx` mới, chạy `extract` → `anonymize` → `transform` (`runbook-staging.md` mục 7.1) bằng bản ETL
   từ S14 trở đi. Sau `verify`, xóa schema `staging` và thư mục `etl-data`.
2. Sao lưu database staging (`runbook-staging.md` mục 9), tạo database trắng, `migrate`, `seed`.
3. Làm mục 4 bước 7–11 (không cần cờ `--cho-phep-du-lieu-that`), mục 5.
4. Tạo vài bản ghi trên hệ mới, rồi làm mục 7 (trừ các bước trên hệ cũ; các bước đó đọc to và đánh dấu).
5. Điền biên bản vào `docs/rehearsal-NN.md`:

```markdown
# Diễn tập NN – <ngày>, commit <sha>, người làm <vai trò>
| Bước | Bắt đầu | Kết thúc | Kết quả | Ghi chú |
|---|---|---|---|---|
verify: PASS/FAIL. Số lỗi / cảnh báo theo mã:
Quay lui: xuất được bao nhiêu bảng, bao nhiêu dòng:
Việc phải sửa trước khi chuyển thật:
```

Không ghi tên, MST, số tiền của khách vào biên bản.

## 7. Quay lui

Trong cửa sổ đã chốt (C7). Hệ cũ chỉ bị khóa, không bị xóa, nên dữ liệu trước `T_MO` còn nguyên.

### 7.1 Chặn hệ mới

1. Báo nhân viên ngừng nhập trên hệ mới.
2. Tắt timer `jobs:daily`, dừng `web` và `api` (Postgres vẫn chạy):

```bash
sudo systemctl disable --now dnl-jobs-daily.timer
```

```bash
docker compose -f <compose> stop web api
```

3. Sao lưu database (`runbook-staging.md` mục 9).

### 7.2 Mở lại hệ cũ (chủ dự án)

1. Bỏ đóng băng: bật lại bản triển khai, hoặc khôi phục `CH_PhanQuyen` theo bản chụp ở bước 2.
2. Cài lại trigger: trong trình soạn Apps Script chạy `caiDatTrigger` (`Setup.js`), rồi so với danh sách đã ghi ở T-1.
3. Zalo, WordPress, email (nếu đã chuyển): theo `s07-m3-ke-hoach.md` mục 2.4.
4. Báo nhân viên làm việc lại trên hệ cũ.

### 7.3 Xuất dữ liệu phát sinh trên hệ mới

Thay cho `export-since` (B3). `T_MO` là giờ ghi ở bước 11. File xuất ra **là dữ liệu thật**: thư mục quyền 700, xóa
sau khi nhập lại xong.

```bash
export T_MO='2027-01-01 20:00:00+07' C=<compose>
install -d -m 700 ~/xuat-quay-lui
q() { docker compose -f "$C" exec -T postgres psql -U dnl -d dnl_crm "$@" < /dev/null; }
for t in $(q -Atc "select table_schema||'.'||table_name from information_schema.columns where column_name='updated_at' and table_schema in ('crm','sales','ops','fin','sys') and table_name not in ('users','push_token','code_sequence') order by 1"); do
  q -c "copy (select * from $t where updated_at > '$T_MO' or created_at > '$T_MO') to stdout with (format csv, header)" > ~/xuat-quay-lui/$t.csv
done
q -c "copy (select code, username, ho_ten, status, created_at, updated_at, deleted_at from sys.users where updated_at > '$T_MO') to stdout with (format csv, header)" > ~/xuat-quay-lui/sys.users.csv
q -c "copy (select at, actor_name, action, entity, entity_id, before, after from sys.audit_log where at > '$T_MO' order by at) to stdout with (format csv, header)" > ~/xuat-quay-lui/sys.audit_log.csv
wc -l ~/xuat-quay-lui/*.csv
```

Đọc kết quả:

- File chỉ có dòng tiêu đề = không phát sinh.
- Dòng có `deleted_at` = đã xóa trên hệ mới.
- Dòng con bị xóa hẳn (ví dụ bước checklist) chỉ thấy trong `sys.audit_log.csv`.
- `users.updated_at` cũng đổi khi đăng nhập hoặc đổi mật khẩu: đối chiếu với nhật ký trước khi coi là sửa tài khoản.

### 7.4 Nhập lại vào hệ cũ

Nhập **tay**, theo thứ tự: khách và liên hệ → báo giá, hợp đồng, đơn → phiếu thu chi → công việc, báo cáo. Hệ cũ cấp mã
riêng, có thể **khác mã** đã cấp trên hệ mới: lập bảng đối chiếu mã cũ ↔ mã mới trong khi nhập, và sửa lại mọi chứng từ
đã gửi khách mang mã của hệ mới.

### 7.5 Trước lần chuyển sau

Không nạp lại lên database đã dùng (dòng tạo trên hệ mới làm `load` dừng vì trùng mã, và B2). Dựng database trắng.

## 8. Sau khi chuyển (T+1 đến T+90)

- Hằng ngày trong cửa sổ quay lui: log lỗi, log `jobs:daily`, bản sao lưu đêm, phản ánh của người dùng.
- Hết cửa sổ: xóa thư mục dữ liệu thật ở `E:\Home_PC\dnl-data\raw\` và `/data` trên máy chủ.
- Giữ Sheet cũ **chỉ đọc 90 ngày** (kế hoạch P8). Không xóa Drive: hệ mới vẫn trỏ link vào đó.
- Xoay các bí mật từng nằm trong hệ cũ (khóa website, Zalo), mật khẩu admin mặc định nếu còn (D10).
