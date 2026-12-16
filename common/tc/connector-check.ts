// Kiểm connector / MCP của Claude Code qua `claude mcp list`: dùng chung cho check-env (Bước 1) và run-tc (trước khi ghi lên Google Sheet)
import { spawnSync } from 'child_process';

/** `claude mcp list` → { tên server: trạng thái }. Không chạy được `claude` → null */
export function mcpStatus(): Map<string, string> | null {
  const r = spawnSync('claude', ['mcp', 'list'], { encoding: 'utf-8', timeout: 90_000 });
  if (r.error || r.status !== 0) return null;
  const out = new Map<string, string>();
  for (const l of r.stdout.split('\n')) {
    const m = l.match(/^(.+?):\s.*\s-\s(.+)$/);
    if (m) out.set(m[1].trim(), m[2].trim());
  }
  return out;
}

export const findMcp = (m: Map<string, string>, re: RegExp) => [...m.entries()].find(([k]) => re.test(k))?.[1];

/**
 * Thư mục mà MCP playwright-test đăng ký cho cả máy (npm run setup-mcp) đang trỏ tới, đọc từ `claude mcp get`.
 * Tải bản Auto mới về thư mục khác hoặc xoá thư mục cũ thì đăng ký vẫn trỏ chỗ cũ → MCP không kết nối được. Không đọc được → undefined.
 */
export function playwrightMcpDir(): string | undefined {
  const r = spawnSync('claude', ['mcp', 'get', 'playwright-test'], { encoding: 'utf-8', timeout: 30_000 });
  if (r.error || r.status !== 0) return undefined;
  return r.stdout.match(/cd "([^"]+)" && npx playwright run-test-mcp-server/)?.[1];
}

/** Lệnh `claude` (terminal) đã đăng nhập chưa. Ứng dụng Claude (tab Code) đăng nhập riêng nên có máy `claude` trong terminal chưa đăng nhập: khi đó `claude mcp list` không liệt kê connector claude.ai và `claude -p` không chạy được */
export function cliLoggedIn(): boolean {
  const r = spawnSync('claude', ['auth', 'status'], { encoding: 'utf-8', timeout: 30_000 });
  if (r.error) return false;
  try { return JSON.parse(r.stdout).loggedIn === true; } catch { return false; }
}

/**
 * Connector Google Sheets, nhìn từ lệnh `claude` trong terminal:
 *  'connected'     thấy connector, đã Connected
 *  'not-connected' lệnh `claude` đã đăng nhập mà không thấy connector → chưa nối
 *  'unknown'       không kiểm được (không có lệnh `claude`, hoặc chưa đăng nhập nên không thấy connector claude.ai dù trong app đã nối)
 */
export function sheetsConnector(): 'connected' | 'not-connected' | 'unknown' {
  const m = mcpStatus();
  if (!m) return 'unknown';
  const s = findMcp(m, /google sheets/i);
  if (s && /connected/i.test(s) && !/not connected|disconnected/i.test(s)) return 'connected';
  return cliLoggedIn() ? 'not-connected' : 'unknown';
}

export const SHEETS_CONNECTOR_HOWTO = 'Mở claude.ai → Settings → Connectors → Google Sheets, đăng nhập đúng tài khoản Google có quyền mở Sheet. Nối xong chat `Kiểm tra lại máy tôi` rồi chạy lại.';
