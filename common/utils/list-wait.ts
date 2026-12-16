import type { Page, Locator } from '@playwright/test';

/**
 * Chờ danh sách tải XONG sau thao tác làm tải lại (mở trang / tìm / bấm) — tránh đọc phải danh sách CŨ.
 * Nguồn: ATP Auto Kit (common/kit-reference/list-wait.ts), bỏ phần cấu hình chung.
 *
 * - Cho spinner 1 giây để KỊP hiện rồi mới chờ nó tắt: bấm xong spinner chưa kịp hiện → "đã ẩn" ngay → đọc nhầm data cũ.
 * - Giữ `networkidle` (tối đa 2 giây): màn không có spinner vẫn cần chờ app gắn xong sự kiện, bỏ đi thì bấm nút không ăn.
 * Màn không có spinner: truyền locator không bao giờ hiện (vd. page.locator('#none')).
 */
export async function waitForListSettled(page: Page, spinner: Locator, timeout = 30_000): Promise<void> {
  const first = spinner.first();
  await first.waitFor({ state: 'visible', timeout: 1_000 }).catch(() => {});
  await first.waitFor({ state: 'hidden', timeout }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 2_000 }).catch(() => {});
  await page.waitForTimeout(500);
}
