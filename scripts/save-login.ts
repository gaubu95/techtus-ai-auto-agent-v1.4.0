// Đăng nhập rồi lưu phiên vào projects/<dự án>/.auth/session.json — npm test / npm run elements tự gọi khi phiên hết hạn (dự án đăng nhập tay)
// - loginMode "manual": mở Chrome, tester tự đăng nhập (đợi tối đa 5 phút)
// - loginMode "canvas": tự đăng nhập Canvas bằng tài khoản trong projects/<dự án>/.env, bấm Authorize nếu Canvas hỏi
//   (khi chạy test, common/tests/auth.setup.ts đã tự đăng nhập mới đầu mỗi lượt — lệnh này chỉ cần cho công cụ / debug)
import { chromium } from '@playwright/test';
import { isLoginPath } from '../common/utils/precondition';
import { announceProject, currentAccount, currentRole, httpCredentials, isAutoLogin, loadProjectConfig, pickProject } from '../project-config';
import { authFile, autoLogin, waitForApp } from '../common/utils/login';

(async () => {
  const { args, explicit } = pickProject(process.argv.slice(2));
  const stray = args.find(a => !a.startsWith('-'));
  if (stray) throw new Error(`Không có dự án "${stray}" (projects/${stray}/config.json)`);
  const project = loadProjectConfig();
  announceProject(project, explicit);
  const file = authFile();
  const manual = !isAutoLogin(project);
  const browser = await chromium.launch({ channel: 'chrome', headless: !manual });
  const context = await browser.newContext({ httpCredentials: httpCredentials(project) });
  const page = await context.newPage();
  // Chẩn đoán khi hết giờ (chỉ ghi phương thức + đường dẫn + mã trạng thái, KHÔNG ghi nội dung request / response nên không lộ mật khẩu):
  // phân biệt "chưa bấm đăng nhập" với "đã gửi nhưng máy chủ từ chối" — trước đây cả hai chỉ hiện "vẫn ở trang đăng nhập" (14/10)
  const posts: string[] = [];
  const failures: string[] = [];
  const label = (r: { method(): string; url(): string }) => `${r.method()} ${new URL(r.url()).pathname}`;
  page.on('request', r => { if (r.method() === 'POST') posts.push(label(r)); });
  page.on('response', r => {
    const challenge = !!r.headers()['www-authenticate']; // lượt hỏi Basic Auth rồi được trả lời tự động, không phải lỗi
    if (r.status() >= 400 && !challenge && ['xhr', 'fetch', 'document'].includes(r.request().resourceType())) failures.push(`${label(r.request())} → HTTP ${r.status()}`);
  });
  await page.goto(project.baseURL + (project.loginPath || '/'));

  if (manual) {
    const role = currentRole(project);
    console.log(`Hãy đăng nhập bằng ${role ? `account "${role}"` : 'account của dự án'} (tài khoản lấy từ biến ${currentAccount(project).user} trong projects/${process.env.PROJECT}/.env) trên cửa sổ Chrome (đợi tối đa 5 phút)...`);
    console.log('⚠️  Đăng nhập đúng account này — phiên sẽ được lưu cho đúng account đó, công cụ không tự kiểm được bạn đăng nhập bằng ai.');
  } else {
    await autoLogin(page, project);
  }
  try {
    await waitForApp(page, project, manual ? 5 * 60_000 : 30_000);
  } catch (e) {
    // Chẩn đoán: hết giờ mà chưa thấy rời trang đăng nhập → in URL cuối để biết đăng nhập chưa xong hay công cụ nhận diện sai (13/10)
    const url = page.isClosed() ? '(cửa sổ đã đóng)' : page.url();
    console.error(`Trang cuối cùng công cụ thấy: ${url}\n  Công cụ coi là "đã vào app" khi URL cùng site ${project.baseURL}, không phải trang đăng nhập (${project.loginUrlPattern ? `loginUrlPattern=${project.loginUrlPattern}` : 'đường dẫn có đoạn login / signin'}) và không phải /callback.\n  Nếu bạn đã vào được app mà URL ở trên trông như trang đăng nhập → khai loginUrlPattern trong config.json; nếu chưa đăng nhập được → xem lỗi hiện trên cửa sổ Chrome.`);
    console.error(`  Request POST công cụ thấy: ${posts.length ? `${posts.length} (${[...new Set(posts)].slice(-3).join(', ')})` : 'không có'}`);
    console.error(`  Phản hồi lỗi (HTTP ≥ 400): ${failures.length ? [...new Set(failures)].slice(-5).join(' · ') : 'không có'}`);
    console.error(`  → ${!posts.length ? 'chưa thấy request đăng nhập nào gửi đi: bạn chưa bấm nút đăng nhập, hoặc form bị chặn ngay trên trình duyệt (thiếu ô bắt buộc, CAPTCHA chưa qua…)' : failures.length ? 'đã gửi đăng nhập nhưng máy chủ trả lỗi: sai tài khoản / mật khẩu, hoặc backend của site đang lỗi / đóng' : 'đã gửi đăng nhập, không có lỗi HTTP: xem thông báo trên màn hình Chrome'}`);
    throw e;
  }
  await context.storageState({ path: file });
  console.log(`Đã lưu phiên vào ${file}. URL sau đăng nhập: ${page.url()}`);
  if (isLoginPath(project.loginPath, project.loginUrlPattern))
    console.log(`ℹ️  loginPath trong config.json là "${project.loginPath}" (trang đăng nhập). Nếu login-check báo phiên "hết hạn" dù bạn vừa đăng nhập đúng → đổi loginPath thành "/" hoặc trang chỉ vào được khi đã đăng nhập, vd. "${new URL(page.url()).pathname}" (nơi vừa đăng nhập vào).`);
  await browser.close();
})().catch(e => {
  const closed = /has been closed/.test((e as Error).message);
  console.error(`❌ ${closed ? 'Cửa sổ Chrome đã bị đóng trước khi đăng nhập xong → chưa lưu phiên, chạy lại lệnh và giữ cửa sổ tới khi vào được app' : (e as Error).message.split('\n')[0]}`);
  process.exit(1);
});
