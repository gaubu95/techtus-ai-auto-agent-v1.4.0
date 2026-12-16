// tc: projects/demo-members/testcases/mb01-login-and-password/MB01 - Login and password.md — mục MB01 - Login and password
// screen: MB01 - Login and password
// plan: projects/demo-members/plans/mb01-login-and-password/plan.md
//
// - MB01-001 … 005: chưa đăng nhập → dùng phiên trắng (không nạp phiên đã lưu). MB01-002 / 006 đăng nhập bằng form (phiên riêng, vì đăng xuất không được ảnh hưởng TC khác).
// - MB01-012 đổi mật khẩu THẬT của tài khoản admin → luôn đổi lại ở bước dọn data.
import { test, expect } from '../../../../common/test';
import { attachEvidence } from '../../../../common/utils/evidence';
import { onCleanup, useCleanup } from '../../../../common/utils/cleanup';
import { expectLoggedIn } from '../../../../common/utils/precondition';
import { testData } from '../../../../common/utils/test-data';
import { ChangePassword } from '../../_auto/locators/change-password';
import { Common } from '../../_auto/locators/common';
import { MemberList } from '../../_auto/locators/member-list';
import { SignIn } from '../../_auto/locators/sign-in';
import { credentials, loginWithForm, openChangePassword, restorePasswordIfChanged, submitPasswordForm } from '../../_auto/pages/members';

useCleanup();
const SIGN_IN_PRE = 'The user is not logged in and is on the Sign in screen {Domain}/login';
const PASSWORD_PRE = 'The user has logged in as Admin and is on the Change password screen {Domain}/password';
const D = (key: string) => testData('mb01-login-and-password', key);

test.describe('not logged in', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('MB01-001 Admin can sign in with a valid account', async ({ page }) => {
    await test.step(`Pre-Condition: ${SIGN_IN_PRE}`, async () => {
      await page.goto('/login');
      await expect(SignIn.heading(page)).toBeVisible();
    });
    await test.step('1. Enter the email and password', async () => {
      const a = credentials('admin');
      await SignIn.emailInput(page).fill(a.email);
      await SignIn.passwordInput(page).fill(a.password);
    });
    await test.step('2. Click [Sign in]', async () => {
      await SignIn.signInButton(page).click();
    });
    await test.step('Expected: The URL is {Domain}/members and the heading "Member management" is displayed', async () => {
      await expect(page).toHaveURL(url => url.pathname === '/members');
      await expect(MemberList.heading(page)).toBeVisible();
      await attachEvidence(page, 'evidence-MB01-001-1');
    });
  });

  test('MB01-002 User can sign in with a valid account', async ({ page }) => {
    await test.step(`Pre-Condition: ${SIGN_IN_PRE}`, async () => {
      await page.goto('/login');
      await expect(SignIn.heading(page)).toBeVisible();
    });
    await test.step('1. Enter the email and password', async () => {
      const u = credentials('user');
      await SignIn.emailInput(page).fill(u.email);
      await SignIn.passwordInput(page).fill(u.password);
    });
    await test.step('2. Click [Sign in]', async () => {
      await SignIn.signInButton(page).click();
    });
    await test.step('Expected: The URL is {Domain}/members and the heading "Member management" is displayed', async () => {
      await expect(page).toHaveURL(url => url.pathname === '/members');
      await expect(MemberList.heading(page)).toBeVisible();
      await attachEvidence(page, 'evidence-MB01-002-1');
    });
  });

  test('MB01-003 signing in with an empty email shows an error', async ({ page }) => {
    await test.step(`Pre-Condition: ${SIGN_IN_PRE}`, async () => {
      await page.goto('/login');
      await expect(SignIn.heading(page)).toBeVisible();
    });
    await test.step('1. Leave [Email] empty', async () => {
      await expect(SignIn.emailInput(page)).toHaveValue('');
    });
    await test.step('2. Enter the password', async () => {
      await SignIn.passwordInput(page).fill(credentials('admin').password);
    });
    await test.step('3. Click [Sign in]', async () => {
      await SignIn.signInButton(page).click();
    });
    await test.step('Expected: The error "Email is required" is displayed', async () => {
      await expect(SignIn.errorAlert(page).filter({ hasText: 'Email is required' })).toBeVisible();
      await attachEvidence(page, 'evidence-MB01-003-1');
    });
  });

  test('MB01-004 signing in with an empty password shows an error', async ({ page }) => {
    await test.step(`Pre-Condition: ${SIGN_IN_PRE}`, async () => {
      await page.goto('/login');
      await expect(SignIn.heading(page)).toBeVisible();
    });
    await test.step('1. Enter the email', async () => {
      await SignIn.emailInput(page).fill(credentials('admin').email);
    });
    await test.step('2. Leave [Password] empty', async () => {
      await expect(SignIn.passwordInput(page)).toHaveValue('');
    });
    await test.step('3. Click [Sign in]', async () => {
      await SignIn.signInButton(page).click();
    });
    await test.step('Expected: The error "Password is required" is displayed', async () => {
      await expect(SignIn.errorAlert(page).filter({ hasText: 'Password is required' })).toBeVisible();
      await attachEvidence(page, 'evidence-MB01-004-1');
    });
  });

  test('MB01-005 signing in with a wrong password shows an error', async ({ page }) => {
    const d = D('MB01-005');
    await test.step(`Pre-Condition: ${SIGN_IN_PRE}`, async () => {
      await page.goto('/login');
      await expect(SignIn.heading(page)).toBeVisible();
    });
    await test.step('1. Enter the email and a wrong password', async () => {
      await SignIn.emailInput(page).fill(credentials('admin').email);
      await SignIn.passwordInput(page).fill(d.wrongPassword);
    });
    await test.step('2. Click [Sign in]', async () => {
      await SignIn.signInButton(page).click();
    });
    await test.step('Expected: The error "Invalid email or password" is displayed', async () => {
      await expect(SignIn.errorAlert(page).filter({ hasText: 'Invalid email or password' })).toBeVisible();
      await attachEvidence(page, 'evidence-MB01-005-1');
    });
  });

  test('MB01-006 [Logout] returns to the Sign in screen', async ({ page }) => {
    await test.step('Pre-Condition: The user has logged in as Admin and is on the Member list screen {Domain}/members (own session)', async () => {
      const a = credentials('admin');
      await loginWithForm(page, a.email, a.password);
      await expect(MemberList.heading(page)).toBeVisible();
    });
    await test.step('1. Click [Logout] on the main menu', async () => {
      await Common.logoutButton(page).click();
    });
    await test.step('Expected: The URL is {Domain}/login and the heading "Sign in" is displayed', async () => {
      await expect(page).toHaveURL(url => url.pathname === '/login');
      await expect(SignIn.heading(page)).toBeVisible();
      await attachEvidence(page, 'evidence-MB01-006-1');
    });
  });
});

test('MB01-007 an empty current password shows an error', async ({ page }) => {
  const d = D('MB01-007');
  await test.step(`Pre-Condition: ${PASSWORD_PRE}`, async () => {
    await expectLoggedIn(page);
    await openChangePassword(page);
  });
  await test.step('1. Leave [Current password] empty', async () => {
    await expect(ChangePassword.currentPasswordInput(page)).toHaveValue('');
  });
  await test.step('2. Enter the new password in [New password] and [Confirm new password]', async () => {
    await ChangePassword.newPasswordInput(page).fill(d.newPassword);
    await ChangePassword.confirmPasswordInput(page).fill(d.newPassword);
  });
  await test.step('3. Click [Update]', async () => {
    await ChangePassword.updateButton(page).click();
  });
  await test.step('Expected: The error "Current password is required" is displayed', async () => {
    await expect(ChangePassword.errorAlert(page).filter({ hasText: 'Current password is required' })).toBeVisible();
    await attachEvidence(page, 'evidence-MB01-007-1');
  });
});

test('MB01-008 a wrong current password shows an error', async ({ page }) => {
  const d = D('MB01-008');
  await test.step(`Pre-Condition: ${PASSWORD_PRE}`, async () => {
    await expectLoggedIn(page);
    await openChangePassword(page);
  });
  await test.step('1. Enter a wrong value in [Current password]', async () => {
    await ChangePassword.currentPasswordInput(page).fill(d.wrongCurrent);
  });
  await test.step('2. Enter a valid new password in both new fields', async () => {
    await ChangePassword.newPasswordInput(page).fill(d.newPassword);
    await ChangePassword.confirmPasswordInput(page).fill(d.newPassword);
  });
  await test.step('3. Click [Update]', async () => {
    await ChangePassword.updateButton(page).click();
  });
  await test.step('Expected: The error "Current password is incorrect" is displayed', async () => {
    await expect(ChangePassword.errorAlert(page).filter({ hasText: 'Current password is incorrect' })).toBeVisible();
    await attachEvidence(page, 'evidence-MB01-008-1');
  });
});

test('MB01-009 a new password shorter than 8 characters shows an error', async ({ page }) => {
  const d = D('MB01-009');
  await test.step(`Pre-Condition: ${PASSWORD_PRE}`, async () => {
    await expectLoggedIn(page);
    await openChangePassword(page);
  });
  await test.step('1. Enter the current password', async () => {
    await ChangePassword.currentPasswordInput(page).fill(credentials('admin').password);
  });
  await test.step('2. Enter a 7-character new password in both new fields', async () => {
    await ChangePassword.newPasswordInput(page).fill(d.newPassword);
    await ChangePassword.confirmPasswordInput(page).fill(d.newPassword);
  });
  await test.step('3. Click [Update]', async () => {
    await ChangePassword.updateButton(page).click();
  });
  await test.step('Expected: The error "New password must be at least 8 characters" is displayed', async () => {
    await expect(ChangePassword.errorAlert(page).filter({ hasText: 'New password must be at least 8 characters' })).toBeVisible();
    await attachEvidence(page, 'evidence-MB01-009-1');
  });
});

test('MB01-010 a different confirm password shows an error', async ({ page }) => {
  const d = D('MB01-010');
  await test.step(`Pre-Condition: ${PASSWORD_PRE}`, async () => {
    await expectLoggedIn(page);
    await openChangePassword(page);
  });
  await test.step('1. Enter the current password', async () => {
    await ChangePassword.currentPasswordInput(page).fill(credentials('admin').password);
  });
  await test.step('2. Enter a valid new password', async () => {
    await ChangePassword.newPasswordInput(page).fill(d.newPassword);
  });
  await test.step('3. Enter a different value in [Confirm new password]', async () => {
    await ChangePassword.confirmPasswordInput(page).fill(d.confirm);
  });
  await test.step('4. Click [Update]', async () => {
    await ChangePassword.updateButton(page).click();
  });
  await test.step('Expected: The error "Confirm password does not match" is displayed', async () => {
    await expect(ChangePassword.errorAlert(page).filter({ hasText: 'Confirm password does not match' })).toBeVisible();
    await attachEvidence(page, 'evidence-MB01-010-1');
  });
});

test('MB01-011 a new password equal to the current password shows an error', async ({ page }) => {
  await test.step(`Pre-Condition: ${PASSWORD_PRE}`, async () => {
    await expectLoggedIn(page);
    await openChangePassword(page);
  });
  await test.step('1. Enter the current password in [Current password] and in the new fields', async () => {
    await submitPasswordForm(page, credentials('admin').password, credentials('admin').password, credentials('admin').password);
  });
  await test.step('2. Click [Update]', async () => {
    await expect(ChangePassword.errorAlert(page).first()).toBeVisible();
  });
  await test.step('Expected: The error "New password must be different from the current password" is displayed', async () => {
    await expect(ChangePassword.errorAlert(page).filter({ hasText: 'New password must be different from the current password' })).toBeVisible();
    await attachEvidence(page, 'evidence-MB01-011-1');
  });
});

test('MB01-012 the password can be changed with valid values', async ({ page }) => {
  const d = D('MB01-012');
  const old = credentials('admin').password;
  await test.step(`Pre-Condition: ${PASSWORD_PRE}`, async () => {
    await expectLoggedIn(page);
    await openChangePassword(page);
  });
  // Đăng ký dọn data TRƯỚC khi đổi: dù TC fail giữa chừng, bước dọn vẫn thử đổi lại mật khẩu cũ
  onCleanup('Restore the old password of the admin account', () => restorePasswordIfChanged(page, d.newPassword, old));
  await test.step('1. Enter the current password', async () => {
    await ChangePassword.currentPasswordInput(page).fill(old);
  });
  await test.step('2. Enter a valid new password in both new fields', async () => {
    await ChangePassword.newPasswordInput(page).fill(d.newPassword);
    await ChangePassword.confirmPasswordInput(page).fill(d.newPassword);
  });
  await test.step('3. Click [Update]', async () => {
    await ChangePassword.updateButton(page).click();
  });
  await test.step('Expected: The message "Password updated" is displayed', async () => {
    await expect(ChangePassword.successMessage(page)).toHaveText('Password updated');
    await attachEvidence(page, 'evidence-MB01-012-1');
  });
});

test('MB01-013 the Change password screen shows its fields and button', async ({ page }) => {
  await test.step(`Pre-Condition: ${PASSWORD_PRE}`, async () => {
    await expectLoggedIn(page);
    await openChangePassword(page);
  });
  await test.step('1. Open the screen', async () => {
    await ChangePassword.heading(page).waitFor();
  });
  await test.step('Expected: The heading "Change password" and the fields [Current password], [New password], [Confirm new password] and the button [Update] are displayed', async () => {
    await expect(ChangePassword.heading(page)).toBeVisible();
    await expect(ChangePassword.currentPasswordInput(page)).toBeVisible();
    await expect(ChangePassword.newPasswordInput(page)).toBeVisible();
    await expect(ChangePassword.confirmPasswordInput(page)).toBeVisible();
    await expect(ChangePassword.updateButton(page)).toBeVisible();
    await attachEvidence(page, 'evidence-MB01-013-1');
  });
});
