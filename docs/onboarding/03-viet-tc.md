# 03 — Hướng dẫn manual tester viết TC để auto

> **Đọc trước:** repo này **không** có cách chạy TC trực tiếp từ câu chữ của Step. Quy trình là: tester viết TC **cụ thể** → AI (câu chat `Làm màn <màn> của dự án <dự án>`) sinh script từ TC → script chạy **không cần AI** (Playwright). Viết TC càng cụ thể thì AI càng ít phải hỏi lại và script càng ít sai. Phần "action" ở [02-danh-muc-action.md](02-danh-muc-action.md) là bộ thao tác AI dùng lại khi sinh script: tester dùng nó để biết **câu nào sẽ được auto gọn**, không cần gọi tên action trong TC.

## 1. Luồng 1 màn (tester làm gì ở đâu)

```
Excel TC ─► TC .md ─► phân loại + "TC cần sửa" ─► kho element ─► kế hoạch ─► script ─► chạy + report ─► ghi kết quả ─► log bug ─► verify bug
```

Chat `Làm màn <màn> của dự án <dự án>` trong Claude Code: AI làm liền cả chuỗi và chỉ dừng ở chỗ cần bạn: bảng "TC cần sửa", xem báo cáo chạy test, và việc không hoàn tác được (ghi lên Sheet của khách, gửi Backlog). Chi tiết: README mục "Flow chạy auto". Việc của bạn:

| Lúc nào | Bạn làm |
|---|---|
| Trước khi chạy | Bỏ Excel vào `testcases/`, điền `.env`, bỏ spec màn (nếu có) vào `knowledge/spec/` |
| AI đưa bảng **"TC cần sửa"** | Sửa TC **1 lượt** trong file TC .md (hoặc chọn phương án AI đề xuất) → AI rà lại 1 lần → "OK" |
| AI ghi tên element mới, kế hoạch, bảng ghép bước vào file (không dừng chờ OK) | Mở xem sau nếu muốn; thấy sai thì chat `Chỗ này chưa đúng: <chỗ nào>` |
| Có report | Mở report xem; TC Fail → AI phân loại: sửa script / TC khác app / nghi bug |
| Nghi bug | Duyệt file bug → tự bấm **Add** trên Backlog |

## 2. Một TC "auto được" gồm gì

Mỗi TC trong file TC .md (`projects/<dự án>/testcases/<màn>/*.md`) có các cột: `TC ID · Category · Sub-Category · Objective · Test Data · Pre-Condition · Test Steps · Expected · Priority · Auto/Manual · Reason`. Bạn viết 5 cột đầu + Steps/Expected; 3 cột cuối AI điền khi phân loại.

### Mẫu TC tốt (dựa trên MB01-009 của dự án mẫu `demo-members`, viết cụ thể hơn bản gốc)

| Cột | Nội dung |
|---|---|
| Objective | Verify that a new password shorter than 8 characters shows an error |
| Test Data | `New password: Abc1234 (7 characters)` |
| Pre-Condition | The user has logged in as Admin and is on the Change password screen {Domain}/password |
| Steps | 1. Enter the current password<br>2. Enter a 7-character new password in [New password] and [Confirm new password]<br>3. Click [Update] |
| Expected | The error "New password must be at least 8 characters" is displayed |

### 6 quy tắc viết

1. **Expected phải kiểm được**: ghi đúng câu thông báo / giá trị / trạng thái (enabled-disabled, có/không hiện). Không viết "displayed correctly", "works correctly", "data shown correctly": AI sẽ đưa vào bảng "TC cần sửa".
2. **Pre-Condition nói rõ data**: cần mấy bản ghi, trạng thái nào ("There are more than 10 records": không phải "There is data").
3. **Test Data có giá trị cụ thể** (kèm độ dài khi kiểm giới hạn: "21 characters"). Không viết "valid data" / "invalid data". Mật khẩu thật **không** ghi vào TC: viết "the password of the account (from .env)".
4. **Tên element = đúng nhãn trên màn hình**, ghi cả tiếng Nhật và Anh: `[変更/Change] button`. Dùng ngoặc `[ ]` cho nút / ô nhập.
5. **Mỗi step 1 thao tác**, đánh số. Bấm menu 3 chấm rồi mới thấy 削除 thì ghi cả 2 step.
6. **Objective khớp Steps + Expected**; mỗi TC kiểm **1 điều**.

### Những loại TC nên để MANUAL (AI sẽ tự phân loại, bạn nên biết trước)

So sánh với file design / "UI/UX match the design"; "Refer HERE" (chỉ trỏ tài liệu); nhận email / SMS / job chạy ngầm; CAPTCHA; nhập chuỗi giống tấn công (SQL…) vào môi trường có WAF; cần data có sẵn mà không tạo/dọn được. Quy tắc đầy đủ do AI tra trên MCP `auto-agent`.

## 3. Câu Step nào ra script gọn (liên hệ với danh mục action)

Bảng dưới là **cách diễn đạt trong TC ↔ action AI sẽ gọi**. Tên action chính xác & tham số xem [02-danh-muc-action.md](02-danh-muc-action.md); bảng chỉ để định hướng, dự án nào có action riêng thì nằm ở mục của dự án đó.

| Trong TC bạn viết | Script dùng |
|---|---|
| "Reach to [màn] screen" / "Go to URL {Domain}/…" | action mở màn của dự án (vd. `openChangePassword`, `openScreen`) hoặc `page.goto` |
| "Search by keyword …" / "Check search result has / has no data" | `searchCategory`/`searchTag` của dự án · `verifySearchOutcome` (kết quả có hoặc "không có data") |
| "Wait for the list to be loaded" (không cần ghi: AI tự thêm) | `waitForListSettled` |
| "Sort by [cột] ascending/descending" | `expectSorted` (kiểm dữ liệu thật đã sort) |
| "Create a [data]" (Pre-Condition cần data) | `createCategory`/`createTag`… + dọn data sau TC (`useSharedData`, `onCleanup`) |
| TC chưa chốt Expected / chờ FE | `pendingTC('<lý do>')` → report: Pending |
| Điều kiện để chạy không có trên môi trường | `skipWithEvidence('<lý do>')`: skip luôn kèm ảnh bằng chứng |
| Data test nhiều giá trị / theo từng TC | file `testdata/<màn>/<page>.json`, đọc bằng `testData`: **tester sửa data ở file này, không sửa code** |

## 4. Data test — tester tự sửa ở đâu

`projects/<dự án>/testdata/<màn>/<page>.json`, mỗi mục = 1 mã TC:

```json
{
  "shared": { "memberName": "MB-SHARED-{stamp}" },
  "MB02-009": { "name": "MB009-{stamp}", "email": "mb009-{stampCompact}@example.test" }
}
```

(Mẫu thật: `projects/demo-members/testdata/mb02-member-management/mb02-member-management.json`.)

`{stamp}` = ngày-giờ chạy (tên data không trùng giữa các lượt). Quy tắc đầy đủ do AI tra trên MCP `auto-agent`. **Không bao giờ** đụng dòng có sẵn / dòng đầu tiên trên môi trường: chỉ data của chính TC (tên chứa mã TC + ngày giờ).

## 5. Đọc report

Mỗi TC trong report có: **Pre-Condition · Steps · Expected · Evidence (ảnh)**. TC Fail:

| Loại | Nghĩa | Ai xử lý |
|---|---|---|
| Fail do script (không tìm thấy element, chờ chưa đủ) | Lỗi auto | AI Healer sửa cách tìm / cách chờ (tối đa 2 lần / TC) |
| Fail do TC khác app | Expected trong TC ≠ app | Tester + BA quyết: sửa TC hay là bug |
| Nghi bug app | App sai so với TC/spec | `/log-bug` → file bug → tester duyệt → tự bấm Add |
| Blocked | Môi trường chặn (403) / Pre-Condition không có | Chạy lại riêng TC đó, không phải bug |

AI **không** sửa Expected, data hay Steps để TC pass.
