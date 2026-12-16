// Thao tác dùng chung của site DEMO-MEMBERS — viết 1 lần, các TC dùng chung. Locator lấy từ kho element (locators/).
import { expect, type Page } from '@playwright/test';
import { loadProjectConfig } from '../../../../project-config';
import { ChangePassword } from '../locators/change-password';
import { Common } from '../locators/common';
import { MemberCreate } from '../locators/member-create';
import { MemberList } from '../locators/member-list';
import { SignIn } from '../locators/sign-in';

/** Tài khoản theo vai trò (admin / user), đọc từ projects/demo-members/.env — không ghi mật khẩu vào TC, test data hay report */
export function credentials(role: 'admin' | 'user'): { email: string; password: string } {
  const a = loadProjectConfig().accounts?.[role];
  if (!a) throw new Error(`config.json has no account "${role}"`);
  return { email: process.env[a.user] ?? '', password: process.env[a.password] ?? '' };
}

/** Đăng nhập bằng form (như người dùng) — cho TC cần phiên RIÊNG hoặc vai trò khác phiên đã lưu */
export async function loginWithForm(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await SignIn.emailInput(page).fill(email);
  await SignIn.passwordInput(page).fill(password);
  await SignIn.signInButton(page).click();
}

/** Mở màn Change password và chờ tải xong */
export async function openChangePassword(page: Page): Promise<void> {
  await page.goto('/password');
  await ChangePassword.heading(page).waitFor();
}

/** Điền 3 ô của màn Change password và bấm Update */
export async function submitPasswordForm(page: Page, current: string, next: string, confirm: string): Promise<void> {
  await ChangePassword.currentPasswordInput(page).fill(current);
  await ChangePassword.newPasswordInput(page).fill(next);
  await ChangePassword.confirmPasswordInput(page).fill(confirm);
  await ChangePassword.updateButton(page).click();
}

/** Dọn data sau TC đổi mật khẩu thật: nếu mật khẩu đã đổi thì đổi lại giá trị cũ; chưa đổi (TC fail trước bước Update) thì không làm gì. Trả câu mô tả cho report */
export async function restorePasswordIfChanged(page: Page, changed: string, original: string): Promise<string> {
  await openChangePassword(page);
  await submitPasswordForm(page, changed, original, original);
  const ok = await ChangePassword.successMessage(page).isVisible().catch(() => false);
  return ok ? 'đã đổi lại mật khẩu cũ' : 'mật khẩu chưa bị đổi, không cần đổi lại';
}

// ---- Màn Member management ----
/** Mở danh sách hội viên (có thể kèm từ khoá / trang) và chờ tải xong */
export async function openMembers(page: Page, query = ''): Promise<void> {
  await page.goto(`/members${query}`);
  await MemberList.heading(page).waitFor();
}

/** Tên các hội viên đang hiện trên trang (cột Name của từng dòng) */
export async function visibleNames(page: Page): Promise<string[]> {
  const rows = await MemberList.memberRows(page).allInnerTexts();
  return rows.map(r => r.split('\t')[0].trim());
}

/** Tìm bằng ô Keyword + nút Search (như người dùng), chờ danh sách mới hiện */
export async function searchByKeyword(page: Page, keyword: string): Promise<void> {
  await MemberList.keywordInput(page).fill(keyword);
  await MemberList.searchButton(page).click();
  await page.waitForURL(url => url.searchParams.get('keyword') === keyword);
  await MemberList.heading(page).waitFor();
}

/** Pre-Condition "23 hội viên có sẵn của site": trang 3 có đúng 3 dòng và chỉ số "Page 3 of 3" (10 + 10 + 3) */
export async function expectSeedBase(page: Page): Promise<void> {
  await openMembers(page, '?page=3');
  await expect(MemberList.pageIndicator(page)).toHaveText(/Page 3 of 3/);
  expect(await visibleNames(page), 'Data nền phải đúng 23 hội viên (trang 3 có 3 dòng)').toHaveLength(3);
}

/** Tạo hội viên bằng màn Create member (như người dùng): mở màn → nhập → Save, chờ thông báo thành công */
export async function createMember(page: Page, name: string, email: string): Promise<void> {
  await page.goto('/members/new');
  await MemberCreate.nameInput(page).fill(name);
  await MemberCreate.emailInput(page).fill(email);
  await MemberCreate.saveButton(page).click();
  await expect(MemberList.toast(page)).toHaveText('Member created');
}

/** Xoá hội viên theo ĐÚNG tên (tìm theo từ khoá, không bao giờ lấy "dòng đầu"). Trả câu mô tả cho report */
export async function deleteMemberByName(page: Page, name: string): Promise<string> {
  await openMembers(page, `?keyword=${encodeURIComponent(name)}`);
  if ((await MemberList.rowByName(page, name).count()) === 0) return `nothing to clean up (${name})`;
  page.once('dialog', d => d.accept());
  await MemberList.deleteButtonOfRow(page, name).click();
  await expect(MemberList.toast(page)).toHaveText('Member deleted');
  await openMembers(page, `?keyword=${encodeURIComponent(name)}`);
  await expect(MemberList.noData(page)).toBeVisible();
  return `deleted ${name}`;
}

export { Common };
