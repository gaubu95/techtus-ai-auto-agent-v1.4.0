// Tự kiểm sau khi phân loại TC (ý từ bản merge PhuNX — tc:classify): không dùng AI, không sửa file nào.
// So file TC .md (projects/<dự án>/testcases/<màn>/<sheet>.md) với file TC Excel gốc:
//   Lỗi (phải sửa):  mã TC thiếu / thừa / trùng so với Excel · Priority không phải P1–P4 · Auto/Manual không phải AUTO / MANUAL ·
//                    thiếu Reason · AUTO + MANUAL ≠ tổng TC
//   Cần xem (không chặn): ô khác Excel — tester sửa cho cụ thể thì đúng; AI sửa nhầm lúc phân loại thì phải trả lại
// Dự án không có file Excel (TC lấy từ Google Sheet bằng npm run import-sheet): chỉ chạy nhóm kiểm trên chính file .md
// (Priority · Auto/Manual · Reason · AUTO + MANUAL = tổng); phần so với bản gốc là việc của npm run sync-check (so với Sheet).
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, tcMdPath } from '../../project-config';
import { readTCs, type TC } from './read-tc';
import { readAllTcMd, readTcMd, reasonOf, type TcRow } from './tc-md';

const COLS: [string, Exclude<keyof TC, 'row' | 'priority' | 'autoManual' | 'reason'>][] = [
  ['Category', 'category'], ['Sub-Category', 'subCategory'], ['Objective', 'objective'], ['Test Data', 'testData'],
  ['Pre-Condition', 'preCondition'], ['Test Steps', 'steps'], ['Expected', 'expected'], ['Remark', 'remark'],
];
// Cùng cách ghi ô với scripts/export-tc-md.ts, để so được
const norm = (s: string) => (s.trim() ? s.replace(/\r?\n/g, '<br>').replace(/\s+/g, ' ').trim() : '-');
const normMd = (s: string) => s.replace(/\s+/g, ' ').trim() || '-';

export type CheckResult = { errors: string[]; changed: string[]; summary: string[] };

/** Nhóm kiểm chỉ nhìn file .md (không cần bản gốc): Priority, Auto/Manual, Reason, tổng AUTO + MANUAL. Trả số AUTO / MANUAL */
function checkMdRows(sheet: string, md: TcRow[], errors: string[]): { auto: number; manual: number } {
  let auto = 0, manual = 0;
  for (const r of md) {
    const id = r['TC ID'];
    const p = r['Priority'], am = r['Auto/Manual'], why = reasonOf(r);
    if (!/^P[1-4]$/.test(p ?? '')) errors.push(`${sheet} ${id}: Priority "${p || 'trống'}" — phải là P1 / P2 / P3 / P4`);
    if (am === 'AUTO') auto++;
    else if (am === 'MANUAL') manual++;
    else errors.push(`${sheet} ${id}: Auto/Manual "${am || 'trống'}" — phải là AUTO / MANUAL`);
    if (!why || why === '-') errors.push(`${sheet} ${id}: thiếu Reason (lý do phân loại)`);
  }
  if (auto + manual !== md.length) errors.push(`${sheet}: AUTO (${auto}) + MANUAL (${manual}) ≠ tổng ${md.length} TC`);
  return { auto, manual };
}

export async function checkTc(): Promise<CheckResult> {
  const project = loadProjectConfig();
  const file = process.env[project.env.tcFile];
  const errors: string[] = [];
  const changed: string[] = [];
  const summary: string[] = [];
  if (!file || !fs.existsSync(file)) {
    const all = readAllTcMd();
    if (!all.size) throw new Error(`Không có file TC Excel (${project.env.tcFile} trong projects/${process.env.PROJECT}/.env) và cũng chưa có file TC .md trong testcases/ — nhập TC trước (npm run import-sheet / export-tc)`);
    for (const [sheet, md] of all) {
      const { auto, manual } = checkMdRows(sheet, md, errors);
      const ids = md.map(r => r['TC ID']);
      const dup = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
      if (dup.length) errors.push(`${sheet}: mã TC bị trùng: ${dup.join(', ')}`);
      summary.push(`${sheet}: ${md.length} TC — AUTO ${auto} · MANUAL ${manual}`);
    }
    summary.push('(không có file Excel: chỉ kiểm file .md; chưa so mã TC / nội dung với bản gốc → dùng npm run sync-check để so với Google Sheet)');
    return { errors, changed, summary };
  }
  for (const [sheet, excel] of await readTCs(file, project)) {
    const mdFile = tcMdPath(sheet, project);
    if (!fs.existsSync(mdFile)) {
      errors.push(`${sheet}: chưa có file TC .md → npm run export-tc`);
      continue;
    }
    const md = readTcMd(mdFile);
    const mdIds = md.map(r => r['TC ID']);
    const xlIds = new Set(excel.map(t => t.id));
    const dup = [...new Set(mdIds.filter((id, i) => mdIds.indexOf(id) !== i))];
    const missing = excel.filter(t => !mdIds.includes(t.id)).map(t => t.id);
    const extra = mdIds.filter(id => !xlIds.has(id));
    if (dup.length) errors.push(`${sheet}: mã TC bị trùng: ${dup.join(', ')}`);
    if (missing.length) errors.push(`${sheet}: thiếu TC so với Excel: ${missing.join(', ')}`);
    if (extra.length) {
      errors.push(
        `${sheet}: TC chỉ có trong file .md, chưa có trong Excel: ${extra.join(', ')} — ` +
          'thêm các TC này vào Excel (cùng mã) để ghi được kết quả vào Round; chưa thêm thì kết quả của chúng KHÔNG ghi vào Excel (fill-result bỏ qua). ' +
          'Nếu là mã gõ nhầm thì sửa lại trong file .md',
      );
    }

    const { auto, manual } = checkMdRows(sheet, md, errors);
    for (const r of md) {
      const x = excel.find(t => t.id === r['TC ID']);
      if (!x) continue;
      const diff = COLS.filter(([col, key]) => r[col] !== undefined && normMd(r[col]) !== norm(x[key])).map(([col]) => col);
      if (diff.length) changed.push(`${sheet} ${r['TC ID']}: ${diff.join(', ')}`);
    }
    summary.push(`${sheet}: ${md.length} TC (Excel ${excel.length}) — AUTO ${auto} · MANUAL ${manual}`);
  }
  return { errors, changed, summary };
}

export function printCheck(r: CheckResult) {
  console.log('\nKiểm phân loại TC:');
  r.summary.forEach(s => console.log(`  ${s}`));
  if (r.changed.length) {
    console.log(`\n⚠️  ${r.changed.length} TC có ô khác Excel — tester sửa cho cụ thể thì đúng; nếu không phải bạn sửa thì kiểm lại:`);
    r.changed.forEach(c => console.log(`  - ${c}`));
  }
  if (r.errors.length) {
    console.log(`\n❌ ${r.errors.length} lỗi phải sửa:`);
    r.errors.forEach(e => console.log(`  - ${e}`));
  } else console.log('\n✅ Phân loại đủ, đúng định dạng' + (r.summary.some(l => l.startsWith('(không có file Excel')) ? '.' : ', khớp số TC với Excel.'));
}
