// SINH TỰ ĐỘNG từ projects/demo-members/_auto/elements/sign-in.md — không sửa tay (npm run elements build).
import type { Page } from '@playwright/test';

export const SignIn = {
  /** SignIn-01 Form — Sign in / Tiêu đề màn */
  heading: (page: Page) => page.getByRole('heading', { name: 'Sign in' }),
  /** SignIn-02 Form — Email / Ô Email */
  emailInput: (page: Page) => page.getByRole('textbox', { name: 'Email' }),
  /** SignIn-03 Form — Password / Ô Password */
  passwordInput: (page: Page) => page.getByRole('textbox', { name: 'Password' }),
  /** SignIn-04 Form — Sign in / Nút Sign in */
  signInButton: (page: Page) => page.getByRole('button', { name: 'Sign in' }),
  /** SignIn-05 Form [after-wrong-login] — (câu lỗi) / Câu báo lỗi đăng nhập / bắt buộc nhập */
  errorAlert: (page: Page) => page.getByRole('alert'),
};
