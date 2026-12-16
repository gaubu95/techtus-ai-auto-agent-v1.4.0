// Dựng nội dung file TC .md (1 sheet = 1 file) từ danh sách TC — dùng chung cho export-tc (từ Excel) và import-sheet (từ Google Sheet).
import type { TC } from './read-tc';

// Ô trống (trong Excel hoặc chưa điền) → "-"
const cell = (s: string) => (s.trim() ? s.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>') : '-');

export const COLUMNS: [string, (t: TC) => string][] = [
  ['TC ID', t => t.id],
  ['Category', t => t.category],
  ['Sub-Category', t => t.subCategory],
  ['Objective', t => t.objective],
  ['Test Data', t => t.testData],
  ['Pre-Condition', t => t.preCondition],
  ['Test Steps', t => t.steps],
  ['Expected', t => t.expected],
  ['Priority', t => t.priority ?? ''],
  ['Auto/Manual', t => (t.autoManual ?? '').toUpperCase()],
  ['Reason', t => t.reason ?? ''],
  ['Auto test Result', () => ''],
  ['Remark', t => t.remark],
];


export function renderTcMd(sheet: string, tcs: TC[]): string[] {
  return [
    `# ${sheet}`,
    '',
    '<div class="pw-tc">',
    '',
    `| ${COLUMNS.map(c => c[0]).join(' | ')} |`,
    `|${COLUMNS.map(() => '---').join('|')}|`,
    ...tcs.map(t => `| ${COLUMNS.map(([, get]) => cell(get(t))).join(' | ')} |`),
    '',
    '</div>',
    '',
  ];
}
