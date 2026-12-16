import path from 'path';
import { defineConfig, devices } from '@playwright/test';
import { httpCredentials, loadProjectConfig, projectDir } from './project-config';
import { authFile } from './common/utils/login';
import { slowMoMs } from './common/utils/slow-mo';

const project = loadProjectConfig();
const chrome = { ...devices['Desktop Chrome'], channel: 'chrome' };
// Làm chậm mỗi thao tác để người xem kịp theo dõi (common/utils/slow-mo.ts): hiện trình duyệt (HEADED=1) mà không đặt SLOWMO thì chờ 2 giây; SLOWMO=0 để chạy nhanh.
// Chạy ngầm (headless, Healer, CI) bỏ qua SLOWMO — không đổi so với trước
const slowMo = slowMoMs();

export default defineConfig({
  testDir: path.join(projectDir(), 'tests'),
  // Ảnh / trace của TC fail — nằm trong report/raw/ (thư mục con: Playwright xoá outputDir mỗi lượt, KHÔNG được trỏ thẳng vào report/ kẻo mất báo cáo cũ); không commit
  outputDir: path.join(projectDir(), 'report', 'raw'),
  // Không chạy lại khi fail: chạy lại ghi đè ảnh / log của lần fail đầu và biến lỗi thật thành "lúc pass lúc fail".
  // Fail → đọc lỗi của chính lần đó rồi mới sửa. Cần tạm khi điều tra: npx playwright test --retries=1 (không sửa config).
  retries: 0,
  // Thời gian tối đa của 1 TC: mặc định 30 giây; chạy chậm thì cộng thêm 40 thao tác × SLOWMO (mỗi thao tác chờ SLOWMO ms, tính vào giờ của TC)
  timeout: 30_000 + slowMo * 40,
  // Số luồng: WORKERS=… (chạy tay) > config.json "workers" của dự án (môi trường yếu / có WAF → 1) > mặc định 2
  workers: Number(process.env.WORKERS) || project.workers || 2,
  // report.json: kết quả từng TC dạng máy đọc được — đầu vào cho bước ghi kết quả vào file TC
  reporter: [['list'], ['json', { outputFile: path.join(projectDir(), 'report', 'report.json') }], ['./common/reporter/test-report.ts'], ['./common/reporter/live-tracking.ts']],
  use: {
    baseURL: project.baseURL,
    httpCredentials: httpCredentials(project),
    // Hiện trình duyệt khi HEADED=1 (npm test hỏi ở menu); không đặt = chạy ngầm như cũ (Healer / CI gọi thẳng npx playwright test không đổi)
    headless: process.env.HEADED !== '1',
    launchOptions: { slowMo },
    // 1 thao tác (click, fill…) chờ element tối đa 15 giây (+ SLOWMO). Không đặt thì thao tác chờ tới hết giờ của cả TC:
    // TC treo lâu, lỗi chỉ còn "Test timeout", trình duyệt đã đóng nên mất ảnh lúc lỗi.
    // Không giới hạn riêng goto / chờ trang: trang đăng nhập Canvas có lúc tải hơn 30 giây (auth.setup.ts cho cả bước 120 giây).
    // Site chậm hẳn (nút bị lớp "đang tải" che lâu hơn 15 giây) → ACTION_TIMEOUT=<mili giây>
    actionTimeout: (Number(process.env.ACTION_TIMEOUT) || 15_000) + slowMo,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    // Chạy đầu mỗi lượt: đăng nhập, lưu phiên mới vào projects/<dự án>/.auth/session.json (common/tests/auth.setup.ts)
    { name: 'setup', testDir: './common/tests', testMatch: 'auth.setup.ts', use: chrome },
    // Mọi test dùng phiên vừa lưu. Test nào cần chưa đăng nhập thì tự bỏ (test.use storageState rỗng).
    { name: 'chrome', dependencies: ['setup'], use: { ...chrome, storageState: authFile() } },
  ],
});
