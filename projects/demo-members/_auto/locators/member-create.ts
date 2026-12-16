// SINH TỰ ĐỘNG từ projects/demo-members/_auto/elements/member-create.md — không sửa tay (npm run elements build).
import type { Page } from '@playwright/test';

export const MemberCreate = {
  /** MemberCreate-01 Form — Create member / Tiêu đề màn */
  heading: (page: Page) => page.getByRole('heading', { name: 'Create member' }),
  /** MemberCreate-02 Form — Name / Ô Name */
  nameInput: (page: Page) => page.getByRole('textbox', { name: 'Name' }),
  /** MemberCreate-03 Form — Email / Ô Email */
  emailInput: (page: Page) => page.getByRole('textbox', { name: 'Email' }),
  /** MemberCreate-04 Form — Save / Nút Save */
  saveButton: (page: Page) => page.getByRole('button', { name: 'Save' }),
  /** MemberCreate-05 Form [empty-submit] — (câu lỗi) / Câu báo lỗi (tên / email) */
  errorAlert: (page: Page) => page.getByRole('alert'),
};
