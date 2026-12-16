// Backlog (plan bước 4 — log bug). Dùng tài khoản Backlog của tester trên Chrome, KHÔNG dùng API key, KHÔNG tự bấm tạo issue.
//   npm run backlog login   mở Chrome → tester tự đăng nhập Backlog → lưu phiên vào projects/<dự án>/.auth/backlog.json (không commit)
//                           rồi mở trang "Thêm issue" của project 1 lần, CHỈ CHỤP (không điền, không bấm) để lấy vị trí các ô
//                           → projects/<dự án>/_auto/snapshots/backlog/add-issue.aria.yaml + .png
import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';
import { announceProject, loadProjectConfig, pickProject, projectDir } from '../project-config';
import { backlogSessionFile as sessionFile, waitForBacklogLogin } from '../common/tc/backlog-session';

(async () => {
  const { args, explicit } = pickProject(process.argv.slice(2));
  const [cmd] = args;
  if (cmd !== 'login') {
    console.log('Dùng: npm run backlog <dự án> login');
    process.exit(1);
  }
  const project = loadProjectConfig();
  announceProject(project, explicit);
  if (!project.backlog) throw new Error(`Chưa khai "backlog" trong projects/${process.env.PROJECT}/config.json`);
  const { url, projectKey } = project.backlog;
  const origin = new URL(url).origin;

  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  const context = await browser.newContext(fs.existsSync(sessionFile()) ? { storageState: sessionFile() } : {});
  const page = await context.newPage();
  await page.goto(`${origin}/dashboard`);
  await waitForBacklogLogin(page, origin);

  // Mở trang Thêm issue 1 lần — CHỈ CHỤP, không điền, không bấm gì
  await page.goto(`${origin}/add/${projectKey}`);
  await page.waitForLoadState('load');
  await page.waitForTimeout(3000);
  const out = path.join(projectDir(), '_auto', 'snapshots', 'backlog');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'add-issue.aria.yaml'), await page.locator('body').ariaSnapshot());
  await page.screenshot({ path: path.join(out, 'add-issue.png'), fullPage: true });
  console.log(`✓ Đã chụp trang Thêm issue (${page.url()}) → ${path.relative(process.cwd(), out)}/`);
  await browser.close();
})().catch(e => {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
});
