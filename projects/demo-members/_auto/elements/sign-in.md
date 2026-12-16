# Kho element — SignIn

| Trường | Nội dung |
|---|---|
| Dự án | DEMO-MEMBERS ([project.md](../project.md)) |
| Page | Sign in / Đăng nhập |
| Mã page | SignIn |
| Sheet TC | MB01 — Login and password (TC 001–006) |
| URL path | /login |
| Phiên bản app | chưa quan sát (trang không có chân trang ghi phiên bản) |
| Ngày chụp | 2026-10-18 |
| Role được phép xem | chưa đăng nhập |
| Nguồn snapshot | `snapshots/20261018-2130/sign-in.aria.yaml` (+ `.network.json`) |
| API khi tải trang | chưa quan sát |

## B. Bảng element

| Mã | Khu vực | Tên nghiệp vụ (gốc) | Tên nghiệp vụ (VI) | Role | Locator chính | Locator dự phòng | Trạng thái (theo role) | API khi thao tác | Ghi chú | Tên code |
|---|---|---|---|---|---|---|---|---|---|---|
| SignIn-01 | Form | Sign in | Tiêu đề màn | heading | `page.getByRole('heading', { name: 'Sign in' })` | — | chưa đăng nhập: hiện | chưa quan sát | — | `heading` |
| SignIn-02 | Form | Email | Ô Email | textbox | `page.getByRole('textbox', { name: 'Email' })` | — | chưa đăng nhập: hiện, ô trống | chưa quan sát | (riêng màn) cùng locator ở màn khác nhưng là ô của màn này | `emailInput` |
| SignIn-03 | Form | Password | Ô Password | textbox | `page.getByRole('textbox', { name: 'Password' })` | — | chưa đăng nhập: hiện, ô trống | chưa quan sát | — | `passwordInput` |
| SignIn-04 | Form | Sign in | Nút Sign in | button | `page.getByRole('button', { name: 'Sign in' })` | — | chưa đăng nhập: hiện, bật | chưa quan sát | — | `signInButton` |
| SignIn-05 | Form [after-wrong-login] | (câu lỗi) | Câu báo lỗi đăng nhập / bắt buộc nhập | alert | `page.getByRole('alert')` | — | chưa đăng nhập: hiện sau khi bấm Sign in | chưa quan sát | (riêng màn) cùng locator ở màn khác nhưng là câu báo riêng của màn này | `errorAlert` |

## C. Element thiếu accessible name (đề xuất cho dev)

| Mã | Element | Hiện trạng | Đề xuất | Locator sau khi sửa |
|---|---|---|---|---|
| — | Mọi nút / ô đều có tên | — | — | — |

## D. Lịch sử thay đổi

| Ngày | Phiên bản app | Thay đổi |
|---|---|---|
| 2026-10-18 | chưa quan sát | Tạo kho từ ảnh chụp 20261018-2130 (tự duyệt theo /uat sau khi verify) |
| 2026-10-18 | chưa quan sát | Verify trên site: các dòng KHÔNG THẤY / NHIỀU / DANH SÁCH đều do trạng thái (chỉ hiện sau khi tạo, từ trang 2, hoặc nhiều dòng báo lỗi) — đúng thiết kế, không phải locator sai. Tester duyệt (tự duyệt theo /uat) |
