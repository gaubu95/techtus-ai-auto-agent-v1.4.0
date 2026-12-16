# Kế hoạch auto — màn MB02 Member management

Viết cho tester đọc, không cần mở code. Site ví dụ chạy trên máy. TC MANUAL (MB02-004, 019, 020) không nằm trong kế hoạch.

## Data nền (dùng chung, chỉ xem)

| Ghi | Nội dung |
|---|---|
| Cần | 23 hội viên có sẵn của site (Sato Aiko … Hashimoto Miu) cho TC phân trang / tìm / lọc (MB02-002 … 008, 012, 014) |
| Tên | Có sẵn của site, không do auto tạo; không có tiền tố SEED |
| Cách đếm | /members?page=3 phải có đúng 3 dòng và "Page 3 of 3" |
| Cách tạo phần thiếu | Không tạo — thiếu / thừa so với 23 thì TC dừng ở Pre-Condition |
| Cách xoá | Không xoá data nền. Hội viên do TC tạo (009, 013) tự xoá sau TC |

**Chạy tuần tự (`workers: 1`):** TC tạo / xoá hội viên làm đổi số dòng, nên TC "đúng 23 hội viên" lệch nếu chạy song song.

## Bảng kế hoạch

| Mã TC | Tên scenario | Loại | Dữ liệu đầu vào | Cách tìm ra dữ liệu | Tạo lại được không? | Cách dọn data |
|---|---|---|---|---|---|---|
| MB02-001 | Mở danh sách từ menu | Luồng chính | Không cần | — | Có | Không tạo data |
| MB02-002 | 10 dòng / trang + chỉ số trang | Hiển thị | Data nền: 23 hội viên có sẵn | Trang 3 phải có đúng 3 dòng ("Page 3 of 3") | Không tạo lại — thiếu / thừa thì dừng ở Pre-Condition | Không đụng data nền |
| MB02-003 | [Next] sang trang 2 | Phân trang | Data nền: 23 hội viên | Như MB02-002 | Như MB02-002 | Không đụng data nền |
| MB02-005 | Tìm theo một phần tên | Tìm kiếm | Từ khoá `Yama` (theo TC) | testdata | Có | Chỉ đọc. ⚠️ Data có 3 hội viên chứa "Yama" (Yamamoto Hina, Yamada Taro, Yamaguchi Emi) trong khi TC ghi 2 → dự kiến lệch, báo ở bước phân loại lỗi |
| MB02-006 | Tìm không phân biệt hoa thường | Tìm kiếm | Từ khoá `SATO` | testdata | Có | Chỉ đọc |
| MB02-007 | Từ khoá không có kết quả | Tìm kiếm | `zzz-not-found` | testdata | Có | Chỉ đọc |
| MB02-008 | Lọc Status = Inactive | Lọc | Chọn Inactive | Không cần | Có | Chỉ đọc |
| MB02-009 | Tạo hội viên hợp lệ | Luồng chính | Tên `MB009-<ngày-giờ>`, email `mb009-<ngày-giờ>@example.test` | testdata (có {stamp}) | Có | Xoá hội viên vừa tạo theo ĐÚNG tên (cả khi TC fail) |
| MB02-010 | Bỏ trống tên | Bắt buộc | Email hợp lệ, tên trống | testdata | Có | Server từ chối → không tạo gì |
| MB02-011 | Email sai định dạng | Định dạng | `abc` | testdata | Có | Server từ chối → không tạo gì |
| MB02-012 | Email đã tồn tại | Logic | Email của hội viên đầu danh sách (đọc lúc chạy) | Đọc từ dòng đầu của bảng | Có | Server từ chối → không tạo gì |
| MB02-013 | Xoá hội viên (OK) | Luồng chính | Hội viên do TC tự tạo `MB013-<ngày-giờ>` | testdata | Có | Tự xoá trong chính TC; bước dọn xoá nếu còn sót |
| MB02-014 | Huỷ xoá (Cancel) | Luồng phụ | Hội viên có sẵn `Abe Chika` | testdata (data nền của site) | Không tạo — không có thì dừng ở Pre-Condition | Không xoá gì (bấm Cancel) |
| MB02-015 | User không thấy [Create member] | Phân quyền | Tài khoản user (.env) | .env | Có | Phiên trắng + đăng nhập form, không đụng phiên admin |
| MB02-016 | User không thấy [Delete] | Phân quyền | Tài khoản user | .env | Có | Như MB02-015 |
| MB02-017 | User mở thẳng /members/new → 403 | Phân quyền | Tài khoản user | .env | Có | Như MB02-015 |
| MB02-018 | Xuất CSV | Chờ FE | — | — | — | Pending: spec chưa có chức năng (tester chốt chờ bản có) |

## Nhật ký duyệt

- 2026-10-18 22:10 · MB02 20 TC (17 AUTO, 3 MANUAL) · tự duyệt theo /uat
