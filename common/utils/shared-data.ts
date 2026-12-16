import fs from 'fs';
import path from 'path';
import { projectDir } from '../../project-config';
import { test, type Page } from '@playwright/test';

/** Lỗi dọn data dùng chung của lần chạy — reporter đọc để hiện ở đầu report. */
export const cleanupWarnings = () => path.join(projectDir(), 'report', '.cleanup-warnings.jsonl');

/**
 * Data dùng chung trong 1 file test (rules/auto-plan.md mục 4b): tạo 1 lần khi TC đầu tiên cần, xoá 1 lần sau TC cuối.
 * - Chạy riêng 1 TC vẫn tự tạo data cho lần chạy đó.
 * - Mỗi lần lấy ra đều kiểm tra data còn tồn tại → không còn thì fail ngay (ở Pre-Condition của TC đang gọi).
 * - Dọn ở afterAll — chạy cả khi có TC fail.
 *
 * Cách dùng (đầu file test):
 *   const sharedTag = useSharedData('Shared test data', {
 *     create: async page => { const n = uniqueTagName('TAG'); await createTag(page, n); return n; },
 *     check: (page, n) => expectTagExists(page, n),
 *     remove: (page, n) => deleteTagIfExists(page, n),
 *   });
 *   // trong Pre-Condition của TC: const name = await sharedTag(page);
 */
export function useSharedData<T>(
  label: string,
  ops: { create: (page: Page) => Promise<T>; check: (page: Page, value: T) => Promise<void>; remove: (page: Page, value: T) => Promise<unknown> },
) {
  let value: T | undefined;

  test.afterAll(async ({ browser }, testInfo) => {
    if (value === undefined) return;
    testInfo.setTimeout(60_000);
    const context = await browser.newContext(testInfo.project.use);
    try {
      const page = await context.newPage();
      const msg = await ops.remove(page, value!);
      await test.step(`Clean up shared data: ${label}${typeof msg === 'string' ? ` — ${msg}` : ''}`, async () => {});
    } catch (e) {
      // Không ném lỗi: Playwright sẽ gán lỗi này vào TC chạy cuối (07/10: CM-050 bị báo Fail dù TC Pass).
      // Ghi lại để report hiện thành dòng riêng ở đầu; lưới an toàn (scripts/sweep.ts) sẽ dọn data còn sót.
      fs.mkdirSync(path.dirname(cleanupWarnings()), { recursive: true });
      fs.appendFileSync(cleanupWarnings(), JSON.stringify({ label, value, error: (e as Error).message.split('\n')[0] }) + '\n');
    } finally {
      value = undefined;
      await context.close();
    }
  });

  return async (page: Page): Promise<T> => {
    if (value === undefined) value = await ops.create(page);
    else await ops.check(page, value);
    return value;
  };
}
