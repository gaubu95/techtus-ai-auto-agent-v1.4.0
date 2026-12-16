# <Tên dự án>

| Mục | Nội dung |
|---|---|
| Tên dự án | |
| Site / base URL | Lấy từ `.env` (biến `BASE_URL`). Không ghi giá trị bí mật vào file này |
| Cách đăng nhập | Ví dụ: Basic Auth (config), form login, SSO… Chỉ ghi tên biến `.env`, không ghi giá trị |
| Danh sách role | Mỗi role một dòng: tên role, quyền khác biệt, ghi chú xác nhận (ai, ngày) |
| Ngôn ngữ nhãn | Ngôn ngữ của nhãn trên UI; nêu ngoại lệ (ví dụ `aria-label` bằng ngôn ngữ khác) |
| File cấu hình | `project.config.ts` cùng thư mục: account, cách đăng nhập, page, trạng thái — để các công cụ trong `common/framework/tools/` đọc |

## Thứ tự ưu tiên locator

Theo quy tắc chung `rules/locators.md` mục 1 (6 bậc). Chỉ ghi phần riêng của dự án:

| Bậc | Áp dụng ở dự án này | Ghi chú |
|---|---|---|
| 1 | `getByRole` + `name` | (vai trò đặc biệt, nhãn tiếng Anh / trùng…) |
| 2 | `getByPlaceholder` / `getByLabel` | |
| 3 | `getByText` | |
| 4 | `getByAltText` / `getByTitle` | |
| 5 | Mã test | Dự án có gắn không? Tên thuộc tính (`data-testid`…) — hỏi dev |
| 6 | CSS thuộc tính ổn định | |
| ❌ | XPath, `id` / class tự sinh, "dòng thứ n" khi thao tác data | |

## Danh sách page + mã page

| Mã page | Page (gốc / VI) | URL path | Role xem được | File element | Ghi chú |
|---|---|---|---|---|---|
