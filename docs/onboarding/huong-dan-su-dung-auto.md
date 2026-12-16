# Hướng dẫn sử dụng Auto

30/10/2026

## Tổng quan

Auto chạy test case có sẵn trên trình duyệt, rồi ghi kết quả vào đúng file của bộ test đã chọn. Có ba bộ: **Full** (toàn bộ test case trong file TC), **Smoke** (vài case quan trọng nhất, kiểm nhanh trước khi release) và **Regression** (kiểm lại các chức năng cũ sau khi có thay đổi).

Tài liệu này dành cho tester chạy Auto. Mỗi lượt chạy gồm ba việc: chọn bộ test, chạy, ghi kết quả. Làm theo thứ tự: mục 1 từng bước (Bước 1 là cài đặt và kiểm tra môi trường, có connector), mục 2 đến 4 chi tiết chọn bộ và ghi kết quả. Gặp sự cố: [xu-ly-su-co.md](xu-ly-su-co.md).

**Người mới làm theo thứ tự này:**

| Thứ tự | Việc | Làm bao nhiêu lần |
| --- | --- | --- |
| 1 | Bước 1: cài đặt, kiểm tra máy | Một lần cho mỗi máy |
| 2 | Bước 2: khai báo dự án (file TC, tài liệu của BA, tài khoản) | Một lần cho mỗi dự án |
| 3 | Bước 3: đọc TC từ Google Sheet | Chỉ khi TC nằm trên Sheet |
| 4 | Bước 4: rà test case và dựng script (`Làm màn <màn> của dự án <dự án>` làm liền các bước 4 đến 6 cho một màn) | Mỗi màn một lần |
| 5 | Bước 5: chọn bộ test và chạy | Mỗi lượt chạy |
| 6 | Bước 6: ghi kết quả | Mỗi lượt chạy |
| 7 | Bước 7: bug | Khi có TC Failed do lỗi app |
| 8 | Bước 8: chạy lại và chạy tất cả các màn | Từ lần thứ hai |
| 9 | Cuối sprint: xuất báo cáo | Mỗi sprint một lần |

Mỗi bước chỉ sang bước sau khi phần "Cần kiểm" của nó đã xong. Chưa chắc đang ở đâu thì chat `Liệt kê các dự án và màn đang có`, hoặc chạy `Làm màn <màn> của dự án <dự án>`: AI lập bảng việc nào đã xong, việc nào còn lại rồi làm tiếp từ chỗ dở.

## 1. Các bước trong Auto

Mỗi bước có năm dòng: **Đầu vào**, **Chat** (câu gõ cho AI), **Đầu ra**, **Cần kiểm**, **Tình huống** (dẫn sang [xu-ly-su-co.md](xu-ly-su-co.md)). Bước 1, 2, 3 chỉ làm một lần. Từ lần chạy thứ hai: Bước 8.

### Bước 1. Cài đặt và kiểm tra môi trường

- **Đầu vào:** file `.zip` Auto. Giải nén ra một thư mục (tên dạng `techtus-ai-auto-agent-v1.2.0`, bên trong có file `package.json`).
- **Kết nối MCP `auto-agent` trước:** gói Auto không chứa quy trình làm việc của AI, AI lấy quy trình từ MCP server `auto-agent`. Làm một lần theo [ket-noi-mcp-server.md](ket-noi-mcp-server.md) (cần token do người quản trị cấp). Chưa kết nối thì AI sẽ dừng và chỉ bạn quay lại bước này.
- **Cách mở (nên làm):** trong ứng dụng Claude, mục Code, tạo phiên mới và **chọn đúng thư mục Auto** vừa giải nén (thư mục có file `package.json`, không chọn thư mục cha). Mở đúng thư mục thì AI tự đọc `CLAUDE.md` của gói rồi lấy quy trình từ MCP, bạn không cần dán đường dẫn.
- **Chat:** `Kiểm tra máy tôi có chạy được auto test (Playwright) chưa`
- **Không mở được đúng thư mục** (đã mở thư mục khác, hoặc không chọn được): chat thay bằng `Đọc file CLAUDE.md trong thư mục <đường dẫn> rồi làm việc trong thư mục đó. Kiểm tra máy tôi có chạy được auto test (Playwright) chưa` (đường dẫn lấy ở Finder: chuột phải, giữ Option, Copy as Pathname).
- **Câu chat để làm một màn:** `Làm màn <tên màn> của dự án <tên dự án>` (gõ `/uat <tên dự án> <tên màn>` AI cũng hiểu là câu này).
- **Đầu ra:** danh sách từng mục đạt hay thiếu; mục thiếu kèm câu chat để làm.
- **Cần kiểm:** mọi mục bắt buộc đạt (bảng dưới); chưa đủ thì không sang Bước 2. Dự án của bạn có link Google Sheet thì nối luôn connector Google Sheets ở bước này: `check-env` nhắc nối ngay, không để đến cuối lượt chạy mới biết thiếu.
- **Tình huống:** xem [Xử lý sự cố, Bước 1](xu-ly-su-co.md).

| Mục | Cài ở đâu | Bắt buộc |
| --- | --- | --- |
| Google Chrome | google.com/chrome | Có |
| Node.js bản LTS | nodejs.org | Có |
| Ứng dụng Claude, mục Code | claude.ai/download | Có |
| Git | git-scm.com | Chỉ khi lấy tài liệu của BA bằng `git clone` (Bước 2). Cần thêm quyền đọc repo tài liệu, nhờ người quản lý repo cấp |
| Thư viện của Auto | AI cài giúp, bạn bấm Cho phép | Có |
| MCP `playwright-test` (công cụ để AI điều khiển trình duyệt) | AI tự bật (`npm run setup-mcp`), không cần Terminal | Có |
| VPN hoặc mạng công ty | Công ty cấp | Có, nếu site chỉ mở từ mạng nội bộ |
| Connector Google Sheets (kết nối để ứng dụng Claude đọc, ghi Google Sheet) | claude.ai → Settings → Connectors → Google Sheets, đúng tài khoản có quyền mở Sheet | Chỉ khi ghi kết quả lên Sheet. Chưa nối thì chạy test vẫn được; cuối lượt Auto báo chưa nối và dừng việc ghi Sheet (không ghi gì) |
| MCP `ai-qc-framework` | Xin người phụ trách MCP, không dán token vào chat | Chỉ khi nhờ AI tạo Smoke bằng MCP |
| Đăng nhập Google | Tự làm khi Chrome mở ở Bước 3 | Chỉ khi TC nằm trên Sheet |
| Đăng nhập Backlog | Tự làm khi Chrome mở lúc viết bug lần đầu (Bước 7). `check-env <tên dự án>` báo đã có phiên hay hết hạn | Chỉ khi dự án dùng Backlog |

### Bước 2. Khai báo dự án

- **Đầu vào:** URL site test, tài khoản, Basic Auth (nếu có), file TC hoặc link Google Sheet, Backlog (nếu dùng). Điền gì: Phụ lục A.
- **Chuẩn bị trước khi chat:** (1) file test case `.xlsx` của dự án (hoặc link Sheet, xem Bước 3); (2) tài liệu của BA, lấy theo mục "Spec của BA" ở mục 4 (không có tài liệu thì bỏ qua, TC thiếu thông tin sẽ giữ MANUAL); (3) tài khoản test, và Basic Auth nếu site có. Mật khẩu chỉ gõ trong biểu mẫu.
- **Chat:** `Chuẩn bị test cho dự án <tên dự án>` (tên chữ thường không dấu, dùng gạch ngang).
- **Đầu ra:** biểu mẫu AI mở; lưu xong có thư mục dự án và file cấu hình.
- **Cần kiểm:** AI báo vào được site; bạn xác nhận đúng sheet, dòng đầu, cột mã TC AI đề xuất. Mở file TC, so với đề xuất: dòng đầu phải là TC đầu tiên (không phải dòng tiêu đề), cột mã TC phải toàn mã dạng `XX-001`. Đọc lại phần AI nhắc lại những gì đã lưu: URL đúng môi trường test, không có mật khẩu trong đó. Tên trạng thái Backlog phải đúng chữ đang hiện trên Backlog; để trống trạng thái "chờ test" thì Bước 7 không lọc được bug cần kiểm lại.
- **Môi trường khác (Dev, QA, STG):** biểu mẫu chỉ nhận một URL. Muốn thêm môi trường thì chat `Thêm môi trường STG cho dự án <tên dự án>: <URL STG>`; AI ghi vào cấu hình. Tài khoản giống môi trường đầu thì không cần làm gì; khác thì nhờ người phụ trách tạo file tài khoản riêng cho môi trường đó (`.env.stg`).
- **Người nhận bug (Assignee):** biểu mẫu không hỏi. Muốn Backlog tự điền người nhận khi log bug (Bước 7) thì ghi vào file `knowledge/owners.md` của dự án, mỗi màn một dòng `| Màn | Người phụ trách |`; tên phải đúng như hiện trên Backlog và cột Màn phải giống tên sheet trong file TC. Không ghi thì ô Assignee để trống, bạn chọn tay lúc xem form. File này mở sửa trực tiếp được (không có mật khẩu hay dữ liệu nhạy cảm).
- **Spec của BA:** nằm ở repo tài liệu của dự án (Knowledge Base) thì clone bằng git vào thư mục `knowledge/spec/` của dự án; BA cập nhật thì chạy `git pull`. Tài liệu đã có sẵn trên máy thì copy vào thư mục đó, hoặc kéo thả file ở biểu mẫu. Chi tiết ở mục 4, phần "Spec của BA".
- **Tình huống:** xem [Xử lý sự cố, Bước 2](xu-ly-su-co.md).

![Biểu mẫu khi mới mở](images/03-bieu-mau-trong.png)

![Mục tài khoản và Basic Auth](images/04-bieu-mau-tai-khoan.png)

![Mục tài liệu](images/05-bieu-mau-tai-lieu.png)

![Nhắc chưa chọn file](images/06-nhac-thieu-file.png)

*Chưa chọn file test case thì biểu mẫu nhắc; bấm "Vẫn lưu" cũng được.*

![Đã lưu xong](images/07-da-luu.png)

*Lưu xong, đóng tab này và quay lại khung chat.*

### Bước 3. Đọc test case từ Google Sheet (nếu TC nằm trên Sheet)

- **Đầu vào:** link Sheet **test case đầy đủ (Full)** của dự án, không phải Smoke hay Regression (hai bộ này rút ra từ Full ở Bước 5); tài khoản Google của bạn được chia sẻ Sheet. Dự án có nhiều file Sheet thì chọn file Full.
- **Chat:** `Đọc Sheet này: <link Sheet Full>`. Lần đầu Chrome mở ra: bạn đăng nhập Google rồi chat `xong`.
- **Đầu ra:** file test case `.md` trong `testcases/`; AI báo số TC và dòng thiếu Objective, Steps, Expected.
- **Cần kiểm:** số TC bằng số TC trên Sheet; đối chiếu vài dòng có ký tự đặc biệt (emoji, chữ toàn cỡ) vì AI có thể chép sai.
- **Tình huống:** xem [Xử lý sự cố, Bước 3](xu-ly-su-co.md).

### Bước 4. Rà test case và dựng script

- **Đầu vào:** tên dự án, tên màn (mỗi lần một màn).
- **Chat:** `Làm màn <tên màn> của dự án <tên dự án>`. Không nhớ tên thì chat `Liệt kê các dự án và màn đang có`.
- **Đầu ra:** TC phân loại AUTO hoặc MANUAL, bảng "TC cần sửa" (nếu có), script cho TC AUTO.
- **Cần kiểm:** trả lời hết các dòng "TC cần sửa". Câu chọn được (Có, Không, a hoặc b) thì AI hỏi ngay bằng hộp chọn và ghi câu trả lời vào cột `Trả lời` của file `tc-review.md`; chỗ phải sửa nội dung TC thì AI mở file cho bạn sửa, sửa xong chat `xong`. TC đổi dữ liệu thật (như đổi mật khẩu) thì cân nhắc trước khi chọn Có. Đọc số TC AUTO và MANUAL AI báo: TC cần người nhìn bằng mắt (bố cục, màu) hoặc Expected chung chung kiểu "hoạt động bình thường" xếp MANUAL là đúng. Mở file `script-map.md` của màn (bảng AI ghi mỗi bước của test case được máy làm thế nào): bước nào AI tự thêm ngoài test case (loại "bổ sung") hoặc không tìm thấy nút, ô trên site (loại "thiếu element") thì đọc lại kỹ. Đọc thử 4 đến 5 TC, đối chiếu từng bước với TC gốc, vì TC Passed chưa chắc script làm đúng ý TC.
- **TC chưa auto được vì chưa rõ:** Expected chưa rõ, Steps không đủ hoặc Pre-Condition thiếu thì AI hỏi bạn có muốn bổ sung tài liệu không. Bạn gõ @ rồi chọn file spec của màn đó; AI đọc lại các TC ấy theo spec và đề xuất cách sửa vào bảng "TC cần sửa". AI chỉ đề xuất, bạn duyệt rồi mới đổi TC. Chưa có spec thì TC giữ MANUAL.
- **Câu `Làm màn …` không dừng ở dựng script:** sau khi bạn duyệt script, AI chạy tiếp lượt kiểm độ ổn định (mỗi TC chạy 3 lần, lần đầu của một màn), chạy cả màn, cho Healer tự sửa cách tìm nút của TC Failed (không sửa kết quả mong đợi, xem mục Từ cần biết), ghi kết quả vào file TC, và nếu có TC Failed do lỗi app thì sang viết bug (Bước 7). Bạn dừng được ở mỗi điểm dừng bên dưới bằng cách không chọn "Tiếp tục".
- **Các điểm dừng chờ bạn:** AI dừng đúng 6 chỗ và hỏi bằng hộp chọn `Tiếp tục Bước N?`: (1) rà TC xong, có bảng "TC cần sửa"; (2) dựng script xong, duyệt một lần chung kho element, kế hoạch và bảng ghép; (3) trước khi chạy test, một hộp gộp bộ test, hiện hay chạy ngầm, ghi Sheet, tên ô `試験者`; (4) xem báo cáo; (5) trước khi ghi kết quả vào file TC hoặc Google Sheet; (6) trước khi gửi Backlog. Chưa chọn tiếp thì AI không ghi file TC, không ghi Sheet, không gửi Backlog. Đây là chế độ "xác nhận từng bước" ghi ở đầu `CLAUDE.md`; người phụ trách tắt được chế độ này nếu team muốn chạy liền.
- **Mất bao lâu:** theo lần dùng thử đầu tiên của team (màn khoảng 200 đến 300 TC), lần đầu của một màn mất khoảng 2 đến 3 tiếng vì phải chạy 3 lần kiểm độ ổn định; các lần sau khoảng 40 đến 50 phút. Đây là con số tham khảo từ một dự án, màn của bạn có thể khác. AI báo ước tính trước khi chạy; ước tính quá 30 phút thì AI hỏi bạn trước.
- **Bị dừng giữa chừng** (đóng cửa sổ, tắt máy, hết phiên): mở phiên mới, chọn lại đúng thư mục Auto, chat lại đúng câu `Làm màn <màn> của dự án <dự án>`. AI đọc file tiến độ `plans/<màn>/progress.md` và nhớ lựa chọn của phiên trước (`knowledge/memory.md`), báo đang dở ở việc nào rồi hỏi chạy tiếp hay làm lại từ đầu. Bước đã duyệt mà TC không đổi thì AI dùng lại, không làm lại.
- **Tình huống:** xem [Xử lý sự cố, Bước 4](xu-ly-su-co.md).

### Bước 5. Chọn bộ test và chạy

- **Đầu vào:** bộ test (Full, Smoke hay Regression), môi trường (Dev, QA hay STG); Smoke và Regression cần file checklist (mục 5).
- **Chat:** `Chạy test cho dự án <tên dự án>`, hoặc nói thẳng bộ: `Chạy smoke cho dự án <tên dự án>`. Auto hỏi lần lượt: chạy bộ nào (Full, Smoke, Regression), rồi chạy trên môi trường nào (nếu dự án có nhiều môi trường), rồi hiện trình duyệt hay chạy ngầm. AI chạy hộ thì gộp các câu này vào một hộp chọn trước khi chạy; tên điền ô `試験者` chỉ hỏi một lần trong phiên chat. Gợi ý: Full chạy Dev hoặc QA, Smoke và Regression chạy STG. Người quen terminal có thể gõ `npm test` (mục 2).
- **Đầu ra:** báo cáo HTML tự mở; file kết quả lượt chạy.
- **Cần kiểm:** số TC chạy đúng kỳ vọng; dòng checklist bị bỏ (MANUAL, chưa có script) được liệt kê trước khi chạy. Mở báo cáo, bấm vào từng TC Failed: xem bước đã làm, ảnh khoanh đỏ, Expected và Received. Chạy lần đầu thì chọn hiện trình duyệt và xem vài TC Passed bằng mắt: nếu site làm sai mà TC vẫn Passed thì nghi script kiểm chưa đủ, không phải site đúng. TC Blocked thì đọc lý do (mạng, VPN, đăng nhập, thiếu data), chạy lại khi môi trường ổn, không coi là lỗi app.
- **Tình huống:** xem [Xử lý sự cố, Bước 5](xu-ly-su-co.md).

![Báo cáo, phần tổng quan](images/08-bao-cao-tong-quan.png)

![Báo cáo, một TC Failed](images/09-bao-cao-tc-failed.png)

*Bấm vào dòng TC để xem bước đã làm, kết quả mong đợi, lỗi và ảnh lúc fail. Ảnh lúc fail có khung đỏ quanh chỗ sai và dải đỏ tóm tắt lỗi ở đầu ảnh; bấm vào ảnh để xem to.*

### Bước 6. Ghi kết quả

- **Đầu vào:** kết quả lượt chạy vừa xong; link Google Sheet của đúng bộ nếu ghi lên Sheet.
- **Chat:** không cần gõ; kết quả tự ghi vào file. Auto hỏi bạn **tên điền vào ô `試験者`** của Round (Enter = Auto (Playwright); ô `試験日` là ngày chạy), hỏi có ghi lên Google Sheet không, và sau khi ghi xong hỏi có mở Sheet xem không. Khi AI chạy hộ ở chế độ xác nhận từng bước, AI hỏi bạn các việc này trước, ghi file chỉ sau khi bạn xem báo cáo và OK.
- **Ghi một lượt cũ hơn:** mỗi lượt chạy có bản sao kết quả trong `report/runs/`. Lượt chạy không ghi file thì cuối lượt Auto in sẵn câu lệnh ghi đúng lượt đó (có `RUN_ID`), nên chạy thêm lượt khác cũng không ghi nhầm. Muốn ghi lượt đó thì chat `Ghi kết quả lượt chạy lúc <giờ> vào file`.
- **Đầu ra:** Round mới trong file TC full, hoặc cột `Result <ngày>` trong file checklist; kết quả trên Sheet nếu chọn.
- **Cần kiểm:** nếu ghi lên Sheet mà Auto báo chưa nối connector thì làm theo Bước 1 rồi chạy lại việc ghi (xem Ca 4). Round mới (hoặc cột `Result <ngày>`) có kết quả, Round cũ không đổi; TC Failed có nhãn ở cột Note. Với Sheet: mở Sheet kiểm màu, ô chọn Passed/Failed, ô gộp và đúng dòng của màn vừa ghi.
- **Tình huống:** xem [Xử lý sự cố, Bước 6](xu-ly-su-co.md).

![Minh hoạ các cột Round](images/10-excel-round-minh-hoa.png)

*Hình minh hoạ các cột Round, dựng từ dữ liệu dự án thử, không phải ảnh chụp Excel. Cần thay bằng ảnh thật.*

### Bước 7. Bug (khi có TC Failed do lỗi app)

- **Đầu vào:** mã TC Failed; Backlog đã khai báo ở Bước 2.
- **Chat:** `Viết bug cho TC <mã TC>`. Dev sửa xong: `Dev sửa xong, kiểm tra lại`. Lúc kiểm lại, AI chạy lại các TC của bug đó (mỗi TC ít nhất 2 lần), rồi đề xuất thêm danh sách TC ở màn khác dùng chung phần đã sửa (cùng action, API, element) kèm lý do; bạn quyết có chạy lại hay không, AI không tự chạy. AI không chạy lại cả màn của TC bug; muốn chạy cả màn thì chat `Chạy lại màn <tên màn> của dự án <tên dự án>`.
- **Đầu ra:** file bug trong `bugs/`, form Backlog điền sẵn; sau khi kiểm lại có Round mới. Chưa đăng nhập Backlog thì Chrome mở trang đăng nhập, bạn đăng nhập ngay ở đó (chờ tối đa 5 phút), Auto lưu phiên rồi điền form tiếp.
- **Cần kiểm:** trước khi bấm Add: tiêu đề nêu đúng lỗi, các bước tái hiện làm theo được, kết quả thực tế và mong đợi khớp ảnh khoanh đỏ, không có mật khẩu hay dữ liệu cá nhân trong file và ảnh. Ô Assignee: có điền thì kiểm đúng người, để trống thì chọn tay (xem `knowledge/owners.md` ở Bước 2). Nội dung bug đúng với những gì bạn thấy; bạn tự bấm Add trên Backlog (AI không bấm); comment kiểm lại chỉ gửi sau khi bạn trả lời OK.
- **Tình huống:** xem [Xử lý sự cố, Bước 7](xu-ly-su-co.md).

### Bước 8. Chạy lại và chạy tất cả các màn (từ lần thứ hai)

Màn đã làm xong ở Bước 4 thì script đã có, **không cần làm lại Bước 2, 3, 4**. Chỉ chạy lại.

- **Đầu vào:** dự án đã có ít nhất một màn có script (làm xong Bước 4).
- **Chat:**
  - Chạy lại một màn: `Chạy lại màn <tên màn> của dự án <tên dự án>`
  - Chạy tất cả các màn đã có script: `Chạy tất cả các màn của dự án <tên dự án>`
  - Chạy lại Smoke hoặc Regression: `Chạy smoke cho dự án <tên dự án>` (hoặc `regression`)
  - Làm thêm một màn mới: `Làm màn <tên màn mới> của dự án <tên dự án>` (mỗi lần một màn)
  - Spec đổi, chưa biết TC nào: `Spec đổi ở phần <tên phần> của dự án <tên dự án>`. Auto chỉ ra TC liên quan; bạn cập nhật các TC đó (bằng MCP, agent sinh TC hoặc tự sửa, Auto không sửa TC) rồi chat `xong`. Auto tự tìm TC đã đổi và chạy lại đúng các TC đó
- **Đầu ra:** báo cáo HTML mới; kết quả ghi thành Round mới (hoặc cột `Result <ngày>`), Round cũ giữ nguyên.
- **Cần kiểm:** số màn và số TC chạy đúng; màn nào chưa có script thì Auto báo, không bỏ qua im lặng; kết quả mới so với lần trước (TC nào đổi từ Passed sang Failed).
- **Tình huống:** xem [Xử lý sự cố, Bước 8](xu-ly-su-co.md).


### Cuối sprint: xuất báo cáo tổng quan

Việc của cả sprint (nhiều màn), làm sau khi các màn đã chạy xong và ghi kết quả (Bước 6). Không nằm trong luồng làm từng màn.

- **Đầu vào:** các màn của sprint đã có kết quả trong file TC; TC kiểm tay đã điền kết quả; Sprint, Goal và nhóm Epic / Feature / Story của sprint đã khai trong `knowledge/report-groups.md` (dòng `Sprint: …` và `Goal: …`; sang sprint mới thì đổi hai dòng này). Số liệu là trạng thái lúc xuất nên xuất vào cuối sprint đang chạy.
- **Chat:** `Xuất report sprint <số sprint> cho dự án <tên dự án>` (không nói sprint thì Auto lấy dòng `Sprint:` trong `report-groups.md`, không có thì hỏi; agent tự chạy lệnh, bạn không cần gõ lệnh; gõ tắt `/report <tên dự án>` cũng được).
- **Đầu ra:** `projects/<dự án>/report/test-report-sprint-<số>.html` (mỗi sprint một file, không ghi đè sprint trước): Goal, % goal, có thể release không (đề xuất Pass / Condition pass / Failed), cây Epic > Feature > Story > task, bảng bug còn mở và bảng Risk.
- **Cần kiểm:** Auto kiểm trước và báo những gì còn thiếu (chưa có Goal, màn chưa có nhóm, TC auto hoặc TC kiểm tay chưa có kết quả, TC Failed chưa có bug). Bạn chọn xuất luôn hoặc bổ sung rồi xuất sau. Đề xuất của báo cáo do tester leader xem và quyết; Auto không kết luận thay.
- **Cách đọc báo cáo và tiêu chí:** hỏi AI, ví dụ `Giải thích cách đọc báo cáo sprint` (tài liệu nằm trên MCP `auto-agent`).

## 2. Chạy theo bộ: Full, Smoke, Regression

Gõ `npm test` trong thư mục Auto (thư mục đã giải nén ở Bước 1). Auto hỏi lần lượt:

1. Dự án, môi trường (nếu dự án có nhiều môi trường), test cần chạy, và tài khoản (nếu có nhiều).
2. **Chạy bộ test nào.** Đây là câu hỏi bắt buộc trước mỗi lượt.
3. Nếu chọn Full: chọn thêm mức Priority (P1, P1+P2, P1+P2+P3 hoặc tất cả).
4. Hiển thị trình duyệt hay chạy ngầm, và tốc độ thao tác nếu hiển thị. Lần đầu chạy một bộ nên chọn hiển thị để xem Auto thao tác.

Bộ test quyết định các case được chạy và nơi ghi kết quả:

| Bộ | Chạy các case nào | Kết quả ghi vào |
| --- | --- | --- |
| Full | Các case AUTO trong file TC đầy đủ, theo Priority đã chọn | File TC full (một Round mới) |
| Smoke | Các case nằm trong file smoke checklist | Chính file smoke checklist |
| Regression | Các case nằm trong file regression checklist | Chính file regression checklist |

File smoke và regression có cột **Trace** ghi ID của test case gốc. Một dòng có thể có nhiều ID (ví dụ `CC-009, CC-029`) và ghi chú trong ngoặc như `CC-021 (Manual)` (phần trong ngoặc bị bỏ qua). Auto dùng cột này để tìm đúng case trong file TC full. Hai màn có cùng mã case thì Auto phân biệt bằng cột tên màn hoặc Category của dòng đó. ID dòng của smoke dạng `SMK-<dự án>-001`, của regression dạng `TCs-1`. Trace có thể là một cột trong bảng, hoặc một bảng `Trace` riêng (smoke: `ID | TC`; regression: `ID | Key | Smoke | TC`) như file do MCP sinh. Trên Google Sheet mã dòng là `TCs-1…` cho cả smoke và regression, còn cột Trace ID giữ mã case gốc. Nếu vẫn không phân biệt được, Auto báo lỗi và dừng, không đoán.

Một dòng checklist mà case gốc là MANUAL hoặc chưa có script sẽ không chạy; Auto liệt kê các dòng đó trước khi chạy.

## 3. Sau khi chạy: ghi kết quả

Gõ `npm test <dự án> <màn>` trong terminal thì Auto hỏi chạy **Full, Smoke hay Regression** trước khi chạy (không hỏi khi có `--grep`, `FULL=1`, `SMOKE=`/`REGRESSION=`). AI chạy hộ (không có bàn phím) thì `npm test` **dừng** nếu chưa biết bộ test (`FULL=1`, `SMOKE=`, `REGRESSION=`), có ghi Sheet không (`WRITE_SHEET=1|0`, khi dự án có link Sheet) và tên ô `試験者` (`TESTER_NAME`); AI hỏi bạn đủ các mục đó một lần rồi chạy lại.

Chạy xong, báo cáo HTML tự mở để bạn xem kết quả trước. Áp dụng cho cả Full, Smoke và Regression. Mặc định của mọi dự án:

1. **Ghi vào file: Auto tự ghi, không hỏi.** Smoke ghi vào file smoke, Regression ghi vào file regression, Full ghi vào file TC full. Smoke và Regression không bao giờ ghi vào file TC full. Dự án nào cần khác thì khai trong `config.json`, mục `defaults`; khi đó Auto hỏi hoặc in sẵn lệnh để ghi sau. AI chạy hộ ở chế độ xác nhận từng bước thì không tự ghi: bạn xem báo cáo, OK rồi AI mới ghi.
2. **Ghi lên Google Sheet: Auto luôn hỏi** (ghi lên Sheet khó hoàn tác), và cho bạn xem kế hoạch ghi trước khi ghi.

Với file smoke và regression, mỗi lượt ghi thêm một nhóm ba cột `Result Sprint N`, `Tester`, `Note` vào bên phải bảng; các cột gốc giữ nguyên. Chạy lại trong cùng sprint thì ghi đè nhóm cột của sprint đó; sang sprint khác thì thêm nhóm mới, sprint cũ được giữ. (Dự án chưa khai sprint thì nhóm cột đặt theo ngày: `Result <ngày>`.) Dòng có nhiều TC: Failed nếu có TC fail (Note ghi mã TC và lý do), Not Run nếu thiếu TC trong lượt chạy, còn lại Passed; TC chạy tay bị bỏ qua và ghi vào Note. File Excel phải đóng trước khi ghi kết quả vào file TC full.

### Ghi lên Google Sheet

Việc ghi lên Sheet chạy qua connector Google Sheets (đã nối ở Bước 1); Auto tự nhờ AI ghi, bạn không phải chat thêm. Khi bạn trả lời Có, Auto xử lý theo link Sheet của đúng bộ:

- **Smoke và Regression:** Sheet theo mẫu công ty (tiêu đề dòng 11–12, dữ liệu từ dòng 13, ID ở cột B, mỗi sprint một khối `Result | Tester | Note`). Kết quả đi vào **khối của đúng sprint**: chạy smoke Sprint 1 thì vào khối Sprint 1, Sprint 2 vào khối Sprint 2. Chạy lại cùng sprint thì cập nhật khối đó, khối sprint khác không bị đụng. Sprint chưa có khối thì Auto tạo khối mới ngay sau khối trước (chép định dạng, ghi tên khối và ngày); nếu vị trí đó đã có dữ liệu lạ thì dừng và báo. Auto tìm dòng theo ID ở cột B; mã khác nhau (file ghi `SMK-…`, Sheet ghi `TCs-…`) thì tìm theo Trace ID (smoke) hoặc Main case (regression). Auto chỉ ghi 3 ô của các dòng trong checklist, rồi đọc lại đối chiếu và chỉ báo xong khi ghi đủ mọi dòng. Auto **không tự dò tab theo ID** và không ghi vào tab có hậu tố `(cũ)`: tên tab và sprint lấy từ `config.json` mục `checklist` (`sprint`, `tabs.smoke`, `tabs.regression`) hoặc cờ `--tab`, `--sprint`. Ghi tay: `npm run smoke-result <dự án> <file checklist> -- --sheet --tab "<tên tab>" --sprint <N> [--link <url>] [--dry-run]` (`--dry-run` chỉ in dữ liệu, không ghi gì).
- **Full, đã có link:** link nằm trong file `knowledge/project.md` của dự án, mỗi bộ một dòng (`function` cho Full, `smoke`, `regression`). Auto đọc Sheet bằng phiên Google của bạn (chưa đăng nhập thì Chrome tự mở để bạn đăng nhập, dùng tài khoản được chia sẻ Sheet), tính Round mới nằm ở cột nào, lập kế hoạch ghi (ghi vào dòng nào, cột nào), cho bạn xem và hỏi xác nhận, rồi ghi. Lần đầu Auto ghi trong ngày thì thêm Round mới ngay sau Round cuối; chạy lại cùng ngày thì cập nhật Round của hôm đó. Ghi xong Auto đọc lại Sheet và cảnh báo nếu cột cũ bị đổi; xong hỏi có mở Sheet để xem không.
- **Chưa có link:** Auto xin bạn dán link Sheet. Link đúng dạng `docs.google.com/spreadsheets/d/...` được lưu vào `knowledge/project.md`, lần sau không hỏi lại.
- **Không có link:** để trống. Nếu kết quả đã ghi vào file ở câu trước thì giữ ở đó. Nếu file chưa được ghi (dự án đặt không tự ghi file) thì Auto hỏi "ghi vào file `.md` được không?"; đồng ý thì ghi, không đồng ý thì không ghi gì và in lệnh để ghi sau.

## 4. Xuất test report cuối sprint

Việc của **cả dự án, cả sprint**, không thuộc luồng từng màn (Bước 1–8). Làm vào cuối sprint, sau khi các màn đã chạy và ghi kết quả.

**Cách xuất:** chat `Xuất report sprint 5 cho dự án <tên dự án>` (hoặc `/report <tên dự án>`). Không nói sprint thì Auto lấy dòng `Sprint:` trong `knowledge/report-groups.md`; file cũng không có thì Auto hỏi bạn.

**Chuẩn bị trước** (Auto kiểm giúp, thiếu thì báo):

- **Phạm vi sprint:** chat `Lập phạm vi sprint cho dự án <tên dự án>` rồi dán goal hoặc danh sách story PM đưa (kiểu viết nào cũng được), kèm tên sprint và ngày, vd. `Sprint 9 (21/10/2026 – 03/11/2026)`. Auto tách từng mục, đề xuất mục nào ứng với sheet TC nào và nói vì sao; bạn chỉ sửa chỗ sai rồi duyệt. Mục chỉ làm dev trong sprint không vào báo cáo. Kết quả lưu ở `knowledge/sprints/`, mỗi sprint một file. Chưa lập thì báo cáo lấy mọi sheet của dự án.
- `knowledge/report-groups.md`: dòng `Goal:`, dòng `Sprint:` và nhóm Epic / Feature / Story của từng màn (chỉ dùng khi chưa có file phạm vi sprint; có rồi thì Goal và nhóm lấy từ file đó).
- Kết quả của từng TC đã ghi vào cột `Auto test Result` của file TC `.md` (Bước 6). TC kiểm tay mà TE chỉ cập nhật trên Google Sheet thì Auto **luôn đọc Sheet của các sheet trong sprint** để lấy kết quả mới nhất, không hỏi trước: mỗi TC lấy kết quả ở lượt test (Round) có ngày mới nhất, không quá ngày kết thúc sprint. Auto chỉ đọc Sheet và ghi kết quả vào file TC trên máy. Ngày của Round nhập nhằng (vd. `03/11/2026`) thì Auto hỏi bạn thứ tự ngày tháng, không đoán. Không vào được Sheet (VPN, chưa đăng nhập) thì Auto dừng và nhờ bạn tải từng tab về CSV, không xuất report với số liệu cũ.
- Bug đã có mã Backlog (bug nháp tính là chưa đóng).

Auto báo các mục còn thiếu (tối đa khoảng 8 dòng). Bạn chọn **xuất luôn** (chỗ thiếu hiện "chưa có số liệu") hoặc **làm đủ rồi xuất sau**.

**Đầu ra:** `projects/<dự án>/report/test-report-sprint-<số>.html` và `report/summary.json`. Mỗi sprint một file, không ghi đè sprint trước; không xuất file `.md`. Chữ trong báo cáo viết tiếng Anh, trừ Goal, tên Epic / Feature / Story và tên task lấy từ file của dự án.

**Một hoặc nhiều sprint:** `Xuất report sprint 9 cho dự án <tên dự án>` xuất một sprint; `Xuất report sprint 8 và 9 cho dự án <tên dự án>` xuất nhiều sprint vào **một file** (`test-report-sprint-8-9.html`): đầu trang là số tổng cả đợt, bên dưới là từng sprint có Goal, % goal và Release / Not release riêng. Gõ `/report <tên dự án>` mà không nói sprint thì Auto đề xuất **sprint hiện tại** (hôm nay nằm trong ngày sprint) và cho bạn chọn thêm sprint khác. Mỗi sprint cần file phạm vi riêng ở `knowledge/sprints/`; Goal lấy từ file đó. Mục làm dở sprint 8, làm tiếp sprint 9 hiện ở cả hai sprint; số tổng cả đợt đếm mục đó một lần. Mỗi mục có mã ticket (`#1025`, `[DIP-15]` trong tên mục, hoặc ghi ở ô thứ 4 của dòng mục trong file sprint) để gộp đúng khi xuất nhiều sprint.

**Release / Not release:** US nào không release trong sprint thì bạn (hoặc leader / PM) khai: thêm `| Không` vào cuối dòng của US trong `knowledge/report-groups.md` (cột `Release`; để trống hoặc `OK` là có release), hoặc đặt `release` là `false` trong file phạm vi sprint. Báo cáo ghi hai dòng `Release: …` và `Not release: …` (tên US) ở ô Goal progress. US không release **không tính** vào % goal và kết luận đề xuất, nhưng chi tiết bên dưới (cây Epic → task, bảng Open bugs, bảng Risk) vẫn hiện đủ số liệu, chỉ gắn nhãn "Not released". Auto **không tự đổi nhãn**; chỉ gợi ý chip đỏ "Suggest: not release" cho US có bug High chưa đóng, TC P1 Failed hoặc pass dưới 80% (chi tiết: hỏi AI "cách Auto gợi ý not release").

**Cách đọc báo cáo:** Goal và % đạt goal, Release / Not release, 4 ô số, cây Epic > Feature > Story > task (mở từng tầng), Open bugs, Risk. Đề xuất **Pass / Condition pass / Failed** chỉ là gợi ý từ số liệu; tester leader quyết định.

![Báo cáo cuối sprint (dữ liệu mẫu của dự án demo-members)](images/11-test-report-sprint.png)

**Lưu ý:** số liệu là trạng thái lúc xuất, nên chỉ xuất vào cuối sprint đang chạy; báo cáo của sprint cũ giữ nguyên trong file riêng. TC đã bỏ (cột Lý do bắt đầu bằng "Old TC", "TC cũ", "Bỏ" hoặc "Dropped") không tính vào báo cáo.

## 5. Nguồn test case và checklist: ai tạo, Auto cần gì

Auto **không bắt buộc dùng một công cụ nào để tạo test case hay checklist**. Auto chỉ cần file có đúng nội dung; ai tạo, tạo bằng gì (MCP `ai-qc-framework`, agent cá nhân, tay) đều được. Áp dụng giống nhau cho TC Full, Smoke và Regression:

| Tình huống | Làm gì |
| --- | --- |
| **Chưa có TC** (chỉ có spec hoặc Figma) | Nhờ tạo TC trước, bằng MCP hoặc agent cá nhân đều được. Miễn có TC dạng `.md`, Excel hoặc Google Sheet là Auto đọc được (Bước 3). |
| **Đã có TC** | Dùng luôn bộ đã có, không tạo lại. Auto đọc đúng định dạng đang có (Bước 2 khai báo cột; Bước 3 đọc Sheet). |
| **Smoke / Regression: chưa có file** | Tạo theo một trong ba cách ở bảng dưới, rồi đưa file vào `release/`. |
| **Smoke / Regression: đã có file** | Dùng luôn. Auto chỉ cần mỗi dòng có **ID, tên màn, Main case và Trace** (ID TC gốc). |

Chọn Smoke hoặc Regression mà dự án chưa có file (trong thư mục `release/` của dự án, tên file có chữ `smoke` hoặc `regression`) thì Auto không tự chạy bộ khác thay thế. Auto hỏi tạo file bằng cách nào:

| Cách | Auto làm gì | Bạn làm gì |
| --- | --- | --- |
| Nhờ AI tạo bằng MCP | In sẵn câu chat rồi thoát | Dán câu đó cho AI, đợi file xuất hiện trong `release/`, rồi chạy lại `npm test` |
| Tự tạo tay | Sinh sẵn file khung có đủ cột và mở ra | Điền từng dòng (ID, tên màn, Main Case, Trace), lưu, chạy lại |
| Có file từ công cụ khác (agent cá nhân, file làm tay…) | Hỏi đường dẫn, kiểm có cột ID, tên màn và Trace, chép vào `release/` | Nhập đường dẫn file; thiếu cột thì bổ sung rồi chạy lại |

Gợi ý nội dung khi nhờ tạo (MCP hoặc agent cá nhân đều theo được):

- **Smoke:** chọn TC P1 và P2, lọc theo các luật ở `rules/auto-tc-selection.md` mục 4. MCP có skill `smoke-test-checklist` (bản 1.3.0) sinh đúng định dạng này, kèm bảng Trace.
- **Regression:** gom các dòng smoke thành workflow theo role, cộng phần thay đổi của sprint (thêm, sửa, bỏ, giữ); bạn duyệt bảng thay đổi rồi mới dựng file. MCP có skill `regression-test-suite` cho việc này.
- **Sprint đầu của Regression:** có thể dựng file `.md` bằng `npx tsx scripts/regression-md.ts <file regression-sprint-N.json>`.
- **Sprint sau của Regression:** Auto **không phụ thuộc** công cụ dựng file. Bản sprint N là file mới (bằng MCP, agent cá nhân hoặc tay) gồm toàn bộ dòng của sprint N-1 cộng phần thay đổi, mỗi dòng vẫn có ID và Trace. Chưa có `regression_tool.py` bản 1.1 thì nhờ agent cá nhân hoặc làm tay; đừng dùng `regression-md.ts` cho sprint sau (script dừng, không đoán). Không ghi đè file sprint trước và kết quả đã điền.

### Khi TC gốc đổi: checklist có thể đã cũ

Cột Trace trỏ về TC gốc theo mã, nên TC đổi nội dung, đổi AUTO sang MANUAL (hoặc ngược lại) hoặc bị xoá thì dòng checklist không tự cập nhật. Auto xử lý bằng một **mốc xác nhận**:

1. Khi bạn đã duyệt xong checklist, chạy `npm run checklist-check <dự án> <file checklist> accept`. Auto ghi lại dấu vân tay của từng TC trong cột Trace vào file `<tên checklist>.trace-lock.json` cạnh checklist.
2. Mỗi lần chạy Smoke hoặc Regression (hoặc ghi kết quả), Auto so với mốc và cảnh báo dòng nào cần rà: TC đổi nội dung, đổi AUTO sang MANUAL (dòng đó sẽ không còn chạy tự động), đổi MANUAL sang AUTO, hoặc mất. Cảnh báo chỉ nhắc, không chặn lượt chạy.
3. Kiểm bất cứ lúc nào, không cần chạy test: `npm run checklist-check <dự án> <file checklist>` (có chỗ cần rà thì lệnh kết thúc với mã 2).
4. Rà xong (sửa Main case, hoặc nhờ MCP / agent dựng lại phần đổi) thì chạy lại lệnh `accept` để ghi mốc mới.

Checklist chưa có mốc thì Auto nhắc một dòng ở mỗi lượt chạy cho tới khi bạn chạy `accept`. Cũng nên chạy lệnh này mỗi khi TC Full vừa được sửa hàng loạt, trước khi sang sprint mới.

### Khi Google Sheet đổi: file trên máy có thể đã cũ

Ở trên là trường hợp TC trên máy đổi. Trường hợp ngược lại: **người khác sửa TC, Smoke hoặc Regression trên Google Sheet** mà bạn chưa nhập lại, nên file trên máy (`testcases/*.md`, `release/*.md`) vẫn là bản cũ. Auto kiểm bằng mốc của Sheet:

1. Khi file trên máy đã khớp Sheet (vừa nhập xong Bước 3, hoặc vừa cập nhật file `release/`), chạy `npm run sync-check <dự án> accept`. Auto đọc các tab đã khai (TC Full theo `tcSheet`; Smoke và Regression theo `checklist.tabs` trong `config.json`; link lấy từ `knowledge/project.md`) và ghi mốc vào `projects/<dự án>/_auto/sheet-snapshot.json`.
2. Từ đó mỗi lượt `npm test` tự đọc lại Sheet và nhắc nếu Sheet đã đổi (sửa, thêm, xoá TC hay dòng checklist). Chỉ nhắc, không chặn. Không có mạng, chưa đăng nhập Google (`npm run google login`) hoặc chưa có mốc thì bỏ qua, không báo lỗi.
3. Xem chi tiết bất cứ lúc nào: `npm run sync-check <dự án>`. Lệnh liệt kê bộ nào đổi và mã TC hoặc dòng nào sửa, thêm, xoá. Chỉ đọc Sheet, không ghi gì. Có chỗ lệch thì lệnh kết thúc với mã 2.
4. Cập nhật file trên máy theo Sheet:
   - **TC Full:** nếu bạn đã sửa tay file `.md` thì chép các TC đổi vào đó (nhập lại bằng `--force` sẽ mất phần đã sửa). Nếu chưa sửa tay thì `npm run import-sheet <dự án> <link Sheet> <tên tab> -- --force`.
   - **Smoke / Regression:** cập nhật file trong `release/` theo Sheet, rồi `npm run checklist-check <dự án> <file> accept`.
5. Xong thì `npm run sync-check <dự án> accept` để ghi mốc mới.

Mốc chỉ tính phần nội dung TC và các cột mô tả của checklist, không tính các cột kết quả (`Result`, `Tester`, `Note`), nên Auto ghi kết quả lên Sheet không làm mốc báo đổi.

### Spec của BA

Tài liệu của BA nằm trong repo của dự án (Knowledge Base, trên Bitbucket). Bạn clone repo đó về máy bằng git, đặt trong thư mục `projects/<tên dự án>/knowledge/spec/` có sẵn của dự án:

```bash
cd projects/<tên dự án>/knowledge/spec
git clone <link repo tài liệu của BA>
```

Chưa biết lấy link repo ở đâu hoặc làm bước nào thì hỏi AI hoặc người phụ trách dự án. Máy cần có quyền đọc repo (khoá SSH hoặc tài khoản đã được thêm vào repo); chưa có thì nhờ người quản lý repo cấp. AI không nhập mật khẩu hộ bạn.

BA cập nhật tài liệu thì vào thư mục vừa clone chạy `git pull`, không copy lại bằng tay. Tài liệu đã có sẵn trên máy thì copy cả thư mục vào `knowledge/spec/`.

AI không đọc cả thư mục tài liệu vì tốn token. Ở Bước 4, với TC chưa auto được vì chưa rõ, AI hỏi bạn có muốn bổ sung tài liệu không; bạn gõ `@` rồi chọn đúng file spec của màn đó (cần hiểu dự án để chỉ đúng file). Dự án không có tài liệu thì TC thiếu thông tin giữ MANUAL, AI không cố build.

---

# Phụ lục

Các phụ lục dưới đây thay cho các file hướng dẫn cũ (bắt đầu nhanh, cài đặt, hỏi đáp). Dòng có ⚠️ là chỗ chưa kiểm trên máy mới hoàn toàn: gặp chỗ không giống mô tả thì chụp màn hình gửi người phụ trách.

## Phụ lục A. Biểu mẫu khai báo dự án: hỏi gì, điền gì

Các giá trị dưới đây là ví dụ giả, đừng chép nguyên. Ô nào chưa biết thì để trống, bổ sung sau. Điền nhầm thì chat `Mở lại biểu mẫu`.

| Biểu mẫu hỏi | Bạn điền dạng như | Lấy ở đâu |
| --- | --- | --- |
| Địa chỉ trang web (URL) | `https://qa.tencongty.vn` | Copy trên thanh địa chỉ trình duyệt của site test. Dán nhầm cả trang đăng nhập cũng được, công cụ tự cắt về địa chỉ gốc |
| Tên đăng nhập | `tester01@tencongty.vn` | Tài khoản test người phụ trách cấp |
| Mật khẩu | (mật khẩu của tài khoản đó) | Gõ vào ô ẩn ký tự, không dán vào chat |
| Basic Auth, tên và mật khẩu | `qa-user` / `********` | Chỉ điền khi mở site thấy hộp thoại hỏi tên và mật khẩu hiện **trước** trang đăng nhập. Không có thì để trống |
| File test case (Excel `.xlsx`) | `DanhSachTC.xlsx` | Kéo thả vào ô, hoặc bấm chọn. TC nằm trên Google Sheet thì bỏ qua, xem Bước 3 |
| File spec / đặc tả | `man-hinh-thanh-vien.md` | Không bắt buộc. Tài liệu của BA nằm ở repo thì không kéo thả: clone vào `knowledge/spec/` (mục "Spec của BA") |
| Link Google Sheet | `https://docs.google.com/spreadsheets/d/1AbC.../edit?gid=0#gid=0` | Mở Sheet, copy nguyên thanh địa chỉ |
| Địa chỉ Backlog | `https://tencongty.backlog.com` | Địa chỉ Backlog của công ty |
| Mã dự án trên Backlog | `ABC` | Chữ in hoa ở đầu mã issue: issue `ABC-123` thì mã là `ABC` |
| Trạng thái "Dev đã sửa, chờ test", "Đã kiểm tra, đóng", "Mở lại" | `Ready For Testing` / `Closed` / `Open` | Ghi đúng tên đang hiện trên Backlog |
| Hệ thống này làm gì, ai dùng? | `Trang quản trị nhân viên, chỉ quản trị viên dùng.` | Một hai câu bằng lời của bạn |

Một số điều cần biết khi điền:

- **Tên dự án:** chữ thường không dấu, số và dấu gạch ngang, ví dụ `quan-ly-hoi-vien`. Không chữ hoa, không dấu cách, không dấu `/`; công cụ từ chối tên sai. Chưa biết đặt thế nào thì chat `Đặt giúp tôi tên dự án cho hệ thống quản lý hội viên`.
- **Chỉ có một tài khoản, không biết là admin hay user:** điền vào ô admin nếu tài khoản có quyền quản trị hoặc thấy đủ chức năng; không chắc thì hỏi người phụ trách site. Chỉ cần tài khoản thứ hai khi test case có dòng đăng nhập bằng user hoặc kiểm phân quyền.
- **Quên chọn file test case:** biểu mẫu nhắc và có nút Vẫn lưu, bấm cũng được. Bổ sung sau bằng cách bỏ file `.xlsx` vào thư mục dự án rồi chat `Tôi đã bỏ file test case vào thư mục dự án`.
- **Mật khẩu:** chỉ ghi vào file `.env` trên máy bạn, không vào chat, test case hay mạng. Không cần token hay API key nào.
- **Cảnh báo "chưa khai loggedInSign" hay "kiểm đăng nhập yếu":** chỉ là cảnh báo, không chặn. Chạy test vẫn được.

## Phụ lục B. Việc nhạy cảm, đọc trước khi chạy lần đầu

Máy test thao tác thật trên site test: bấm nút, nhập, tạo hoặc xoá dữ liệu, có TC còn đổi mật khẩu.

1. **TC đổi dữ liệu thật thì AI hỏi bạn trước** (trong bảng "TC cần sửa"), ví dụ "TC này đổi mật khẩu thật của tài khoản test, sau đó đổi lại, đúng không?". Chỉ trả lời Có khi bạn chấp nhận. Mỗi TC chỉ xoá dữ liệu do chính nó tạo (tên chứa mã TC và ngày giờ chạy), không xoá dữ liệu có sẵn của site.
2. **Chạy xong, kiểm lại ba việc:**
    - Có TC đổi mật khẩu: đăng nhập thử bằng mật khẩu cũ còn được không.
    - Báo cáo có dòng "data sót" hoặc cảnh báo dọn dữ liệu không. Có thì nhờ AI liệt kê.
    - Trong file test case, Round mới có kết quả và Round cũ không bị đổi.
3. **Lượt chạy bị dừng giữa chừng** (tắt máy, đóng cửa sổ): dữ liệu thử có thể còn sót trên site, tên dạng `…-<tháng ngày>-<giờ phút giây>`, ví dụ `MB009-1018-214047`. Dự án mới chưa có bước tự quét dữ liệu sót (chỉ dự án có file `_auto/pages/sweep.ts` mới có). Báo người phụ trách site xoá hoặc nhờ AI xoá đúng các tên đó, không xoá theo cảm tính.
4. **Thư mục `report/` chỉ để trên máy bạn.** Mật khẩu trong file lỗi (`error-context.md`) đã được che thành `***`, nhưng file `trace.zip` của TC fail vẫn ghi lại thao tác gõ mật khẩu. Cần gửi bằng chứng thì gửi báo cáo HTML hoặc ảnh, không gửi nguyên thư mục `report/raw/`.
5. **Bug thật và bug giả lập khác nhau.** Thật: AI mở form Backlog điền sẵn, bạn tự bấm Add, issue được tạo thật và người khác thấy. Giả lập: dùng khi đang tập hoặc chưa được tạo issue thật; chat `Chạy thử giả lập, không tạo bug thật`; mã dạng `…MOCK-1`, không có trên Backlog thật. Bước "dev đã sửa" cũng vậy: AI chỉ gửi comment lên Backlog thật sau khi bạn trả lời OK.

## Phụ lục C. Cài đặt bằng terminal (cho người quen dòng lệnh)

Viết cho macOS. Mọi lệnh gõ trong thư mục `playwright-auto/`. Không dùng terminal thì bỏ qua phụ lục này, đi theo mục 1.

```bash
git clone <địa chỉ repo> && cd techtus-ai-auto-agent/playwright-auto
# team dùng nhánh riêng thì chuyển sang nhánh đó: git checkout <tên nhánh team báo>
npm install
cp .env.example .env
```

`.env` ở thư mục gốc chỉ có một dòng `PROJECT=<dự án mặc định>` (tên thư mục trong `projects/`). Không commit.

**Tài khoản và file TC → `projects/<dự án>/.env`** (chép từ `.env.example`):

| Biến | Điền gì | Bỏ trống khi |
| --- | --- | --- |
| `ADMIN_USER` / `ADMIN_PASSWORD` | Tài khoản test vai trò admin | dự án không có vai trò này |
| `USER_USER` / `USER_PASSWORD` | Tài khoản test vai trò user | dự án chỉ có một vai trò |
| `BASIC_AUTH_USER` / `BASIC_AUTH_PASS` | Mật khẩu lớp ngoài của site (hộp thoại hiện trước trang đăng nhập) | site không có |
| `TC_FILE` | Đường dẫn file TC Excel, ví dụ `projects/<dự án>/testcases/<tên file>.xlsx` | không (bắt buộc nếu dùng Excel) |

Mật khẩu chỉ nằm trong `.env`: không ghi vào TC, test data, report hay chat. Không commit `.env`.

**URL và cách đăng nhập → `projects/<dự án>/config.json`:**

| Khoá | Ý nghĩa |
| --- | --- |
| `baseURL` | URL môi trường test (QA hoặc dev) |
| `loginPath` | Trang chỉ vào được khi đã đăng nhập (dùng kiểm phiên) |
| `loginMode` | `form` (email và mật khẩu thường), `canvas`, hoặc `manual` (có CAPTCHA, tester đăng nhập tay) |
| `loggedInSign` | Dấu hiệu chỉ có khi đã đăng nhập |
| `accounts` | Nhiều vai trò, mỗi vai trò một phiên; chọn bằng menu hoặc `ROLE=admin` |
| `tcSheet` | Màn → sheet trong Excel, ví dụ `{"change-password": ["<tên sheet>"]}` |
| `workers` | Số luồng chạy; môi trường có WAF dùng `1` |
| `backlog` | Cấu hình Backlog (xem bên dưới) |

Chi tiết từng khoá: `rules/login.md` và `project-config.ts`.

**Dự án có nhiều môi trường (QA, STG):** khai khối `environments` trong `config.json`, mỗi môi trường có URL, tài khoản và phiên riêng; môi trường đầu tiên là mặc định. Tài khoản môi trường khác để trong `projects/<dự án>/.env.<môi trường>` (ví dụ `.env.stg`). `npm test` hỏi chọn môi trường, hoặc chạy thẳng `TEST_ENV=stg npm test <dự án>`.

**Đặt file TC Excel:** bỏ file `.xlsx` vào `projects/<dự án>/testcases/`. Sheet chưa có Round nào thì công cụ tự tạo `１回目` (cần ít nhất 4 dòng tiêu đề phía trên TC đầu tiên). File Excel phải đóng khi ghi kết quả.

**Kiểm tra cấu hình** (an toàn, chạy bao nhiêu lần cũng được): `npm run login-check <dự án>` báo biến `.env` nào thiếu (chỉ tên biến), site vào được không, phiên từng account còn dùng được không.

**Chạy thử:**

```bash
npm test                      # menu: dự án → test → account → bộ test → Priority → hiển thị hoặc ngầm
npm test <dự án> <màn>        # chạy thẳng một màn
PRIORITY=P1 npm test <dự án>  # chỉ Smoke theo Priority
ROLE=user npm test <dự án>    # đổi account
HEADED=1 npm test <dự án>     # hiển thị trình duyệt (HEADED=0: chạy ngầm)
```

Cờ của lệnh `npm run` đặt sau `--`, ví dụ `npm run fill-result <dự án> -- --same-round`. Thiếu `--` thì cờ bật / tắt vẫn chạy đúng, còn cờ có giá trị (`--tab "…"`, `--spec "…"`) làm lệnh dừng và in cách gõ đúng. Tên ô `試験者` truyền bằng biến: `TESTER_NAME="Tên" npm run fill-result <dự án>`.

Lọc Priority chỉ chạy TC AUTO có script; trước khi chạy màn hình in số TC sẽ chạy và số MANUAL bị bỏ qua, nếu không có TC nào thì dừng. Playwright tự đăng nhập mới đầu mỗi lượt. Tiến độ trong lúc chạy ở `report/LIVE_TRACKING.md`.

**Backlog (log và verify bug), không cần API key:** công cụ điền sẵn form trong Chrome, tester tự bấm Add.

1. `config.json` → `backlog`: `url`, `projectKey`, `issueType` (mặc định `Bug`), và ba trạng thái `statusReadyToVerify`, `statusVerified`, `statusReopen`. Dự án chưa dùng Backlog để trống.
2. Lần đầu hoặc hết phiên: `npm run backlog <dự án> login` (không bắt buộc: `npm run bug` gặp trang đăng nhập cũng chờ bạn đăng nhập). Chrome mở trang Backlog, bạn tự đăng nhập (và tự nhập mã 2FA nếu có); công cụ chờ tối đa 5 phút rồi lưu phiên vào `projects/<dự án>/.auth/backlog.json` (không commit). ⚠️ Hộp thoại Basic authentication trước trang đăng nhập Backlog chưa kiểm trên Backlog thật.
3. Dự án không dùng Backlog: để trống khối `backlog`, không chạy `npm run bug` hay `verify-bug`. Bug viết thành file `.md` trong `projects/<dự án>/bugs/<màn>/` theo `bug/bug-report.md`, tester tự đem nội dung đăng lên nơi team dùng.
4. Môi trường không được tạo bug thật: `npm run bug <dự án> <file bug> -- --mock` (mã giả `…MOCK-<n>`).

## Phụ lục D. AI không làm thay bạn, và từ cần biết

**AI không làm thay bạn:** không nhập mật khẩu hộ · không bấm Add tạo bug trên Backlog · không sửa Expected hay bước của test case để cho TC pass · không ghi đè kết quả lượt trước · không đưa mật khẩu hay token vào chat.

**Từ cần biết:**

- *TC* = test case. *Auto* = máy chạy được, *Manual* = cần người làm. *P1* = ưu tiên cao nhất.
- *Màn* = một nhóm test case, thường là một sheet trong file Excel. Auto làm từng màn một.
- *Round* = một lượt chạy, ghi vào một cột mới (`○回目`) trong file test case.
- *Checklist* = danh sách các case chạy theo bộ Smoke hoặc Regression; cột *Trace* ghi mã case gốc trong file TC full để Auto tìm đúng case.
- *MCP* = công cụ phụ của Claude Code (ví dụ để điều khiển trình duyệt); *connector* = kết nối của ứng dụng Claude tới dịch vụ ngoài như Google Sheets. Cài một lần theo Bước 1.
- *Healer* = bước AI tự sửa cách tìm nút khi script chạy hỏng vì giao diện đổi; chỉ sửa cách tìm và cách chờ, không sửa kết quả mong đợi.
- *`script-map.md`* = bảng AI ghi từng bước test case được máy làm thế nào, để bạn đối chiếu với test case gốc.
- *Spec* = tài liệu mô tả site phải chạy thế nào (không bắt buộc). AI dùng để đối chiếu khi test case thiếu hoặc khác spec.
- *Admin / user* = hai loại tài khoản (quản trị, người dùng thường).
- *Basic Auth* = hộp thoại hỏi tên và mật khẩu hiện trước trang đăng nhập.
- *VPN* = mạng công ty; site test thường chỉ vào được khi bật VPN.
- *Backlog* = công cụ ghi bug của công ty.

**Câu hay dùng:** `OK` · `Chỗ này chưa đúng: <chỗ nào>` · `Dừng ở đây` · `Tôi đang ở bước nào?` · `Cho tôi xem kết quả lần chạy gần nhất`

**Chưa kiểm:** cài Node, Chrome, Claude trên máy trắng; thao tác trong tab Code của app Claude; kéo thả file trong biểu mẫu; đọc Google Sheet; đăng nhập Backlog thật (2FA); máy Windows.
