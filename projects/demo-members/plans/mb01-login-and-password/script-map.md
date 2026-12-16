# Bảng ghép bước TC → script — màn MB01 Login and password

Mỗi bước trong TC .md ghép với 1 đoạn script. Pre-Condition và Expected nằm ở `test.step` / `expect` của từng test (không tính vào bảng này, trừ 2 dòng bổ sung).
Script: `projects/demo-members/tests/mb01-login-and-password/mb01-login-and-password.spec.ts` · Thao tác dùng chung: `projects/demo-members/pages/members.ts` · Locator lấy từ kho element.

## Số liệu

| Loại ghép | Số bước | Tỉ lệ |
|---|---|---|
| element | 26 | 76.5% |
| quan sát | 5 | 14.7% |
| bổ sung | 2 | 5.9% |
| thao tác chung | 1 | 2.9% |
| phím | 0 | 0.0% |

## Chi tiết

| TC | Bước | Nội dung bước | Loại ghép | Ghi chú |
|---|---|---|---|---|
| MB01-001 | 1 | Enter the email and password | element |  |
| MB01-001 | 2 | Click [Sign in] | element |  |
| MB01-002 | 1 | Enter the email and password | element |  |
| MB01-002 | 2 | Click [Sign in] | element |  |
| MB01-003 | 1 | Leave [Email] empty | quan sát | chờ ô sẵn sàng, không thao tác |
| MB01-003 | 2 | Enter the password | element |  |
| MB01-003 | 3 | Click [Sign in] | element |  |
| MB01-004 | 1 | Enter the email | element |  |
| MB01-004 | 2 | Leave [Password] empty | quan sát | chờ ô sẵn sàng, không thao tác |
| MB01-004 | 3 | Click [Sign in] | element |  |
| MB01-005 | 1 | Enter the email and a wrong password | element |  |
| MB01-005 | 2 | Click [Sign in] | element |  |
| MB01-006 | 1 | Click [Logout] on the main menu | element |  |
| MB01-007 | 1 | Leave [Current password] empty | quan sát | chờ ô sẵn sàng, không thao tác |
| MB01-007 | 2 | Enter the new password in [New password] and [Confirm new password] | element |  |
| MB01-007 | 3 | Click [Update] | element |  |
| MB01-008 | 1 | Enter a wrong value in [Current password] | element |  |
| MB01-008 | 2 | Enter a valid new password in both new fields | element |  |
| MB01-008 | 3 | Click [Update] | element |  |
| MB01-009 | 1 | Enter the current password | element |  |
| MB01-009 | 2 | Enter a 7-character new password in both new fields | element |  |
| MB01-009 | 3 | Click [Update] | element |  |
| MB01-010 | 1 | Enter the current password | element |  |
| MB01-010 | 2 | Enter a valid new password | element |  |
| MB01-010 | 3 | Enter a different value in [Confirm new password] | element |  |
| MB01-010 | 4 | Click [Update] | element |  |
| MB01-011 | 1 | Enter the current password in [Current password] and in the new fields | thao tác chung | gộp bước 1 vào hàm điền 3 ô (submitPasswordForm) |
| MB01-011 | 2 | Click [Update] | quan sát | bấm [Update] đã nằm trong hàm ở bước 1; bước 2 chỉ chờ lỗi hiện |
| MB01-012 | 1 | Enter the current password | element |  |
| MB01-012 | 2 | Enter a valid new password in both new fields | element |  |
| MB01-012 | 3 | Click [Update] | element |  |
| MB01-013 | 1 | Open the screen | quan sát | chờ ô sẵn sàng, không thao tác |
| MB01-006 | Pre-Condition | Đăng nhập Admin bằng form (phiên riêng) | bổ sung | Pre-Condition cần phiên riêng vì đăng xuất không được ảnh hưởng TC khác |
| MB01-012 | Dọn data | Đổi lại mật khẩu cũ | bổ sung | Dọn data (plan): TC đổi mật khẩu thật |

## Chỗ app khác TC / cần chú ý

- MB01-012 đổi mật khẩu thật → dọn data đổi lại; nếu fail giữa chừng script vẫn thử đổi lại.
- MB01-013 dùng Expected đã sửa (tester OK) — Excel gốc vẫn giữ câu cũ "The screen works properly".

## Nhật ký duyệt

- 2026-10-18 21:55 · MB01 13 TC · tự duyệt theo /uat
