// `test` / `expect` dùng cho MỌI file test (thay cho import từ '@playwright/test').
// Thêm: dải URL nhỏ ở đáy trang — mọi ảnh chụp (EVD attachEvidence, ảnh lúc fail của Playwright) đều thấy URL hiện tại,
// vì ảnh của Playwright không có thanh địa chỉ (bug về URL / chuyển trang trước đây không chứng minh được bằng ảnh, 09/10).
// Dải URL: aria-hidden (không vào ảnh chụp cấu trúc trang / kho element), pointer-events: none (không chặn thao tác bấm).
import { test as base, expect, type Page } from '@playwright/test';
import { loadProjectConfig } from '../project-config';
import { expectPageUsable, isLoginTarget } from './utils/precondition';
import { saveRequests } from './utils/request-saver';
import { highlightEnabled, markFailure } from './utils/highlight-failure';

// Trang của TC đang chạy (mỗi worker chạy 1 TC một lúc): để khoanh đỏ vùng lỗi NGAY lúc step lỗi, trước khi bước dọn data đổi trang
let currentPage: Page | undefined;
let marked = false;

const URL_BAR = `(() => {
  const draw = () => {
    if (!document.body) return;
    let el = document.getElementById('__pw_url_bar');
    if (!el) {
      el = document.createElement('div');
      el.id = '__pw_url_bar';
      el.setAttribute('aria-hidden', 'true');
      Object.assign(el.style, {
        position: 'fixed', left: '0', right: '0', bottom: '0', zIndex: '2147483647', pointerEvents: 'none',
        font: '11px/16px Menlo, monospace', background: 'rgba(0,0,0,.72)', color: '#fff', padding: '0 6px',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      });
      document.body.appendChild(el);
    }
    if (el.textContent !== location.href) el.textContent = location.href;
  };
  document.addEventListener('DOMContentLoaded', draw);
  setInterval(draw, 200);
})();`;

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript(URL_BAR);
    // Giảm request lên server test: file tĩnh lấy từ máy, bỏ request tải trước (common/utils/request-saver.ts, 13/10)
    await saveRequests(context);
    await use(context);
  },
  // Sau mỗi lần mở trang: bị QA chặn (Not Accessible / 403) hoặc hết phiên → fail ngay với lý do rõ (thay cho mở thêm trang kiểm đăng nhập ở mỗi TC, 13/10)
  page: async ({ page }, use, testInfo) => {
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);
    page.goto = async (url, options) => {
      const res = await goto(url, options);
      const { baseURL, loginUrlPattern } = loadProjectConfig();
      await expectPageUsable(page, { loginPageExpected: isLoginTarget(url, baseURL, loginUrlPattern) });
      return res;
    };
    page.reload = async options => {
      const res = await reload(options);
      await expectPageUsable(page);
      return res;
    };
    currentPage = page;
    marked = false;
    await use(page);
    // Dự phòng: TC lỗi mà chưa khoanh (lỗi nằm ngoài test.step) → khoanh lúc kết thúc (trang có thể đã đổi do bước dọn data)
    if (highlightEnabled() && !marked && testInfo.status !== 'passed' && testInfo.status !== 'skipped' && testInfo.status !== testInfo.expectedStatus) {
      marked = true;
      await markFailure(page, testInfo.errors[0] ?? 'Lỗi', undefined);
    }
    currentPage = undefined;
  },
});

// Step lỗi lần đầu → khoanh đỏ vùng lỗi + chụp ảnh ngay lúc đó, rồi mới ném lỗi tiếp (không đổi kết quả TC; tắt: HIGHLIGHT_FAIL=0)
const baseStep = test.step.bind(test);
(test as unknown as { step: typeof test.step }).step = ((title: string, body: () => Promise<unknown>, options?: object) =>
  baseStep(
    title,
    async () => {
      try {
        return await body();
      } catch (e) {
        if (highlightEnabled() && !marked && currentPage) {
          marked = true;
          await markFailure(currentPage, e);
        }
        throw e;
      }
    },
    options as never,
  )) as typeof test.step;

export { expect };
export type { Page, Locator } from '@playwright/test';
