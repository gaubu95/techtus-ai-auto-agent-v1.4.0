#!/usr/bin/env node
// Hook PreToolUse: chặn ghi Google Sheet / gửi Backlog khi chưa có dòng "tester OK" ở điểm dừng ⏸ trước đó.
// Căn cứ: projects/<dự án>/plans/<màn>/progress.md (AI ghi). Dòng: <ngày giờ> | <việc con> | <trạng thái> | <ghi chú>
//   ghi lên Sheet khách → việc con 4.2 · điền form Backlog (npm run bug) → 5.3 · cập nhật issue (verify-bug --submit) → 6.5
// Cần dòng CUỐI CÙNG của việc con đó bắt đầu bằng "tester OK". Không có dòng / dòng cuối là "chờ…" → chặn (exit 2).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SHEET_WRITE = /^mcp__claude_ai_Google_Sheets__(append_values|batch_clear_values|copy_sheet_to_another_spreadsheet|insert_dimension|update_formulas|update_spreadsheet|update_values)$/;

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { process.exit(0); }
const tool = input.tool_name || '';
const cmd = (input.tool_input && input.tool_input.command) || '';
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();

// Xác định việc cần chặn
let gate = null, what = '';
if (SHEET_WRITE.test(tool)) { gate = '4.2'; what = 'ghi lên Google Sheet'; }
else if (tool === 'Bash') {
  const mock = /--mock\b|MOCK-/.test(cmd);
  if (/\b(npm run|tsx)\b.*\bsmoke-result\b.*--sheet\b/.test(cmd) && !/--dry-run\b/.test(cmd)) { gate = '4.2'; what = 'ghi smoke / regression lên Google Sheet'; }
  else if (/\bnpm run bug\b/.test(cmd) && !mock) { gate = '5.3'; what = 'mở form Backlog để log bug'; }
  else if (/\bnpm run verify-bug\b.*--submit\b/.test(cmd) && !mock) { gate = '6.5'; what = 'cập nhật issue trên Backlog'; }
}
if (!gate) process.exit(0);

// Tìm progress.md: ưu tiên dự án có trong lệnh, rồi lấy file sửa gần nhất
const projDir = join(root, 'projects');
const projects = existsSync(projDir) ? readdirSync(projDir).filter(d => existsSync(join(projDir, d, 'plans'))) : [];
const named = projects.filter(p => new RegExp(`(^|[\\s/])${p}([\\s/]|$)`).test(cmd));
const files = [];
for (const p of (named.length ? named : projects)) {
  const plans = join(projDir, p, 'plans');
  for (const s of readdirSync(plans)) {
    const f = join(plans, s, 'progress.md');
    if (existsSync(f)) files.push({ f, t: statSync(f).mtimeMs });
  }
}
files.sort((a, b) => b.t - a.t);

let ok = false, why = 'chưa có file progress.md của màn nào';
if (files.length) {
  const lines = readFileSync(files[0].f, 'utf8').split('\n').map(l => l.split('|').map(x => x.trim())).filter(c => c.length >= 3 && c[1] === gate);
  const last = lines[lines.length - 1];
  if (!last) why = `progress.md (${files[0].f.replace(root + '/', '')}) chưa có dòng việc con ${gate}`;
  else if (/^tester OK/i.test(last[2])) ok = true;
  else why = `dòng cuối việc con ${gate} là "${last[2]}", chưa phải "tester OK"`;
}
if (ok) process.exit(0);

process.stderr.write(
  `CHẶN: ${what} khi tester chưa OK — ${why}.\n` +
  `Dừng ở điểm ⏸ (việc con ${gate}), cho tester xem, hỏi OK. Khi tester OK trong chat thì ghi vào progress.md dòng:\n` +
  `  <ngày giờ> | ${gate} | tester OK | <ghi chú>\n` +
  `rồi chạy lại. Không tự ghi dòng này khi tester chưa nói OK.\n`);
process.exit(2);
