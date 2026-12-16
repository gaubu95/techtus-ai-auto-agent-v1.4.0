#!/usr/bin/env node
// Hook SessionStart: đầu phiên nạp memory.md của dự án làm gần nhất.
// Căn cứ: projects/<dự án>/knowledge/memory.md (lựa chọn / quyết định của tester, quy tắc ở rules/memory.md)
// Tiến độ màn dở do hook load-progress.mjs in (progress.md, rules/step-plans.md); file này chỉ dùng progress.md để chọn dự án làm gần nhất.
// Chỉ đọc, không ghi, không chặn (luôn exit 0). stdout được đưa vào ngữ cảnh của phiên.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const projDir = join(root, 'projects');
if (!existsSync(projDir)) process.exit(0);

const MEMORY_LINES = 30;

const mtime = f => (existsSync(f) ? statSync(f).mtimeMs : 0);
const tail = (f, n) => readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).slice(-n);

// Mỗi dự án: mốc thời gian = file memory.md / progress.md sửa gần nhất
const projects = [];
for (const p of readdirSync(projDir)) {
  const mem = join(projDir, p, 'knowledge', 'memory.md');
  const plans = join(projDir, p, 'plans');
  const screens = [];
  if (existsSync(plans)) {
    for (const s of readdirSync(plans)) {
      const f = join(plans, s, 'progress.md');
      if (existsSync(f)) screens.push({ screen: s, f, t: mtime(f) });
    }
  }
  screens.sort((a, b) => b.t - a.t);
  const t = Math.max(mtime(mem), screens[0] ? screens[0].t : 0);
  if (t > 0) projects.push({ name: p, mem, screens, t });
}
if (!projects.length) process.exit(0);
projects.sort((a, b) => b.t - a.t);

const cur = projects[0];
const out = [];
out.push(`[Nạp đầu phiên] Dự án làm gần nhất: ${cur.name}` +
  (projects.length > 1 ? ` (dự án khác có dữ liệu: ${projects.slice(1).map(x => x.name).join(', ')})` : ''));

if (existsSync(cur.mem)) {
  out.push(`\n--- projects/${cur.name}/knowledge/memory.md (${MEMORY_LINES} dòng cuối) ---`);
  out.push(...tail(cur.mem, MEMORY_LINES));
  out.push('Lựa chọn trong memory chỉ là GỢI Ý: đặt lên đầu hộp chọn kèm "(như lần trước)", vẫn hỏi tester. Tên 試験者 và ghi Sheet vẫn hỏi mỗi phiên.');
}
process.stdout.write(out.join('\n') + '\n');
process.exit(0);
