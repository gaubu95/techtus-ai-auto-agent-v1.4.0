// Phạm vi test của sprint (chốt 30/10), việc cho skill sprint-scope: AI trích mục từ goal / danh sách story tester dán, đề xuất sheet, tester duyệt, rồi ghi file.
//   npm run sprint-scope <dự án> sheets                  liệt kê sheet TC của dự án (tên · màn · số TC · Category) để AI ghép với mục của goal
//   npm run sprint-scope <dự án> list                    liệt kê các sprint đã có file phạm vi (kèm ngày) và sprint hiện tại (hôm nay nằm trong ngày sprint) để skill report đề xuất
//   npm run sprint-scope <dự án> write <file.json> [--force]   ghi knowledge/sprints/<tên sprint>.md từ bản đã duyệt (kiểm tên sheet trước khi ghi)
//   JSON: { "sprint": "Sprint 9 (21/10/2026 – 03/11/2026)", "goal": ["…"], "scope": [{ "group": "End user site", "name": "…", "sheets": ["…"], "release": true }],
//           "devOnly": [{ "group": "…", "name": "…" }] }
// Không ghi đè file sprint đã có nếu không có --force. Chỉ ghi file phạm vi, không đụng gì khác.
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, pickProject, projectDir, tcMdPath, tcSheets } from '../project-config';
import { readTcMd } from '../common/tc/tc-md';
import { currentSprint, listSprints, parseSprintFile, renderSprintFile, sprintDir, sprintSlug } from '../common/tc/sprint-scope';
import { sprintEnd, ymdText } from '../common/tc/dates';

const { args } = pickProject(process.argv.slice(2));
const [cmd, arg] = args.filter(a => !a.startsWith('-'));
let project;
try { project = loadProjectConfig(); } catch (e) { console.error(`❌ ${(e as Error).message}`); process.exit(1); }
const dir = projectDir();
const fail = (m: string): never => { console.error(`❌ ${m}`); process.exit(1); };

if (cmd === 'sheets') {
  const all = tcSheets(project);
  console.log(`Dự án ${process.env.PROJECT}: ${all.length} sheet TC\n`);
  for (const s of all) {
    const f = tcMdPath(s.sheet, project);
    if (!fs.existsSync(f)) { console.log(`- ${s.sheet} | màn ${s.screen || '-'} | chưa có file .md (npm run export-tc / import-sheet)`); continue; }
    const rows = readTcMd(f);
    const count = (k: string) => rows.filter(r => new RegExp(`^${k}$`, 'i').test(r['Auto/Manual'] ?? '')).length;
    const cats = new Map<string, number>();
    for (const r of rows) { const c = (r['Category'] ?? '').trim(); if (c) cats.set(c, (cats.get(c) ?? 0) + 1); }
    const top = [...cats].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, n]) => `${c} (${n})`).join(', ');
    console.log(`- ${s.sheet} | màn ${s.screen || '-'} | ${rows.length} TC (AUTO ${count('AUTO')} / MANUAL ${count('MANUAL')}) | Category: ${top || '-'}`);
  }
  const d = sprintDir(dir);
  const files = fs.existsSync(d) ? fs.readdirSync(d).filter(x => x.endsWith('.md')) : [];
  console.log(`\nFile phạm vi sprint đã có: ${files.length ? files.map(f => `${f} (${parseSprintFile(fs.readFileSync(path.join(d, f), 'utf-8'), f).sprint || '?'})`).join(' · ') : 'chưa có'}`);
} else if (cmd === 'list') {
  const list = listSprints(dir);
  const cur = currentSprint(list);
  if (!list.length) console.log('Chưa có file phạm vi sprint nào (knowledge/sprints/).');
  for (const s of list) console.log(`- ${s.label} | ${s.start ? ymdText(s.start) : '?'} → ${s.end ? ymdText(s.end) : '?'} | ${s.file}${cur?.label === s.label ? ' | ← SPRINT HIỆN TẠI' : ''}`);
  if (list.length) console.log(cur ? `\nSprint hiện tại: ${cur.label}` : '\nKhông có sprint nào có ngày hôm nay nằm trong khoảng ngày của sprint (đề xuất sprint mới nhất hoặc hỏi tester).');
} else if (cmd === 'write') {
  if (!arg) fail('Thiếu file JSON: npm run sprint-scope <dự án> write <file.json>');
  const file = path.resolve(arg!);
  if (!fs.existsSync(file)) fail(`Không thấy file ${arg}`);
  let data!: Parameters<typeof renderSprintFile>[0];
  try { data = JSON.parse(fs.readFileSync(file, 'utf-8')); } catch (e) { fail(`File JSON không đọc được: ${(e as Error).message}`); }
  if (!data.sprint?.trim()) fail('Thiếu "sprint" (tên sprint kèm ngày, vd. "Sprint 9 (21/10/2026 – 03/11/2026)")');
  if (!Array.isArray(data.scope) || !data.scope.length) fail('Thiếu "scope": chưa có mục nào trong phạm vi test');
  const known = new Set(tcSheets(project).map(s => s.sheet));
  const bad = data.scope.flatMap(i => (i.sheets ?? []).filter(s => !known.has(s)).map(s => `"${i.name}" → "${s}"`));
  if (bad.length) fail(`Tên sheet không có trong config.json → tcSheet:\n  ${bad.join('\n  ')}\nSheet của dự án: ${[...known].join(' · ')}`);
  data.scope.forEach(i => { i.sheets = i.sheets ?? []; });
  const slug = sprintSlug(data.sprint);
  if (!slug) fail(`Không đặt được tên file từ tên sprint "${data.sprint}"`);
  const out = path.join(sprintDir(dir), `${slug}.md`);
  if (fs.existsSync(out) && !process.argv.includes('--force')) fail(`Đã có ${path.relative(process.cwd(), out)} — hỏi tester có ghi đè không, rồi chạy lại thêm --force`);
  fs.mkdirSync(sprintDir(dir), { recursive: true });
  fs.writeFileSync(out, renderSprintFile(data));
  const noSheet = data.scope.filter(i => !i.sheets.length);
  console.log(`Đã ghi ${path.relative(process.cwd(), out)}: ${data.scope.length} mục trong phạm vi test${data.devOnly?.length ? `, ${data.devOnly.length} mục chỉ dev (không vào báo cáo)` : ''}.`);
  if (noSheet.length) console.log(`⚠️  ${noSheet.length} mục chưa có sheet TC (báo cáo sẽ nhắc): ${noSheet.map(i => i.name).join('; ')}`);
  if (!sprintEnd(data.sprint)) console.log('⚠️  Tên sprint chưa có ngày kết thúc: bước đọc kết quả từ Sheet sẽ không lọc được theo ngày (thêm vào tên sprint, vd. "Sprint 9 (21/10/2026 – 03/11/2026)").');
} else {
  fail('Dùng: npm run sprint-scope <dự án> sheets  |  npm run sprint-scope <dự án> list  |  npm run sprint-scope <dự án> write <file.json> [--force]');
}
