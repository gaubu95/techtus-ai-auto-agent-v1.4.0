import fs from 'fs';
import path from 'path';
import { test, type Page } from '@playwright/test';
import { cleanupWarnings } from './shared-data';

/**
 * Dọn data do TC tạo — LUÔN chạy, kể cả khi TC fail hoặc bị quá thời gian.
 * (Dọn trong `finally` không đủ: TC quá thời gian thì Playwright bỏ ngang, `finally` không chạy → data bị sót, 05/10.)
 *
 * Cách dùng trong file test:
 *   useCleanup();                                   // 1 lần, đầu file (đăng ký phần chạy sau mỗi TC)
 *   onCleanup('Clean up: delete tag created by TC', () => deleteTagIfExists(page, tagName));   // trong TC, ngay sau khi biết sẽ tạo data
 *
 * Mỗi việc dọn hiện trong report thành 1 step "Clean up: …" (mục Steps); hàm dọn trả về câu mô tả (e.g. "deleted …") thì ghi kèm.
 */
type Task = { title: string; run: () => Promise<unknown> };
const tasks = new Map<string, Task[]>();

export function onCleanup(title: string, run: () => Promise<unknown>) {
  const id = test.info().testId;
  tasks.set(id, [...(tasks.get(id) ?? []), { title, run }]);
}

/** Thời gian riêng cho phần dọn data, cộng thêm vào thời gian của TC. */
const CLEANUP_TIMEOUT = 60_000;

export function useCleanup() {
  test.afterEach(async ({}, testInfo) => {
    const list = tasks.get(testInfo.testId) ?? [];
    tasks.delete(testInfo.testId);
    if (!list.length) return;
    testInfo.setTimeout(testInfo.timeout + CLEANUP_TIMEOUT);
    for (const t of list) {
      // Chạy trước, rồi ghi 1 step có kết quả (vd. "Clean up: … — deleted テストデータ-…" / "— nothing to clean up")
      let msg: unknown;
      let error: unknown;
      try {
        msg = await t.run();
      } catch (e) {
        error = e;
      }
      await test.step(typeof msg === 'string' ? `${t.title} — ${msg}` : t.title, async () => {
        if (error) throw error;
      });
    }
  });
}

/**
 * Dọn GỘP cuối file (họp 15/10): thay vì mỗi TC tự dọn data ngay sau TC (mở list → tìm → xoá → tìm lại, lặp N lần), TC chỉ ĐĂNG KÝ tên data đã / sắp tạo,
 * và 1 lần sau TC cuối của file (afterAll — chạy cả khi có TC fail / quá thời gian) dọn hết trong 1 context trình duyệt.
 *
 * - Chỉ xoá ĐÚNG các tên đã đăng ký (data do TC của lượt này tạo) — không bao giờ xoá theo từ khoá chung (rules/test-data.md, bài học 06/10).
 * - Đăng ký TRƯỚC khi tạo (sau khi biết tên), để TC quá thời gian giữa chừng vẫn được dọn.
 * - Mỗi tên dọn lỗi → không ném lỗi (Playwright sẽ gán vào TC chạy cuối); ghi vào cảnh báo đầu report, lưới an toàn (scripts/sweep.ts) dọn nốt.
 * - `removeBatch` (tuỳ chọn): dự án có thao tác xoá nhiều dòng trên 1 lần mở list thì khai ở đây (1 lần tìm, xoá lần lượt, kiểm 1 lần cuối);
 *   không khai → xoá lần lượt từng tên bằng `remove`.
 * - KHÔNG dùng cho TC kiểm số lượng / tổng số dòng / phân trang tuyệt đối: data của các TC trước còn nằm trong list → dùng data nền (`useSeedData`).
 *
 * Cách dùng (đầu file test):
 *   const batch = useBatchCleanup('tags created by TCs', { remove: (page, name) => deleteTagIfExists(page, name) });
 *   // trong TC, ngay sau khi biết tên:  batch.add(tagName);
 */
export function useBatchCleanup(
  label: string,
  ops: { remove: (page: Page, name: string) => Promise<unknown>; removeBatch?: (page: Page, names: string[]) => Promise<unknown> },
) {
  const names = new Set<string>();

  test.afterAll(async ({ browser }, testInfo) => {
    if (!names.size) return;
    const list = [...names];
    names.clear();
    testInfo.setTimeout(Math.min(600_000, 30_000 + 45_000 * list.length));
    const context = await browser.newContext(testInfo.project.use);
    const failed: string[] = [];
    let msg = '';
    try {
      const page = await context.newPage();
      if (ops.removeBatch) {
        const r = await ops.removeBatch(page, list);
        if (typeof r === 'string') msg = r;
      } else {
        for (const name of list) {
          try {
            await ops.remove(page, name);
          } catch (e) {
            failed.push(`${name}: ${(e as Error).message.split('\n')[0]}`);
          }
        }
      }
    } catch (e) {
      failed.push((e as Error).message.split('\n')[0]);
    } finally {
      await context.close();
    }
    await test.step(`Batch cleanup at end of file: ${label} — ${list.length} items${msg ? ` — ${msg}` : ''}${failed.length ? ` — ${failed.length} failed, see top of report` : ''}`, async () => {});
    if (failed.length) {
      fs.mkdirSync(path.dirname(cleanupWarnings()), { recursive: true });
      for (const f of failed) fs.appendFileSync(cleanupWarnings(), JSON.stringify({ label, value: list.join(', '), error: f }) + '\n');
    }
  });

  return { add: (name: string) => void names.add(name) };
}
