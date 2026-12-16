# Kho element — Forbidden

| Trường | Nội dung |
|---|---|
| Dự án | DEMO-MEMBERS ([project.md](../project.md)) |
| Page | 403 Forbidden / Không có quyền |
| Mã page | Forbidden |
| Sheet TC | MB02 — Member management (TC 017) |
| URL path | /members/new (khi mở bằng vai trò user) |
| Phiên bản app | chưa quan sát (trang không có chân trang ghi phiên bản) |
| Ngày chụp | 2026-10-18 |
| Role được phép xem | user |
| Nguồn snapshot | `snapshots/20261018-2136/forbidden.aria.yaml` (chụp bằng ROLE=user) |
| API khi tải trang | chưa quan sát |

## B. Bảng element

| Mã | Khu vực | Tên nghiệp vụ (gốc) | Tên nghiệp vụ (VI) | Role | Locator chính | Locator dự phòng | Trạng thái (theo role) | API khi thao tác | Ghi chú | Tên code |
|---|---|---|---|---|---|---|---|---|---|---|
| Forbidden-01 | Nội dung | 403 Forbidden | Tiêu đề trang không có quyền | heading | `page.getByRole('heading', { name: '403 Forbidden' })` | — | user: hiện khi mở /members/new | chưa quan sát | Chụp bằng ROLE=user | `heading` |
| Forbidden-02 | Nội dung | You do not have permission to open this page. | Câu giải thích không có quyền | text | `page.getByText('You do not have permission to open this page.')` | — | user: hiện | chưa quan sát | — | `message` |

## C. Element thiếu accessible name (đề xuất cho dev)

| Mã | Element | Hiện trạng | Đề xuất | Locator sau khi sửa |
|---|---|---|---|---|
| — | Mọi nút / ô đều có tên | — | — | — |

## D. Lịch sử thay đổi

| Ngày | Phiên bản app | Thay đổi |
|---|---|---|
| 2026-10-18 | chưa quan sát | Thêm kho từ ảnh chụp 20261018-2136 (ROLE=user, lượt chụp bổ sung vì MB02-017 thiếu element). Cũng xác nhận ở user: MemberList KHÔNG có [Create member] / [Delete]. Tự duyệt theo /uat |
