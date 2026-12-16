import path from 'path';
import type { Page } from '@playwright/test';
import { isLoggedInURL } from './precondition';
import { currentAccount, currentRole, loadProjectConfig, projectDir, projectEnvs, type ProjectConfig } from '../../project-config';

/**
 * File phiên đăng nhập (cookie + localStorage) của dự án + account đang chạy: projects/<dự án>/.auth/session.json
 * (nhiều account: session-<account>.json; nhiều môi trường: session-<môi trường>[-<account>].json — chạy STG không dùng nhầm phiên QA).
 * Không commit (.gitignore).
 */
export const authFile = () => {
  const project = loadProjectConfig();
  const name = [projectEnvs(project).length ? process.env.TEST_ENV : '', currentRole(project)].filter(Boolean).join('-');
  return path.join(projectDir(), '.auth', name ? `session-${name}.json` : 'session.json');
};

/**
 * Tài khoản Canvas của account đang chạy phải có trong .env. Gọi TRƯỚC khi mở trang đăng nhập: thiếu thì báo ngay (~1 giây, nêu đúng tên biến)
 * thay vì chờ trang Canvas tải xong (~28 giây) rồi mới báo. Kết quả vẫn như cũ: bước đăng nhập fail → TC bị bỏ qua, report hiện lỗi đăng nhập.
 */
export function assertCanvasCredentials(project: ProjectConfig): { user: string; password: string } {
  const account = currentAccount(project);
  const user = process.env[account.user];
  const password = process.env[account.password];
  if (!user || !password) throw new Error(`Missing ${account.user} / ${account.password} in projects/${process.env.PROJECT}/.env`);
  return { user, password };
}

/** Đăng nhập Canvas bằng tài khoản trong projects/<dự án>/.env, bấm Authorize nếu Canvas hỏi. Page phải đang ở trang đăng nhập Canvas. */
export async function canvasLogin(page: Page, project: ProjectConfig) {
  const { user, password } = assertCanvasCredentials(project);
  await page.getByRole('textbox', { name: 'Email' }).fill(user);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Log In' }).click();
  await page.waitForURL(url => url.pathname.includes('/oauth2/confirm') || url.href.startsWith(project.baseURL), { timeout: 30_000 });
  if (page.url().includes('/oauth2/confirm')) await page.getByRole('button', { name: 'Authorize' }).click();
}

/**
 * Đăng nhập bằng form thường (loginMode "form"): ô mật khẩu = input[type=password]; ô tài khoản = ô email / chữ đầu tiên nhìn thấy trước ô mật khẩu.
 * Gửi form bằng nút `loginSubmitName` (config.json), không khai → bấm Enter ở ô mật khẩu. Page phải đang ở trang đăng nhập.
 */
export async function formLogin(page: Page, project: ProjectConfig) {
  const { user, password } = assertCanvasCredentials(project);
  const pw = page.locator('input[type="password"]:visible').first();
  await pw.waitFor({ timeout: 30_000 });
  const userBox = page.locator('input[type="email"]:visible, input[type="text"]:visible, input:not([type]):visible').first();
  const submit = project.loginSubmitName ? page.getByRole('button', { name: project.loginSubmitName }) : undefined;
  // Trang SPA có lúc vẽ lại form ngay sau khi hiện, xoá chữ vừa điền (23/10: ô email trống, nút gửi bị disabled, cả lượt không chạy)
  // → điền lại ô bị trống, tối đa ~10 giây, tới khi cả 2 ô có chữ và nút gửi bấm được
  for (let i = 0; i < 20; i++) {
    if (!(await userBox.inputValue())) await userBox.fill(user);
    if (!(await pw.inputValue())) await pw.fill(password);
    await page.waitForTimeout(500);
    if ((await userBox.inputValue()) && (await pw.inputValue()) && (!submit || (await submit.isEnabled()))) break;
  }
  if (submit) await submit.click();
  else await pw.press('Enter');
}

/**
 * Đăng nhập form + chờ vào app, báo lỗi RÕ khi không vào được (không tự chuyển sang đăng nhập tay): đang ở đâu, thông báo lỗi hiện trên trang
 * (vd. "sai mật khẩu"), cách xử lý. Không in tài khoản / mật khẩu.
 */
export async function formLoginAndWait(page: Page, project: ProjectConfig, timeout: number) {
  try {
    await formLogin(page, project);
    await waitForApp(page, project, timeout);
  } catch (e) {
    let onPage = '';
    try {
      onPage = (await page.getByRole('alert').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ').slice(0, 200);
    } catch { /* trang đã đóng */ }
    const { user, password } = currentAccount(project);
    const first = String((e as Error)?.message ?? e).split('\n')[0].slice(0, 160);
    throw new Error(
      [
        `Automatic sign-in (loginMode "form") could not get into the app. Current page: ${safeUrl(page)}.`,
        onPage ? `Message on the page: ${onPage}` : 'The page shows no error message.',
        `Check: (1) the account and password in projects/${process.env.PROJECT}/.env (variables ${user} / ${password}); (2) the submit button name (loginSubmitName), and whether the form has more than one step.`,
        `To sign in by hand (e.g. the site has a CAPTCHA or a two-step login): change "loginMode": "form" to "manual" in projects/${process.env.PROJECT}/config.json and run again: npm test ${process.env.PROJECT} <test folder>  (Chrome opens so you can sign in).`,
        `Original error: ${first}`,
      ].join('\n'),
    );
  }
}

const safeUrl = (page: Page) => {
  try {
    return page.url() || '(chưa mở trang)';
  } catch {
    return '(không đọc được)';
  }
};

/** Đăng nhập tự động theo loginMode (canvas / form) */
export const autoLogin = (page: Page, project: ProjectConfig) => (project.loginMode === 'form' ? formLogin(page, project) : canvasLogin(page, project));

/** Đợi vào hẳn app: rời màn login và qua bước nhận token (/callback), rồi chờ app ghi xong phiên. */
export async function waitForApp(page: Page, project: ProjectConfig, timeout: number) {
  const loggedIn = isLoggedInURL(project.baseURL, project.loginUrlPattern);
  await page.waitForURL(url => url.href.startsWith(project.baseURL) && loggedIn(url) && !url.pathname.includes('/callback'), {
    timeout,
  });
  await page.waitForLoadState('load');
  // Dự án đăng nhập tay / form có khai loggedInSign: rời trang đăng nhập sang trang công khai khác (vd. /forgot-password) CHƯA phải đã đăng nhập →
  // chờ thấy dấu hiệu đã đăng nhập, nếu không công cụ lưu nhầm phiên rỗng và báo "đã lưu" (14/10). (canvas giữ nguyên như cũ)
  if (project.loginMode !== 'canvas' && project.loggedInSign) {
    const { role, name } = project.loggedInSign;
    await page.getByRole(role as any, { name }).first().waitFor({ timeout }).catch(() => {
      throw new Error(`Left the sign-in page but the signed-in sign (${role} "${name}") is not there. Current page: ${page.url()}. Either sign-in has not finished, or the page after sign-in does not show this sign (fix loggedInSign in config.json).`);
    });
  }
  await page.waitForTimeout(2000);
}
