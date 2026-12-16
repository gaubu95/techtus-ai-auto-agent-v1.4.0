# playwright-auto (gói tester) — dành cho AI không phải Claude Code

Thư mục này chỉ có code chạy test và dữ liệu dự án. Quy trình làm việc nằm trên MCP server `auto-agent`.

Trước mọi việc: đọc `CLAUDE.md` trong thư mục này và làm đúng theo đó (các quy tắc áp dụng cho mọi AI, không riêng Claude). Tóm tắt:

- Gọi MCP `auto-agent`: `get_doc("AGENTS.md")` rồi `get_doc("CLAUDE.md")`, đọc hết rồi mới làm.
- Skill đọc ở `skills/<tên>/SKILL.md`, agent con ở `agents/<tên>.md`, đều qua MCP.
- MCP chưa kết nối hoặc báo lỗi: dừng, chỉ tester đọc `docs/onboarding/ket-noi-mcp-server.md`.
