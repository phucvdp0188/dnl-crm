# Đối chiếu mã hệ cũ 3.16.30 với 3.16.26

Phiên S94 (2026-12-25). So `E:\Home_PC\DNL_CRM_v1` (3.16.26, bản hệ mới đã port) với `E:\Home_PC\DNL_CRM_v1_moi`
(3.16.30, xuất ngày 2026-12-25). Cả hai chỉ đọc. Kết luận rút từ **đọc mã**: không chạy mã cũ, không chạy ETL, không mở
dữ liệu. Số dòng phía repo tính tại `origin/main` `0c624dd`.

## 1. Kết luận

1. **Công thức tiền và điểm không đổi.** 46 trong 57 file giống hệt (bỏ qua kiểu xuống dòng), gồm `Billing.js`, `Finance.js`,
   `Manage.js`, `Kpi.js`, `Workflow.js`, `BangViec.js`, `Bosung.js`, `Tasks.js`, `Db.js`, `TaxData.js`. 11 file khác
   nhau không sửa công thức nào đã port (hoa hồng, công nợ, thu chi, lãi lỗ, đề xuất, KPI, tính đơn hàng). Có thể coi
   phần "chưa đối chiếu với 3.16.28/29" của các công thức này là **đã đối chiếu**.
2. Phần mới chủ yếu là **Zalo** (kịch bản giữ kết nối, văn bản mới, nút trả lời cho đối tác, menu 06), **ZNS** (ngân
   sách, chiến dịch, menu 07), **giao diện Tổng quan và Báo cáo kinh doanh**, và **hộ kinh doanh trên hợp đồng**.
3. **Ba chỗ phải sửa trước khi chuyển hẳn** (đều nhỏ):
   - ETL: hai mã quyền mới `ZNS_CD`, `ZNS_DUYET` làm `verify` FAIL.
   - ETL và enum: 6 trạng thái giới thiệu đối tác mới bị chuyển thành trống.
   - Mẫu hợp đồng chuyển sang có biến mới, hệ mới **bỏ mất điều khoản 10.3** người thành lập.
4. Ba việc cần chủ dự án quyết: đoạn "Xét rằng" cho hộ kinh doanh, giữ dữ liệu từ chối nhận tin ZNS, các tính năng
   3.16.27 chưa có phiên nào trong kế hoạch.

Giới hạn: bản xuất là mã nguồn; chưa kiểm app đang chạy có đúng bản này, và chưa đối chiếu **dữ liệu cài đặt** trong
Sheet (đơn giá, ngưỡng, mẫu văn bản đã sửa tay).

## 2. Khác biệt theo file và hàm

Loại: **T** công thức tiền/điểm, **Q** quy tắc nghiệp vụ đã port, **M** màn hình/tính năng mới, **D** cột/tab dữ liệu.

| File | Hàm / chỗ đổi | Nội dung | Loại |
|---|---|---|---|
| `Config.js` | `APP_VERSION` | 3.16.26 → 3.16.30 | – |
| | `E.TT_GTD` | 4 → 10 trạng thái giới thiệu đối tác | D, Q |
| | `SCHEMA` cột mới | `KhachHang.ZNS_TuChoi`; `LienHe.ZaloNhanVB`; `GioiThieuDT.LoaiGT`, `NhacLan`, `NhacLuc`, `Serial` | D |
| | `SCHEMA` tab mới | `CH_KichBan`, `KB_Gui`, `VanBanMoi`, `ZNS_Mau`, `ZNS_Gui`, `ZNS_ChienDich` | D |
| | `PERMISSIONS`, `ACCESS` | thêm `ZNS_CD`, `ZNS_DUYET` (mặc định chỉ Quản lý) | D, Q |
| | nhãn `TenDNDuKien` | ghi thêm "/ hộ kinh doanh" | M |
| `Api.js` | `BUILD_REQ`, `API_READONLY`, `api_dispatch_` | đăng ký hai module mới và hành động của chúng | M |
| `Business.js` | `dash_…` thêm `d2`, hàm mới `dash2_` | số liệu cho Tổng quan mới: chuỗi 12 tháng doanh thu / tiền thu, hành trình bán hàng, báo cáo theo bước, thông báo gần đây. Không đổi số cũ | M |
| `Sales.js` | `hh_pay` (chi hoa hồng) | sau khi chi, báo người giới thiệu qua Zalo. Số tiền không đổi | M |
| | `salesDash` | thêm lọc theo nhân viên | M |
| | hàm mới `sale_dash2_` | cùng kỳ năm trước, doanh thu → lợi nhuận, phễu cơ hội, tỷ lệ chốt theo nguồn, tuổi nợ (mốc 30/60/90 tính từ ngày giao, không có thì ngày đăng ký), tình trạng gia hạn, doanh số nhân viên, top khách đã thu / còn nợ | M |
| | `gtd_send_` | gửi Zalo OA chuyển sang sau khi lưu lượt giới thiệu (`zlkb_afterGtd_`), tin có nút trả lời | Q, M |
| `Docs.js` | `doc1629_ensure_`, `KH_DK_TL_DN`, `KH_DK_TL_HKD` | điều khoản 10.3 tách hai dòng doanh nghiệp / hộ kinh doanh; **sửa luôn mẫu đang lưu** nếu còn nguyên văn | Q, D |
| | `HD_XR_NHOM` | thêm hai đoạn "Xét rằng" cho hộ kinh doanh, đặt trước đoạn `thành lập` | Q |
| | hàm điền biến khách | tên dự kiến bắt đầu "Hộ kinh doanh/HKD…" → biến `TenHKDDuKien`, còn lại `TenDNDuKienDN`; khối Bên A đổi nhãn theo đó | Q |
| `Zalo.js` | nhịp đồng bộ 10 phút | gọi thêm `zlkb_tick_`, `zns_tick_` | M |
| `ZaloKH.js` | `ZLKH_LOAI` | thêm loại tin `vanBan` | M |
| | `zlkh_notify_` | ZNS đi qua `zns_auto_` (ngân sách, giới hạn) thay vì gửi thẳng | Q |
| | `zlkh_keepAlive_` | ưu tiên kịch bản ngày 5/6/7; có kịch bản thì gửi cả khi khách không còn việc chờ | Q |
| | xử lý tin đến | nhận nút trả lời nhanh (`zlkb_onMsg_`); tin bấm nút của đối tác không sinh thông báo trả lời | Q, M |
| `ZaloKB.js` (mới) | `zlkb_*` | kịch bản giữ kết nối (8 mẫu), văn bản mới, nút đối tác, nhắc đối tác, gửi đối chiếu đối tác, **khách sắp mất Zalo** | M, D |
| `ZaloZNS.js` (mới) | `zns_*` | **ngân sách, quy tắc, mẫu, chiến dịch ZNS** | M, D |
| `AppCore.html` | màn Tổng quan | dùng giao diện mới khi có `d2`; vá lỗi khi khối không tồn tại | M |
| `AppSales.html` | `CRM_DASH2`, route `sales` | Tổng quan mới; "Tổng quan bán hàng" thành "Báo cáo kinh doanh" (kỳ, nhân viên, In, Excel); nút gửi đối chiếu cho đối tác | M |
| `AppWorkflow.html` | `CRM_ZALO_KB`, `CRM_ZNS_CFG`, route `zalo-kh`, `zns` | cài đặt kịch bản / văn bản / đối tác / ZNS; hai menu 06, 07; ô "khách từ chối tin quảng bá" | M |
| `Ux.js` | `HELP_NEWS_DEF` | ghi chú phát hành 3.16.27–30 | M |

## 3. Ảnh hưởng tới hệ mới

Chặn chuyển hẳn xét theo phạm vi ở [ke-hoach-bo-sung-36-menu.md](ke-hoach-bo-sung-36-menu.md) (menu 06, 07, 11 làm sau).

| # | Khác biệt | Chỗ trong repo | Ảnh hưởng | Chặn? |
|---|---|---|---|---|
| A1 | Hai mã quyền `ZNS_CD`, `ZNS_DUYET`. `zns_ensure_` tự ghi vào `CH_PhanQuyen`, nên file export thật chắc chắn có. ETL ghi issue mức `loi` (`ma_quyen_la`) và `verify` FAIL mục `issue_muc_loi` | `tools/migrate/src/lenh/transform.ts:412`, `tools/migrate/src/lenh/verify.ts:1354` | **Cao** (dễ sửa: ETL nhận biết và bỏ qua hai mã này ở mức thông tin, hoặc thêm vào danh mục quyền cùng K35) | **Có** |
| A2 | 6 trạng thái mới: `Đối tác đã nhận`, `Cần bổ sung hồ sơ`, `Đã gửi báo giá`, `Đã bàn giao`, `Vướng mắc`, `Không nhận được`. ETL để trống (`enum_la`), mất trạng thái; API, web không chọn được | `packages/domain/src/enum-nghiep-vu.ts:225`, `tools/migrate/src/mapping/quy-tac.ts:191`, `apps/api/drizzle/0030_doi_tac_hoa_hong.sql:86` (CHECK), `apps/api/src/doi-tac/gioi-thieu-dt.service.ts:18`, `packages/contracts/openapi/openapi.yaml:10883`, `:25969`, `:26003` | **Cao** với menu 28 (domain + migration + contracts; web lấy nhãn từ enum) | **Có** nếu công ty đã dùng trạng thái mới trước ngày chuyển |
| A3 | Mẫu hợp đồng đã bị `doc1629_ensure_` sửa thành `?{{TenDNDuKienDN}}` và `?{{TenHKDDuKien}}`. ETL chép nguyên nội dung; hệ mới chỉ biết `TenDNDuKien`, biến lạ coi là trống nên **cả hai dòng điều khoản 10.3 bị bỏ khỏi hợp đồng, không báo lỗi** | `tools/migrate/src/mapping/spec.ts:996`, `apps/api/src/sales/van-ban-du-lieu.ts:294`, `packages/domain/src/mau-van-ban.ts:204` | **Cao** (văn bản pháp lý) | **Có** |
| A4 | Khối Bên A của cá nhân lập hộ kinh doanh vẫn ghi "Doanh nghiệp dự kiến thành lập" | `packages/domain/src/mau-van-ban.ts:325`; nhãn web `apps/web/src/features/customers/form.tsx:77`, `apps/web/src/features/quotes/form.tsx:259` | Vừa. Sửa cùng A3 | Nên sửa cùng A3 |
| A5 | "Xét rằng": dịch vụ "thành lập hộ kinh doanh" đang rơi vào đoạn thành lập **doanh nghiệp**, dẫn Luật Doanh nghiệp (3.16.26 cũng vậy) | `packages/domain/src/van-ban-bien.ts:111` | Vừa. Tạm tránh được bằng cách ghi đoạn riêng trên dịch vụ (`hd_xet_rang`) | Chủ dự án quyết |
| A6 | Cột `KhachHang.ZNS_TuChoi` (khách từ chối tin quảng bá) không được chuyển; `extract` chỉ ghi `cot_them` | `tools/migrate/src/lenh/extract.ts:128`, `tools/migrate/src/mapping/spec.ts:118` | Vừa: mất ghi nhận từ chối, K35 cần | Không, nhưng phải giữ file export; chủ dự án quyết chuyển luôn hay để K35 |
| A7 | `LienHe.ZaloNhanVB`; `GioiThieuDT.LoaiGT`, `NhacLan`, `NhacLuc`, `Serial` không được chuyển | `tools/migrate/src/mapping/spec.ts:92`, `:1494` | Thấp. `Serial` là kết quả bàn giao; nội dung tương tự có trong `GhiChuDT` (được chuyển) | Không |
| A8 | `anonymize` giữ nguyên cột không có quy tắc, nên các cột mới đi vào bộ "ẩn danh" không đổi; `Serial` là chữ tự do đối tác gửi | `tools/migrate/src/lenh/anonymize.ts:869` | Thấp nhưng là dữ liệu thật lọt vào staging. Sửa cùng A2 (bỏ cột lạ hoặc che) | Trước lần ẩn danh dữ liệu thật kế tiếp |
| A9 | 6 tab mới không được đọc và **không có cảnh báo nào** (kịch bản, nhật ký nút bấm, văn bản mới, mẫu / nhật ký / chiến dịch ZNS) | `tools/migrate/src/lenh/extract.ts:53` | Thấp: hệ mới chưa có chỗ chứa. `ZNS_Gui` là lịch sử chi phí | Không; giữ file export để K34–K36 nạp |
| A10 | ZNS ở hệ cũ nay có ngân sách, trần ngày, giờ 08–20, tối đa 4 tin/khách/tháng. Hệ mới gửi ZNS dự phòng **không có giới hạn chi phí** nào | `packages/domain/src/kenh-gui.ts:562`, `apps/api/src/tich-hop/gui-khach/sua-cau-hinh.ts:88` | Vừa (tiền). ETL không chuyển `ZaloZNS_Template` nên mặc định không gửi | Không, **với điều kiện không cấu hình mẫu ZNS** trên hệ mới trước K35 |
| A11 | Giữ kết nối: hệ cũ gửi kịch bản ngày 5/6/7 kể cả khi không còn việc chờ; hệ mới bỏ qua doanh nghiệp không có việc, và tắt mặc định | `packages/domain/src/kenh-gui.ts:735` | Vừa: khách dễ hết cửa sổ Zalo hơn hệ cũ | Không (lát h quyết có bật hay không) |
| A12 | Gửi giới thiệu qua Zalo có nút, đối tác tự cập nhật trạng thái, nhắc đối tác | `apps/api/src/doi-tac/gioi-thieu-dt.service.ts:137` (chỉ "Ghi nhận") | Vừa: thao tác phải làm tay | Không |
| A13 | Gửi đối chiếu công nợ cho đối tác (email + Zalo); báo hoa hồng đã chuyển qua Zalo | chưa có trong `apps/api/src/doi-tac` | Thấp: làm tay (in, gửi) | Không |
| A14 | Tổng quan mới (hành trình, 12 tháng, thông báo gần đây) | `apps/web/src/features/dashboard` | Thấp: trình bày, số chính không đổi | Không |
| A15 | Báo cáo kinh doanh: cùng kỳ, phễu, tỷ lệ chốt, tuổi nợ, top khách, lọc nhân viên | `apps/api/src/sales/ban-hang.service.ts:30` (chỉ `ky`, `tu`, `den`) | Thấp đến vừa (menu 11, làm sau) | Không |

Ghi chú khi port A15: vòng tròn "đã thu" của hệ cũ so với doanh thu nhân 1,08 (giả định VAT 8%); đừng chép.

## 4. Menu 06 – Khách sắp mất Zalo (K34)

Nguồn: `ZaloKB.js:zlkb_sapDong_`, `zlkb_tick_`; `AppWorkflow.html` route `zalo-kh`.

**Trạng thái (2026-12-28):** đã làm. K34a (S110, PR 174): domain, API, thông báo. K34b (S121): màn web `/zalo-expiring`.
Phần dưới là khảo sát trước khi làm.

**Quyền:** `TD_GUI`; không cho tài khoản khách hàng.

**Danh sách:** khách `Đang hợp tác` trong phạm vi người xem; vai trò Nhân viên chỉ thấy khách mình phụ trách. Duyệt
từng người liên hệ có Zalo. Lấy vào khi **một** trong ba:

- cửa sổ còn mở và còn ≤ 48 giờ;
- cửa sổ đã đóng, nhưng lần nhắn OA gần nhất trong 14 ngày;
- đang `Ưu tiên email`.

Một dòng cho mỗi cặp (người liên hệ, doanh nghiệp). Sắp xếp: còn mở trước, rồi giờ còn lại tăng dần. Cột: doanh
nghiệp, người liên hệ và vai trò, nhắn OA gần nhất, thời gian còn (hoặc "Đã đóng"), số tin giữ kết nối chưa phản hồi,
NV phụ trách. Đầu trang đếm số sắp đóng và đã đóng. Nút: chép lời nhắn soạn sẵn (gọi theo vai trò, tên OA, tên viết
tắt công ty), gọi điện, mở `zalo.me`. **Không gửi tin từ màn này.**

**Thông báo:** mỗi ngày một lần trong khung 09:00–12:00, mỗi NV phụ trách nhận số người liên hệ đã được nhắc ≥ 1 lần,
còn mở và còn ≤ 48 giờ.

**Hệ mới đã có:** `cua_so_zalo` (`packages/domain/src/kenh-gui.ts:64`), các cột `zalo_tuong_tac_cuoi`, `zalo_khong_ph`,
`zalo_uu_tien_email` (`apps/api/src/db/schema/crm.ts:42`), giữ kết nối (S43), màn hộp chưa liên kết. **Còn thiếu:** quy
tắc lọc (domain), một API đọc, màn web, bước thông báo.

**Chia phiên:** K34a (domain + API + bước job; không migration) và K34b (web). Mỗi phiên nhỏ.

**Cần chốt:** kế hoạch ghi điều kiện nghiệm thu "một người thuộc hai DN chỉ một dòng", nhưng hệ cũ hiện **hai dòng**.
Đề xuất: một dòng mỗi người, liệt kê các doanh nghiệp trong dòng đó.

## 5. Menu 07 – Chiến dịch ZNS (K35)

Nguồn: `ZaloZNS.js`; `AppWorkflow.html` route `zns` và `CRM_ZNS_CFG`; `ZaloKH.js:zlkh_notify_`.

**Quyền:** tạo, dừng, tiếp tục, xóa, gửi thử: `ZNS_CD`; duyệt / từ chối: `ZNS_DUYET`; Admin làm được cả hai. Người tạo
không tự duyệt (trừ Admin). Cài đặt ngân sách và mẫu: `CAIDAT`.

**Cài đặt (giá trị mặc định):** ngân sách tháng 1.000.000 đ, trong đó tự động 300.000, chiến dịch 700.000; trần ngày
100.000; cảnh báo 80% (báo Admin, Quản lý, một lần mỗi mức mỗi tháng); tin gấp vượt ngân sách tự động: không; tối đa
4 ZNS/khách/tháng; không trùng mẫu trong 3 ngày; chỉ gửi 08:00–20:00. Mỗi loại tin khách chọn một mẫu và số tối đa
mỗi tháng.

**Mẫu ZNS:** đồng bộ từ Zalo (tag 1/2/3, đơn giá, tham số); sửa tay đơn giá thì đồng bộ không ghi đè; ghép tham số với
trường CRM (tên DN, mã, MST, tên người liên hệ, nội dung, link, ngày, số tiền, hạn, mã hồ sơ). Mẫu tag 3 chỉ dùng cho
chiến dịch.

**Kiểm trước mỗi tin (`zns_allow_`):** giờ gửi → mẫu chỉ-chiến-dịch → ngân sách tháng, phần (tự động / chiến dịch),
trần ngày → số tin của khách trong tháng → trùng mẫu. Chỉ tin gửi thành công mới tính tiền.

**Chiến dịch:**

- Trạng thái: `Nháp → Chờ duyệt → Đã duyệt → Đang gửi → Xong`; nhánh `Từ chối` (sửa lại được), `Dừng` (tiếp tục được).
  Chỉ sửa, xóa khi `Nháp` hoặc `Từ chối`.
- Bộ lọc: trạng thái khách (mặc định `Đang hợp tác`), có dịch vụ kế toán, loại khách, NV phụ trách, có MST; loại trừ
  khách từ chối (`ZNS_TuChoi`), đã nhận ZNS chiến dịch trong N ngày (mặc định 30), còn nợ phí quá hạn.
- Số nhận: người liên hệ chính, không có thì SĐT của khách; không có số hợp lệ thì loại.
- Tùy chọn: khách còn mở cửa sổ OA nhận tin OA miễn phí thay ZNS (bắt buộc nhập nội dung).
- Xem trước: số khớp / không SĐT / bị loại / OA / ZNS, chi phí ước tính, ngân sách còn, hạn mức Zalo; tham số còn
  trống thì không lưu được.
- Duyệt: tính lại danh sách, kiểm ngân sách chiến dịch, **chốt danh sách** tại thời điểm duyệt.
- Lịch: gửi ngay, hẹn giờ, chia đợt (N tin/ngày). Nhịp 10 phút, tối đa 60 tin mỗi nhịp; chạm ngân sách / trần / giờ
  thì tạm dừng và ghi lý do.
- Báo cáo: đã gửi, thành công, lỗi, chi phí, số khách phản hồi Zalo trong 7 ngày, số khách có đơn trong 30 ngày, chi
  phí mỗi đơn; một dòng riêng cho ZNS tự động của tháng.

**Đừng chép từ hệ cũ:**

1. Danh sách đã chốt không được kiểm lại lúc gửi: khách từ chối sau khi duyệt vẫn nhận. Hệ mới phải kiểm lại (điều
   kiện nghiệm thu K35).
2. Tin OA miễn phí được ghi như tin thành công, nên **tính vào giới hạn 4 ZNS/khách/tháng**.
3. Lúc duyệt chỉ kiểm phần ngân sách chiến dịch, không kiểm tổng tháng.
4. Tin lỗi không gửi lại và không báo người tạo.

**Hệ mới đã có:** kênh `zns` trong hàng đợi tin đi, client Zalo giả / thật, ZNS dự phòng theo một mẫu duy nhất (Q14),
cửa sổ Zalo. **Chia phiên đề xuất:**

| Phiên | Phạm vi |
|---|---|
| K35a | domain (`zns_allow_`, bộ lọc, máy trạng thái, test) + migration (mẫu, nhật ký gửi, chiến dịch, `zns_tu_choi`) + ngân sách cho ZNS tự động + quyền `ZNS_CD`, `ZNS_DUYET` + ETL `ZNS_Gui`, `ZNS_TuChoi` |
| K35b | API mẫu, chiến dịch, duyệt, vòng gửi, báo cáo (chỉ kênh giả ở dev/test) |
| K35c | web: cài đặt ZNS, danh sách và form chiến dịch, ô từ chối trên hồ sơ khách |

**Cần chốt:** C17 (có làm chiến dịch quảng bá tốn phí không, ngân sách bao nhiêu); Q14 S7-M3 (ZNS chỉ dự phòng) phải
sửa nếu làm; mẫu Zalo được duyệt (V10).

## 6. Việc đề xuất

| Việc | Gồm | Khi nào |
|---|---|---|
| Sửa ETL và enum | A1, A2, A8 (và A6 nếu chốt chuyển) | trước lần diễn tập chuyển dữ liệu kế tiếp |
| Sửa văn bản hộ kinh doanh | A3, A4, A5: thêm biến `TenDNDuKienDN`, `TenHKDDuKien`, hai đoạn "Xét rằng", test | trước chuyển hẳn |
| Ghi vào runbook chuyển hẳn | A10 (không cấu hình mẫu ZNS), A11, A12, A13 | lát h |
| Lập phiên mới (chưa có mã K) | kịch bản giữ kết nối, văn bản mới, nút đối tác, gửi đối chiếu đối tác (3.16.27) | chủ dự án quyết; đề xuất làm sau chuyển hẳn |
