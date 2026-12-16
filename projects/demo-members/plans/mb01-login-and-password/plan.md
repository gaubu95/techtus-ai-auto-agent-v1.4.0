# Kế hoạch auto — màn MB01 Login and password

Viết cho tester đọc, không cần mở code. Site ví dụ chạy trên máy (không phải dữ liệu thật). Không có TC MANUAL ở màn này.

## Data nền

Không dùng data nền (không TC nào cần "đủ N bản ghi").

**Lưu ý chạy:** MB01-012 đổi mật khẩu thật của tài khoản admin dùng để đăng nhập → không chạy song song với màn khác dùng cùng tài khoản; chạy tuần tự (`workers: 1`) và nếu lượt chạy bị dừng giữa chừng thì kiểm lại mật khẩu admin.

## Bảng kế hoạch

| Mã TC | Tên scenario | Loại | Dữ liệu đầu vào | Cách tìm ra dữ liệu | Tạo lại được không? | Cách dọn data |
|---|---|---|---|---|---|---|
| MB01-001 | Admin đăng nhập đúng | Đăng nhập | Tài khoản admin trong .env | Đọc từ .env (không ghi vào file nào khác) | Có (không tạo data) | Không tạo data |
| MB01-002 | User đăng nhập đúng | Đăng nhập | Tài khoản user trong .env | Đọc từ .env | Có | Không tạo data |
| MB01-003 | Bỏ trống email | Bắt buộc | Email trống, mật khẩu admin | Mật khẩu từ .env | Có | Không tạo data |
| MB01-004 | Bỏ trống mật khẩu | Bắt buộc | Email admin, mật khẩu trống | Email từ .env | Có | Không tạo data |
| MB01-005 | Sai mật khẩu | Logic | Mật khẩu `WrongPass-123` | testdata/…/mb01-login-and-password.json | Có | Không tạo data |
| MB01-006 | Đăng xuất | Luồng chính | Phiên RIÊNG (đăng nhập form trong Pre-Condition) | Tài khoản admin từ .env | Có | Phiên riêng hết hiệu lực khi đăng xuất, không ảnh hưởng TC khác |
| MB01-007 | Bỏ trống mật khẩu hiện tại | Bắt buộc | Mật khẩu mới `Abcdefg1x` | testdata | Có | Server từ chối → không đổi gì |
| MB01-008 | Mật khẩu hiện tại sai | Logic | Hiện tại sai `WrongCurrent-1`, mới `Abcdefg1x` | testdata | Có | Server từ chối → không đổi gì |
| MB01-009 | Mật khẩu mới 7 ký tự | Biên | `Abc1234` (7 ký tự) | testdata | Có | Server từ chối → không đổi gì |
| MB01-010 | Xác nhận không khớp | Logic | Mới `Abcdefg1x`, xác nhận `Abcdefg1y` | testdata | Có | Server từ chối → không đổi gì |
| MB01-011 | Mật khẩu mới trùng cũ | Logic | Cả 3 ô = mật khẩu hiện tại | Mật khẩu từ .env | Có | Server từ chối → không đổi gì |
| MB01-012 | Đổi mật khẩu thành công | Luồng chính | Mật khẩu mới `Newpass<ngày-giờ>A` | testdata (có {stampCompact}) | Có — đổi lại được | ĐỔI MẬT KHẨU THẬT của admin → sau TC đổi lại mật khẩu cũ (chạy cả khi TC fail). Tester đã đồng ý (câu 0.1 của tc-review) |
| MB01-013 | Hiện đủ ô và nút | Hiển thị | Không cần | — | Có | Không tạo data |

## Nhật ký duyệt

- 2026-10-18 21:50 · MB01 13 TC · tự duyệt theo /uat (tester không phải trả lời; câu hỏi 0.1 đã được tester trả lời Có)
