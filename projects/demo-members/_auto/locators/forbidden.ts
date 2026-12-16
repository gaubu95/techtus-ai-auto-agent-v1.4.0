// SINH TỰ ĐỘNG từ projects/demo-members/_auto/elements/forbidden.md — không sửa tay (npm run elements build).
import type { Page } from '@playwright/test';

export const Forbidden = {
  /** Forbidden-01 Nội dung — 403 Forbidden / Tiêu đề trang không có quyền */
  heading: (page: Page) => page.getByRole('heading', { name: '403 Forbidden' }),
  /** Forbidden-02 Nội dung — You do not have permission to open this page. / Câu giải thích không có quyền */
  message: (page: Page) => page.getByText('You do not have permission to open this page.'),
};
