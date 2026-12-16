// Đăng nhập Google 1 lần để script đọc được Google Sheet bằng quyền của chính tester. Dùng cho `npm run google login`
// và tự chạy khi đọc Sheet mà chưa có phiên (sheet-read.ts).
import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';

export const GOOGLE_SESSION = path.join(__dirname, '..', '..', '.auth', 'google.json');

/** Mở Chrome → tester tự đăng nhập (2FA tự nhập) → lưu phiên. Chờ tối đa 5 phút. */
export async function googleLogin(): Promise<void> {
  // Chrome thật (không phải Chromium của Playwright) và bỏ cờ "đang bị điều khiển tự động" để Google ít chặn đăng nhập hơn
  const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-automation'], args: ['--disable-blink-features=AutomationControlled'] });
  try {
    const context = await browser.newContext(fs.existsSync(GOOGLE_SESSION) ? { storageState: GOOGLE_SESSION } : {});
    const page = await context.newPage();
    await page.goto('https://accounts.google.com/ServiceLogin?continue=' + encodeURIComponent('https://docs.google.com/spreadsheets/'));
    console.log('Hãy đăng nhập Google trên cửa sổ Chrome vừa mở, bằng tài khoản được chia sẻ Sheet (đợi tối đa 5 phút)...');
    await page.waitForURL(u => u.hostname === 'docs.google.com', { timeout: 5 * 60_000 });
    fs.mkdirSync(path.dirname(GOOGLE_SESSION), { recursive: true });
    await context.storageState({ path: GOOGLE_SESSION });
    console.log(`✓ Đã đăng nhập, lưu phiên: ${path.relative(process.cwd(), GOOGLE_SESSION)}`);
  } finally {
    await browser.close();
  }
}

/** Đọc Sheet mà chưa có phiên / phiên hết hạn thì tự mở đăng nhập. Tắt khi chạy CI hoặc đặt GOOGLE_AUTO_LOGIN=0 */
export const autoLoginAllowed = () => !process.env.CI && process.env.GOOGLE_AUTO_LOGIN !== '0';
