import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { chromium, type BrowserContext } from '@playwright/test';

const PORT = Number(process.env.CHROME_DEBUG_PORT ?? 9222);
const ENDPOINT = `http://127.0.0.1:${PORT}`;
/** Hồ sơ Chrome riêng của công cụ (Chrome 136+ không cho nối vào hồ sơ mặc định); đăng nhập 1 lần là nhớ */
const PROFILE = path.join(os.homedir(), '.playwright-auto-chrome');

const reachable = () => fetch(`${ENDPOINT}/json/version`, { signal: AbortSignal.timeout(1500) }).then(r => r.ok, () => false);

/**
 * Mở tab ngay trong Chrome đang chạy (cổng gỡ lỗi 9222), không bật cửa sổ trình duyệt mới.
 * Chưa có Chrome nào ở cổng đó → tự mở Chrome thật với hồ sơ riêng rồi nối vào (Mac). Phiên Backlog đã lưu được nạp vào Chrome đó.
 * close() chỉ đóng các tab công cụ đã mở, Chrome của tester vẫn chạy.
 */
export async function attachChrome(sessionFile?: string): Promise<{ context: BrowserContext; close: () => Promise<void> }> {
  if (!(await reachable())) {
    if (process.platform === 'darwin') {
      spawn('open', ['-na', 'Google Chrome', '--args', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, '--no-first-run'], { stdio: 'ignore', detached: true }).unref();
    } else {
      throw new Error(`No Chrome on port ${PORT}. Open Chrome with: chrome --remote-debugging-port=${PORT} --user-data-dir="${PROFILE}"`);
    }
    for (let i = 0; i < 40 && !(await reachable()); i++) await new Promise(r => setTimeout(r, 500));
    if (!(await reachable())) throw new Error(`Could not connect to Chrome on port ${PORT}. Quit Chrome completely (⌘Q) and run again, or set a different CHROME_DEBUG_PORT.`);
  }
  const browser = await chromium.connectOverCDP(ENDPOINT);
  const context = browser.contexts()[0] ?? (await browser.newContext());
  if (sessionFile && fs.existsSync(sessionFile)) {
    const saved = JSON.parse(fs.readFileSync(sessionFile, 'utf-8')) as { cookies?: Parameters<BrowserContext['addCookies']>[0] };
    if (saved.cookies?.length) await context.addCookies(saved.cookies).catch(() => {});
  }
  const before = new Set(context.pages());
  return {
    context,
    close: async () => {
      for (const p of context.pages()) if (!before.has(p)) await p.close().catch(() => {});
      await browser.close().catch(() => {});
    },
  };
}
