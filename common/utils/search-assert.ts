import { expect, type Locator } from '@playwright/test';

/**
 * Kiểm kết quả tìm kiếm khi chưa chắc có data: kết quả phải rơi vào ĐÚNG 1 trong 2 nhánh hợp lệ
 *   1) Có kết quả → ≥1 dòng data      2) Không có → hiện dòng / thông báo "không có dữ liệu"
 * Không nhánh nào trong thời gian chờ → fail thật (màn lỗi / treo).
 * Nguồn: ATP Auto Kit (common/kit-reference/search-assert.ts), bỏ phần cấu hình chung — locator lấy từ kho element.
 *
 * @param rows  locator các dòng DATA thật (không dùng `tr` chung: ngay sau khi tìm, bảng có 1 dòng tạm dễ bị đếm nhầm)
 * @param empty locator dòng / thông báo "không có dữ liệu"
 */
export async function verifySearchOutcome(rows: Locator, empty: Locator, timeout = 10_000) {
  await expect
    .poll(
      async () => {
        if (await empty.first().isVisible().catch(() => false)) return 'empty';
        if ((await rows.count()) > 0) return 'results';
        return 'pending';
      },
      { timeout, message: 'Tìm xong mà không có dòng data, cũng không hiện "không có dữ liệu" — màn có thể lỗi / treo.' },
    )
    .not.toBe('pending');
  if (await empty.first().isVisible().catch(() => false)) {
    const emptyText = (await empty.first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    return { hasResults: false, rowCount: 0, emptyText: emptyText || undefined };
  }
  return { hasResults: true, rowCount: await rows.count() };
}
