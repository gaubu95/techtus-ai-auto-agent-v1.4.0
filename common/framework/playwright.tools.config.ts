// Cấu hình Playwright cho công cụ kho element (common/framework/tools) — chạy qua `npm run elements …`.
// Đầu lượt chạy setup đăng nhập (common/tests/auth.setup.ts) lấy phiên mới, chạy tuần tự, không dùng report HTML của test.
import { defineConfig, devices } from '@playwright/test';
import { httpCredentials, loadProjectConfig } from '../../project-config';
import { authFile } from '../utils/login';
import { slowMoMs } from '../utils/slow-mo';

const project = loadProjectConfig();
// Hiện trình duyệt / làm chậm thao tác giống playwright.config.ts: HEADED=1 npm run elements … (chờ 2 giây mỗi thao tác, đổi bằng SLOWMO=<ms>; không đặt HEADED = chạy ngầm như cũ).
const headed = process.env.HEADED === '1';
const slowMo = slowMoMs();
const chrome = { ...devices['Desktop Chrome'], channel: 'chrome' as const, headless: !headed, launchOptions: { slowMo } };

export default defineConfig({
  testDir: './tools',
  workers: 1,
  timeout: 60_000 + slowMo * 40, // mỗi thao tác chờ thêm SLOWMO ms, tính vào giờ của test
  reporter: [['list']],
  use: { baseURL: project.baseURL, httpCredentials: httpCredentials(project) },
  projects: [
    { name: 'setup', testDir: '../tests', testMatch: 'auth.setup.ts', use: chrome },
    { name: 'chrome', dependencies: ['setup'], use: { ...chrome, storageState: authFile() } },
  ],
});
