// Ghi kết quả auto của checklist Smoke / Regression lên Google Sheet theo mẫu công ty (tab nhân bản từ `Template`):
//   tiêu đề dòng 11–12, dữ liệu từ dòng 13, cột B = ID dòng checklist; mỗi sprint = 1 khối 3 cột liền nhau Result | Tester | Note
//   (dòng 11 = tên khối "Result on STG env Sprint N", dòng 12 = ngày ở ô Result + "Tester" + "Note").
//   Smoke:      B ID · C màn · D Category · E Sub-Category · F Main case · G Trace · khối kết quả từ H
//   Regression: B ID · C Functions/ Screen · D Category · E Priority · F Main case · khối kết quả từ G
// Script Node không có connector Google Sheets → nhờ Claude (`claude -p`, sheet-write.ts) ghi hộ. Khác Full TC (Round, sheet-write.ts):
// ô ghi là ô thường (không ô gộp / định dạng Round), nên ghi 1 pha, có đọc lại để đối chiếu; chỗ không rõ thì DỪNG, không đoán.
import type { TracePair } from './checklist-trace';
import { claude, WRITE_TOOLS } from './sheet-write';

export type RunRow = { screen: string; id: string; status: string; reason: string; note?: string };
export type RowResult = { result: string; tester: string; note: string };
/** id = mã dòng trong file .md (SMK-… / TCs-n); trace / mainCase dùng để tìm dòng trên Sheet khi mã ID ở Sheet khác file .md (Sheet đánh TCs-1…) */
export type SheetRow = RowResult & { id: string; trace?: string; mainCase?: string };

export const TESTER = 'Auto (Playwright)';

/**
 * Kết quả 1 dòng checklist từ các TC trong Trace (chỉ tính TC auto; TC chạy tay bỏ qua, ghi vào Note):
 *   có TC Failed → Failed (Note: mã TC + lý do) · có TC không có trong lượt chạy / Not Test → Not Run · còn lại → Passed
 *   dòng không có TC auto nào → Result để trống, Note "Manual — …"
 */
export function rowResult(pairs: TracePair[], run: RunRow[]): RowResult {
  const auto = pairs.filter(p => p.sheet);
  const manual = pairs.filter(p => !p.sheet).map(p => p.tc);
  const manualNote = manual.length ? `Manual: ${manual.join(', ')}` : '';
  if (!auto.length) return { result: '', tester: '', note: `No auto TC — run manually${manual.length ? ` (${manual.join(', ')})` : ''}` };
  const found = auto.map(p => ({ p, r: run.find(x => x.screen === p.sheet && x.id === p.tc) }));
  const failed = found.filter(f => f.r?.status === 'Failed');
  const notRun = found.filter(f => !f.r || f.r.status === 'Not Test' || f.r.status === 'Not Run');
  const other = found.filter(f => f.r && !['Passed', 'Failed', 'Not Test', 'Not Run'].includes(f.r.status));
  if (failed.length) return { result: 'Failed', tester: TESTER, note: [...failed.map(f => `${f.p.tc}: ${f.r!.note || f.r!.reason}`), manualNote].filter(Boolean).join('; ') };
  if (notRun.length) return { result: 'Not Run', tester: TESTER, note: [...notRun.map(f => `${f.p.tc} not in this run`), manualNote].filter(Boolean).join('; ') };
  if (other.length) return { result: 'Not Run', tester: TESTER, note: other.map(f => `${f.p.tc}: ${f.r!.status}`).join('; ') };
  return { result: 'Passed', tester: TESTER, note: manualNote };
}

/** Số ngày kể từ 30/12/1899 (giá trị ngày của Google Sheet) — ghi vào ô ngày để giữ định dạng ngày của mẫu */
export function sheetDateSerial(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000);
}

export type ChecklistSheetJob = {
  project: string;
  kind: 'smoke' | 'regression';
  link: string;
  /** Tên tab đích (bắt buộc): không tự dò tab theo ID — mã ID cũ còn nằm ở tab của người khác (vd. "Create Tag (cũ)") */
  tab: string;
  /** Sprint của lượt chạy: kết quả vào đúng khối "Sprint N" (sprint 1 chạy smoke → khối Sprint 1, sprint 2 → khối Sprint 2) */
  sprint: number;
  /** Ngày lượt chạy yyyy-mm-dd (ghi vào ô ngày dòng 12 của khối) */
  date: string;
  runAt: string;
  rows: SheetRow[];
};

export function checklistSheetPrompt(j: ChecklistSheetJob) {
  const first = j.kind === 'smoke' ? 'H' : 'G';
  return [
    `Dự án ${j.project}, bộ ${j.kind}. Google Sheet đích: ${j.link}`,
    `Việc: điền KẾT QUẢ auto của lượt chạy ${j.runAt} vào tab checklist ${j.kind}. Chế độ nền, không hỏi lại. Chỗ nào không rõ thì DỪNG và nói "CHƯA RÕ: <lý do>", không đoán, không ghi.`,
    `Bố cục (mẫu công ty): tiêu đề dòng 11–12, dữ liệu từ dòng 13, cột B = ID. Khối kết quả của 1 sprint = 3 cột liền nhau Result | Tester | Note (${j.kind === 'smoke' ? 'Smoke: khối đầu bắt đầu ở cột H, sau cột G Trace' : 'Regression: khối đầu bắt đầu ở cột G, sau cột F Main case'}); dòng 11 = tên khối ("Result on STG env Sprint N"), dòng 12 = ngày ở ô Result rồi "Tester", "Note".`,
    'Các bước:',
    `1. get_spreadsheet (sheets.properties) lấy danh sách tab. Tab đích DUY NHẤT: "${j.tab}" (đúng tên này, không chọn tab khác dù có ID giống). Không có đúng 1 tab tên này → "CHƯA RÕ". Chỉ ghi vào tab này; tab có hậu tố "(cũ)" là bản của người khác, tuyệt đối không ghi.`,
    `2. get_values vùng B11:Z60 của tab đó. Khối kết quả của Sprint N bắt đầu ở cột đầu + 3×(N−1): Sprint ${j.sprint} → bắt đầu ở cột thứ ${j.sprint} tính từ cột ${first} theo bước 3 cột (Sprint 1 = ${first}, Sprint 2 = 3 cột kế tiếp…). Ô dòng 11 của khối ghi "Result on STG env" + xuống dòng + "Sprint N".`,
    `3. Chọn khối theo SPRINT, không theo ngày: (a) ô dòng 11 của khối Sprint ${j.sprint} đã ghi đúng "Sprint ${j.sprint}" → dùng khối đó; kết quả cũ của các dòng ID trong khối bị ghi đè (chạy lại cùng sprint = cập nhật lại sprint đó); khối của sprint khác KHÔNG đụng. (b) khối chưa có (ô dòng 11 trống ở đúng vị trí đó, và 3 cột đều trống ở mọi dòng 11–60): tạo khối bằng update_spreadsheet copyPaste PASTE_NORMAL từ khối liền trước (cùng dòng 11–60, 3 cột) sang vị trí mới để lấy định dạng / ô chọn, rồi xóa MỌI giá trị chép sang của 3 cột mới ở các dòng 11–60 bằng update_values ghi chuỗi rỗng "" (KHÔNG dùng batch_clear_values — công cụ đó không được phép), ghi dòng 11 = "Result on STG env\\nSprint ${j.sprint}" và dòng 12 = Tester / Note. (c) ô dòng 11 ở vị trí đó đã ghi sprint KHÁC hoặc có dữ liệu lạ → "CHƯA RÕ: khối Sprint ${j.sprint} không nằm ở vị trí dự kiến, làm tay". Cuối cùng ghi ngày lượt chạy vào ô ngày dòng 12 của khối bằng update_spreadsheet updateCells với numberValue ${sheetDateSerial(j.date)} (giữ định dạng ngày của ô, KHÔNG ghi dạng chữ).`,
    `4. Với mỗi dòng trong DANH SÁCH, tìm dòng tương ứng trên tab theo thứ tự: (a) cột B = id; (b) không có → ${j.kind === 'smoke' ? 'cột G (Trace ID) có đúng tập mã TC như "trace" của phần tử (so không phân biệt thứ tự / khoảng trắng)' : 'cột F (Main case) giống "mainCase" của phần tử (bỏ qua khác biệt khoảng trắng và kiểu mũi tên -> / →)'}. Phải tìm ra đúng 1 dòng; 0 hoặc nhiều hơn 1 → liệt kê, không ghi gì cho phần tử đó. Ghi 3 ô Result/Tester/Note của dòng đó bằng update_values (giá trị "" = để trống ô). CHỈ ghi 3 ô này của các dòng trong danh sách: không đụng cột khác (kể cả cột B), dòng khác, tab khác, ô gộp, định dạng, công thức thống kê ở đầu tab.`,
    '5. Đọc lại (get_values) các ô vừa ghi, so từng dòng với DANH SÁCH; lệch thì sửa rồi đọc lại.',
    `6. In ngắn: tab, khối (cột đầu–cuối), tên khối dòng 11, ngày, ID không thấy, kết quả đối chiếu. Không tự mở Sheet. Thiếu quyền công cụ nào thì DỪNG và nói "CHƯA RÕ: thiếu quyền <tên công cụ>". Dòng CUỐI CÙNG đúng khuôn: "XONG: <số dòng đã ghi và đọc lại khớp>/${j.rows.length}" — chỉ in khi đã ghi và đọc lại đủ; chưa đủ thì in "XONG: <n>/${j.rows.length}" với n đúng thực tế.`,
    'Giá trị Result giữ NGUYÊN chuỗi trong danh sách ("Passed" / "Failed" / "Not Run" hoặc rỗng); không dịch, không đổi chữ.',
    'DANH SÁCH (JSON, mỗi phần tử = 1 dòng checklist):',
    JSON.stringify(j.rows),
  ].join('\n');
}

/** Ghi kết quả lên Sheet. Trả { ok, text }; ok = false khi không chạy được Claude hoặc Claude báo "CHƯA RÕ" */
export function fillChecklistSheet(j: ChecklistSheetJob) {
  const r = claude(checklistSheetPrompt(j), WRITE_TOOLS.filter(t => t !== 'insert_dimension'));
  // Thành công CHỈ khi AI xác nhận ghi đủ mọi dòng ("XONG: n/n"); không có dòng xác nhận (vd. dừng để hỏi quyền) = chưa ghi
  const done = r.text.match(/XONG:\s*(\d+)\s*\/\s*(\d+)/g)?.pop()?.match(/(\d+)\s*\/\s*(\d+)/);
  const full = !!done && Number(done[1]) === j.rows.length && Number(done[2]) === j.rows.length;
  return { ok: r.ok && !/CHƯA RÕ/.test(r.text) && full, text: r.text };
}
