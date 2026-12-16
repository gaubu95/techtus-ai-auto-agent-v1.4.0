# Thư mục để dành — code mẫu từ ATP Auto Kit

Bản gốc lấy từ `Playwright-Auto/atp-auto-kit/auto-qc-agent/framework_template/src/` (2026-10-08), **chưa chỉnh cho dự án nào**.

- **Test không được import file trong thư mục này.** File ở đây gọi tới file cấu hình của Kit (`env.config`, `ui-contract`, `evidence.util`) mà repo này không có → đã loại khỏi `npm run typecheck` (`tsconfig.json` → `exclude`).
- Khi có màn cần: chép file sang `common/utils/` → sửa phần phụ thuộc (bảng dưới) → `npm run typecheck` sạch → chạy thử trên màn thật → xoá bản ở đây.
- Chú thích trong code là tiếng Anh, giữ nguyên bản gốc: phần giải thích "vì sao" (lỗi đã gặp, số đo thật) là phần đáng đọc nhất.

## Danh sách file

| File | Làm gì | Dùng khi | Cần sửa trước khi dùng |
|---|---|---|---|
| `csv-evidence.util.ts` | Đọc file CSV app xuất ra (tự nhận mã hoá UTF-16 / UTF-8 BOM, dấu phân cách TAB / phẩy), kiểm tra số cột từng dòng, đính kèm nội dung lên report | TC có nút xuất CSV và cần kiểm nội dung file | Bỏ `UI_CONTRACT.CSV_EXPORT` → khai mã hoá + dấu phân cách đo từ file thật của dự án; `attachEvidence` → `common/utils/evidence.ts` |
| `async-export.util.ts` | Bấm nút xuất file và chờ đúng lúc file tải về (xuất chạy ngầm: gửi yêu cầu → hỏi trạng thái nhiều lần → mới tải); đọc file trong ZIP | TC xuất file (CSV / ZIP / PDF) mà app xử lý ngầm | `attachEvidence` → `common/utils/evidence.ts`; đo lại thời gian chờ (`EXPORT_TIMEOUT_MS`) trên app thật |
| `pdf-text.util.ts` | Lấy chữ trong file PDF (font tiếng Nhật nhúng) để kiểm nội dung, không chỉ kiểm tên / dung lượng file | TC kiểm nội dung PDF app tạo ra | `attachEvidence` → `common/utils/evidence.ts`. Chỉ đọc được PDF dạng giống dự án cũ (xem phần SCOPE trong file) — thử với PDF thật trước |
| `PaginationComponent.ts` | Phân trang: đếm dòng, bấm trang sau / trước / số trang, đổi số dòng mỗi trang, đọc bộ đếm bản ghi | TC phân trang | Viết lại phần locator theo kho element của dự án (thay `UI_CONTRACT.PAGINATION`); bỏ `ENV` → timeout của repo. File dài (567 dòng) — lấy phần cần, không chép hết |
| `autosave-input.ts` | Gõ vào ô tự lưu (không có nút lưu), chờ đúng lần lưu của nội dung vừa gõ | Màn có ô ghi chú tự lưu | Bỏ `ENV.TIMEOUT` → số cụ thể; khai đường dẫn API lưu đo từ app thật |

## Đã lấy về dùng (không còn ở đây)

| File Kit | Ở repo này | Ghi chú |
|---|---|---|
| `sort-assert.ts` | `common/utils/sort-assert.ts` | Dùng nguyên, dịch thông báo lỗi |
| `skip-evidence.util.ts` | `common/utils/skip-evidence.ts` | Lý do skip ghi thành step "Skip: …" để report hiện được |
| `base.fixture.ts`, `evidence.util.ts` | — | Dùng ở bước gom fixture chung (bước B) |

## Không lấy

| File Kit | Lý do |
|---|---|
| `data-marker.util.ts` | `uniqueTagName` (mã TC + ngày-giờ) đã tốt hơn, sweep dựa vào mẫu tên này |
| `generate-custom-report.js`, `customReporter.ts`, `live-tracking.js` | Repo đã có report riêng (`common/reporter/test-report.ts`) + 2 chặn kết quả giả |
| `scout.js` | Repo đã có công cụ kho element (`npm run elements explore / verify`) |

> `list-wait.ts`, `search-assert.ts` đã chuyển sang `common/utils/` (dùng thẳng được: `waitForListSettled`, `verifySearchOutcome`).
