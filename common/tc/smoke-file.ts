// Đọc / ghi file checklist (.md) của Smoke (ID SMK-…) và Regression (ID TCs-n hoặc REG-…): bảng có cột ID, màn, Category, Sub-Category, tên case, Trace (= ID TC gốc).
// Cột tìm theo TÊN tiêu đề (không theo vị trí): ID | Regression ID, Function/Screen | Screen, Main Case | Regression Case, Trace…
// Ghi kết quả: nối nhóm 3 cột `Result <ngày>` · `Tester` · `Note` vào bên phải bảng; các cột gốc và mọi phần ngoài bảng giữ nguyên.
// Chạy lại cùng ngày → ghi đè nhóm cột của ngày đó; khác ngày → thêm nhóm mới (giống Round: không đè lượt cũ).
import fs from 'fs';

export type SmokeRow = { id: string; screen: string; category: string; subCategory: string; mainCase: string; trace: string };

const split = (l: string) => l.replace(/\\\|/g, '\u0000').split('|').slice(1, -1).map(c => c.trim().replace(/\u0000/g, '\\|'));
const join = (cs: string[]) => `| ${cs.join(' | ')} |`;
// Smoke: SMK-<dự án>-001 · Regression do MCP regression-test-suite sinh: TCs-1 (hoặc REG-<dự án>-001 cũ)
const ROW_ID = /^((SMK|REG)-[A-Z0-9]+-\d+|TCs-\d+)$/;
const isIdHeader = (l: string) => l.startsWith('|') && /^(regression )?id$/i.test(split(l)[0] ?? '') || (l.startsWith('|') && /^(regression )?id$/i.test(split(l)[1] ?? '') && /^no$/i.test(split(l)[0] ?? ''));
const col = (head: string[], ...names: RegExp[]) => head.findIndex(h => names.some(n => n.test(h)));

/** Tiêu đề bảng + cột ID (file regression có thêm cột `No` đứng trước `Regression ID`) */
function findHeader(lines: string[], file: string) {
  const headIdx = lines.findIndex(isIdHeader);
  if (headIdx < 0) throw new Error(`Không thấy bảng checklist (dòng tiêu đề "| ID |" hoặc "| Regression ID |") trong ${file}`);
  const head = split(lines[headIdx]);
  return { headIdx, head, idCol: col(head, /^(regression )?id$/i) };
}

/** Dòng dữ liệu (ID dạng SMK-… / REG-…) của bảng checklist. Cột `Trace` (ID TC gốc) → trace; file không có cột này → '' */
export function readSmoke(file: string): SmokeRow[] {
  const lines = fs.readFileSync(file, 'utf-8').split('\n');
  const { headIdx, head, idCol } = findHeader(lines, file);
  const at = {
    screen: col(head, /^(functions?\/\s*)?screen$/i), category: col(head, /^category$/i), sub: col(head, /^sub-category$/i),
    main: col(head, /^(main|regression) case$/i), trace: col(head, /^trace/i),
  };
  const get = (c: string[], i: number) => (i >= 0 ? c[i] ?? '' : '');
  const rows: SmokeRow[] = [];
  for (let i = headIdx + 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const c = split(lines[i]);
    if (!ROW_ID.test(c[idCol] ?? '')) continue;
    rows.push({ id: c[idCol], screen: get(c, at.screen), category: get(c, at.category), subCategory: get(c, at.sub), mainCase: get(c, at.main), trace: get(c, at.trace) });
  }
  // MCP smoke-test-checklist v1.3: Trace ở bảng riêng `## Trace` (ID | TC) thay vì cột trong Checklist → ghép theo ID cho dòng chưa có trace
  if (at.trace < 0) {
    const traceBy = readTraceTable(lines);
    for (const r of rows) r.trace = traceBy.get(r.id) ?? '';
  }
  return rows;
}

/** Bảng `| ID | TC |` (thường dưới tiêu đề `## Trace`) → ID dòng checklist → chuỗi mã TC */
function readTraceTable(lines: string[]): Map<string, string> {
  const out = new Map<string, string>();
  // Smoke: `| ID | TC |` · Regression: `| ID | Key | Smoke | TC |` → lấy cột có tên `TC`
  const h = lines.findIndex(l => l.startsWith('|') && /^id$/i.test(split(l)[0] ?? '') && split(l).some(c => /^tc$/i.test(c)));
  if (h < 0) return out;
  const tcCol = split(lines[h]).findIndex(c => /^tc$/i.test(c));
  for (let i = h + 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const c = split(lines[i]);
    if (ROW_ID.test(c[0] ?? '')) out.set(c[0], c[tcCol] ?? '');
  }
  return out;
}

export type SmokeResult = { result: string; tester: string; note: string };

/**
 * Ghi nhóm kết quả `Result <date>` / `Tester` / `Note` cho từng dòng (key = ID). Dòng không có trong `results` để trống.
 * Trả về tên cột kết quả đã ghi và số dòng có kết quả.
 */
export function writeSmokeResults(file: string, date: string, results: Map<string, SmokeResult>, label?: string): { column: string; written: number; replaced: boolean } {
  const lines = fs.readFileSync(file, 'utf-8').split('\n');
  const { headIdx, head, idCol } = findHeader(lines, file);
  const column = label ?? `Result ${date}`; // label = `Result Sprint N` khi chạy theo sprint: chạy lại cùng sprint → ghi đè, sprint khác → nhóm cột mới
  let at = head.indexOf(column);
  const replaced = at >= 0;
  if (!replaced) {
    at = head.length;
    head.push(column, 'Tester', 'Note');
  }
  lines[headIdx] = join(head);
  // Dòng phân cách `|---|` ngay sau tiêu đề: nối thêm 3 ô nếu là nhóm mới
  if (!replaced) lines[headIdx + 1] = join([...split(lines[headIdx + 1]), '------', '------', '------']);
  let written = 0;
  for (let i = headIdx + 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const c = split(lines[i]);
    while (c.length < head.length) c.push('');
    const r = results.get(c[idCol]);
    c[at] = r?.result ?? '';
    c[at + 1] = r?.tester ?? '';
    c[at + 2] = (r?.note ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
    if (r) written++;
    lines[i] = join(c);
  }
  fs.writeFileSync(file, lines.join('\n'));
  return { column, written, replaced };
}
