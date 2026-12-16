import { expect } from '@playwright/test';

/**
 * Kiểm tra cột đang hiện trên màn có ĐÚNG thứ tự sắp xếp (dùng cho TC sort).
 * Nguồn: ATP Auto Kit (framework_template/src/utils/sort-assert.ts).
 *
 * Chỉ kiểm URL có `sort=...` mới chứng minh app GỬI yêu cầu sort, chưa chứng minh dữ liệu trả về đã sort
 * (API bỏ qua tham số sort vẫn pass). Dùng cả hai:
 *   await expect(page).toHaveURL(/sort=-created_at/);   // app đã yêu cầu sort
 *   expectSorted(values, 'date', 'desc');                // dữ liệu thật sự đã sort
 */

/** Kiểu dữ liệu của cột — quyết định cách đổi chữ trong ô thành số để so sánh. */
export type SortableKind = 'date' | 'number';

/**
 * Đổi chữ trong ô thành số để so sánh. Ô trống → NaN (bị bỏ qua: ô trống không nói gì về thứ tự).
 * Số có dấu phân cách hàng nghìn: bỏ cả `,` và `，` (màn tiếng Nhật).
 */
export function toComparable(value: string, kind: SortableKind): number {
  if (kind === 'number') return value === '' ? NaN : Number(value.replace(/[,，]/g, ''));
  return value === '' ? NaN : new Date(value).getTime();
}

/**
 * Kiểm tra danh sách giá trị đọc từ 1 cột đã sort đúng chiều (bỏ qua ô trống).
 * Cần > 1 giá trị so được: 0 hoặc 1 giá trị thì thứ tự nào cũng "đúng" → fail để lộ ra màn thiếu data, không pass giả.
 */
export function expectSorted(values: string[], kind: SortableKind, direction: 'desc' | 'asc'): void {
  const numbers = values.map(v => toComparable(v, kind)).filter(n => !isNaN(n));
  expect(numbers.length, `Cột chỉ có ${numbers.length} giá trị so được — chưa đủ để kết luận thứ tự`).toBeGreaterThan(1);
  for (let i = 0; i < numbers.length - 1; i++) {
    if (direction === 'desc') {
      expect(numbers[i], `Sort giảm dần sai ở dòng ${i + 1}: "${values[i]}" đứng trước "${values[i + 1]}"`).toBeGreaterThanOrEqual(numbers[i + 1]);
    } else {
      expect(numbers[i], `Sort tăng dần sai ở dòng ${i + 1}: "${values[i]}" đứng trước "${values[i + 1]}"`).toBeLessThanOrEqual(numbers[i + 1]);
    }
  }
}
