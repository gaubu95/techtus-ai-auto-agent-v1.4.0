// SINH TỰ ĐỘNG từ projects/demo-members/_auto/elements/common.md — không sửa tay (npm run elements build).
import type { Page } from '@playwright/test';

export const Common = {
  /** Common-01 Menu chính — Main / Khung menu chính */
  mainNav: (page: Page) => page.getByRole('navigation', { name: 'Main' }),
  /** Common-02 Menu chính — Members / Link Members */
  membersMenuLink: (page: Page) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Members' }),
  /** Common-03 Menu chính — Change password / Link Change password */
  changePasswordMenuLink: (page: Page) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Change password' }),
  /** Common-04 Menu chính — Logout / Nút Logout */
  logoutButton: (page: Page) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Logout' }),
};
