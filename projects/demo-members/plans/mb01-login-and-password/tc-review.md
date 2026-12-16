# Rà TC — MB01 Login and password

Spec: `spec/Member-management-spec.md` (mục Sign in, Change password) — khớp tên màn với sheet.

## 0. Việc chung

| # | Loại | Chỗ chưa rõ | Đề xuất |
|---|---|---|---|
| 0.1 | Chưa biết tạo / dọn data | MB01-012 đổi mật khẩu THẬT của tài khoản Admin dùng để đăng nhập auto (spec: "the password of the account really changes") | Sau TC, script đổi mật khẩu về giá trị cũ; nếu TC fail giữa chừng, báo rõ mật khẩu có thể đã đổi. Dựng như vậy đúng không? **Có / Không** |
| 0.2 | Pre-Condition | MB01-001, 002, 003, 004, 005 cần "chưa đăng nhập" trong khi lượt chạy dùng phiên đã đăng nhập sẵn | Script mở phiên trắng (không dùng phiên đã lưu) cho các TC này. Không cần tester làm gì |

## MB01 — Login and password

| TC | Loại | Chỗ chưa rõ (trích) | Đề xuất |
|---|---|---|---|
| MB01-013 | Expected chưa đủ cụ thể | "The screen works properly" | Đổi Expected: `The heading "Change password" and the fields [Current password], [New password], [Confirm new password] and the button [Update] are displayed` → thành AUTO. Hoặc giữ MANUAL |
| (thiếu TC) | Spec có, TC thiếu | Spec: lỗi "New password is required" — không TC nào kiểm | Thêm TC: bỏ trống [New password] → `The error "New password is required" is displayed` (tuỳ tester, có thể bỏ qua) |

## TC MANUAL (không auto)

| TC | Lý do |
|---|---|
| MB01-013 | UI – Expected "hoạt động bình thường" không nói đúng là gì (đổi Expected thì thành AUTO) |

## Nhật ký duyệt
- 2026-10-18 21:29 · MB01 (13 TC: AUTO 13) · tester OK: Có (đổi lại mật khẩu sau MB01-012), MB01-013 dùng Expected đề xuất, không thêm TC (tự duyệt theo /uat)
