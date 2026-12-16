// Ô tester của 1 Round (file TC Excel và Google Sheet): MỘT ô, 2 dòng ngăn bằng xuống dòng trong ô, vd.
//   試験者: Auto (Playwright)
//   試験日: 2026/10/21
// Tên sau 試験者 do tester nhập (common/tc/tester-name.ts); chưa hỏi thì dùng tên gợi ý Auto (Playwright).
// Một nơi tạo nội dung ô và một nơi kiểm lại ô đã ghi, để Excel, Sheet và các lệnh ghi kết quả không mỗi nơi một kiểu.

import { currentTester } from './tester-name';

/** Nội dung ô tester: `date` đã định dạng sẵn; dự án nhiều môi trường thì kèm tên môi trường sau chữ Playwright */
export const roundHeaderText = (date: string, env?: string, tester: string = currentTester()) => `試験者: ${tester}${env ? ` ${env.toUpperCase()}` : ''}\n試験日: ${date}`;

const DATE = /\d{4}[/.-]\d{1,2}[/.-]\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/;
const RESULT = /^(Passed|Failed|Blocked|Pending|Not Test|Bug OK)$/;
export const colName = (i: number) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** Lỗi của 1 ô tester (rỗng = đúng): thiếu nhãn, thiếu dòng ngày, ngày rỗng / sai dạng */
export function headerCellProblems(text: string): string[] {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const problems: string[] = [];
  const tester = lines.find(l => /^試験者\s*[:：]/.test(l));
  const date = lines.find(l => /^試験日\s*[:：]/.test(l));
  if (!tester) problems.push(lines.some(l => /Playwright/.test(l)) ? 'thiếu nhãn "試験者" (chỉ có chữ Auto (Playwright))' : 'thiếu dòng "試験者: …"');
  if (!date) problems.push('thiếu dòng "試験日: …" (ngày test không được ghi cùng ô)');
  else if (!DATE.test(date)) problems.push(`dòng 試験日 không có ngày hợp lệ ("${date}")`);
  return problems;
}

export type RoundIssue = { round: string; cell: string; problem: string };

/**
 * Kiểm các Round trong 1 tab (values = mảng dòng × ô, dòng 1 = values[0], như readSheetTab): mỗi Round có ô tester đúng dạng chưa,
 * và ngày test có bị ghi xuống ô ngay dưới không. Round chưa có kết quả mà ô tester còn trống thì bỏ qua (Round tạo sẵn).
 */
export function checkRoundHeaders(values: string[][], tcFirstRow: number, idCol?: number): { rounds: number; issues: RoundIssue[] } {
  const cell = (r: number, c: number) => String(values[r - 1]?.[c] ?? '');
  const issues: RoundIssue[] = [];
  let rounds = 0;
  const lastHeadRow = Math.max(1, tcFirstRow - 1);
  for (let r = 1; r < lastHeadRow; r++) {
    for (let c = 0; c < (values[r - 1]?.length ?? 0); c++) {
      const title = cell(r, c).trim();
      if (!/^[0-9０-９]+\s*回目$|^Round\s*\d+$/i.test(title)) continue;
      rounds++;
      const at = (rr: number) => `${colName(c)}${rr}`;
      let tRow = 0;
      for (let rr = r + 1; rr <= lastHeadRow && !tRow; rr++) if (/試験者|試験日|Playwright|^\s*[:：]/.test(cell(rr, c))) tRow = rr;
      const hasResults = Array.from({ length: Math.max(0, values.length - lastHeadRow) }, (_, i) => cell(lastHeadRow + 1 + i, c).trim()).some(v => RESULT.test(v));
      if (!tRow) { if (hasResults) issues.push({ round: title, cell: at(lastHeadRow), problem: 'Round có kết quả nhưng không thấy ô tester (試験者 / 試験日)' }); continue; }
      // Round do Auto ghi: mọi dòng TC phải có kết quả, TC không chạy là "Not Test" (không để trống)
      if (idCol !== undefined && /Playwright|Auto/.test(cell(tRow, c))) {
        const blank: string[] = [];
        for (let rr = tcFirstRow; rr <= values.length; rr++) if (cell(rr, idCol).trim() && !cell(rr, c).trim()) blank.push(cell(rr, idCol).trim());
        if (blank.length) issues.push({ round: title, cell: `${colName(c)}${tcFirstRow}…`, problem: `${blank.length} TC chưa có kết quả (phải là Not Test nếu không chạy): ${blank.slice(0, 6).join(', ')}${blank.length > 6 ? ', …' : ''}` });
      }
      for (const problem of headerCellProblems(cell(tRow, c))) issues.push({ round: title, cell: at(tRow), problem });
      const below = cell(tRow + 1, c).trim();
      if (tRow + 1 <= lastHeadRow && below && (/^試験日|^\s*[:：]/.test(below) || (DATE.test(below) && below.length < 25))) issues.push({ round: title, cell: at(tRow + 1), problem: `ngày test bị ghi xuống ô dưới ("${below}"), phải nằm trong ô tester` });
    }
  }
  return { rounds, issues };
}
