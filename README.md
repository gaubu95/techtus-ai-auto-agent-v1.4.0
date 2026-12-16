# techtus-ai-auto-agent — gói cho tester

Gói này dùng để chạy auto test (Playwright + Chrome) cho dự án của bạn, với AI trong IDE làm hộ các bước.

## Trong gói có gì

| Thư mục / file | Dùng để |
|---|---|
| `projects/<dự án>/` | **Dữ liệu dự án của bạn**: test case, kịch bản, kết quả. Mỗi dự án một thư mục. Có sẵn dự án mẫu `demo-members` để chạy thử |
| `docs/onboarding/` | Hướng dẫn sử dụng, kết nối MCP, xử lý sự cố |
| `common/`, `scripts/`, `package.json`… | Code chạy test, không cần sửa |

Quy trình làm việc của AI không nằm trong gói: AI tự lấy từ MCP server `auto-agent` khi làm việc.

## Bắt đầu

1. Cài Node.js 22 (nodejs.org) và Google Chrome.
2. Kết nối IDE với MCP server `auto-agent`: làm theo [docs/onboarding/ket-noi-mcp-server.md](docs/onboarding/ket-noi-mcp-server.md) (cần token do người quản trị cấp).
3. Mở thư mục này trong IDE (Claude Code: tạo phiên mới và chọn đúng thư mục có file `package.json`).
4. Chat: `Kiểm tra máy tôi có chạy được auto test (Playwright) chưa`, rồi làm theo [docs/onboarding/huong-dan-su-dung-auto.md](docs/onboarding/huong-dan-su-dung-auto.md).

Gặp sự cố: [docs/onboarding/xu-ly-su-co.md](docs/onboarding/xu-ly-su-co.md).

## Lưu ý

- Dữ liệu dự án và file `.env` (tài khoản) chỉ nằm trên máy bạn, không gửi cho người khác.
- Bản mới của gói: giải nén ra thư mục mới, rồi chép thư mục `projects/<dự án>/` và các file `.env` của bạn sang.
