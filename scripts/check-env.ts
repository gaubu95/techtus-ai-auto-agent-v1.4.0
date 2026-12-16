// Bước 1 — kiểm tra máy đã đủ mục bắt buộc để chạy auto chưa: npm run check-env [<dự án>]
//   Liệt kê từng mục (đạt / thiếu), mục nào thiếu thì in cách làm + câu chat để làm. Thiếu mục BẮT BUỘC → thoát mã 1 (không cho chạy TC tiếp).
//   Mục "nếu dùng …" (connector Google Sheets, MCP ai-qc-framework, đăng nhập Google đọc Sheet) thiếu chỉ báo, không chặn.
//   MCP auto-agent: bắt buộc ở gói tester (không có rules/), chỉ nhắc ở bản repo đầy đủ.
//   Có <dự án> thì kiểm thêm site test vào được không (VPN / mạng công ty).
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { listProjects, loadProjectConfig, projectDir } from '../project-config';
import { checkSite } from '../common/tc/site-check';
import { cliLoggedIn, findMcp as find, mcpStatus, playwrightMcpDir } from '../common/tc/connector-check';
import { getSheetLink } from '../common/tc/sheet-link';
import { backlogSessionStatus } from '../common/tc/backlog-session';

type Item = {
  name: string;
  /** always = bắt buộc; if = chỉ cần khi dùng tính năng đó (ghi ở `when`) */
  need: 'always' | 'if';
  when?: string;
  ok: boolean;
  /** Việc cần làm khi thiếu */
  fix?: string;
  /** Câu chat để AI làm giúp */
  chat?: string;
};

const root = path.join(__dirname, '..');
const run = (cmd: string, args: string[], timeout = 15_000) => spawnSync(cmd, args, { encoding: 'utf-8', timeout });


(async () => {
  const items: Item[] = [];

  const nodeMajor = Number(process.versions.node.split('.')[0]);
  items.push({ name: 'Node.js (bản LTS)', need: 'always', ok: nodeMajor >= 18, fix: 'Cài Node.js bản LTS ở nodejs.org (bấm Next đến khi xong), mở lại ứng dụng.', chat: 'Hướng dẫn tôi cài Node.js' });

  const chrome = fs.existsSync('/Applications/Google Chrome.app') || run('which', ['google-chrome']).status === 0;
  items.push({ name: 'Google Chrome', need: 'always', ok: chrome, fix: 'Cài Chrome ở google.com/chrome.', chat: 'Hướng dẫn tôi cài Google Chrome' });

  items.push({ name: 'Thư viện của Auto (node_modules)', need: 'always', ok: fs.existsSync(path.join(root, 'node_modules', '@playwright', 'test')), fix: 'Cần cài thư viện (AI chạy lệnh giúp, bạn bấm Cho phép).', chat: 'Cài đặt giúp tôi để chạy auto test' });

  const mcp = mcpStatus();
  if (!mcp) {
    items.push({ name: 'Công cụ Claude Code (để kiểm MCP / connector)', need: 'always', ok: false, fix: 'Không chạy được lệnh `claude`. Cài / đăng nhập Claude Code (claude.ai/download, mục Code).', chat: 'Hướng dẫn tôi cài Claude Code' });
  } else {
    const pw = find(mcp, /^playwright-test$/);
    // Đăng ký cho cả máy mà trỏ thư mục Auto khác (bản cũ, đã xoá hoặc đã chuyển chỗ): không kết nối được, hoặc kết nối nhưng chạy test của bản cũ
    const pwDir = playwrightMcpDir();
    const otherDir = !!pwDir && path.resolve(pwDir) !== root;
    items.push(otherDir
      ? { name: `MCP playwright-test (đang trỏ thư mục Auto khác: ${path.basename(path.dirname(pwDir!))}${fs.existsSync(pwDir!) ? '' : ', thư mục này không còn'})`, need: 'always', ok: false, fix: 'AI chạy `npm run setup-mcp` để trỏ về thư mục đang dùng, rồi bạn mở một phiên chat mới và dán lại đường dẫn.', chat: 'Bật MCP playwright-test giúp tôi' }
      : { name: 'MCP playwright-test', need: 'always', ok: !!pw && /connected/i.test(pw), fix: 'AI tự bật bằng `npm run setup-mcp` (đăng ký cho cả máy, không cần mở thư mục, không cần Terminal), rồi bạn mở một phiên chat mới và dán lại đường dẫn.', chat: 'Bật MCP playwright-test giúp tôi' });
    const sh = find(mcp, /google sheets/i);
    // Lệnh `claude` trong terminal chưa đăng nhập thì không thấy connector claude.ai (dù trong ứng dụng Claude đã nối): không kết luận "chưa nối"
    const cliIn = cliLoggedIn();
    const shOk = !!sh && /connected/i.test(sh);
    items.push(shOk || cliIn
      ? { name: 'Connector Google Sheets', need: 'if', when: 'muốn ghi kết quả lên Google Sheet', ok: shOk, fix: 'claude.ai → Settings → Connectors → Google Sheets, đăng nhập đúng tài khoản Google có quyền mở Sheet.', chat: 'Hướng dẫn tôi nối connector Google Sheets' }
      : { name: 'Connector Google Sheets (không kiểm được từ terminal)', need: 'if', when: 'muốn ghi kết quả lên Google Sheet', ok: false, fix: 'Lệnh `claude` trong terminal chưa đăng nhập nên không thấy connector. Mở ứng dụng Claude → Settings → Connectors, xem Google Sheets có chữ Connected chưa; chưa thì bấm Connect.', chat: 'Hướng dẫn tôi nối connector Google Sheets' });
    // Gói tester (không có rules/ trên máy): quy trình của AI chỉ nằm trên MCP auto-agent → bắt buộc. Bản repo đầy đủ: chỉ nhắc
    const agent = find(mcp, /^auto-agent$/);
    const testerPkg = !fs.existsSync(path.join(root, 'rules'));
    items.push({ name: 'MCP auto-agent (quy trình làm việc của AI)', need: testerPkg ? 'always' : 'if', when: 'muốn AI lấy quy trình mới nhất từ server', ok: !!agent && /connected/i.test(agent), fix: 'Kết nối theo docs/onboarding/ket-noi-mcp-server.md (cần token do người quản trị cấp; không dán token vào chat).', chat: 'Hướng dẫn tôi kết nối MCP auto-agent' });
    const qc = find(mcp, /^ai-qc-framework$/);
    items.push({ name: 'MCP ai-qc-framework', need: 'if', when: 'muốn AI tạo Smoke checklist bằng MCP', ok: !!qc && /connected/i.test(qc), fix: 'Xin người phụ trách MCP cấp thông tin kết nối (không dán token vào chat).', chat: 'Hướng dẫn tôi kết nối MCP ai-qc-framework' });
  }

  items.push({ name: 'Đăng nhập Google để đọc Sheet', need: 'if', when: 'test case nằm trên Google Sheet', ok: fs.existsSync(path.join(root, '.auth', 'google.json')), fix: 'Chrome sẽ mở ở lần đọc Sheet đầu tiên, bạn tự đăng nhập Google.', chat: 'Đăng nhập Google để đọc Sheet giúp tôi' });

  const project = process.argv.slice(2).find(a => !a.startsWith('-'));
  if (project && listProjects().includes(project)) {
    process.env.PROJECT = project;
    // Dự án đã có link Google Sheet trong knowledge/project.md → ghi lên Sheet là việc chắc chắn sẽ gặp ở cuối lượt chạy: nhắc nối connector ngay từ bước kiểm máy
    const hasSheet = (['function', 'smoke', 'regression'] as const).some(k => getSheetLink(k));
    const conn = items.find(i => i.name === 'Connector Google Sheets');
    if (hasSheet && conn && !conn.ok && conn.name === 'Connector Google Sheets') conn.when = 'ghi kết quả lên Google Sheet; dự án này đã có link Sheet nên nối NGAY bây giờ, đừng đợi đến cuối lượt chạy';
    const config = loadProjectConfig();
    const site = await checkSite(config, `projects/${project}`);
    items.push({ name: `Site test của dự án ${project} vào được (VPN / mạng công ty)`, need: 'always', ok: site.ok, fix: site.message ?? '', chat: 'Tôi đã bật VPN, kiểm tra lại' });
    // Dự án có khai Backlog → log bug / verify bug sẽ cần phiên: báo sớm thay vì đến lúc log bug mới biết. Chỉ đọc file phiên, không mở trình duyệt.
    if (config.backlog?.url) {
      const s = backlogSessionStatus(config.backlog.url);
      items.push({
        name: s === 'expired' ? 'Đăng nhập Backlog (phiên đã hết hạn)' : 'Đăng nhập Backlog',
        need: 'if', when: 'log bug / verify bug lên Backlog', ok: s === 'saved',
        fix: `Chrome sẽ mở trang Backlog, bạn tự đăng nhập (npm run backlog ${project} login). Lần chạy npm run bug cũng tự chờ bạn đăng nhập nếu chưa có phiên.`,
        chat: 'Đăng nhập Backlog giúp tôi',
      });
    }
  }

  console.log('Kiểm tra máy để chạy Auto:\n');
  for (const i of items) console.log(`${i.ok ? '✅' : i.need === 'always' ? '❌' : '⚪'} ${i.name}${i.need === 'if' ? `  (chỉ cần nếu ${i.when})` : ''}`);

  const missing = items.filter(i => !i.ok && i.need === 'always');
  const optional = items.filter(i => !i.ok && i.need === 'if');
  if (optional.length) {
    console.log('\nChưa có, chỉ cần khi dùng tính năng tương ứng (không chặn):');
    for (const i of optional) console.log(`  ⚪ ${i.name} — nếu ${i.when}. ${i.fix}  Chat: ${i.chat}`);
  }
  if (missing.length) {
    console.log(`\nCòn thiếu ${missing.length} mục BẮT BUỘC, chưa chạy TC được:`);
    for (const [n, i] of missing.entries()) console.log(`  ${n + 1}. ${i.name}\n     Cách làm: ${i.fix}\n     Chat: ${i.chat}`);
    console.log('\nLàm xong mục nào thì chat `Kiểm tra lại máy tôi`. Đủ mục bắt buộc mới sang Bước 2 (khai báo dự án).');
    process.exit(1);
  }
  console.log(`\n✅ Đủ mục bắt buộc. Sang Bước 2 (khai báo dự án).${project ? '' : ' (Chưa kiểm site test: thêm tên dự án để kiểm VPN, vd. npm run check-env <dự án>.)'}`);
})().catch(e => { console.error(e.message); process.exit(1); });
