import { expect, type Page } from '@playwright/test';
import { loadProjectConfig, type ProjectConfig } from '../../project-config';
import { expectAccessible } from './access';

const DEFAULT_LOGIN_PATH = /(^|\/)(log-?in|sign-?in)(\/|$)/i;

/** Đường dẫn là trang đăng nhập: theo `loginUrlPattern` của dự án, không khai thì có đoạn login / log-in / signin / sign-in (vd. /login, /admin/login, /auth/sign-in). */
export const isLoginPath = (pathname: string, pattern?: string) => (pattern ? new RegExp(pattern, 'i') : DEFAULT_LOGIN_PATH).test(pathname);

/** URL cho thấy đã đăng nhập: vẫn ở domain dự án, không phải trang đăng nhập (xem isLoginPath). */
export const isLoggedInURL = (baseURL: string, loginUrlPattern?: string) => (url: URL) =>
  url.origin === new URL(baseURL).origin && !isLoginPath(url.pathname, loginUrlPattern);

/**
 * Trang đang hiện FORM đăng nhập = có đồng thời ô mật khẩu và ô email / tên đăng nhập → chưa đăng nhập (dấu hiệu chung, không phụ thuộc dự án).
 * Cần cả hai: trang đã đăng nhập vẫn có thể có ô mật khẩu riêng (vd. đổi mật khẩu) — chỉ có ô mật khẩu thì không kết luận.
 */
async function hasLoginForm(page: Page) {
  const password = page.locator('input[type="password"]');
  const account = page
    .locator('input[type="email"]')
    .or(page.getByRole('textbox', { name: /e-?mail|mail address|user ?name|user id|login id|メール|ユーザー|ログインID/i }));
  const seen = (l: ReturnType<Page['locator']>) => l.first().isVisible().catch(() => false);
  return (await seen(password)) && (await seen(account));
}

/**
 * Mở trang đầu của dự án (loginPath) bằng phiên đang có, trả về true nếu đang đăng nhập.
 * - Dự án có `loggedInSign`: chờ cái nào tới trước — thấy dấu hiệu đã đăng nhập (true) hoặc bị chuyển sang trang đăng nhập (false).
 * - Không có: chờ tối đa `waitMs` xem có bị chuyển sang trang đăng nhập (URL /login hoặc domain khác) không; không bị chuyển
 *   thì xem màn hình còn form đăng nhập (ô email / tên đăng nhập + ô mật khẩu) không — còn → chưa đăng nhập.
 * (Không dùng networkidle: trang đăng nhập Canvas không bao giờ "rảnh mạng" → treo tới hết timeout.)
 * Dùng chung cho expectLoggedIn và scripts/run-tc.ts.
 */
export async function checkLoggedIn(page: Page, project: Pick<ProjectConfig, 'baseURL' | 'loginPath' | 'loggedInSign' | 'loginUrlPattern'>, waitMs = 5_000) {
  const { baseURL, loginPath, loggedInSign, loginUrlPattern } = project;
  await page.goto(new URL(loginPath, baseURL).href);
  const loggedIn = isLoggedInURL(baseURL, loginUrlPattern);
  const toLogin = page.waitForURL(url => !loggedIn(url), { timeout: loggedInSign ? 30_000 : waitMs }).then(() => false, () => !loggedInSign);
  if (!loggedInSign) return (await toLogin) && !(await hasLoginForm(page));
  const sign = page
    .getByRole(loggedInSign.role as any, { name: loggedInSign.name })
    .first()
    .waitFor({ timeout: 30_000 })
    .then(() => true, () => false);
  return Promise.race([sign, toLogin]);
}

/**
 * Pre-Condition "logged in" — KHÔNG mở thêm trang (13/10): mỗi lần mở 1 trang Admin tốn ~45 request (js + tải trước 8 link menu),
 * TC nào cũng mở trang kiểm đăng nhập thì request nhân đôi → QA (CloudFront / WAF) chặn 403 khi chạy dồn dập.
 * Đăng nhập thật đã làm 1 lần đầu lượt (common/tests/auth.setup.ts); ở đây chỉ kiểm có phiên của bước đó.
 * Phiên hết hạn / bị chặn giữa lượt → bắt ngay ở lần mở trang đầu tiên của TC (common/test.ts: kiểm sau mỗi page.goto).
 * Chưa kiểm vai trò (vd. "as Admin").
 */
export async function expectLoggedIn(page: Page) {
  const cookies = await page.context().cookies(loadProjectConfig().baseURL);
  expect(cookies.length, 'Pre-Condition không đạt: chưa có phiên đăng nhập (bước đăng nhập đầu lượt không chạy / lỗi) → chạy lại `npm test`').toBeGreaterThan(0);
}

/** Địa chỉ `url` (tuyệt đối hoặc tương đối so với baseURL) CHÍNH LÀ trang đăng nhập của dự án — dùng khi test cố ý mở màn đăng nhập (vd. TC đăng xuất rồi đăng nhập lại) */
export const isLoginTarget = (url: string, baseURL: string, pattern?: string) => {
  try {
    const u = new URL(url, baseURL);
    return u.origin === new URL(baseURL).origin && isLoginPath(u.pathname, pattern);
  } catch {
    return false;
  }
};

/**
 * Kiểm trang vừa mở (không tốn thêm request): bị chặn (Not Accessible / 403) → lỗi môi trường; bị đẩy sang trang đăng nhập → hết phiên.
 * Dự án không khai loggedInSign: hết phiên có thể không đổi URL mà chỉ hiện form đăng nhập → kiểm thêm form trên chính trang này
 * (giống checkLoggedIn, không mở trang mới). Dự án có loggedInSign chỉ kiểm URL như cũ.
 * common/test.ts gọi sau mỗi page.goto / page.reload của test.
 * `loginPageExpected`: test CỐ Ý mở trang đăng nhập (page.goto tới đúng đường dẫn đăng nhập, sau khi đăng xuất) → đang ở trang đăng nhập không phải hết phiên,
 * chỉ kiểm bị chặn (Not Accessible / 403). Mở trang khác mà bị đẩy về trang đăng nhập vẫn là hết phiên (14/10: TC đăng xuất → mở màn đăng nhập bị báo nhầm).
 */
export async function expectPageUsable(page: Page, opts: { loginPageExpected?: boolean } = {}) {
  await expectAccessible(page);
  if (opts.loginPageExpected) return;
  const { baseURL, loggedInSign, loginUrlPattern } = loadProjectConfig();
  const loggedIn = isLoggedInURL(baseURL, loginUrlPattern)(new URL(page.url())) && (!!loggedInSign || !(await hasLoginForm(page)));
  expect(loggedIn, `Pre-Condition không đạt: phiên đăng nhập hết hạn hoặc chưa đăng nhập (đang ở ${page.url()}) → chạy lại \`npm test\``).toBe(true);
}
