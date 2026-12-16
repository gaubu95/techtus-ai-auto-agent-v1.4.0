// Xuất TC từ Google Sheet ra file TC .md: npm run import-sheet <dự án> <file values.json> <tên sheet> -- [--out <file.md>] [--force]
// Cách 1 (đọc thẳng): npm run import-sheet <dự án> <link Sheet> <tên sheet> — đọc tab bằng phiên đăng nhập Google của tester (`npm run google login`,
// một lần), không qua AI, không cần file JSON. Số dòng giữ nguyên như trên Sheet nên tcFirstRow / columnMap dùng như với file Excel.
// Cách 2 (qua connector): Google Sheet đọc bằng connector Google Sheets trong phiên làm việc với AI: AI đọc dải ô của tab TC
// (get_values) rồi lưu nguyên kết quả {range, values} ra file JSON; script này chuyển thành file TC .md — cùng format, cùng map cột, cùng
// bước kiểm đầu vào như `npm run export-tc` (từ Excel). File .md đã có thì không ghi đè, trừ khi --force.
// Connector chỉ trả giá trị ở dòng đầu của ô gộp → Category / Sub-Category trống = giống dòng trên (như common/tc/read-tc.ts).
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, tcMdPath } from '../project-config';
import type { TC } from '../common/tc/read-tc';
import { assertColumnsNotShifted, inspectSheet } from '../common/tc/tc-quality';
import { renderTcMd } from '../common/tc/tc-md-render';
import { valuesToTcs, colIndex } from '../common/tc/sheet-tc';
import { parseSheetLink, readSheetTab } from '../common/google/sheet-read';
import { writeIndex } from '../common/project-index';
import { rejectUnknownFlags } from '../common/cli-flags';

(async () => {
  rejectUnknownFlags(['force'], ['out']);
  const args = process.argv.slice(2);
  const pos = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
  const [name, valuesFile, sheet] = pos;
  if (!name || !valuesFile || !sheet) throw new Error('Cách dùng: npm run import-sheet <dự án> <link Sheet | file values.json> <tên sheet> [--out <file.md>] [--force]');
  process.env.PROJECT = name;
  const project = loadProjectConfig();
  let data: { range: string; values: string[][] };
  if (fs.existsSync(valuesFile)) data = JSON.parse(fs.readFileSync(valuesFile, 'utf-8'));
  else {
    const r = await readSheetTab(parseSheetLink(valuesFile), sheet);
    if (!r.ok) throw new Error(r.message);
    data = { range: `'${r.tab}'!A1`, values: r.values };
  }
  const m = /!\$?([A-Z]+)\$?(\d+)/.exec(data.range);
  if (!m) throw new Error(`Không đọc được điểm bắt đầu của dải ô "${data.range}" (cần dạng 'Tên tab'!B5:J80)`);
  const startCol = colIndex(m[1]);
  const startRow = Number(m[2]);

  const tcs = valuesToTcs(sheet, data.values, project, startRow, startCol);
  if (!tcs.length) throw new Error(`Không có TC nào trong dải ${data.range} (tcFirstRow = ${project.tcFirstRow}, cột mã TC = ${project.columnMap.id}) — dải ô có chứa cột ${project.columnMap.id} và dòng ${project.tcFirstRow} trở đi không?`);
  assertColumnsNotShifted(sheet, tcs, project.columnMap);

  const q = inspectSheet(tcs);
  const list = (ids: string[]) => (ids.length > 8 ? `${ids.slice(0, 8).join(', ')} … (+${ids.length - 8} TC)` : ids.join(', '));
  console.log(`Kiểm đầu vào "${sheet}": ${tcs.length} TC`);
  if (q.duplicates.length) throw new Error(`Mã TC bị trùng trong Sheet (sửa Sheet rồi đọc lại): ${q.duplicates.join(', ')}`);
  if (q.oddIds.length) console.log(`  ⚠️ mã không đúng dạng → file TC .md sẽ bỏ qua dòng này: ${list(q.oddIds)}`);
  if (q.empty.objective.length) console.log(`  ⚠️ trống Objective: ${list(q.empty.objective)}`);
  if (q.empty.steps.length) console.log(`  ⚠️ trống Test Steps: ${list(q.empty.steps)}`);
  if (q.empty.expected.length) console.log(`  ⚠️ trống Expected: ${list(q.empty.expected)}`);

  const outArg = args.indexOf('--out');
  const out = outArg >= 0 ? path.resolve(args[outArg + 1]) : tcMdPath(sheet, project);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (fs.existsSync(out) && !args.includes('--force')) {
    console.log(`${out} đã có → không ghi đè (thêm --force để tạo lại từ Sheet, mất phần đã sửa)`);
    return;
  }
  fs.writeFileSync(out, renderTcMd(sheet, tcs).join('\n'));
  console.log(`${out}  (${tcs.length} TC)`);
  // TC .md mới → bản đồ dự án có thêm file TC (lỗi ở đây không chặn việc xuất)
  try { if (writeIndex(process.env.PROJECT!).changed) console.log(`Đã cập nhật projects/${process.env.PROJECT}/index.md`); } catch { /* chỉ là tài liệu tra cứu */ }
})().catch(e => {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
});
