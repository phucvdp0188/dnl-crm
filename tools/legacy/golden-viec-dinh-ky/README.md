# Harness golden: việc định kỳ, Bảng việc, báo cáo thuế (bộ A)

Chạy **mã cũ nguyên văn** trong `node:vm` trên dữ liệu bịa nhỏ, ghi kết quả thành vector JSONL. Mã cũ ở `E:\Home_PC\DNL_CRM_v1`
chỉ được **đọc**; không có gì gọi Google, không cần mạng.

```powershell
node tools/legacy/golden-viec-dinh-ky/sinh.mjs
```

Biến môi trường: `LEGACY_DIR` (mặc định `E:/Home_PC/DNL_CRM_v1`). `TZ` mặc định `Asia/Ho_Chi_Minh`. Chạy lại cho file giống hệt.

| File | Nội dung |
| --- | --- |
| `nguon.mjs` | Danh sách file nguồn được nạp |
| `moi-truong.mjs` | Dùng lại `golden-cong-no/moi-truong.mjs`, nạp lại `Auth.js` để quyền và phạm vi là **thật**, đặt sẵn cờ `*_SETUP` |
| `bo-a/*.mjs` | Kịch bản theo nhóm G1–G23 của `docs/golden-test-viec-dinh-ky.md` |
| `sinh.mjs` | Ghi `docs/input/golden/viec-dinh-ky/a-*.jsonl`; lỗi không phải `Error` nghiệp vụ thì dừng |

Test đối chiếu: `packages/domain/src/viec-dinh-ky.golden.test.ts` (chỉ đọc JSONL). Khác hệ cũ có chủ đích:
`docs/input/golden/viec-dinh-ky/khac-co-chu-dich.md`.

## Hook `typeof X === 'function'`

Mã cũ gọi nhiều hàm theo kiểu "có thì gọi". Thiếu file thì hành vi đổi mà **không báo lỗi**, nên khi sửa `nguon.mjs` phải xem lại
bảng này.

| Hook | File định nghĩa | Trong harness |
| --- | --- | --- |
| `bv_cfg_`, `bv_checklistFor_`, `bv_kpi_`, `bv_needReview_`, `bv_onStatus_`, `bv_skipTpl_`, `pm_*` | `BangViec.js` | thật |
| `bs_noTpl_` | `Bosung.js` | thật |
| `ct_ruleOk_`, `ct_rules_`, `ct_typesFor_` | `Manage.js` | thật |
| `tk_eom_`, `tk_parse_` | `TaxData.js` | thật |
| `ch_onQuote_` | `Leads.js` | thật (không đi tới trong bộ A) |
| `cv_assertUnlocked_`, `tb_push_`, `mnb_send_` | `Workflow.js` | thật |
| `wf_onTaskDone_` | `Workflow.js` | stub, chỉ ghi nhận lời gọi (luồng liên phòng ban ngoài phạm vi) |
| `da_onTaskAdd_` | `Projects.js` | không nạp (dự án ngoài phạm vi) |
| `zlnv_onPush_`, `zlnv_selfAssign_` | `ZaloNV.js` | không nạp (Zalo ngoài phạm vi) |

## Giới hạn

- Cấu hình thật `BangViec_CauHinh` chưa được xuất khỏi Sheet: vector dùng cấu hình mặc định và vài cấu hình tự bịa.
- Golden spec nhắc `ThangApDung`, `KyLui`; mã cũ không có hai trường này nên không có vector.
- Mã cũ đọc cả dữ liệu đã chuyển lưu trữ (`*_LT`) ở một số chỗ; bộ A không mô phỏng lưu trữ.
