import fs from 'fs';
import { spawnSync } from 'child_process';
import { chromium } from '@playwright/test';
import { httpCredentials, type ProjectConfig } from '../../project-config';
import { checkLoggedIn } from './precondition';
import { authFile } from './login';

/**
 * Đảm bảo phiên đăng nhập đã lưu (projects/<dự án>/.auth/session.json) dùng được — dùng chung cho `npm test` và công cụ kho element.
 * Còn dùng được → lưu lại phiên vừa được app làm mới (vé đổi chỉ dùng 1 lần; không lưu thì các lần mở sau bị chuyển
 * sang trang đăng nhập, 06/10). Hết hạn → chạy scripts/save-login.ts. Trả về false nếu đăng nhập lại cũng không được.
 */
export async function ensureSession(project: ProjectConfig): Promise<boolean> {
  const file = authFile();
  let loggedIn = false;
  if (fs.existsSync(file)) {
    const browser = await chromium.launch({ channel: 'chrome' });
    const context = await browser.newContext({ storageState: file, httpCredentials: httpCredentials(project) });
    const page = await context.newPage();
    loggedIn = await checkLoggedIn(page, project);
    if (loggedIn) await context.storageState({ path: file });
    await browser.close();
  }
  console.log(loggedIn ? '✓ Phiên đăng nhập còn dùng được' : '✗ Phiên đăng nhập hết hạn → đăng nhập lại');
  if (loggedIn) return true;
  return (spawnSync('npx', ['tsx', 'scripts/save-login.ts'], { stdio: 'inherit' }).status ?? 1) === 0;
}
