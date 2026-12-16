// Bật MCP playwright-test cho cả máy (phạm vi user): npm run setup-mcp
// Vì sao: MCP khai trong .mcp.json chỉ nạp khi phiên chat mở ĐÚNG trong thư mục playwright-auto và còn đòi duyệt tay; người mới
// dán đường dẫn vào chat nên không bao giờ nạp được. Đăng ký ở phạm vi máy thì phiên chat mới nào cũng dùng được, không cần mở thư mục, không cần duyệt.
// AI chạy lệnh này giúp tester (không bắt tester mở Terminal). Chạy lại nhiều lần vẫn an toàn (đăng ký lại cho đúng thư mục hiện tại).
import path from 'path';
import { spawnSync } from 'child_process';

const dir = path.join(__dirname, '..');
const claude = (args: string[], timeout = 90_000) => spawnSync('claude', args, { encoding: 'utf-8', timeout });

if (claude(['--version'], 15_000).error) {
  console.error('❌ Không chạy được lệnh `claude`. Cài / đăng nhập Claude Code (claude.ai/download, mục Code) rồi chạy lại.');
  process.exit(1);
}
claude(['mcp', 'remove', 'playwright-test', '-s', 'user'], 30_000); // chưa có thì bỏ qua
const add = claude(['mcp', 'add', '--scope', 'user', 'playwright-test', '--', 'sh', '-c', `cd "${dir}" && npx playwright run-test-mcp-server`], 30_000);
if (add.status !== 0) {
  console.error(`❌ Chưa đăng ký được MCP: ${(add.stderr || add.stdout).trim()}`);
  process.exit(1);
}
const status = claude(['mcp', 'list']).stdout.split('\n').find(l => l.startsWith('playwright-test:')) ?? '';
if (!/connected/i.test(status)) {
  console.error(`❌ Đã đăng ký nhưng chưa Connected (${status.trim() || 'không thấy dòng playwright-test'}). Kiểm tra Node đã cài và \`npm install\` đã chạy trong thư mục này.`);
  process.exit(1);
}
console.log('✅ Đã bật MCP playwright-test cho cả máy.\nBước kế: mở một phiên chat MỚI (thư mục nào cũng được) và dán lại đường dẫn thư mục Auto; phiên cũ chưa thấy công cụ mới.');
