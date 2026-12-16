# Bản đồ dự án demo-members

> Sinh tự động bằng `npm run index demo-members` (tự chạy lại sau `npm run export-tc` / `import-sheet`, `elements build`, `check-script` và đầu mỗi lượt `npm test`). Không sửa tay.
> AI: đọc file này trước khi tìm file của dự án, rồi chỉ mở đúng file cần sửa. Đường dẫn tính từ thư mục `projects/demo-members/`.
> Nghi file cũ hoặc bị xung đột git: chạy lại `npm run index demo-members`, không sửa tay để gộp. Màn nào đang ở bước nào: `npm run status demo-members`.

## Màn

| Màn | TC .md | Rà TC / kế hoạch | Script (TC có script) | Data test | Spec |
|---|---|---|---|---|---|
| mb01-login-and-password | `testcases/mb01-login-and-password/MB01 - Login and password.md` (13 TC, AUTO 13) | `plans/mb01-login-and-password/tc-review.md`<br>`plans/mb01-login-and-password/plan.md`<br>`plans/mb01-login-and-password/script-map.md` | `tests/mb01-login-and-password/mb01-login-and-password.spec.ts` (13) | `testdata/mb01-login-and-password/mb01-login-and-password.json` | — |
| mb02-member-management | `testcases/mb02-member-management/MB02 - Member management.md` (20 TC, AUTO 17) | `plans/mb02-member-management/tc-review.md`<br>`plans/mb02-member-management/plan.md`<br>`plans/mb02-member-management/script-map.md` | `tests/mb02-member-management/mb02-member-management.spec.ts` (17) | `testdata/mb02-member-management/mb02-member-management.json` | — |

## Kho element

Sửa locator ở file kho `.md` rồi chạy `npm run elements build`; file `.ts` sinh lại, không sửa tay. Khai màn + trạng thái cần chụp / kết quả kiểm chứng locator: `_auto/elements.config.ts`, `_auto/verify-report.md`.

| Mã page (gọi trong test) | File kho | File locator | Element | Màn dùng (test gọi thẳng) | Action dùng |
|---|---|---|---|---|---|
| `ChangePassword` | `_auto/elements/change-password.md` | `_auto/locators/change-password.ts` | 7 | mb01-login-and-password | pages/members |
| `Common` | `_auto/elements/common.md` | `_auto/locators/common.ts` | 4 | mb01-login-and-password, mb02-member-management | pages/members |
| `Forbidden` | `_auto/elements/forbidden.md` | `_auto/locators/forbidden.ts` | 2 | mb02-member-management | — |
| `MemberCreate` | `_auto/elements/member-create.md` | `_auto/locators/member-create.ts` | 5 | mb02-member-management | pages/members |
| `MemberList` | `_auto/elements/member-list.md` | `_auto/locators/member-list.ts` | 15 | mb01-login-and-password, mb02-member-management | pages/members, pages/sweep |
| `SignIn` | `_auto/elements/sign-in.md` | `_auto/locators/sign-in.ts` | 5 | mb01-login-and-password | pages/members |

Element theo page: `tên code「chữ trên màn」`. So chữ trong TC với chữ trong 「」 để biết element đã có trong kho chưa và nằm ở file nào:

- `ChangePassword`: heading「Change password」, currentPasswordInput「Current password」, newPasswordInput「New password」, confirmPasswordInput「Confirm new password」, updateButton「Update」, errorAlert「(câu lỗi)」, successMessage「(thành công)」
- `Common`: mainNav「Main」, membersMenuLink「Members」, changePasswordMenuLink「Change password」, logoutButton「Logout」
- `Forbidden`: heading「403 Forbidden」, message「You do not have permission to open this page.」
- `MemberCreate`: heading「Create member」, nameInput「Name」, emailInput「Email」, saveButton「Save」, errorAlert「(câu lỗi)」
- `MemberList`: heading「Member management」, keywordInput「Keyword」, statusSelect「Status」, searchButton「Search」, createLink「Create member」, memberRows「(các dòng)」, statusCells「Status (cột)」, deleteButtons「Delete」, pageIndicator「Page X of Y」, nextLink「Next」, previousLink「Previous」, noData「No data」, toast「(toast)」, rowByName「(tên hội viên của dòng)」, deleteButtonOfRow「Delete」
- `SignIn`: heading「Sign in」, emailInput「Email」, passwordInput「Password」, signInButton「Sign in」, errorAlert「(câu lỗi)」

## Action của dự án (`_auto/pages/`)

| File | Hàm | Màn dùng |
|---|---|---|
| `_auto/pages/members.ts` | credentials, loginWithForm, openChangePassword, submitPasswordForm, restorePasswordIfChanged, openMembers, visibleNames, searchByKeyword, expectSeedBase, createMember, deleteMemberByName | mb01-login-and-password, mb02-member-management |
| `_auto/pages/sweep.ts` | sweep | lưới an toàn: npm test tự gọi sau lượt chạy |

Action dùng chung mọi dự án: `common/utils/` (danh mục: `docs/onboarding/02-danh-muc-action.md`).

## Khác

- Knowledge (đặc thù app, spec): `knowledge/memory.md`, `knowledge/owners.md`, `knowledge/project.md`, `knowledge/report-groups.md`, `knowledge/site.md`, `knowledge/spec/Member-management-spec.md`
- Checklist Smoke / Regression: `release/members-smoke-checklist.md`
- Cấu hình dự án: `config.json`; tài khoản: `.env` (không đọc vào file này)
- Bug: `bugs/mb02-member-management/` (2 file)
- Kết quả chạy: `report/` (máy sinh, không commit)
