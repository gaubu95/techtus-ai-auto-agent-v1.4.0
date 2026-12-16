# 04 — Bảo trì + xử lý lỗi thường gặp

Dùng sau khi đã cài (Bước 1 và phụ lục C của [hướng dẫn sử dụng](huong-dan-su-dung-auto.md)). Bảng lỗi đầy đủ hơn ở [README.md](../../README.md) mục "Xử lý lỗi thường gặp"; đặc thù từng môi trường ở `projects/<dự án>/knowledge/site.md`.

## 1. Thêm mới

### 1.1 Thêm dự án
`npm run new-project <tên>` → tạo `config.json`, `.env.example`, `knowledge/project.md` (khung bối cảnh dự án), `knowledge/spec/`, `testcases/`, rồi tự chạy `login-check`.
- **Qua AI (khuyên dùng):** `/prepare-tc <dự án>`: AI chạy `npm run setup-form <dự án>`, mở **biểu mẫu trong trình duyệt**: URL, tài khoản + mật khẩu, Basic Auth, Backlog (URL, project key, 3 tên trạng thái), kéo thả file TC + spec, link Google Sheet, giới thiệu dự án (vào `knowledge/project.md`). Ô trống = bỏ qua. Muốn sửa thông tin đã nhập thì mở lại biểu mẫu: các ô hiện sẵn giá trị đang lưu (mật khẩu chỉ báo "đã có"), sửa ô cần đổi rồi bấm Lưu. Mật khẩu chỉ gõ trong biểu mẫu (ô ẩn, ghi thẳng vào `.env`, không qua chat). 2FA bạn tự nhập trên cửa sổ Chrome khi đăng nhập Backlog. Biểu mẫu bản này 1 môi trường; chưa có các khoá kỹ thuật (`columnMap`, `tcSheet`…).
- **Dò cột tự động (khoá `tcSheet` / `tcFirstRow` / `columnMap`):** sau biểu mẫu, AI chạy `npm run detect-columns <dự án>`, đọc file Excel và đề xuất bằng lời thường (sheet nào là bảng TC, TC bắt đầu dòng nào, cột nào là Mã / Mục đích / Bước / Kết quả mong đợi); bạn xác nhận rồi AI ghi (`-- --apply`). Chỉ điền ô còn trống, không đè giá trị đã có. Sheet có thêm cột lệch bố cục các sheet khác thì không ghi được, nhờ người phụ trách.
- **Dự phòng (biểu mẫu không mở được):** AI hỏi trong chat (gõ "bỏ qua" cho ô không có) rồi ghi bằng `--set`; mật khẩu thì AI mở sẵn file `.env` cho bạn gõ.
- **Tự ghi bằng lệnh:** `npm run new-project <tên> -- --set baseURL=https://… --set env:ADMIN_USER=…` (khoá = đường dẫn trong `config.json`, hoặc `env:<BIẾN>` cho `.env`). Lệnh từ chối mật khẩu / token, khoá không có trong `config.json`, biến không có trong `.env.example`.
- **Tự điền tay:** điền `.env` + `config.json` (xem phụ lục C của [hướng dẫn sử dụng](huong-dan-su-dung-auto.md)). Chép `.env` bằng `cp -n` để không đè `.env` đã có.
- `knowledge/project.md` càng rõ thì AI càng ít phải hỏi lại khi precondition của TC phức tạp (vd. "user đã bị deactive").
- Xong → làm từ bước ① (`/prepare-tc <dự án>`).

### 1.2 Thêm màn (page) mới vào dự án có sẵn
1. Thêm sheet vào `config.json` → `tcSheet`: `"<màn>": ["<tên sheet Excel>"]` (tên sheet phải đúng từng ký tự như trong file Excel).
2. Có spec → bỏ vào `knowledge/spec/` (hoặc clone repo tài liệu của BA vào đó bằng git, sau này cập nhật bằng `git pull`), khai file của màn ở `config.json` → `spec` (1 màn nhiều file được).
3. Chat `Làm màn <màn> của dự án <dự án>`. AI **dò kho element trước**: element đã có (menu trái, phân trang…) dùng lại; thiếu mới vào web chụp **1 lần**.
4. Màn có thao tác lặp (tạo / tìm / xoá data) → AI thêm action vào `projects/<dự án>/_auto/pages/<màn>.ts`. Xong chạy `npm run action-catalog` để danh mục cập nhật.

### 1.3 Thêm account / vai trò mới
1. `.env` của dự án: thêm cặp biến (vd. `QA_USER`, `QA_PASSWORD`).
2. `config.json` → `accounts`: `"qa": { "user": "QA_USER", "password": "QA_PASSWORD" }`.
3. `npm run login-check <dự án>` → chạy với `ROLE=qa npm test <dự án>` (hoặc chọn ở menu). Mỗi vai trò có phiên riêng.

### 1.4 Tạo gói `.zip` gửi người mới (người phụ trách làm)

**Không nén thư mục đang làm việc.** Thư mục đó có `.env` (mật khẩu), `.auth/` (phiên đăng nhập đã lưu), `node_modules/` và có thể có dự án của người khác. Tạo gói từ **bản đã commit** của kho mã:

```bash
# chạy ở thư mục kho mã (thư mục chứa playwright-auto), máy đã git pull bản mới nhất
git archive --format=zip --prefix=playwright-auto/ -o playwright-auto.zip HEAD:playwright-auto
```

Kho mã chỉ giữ **một dự án mẫu `demo-members`** (site thử chạy trên máy, dữ liệu giả; xem `projects/demo-members/knowledge/project.md`), nên gói có dự án này để người mới tập. Đã kiểm (19/10, sau khi gỡ 3 dự án thật khỏi kho): gói 240 file, `projects/` chỉ có `demo-members`, **không** có `.env`, `.auth`, `node_modules`, `seed.json`; giải nén ra thì `npm run typecheck` sạch, `selftest-new-project` 151/151, và chạy được trọn luồng với dự án mẫu (đăng nhập, 14 TC màn MB01, smoke 6 TC, màn MB02: 15 đạt · 2 fail có chủ ý · 1 pending).

- Gói chỉ chứa nội dung **đã commit**: tài liệu / code mới sửa mà chưa commit sẽ không có trong gói. Commit (và pull) xong rồi mới tạo gói.
- **Dự án thật không đưa vào kho** (kể cả test case, ảnh, spec, link Backlog): giữ ngoài kho. Nếu ai commit nhầm một dự án thật thì lệnh dưới đây sẽ lộ ra.
- Trước khi gửi, chạy 2 lệnh kiểm (kết quả mong đợi ghi bên cạnh):
  - `unzip -Z1 playwright-auto.zip | grep -E "(^|/)(\.env|\.auth|node_modules|seed\.json)(/|$)"`: **không ra dòng nào**.
  - `unzip -Z1 playwright-auto.zip | grep "^playwright-auto/projects/" | cut -d/ -f3 | sort -u`: **chỉ ra `demo-members`**. Thấy tên khác thì dừng: có dự án thật trong kho.
- Muốn gói **không** có dự án mẫu: thêm `':(exclude)projects'` vào cuối lệnh `git archive`.
- **Lịch sử git vẫn giữ** các file đã từng commit (3 dự án thật đã gỡ ngày 19/10 vẫn nằm trong commit cũ). Gói tạo bằng `git archive HEAD` không chứa chúng, nhưng ai clone cả kho thì có thể xem lại lịch sử.

## 2. Khi giao diện đổi (dev deploy bản mới)

| Dấu hiệu | Làm gì |
|---|---|
| **Nhiều** TC cùng fail "không tìm thấy element" | Hỏi dev FE có deploy mới không → chụp + kiểm chứng lại kho: `npm run elements` (`elements verify` để chỉ kiểm) → `npm run elements build` sinh lại locator. **Không** viết locator trong test |
| Chỉ 1–2 TC fail element | Healer (`rules/healer.md`): sửa cách tìm element trong kho + cách chờ, tối đa 2 lần / TC |
| Text / thông báo app đổi | Đúng theo TC thì TC fail là **đúng**: báo BA; BA đổi spec thì **tester** sửa Expected trong TC .md rồi chạy lại. AI không tự sửa Expected |

> Chưa có lệnh "impact-analysis" riêng. Muốn biết sửa 1 element ảnh hưởng TC nào: tra mã element (vd. `TagList-03`) trong `projects/<dự án>/tests/` (`grep`): mọi test lấy locator qua mã này; `npm run elements build` cũng báo trùng tên / trùng mã.

## 3. Khi TC / data đổi

- Sửa TC → sửa trong **TC .md** (nguồn chính) và Excel; **không** chạy `export-tc --force` (mất sửa trong .md).
- TC đổi sau lần duyệt → AI tự phát hiện (so ngày sửa TC .md với dòng "Nhật ký duyệt") và làm lại **chỉ TC đã đổi**.
- Data test đổi → sửa `testdata/<màn>/<page>.json`, không sửa code.
- Sửa xong script: `npm run typecheck` phải sạch; `npm run flaky` (mỗi TC 3 lần): chỉ TC **Ổn định PASS** mới vào regression.
- Đổi / thêm hàm dùng chung → `npm run action-catalog` rồi commit file `docs/onboarding/02-danh-muc-action.md`; `npm run action-catalog -- --check` để kiểm.

## 4. Lỗi thường gặp (rút gọn)

| Dấu hiệu | Nguyên nhân | Xử lý |
|---|---|---|
| Mọi trang "Not Accessible" / 403 từ đầu | Ngoài mạng được phép | Bật VPN, chạy lại. Không Healer, không sửa script |
| Chạy một lúc rồi nhiều TC liên tiếp 403 | WAF / giới hạn truy cập (chạy dồn, hoặc data giống chuỗi tấn công) | Dừng ~15 phút, chạy lại **riêng TC bị chặn**; kiểm `"workers": 1`; chạy theo phần nhỏ |
| `login-check` 401 | Sai Basic Auth trong `.env` | Sửa biến công cụ nêu tên |
| Đọc Google Sheet báo "Phiên Google hết hạn" | Chưa đăng nhập Google hoặc hết phiên | Chạy lại lệnh: Chrome tự mở ra để bạn đăng nhập (hoặc `npm run google login`). Nếu Chrome không tự mở thì chạy `npm run google login`, rồi chạy lại. Thử đọc: `npm run google check <link Sheet>` |
| Đọc Google Sheet báo "chưa được chia sẻ Sheet này" | Tài khoản Google đang đăng nhập không có quyền xem Sheet | Xin người quản lý Sheet chia sẻ quyền xem, hoặc đăng nhập lại đúng tài khoản (`npm run google login`) |
| Report: mọi TC bị bỏ qua, lỗi ở "Đăng nhập mới" | Sai tài khoản / phiên hết hạn / `manual` chưa đăng nhập | `npm run login-check <dự án>`; dự án `manual` đăng nhập tay |
| Phiên hết hạn giữa lượt (token ngắn hạn) | Một số site chỉ giữ phiên ~15 phút | Đăng nhập ngay trước khi chạy; chạy theo phần nhỏ |
| TC lúc Pass lúc Fail (chập chờn) | Chờ chưa đủ, list chưa tải xong, data chung | `npm run flaky` riêng TC đó; sửa cách chờ/data; **không** log bug. Chưa sửa được → ghi Failed + `[Flaky]` |
| Fail ở Pre-Condition | Data dùng chung chưa tạo / bị xoá, mất phiên | Blocked, không phải bug: kiểm data rồi chạy lại TC |
| Đầu report ghi "Data sót: …" | Lượt trước bị dừng ngang | Lưới an toàn đã xoá; còn sót thì xoá tay đúng data có mã TC + ngày giờ |
| `fill-result` / `bug` / `verify-bug`: "File đang mở trong Excel" | Ghi đè sẽ mất dữ liệu | Đóng file Excel, chạy lại |
| `login-check` / `fill-result` cảnh báo "file chứa giá trị trong .env" | Mật khẩu lọt vào file dự án | Xoá giá trị đó khỏi file trước khi commit |
| `npm run backlog login` mở Chrome nhưng không vào được trang Backlog (hiện hộp thoại tên + mật khẩu, hoặc đòi 2FA) | Space Backlog có Basic authentication và / hoặc 2FA | Tự nhập tên + mật khẩu và mã 2FA ngay trong cửa sổ Chrome vừa mở (AI không nhập hộ); công cụ chờ tối đa 5 phút, hết giờ thì chạy lại lệnh. ⚠️ Nếu `npm run bug` / `verify-bug` về sau vẫn hỏi lại hộp thoại tên + mật khẩu → báo người phụ trách (chưa kiểm trên Backlog thật) |
| `npm run bug` mở form nhưng không ra mã issue | Đóng Chrome / quá 30 phút chưa Add | Chạy lại; issue đã có → ghi mã vào `backlog:` của file bug |
| `typecheck` lỗi sau khi pull | Thiếu thư viện / đổi tên hàm | `npm install` rồi `npm run typecheck` |

## 5. Quy tắc giữ repo sạch

- Không commit: `.env`, `.auth/`, `report/`, `results/`, `_auto/snapshots/`.
- Tên commit tiếng Anh, dạng "Add …". Không mật khẩu / token trong bất kỳ file nào.
- Test chỉ thao tác trên data **của chính TC** (tên có mã TC + ngày giờ) hoặc data dùng chung: không bao giờ dòng có sẵn.
