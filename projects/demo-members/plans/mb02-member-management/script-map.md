# Bảng ghép bước TC → script — màn MB02 Member management

Script: `projects/demo-members/tests/mb02-member-management/mb02-member-management.spec.ts` · Thao tác dùng chung: `projects/demo-members/pages/members.ts` · Locator lấy từ kho element.

## Số liệu

| Loại ghép | Số bước | Tỉ lệ |
|---|---|---|
| element | 24 | 70.6% |
| quan sát | 7 | 20.6% |
| bổ sung | 3 | 8.8% |
| thao tác chung | 0 | 0.0% |

## Chi tiết

| TC | Bước | Nội dung bước | Loại ghép | Ghi chú |
|---|---|---|---|---|
| MB02-001 | 1 | Click [Members] on the main menu | element |  |
| MB02-002 | 1 | Check the table rows | quan sát |  |
| MB02-002 | 2 | Check the page indicator | quan sát |  |
| MB02-003 | 1 | Click [Next] | element |  |
| MB02-005 | 1 | Enter the keyword in [Keyword] | element |  |
| MB02-005 | 2 | Click [Search] | element |  |
| MB02-006 | 1 | Enter the keyword in [Keyword] | element |  |
| MB02-006 | 2 | Click [Search] | element |  |
| MB02-007 | 1 | Enter the keyword in [Keyword] | element |  |
| MB02-007 | 2 | Click [Search] | element |  |
| MB02-008 | 1 | Select "Inactive" in [Status] | element |  |
| MB02-008 | 2 | Click [Search] | element |  |
| MB02-009 | 1 | Click [Create member] | element |  |
| MB02-009 | 2 | Enter [Name] and [Email] | element |  |
| MB02-009 | 3 | Click [Save] | element |  |
| MB02-010 | 1 | Leave [Name] empty | quan sát |  |
| MB02-010 | 2 | Enter [Email] | element |  |
| MB02-010 | 3 | Click [Save] | element |  |
| MB02-011 | 1 | Enter [Name] | element |  |
| MB02-011 | 2 | Enter "abc" in [Email] | element |  |
| MB02-011 | 3 | Click [Save] | element |  |
| MB02-012 | 1 | Enter [Name] | element |  |
| MB02-012 | 2 | Enter the email of an existing member | element |  |
| MB02-012 | 3 | Click [Save] | element |  |
| MB02-013 | 1 | Click [Delete] on the row of the member | element |  |
| MB02-013 | 2 | Click [OK] in the dialog | quan sát |  |
| MB02-014 | 1 | Click [Delete] on the row "Abe Chika" | element |  |
| MB02-014 | 2 | Click [Cancel] in the dialog | quan sát |  |
| MB02-015 | 1 | Check the area above the table | quan sát |  |
| MB02-016 | 1 | Check the last column of the table | quan sát |  |
| MB02-017 | 1 | Go to url {Domain}/members/new | element |  |
| MB02-013 | — | Pre-Condition: TC tự tạo hội viên bằng màn Create (thao tác chung createMember) | bổ sung | plan: data |
| MB02-009 | — | Dọn data: xoá hội viên vừa tạo | bổ sung | plan: data |
| MB02-013 | — | Dọn data: xoá hội viên nếu còn | bổ sung | plan: data |

## Chỗ app khác TC / cần chú ý

- Hộp "Delete this member?" là hộp thoại của trình duyệt (confirm), không phải popup trong trang → script bấm OK / Cancel qua sự kiện dialog.
- MB02-005: TC ghi 2 dòng cho từ khoá "Yama", data thật có 3 → dự kiến fail do TC (không do app).
- MB02-018: spec không có xuất CSV → pendingTC.

## Nhật ký duyệt

- 2026-10-18 22:12 · MB02 · tự duyệt theo /uat
