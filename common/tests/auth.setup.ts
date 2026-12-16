// Setup đăng nhập — Playwright chạy file này TRƯỚC mọi test của lượt (project "setup" trong playwright.config.ts),
// lưu phiên mới vào projects/<dự án>/.auth/session.json, mọi test dùng lại phiên đó → không dính phiên hết hạn từ lần trước.
// - loginMode "canvas" / "form": luôn đăng nhập mới bằng tài khoản trong projects/<dự án>/.env.
// - loginMode "manual" (vd. reCAPTCHA, không tự đăng nhập được): kiểm phiên đã lưu còn dùng được → lưu lại phiên
//   vừa được app làm mới; hết hạn → fail, chạy lại `npm test` (tự mở Chrome cho tester đăng nhập).
import { test as setup, expect } from '@playwright/test';
import fs from 'fs';
import { isAutoLogin, loadProjectConfig } from '../../project-config';
import { checkLoggedIn } from '../utils/precondition';
import { assertCanvasCredentials, authFile, autoLogin, formLoginAndWait, waitForApp } from '../utils/login';

const project = loadProjectConfig();
const file = authFile();
// Đăng nhập Canvas + app nhận token (認証処理中...) có lúc mất hơn 30 giây — mặc định 30 giây của test không đủ
setup.describe.configure({ timeout: 120_000 });

if (isAutoLogin(project)) {
  // Bắt đầu từ trình duyệt trống, không nạp phiên cũ
  setup.use({ storageState: { cookies: [], origins: [] } });
  setup('Đăng nhập mới', async ({ page }) => {
    assertCanvasCredentials(project); // thiếu tài khoản trong .env → báo ngay, không chờ trang Canvas tải
    await page.goto(project.baseURL + (project.loginPath || '/'));
    if (project.loginMode === 'form') await formLoginAndWait(page, project, 90_000); // lỗi nói rõ đang ở đâu + cách xử lý (không tự chuyển sang đăng nhập tay)
    else {
      await autoLogin(page, project);
      await waitForApp(page, project, 90_000);
    }
    await page.context().storageState({ path: file });
  });
} else {
  setup.use({ storageState: fs.existsSync(file) ? file : { cookies: [], origins: [] } });
  setup('Kiểm tra phiên đã lưu', async ({ page }) => {
    expect(await checkLoggedIn(page, project), 'Phiên đăng nhập hết hạn → chạy lại `npm test` (tự mở Chrome cho bạn đăng nhập)').toBe(true);
    await page.context().storageState({ path: file });
  });
}
