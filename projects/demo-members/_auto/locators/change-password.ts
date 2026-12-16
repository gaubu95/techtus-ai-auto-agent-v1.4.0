// SINH TỰ ĐỘNG từ projects/demo-members/_auto/elements/change-password.md — không sửa tay (npm run elements build).
import type { Page } from '@playwright/test';

export const ChangePassword = {
  /** ChangePassword-01 Form — Change password / Tiêu đề màn */
  heading: (page: Page) => page.getByRole('heading', { name: 'Change password' }),
  /** ChangePassword-02 Form — Current password / Ô Current password */
  currentPasswordInput: (page: Page) => page.getByRole('textbox', { name: 'Current password' }),
  /** ChangePassword-03 Form — New password / Ô New password */
  newPasswordInput: (page: Page) => page.getByRole('textbox', { name: 'New password', exact: true }),
  /** ChangePassword-04 Form — Confirm new password / Ô Confirm new password */
  confirmPasswordInput: (page: Page) => page.getByRole('textbox', { name: 'Confirm new password' }),
  /** ChangePassword-05 Form — Update / Nút Update */
  updateButton: (page: Page) => page.getByRole('button', { name: 'Update' }),
  /** ChangePassword-06 Form [empty-submit] — (câu lỗi) / Câu báo lỗi (nhiều dòng) */
  errorAlert: (page: Page) => page.getByRole('alert'),
  /** ChangePassword-07 Thông báo — (thành công) / Thông báo Password updated */
  successMessage: (page: Page) => page.getByRole('status'),
};
