# Báo cáo kiểm chứng locator — demo-members

Chạy lúc: 2026-10-18T14:31:23.582Z · Công cụ: `common/framework/tools/verify-elements.spec.ts`

## Tổng

| Loại | Tổng | OK | DANH SÁCH | NHIỀU | KHÔNG THẤY | LỖI |
|---|---|---|---|---|---|---|
| chính | 34 | 27 | 2 | 2 | 3 | 0 |
| dự phòng | 0 | 0 | 0 | 0 | 0 | 0 |

## Chi tiết

| File | Mã | Loại | Kết quả | Số lượng | Locator |
|---|---|---|---|---|---|
| change-password.md | ChangePassword-01 | chính | OK | 1 | `page.getByRole('heading', { name: 'Change password' })` |
| change-password.md | ChangePassword-02 | chính | OK | 1 | `page.getByRole('textbox', { name: 'Current password' })` |
| change-password.md | ChangePassword-03 | chính | OK | 1 | `page.getByRole('textbox', { name: 'New password', exact: true })` |
| change-password.md | ChangePassword-04 | chính | OK | 1 | `page.getByRole('textbox', { name: 'Confirm new password' })` |
| change-password.md | ChangePassword-05 | chính | OK | 1 | `page.getByRole('button', { name: 'Update' })` |
| change-password.md | ChangePassword-07 | chính | KHÔNG THẤY | 0 | `page.getByRole('status')` |
| change-password.md | ChangePassword-06 | chính | NHIỀU | 2 | `page.getByRole('alert')` |
| common.md | Common-01 | chính | OK | 1 | `page.getByRole('navigation', { name: 'Main' })` |
| common.md | Common-02 | chính | OK | 1 | `page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Members' })` |
| common.md | Common-03 | chính | OK | 1 | `page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Change password' })` |
| common.md | Common-04 | chính | OK | 1 | `page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Logout' })` |
| member-create.md | MemberCreate-01 | chính | OK | 1 | `page.getByRole('heading', { name: 'Create member' })` |
| member-create.md | MemberCreate-02 | chính | OK | 1 | `page.getByRole('textbox', { name: 'Name' })` |
| member-create.md | MemberCreate-03 | chính | OK | 1 | `page.getByRole('textbox', { name: 'Email' })` |
| member-create.md | MemberCreate-04 | chính | OK | 1 | `page.getByRole('button', { name: 'Save' })` |
| member-create.md | MemberCreate-05 | chính | OK | 1 | `page.getByRole('alert')` |
| member-list.md | MemberList-01 | chính | OK | 1 | `page.getByRole('heading', { name: 'Member management' })` |
| member-list.md | MemberList-02 | chính | OK | 1 | `page.getByRole('textbox', { name: 'Keyword' })` |
| member-list.md | MemberList-03 | chính | OK | 1 | `page.getByRole('combobox', { name: 'Status' })` |
| member-list.md | MemberList-04 | chính | OK | 1 | `page.getByRole('button', { name: 'Search' })` |
| member-list.md | MemberList-05 | chính | OK | 1 | `page.getByRole('link', { name: 'Create member' })` |
| member-list.md | MemberList-06 | chính | DANH SÁCH | 10 | `page.locator('tbody').getByRole('row')` |
| member-list.md | MemberList-07 | chính | DANH SÁCH | 10 | `page.locator('tbody tr td:nth-child(3)')` |
| member-list.md | MemberList-08 | chính | NHIỀU | 10 | `page.getByRole('button', { name: 'Delete' })` |
| member-list.md | MemberList-09 | chính | OK | 1 | `page.getByText(/Page \d+ of \d+/)` |
| member-list.md | MemberList-10 | chính | OK | 1 | `page.getByRole('link', { name: 'Next' })` |
| member-list.md | MemberList-11 | chính | KHÔNG THẤY | 0 | `page.getByRole('link', { name: 'Previous' })` |
| member-list.md | MemberList-13 | chính | KHÔNG THẤY | 0 | `page.getByRole('status')` |
| member-list.md | MemberList-12 | chính | OK | 1 | `page.getByText('No data')` |
| sign-in.md | SignIn-01 | chính | OK | 1 | `page.getByRole('heading', { name: 'Sign in' })` |
| sign-in.md | SignIn-02 | chính | OK | 1 | `page.getByRole('textbox', { name: 'Email' })` |
| sign-in.md | SignIn-03 | chính | OK | 1 | `page.getByRole('textbox', { name: 'Password' })` |
| sign-in.md | SignIn-04 | chính | OK | 1 | `page.getByRole('button', { name: 'Sign in' })` |
| sign-in.md | SignIn-05 | chính | OK | 1 | `page.getByRole('alert')` |
