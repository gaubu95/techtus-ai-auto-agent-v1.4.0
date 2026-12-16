import type { Page } from '@playwright/test';
import { MemberList } from '../locators/member-list';
import { deleteMemberByName, searchByKeyword } from './members';

/**
 * Lưới an toàn cuối mỗi lần chạy (scripts/sweep.ts gọi): tìm hội viên test DO CHÍNH LẦN CHẠY ĐÓ tạo mà còn sót, xoá đi.
 * Mẫu tên phải khớp với tên trong projects/demo-members/testdata/mb02-member-management/*.json (rules/test-data.md) — đổi mẫu tên ở testdata thì sửa cả PATTERNS.
 * Chỉ đụng tên đúng mẫu data test của dự án VÀ có ngày-giờ nằm trong khoảng thời gian chạy (±2 phút) —
 * không đụng hội viên có sẵn của site, không đụng data của lần chạy khác / người khác.
 */
const PATTERNS: { search: string; re: RegExp }[] = [
  // MB009-<MMDD>-<HHmmss> / MB013-<MMDD>-<HHmmss>  (testdata MB02-009 / MB02-013: 'MB0xx-{stamp}')
  { search: 'MB0', re: /^MB0\d{2}-(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/ },
];

function stampOf(name: string, re: RegExp, year: number): Date | null {
  const m = name.match(re);
  if (!m) return null;
  const [, mo, d, h, mi, s] = m.map(Number);
  return new Date(year, mo - 1, d, h, mi, s);
}

/** Tên cột Name của từng dòng đang hiện (lấy từ kho element, không viết locator tay) */
async function names(page: Page): Promise<string[]> {
  return (await MemberList.memberRows(page).allInnerTexts()).map(r => r.split('\t')[0].trim());
}

/** Trả về danh sách tên đã xoá (hoặc sẽ xoá nếu dryRun). */
export async function sweep(page: Page, from: Date, to: Date, dryRun = false): Promise<string[]> {
  const lo = from.getTime() - 120_000;
  const hi = to.getTime() + 120_000;
  const found: string[] = [];
  for (const p of PATTERNS) {
    await page.goto('/members');
    await searchByKeyword(page, p.search);
    for (const n of await names(page)) {
      const t = stampOf(n, p.re, from.getFullYear());
      if (t && t.getTime() >= lo && t.getTime() <= hi && !found.includes(n)) found.push(n);
    }
  }
  if (!dryRun) for (const n of found) await deleteMemberByName(page, n);
  return found;
}
