#!/usr/bin/env node
// Hook SessionStart: nếu có màn đang chạy dở (progress.md chưa có dòng việc con 6.1 hoặc 6.6) thì in tiến độ vào đầu phiên.
// Mục đích: phiên mới biết đang dở ở việc con nào để làm tiếp (rules/step-plans.md). Không có màn dở thì im lặng.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const projDir = join(root, 'projects');
if (!existsSync(projDir)) process.exit(0);

const open = [];
for (const p of readdirSync(projDir)) {
  const plans = join(projDir, p, 'plans');
  if (!existsSync(plans)) continue;
  for (const s of readdirSync(plans)) {
    const f = join(plans, s, 'progress.md');
    if (!existsSync(f)) continue;
    const all = readFileSync(f, 'utf8').split('\n').map(l => l.split('|').map(x => x.trim()));
    const rows = all.filter(c => c.length >= 3 && /^\d+\.\d+$/.test(c[1]));
    const kh = all.filter(c => c.length >= 3 && c[1] === 'KH').pop();
    if (!rows.length) continue;
    if (rows.some(c => c[1] === '6.1' || c[1] === '6.6')) continue; // lượt đã chạy hết
    const last = rows[rows.length - 1];
    open.push({ p, s, t: statSync(f).mtimeMs, last, kh });
  }
}
if (!open.length) process.exit(0);
open.sort((a, b) => b.t - a.t);
console.log('Có màn đang chạy dở (từ progress.md). Hỏi tester "tiếp tục lượt dở hay bắt đầu lại?" khi tester nhắc tới màn đó:');
for (const o of open) {
  console.log(`- ${o.p} / ${o.s}: việc con cuối ${o.last[1]} (${o.last[2]}${o.last[3] ? ': ' + o.last[3] : ''}) lúc ${o.last[0]}`);
  if (o.last[1] === '2.4' && o.last[2] === 'tiến độ') console.log(`  → đang dở viết script: chạy npm run check-script ${o.p} ${o.s} để đếm script thật trên đĩa trước khi làm tiếp (số trên đĩa thắng số ghi trong file)`);
  if (o.kh) console.log(`  kế hoạch lượt: ${o.kh[2]}${o.kh[3] ? ' · ' + o.kh[3] : ''}`);
}
