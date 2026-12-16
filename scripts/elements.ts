// Công cụ kho element: npm run elements [explore|build|verify] [mã page]
//   explore (mặc định) → vào web 1 lần, chụp MỌI màn + MỌI trạng thái khai trong projects/<dự án>/_auto/elements.config.ts
//                        vào projects/<dự án>/_auto/snapshots/<ngày-giờ>/ (lên đủ danh sách trước khi chạy — rules/elements.md §3)
//   build              → sinh locator projects/<dự án>/_auto/locators/*.ts từ kho element _auto/elements/*.md (không mở web)
//   verify  → chạy mọi locator trong projects/<dự án>/_auto/elements/*.md trên site thật, ghi projects/<dự án>/_auto/verify-report.md
// Phiên đăng nhập: setup đầu lượt (common/tests/auth.setup.ts) lấy phiên mới; dự án đăng nhập tay thì kiểm phiên trước (giống npm test).
import { spawnSync } from 'child_process';
import { announceProject, isAutoLogin, loadProjectConfig, pickProject } from '../project-config';
import { ensureSession } from '../common/utils/session';

(async () => {
  const { args, explicit } = pickProject(process.argv.slice(2));
  const [cmd = 'explore', pageCode] = args;
  announceProject(loadProjectConfig(), explicit);
  if (cmd === 'build') process.exit(spawnSync('npx', ['tsx', 'scripts/build-elements.ts'], { stdio: 'inherit' }).status ?? 1);
  const spec = { explore: 'tools/explore.spec.ts', verify: 'tools/verify-elements.spec.ts' }[cmd as 'explore' | 'verify'];
  if (!spec) {
    console.log('Dùng: npm run elements [<dự án>] [explore] [mã page]  |  npm run elements build  |  npm run elements verify');
    process.exit(1);
  }
  const project = loadProjectConfig();
  if (!isAutoLogin(project) && !(await ensureSession(project))) process.exit(1);
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const env = {
    ...process.env,
    RUN: process.env.RUN ?? `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`,
    ...(pageCode ? { PAGE: pageCode } : {}),
  };
  const r = spawnSync('npx', ['playwright', 'test', '-c', 'common/framework/playwright.tools.config.ts', spec], { stdio: 'inherit', env });
  process.exit(r.status ?? 1);
})().catch(e => { console.error(`❌ ${e.message}`); process.exit(1); });
