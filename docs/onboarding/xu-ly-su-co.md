# Xử lý sự cố

Tài liệu này gom các tình huống người chạy hay gặp và cách xử lý. Các bước chính ở [huong-dan-su-dung-auto.md](huong-dan-su-dung-auto.md); mỗi bước ở đó dẫn sang đúng mục dưới đây.

## Theo từng bước

### Bước 1. Cài đặt và kiểm tra môi trường

- **MCP `playwright-test` chưa Connected:** AI tự bật bằng `npm run setup-mcp`. Bạn mở một phiên chat mới (thư mục nào cũng được) và dán lại đường dẫn thư mục Auto. Không cần mở Terminal. Báo "đang trỏ thư mục Auto khác" là do máy từng cài một bản Auto ở thư mục khác (bản cũ, đã xoá hoặc đã chuyển chỗ); cách xử lý giống hệt, AI chạy lại `npm run setup-mcp` để trỏ về thư mục đang dùng.
- **Báo 403 hoặc không vào được site:** bật VPN rồi chat `Tôi đã bật VPN, kiểm tra lại`.
- **Còn thiếu mục bắt buộc:** làm xong mục nào thì chat `Kiểm tra lại máy tôi`. Chưa đủ thì không sang Bước 2.

### Bước 2. Khai báo dự án

- **403:** bật VPN.
- **Không vào được site:** kiểm URL rồi chat `Mở lại biểu mẫu`.
- **Basic Auth 401:** điền lại hai ô Basic Auth.
- **CAPTCHA hoặc đăng nhập hai bước:** chat `Chuyển sang đăng nhập bằng tay`; Chrome mở ra và bạn đăng nhập.

### Bước 3. Đọc test case từ Google Sheet

- **"Chưa được chia sẻ Sheet":** đăng nhập đúng tài khoản Google hoặc xin quyền xem Sheet.
- **"Phiên hết hạn":** đăng nhập lại khi Chrome mở, rồi chat `xong`.

### Bước 4. Rà test case và dựng script

- **Đồng ý đề xuất của AI:** chat `Dùng đề xuất của bạn cho tất cả`, không cần sửa file.
- **Muốn tự sửa test case:** sửa, lưu, đóng file rồi chat `Sửa xong, rà lại`.
- **Thiếu dữ liệu để chạy:** chọn `Tạo thêm data` hoặc `Để Blocked`.
- **AI báo trùng mã TC:** lệnh dừng, chưa xuất gì. Sửa mã trùng trong file Excel hoặc Sheet rồi chạy lại.
- **AI báo "nghi bảng map cột không còn khớp":** có người chèn hoặc xoá cột, dòng trong file TC. Đừng tự đoán cột; báo người phụ trách kiểm lại cấu hình cột.
- **Số TC AUTO quá thấp:** đọc cột "Reason" của TC MANUAL; phần lớn do Expected chung chung. Viết Expected cụ thể rồi chat `Sửa xong, rà lại` để phân loại lại.
- **Bảng "TC cần sửa" quá dài:** chat `Dùng đề xuất của bạn cho tất cả` rồi chỉ đọc lại các dòng thuộc TC đổi dữ liệu thật.

### Bước 5. Chọn bộ test và chạy

- **Lần đầu chạy một bộ:** chọn hiển thị trình duyệt để xem Auto thao tác.
- **Passed nhưng bạn thấy site làm sai:** chat `TC <mã TC> tôi thấy site làm sai, kiểm lại script`. Nhiều khả năng script kiểm chưa đủ, không phải site đúng. Đừng ghi lên Sheet cho đến khi TC đó rõ.
- **Nhiều TC Failed cùng một lúc:** thường do VPN rớt, site vừa được cập nhật hoặc phiên đăng nhập hết hạn, không phải từng TC đều lỗi thật. Kiểm site và đăng nhập rồi chạy lại trước khi viết bug.
- **Chưa có file checklist:** Auto hỏi cách tạo (mục 5 của tài liệu chính).
- **Báo 403:** bật VPN rồi chạy lại.
- **Bảng theo dõi ghi nhiều TC hơn đã chọn:** đó là chạy lặp 3 lần (script mới hoặc vừa sửa), ví dụ 5 TC × 3 lần = 15 lượt.

- **Không thấy câu hỏi môi trường:** dự án mới khai một môi trường. Thêm môi trường bằng chat `Thêm môi trường STG cho dự án <tên dự án>: <URL STG>` rồi chạy lại.
- **Báo "TEST_ENV=... nhưng lượt chạy là ..." khi ghi kết quả:** đừng đặt môi trường khi ghi kết quả; Auto tự theo môi trường của lượt chạy vừa xong.
- **Chạy nhầm môi trường:** kết quả đã ghi theo môi trường đó (ghi ở ô 試験者 / 試験日 của Round). Chạy lại đúng môi trường; Round cũ giữ nguyên.

### Bước 6. Ghi kết quả

- **Excel đang mở:** đóng rồi ghi lại.
- **Chưa có link Sheet:** dán link; không có link thì ghi vào file `.md`.
- **Auto báo "Chưa nối connector Google Sheets":** làm theo claude.ai → Settings → Connectors → Google Sheets (đúng tài khoản có quyền mở Sheet), chat `Kiểm tra lại máy tôi`, rồi ghi lại bằng `Ghi kết quả lượt vừa chạy lên Google Sheet`. Kết quả không mất: mặc định Auto đã tự ghi vào file.
- **Permission denied:** connector Google Sheets nối sai tài khoản Google; nối lại bằng tài khoản có quyền mở Sheet.
- **AI báo "CHƯA RÕ" vì chạy một phần:** xem Ca 1 bên dưới.
- **Ghi xong, màu hoặc ô gộp ở Round mới không giống Round cũ:** chat `Chép lại định dạng Round mới giống Round cũ`. AI chép lại ô chọn, màu theo kết quả, ô gộp và độ rộng cột.

### Bước 7. Bug

- **Đang tập hoặc chưa được tạo issue thật:** chat `Chạy thử giả lập, không tạo bug thật`.
- **Backlog đòi đăng nhập hai bước:** tự nhập mã trên cửa sổ Chrome.
- **Phiên Backlog hết hạn:** Auto báo "Phiên Backlog hết hạn"; Chrome mở ra thì đăng nhập lại.
- **Dự án không dùng Backlog:** bỏ qua bước điền form; bug vẫn được viết thành file trong `bugs/`, bạn đem nội dung đăng lên nơi team dùng.
- **Dev báo sửa xong nhưng không thấy bug nào để kiểm lại:** tên trạng thái "chờ test" trong cấu hình có thể khác chữ trên Backlog. Chat `Mở lại biểu mẫu` và sửa cho đúng chữ.

### Bước 8. Chạy lại và chạy tất cả các màn

- **Chạy tất cả mà có màn chưa có script:** Auto báo màn nào thiếu. Làm `Làm màn <tên màn đó> của dự án <tên dự án>` để dựng script rồi chạy lại.
- **Chạy lại thấy nhiều TC Failed hơn lần trước:** mở báo cáo xem TC nào đổi từ Passed sang Failed. Site vừa được dev cập nhật thì có thể là lỗi thật: chat `Viết bug cho TC <mã TC>`. Giao diện đổi nên script không tìm thấy nút thì AI sửa cách tìm nút (tối đa 2 lần mỗi TC), không sửa kết quả mong đợi để TC pass.
- **Test case trên Sheet vừa đổi:** đọc lại bằng `Đọc Sheet này: <link Sheet>` rồi `Làm màn <tên màn> của dự án <tên dự án>`; các bước đã duyệt được dùng lại, chỉ TC đổi mới làm lại.
- **Không nhớ đã làm màn nào:** chat `Liệt kê các dự án và màn đang có`.

## Case study

Các ca dưới đây gặp khi chạy thử Smoke và ghi kết quả (Ca 1 đến 3), hoặc suy ra từ cách công cụ hoạt động (Ca 4 đến 7).

#### Ca 1. Chạy một phần rồi muốn ghi lên Google Sheet

- **Chuyện xảy ra:** bạn chỉ chạy Smoke (ví dụ 9 trên 65 TC của một màn), trong khi Sheet đã có Round của hôm nay với kết quả đầy đủ. Khi ghi, Auto in kế hoạch và AI báo "CHƯA RÕ".
- **Vì sao:** quy tắc ghi Sheet coi TC không chạy là Not Test. Ghi theo quy tắc đó sẽ đè khoảng 50 kết quả Passed hoặc Failed đã có thành Not Test.
- **Xử lý:** đừng xác nhận ghi. Ghi kết quả Smoke vào file checklist Smoke thay vì vào Sheet của Full, hoặc chạy trọn màn rồi mới ghi Sheet của Full.

#### Ca 2. Hai màn có cùng mã TC

- **Chuyện xảy ra:** mã như CC-001 có ở hai màn khác nhau và cả hai cùng có trong checklist.
- **Xử lý:** Auto phân biệt bằng cột tên màn của dòng checklist, nên ghi đúng hai bên. Nếu cột màn trống hoặc vẫn không phân biệt được, Auto báo lỗi và dừng, không đoán. Nhờ người làm file checklist điền lại cột màn.

#### Ca 3. Dòng checklist trỏ tới TC chưa chạy được

- **Chuyện xảy ra:** một số dòng Smoke hoặc Regression trỏ tới TC đánh MANUAL, hoặc TC AUTO nhưng chưa có script. Trước khi chạy Auto liệt kê các dòng này; kết quả cuối ghi "Not Run" hoặc "chạy tay".
- **Xử lý:** TC AUTO chưa có script thì làm `Làm màn <tên màn> của dự án <tên dự án>` trước để dựng script, rồi chạy lại. TC MANUAL thì tự chạy tay và ghi tay vào file.

#### Ca 4. Chọn ghi lên Google Sheet nhưng chưa nối connector

- **Chuyện xảy ra:** chạy xong, bạn trả lời Có ở câu "ghi lên Google Sheet". Auto kiểm connector và báo chưa nối.
- **Vì sao:** ghi lên Sheet chạy qua connector Google Sheets của Claude; đọc Sheet thì không cần, nên chạy test và đọc TC vẫn bình thường.
- **Xử lý:** Auto dừng ở đó, chưa ghi gì lên Sheet. Nối connector (Bước 1), chat `Kiểm tra lại máy tôi` rồi `Ghi kết quả lượt vừa chạy lên Google Sheet`. Kết quả vẫn nằm trong file nếu Auto đã ghi file ở bước trước (mặc định là có; chế độ xác nhận từng bước thì chỉ ghi sau khi bạn OK). Dự án có link Sheet thì nối ngay từ Bước 1 cho đỡ vướng.

#### Ca 5. Một TC Passed nhưng bạn thấy site làm sai

- **Chuyện xảy ra:** chạy hiện trình duyệt, bạn thấy màn danh sách hiện sai dữ liệu nhưng TC báo Passed.
- **Vì sao:** Passed nghĩa là script kiểm đủ các điều kiện nó được viết, không có nghĩa site đúng mọi chỗ. Script có thể kiểm thiếu so với Expected, hoặc Healer vừa sửa cách tìm nút khiến nó trỏ vào chỗ khác.
- **Xử lý:** chat `TC <mã TC> tôi thấy site làm sai, kiểm lại script`. Đối chiếu từng bước trong `script-map.md` với TC gốc. Chưa ghi TC đó lên Sheet cho đến khi rõ.

#### Ca 6. Báo thiếu tab hoặc thiếu sprint khi ghi Smoke / Regression lên Sheet

- **Chuyện xảy ra:** Auto báo `Thiếu tab đích` hoặc `Thiếu sprint` và không ghi gì lên Sheet.
- **Vì sao:** Auto không tự dò tab theo ID. Trên Sheet có thể còn tab cũ của người khác mang mã ID giống, dò theo ID sẽ ghi nhầm vào đó. Kết quả cũng phải vào đúng khối Sprint N, nên cần biết đang ở sprint nào.
- **Xử lý:** khai trong `config.json` của dự án mục `checklist` (`sprint`, `tabs.smoke`, `tabs.regression`), hoặc ghi tay với cờ: `npm run smoke-result <dự án> <file checklist> -- --sheet --tab "<tên tab>" --sprint <N>`. Sang sprint mới thì đổi `sprint` trong config.

#### Ca 7. Ghi Sheet báo chưa ghi trọn, hoặc khối Sprint không nằm đúng chỗ

- **Chuyện xảy ra:** Auto báo `Chưa ghi trọn vẹn lên Sheet`, hoặc AI báo `CHƯA RÕ: khối Sprint N không nằm ở vị trí dự kiến`, hoặc `CHƯA RÕ: thiếu quyền …`.
- **Vì sao:** Auto chỉ coi là xong khi AI đọc lại và xác nhận ghi đủ mọi dòng (`XONG: n/n`). AI dừng giữa chừng để hỏi quyền, hoặc ô ở vị trí khối mới đã có dữ liệu lạ thì Auto dừng, không đoán.
- **Xử lý:** mở tab xem khối Sprint đó: có dữ liệu lạ thì dọn tay hoặc hỏi người làm Sheet. Rồi chạy lại cùng lệnh; chạy lại cùng sprint chỉ cập nhật khối của sprint đó, không đụng sprint khác. Chạy thử trước bằng `--dry-run`. Muốn thử việc tạo khối mới thì nhân bản tab ra một tab tạm, chạy thử trên đó rồi xóa tab tạm.

## Lỗi hay gặp và hỏi đáp

| Bạn thấy | Nghĩa là | Bạn làm |
| --- | --- | --- |
| "403" hoặc "Not Accessible" | Chưa vào mạng công ty | Bật VPN rồi chat `Làm lại` |
| "Không vào được … từ máy này" hoặc `net::ERR_CONNECTION_REFUSED` | Site đang tắt, URL sai, hoặc chưa bật VPN. Đây chỉ là cảnh báo, test vẫn được thử chạy | Mở site trên Chrome xem vào được không. Bật VPN rồi chat `Làm lại`. URL sai thì chat `Mở lại biểu mẫu` |
| "Site từ chối Basic Auth (HTTP 401)" | Tên hoặc mật khẩu Basic Auth sai, hoặc thừa khoảng trắng | Chat `Mở lại biểu mẫu`, điền lại hai ô Basic Auth. Mật khẩu có ký tự đặc biệt cứ nhập nguyên |
| "Đăng nhập tự động không vào được app" | Tài khoản hoặc mật khẩu sai, hoặc có CAPTCHA, đăng nhập hai bước, hoặc site chặn đăng nhập tự động. (Trang xoá chữ vừa điền thì Auto đã tự điền lại; chạy lại mà được thì không phải lỗi tài khoản) | Chat `Mở lại biểu mẫu` kiểm tài khoản. Có CAPTCHA hoặc hai bước thì chat `Chuyển sang đăng nhập bằng tay`: Chrome mở ra, bạn đăng nhập ngay (chờ tối đa 5 phút; hết giờ thì chat `Mở lại cửa sổ đăng nhập`) |
| "Phiên hết hạn" (Google hoặc Backlog) | Lâu chưa đăng nhập | Chrome mở ra thì đăng nhập lại, chat `xong` |
| "Chưa được chia sẻ Sheet" | Tài khoản Google không có quyền | Xin quyền, hoặc đăng nhập đúng tài khoản |
| "File đang mở trong Excel" | Excel đang mở đúng file cần ghi | Đóng file, chat `Làm lại` |
| TC Failed với lỗi `Timeout 15000ms exceeded` | Một thao tác (bấm, nhập) chờ 15 giây mà không làm được: nút không có, bị che, hoặc site chậm | Xem ảnh lúc fail trong báo cáo. Site chậm thì chat `Chạy lại với ACTION_TIMEOUT 30 giây`; nút đổi tên hay chỗ thì để AI sửa (Healer) |
| "npm đã nuốt cờ …" | Cờ có giá trị gõ thiếu `--` | Gõ lại đúng như dòng lệnh in ra, hoặc chat `Làm lại` |
| "Thiếu tab đích" hoặc "Thiếu sprint" | Chưa khai tab / sprint để ghi Smoke / Regression lên Sheet | Xem Ca 6: khai `config.json` mục `checklist` hoặc thêm `--tab` `--sprint` |
| "CHƯA RÕ: khối Sprint N không nằm ở vị trí dự kiến" | Ô của khối Sprint đó trên Sheet đã có dữ liệu lạ | Xem Ca 7: dọn tay rồi chạy lại |
| AI hỏi "Cho phép chạy lệnh này?" | Bình thường | Chọn Cho phép |
| Lỗi lạ | | Dán thông báo vào chat: `Lỗi này là gì?` |

### Hỏi đáp về test case và kết quả

- **Giải nén file `.zip` xong có gì cần kiểm không?** Không được thấy file `.env`, thư mục `node_modules` hay thư mục `.auth` (chỉ `.env.example` là bình thường). Thấy các mục đó thì đừng dùng, nhờ người phụ trách gửi lại bản sạch. Trong `projects/` chỉ có dự án mẫu `demo-members` để tập; dự án của bạn do AI tạo mới ở Bước 2. Thấy dự án khác thì đó không phải của bạn, đừng mở hay sửa.
- **Sửa Expected trong file `.md` nhưng Excel gốc vẫn câu cũ?** Bình thường. Framework làm việc trên file `.md` trong `testcases/`, file Excel gốc không bị sửa. Công cụ kiểm có thể báo "1 TC có ô khác Excel" để nhắc, không phải lỗi.
- **Vì sao TC bị xếp MANUAL?** Máy không kiểm được hoặc Expected quá chung chung (ví dụ "màn hình hoạt động bình thường"). Muốn thành AUTO thì viết Expected cụ thể (ví dụ "Hiện tiêu đề X và nút Y"). TC MANUAL ghi Not Test trong Excel; lý do nằm ở cột "Reason" của file `.md`.
- **TC Failed mà bạn thấy site chạy đúng:** chat `TC <mã TC> tôi thấy site chạy đúng`. Nhiều khả năng test case cũ hoặc sai số liệu, AI sẽ ghi nhãn `[TC outdated]`.
- **Ảnh lúc fail có khung đỏ và dải đỏ ở trên cùng, nghĩa là gì?** Máy tự khoanh đỏ chỗ bị lỗi trên ảnh bằng chứng, để bạn và dev thấy ngay sai ở đâu (ví dụ các dòng có Status "Active" trong danh sách đang lọc "Inactive"). Dải đỏ ghi tóm tắt: số phần tử bị khoanh và Expected / Received. Ảnh cũng nằm trong thư mục kết quả của TC với tên `khoanh-do.png` và được đính kèm khi viết bug. Hai trường hợp không có khung đỏ: phần tử cần tìm không tồn tại (dải đỏ ghi tên phần tử cần tìm), hoặc lỗi không đến từ một phần tử như hết giờ, lỗi mạng (dải đỏ ghi "không xác định được vùng lỗi tự động"). Người làm script không muốn khung đỏ thì chạy với `HIGHLIGHT_FAIL=0`.
- **Nhãn ở cột Note của Excel:**

| Nhãn | Nghĩa | Việc của bạn |
| --- | --- | --- |
| `[Bug?]` | Nghi lỗi của app (TC khớp spec nhưng app làm khác) | Chat `Viết bug cho TC <mã TC>` |
| `[TC outdated]` | Test case cũ hoặc sai so với app hoặc spec | Sửa test case hoặc bỏ TC |
| `[TC diff]` | App khác TC nhưng chưa chắc ai sai | Hỏi BA |
| `[Script]` | Lỗi script, không phải lỗi app | AI sửa, không cần bạn |
| `[Wait FE]` | Chức năng chưa có trên site | Chờ dev |
| `[Unclear]` | Chưa phân tích | AI phân loại tiếp |
| `[Verified]` | Dev đã sửa, chạy lại đã đạt | Không |

- **Các trạng thái:** Passed là đạt. Failed là Expected sai hoặc lỗi ở bước thao tác. Blocked là không kiểm được vì môi trường (mạng, VPN, đăng nhập lỗi), không phải lỗi app, chạy lại khi môi trường ổn. Pending là đang chờ BA hoặc dev. Not Test là không chạy lượt này (TC MANUAL, hoặc chưa có script).
- **Kết quả có đè kết quả của người test tay không?** Không. Mỗi lượt chạy cả màn ghi vào một cột Round mới (`○回目`), tên người chạy là tên bạn nhập khi ghi kết quả (gợi ý `Auto (Playwright)`); Round cũ giữ nguyên. Ngày chạy ở ô 試験者 / 試験日; nhãn Note ở cột Note sau Round cuối. Lần ghi nào cũng có bản dự phòng trong `results/backup/`.
- **Muốn ghi kết quả của lượt chạy trước, không phải lượt mới nhất?** Chat `Ghi kết quả lượt chạy lúc <giờ> vào file`. Mỗi lượt có bản sao trong `report/runs/` (giữ 30 lượt), giờ là giờ trong tên báo cáo HTML. Lượt đó cũ hơn lượt đã ghi của màn thì Auto bỏ qua màn đó, không ghi gì; AI hỏi bạn trước khi ghi đè.
- **Chạy lặp 3 lần (`flaky`) báo chập chờn ở TC đổi mật khẩu, tạo hoặc xoá dữ liệu:** khả năng cao là các lượt chạy song song giẫm lên nhau, không phải nghi bug. Nhờ AI `Đặt chạy từng TC một cho dự án này`.
- **Chạy chậm cho người xem kịp nhìn** (chỉ khi hiện trình duyệt): hiện trình duyệt thì mặc định đã chờ thêm 2 giây mỗi thao tác. Muốn chậm hơn: chat `Chạy chậm 4 giây`; muốn nhanh: `Chạy nhanh`. Chạy chậm mất thêm thời gian (một TC mẫu từ khoảng 7 đến 14 giây thành khoảng 18 đến 40 giây ở mức 2 giây, từ 30 giây trở lên ở mức 4 giây; đo trên dự án mẫu, gồm cả đăng nhập đầu lượt, dao động giữa các lần), nên chỉ dùng khi cần xem.
- **AI nhắc "có thay đổi chưa commit":** commit là thao tác lưu phiên bản bằng Git cho người làm kỹ thuật. Người mới không cần làm gì với câu này.
- **Báo cáo có dòng "Môi trường: UNKNOWN" hoặc "-":** chỉ có nghĩa dự án khai một môi trường, không có tên môi trường. Không ảnh hưởng kết quả.
