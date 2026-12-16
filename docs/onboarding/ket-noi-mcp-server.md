# Hướng dẫn kết nối IDE với MCP server `auto-agent`

Dành cho tester. Làm **một lần** trên mỗi máy, khoảng 5 phút.

MCP server `auto-agent` cung cấp cho AI trong IDE của bạn bộ tài liệu mới nhất của agent (AGENTS.md, CLAUDE.md, rules, skill). Nhờ vậy AI luôn làm đúng quy trình hiện hành mà bạn không cần copy tài liệu bằng tay.

> ⚠️ Server **chỉ cung cấp quy trình cho AI, không chạy test**. Trên máy bạn chỉ cần **gói tester** (file zip `techtus-ai-auto-agent-vX.Y.Z.zip`, giải nén ra) gồm code chạy test và thư mục dự án `projects/<dự án>/`; `npm test` và các lệnh `npm run …` chạy trong thư mục đó (xem [huong-dan-su-dung-auto.md](huong-dan-su-dung-auto.md)).
>
> Gói tester **không có quy trình của AI**: chưa kết nối MCP `auto-agent` thì AI sẽ dừng và chỉ bạn quay lại hướng dẫn này.

---

## Mục lục

1. [Chuẩn bị](#1-chuẩn-bị)
2. [Lấy token và cấu hình mẫu](#2-lấy-token-và-cấu-hình-mẫu)
3. [Cấu hình theo từng IDE](#3-cấu-hình-theo-từng-ide)
4. [Kiểm tra kết nối](#4-kiểm-tra-kết-nối)
5. [Bảo mật token](#5-bảo-mật-token)
6. [Xử lý lỗi thường gặp](#6-xử-lý-lỗi-thường-gặp)

---

## 1. Chuẩn bị

| Cần có | Ghi chú |
|---|---|
| Một trong các IDE: **Claude Code**, **VS Code**, **Antigravity**, **Cursor** | Không dùng Claude Desktop (không truyền được header `Authorization`) |
| **Token cá nhân** | Do người quản trị server cấp, mỗi người một token riêng |
| **Địa chỉ server** | Dạng `https://<DOMAIN>/mcp`, người quản trị gửi kèm token |
| Mạng truy cập được server | Nếu server nằm trong mạng nội bộ thì cần bật VPN công ty |

Trong tài liệu này:
- `<DOMAIN>` = tên miền server (ví dụ `auto-agent.<công-ty>.vn`).
- `<TOKEN>` = token cá nhân của bạn.

---

## 2. Lấy token và cấu hình mẫu

Cách nhanh nhất là lấy cấu hình **đã điền sẵn** từ dashboard:

1. Mở `https://<DOMAIN>/` và đăng nhập bằng tài khoản người quản trị cấp.
2. Lần đăng nhập đầu: **đổi mật khẩu**.
3. Tìm dòng token của bạn, bấm nút **Config**.
4. Hộp thoại hiện sẵn 4 mẫu (Claude Code, VS Code, Antigravity, Cursor), đã điền đúng địa chỉ server và token của bạn. Bấm **COPY** ở mẫu của IDE bạn dùng, rồi làm theo [Mục 3](#3-cấu-hình-theo-từng-ide).

Nếu bạn không có tài khoản dashboard, người quản trị sẽ gửi riêng token và địa chỉ server; khi đó dùng các mẫu ở Mục 3 và tự thay `<DOMAIN>`, `<TOKEN>`.

---

## 3. Cấu hình theo từng IDE

> Mỗi IDE dùng cú pháp **khác nhau**. Dán nhầm mẫu của IDE khác là không kết nối được. Chú ý các điểm in đậm.

### A. Claude Code (CLI hoặc extension VS Code)

Chạy lệnh sau trong Terminal (một dòng):

```bash
claude mcp add --transport sse auto-agent https://<DOMAIN>/mcp --header "Authorization: Bearer <TOKEN>" -s user
```

- `-s user`: đăng ký cho **mọi thư mục** trên máy, không cần thêm lại ở từng dự án.
- Kiểm tra đã thêm: `claude mcp list` → thấy dòng `auto-agent … ✓ Connected`.
- Thêm nhầm, cần làm lại: `claude mcp remove auto-agent -s user` rồi chạy lại lệnh trên.

Mở **phiên chat mới** để AI nhận server.

### B. VS Code (GitHub Copilot Chat)

1. Mở Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`) → chọn **MCP: Open User Configuration**.
2. Gộp vào key **`servers`** (không phải `mcpServers`), **bắt buộc có `"type": "sse"`**:

```json
{
  "servers": {
    "auto-agent": {
      "type": "sse",
      "url": "https://<DOMAIN>/mcp",
      "headers": {
        "Authorization": "Bearer <TOKEN>"
      }
    }
  }
}
```

3. Lưu file, khởi động lại VS Code.

### C. Antigravity

1. Mở file `mcp_config.json` (trong giao diện: **Manage MCP Servers → View raw config**).
2. Gộp vào key `mcpServers`, dùng **`serverUrl`** (không phải `url`):

```json
{
  "mcpServers": {
    "auto-agent": {
      "serverUrl": "https://<DOMAIN>/mcp",
      "headers": {
        "Authorization": "Bearer <TOKEN>"
      }
    }
  }
}
```

3. Lưu file, khởi động lại Antigravity.

### D. Cursor

1. Mở file `~/.cursor/mcp.json` (Windows: `%USERPROFILE%\.cursor\mcp.json`). Chưa có thì tạo mới.
2. Gộp vào key `mcpServers`:

```json
{
  "mcpServers": {
    "auto-agent": {
      "type": "sse",
      "url": "https://<DOMAIN>/mcp",
      "headers": {
        "Authorization": "Bearer <TOKEN>"
      }
    }
  }
}
```

3. Lưu file, khởi động lại Cursor.

> 💡 **File đã có server khác** (ví dụ `ai-qc-framework`): chỉ thêm khối `"auto-agent": { … }` vào bên trong `servers` / `mcpServers` sẵn có, ngăn cách bằng dấu phẩy. Không tạo key `servers` / `mcpServers` thứ hai.

### Không dùng

- ❌ `npx mcp-remote …` — lỗi truyền header `Authorization`.
- ❌ Claude Desktop — cùng lý do.

---

## 4. Kiểm tra kết nối

Mở một phiên chat mới trong IDE và gửi:

```
Dùng MCP auto-agent, gọi list_docs rồi cho tôi biết có bao nhiêu skill.
```

| Kết quả | Ý nghĩa |
|---|---|
| AI liệt kê tài liệu, có thư mục `skills/` (9 skill) và `agents/` | ✅ Kết nối thành công |
| AI trả lời mà không gọi tool nào | IDE chưa nhận server → khởi động lại IDE, mở phiên chat mới |
| Báo `401` / `Unauthorized` | Token sai hoặc đã bị thu hồi → xem [Mục 6](#6-xử-lý-lỗi-thường-gặp) |

Sau khi kết nối, khi làm việc auto test bạn chỉ cần mở thư mục gói tester và chat bình thường; AI tự lấy quy trình từ server trước khi làm. Gói tester không có lệnh `/uat`: chat `Làm màn <tên màn> của dự án <tên dự án>` (gõ `/uat …` AI cũng hiểu).

---

## 5. Bảo mật token

- Token là **của riêng bạn**, mọi lượt gọi đều được ghi log theo token. Không gửi cho người khác, không dán vào chat nhóm.
- **Không commit** file cấu hình có token lên Git. Cấu hình ở mức user (như các bước trên) nằm ngoài repo nên an toàn; đừng chép token vào `.mcp.json` hay `.vscode/mcp.json` trong repo.
- Nghi lộ token: báo ngay người quản trị để cấp lại (token cũ sẽ hết hiệu lực ngay), rồi cập nhật lại cấu hình theo Mục 3.

---

## 6. Xử lý lỗi thường gặp

| Lỗi | Nguyên nhân hay gặp | Cách xử lý |
|---|---|---|
| `401` / `Unauthorized` / `Invalid token` | Thiếu chữ `Bearer `, token dán thiếu ký tự, token đã bị thu hồi hoặc cấp lại | Kiểm tra header đúng dạng `Bearer <TOKEN>` (có một dấu cách). Vẫn lỗi → nhờ người quản trị kiểm tra / cấp lại token |
| `404` / `Cannot GET` | URL sai, thiếu `/mcp` ở cuối | URL phải là `https://<DOMAIN>/mcp` |
| `Connection refused` / timeout / treo | Không vào được mạng của server | Bật VPN công ty; thử mở `https://<DOMAIN>/health` trên trình duyệt, phải thấy phản hồi OK |
| Kết nối được nhưng rớt sau vài giây | Sự cố phía server / proxy | Báo người quản trị (kèm giờ xảy ra) |
| VS Code không thấy server | Dùng `mcpServers` hoặc thiếu `"type": "sse"` | Sửa lại theo mẫu [3.B](#b-vs-code-github-copilot-chat) |
| Antigravity không kết nối | Dùng `url` thay vì `serverUrl` | Sửa lại theo mẫu [3.C](#c-antigravity) |
| File JSON báo lỗi cú pháp | Thiếu/thừa dấu phẩy khi gộp với server khác | Kiểm tra lại dấu phẩy giữa các khối server |
| `zsh: command not found: claude` | Chưa cài Claude Code CLI | Cài Claude Code theo hướng dẫn chính thức rồi chạy lại lệnh ở 3.A |
| AI đọc được tài liệu nhưng `npm test` báo lỗi | Máy chưa có gói tester / chưa cài môi trường | Làm theo [huong-dan-su-dung-auto.md](huong-dan-su-dung-auto.md), kiểm tra máy bằng `npm run check-env` |

Lỗi khác: xem thêm [xu-ly-su-co.md](xu-ly-su-co.md) hoặc liên hệ người quản trị server, gửi kèm ảnh chụp thông báo lỗi (**che token** trước khi gửi).
