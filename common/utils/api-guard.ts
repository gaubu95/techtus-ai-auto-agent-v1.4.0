/**
 * Kiểm lỗi API (bật khi cần) — nguồn: bản merge của PhuNX (framework/lib/api-guard.ts, ý từ ATP base.fixture).
 * Backend trả 500/502/503/504/403/404 trong lúc chạy TC → TC FAIL kèm danh sách request lỗi + ảnh, để report
 * phân biệt được "backend lỗi" với "locator hỏng". Không đổi hành vi test nào chưa bật.
 *
 * Bật cho 1 file test:
 *   import { test as base } from '@playwright/test';
 *   import { withApiGuard } from '../../../../common/utils/api-guard';
 *   const test = withApiGuard(base);
 * Host backend: `apiBaseURL` trong projects/<dự án>/config.json, hoặc API_BASE_URL trong .env. Không có → báo lỗi ngay
 * (guard không có host còn tệ hơn không có guard — người đọc report tưởng nó đang bảo vệ).
 * TC cố ý gây lỗi API: test.info().annotations.push({ type: 'allow-api-errors' }).
 */
import type { TestType, PlaywrightTestArgs, PlaywrightTestOptions, PlaywrightWorkerArgs, PlaywrightWorkerOptions } from '@playwright/test';
import { loadProjectConfig } from '../../project-config';
import { maskOptions } from './mask-evidence';

export const UNEXPECTED_API_STATUSES = [500, 502, 503, 504, 403, 404];

export function withApiGuard<TArgs extends PlaywrightTestArgs & PlaywrightTestOptions, WArgs extends PlaywrightWorkerArgs & PlaywrightWorkerOptions>(
  base: TestType<TArgs, WArgs>,
  options: { apiBase?: string; statuses?: number[] } = {},
): TestType<TArgs, WArgs> {
  const statuses = options.statuses ?? UNEXPECTED_API_STATUSES;
  const resolveHost = (): string => {
    const raw = options.apiBase ?? loadProjectConfig().apiBaseURL ?? process.env.API_BASE_URL ?? '';
    try {
      const u = new URL(raw);
      return u.host + u.pathname.replace(/\/$/, '');
    } catch {
      throw new Error('[API check] Backend host unknown: set apiBaseURL in config.json or API_BASE_URL in .env.');
    }
  };
  // `page` override: TypeScript không suy được kiểu fixture của test gốc → ép kiểu 1 chỗ này
  return (base as any).extend({
    page: async ({ page }: any, use: any, testInfo: any) => {
      const host = resolveHost();
      const errors: string[] = [];
      page.on('response', (res: any) => {
        const url: string = res.url();
        if (url.replace(/^https?:\/\//, '').startsWith(host) && statuses.includes(res.status())) {
          errors.push(`${res.request().method()} ${res.status()} ${url}`);
        }
      });
      await use(page);
      const optedOut = testInfo.annotations.some((a: any) => a.type === 'allow-api-errors');
      if (errors.length && !optedOut) {
        if (!page.isClosed()) {
          try {
            const shot = await page.screenshot({ animations: 'disabled', caret: 'hide', ...maskOptions(page) });
            await testInfo.attach('evidence-api-error', { body: shot, contentType: 'image/png' });
          } catch { /* trang đã đóng — vẫn báo lỗi bên dưới */ }
        }
        throw new Error(`[API check] Backend (${host}) returned error statuses:\n` + errors.map(e => `  • ${e}`).join('\n'));
      }
    },
  }) as TestType<TArgs, WArgs>;
}
