// Che dữ liệu nhạy cảm (email, số điện thoại, ô riêng của dự án) trên ảnh bằng chứng: ảnh EVD của TC, ảnh khoanh đỏ lúc fail, ảnh lỗi API.
// Mặc định KHÔNG che gì (dự án không khai thì ảnh y như trước). Bật ở config.json của dự án:
//   "maskEvidence": { "selectors": ["[data-testid=user-email]", "input[name=phone]"], "patterns": ["email", "phone"] }
// selectors = ô / vùng luôn che (kể cả giá trị trong ô nhập, mà `patterns` không thấy được); patterns = che mọi chữ trên trang trông như email / số điện thoại.
// Dùng `mask` của Playwright: phủ màu lúc chụp, không đổi trang. Ảnh gốc của Playwright (test-failed-N.png, trace.zip trong report/raw/) không che, chỉ nằm trên máy.
import type { Locator, Page } from '@playwright/test';
import { loadProjectConfig } from '../../project-config';

const PATTERNS: Record<string, RegExp> = {
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
  phone: /\+?\d[\d\s().-]{8,}\d/,
};

export const MASK_COLOR = '#555555';

/** Các vùng cần che trên trang này; mảng rỗng nếu dự án không khai maskEvidence */
export function evidenceMask(page: Page): Locator[] {
  let cfg: { selectors?: string[]; patterns?: string[] } | undefined;
  try { cfg = loadProjectConfig().maskEvidence; } catch { return []; }
  if (!cfg) return [];
  return [
    ...(cfg.selectors ?? []).map(s => page.locator(s)),
    ...(cfg.patterns ?? []).filter(p => PATTERNS[p]).map(p => page.getByText(PATTERNS[p])),
  ];
}

/** Tuỳ chọn che cho page.screenshot(): rỗng khi không có gì để che */
export function maskOptions(page: Page): { mask?: Locator[]; maskColor?: string } {
  const mask = evidenceMask(page);
  return mask.length ? { mask, maskColor: MASK_COLOR } : {};
}
