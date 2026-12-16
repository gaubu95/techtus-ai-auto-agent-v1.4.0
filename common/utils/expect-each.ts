import { type Locator } from '@playwright/test';
import { MarkedError } from './highlight-failure';

/**
 * Mọi dòng / phần tử của `locator` phải thỏa điều kiện `ok` (so theo chữ hiển thị). Dùng cho Expected dạng "mọi dòng đều …"
 * (vd. lọc trạng thái, cột phải cùng giá trị) thay cho "lấy chữ ra mảng rồi expect(mảng)": khi sai, ảnh lúc fail
 * KHOANH ĐỎ ĐÚNG các dòng sai (expect trên mảng chữ thì công cụ không biết dòng nào sai).
 *
 * Ví dụ: await expectEach(MemberList.statusCells(page), t => t === 'Inactive', 'Every row in the table has the status "Inactive"');
 */
export async function expectEach(locator: Locator, ok: (text: string) => boolean, what: string): Promise<void> {
  const texts = (await locator.allInnerTexts()).map(t => t.trim());
  if (!texts.length) throw new Error(`${what}: no rows to check`);
  const bad = texts.map((t, i) => (ok(t) ? -1 : i)).filter(i => i >= 0);
  if (bad.length) {
    const shown = bad.slice(0, 5).map(i => `#${i + 1} "${texts[i]}"`).join(', ');
    throw new MarkedError(`${what}: ${bad.length}/${texts.length} rows failed (${shown}${bad.length > 5 ? ', …' : ''})`, locator, bad);
  }
}
