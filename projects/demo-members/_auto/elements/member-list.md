# Kho element — MemberList

| Trường | Nội dung |
|---|---|
| Dự án | DEMO-MEMBERS ([project.md](../project.md)) |
| Page | Member management / Danh sách hội viên |
| Mã page | MemberList |
| Sheet TC | MB02 — Member management |
| URL path | /members |
| Phiên bản app | chưa quan sát (trang không có chân trang ghi phiên bản) |
| Ngày chụp | 2026-10-18 |
| Role được phép xem | admin |
| Nguồn snapshot | `snapshots/20261018-2130/member-list.aria.yaml` (+ `.network.json`) |
| API khi tải trang | chưa quan sát |

## B. Bảng element

| Mã | Khu vực | Tên nghiệp vụ (gốc) | Tên nghiệp vụ (VI) | Role | Locator chính | Locator dự phòng | Trạng thái (theo role) | API khi thao tác | Ghi chú | Tên code |
|---|---|---|---|---|---|---|---|---|---|---|
| MemberList-01 | Form | Member management | Tiêu đề màn | heading | `page.getByRole('heading', { name: 'Member management' })` | — | admin: hiện | chưa quan sát | — | `heading` |
| MemberList-02 | Tìm kiếm | Keyword | Ô Keyword | textbox | `page.getByRole('textbox', { name: 'Keyword' })` | — | admin: hiện, ô trống | chưa quan sát | — | `keywordInput` |
| MemberList-03 | Tìm kiếm | Status | Ô chọn Status | combobox | `page.getByRole('combobox', { name: 'Status' })` | — | admin: hiện, mặc định All | chưa quan sát | — | `statusSelect` |
| MemberList-04 | Tìm kiếm | Search | Nút Search | button | `page.getByRole('button', { name: 'Search' })` | — | admin: hiện, bật | chưa quan sát | — | `searchButton` |
| MemberList-05 | Danh sách | Create member | Link Create member | link | `page.getByRole('link', { name: 'Create member' })` | — | admin: hiện · user: ẩn | chưa quan sát | — | `createLink` |
| MemberList-06 | Danh sách | (các dòng) | Các dòng hội viên | row | `page.locator('tbody').getByRole('row')` | — | admin: hiện, 10 dòng / trang | chưa quan sát | — | `memberRows` |
| MemberList-07 | Danh sách | Status (cột) | Ô trạng thái của từng dòng | cell | `page.locator('tbody tr td:nth-child(3)')` | — | admin: hiện | chưa quan sát | — | `statusCells` |
| MemberList-08 | Danh sách | Delete | Nút Delete của dòng | button | `page.getByRole('button', { name: 'Delete' })` | — | admin: hiện · user: ẩn | chưa quan sát | — | `deleteButtons` |
| MemberList-09 | Phân trang | Page X of Y | Chỉ số trang | text | `page.getByText(/Page \d+ of \d+/)` | — | admin: hiện | chưa quan sát | — | `pageIndicator` |
| MemberList-10 | Phân trang | Next | Link Next | link | `page.getByRole('link', { name: 'Next' })` | — | admin: hiện khi còn trang sau | chưa quan sát | — | `nextLink` |
| MemberList-11 | Phân trang | Previous | Link Previous | link | `page.getByRole('link', { name: 'Previous' })` | — | admin: hiện từ trang 2 | chưa quan sát | — | `previousLink` |
| MemberList-12 | Form [search-empty] | No data | Chữ "No data" khi không có kết quả | text | `page.getByText('No data')` | — | admin: hiện khi không có kết quả | chưa quan sát | — | `noData` |
| MemberList-13 | Thông báo | (toast) | Thông báo sau khi tạo / xoá | status | `page.getByRole('status')` | — | admin: hiện sau khi tạo / xoá | chưa quan sát | (riêng màn) cùng locator ở màn khác nhưng là câu báo riêng của màn này | `toast` |
| MemberList-14 | Danh sách | (tên hội viên của dòng) | Dòng theo tên hội viên | row | `page.getByRole('row').filter({ hasText: 'Sato Aiko' })` | — | admin / user: hiện | chưa quan sát | phụ thuộc dữ liệu (mẫu: Sato Aiko) | `rowByName` |
| MemberList-15 | Danh sách | Delete | Nút Delete của dòng theo tên hội viên | button | `page.getByRole('row').filter({ hasText: 'Sato Aiko' }).getByRole('button', { name: 'Delete' })` | — | admin: hiện, bật · user: ẩn | chưa quan sát | phụ thuộc dữ liệu (mẫu: Sato Aiko). Hộp xác nhận xoá là hộp thoại của trình duyệt (confirm) → script bấm OK / Cancel bằng sự kiện dialog | `deleteButtonOfRow` |

## C. Element thiếu accessible name (đề xuất cho dev)

| Mã | Element | Hiện trạng | Đề xuất | Locator sau khi sửa |
|---|---|---|---|---|
| — | Mọi nút / ô đều có tên | — | — | — |

## D. Lịch sử thay đổi

| Ngày | Phiên bản app | Thay đổi |
|---|---|---|
| 2026-10-18 | chưa quan sát | Tạo kho từ ảnh chụp 20261018-2130 (tự duyệt theo /uat sau khi verify) |
| 2026-10-18 | chưa quan sát | Verify trên site: các dòng KHÔNG THẤY / NHIỀU / DANH SÁCH đều do trạng thái (chỉ hiện sau khi tạo, từ trang 2, hoặc nhiều dòng báo lỗi) — đúng thiết kế, không phải locator sai. Tester duyệt (tự duyệt theo /uat) |
