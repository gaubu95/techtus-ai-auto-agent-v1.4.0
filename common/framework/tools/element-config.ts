/**
 * Kiểu cấu hình kho element: projects/<dự án>/_auto/elements.config.ts (danh sách màn + trạng thái cần chụp).
 * Nguồn: framework của PhuNX (branch phunx/ai-agent, framework/tools/project-config.ts), đã bỏ phần account / login —
 * repo này dùng phiên đăng nhập đã lưu (projects/<dự án>/.auth/session.json, common/utils/session.ts).
 */
import type { Browser, Page, Locator } from '@playwright/test';
import { httpCredentials, loadProjectConfig, projectDir } from '../../../project-config';

export type PageState = {
  /** Mã trạng thái, viết thường không dấu, vd 'dlg-create'. Dùng trong tên file snapshot và cột Khu vực của kho element */
  key: string;
  label: string;
  /** Thao tác mở trạng thái — CHỈ ĐỌC, không lưu / xoá / gửi form */
  open: (page: Page) => Promise<void>;
  /** Element xuất hiện khi trạng thái đã mở */
  ready: (page: Page) => Locator;
};

export type ElementPage = {
  /** Mã page: tên tiếng Anh viết liền, chữ đầu mỗi từ viết hoa, đọc là hiểu (vd 'TagList'), trùng "Mã page" trong kho element */
  code: string;
  /** Tên file kho element / snapshot, vd 'tags' */
  key: string;
  path: string;
  ready: (page: Page) => Locator;
  states?: PageState[];
  /** true = trang chỉ xem được khi CHƯA đăng nhập (vd. màn đăng nhập): công cụ mở trang bằng trình duyệt sạch, không nạp phiên đã lưu (vẫn dùng Basic Auth nếu dự án có) */
  anonymous?: boolean;
};

export type ElementsConfig = { pages: ElementPage[] };

export function loadElementsConfig(): { config: ElementsConfig; dir: string } {
  const name = process.env.PROJECT;
  if (!name) throw new Error('Thiếu PROJECT');
  const dir = projectDir(name);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require(`${dir}/_auto/elements.config.ts`);
  return { config: mod.default ?? mod.config, dir };
}

/**
 * Page dùng để mở trang `p`: trang thường dùng page của fixture (đã nạp phiên đăng nhập); trang `anonymous` mở trong context mới không có phiên.
 * Gọi `close()` khi xong (với trang thường không làm gì).
 */
export async function pageFor(browser: Browser, page: Page, p: ElementPage): Promise<{ page: Page; close: () => Promise<void> }> {
  if (!p.anonymous) return { page, close: async () => {} };
  const project = loadProjectConfig();
  const ctx = await browser.newContext({ baseURL: project.baseURL, httpCredentials: httpCredentials(project), storageState: { cookies: [], origins: [] } });
  return { page: await ctx.newPage(), close: () => ctx.close() };
}

export function selectPages(config: ElementsConfig): ElementPage[] {
  const only = process.env.PAGE;
  if (!only) return config.pages;
  const wanted = only.split(',').map(s => s.trim());
  return config.pages.filter(p => wanted.includes(p.code) || wanted.includes(p.key));
}
