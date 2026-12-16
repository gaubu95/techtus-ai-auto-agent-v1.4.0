# DEMO-MEMBERS

**Dự án mẫu** để thử cả luồng (đọc [docs/onboarding/huong-dan-su-dung-auto](../../docs/onboarding/huong-dan-su-dung-auto.md)). Site là site thử chạy trên máy, **không phải site công ty**; dữ liệu và tài khoản là giả. Có đủ các thành phần của một dự án thật: URL, tài khoản admin + user, Basic Auth, Backlog (giả lập), file test case 2 sheet, spec, kho element, kế hoạch, script, data test, kiểm Smoke, báo cáo bug + verify, lưới dọn data sót.

## Chạy thử (3 bước)
1. Bật site thử, để chạy ở một cửa sổ terminal: `node demo-site/server.js` (lần đầu tự sinh `demo-site/seed.json` chứa tài khoản ngẫu nhiên, không commit).
2. Tạo file `.env` của dự án từ seed: `node demo-site/make-env.js`.
3. Chạy: `npm run login-check demo-members`, rồi `npm test demo-members mb01-login-and-password` (hoặc cả luồng bằng chat: `/uat demo-members mb01-login-and-password`).

Bug mẫu của lỗi đó (`bugs/mb02-member-management/…Bug01…md`) **đã được log giả lập với mã `MBRMOCK-1` và đã kiểm xong (Closed)**; dữ liệu Backlog giả nằm ở `bugs/backlog-mock.json` (đi kèm trong gói). `npm run bug` với file này chỉ báo "đã có mã", không log lại. Muốn tập log bug từ đầu: copy file bug, xoá dòng `backlog:` trong bản copy rồi chạy `npm run bug demo-members <file copy> -- --mock`.

Khi chạy cả dự án có 2 TC Failed là cố ý: MB02-008 do site có **một lỗi cài sẵn** (lọc Status = Inactive vẫn hiện cả Active), MB02-005 do TC cũ (tìm `Yama` ra 3 hội viên, TC ghi 2). `FIXED=1 node demo-site/server.js` để sửa, dùng thử luồng verify bug (Backlog giả lập: `npm run bug … -- --mock`).

## 1. Hệ thống làm gì
Trang quản trị hội viên: xem, tìm, tạo, xoá hội viên và đổi mật khẩu. Admin và User cùng dùng.

## 2. Vai trò và quyền
Admin làm được mọi việc. User chỉ xem danh sách và đổi mật khẩu của mình (không thấy [Create member] / [Delete]; mở `/members/new` → 403).

## 3. Màn hình và luồng liên quan
- `/login` → `/members` (danh sách) → `/members/new` (tạo, chỉ admin) · `/password` (đổi mật khẩu).
- Đổi mật khẩu ở `/password` làm đổi mật khẩu của chính tài khoản đang dùng để đăng nhập auto (TC MB01-012 dọn lại sau khi chạy).

## 4. Cách chuẩn bị data / trạng thái đặc biệt
- Có sẵn 23 hội viên (3 trang, 10 dòng / trang), không cần tạo thêm.
- Hội viên do TC tạo có tên `MB0xx-<MMDD>-<HHmmss>` và tự xoá sau TC; `pages/sweep.ts` quét bù nếu lượt chạy bị tắt ngang.

## 5. Liên kết
- Môi trường (URL): `config.json` (`http://127.0.0.1:4311`).
- Backlog (dự án / issue type): `config.json` — địa chỉ giả `https://demo.backlog.example`, mã dự án `MBR`; dùng `--mock`.
- Google Sheet TC (function / smoke / regression): không có (TC nằm trong file Excel `testcases/`).
- Spec: `projects/demo-members/spec/Member-management-spec.md`.
- Kiểm nhanh: `release/members-smoke-checklist.md` (+ `.map.json`) → `SMOKE=… npm test demo-members`.
- Đặc thù đã xác nhận khi chạy: `site.md` (cùng thư mục).

## 6. Liên hệ
Dự án mẫu, không có người phụ trách riêng: hỏi người phụ trách framework.
