// Kiểm lượt chạy gần nhất có đủ TC AUTO không (chỉ đọc, không ghi gì): so report/results.json với file TC .md hiện tại.
//   npm run run-check <dự án>
// Mỗi màn: số TC AUTO trong .md · số đã có script · số đã chạy · Pass / Fail / Not Test. Báo lệch:
//   ❌ thiếu script (TC AUTO chưa có test) · ❌ TC AUTO trong .md không có trong lượt chạy · ⚠️ số AUTO trong .md khác lúc chạy (TC đổi sau lượt chạy)
//   lượt Full chưa chạy hết TC AUTO → ❌; lượt Smoke / Regression / theo Priority / chạy riêng vài TC chưa chạy hết → ℹ️ (bình thường)
//   (loại lượt do reporter ghi vào results.json: suite, priority, partial)
// Thoát mã 1 nếu có ❌.
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, pickProject, projectDir } from '../project-config';
import { readAllTcMd } from '../common/tc/tc-md';

type Summary = { screen: string; total: number; auto: number; scripted: number; ran: number; counts: Record<string, number> };
type Row = { screen: string; id: string; status: string };

pickProject(process.argv.slice(2));
try { loadProjectConfig(); } catch (e) { console.error(`❌ ${(e as Error).message}`); process.exit(1); }
const file = path.join(projectDir(), 'report', 'results.json');
if (!fs.existsSync(file)) { console.log('Chưa có lượt chạy nào (report/results.json). Chạy npm test trước.'); process.exit(0); }
const res = JSON.parse(fs.readFileSync(file, 'utf-8')) as { runAt: string; suite?: string; priority?: string; partial?: boolean; summary: Summary[]; rows: Row[] };
// Lượt Full đủ (không theo Priority, không --grep) thì phải chạy hết TC AUTO; lượt khác chạy chưa hết là bình thường. File cũ chưa ghi loại lượt → chỉ báo ℹ️
const mustRunAll = res.suite === 'Full' && !res.priority && !res.partial;
const runLabel = res.suite ? `${res.suite}${res.priority ? ` ${res.priority}` : ''}${res.partial ? ' (chạy riêng vài TC)' : ''}` : 'chưa ghi loại lượt (lượt chạy cũ)';
const md = readAllTcMd();

let bad = 0;
console.log(`Lượt chạy ${res.runAt.slice(0, 16).replace('T', ' ')} · loại: ${runLabel}`);
for (const s of res.summary) {
  const rows = md.get(s.screen);
  const autoIds = rows ? rows.filter(r => r['Auto/Manual'] === 'AUTO').map(r => r['TC ID']) : [];
  const ranIds = new Set(res.rows.filter(r => r.screen === s.screen && r.status !== 'Not Test').map(r => r.id));
  const c = s.counts ?? {};
  console.log(`\n${s.screen}: AUTO ${rows ? autoIds.length : s.auto} · có script ${s.scripted} · đã chạy ${s.ran} (Passed ${c.Passed ?? 0} · Failed ${c.Failed ?? 0} · Not Test ${c['Not Test'] ?? 0})`);
  if (!rows) { console.log('  ⚠️ Không thấy file TC .md của màn này → chưa đối chiếu được với TC hiện tại'); continue; }
  if (autoIds.length !== s.auto) console.log(`  ⚠️ Số AUTO trong .md (${autoIds.length}) khác lúc chạy (${s.auto}): TC đã đổi sau lượt chạy → chạy lại`);
  if (s.scripted < autoIds.length) { bad++; console.log(`  ❌ Mới có script cho ${s.scripted}/${autoIds.length} TC AUTO → dựng nốt script trước khi chạy`); }
  const known = new Set(res.rows.filter(r => r.screen === s.screen).map(r => r.id));
  const absent = autoIds.filter(id => !known.has(id));
  if (absent.length) { bad++; console.log(`  ❌ TC AUTO không có trong lượt chạy: ${absent.join(', ')}`); }
  const notRan = autoIds.filter(id => known.has(id) && !ranIds.has(id));
  if (notRan.length && mustRunAll) { bad++; console.log(`  ❌ Lượt Full nhưng chưa chạy ${notRan.length}/${autoIds.length} TC AUTO: ${notRan.slice(0, 8).join(', ')}${notRan.length > 8 ? '…' : ''}`); }
  else if (notRan.length) console.log(`  ℹ️ Chưa chạy ${notRan.length}/${autoIds.length} TC AUTO${res.suite ? ` — bình thường với lượt ${runLabel}` : ' — lượt chạy cũ chưa ghi loại lượt nên không biết có phải lượt Full không; muốn chắc thì chạy lại'}: ${notRan.slice(0, 8).join(', ')}${notRan.length > 8 ? '…' : ''}`);
  if (!absent.length && !notRan.length && s.scripted >= autoIds.length) console.log('  ✅ Đã chạy đủ TC AUTO');
}
process.exit(bad ? 1 : 0);
