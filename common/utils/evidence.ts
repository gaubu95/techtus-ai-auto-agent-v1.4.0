import { test, type Page } from '@playwright/test';
import { maskOptions } from './mask-evidence';

/**
 * Chụp EVD và đính kèm vào kết quả test (report hiển thị ở mục Evidence).
 * Gọi trong step "Expected: ..." sau khi các expect đã pass.
 *
 * Mặc định chụp đúng màn hình đang thấy: không đổi trạng thái trang, nên dropdown / popup / menu đang mở vẫn còn.
 * `fullPage: true` chụp cả trang dài (vd. cả bảng), nhưng làm đóng dropdown / popup đang mở → chỉ dùng khi Expected nằm ngoài màn hình.
 */
export async function attachEvidence(page: Page, name: string, options: { fullPage?: boolean } = {}) {
  const body = await page.screenshot({ fullPage: options.fullPage ?? false, animations: 'disabled', caret: 'hide', ...maskOptions(page) });
  await test.info().attach(name, { body, contentType: 'image/png' });
}
