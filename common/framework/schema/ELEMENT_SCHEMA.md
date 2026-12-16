# Schema kho element (dùng chung mọi dự án web)

File này là **mẫu chung**. Không ghi URL, tên app hay quy tắc locator riêng của dự án nào — những thứ đó nằm ở `projects/<dự án>/knowledge/project.md`.

Cấu trúc kho:

```
common/framework/schema/                       mẫu chung (file này + PROJECT_TEMPLATE.md)
projects/<dự án>/knowledge/project.md             hồ sơ dự án (theo PROJECT_TEMPLATE.md)
projects/<dự án>/_auto/elements/<page>.md     1 file cho mỗi page (= 1 sheet TC), viết theo mẫu bên dưới
projects/<dự án>/_auto/elements/common.md     element dùng chung mọi page (menu trái, header, phân trang) — cùng mẫu
```

## A. Phần đầu file page

| Trường | Nội dung |
|---|---|
| Dự án | Tên dự án + link tới `projects/<dự án>/knowledge/project.md` |
| Page | `<tên gốc> / <tên VI>` (ví dụ JP/VI, hoặc tên gốc/VI) |
| Mã page | Tên tiếng Anh viết liền, chữ đầu mỗi từ viết hoa, **không viết tắt** (vd. `TagList`, `TagCreate`, `Common`), duy nhất trong dự án. Test gọi element bằng `<Mã page>.<Tên code>` |
| URL path | Path của page (không gồm domain) |
| Phiên bản app | Lấy từ chân trang snapshot |
| Ngày chụp | `YYYY-MM-DD` ngày chụp snapshot |
| Role được phép xem | Danh sách role, theo hồ sơ dự án |
| Nguồn snapshot | Đường dẫn `.aria.yaml` và `.network.json` |
| API khi tải trang | Chỉ các request có `kind = api` trong `.network.json` (method + path). Không có thì ghi "chưa quan sát" |

## B. Bảng element

Đúng thứ tự cột:

| Mã | Khu vực | Tên nghiệp vụ (gốc) | Tên nghiệp vụ (VI) | Role | Locator chính | Locator dự phòng | Trạng thái (theo role) | API khi thao tác | Ghi chú | Tên code |
|---|---|---|---|---|---|---|---|---|---|---|

Quy tắc:

- **Mã** = `<mã page>-<2 chữ số>` (ví dụ `TagList-01`). Cố định: gán một lần, không đánh số lại khi thêm/xóa; element mới lấy số tiếp theo, element bỏ đi thì giữ mã và đánh dấu "đã bỏ" ở Ghi chú.
- **Khu vực**: vùng trên màn hình (Header, Bộ lọc, Bảng…). Element chỉ xuất hiện khi mở 1 trạng thái (dropdown, dialog…) thì kết thúc bằng `[<mã trạng thái>]`, ví dụ `Dropdown trạng thái [dd-status]`; mã trạng thái khai báo trong `projects/<dự án>/project.config.ts`. Công cụ kiểm chứng dựa vào mã này để mở đúng trạng thái.
- **Locator chính / dự phòng**: chọn theo `rules/locators.md` (6 bậc + 10 tiêu chí) và mục "Thứ tự ưu tiên locator" trong hồ sơ dự án. Locator chính là loại ưu tiên cao nhất dùng được; dự phòng là loại kế tiếp. Không có phương án thì ghi `—`.
- **Trạng thái (theo role)**: trạng thái element khi mở bằng từng role (ví dụ `admin: hiện, bật`). Chưa quan sát thì ghi "chưa quan sát".
- **API khi thao tác**: chỉ ghi khi thấy trong `.network.json`. Không có thì ghi `chưa quan sát`.
- **Ghi chú**: bắt đầu bằng `⚠️` nếu element thiếu accessible name hoặc name bị trùng, kèm lý do.
- **Tên code**: tên test dùng để gọi element, tiếng Anh camelCase, đọc là hiểu (vd. `editNameInput`, `deleteConfirmButton`). Duy nhất trong file. Cột cuối bảng để công cụ đọc cột theo vị trí không bị lệch. `npm run elements build` báo lỗi nếu thiếu.

## C. Element thiếu accessible name (đề xuất cho dev)

| Mã | Element | Hiện trạng | Đề xuất | Locator sau khi sửa |
|---|---|---|---|---|

## D. Lịch sử thay đổi

| Ngày | Phiên bản app | Thay đổi |
|---|---|---|

## E. Cách áp dụng cho dự án mới

1. Tạo thư mục `projects/<dự án>/`, copy `common/framework/schema/PROJECT_TEMPLATE.md` thành `projects/<dự án>/knowledge/project.md`, điền đủ các mục (đặc biệt Thứ tự ưu tiên locator và Danh sách page + mã page).
2. Điền `projects/<dự án>/config.json` (mẫu `projects/demo-members/config.json`): account theo role (tên biến `.env`) và cách đăng nhập. Danh sách page (mã, URL, element báo đã tải xong) và các trạng thái cần chụp khai ở `projects/<dự án>/_auto/elements.config.ts` (mẫu `projects/demo-members/_auto/elements.config.ts`).
3. Với mỗi page, chạy skill `explore-page` (`common/framework/skills/explore-page/SKILL.md`): chụp snapshot → ghi `projects/<dự án>/_auto/elements/<page>.md` theo phần A–D → kiểm chứng locator.
4. Thêm page vào "Danh sách page + mã page" trong hồ sơ dự án.

Không cần sửa gì trong `common/framework/`.
