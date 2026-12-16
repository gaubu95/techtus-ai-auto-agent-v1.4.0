# Kho element — Common

| Trường | Nội dung |
|---|---|
| Dự án | DEMO-MEMBERS ([project.md](../project.md)) |
| Page | Dùng chung |
| Mã page | Common |
| Sheet TC | — (menu chính dùng ở mọi màn) |
| URL path | /members (khung menu có ở mọi màn đã đăng nhập) |
| Phiên bản app | chưa quan sát (trang không có chân trang ghi phiên bản) |
| Ngày chụp | 2026-10-18 |
| Role được phép xem | admin |
| Nguồn snapshot | `snapshots/20261018-2130/common.aria.yaml` (+ `.network.json`) |
| API khi tải trang | chưa quan sát |

## B. Bảng element

| Mã | Khu vực | Tên nghiệp vụ (gốc) | Tên nghiệp vụ (VI) | Role | Locator chính | Locator dự phòng | Trạng thái (theo role) | API khi thao tác | Ghi chú | Tên code |
|---|---|---|---|---|---|---|---|---|---|---|
| Common-01 | Menu chính | Main | Khung menu chính | navigation | `page.getByRole('navigation', { name: 'Main' })` | — | admin: hiện | chưa quan sát | — | `mainNav` |
| Common-02 | Menu chính | Members | Link Members | link | `page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Members' })` | — | admin: hiện, bật | chưa quan sát | — | `membersMenuLink` |
| Common-03 | Menu chính | Change password | Link Change password | link | `page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Change password' })` | — | admin: hiện, bật | chưa quan sát | — | `changePasswordMenuLink` |
| Common-04 | Menu chính | Logout | Nút Logout | button | `page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Logout' })` | — | admin: hiện, bật | chưa quan sát | — | `logoutButton` |

## C. Element thiếu accessible name (đề xuất cho dev)

| Mã | Element | Hiện trạng | Đề xuất | Locator sau khi sửa |
|---|---|---|---|---|
| — | Mọi nút / ô đều có tên | — | — | — |

## D. Lịch sử thay đổi

| Ngày | Phiên bản app | Thay đổi |
|---|---|---|
| 2026-10-18 | chưa quan sát | Tạo kho từ ảnh chụp 20261018-2130 (tự duyệt theo /uat sau khi verify) |
| 2026-10-18 | chưa quan sát | Verify trên site: các dòng KHÔNG THẤY / NHIỀU / DANH SÁCH đều do trạng thái (chỉ hiện sau khi tạo, từ trang 2, hoặc nhiều dòng báo lỗi) — đúng thiết kế, không phải locator sai. Tester duyệt (tự duyệt theo /uat) |
