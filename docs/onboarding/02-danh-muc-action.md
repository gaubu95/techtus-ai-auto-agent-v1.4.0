# Danh mục action (tự sinh)

> **Không sửa tay.** File này sinh từ code bằng `npm run action-catalog`; code đổi thì chạy lại lệnh (`-- --check` để kiểm file còn khớp code không). Mô tả lấy từ dòng đầu của chú thích (`/** … */`) trên từng hàm — hàm nào ghi "chưa có mô tả" thì bổ sung chú thích trong code rồi sinh lại.

**Action** = hàm dùng lại được trong script test. Có 2 loại:

- **Dùng chung** (`common/utils/`): áp dụng mọi dự án — chờ list, kiểm sort, skip có bằng chứng, đọc data test…
- **Theo màn / dự án** (`projects/<dự án>/_auto/pages/`): thao tác của riêng một dự án — tạo / tìm / xoá data, mở popup… Ở đây chỉ liệt kê dự án mẫu; action của dự án bạn xem ở `projects/<dự án>/index.md`.

Cách dùng trong script: `import { <action> } from '<đường dẫn file>'`, rồi gọi `await <action>(page, …)`. Locator (element) **không** nằm ở đây mà ở kho element — xem [04-bao-tri.md](04-bao-tri.md).

## 1. Action dùng chung (mọi dự án)

| Action | Tham số (bỏ `page`) | Làm gì | Ở file |
|---|---|---|---|
| `expectAccessible` (await) | — | Server QA chặn theo mạng: ngoài mạng được phép thì mọi trang chỉ trả về "Not Accessible". | `common/utils/access.ts` |
| `withApiGuard` | `base: TestType<TArgs, WArgs>, options?: { apiBase?: string; statuses?: number[] }` | _(chưa có mô tả trong code)_ | `common/utils/api-guard.ts` |
| `attachChrome` (await) | `sessionFile?: string` | Mở tab ngay trong Chrome đang chạy (cổng gỡ lỗi 9222), không bật cửa sổ trình duyệt mới. | `common/utils/chrome-attach.ts` |
| `attachEvidence` (await) | `name: string, options?: { fullPage?: boolean }` | Chụp EVD và đính kèm vào kết quả test (report hiển thị ở mục Evidence). | `common/utils/evidence.ts` |
| `expectBelow` (await) | `target: Locator, anchor: Locator, what: string, maxGap?: number` | `target` hiện ngay dưới `anchor` (vd. câu lỗi dưới ô nhập). Dùng cho Expected dạng "… is displayed under the <X> field": | `common/utils/expect-below.ts` |
| `expectEach` (await) | `locator: Locator, ok: (text: string) => boolean, what: string` | Mọi dòng / phần tử của `locator` phải thỏa điều kiện `ok` (so theo chữ hiển thị). Dùng cho Expected dạng "mọi dòng đều …" | `common/utils/expect-each.ts` |
| `waitForListSettled` (await) | `spinner: Locator, timeout?: any` | Chờ danh sách tải XONG sau thao tác làm tải lại (mở trang / tìm / bấm) — tránh đọc phải danh sách CŨ. | `common/utils/list-wait.ts` |
| `evidenceMask` | — | Các vùng cần che trên trang này; mảng rỗng nếu dự án không khai maskEvidence | `common/utils/mask-evidence.ts` |
| `maskOptions` | — | Tuỳ chọn che cho page.screenshot(): rỗng khi không có gì để che | `common/utils/mask-evidence.ts` |
| `verifySearchOutcome` (await) | `rows: Locator, empty: Locator, timeout?: any` | Kiểm kết quả tìm kiếm khi chưa chắc có data: kết quả phải rơi vào ĐÚNG 1 trong 2 nhánh hợp lệ | `common/utils/search-assert.ts` |
| `seedPolicy` | — | Data nền (seed): data chỉ để TC có đủ điều kiện (vd. phân trang cần ≥ 21 bản ghi, sắp xếp / tìm kiếm cần nhiều dòng) — không phải thứ TC đang kiểm | `common/utils/seed-data.ts` |
| `useSeedData` | `label: string, ops: { /** Số bản ghi tối thiểu TC cần */ need: number; /** Số bản ghi data nền đang có (đếm theo từ khoá SEED, chờ list tải xong thật) */ count: (page: Page) => Promise<number>; /** Tạo phần thiếu: `missing` bản ghi, `have` = số đang có (để đánh số tiếp, không trùng tên) */ create: (page: Page, missing: number, have: number) => Promise<unknown>; /** Xoá mọi bản ghi data nền (chỉ chạy khi SEED_DATA=delete) */ remove: (page: Page) => Promise<unknown>; }` | _(chưa có mô tả trong code)_ | `common/utils/seed-data.ts` |
| `cleanupWarnings` | — | Lỗi dọn data dùng chung của lần chạy — reporter đọc để hiện ở đầu report. | `common/utils/shared-data.ts` |
| `useSharedData` | `label: string, ops: { create: (page: Page) => Promise<T>; check: (page: Page, value: T) => Promise<void>; remove: (page: Page, value: T) => Promise<unknown> }` | Data dùng chung trong 1 file test (rules/auto-plan.md mục 4b): tạo 1 lần khi TC đầu tiên cần, xoá 1 lần sau TC cuối. | `common/utils/shared-data.ts` |
| `skipWithEvidence` (await) | `reason: string` | Bỏ qua TC NHƯNG có bằng chứng — cách duy nhất được dùng để skip trong test. | `common/utils/skip-evidence.ts` |
| `pendingTC` | `reason: string` | TC chưa kiểm được vì đang chờ BA trả lời / chờ FE làm xong (Expected chưa chốt) → report: Pending. | `common/utils/skip-evidence.ts` |
| `slowMoMs` | — | Số mili giây chờ thêm sau mỗi thao tác: 0 khi chạy ngầm, SLOWMO nếu có, mặc định 2000 khi hiện trình duyệt | `common/utils/slow-mo.ts` |
| `toComparable` | `value: string, kind: SortableKind` | Đổi chữ trong ô thành số để so sánh. Ô trống → NaN (bị bỏ qua: ô trống không nói gì về thứ tự). | `common/utils/sort-assert.ts` |
| `expectSorted` | `values: string[], kind: SortableKind, direction: 'desc' \| 'asc'` | Kiểm tra danh sách giá trị đọc từ 1 cột đã sort đúng chiều (bỏ qua ô trống). | `common/utils/sort-assert.ts` |
| `testData` | `file: string, key: string` | _(chưa có mô tả trong code)_ | `common/utils/test-data.ts` |

## 2. Action của dự án `demo-members`

| Action | Tham số (bỏ `page`) | Làm gì | Ở file |
|---|---|---|---|
| `credentials` | `role: 'admin' \| 'user'` | Tài khoản theo vai trò (admin / user), đọc từ projects/demo-members/.env — không ghi mật khẩu vào TC, test data hay report | `projects/demo-members/_auto/pages/members.ts` |
| `loginWithForm` (await) | `email: string, password: string` | Đăng nhập bằng form (như người dùng) — cho TC cần phiên RIÊNG hoặc vai trò khác phiên đã lưu | `projects/demo-members/_auto/pages/members.ts` |
| `openChangePassword` (await) | — | Mở màn Change password và chờ tải xong | `projects/demo-members/_auto/pages/members.ts` |
| `submitPasswordForm` (await) | `current: string, next: string, confirm: string` | Điền 3 ô của màn Change password và bấm Update | `projects/demo-members/_auto/pages/members.ts` |
| `restorePasswordIfChanged` (await) | `changed: string, original: string` | Dọn data sau TC đổi mật khẩu thật: nếu mật khẩu đã đổi thì đổi lại giá trị cũ; chưa đổi (TC fail trước bước Update) thì không làm gì. Trả câu mô tả cho report | `projects/demo-members/_auto/pages/members.ts` |
| `openMembers` (await) | `query?: any` | Mở danh sách hội viên (có thể kèm từ khoá / trang) và chờ tải xong | `projects/demo-members/_auto/pages/members.ts` |
| `visibleNames` (await) | — | Tên các hội viên đang hiện trên trang (cột Name của từng dòng) | `projects/demo-members/_auto/pages/members.ts` |
| `searchByKeyword` (await) | `keyword: string` | Tìm bằng ô Keyword + nút Search (như người dùng), chờ danh sách mới hiện | `projects/demo-members/_auto/pages/members.ts` |
| `expectSeedBase` (await) | — | Pre-Condition "23 hội viên có sẵn của site": trang 3 có đúng 3 dòng và chỉ số "Page 3 of 3" (10 + 10 + 3) | `projects/demo-members/_auto/pages/members.ts` |
| `createMember` (await) | `name: string, email: string` | Tạo hội viên bằng màn Create member (như người dùng): mở màn → nhập → Save, chờ thông báo thành công | `projects/demo-members/_auto/pages/members.ts` |
| `deleteMemberByName` (await) | `name: string` | Xoá hội viên theo ĐÚNG tên (tìm theo từ khoá, không bao giờ lấy "dòng đầu"). Trả câu mô tả cho report | `projects/demo-members/_auto/pages/members.ts` |
| `sweep` (await) | `from: Date, to: Date, dryRun?: any` | Trả về danh sách tên đã xoá (hoặc sẽ xoá nếu dryRun). | `projects/demo-members/_auto/pages/sweep.ts` |
