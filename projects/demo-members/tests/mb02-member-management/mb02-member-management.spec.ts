// tc: projects/demo-members/testcases/mb02-member-management/MB02 - Member management.md — mục MB02 - Member management
// screen: MB02 - Member management
// plan: projects/demo-members/plans/mb02-member-management/plan.md
//
// - MB02-004 / 019 / 020 là MANUAL (TC cũ trùng MB02-002; so với design; "dễ đọc") nên không có script.
// - MB02-018 chờ bản có chức năng xuất CSV (spec: chưa có) → pendingTC.
// - MB02-015 … 017 dùng vai trò User: đăng nhập bằng form trong phiên trắng (không đụng phiên admin đã lưu).
import { test, expect } from '../../../../common/test';
import { attachEvidence } from '../../../../common/utils/evidence';
import { onCleanup, useCleanup } from '../../../../common/utils/cleanup';
import { expectEach } from '../../../../common/utils/expect-each';
import { expectLoggedIn } from '../../../../common/utils/precondition';
import { pendingTC } from '../../../../common/utils/skip-evidence';
import { testData } from '../../../../common/utils/test-data';
import { Common } from '../../_auto/locators/common';
import { Forbidden } from '../../_auto/locators/forbidden';
import { MemberCreate } from '../../_auto/locators/member-create';
import { MemberList } from '../../_auto/locators/member-list';
import { createMember, credentials, deleteMemberByName, expectSeedBase, loginWithForm, openMembers, searchByKeyword, visibleNames } from '../../_auto/pages/members';

useCleanup();
const LIST_PRE = 'The user has logged in as Admin and is on the Member list screen {Domain}/members';
const USER_PRE = 'The user has logged in as User (not Admin) and is on the Member list screen {Domain}/members';
const CREATE_PRE = 'The user is on the Create member screen {Domain}/members/new';
const SEED_PRE = 'Exactly 23 members exist (the site data)';
const D = (key: string) => testData('mb02-member-management', key);

test('MB02-001 Admin can open the Member list from the [Members] menu', async ({ page }) => {
  await test.step(`Pre-Condition: ${LIST_PRE}`, async () => {
    await expectLoggedIn(page);
    await page.goto('/password');
  });
  await test.step('1. Click [Members] on the main menu', async () => {
    await Common.membersMenuLink(page).click();
  });
  await test.step('Expected: The URL is {Domain}/members and the heading "Member management" is displayed', async () => {
    await expect(page).toHaveURL(url => url.pathname === '/members');
    await expect(MemberList.heading(page)).toBeVisible();
    await attachEvidence(page, 'evidence-MB02-001-1');
  });
});

test('MB02-002 the list shows 10 members per page with the page indicator', async ({ page }) => {
  await test.step(`Pre-Condition: ${LIST_PRE}. ${SEED_PRE}`, async () => {
    await expectLoggedIn(page);
    await expectSeedBase(page);
    await openMembers(page);
  });
  await test.step('1. Check the table rows', async () => {
    await MemberList.memberRows(page).first().waitFor();
  });
  await test.step('2. Check the page indicator', async () => {
    await MemberList.pageIndicator(page).waitFor();
  });
  await test.step('Expected: 10 rows are displayed and the indicator shows "Page 1 of 3"', async () => {
    await expect(MemberList.memberRows(page)).toHaveCount(10);
    await expect(MemberList.pageIndicator(page)).toHaveText(/Page 1 of 3/);
    await attachEvidence(page, 'evidence-MB02-002-1');
  });
});

test('MB02-003 the [Next] link moves to page 2', async ({ page }) => {
  await test.step(`Pre-Condition: ${LIST_PRE}. ${SEED_PRE}`, async () => {
    await expectLoggedIn(page);
    await expectSeedBase(page);
    await openMembers(page);
  });
  await test.step('1. Click [Next]', async () => {
    await MemberList.nextLink(page).click();
  });
  await test.step('Expected: The indicator shows "Page 2 of 3"', async () => {
    await expect(MemberList.pageIndicator(page)).toHaveText(/Page 2 of 3/);
    await attachEvidence(page, 'evidence-MB02-003-1');
  });
});

test('MB02-005 searching by part of a name shows the matching members', async ({ page }) => {
  const d = D('MB02-005');
  await test.step(`Pre-Condition: ${LIST_PRE}`, async () => {
    await expectLoggedIn(page);
    await openMembers(page);
  });
  await test.step('1. Enter the keyword in [Keyword]', async () => {
    await MemberList.keywordInput(page).fill(d.keyword);
  });
  await test.step('2. Click [Search]', async () => {
    await MemberList.searchButton(page).click();
    await page.waitForURL(url => url.searchParams.get('keyword') === d.keyword);
  });
  await test.step('Expected: 2 rows are displayed: "Yamamoto Hina" and "Yamada Taro"', async () => {
    await expect(MemberList.memberRows(page)).toHaveCount(2);
    expect(await visibleNames(page)).toEqual(expect.arrayContaining([d.expected1, d.expected2]));
    await attachEvidence(page, 'evidence-MB02-005-1');
  });
});

test('MB02-006 the search is not case-sensitive', async ({ page }) => {
  const d = D('MB02-006');
  await test.step(`Pre-Condition: ${LIST_PRE}`, async () => {
    await expectLoggedIn(page);
    await openMembers(page);
  });
  await test.step('1. Enter the keyword in [Keyword]', async () => {
    await MemberList.keywordInput(page).fill(d.keyword);
  });
  await test.step('2. Click [Search]', async () => {
    await MemberList.searchButton(page).click();
    await page.waitForURL(url => url.searchParams.get('keyword') === d.keyword);
  });
  await test.step('Expected: Only 1 row "Sato Aiko" is displayed', async () => {
    await expect(MemberList.memberRows(page)).toHaveCount(1);
    expect(await visibleNames(page)).toEqual([d.expectedName]);
    await attachEvidence(page, 'evidence-MB02-006-1');
  });
});

test('MB02-007 searching with a keyword that matches nothing shows "No data"', async ({ page }) => {
  const d = D('MB02-007');
  await test.step(`Pre-Condition: ${LIST_PRE}`, async () => {
    await expectLoggedIn(page);
    await openMembers(page);
  });
  await test.step('1. Enter the keyword in [Keyword]', async () => {
    await MemberList.keywordInput(page).fill(d.keyword);
  });
  await test.step('2. Click [Search]', async () => {
    await MemberList.searchButton(page).click();
    await page.waitForURL(url => url.searchParams.get('keyword') === d.keyword);
  });
  await test.step('Expected: The text "No data" is displayed', async () => {
    await expect(MemberList.noData(page)).toBeVisible();
    await attachEvidence(page, 'evidence-MB02-007-1');
  });
});

test('MB02-008 filtering by status "Inactive" shows only inactive members', async ({ page }) => {
  await test.step(`Pre-Condition: ${LIST_PRE}`, async () => {
    await expectLoggedIn(page);
    await openMembers(page);
  });
  await test.step('1. Select "Inactive" in [Status]', async () => {
    await MemberList.statusSelect(page).selectOption('Inactive');
  });
  await test.step('2. Click [Search]', async () => {
    await MemberList.searchButton(page).click();
    await page.waitForURL(url => url.searchParams.get('status') === 'Inactive');
  });
  await test.step('Expected: Every row in the table has the status "Inactive"', async () => {
    // expectEach: khi sai, ảnh lúc fail khoanh đỏ đúng các dòng không phải Inactive
    await expectEach(MemberList.statusCells(page), t => t === 'Inactive', 'Every row in the table has the status "Inactive"');
    await attachEvidence(page, 'evidence-MB02-008-1');
  });
});

test('MB02-009 Admin can create a member with valid values', async ({ page }) => {
  const d = D('MB02-009');
  await test.step(`Pre-Condition: ${LIST_PRE}`, async () => {
    await expectLoggedIn(page);
    await openMembers(page);
  });
  onCleanup(`Delete member ${d.name}`, () => deleteMemberByName(page, d.name));
  await test.step('1. Click [Create member]', async () => {
    await MemberList.createLink(page).click();
  });
  await test.step('2. Enter [Name] and [Email]', async () => {
    await MemberCreate.nameInput(page).fill(d.name);
    await MemberCreate.emailInput(page).fill(d.email);
  });
  await test.step('3. Click [Save]', async () => {
    await MemberCreate.saveButton(page).click();
  });
  await test.step('Expected: The list is displayed with the message "Member created"', async () => {
    await expect(page).toHaveURL(url => url.pathname === '/members');
    await expect(MemberList.toast(page)).toHaveText('Member created');
    await attachEvidence(page, 'evidence-MB02-009-1');
  });
});

test('MB02-010 creating a member with an empty name shows an error', async ({ page }) => {
  const d = D('MB02-010');
  await test.step(`Pre-Condition: ${CREATE_PRE}`, async () => {
    await expectLoggedIn(page);
    await page.goto('/members/new');
    await MemberCreate.heading(page).waitFor();
  });
  await test.step('1. Leave [Name] empty', async () => {
    await expect(MemberCreate.nameInput(page)).toHaveValue('');
  });
  await test.step('2. Enter [Email]', async () => {
    await MemberCreate.emailInput(page).fill(d.email);
  });
  await test.step('3. Click [Save]', async () => {
    await MemberCreate.saveButton(page).click();
  });
  await test.step('Expected: The error "Name is required" is displayed', async () => {
    await expect(MemberCreate.errorAlert(page).filter({ hasText: 'Name is required' })).toBeVisible();
    await attachEvidence(page, 'evidence-MB02-010-1');
  });
});

test('MB02-011 creating a member with an invalid email shows an error', async ({ page }) => {
  const d = D('MB02-011');
  await test.step(`Pre-Condition: ${CREATE_PRE}`, async () => {
    await expectLoggedIn(page);
    await page.goto('/members/new');
    await MemberCreate.heading(page).waitFor();
  });
  await test.step('1. Enter [Name]', async () => {
    await MemberCreate.nameInput(page).fill(d.name);
  });
  await test.step('2. Enter "abc" in [Email]', async () => {
    await MemberCreate.emailInput(page).fill(d.email);
  });
  await test.step('3. Click [Save]', async () => {
    await MemberCreate.saveButton(page).click();
  });
  await test.step('Expected: The error "Email format is invalid" is displayed', async () => {
    await expect(MemberCreate.errorAlert(page).filter({ hasText: 'Email format is invalid' })).toBeVisible();
    await attachEvidence(page, 'evidence-MB02-011-1');
  });
});

test('MB02-012 creating a member with an existing email shows an error', async ({ page }) => {
  const d = D('MB02-012');
  let existing = '';
  await test.step(`Pre-Condition: ${CREATE_PRE}. A member exists (email taken from the first row of the list)`, async () => {
    await expectLoggedIn(page);
    await openMembers(page);
    existing = (await MemberList.memberRows(page).first().innerText()).split('\t')[1].trim();
    await page.goto('/members/new');
    await MemberCreate.heading(page).waitFor();
  });
  await test.step('1. Enter [Name]', async () => {
    await MemberCreate.nameInput(page).fill(d.name);
  });
  await test.step('2. Enter the email of an existing member', async () => {
    await MemberCreate.emailInput(page).fill(existing);
  });
  await test.step('3. Click [Save]', async () => {
    await MemberCreate.saveButton(page).click();
  });
  await test.step('Expected: The error "This email already exists" is displayed', async () => {
    await expect(MemberCreate.errorAlert(page).filter({ hasText: 'This email already exists' })).toBeVisible();
    await attachEvidence(page, 'evidence-MB02-012-1');
  });
});

test('MB02-013 [OK] in the delete dialog removes the member', async ({ page }) => {
  const d = D('MB02-013');
  await test.step('Pre-Condition: The member to delete was created by this test case', async () => {
    await expectLoggedIn(page);
    onCleanup(`Delete member ${d.name} (if it still exists)`, () => deleteMemberByName(page, d.name));
    await createMember(page, d.name, d.email);
    await openMembers(page, `?keyword=${encodeURIComponent(d.name)}`);
    await expect(MemberList.rowByName(page, d.name)).toBeVisible();
  });
  await test.step('1. Click [Delete] on the row of the member', async () => {
    page.once('dialog', dialog => dialog.accept());
    await MemberList.deleteButtonOfRow(page, d.name).click();
  });
  await test.step('2. Click [OK] in the dialog', async () => {
    await expect(MemberList.toast(page)).toHaveText('Member deleted');
  });
  await test.step('Expected: The row disappears and the message "Member deleted" is displayed', async () => {
    await expect(MemberList.rowByName(page, d.name)).toHaveCount(0);
    await expect(MemberList.toast(page)).toHaveText('Member deleted');
    await attachEvidence(page, 'evidence-MB02-013-1');
  });
});

test('MB02-014 [Cancel] in the delete dialog keeps the member', async ({ page }) => {
  const d = D('MB02-014');
  await test.step(`Pre-Condition: ${LIST_PRE}. The member "${d.name}" exists`, async () => {
    await expectLoggedIn(page);
    await openMembers(page, `?keyword=${encodeURIComponent(d.name)}`);
    await expect(MemberList.rowByName(page, d.name), `Data nền: hội viên "${d.name}" không có trên môi trường`).toBeVisible();
  });
  await test.step(`1. Click [Delete] on the row "${d.name}"`, async () => {
    page.once('dialog', dialog => dialog.dismiss());
    await MemberList.deleteButtonOfRow(page, d.name).click();
  });
  await test.step('2. Click [Cancel] in the dialog', async () => {
    await expect(MemberList.heading(page)).toBeVisible();
  });
  await test.step(`Expected: The row "${d.name}" is still displayed`, async () => {
    await expect(MemberList.rowByName(page, d.name)).toBeVisible();
    await attachEvidence(page, 'evidence-MB02-014-1');
  });
});

test.describe('logged in as User', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  const asUser = async (page: import('@playwright/test').Page) => {
    const u = credentials('user');
    await loginWithForm(page, u.email, u.password);
    await expect(MemberList.heading(page)).toBeVisible();
  };

  test('MB02-015 User does not see the [Create member] link', async ({ page }) => {
    await test.step(`Pre-Condition: ${USER_PRE}`, async () => {
      await asUser(page);
    });
    await test.step('1. Check the area above the table', async () => {
      await expect(MemberList.searchButton(page)).toBeVisible();
    });
    await test.step('Expected: The [Create member] link is not displayed', async () => {
      await expect(MemberList.createLink(page)).toHaveCount(0);
      await attachEvidence(page, 'evidence-MB02-015-1');
    });
  });

  test('MB02-016 User does not see the [Delete] buttons', async ({ page }) => {
    await test.step(`Pre-Condition: ${USER_PRE}`, async () => {
      await asUser(page);
    });
    await test.step('1. Check the last column of the table', async () => {
      await expect(MemberList.memberRows(page).first()).toBeVisible();
    });
    await test.step('Expected: No [Delete] button is displayed', async () => {
      await expect(MemberList.deleteButtons(page)).toHaveCount(0);
      await attachEvidence(page, 'evidence-MB02-016-1');
    });
  });

  test('MB02-017 User opening the Create member URL directly sees an error', async ({ page }) => {
    await test.step(`Pre-Condition: ${USER_PRE}`, async () => {
      await asUser(page);
    });
    await test.step('1. Go to url {Domain}/members/new', async () => {
      await page.goto('/members/new');
    });
    await test.step('Expected: The text "403 Forbidden" is displayed', async () => {
      await expect(Forbidden.heading(page)).toBeVisible();
      await attachEvidence(page, 'evidence-MB02-017-1');
    });
  });
});

test('MB02-018 the member list can be exported to CSV', async () => {
  pendingTC('Waiting FE: the [Export CSV] button is not in this version (spec: no CSV export)');
});
