// SINH TỰ ĐỘNG từ projects/demo-members/_auto/elements/member-list.md — không sửa tay (npm run elements build).
import type { Page } from '@playwright/test';

export const MemberList = {
  /** MemberList-01 Form — Member management / Tiêu đề màn */
  heading: (page: Page) => page.getByRole('heading', { name: 'Member management' }),
  /** MemberList-02 Tìm kiếm — Keyword / Ô Keyword */
  keywordInput: (page: Page) => page.getByRole('textbox', { name: 'Keyword' }),
  /** MemberList-03 Tìm kiếm — Status / Ô chọn Status */
  statusSelect: (page: Page) => page.getByRole('combobox', { name: 'Status' }),
  /** MemberList-04 Tìm kiếm — Search / Nút Search */
  searchButton: (page: Page) => page.getByRole('button', { name: 'Search' }),
  /** MemberList-05 Danh sách — Create member / Link Create member */
  createLink: (page: Page) => page.getByRole('link', { name: 'Create member' }),
  /** MemberList-06 Danh sách — (các dòng) / Các dòng hội viên */
  memberRows: (page: Page) => page.locator('tbody').getByRole('row'),
  /** MemberList-07 Danh sách — Status (cột) / Ô trạng thái của từng dòng */
  statusCells: (page: Page) => page.locator('tbody tr td:nth-child(3)'),
  /** MemberList-08 Danh sách — Delete / Nút Delete của dòng */
  deleteButtons: (page: Page) => page.getByRole('button', { name: 'Delete' }),
  /** MemberList-09 Phân trang — Page X of Y / Chỉ số trang */
  pageIndicator: (page: Page) => page.getByText(/Page \d+ of \d+/),
  /** MemberList-10 Phân trang — Next / Link Next */
  nextLink: (page: Page) => page.getByRole('link', { name: 'Next' }),
  /** MemberList-11 Phân trang — Previous / Link Previous */
  previousLink: (page: Page) => page.getByRole('link', { name: 'Previous' }),
  /** MemberList-12 Form [search-empty] — No data / Chữ "No data" khi không có kết quả */
  noData: (page: Page) => page.getByText('No data'),
  /** MemberList-13 Thông báo — (toast) / Thông báo sau khi tạo / xoá */
  toast: (page: Page) => page.getByRole('status'),
  /** MemberList-14 Danh sách — (tên hội viên của dòng) / Dòng theo tên hội viên (phụ thuộc dữ liệu) */
  rowByName: (page: Page, value: string) => page.getByRole('row').filter({ hasText: `${value}` }),
  /** MemberList-15 Danh sách — Delete / Nút Delete của dòng theo tên hội viên (phụ thuộc dữ liệu) */
  deleteButtonOfRow: (page: Page, value: string) => page.getByRole('row').filter({ hasText: `${value}` }).getByRole('button', { name: 'Delete' }),
};
