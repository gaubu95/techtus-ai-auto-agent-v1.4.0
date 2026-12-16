# Kho element — MemberCreate

| Trường | Nội dung |
|---|---|
| Dự án | DEMO-MEMBERS ([project.md](../project.md)) |
| Page | Create member / Tạo hội viên |
| Mã page | MemberCreate |
| Sheet TC | MB02 — Member management (TC 009–012) |
| URL path | /members/new |
| Phiên bản app | chưa quan sát (trang không có chân trang ghi phiên bản) |
| Ngày chụp | 2026-10-18 |
| Role được phép xem | admin |
| Nguồn snapshot | `snapshots/20261018-2130/member-create.aria.yaml` (+ `.network.json`) |
| API khi tải trang | chưa quan sát |

## B. Bảng element

| Mã | Khu vực | Tên nghiệp vụ (gốc) | Tên nghiệp vụ (VI) | Role | Locator chính | Locator dự phòng | Trạng thái (theo role) | API khi thao tác | Ghi chú | Tên code |
|---|---|---|---|---|---|---|---|---|---|---|
| MemberCreate-01 | Form | Create member | Tiêu đề màn | heading | `page.getByRole('heading', { name: 'Create member' })` | — | admin: hiện | chưa quan sát | — | `heading` |
| MemberCreate-02 | Form | Name | Ô Name | textbox | `page.getByRole('textbox', { name: 'Name' })` | — | admin: hiện, ô trống | chưa quan sát | — | `nameInput` |
| MemberCreate-03 | Form | Email | Ô Email | textbox | `page.getByRole('textbox', { name: 'Email' })` | — | admin: hiện, ô trống | chưa quan sát | (riêng màn) cùng locator ở màn khác nhưng là ô của màn này | `emailInput` |
| MemberCreate-04 | Form | Save | Nút Save | button | `page.getByRole('button', { name: 'Save' })` | — | admin: hiện, bật | chưa quan sát | — | `saveButton` |
| MemberCreate-05 | Form [empty-submit] | (câu lỗi) | Câu báo lỗi (tên / email) | alert | `page.getByRole('alert')` | — | admin: hiện sau khi bấm Save | chưa quan sát | (riêng màn) cùng locator ở màn khác nhưng là câu báo riêng của màn này | `errorAlert` |

## C. Element thiếu accessible name (đề xuất cho dev)

| Mã | Element | Hiện trạng | Đề xuất | Locator sau khi sửa |
|---|---|---|---|---|
| — | Mọi nút / ô đều có tên | — | — | — |

## D. Lịch sử thay đổi

| Ngày | Phiên bản app | Thay đổi |
|---|---|---|
| 2026-10-18 | chưa quan sát | Tạo kho từ ảnh chụp 20261018-2130 (tự duyệt theo /uat sau khi verify) |
| 2026-10-18 | chưa quan sát | Verify trên site: các dòng KHÔNG THẤY / NHIỀU / DANH SÁCH đều do trạng thái (chỉ hiện sau khi tạo, từ trang 2, hoặc nhiều dòng báo lỗi) — đúng thiết kế, không phải locator sai. Tester duyệt (tự duyệt theo /uat) |
