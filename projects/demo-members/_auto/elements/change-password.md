# Kho element — ChangePassword

| Trường | Nội dung |
|---|---|
| Dự án | DEMO-MEMBERS ([project.md](../project.md)) |
| Page | Change password / Đổi mật khẩu |
| Mã page | ChangePassword |
| Sheet TC | MB01 — Login and password (TC 007–013) |
| URL path | /password |
| Phiên bản app | chưa quan sát (trang không có chân trang ghi phiên bản) |
| Ngày chụp | 2026-10-18 |
| Role được phép xem | admin |
| Nguồn snapshot | `snapshots/20261018-2130/change-password.aria.yaml` (+ `.network.json`) |
| API khi tải trang | chưa quan sát |

## B. Bảng element

| Mã | Khu vực | Tên nghiệp vụ (gốc) | Tên nghiệp vụ (VI) | Role | Locator chính | Locator dự phòng | Trạng thái (theo role) | API khi thao tác | Ghi chú | Tên code |
|---|---|---|---|---|---|---|---|---|---|---|
| ChangePassword-01 | Form | Change password | Tiêu đề màn | heading | `page.getByRole('heading', { name: 'Change password' })` | — | admin: hiện | chưa quan sát | — | `heading` |
| ChangePassword-02 | Form | Current password | Ô Current password | textbox | `page.getByRole('textbox', { name: 'Current password' })` | — | admin: hiện, ô trống | chưa quan sát | — | `currentPasswordInput` |
| ChangePassword-03 | Form | New password | Ô New password | textbox | `page.getByRole('textbox', { name: 'New password', exact: true })` | — | admin: hiện, ô trống | chưa quan sát | — | `newPasswordInput` |
| ChangePassword-04 | Form | Confirm new password | Ô Confirm new password | textbox | `page.getByRole('textbox', { name: 'Confirm new password' })` | — | admin: hiện, ô trống | chưa quan sát | — | `confirmPasswordInput` |
| ChangePassword-05 | Form | Update | Nút Update | button | `page.getByRole('button', { name: 'Update' })` | — | admin: hiện, bật | chưa quan sát | — | `updateButton` |
| ChangePassword-06 | Form [empty-submit] | (câu lỗi) | Câu báo lỗi (nhiều dòng) | alert | `page.getByRole('alert')` | — | admin: hiện sau khi bấm Update (có thể nhiều dòng) | chưa quan sát | (riêng màn) cùng locator ở màn khác nhưng là câu báo riêng của màn này | `errorAlert` |
| ChangePassword-07 | Thông báo | (thành công) | Thông báo Password updated | status | `page.getByRole('status')` | — | admin: hiện sau khi đổi thành công | chưa quan sát | (riêng màn) cùng locator ở màn khác nhưng là câu báo riêng của màn này | `successMessage` |

## C. Element thiếu accessible name (đề xuất cho dev)

| Mã | Element | Hiện trạng | Đề xuất | Locator sau khi sửa |
|---|---|---|---|---|
| — | Mọi nút / ô đều có tên | — | — | — |

## D. Lịch sử thay đổi

| Ngày | Phiên bản app | Thay đổi |
|---|---|---|
| 2026-10-18 | chưa quan sát | Tạo kho từ ảnh chụp 20261018-2130 (tự duyệt theo /uat sau khi verify) |
| 2026-10-18 | chưa quan sát | Verify trên site: các dòng KHÔNG THẤY / NHIỀU / DANH SÁCH đều do trạng thái (chỉ hiện sau khi tạo, từ trang 2, hoặc nhiều dòng báo lỗi) — đúng thiết kế, không phải locator sai. Tester duyệt (tự duyệt theo /uat) |
