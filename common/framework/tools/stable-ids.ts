// Liệt kê các element có thuộc tính CỐ ĐỊNH do dev đặt (id, data-testid …) trên trang đang mở — để chọn làm locator chính (rules/locators.md, bậc 0).
// Bỏ qua id tự sinh (vd `:r12:`, `css-1x2y3z`, `radix-…`, chuỗi toàn số / hex dài) vì đổi sau mỗi lần build.
// Chỉ đọc thuộc tính, không đổi dữ liệu. explore.spec.ts ghi kết quả ra `<màn>.ids.json` cạnh ảnh chụp aria.
import type { Page } from '@playwright/test';

export type StableId = { tag: string; role: string; name: string; id: string; testId: string; type: string };

export const AUTO_ID = /^(:r?[0-9a-z]+:|css-[0-9a-z]+|radix-.+|headlessui-.+|mui-\d+|rc[-_].+|[0-9a-f]{8}-[0-9a-f]{4}-.+|\d+|[0-9a-f]{10,})$/i;

// Chạy trong trang bằng chuỗi JS thuần (không để trình biên dịch chèn hàm phụ vào hàm chạy trong trình duyệt)
const COLLECT = `(() => {
  const out = [];
  const sel = 'input, button, a, select, textarea, [role], [data-testid], [data-test], [data-cy], [id]';
  function nameOf(el) {
    const aria = el.getAttribute('aria-label');
    if (aria) return aria;
    const by = el.getAttribute('aria-labelledby');
    if (by) return by.split(/\\s+/).map(function (i) { const t = document.getElementById(i); return t ? t.textContent : ''; }).join(' ').trim();
    const labels = el.labels;
    if (labels && labels.length) return labels[0].textContent || '';
    return (el.textContent || '').trim().slice(0, 60) || el.getAttribute('placeholder') || '';
  }
  for (const el of Array.from(document.querySelectorAll(sel))) {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    const tid = el.getAttribute('data-testid') || el.getAttribute('data-test') || el.getAttribute('data-cy') || '';
    const id = el.getAttribute('id') || '';
    if (!id && !tid) continue;
    out.push({ tag: el.tagName.toLowerCase(), role: el.getAttribute('role') || '', name: nameOf(el).replace(/\\s+/g, ' ').trim().slice(0, 60), id: id, testId: tid, type: el.getAttribute('type') || '' });
  }
  return out;
})()`;

export async function collectStableIds(page: Page): Promise<StableId[]> {
  const raw = (await page.evaluate(COLLECT)) as StableId[];
  return raw
    .map(e => ({ ...e, id: e.id && !AUTO_ID.test(e.id) ? e.id : '' }))
    .filter(e => e.id || e.testId);
}
