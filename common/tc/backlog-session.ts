// Phiên Backlog của tester (projects/<dự án>/.auth/backlog.json, lưu bằng npm run backlog login hoặc tự lưu khi npm run bug gặp trang đăng nhập).
import fs from 'fs';
import path from 'path';
import type { Page } from '@playwright/test';
import { projectDir } from '../../project-config';

export const backlogSessionFile = () => path.join(projectDir(), '.auth', 'backlog.json');

/**
 * Đọc file phiên, không mở trình duyệt: 'missing' chưa có · 'expired' mọi cookie của Backlog đã quá hạn · 'saved' còn cookie chưa hết hạn
 * (cookie không ghi hạn cũng tính là còn, nên 'saved' chưa chắc vào được — chỉ biết chắc khi mở trang).
 */
export function backlogSessionStatus(backlogUrl: string): 'missing' | 'expired' | 'saved' {
  const file = backlogSessionFile();
  if (!fs.existsSync(file)) return 'missing';
  const host = new URL(backlogUrl).hostname;
  let cookies: { domain: string; expires: number }[] = [];
  try { cookies = JSON.parse(fs.readFileSync(file, 'utf-8')).cookies ?? []; } catch { return 'missing'; }
  const mine = cookies.filter(c => host.endsWith(c.domain.replace(/^\./, '')));
  if (!mine.length) return 'missing';
  return mine.some(c => c.expires === -1 || c.expires * 1000 > Date.now()) ? 'saved' : 'expired';
}

/** Đã đăng nhập = đang ở trang của space (dashboard / project / issue), không phải trang đăng nhập */
const inSpace = (u: URL, origin: string) => u.origin === origin && /^\/(dashboard|projects|view|find|add)/.test(u.pathname);

/** Chờ tester tự đăng nhập Backlog trên tab đang mở (tối đa 5 phút), rồi lưu phiên mới. Đã đăng nhập thì chỉ lưu lại phiên. AI không nhập mật khẩu hộ. */
export async function waitForBacklogLogin(page: Page, origin: string): Promise<void> {
  if (!inSpace(new URL(page.url()), origin)) console.log('Hãy đăng nhập Backlog trên cửa sổ Chrome vừa mở (đợi tối đa 5 phút)...');
  await page.waitForURL(u => inSpace(u, origin), { timeout: 5 * 60_000 });
  const file = backlogSessionFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Chỉ giữ cookie / storage của Backlog: tab có thể nằm trong Chrome thật của tester (chrome-attach), có cả phiên của trang khác
  const host = new URL(origin).hostname;
  const state = await page.context().storageState();
  fs.writeFileSync(file, JSON.stringify({
    cookies: state.cookies.filter(c => host.endsWith(c.domain.replace(/^\./, ''))),
    origins: state.origins.filter(o => o.origin === origin),
  }, null, 2));
  console.log(`✓ Đã đăng nhập, lưu phiên: ${path.relative(process.cwd(), file)}`);
}
