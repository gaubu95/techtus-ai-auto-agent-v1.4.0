# Knowledge — Demo Members (site thử chạy trên máy)

Đặc thù của site thử `demo-site/`, chỉ ghi điều **đã xác nhận khi chạy thật**. Ngày xác nhận ghi trong ngoặc.

## Môi trường

| Mục | Nội dung |
|---|---|
| URL | `http://127.0.0.1:4311` — site chạy trên máy bạn: `node demo-site/server.js` (18/10) |
| Mạng | Không cần VPN; không có WAF / giới hạn truy cập (18/10) |
| Lớp ngoài | Basic Auth trước trang đăng nhập (`BASIC_AUTH_USER` / `BASIC_AUTH_PASS` trong `.env`) (18/10) |
| Tài khoản | Sinh ngẫu nhiên lần đầu chạy site, ghi ở `demo-site/seed.json` (không commit). Tạo `.env` bằng `node demo-site/make-env.js` (18/10) |
| Mất dữ liệu khi tắt site | Hội viên tạo thêm và mật khẩu đã đổi chỉ nằm trong bộ nhớ → tắt site chạy lại thì về ban đầu (18/10) |
| Lỗi cố ý | Lọc Status = Inactive vẫn hiện cả Active (TC MB02-008 Failed). `FIXED=1 node …/server.js` để sửa, dùng thử luồng verify bug (18/10) |

## Đăng nhập

| Mục | Nội dung |
|---|---|
| Cách đăng nhập | Form email + mật khẩu, tự động (`loginMode: form`); nút `Sign in` (`loginSubmitName`) (18/10) |
| Dấu hiệu đã đăng nhập | Thanh menu `navigation "Main"` (config `loggedInSign`) (18/10) |
| Thời gian đăng nhập | Dưới 5 giây (18/10) |
| Đăng xuất | Chỉ huỷ phiên của chính người đăng xuất, không ảnh hưởng phiên khác; TC Logout (MB01-006) vẫn dùng phiên riêng cho gọn (18/10) |
| Vai trò | `admin`: mọi chức năng. `user`: xem danh sách và đổi mật khẩu; không thấy [Create member] / [Delete]; mở `/members/new` → `403 Forbidden` (18/10) |

## Màn Member list (`/members`)

| Mục | Nội dung |
|---|---|
| Data có sẵn | 23 hội viên (Sato Aiko … Hashimoto Miu), 10 dòng / trang → 3 trang, trang cuối 3 dòng (18/10) |
| Tìm kiếm | Khớp một phần tên, **không phân biệt hoa thường**; từ khoá `Yama` ra 3 hội viên (TC MB02-005 ghi 2 → TC cũ, `[TC outdated]`) (18/10) |
| Hộp xác nhận xoá | Là hộp thoại `confirm` của trình duyệt (không phải popup trong trang) → script bấm OK / Cancel bằng sự kiện dialog (18/10) |
| Tên data test | `MB0xx-<MMDD>-<HHmmss>` (kèm email `…@example.test`); lưới an toàn `pages/sweep.ts` nhận tên theo mẫu này (18/10) |

## Màn Change password (`/password`)

| Mục | Nội dung |
|---|---|
| Đổi mật khẩu **thật** | TC MB01-012 đổi mật khẩu của tài khoản admin dùng để đăng nhập auto, rồi bước dọn đổi lại. Nếu lượt chạy bị tắt ngang giữa lúc đổi, tắt rồi chạy lại site: mật khẩu về đúng như `seed.json` (18/10) |
| Chạy tuần tự | `workers: 1` bắt buộc vì TC đổi mật khẩu / tạo / xoá hội viên làm TC khác lệch khi chạy song song (đã gặp: MB01-012 đạt 2/3 với 2 worker, 3/3 với 1 worker) (18/10) |

## Data nền

Dự án **không** dùng data nền (`useSeedData`): không TC nào cần "đủ N bản ghi" do máy tạo; 23 hội viên là data có sẵn của site.
