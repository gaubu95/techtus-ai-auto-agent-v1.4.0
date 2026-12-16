// Lưới an toàn sau mỗi lần chạy: npx tsx scripts/sweep.ts <bắt đầu ISO> <kết thúc ISO> [--dry-run]
// Dự án có projects/<dự án>/_auto/pages/sweep.ts → tìm data test do lần chạy đó tạo mà còn sót, xoá, rồi ghi kết quả lên đầu report mới nhất.
// Dự án chưa có sweep.ts → bỏ qua.
import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';
import { httpCredentials, isAutoLogin, loadProjectConfig, projectDir } from '../project-config';
import { checkLoggedIn } from '../common/utils/precondition';
import { authFile, autoLogin, waitForApp } from '../common/utils/login';

(async () => {
  const [fromIso, toIso] = process.argv.slice(2);
  const dryRun = process.argv.includes('--dry-run');
  const project = loadProjectConfig();
  const mod = path.join(projectDir(), '_auto', 'pages', 'sweep.ts');
  if (!fs.existsSync(mod)) return;
  const { sweep } = await import(mod);

  const browser = await chromium.launch({ channel: 'chrome' });
  // Chưa có file phiên (đăng nhập đầu lượt chưa chạy / lỗi): không nạp storageState (thay vì crash ENOENT). Dự án canvas tự đăng nhập bên dưới;
  // dự án đăng nhập tay → báo "chưa có phiên" bằng dòng ❌ như mọi lỗi khác của lưới an toàn.
  const hasSession = fs.existsSync(authFile());
  const context = await browser.newContext({ ...(hasSession ? { storageState: authFile() } : {}), baseURL: project.baseURL, httpCredentials: httpCredentials(project) });
  const page = await context.newPage();
  let line: string;
  try {
    // Đăng nhập tay mà chưa có file phiên: không có gì để đăng nhập lại → báo ngay, khỏi mở trang
    if (!hasSession && !isAutoLogin(project)) throw new Error('chưa có phiên đăng nhập');
    if (!(await checkLoggedIn(page, project))) {
      // Phiên lưu đầu lượt đã cũ sau khi test chạy (app đổi vé đăng nhập mỗi lần dùng) → dự án canvas: tự đăng nhập lại rồi quét.
      // Dự án đăng nhập tay: không tự đăng nhập được → báo như cũ.
      if (!isAutoLogin(project)) throw new Error(hasSession ? 'phiên đăng nhập hết hạn' : 'chưa có phiên đăng nhập');
      await page.goto(project.baseURL + (project.loginPath || '/'));
      await autoLogin(page, project);
      await waitForApp(page, project, 90_000);
      await context.storageState({ path: authFile() });
    }
    const names: string[] = await sweep(page, new Date(fromIso), new Date(toIso), dryRun);
    line = names.length
      ? `⚠️ Data sót: ${names.length} — ${dryRun ? 'sẽ xoá' : 'đã xoá'}: ${names.join(', ')}`
      : '✅ Data sót: 0 (đã kiểm tra trên môi trường sau khi chạy)';
  } catch (e) {
    line = `❌ Không kiểm tra được data sót: ${(e as Error).message.split('\n')[0]}`;
  }
  await browser.close();
  console.log(line);
  if (line.startsWith('❌')) process.exitCode = 1; // run-tc giữ lượt này trong danh sách chưa dọn, lượt sau dọn bù

  // Ghi lên đầu report mới nhất (ngay dưới tiêu đề)
  const reportDir = path.join(projectDir(), 'report');
  const reports = fs.existsSync(reportDir) ? fs.readdirSync(reportDir).filter(f => f.endsWith('.html')) : [];
  const latest = reports.map(f => path.join(reportDir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  if (latest && !dryRun) {
    const html = fs.readFileSync(latest, 'utf-8');
    const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    const color = line.startsWith('✅') ? '#16a34a' : '#dc2626';
    fs.writeFileSync(latest, html.replace('</h1>', `</h1><div style="margin:6px 0;font-weight:600;color:${color}">${esc(line)}</div>`));
  }
})();
