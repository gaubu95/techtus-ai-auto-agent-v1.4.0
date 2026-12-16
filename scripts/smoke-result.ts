// Checklist Smoke / Regression (.md): ghi kết quả chạy auto vào đúng file checklist (không ghi vào file TC full). Có cột Trace (ID TC gốc) → tra thẳng; không có → ghép .map.json (cũ, chỉ smoke).
//   npm run smoke-result <dự án> <file smoke> --propose   đề xuất cặp ghép → <file smoke>.map.json (chưa duyệt), in bảng để tester xem
//   npm run smoke-result <dự án> <file smoke> --approve   tester đã xem / sửa file .map.json → đánh dấu đã duyệt
//   npm run smoke-result <dự án> <file smoke>             ghi kết quả của lượt chạy gần nhất (report/results.json) vào file smoke
//     + --sheet [--link <url>] [--tab <tên tab>] [--dry-run] [--no-file]   ghi luôn lên Google Sheet của bộ đó (link lưu ở knowledge/project.md; --link lưu link mới;
//       --dry-run chỉ in kết quả + lời nhờ AI, không ghi gì (kể cả file .md và project.md); --no-file bỏ qua ghi file .md). Dùng cho cả file Smoke (SMK-…) và Regression (TCs-n, REG-…)
// Bảng ghép nằm file riêng (.map.json cạnh file smoke): { "SMK-TAG-001": { "sheet": "<tên sheet>", "tc": "CM-001" } } — sheet = tên file TC .md,
// vì mã TC chỉ duy nhất trong 1 sheet (vd. Create Tag và Edit Tag cùng có CC-001…). Dòng không có TC auto → "sheet": "", chạy tay.
// File smoke chỉ được nối nhóm cột `Result <ngày>` / `Tester` / `Note`; 5 cột gốc giữ nguyên (common/tc/smoke-file.ts).
import fs from 'fs';
import path from 'path';
import { readAllTcMd, type TcRow } from '../common/tc/tc-md';
import { readSmoke, writeSmokeResults, type SmokeResult } from '../common/tc/smoke-file';
import { hasTrace, resolveTrace, type TracePair } from '../common/tc/checklist-trace';
import { rowResult, fillChecklistSheet, checklistSheetPrompt, TESTER, type SheetRow } from '../common/tc/checklist-sheet';
import { checkTraceLock, printTraceIssues } from '../common/tc/trace-lock';
import { getSheetLink, setSheetLink, SHEET_URL } from '../common/tc/sheet-link';
import { resultsFileFor } from '../common/tc/run-results';
import { rejectUnknownFlags } from '../common/cli-flags';

type Pair = { sheet: string; tc: string; score?: number };
type MapFile = { approved: boolean; pairs: Record<string, Pair> };

const STOP = new Set(['verify', 'that', 'the', 'a', 'an', 'is', 'are', 'to', 'in', 'on', 'of', 'and', 'screen', 'click', 'clicking', 'button', 'when', 'with', 'can', 'opens', 'open', 'correctly', 'by', 'it', 'as', 'user', 'users']);
const tokens = (s: string) =>
  new Set((s.toLowerCase().match(/[a-z0-9]+|[぀-ヿ一-鿿]+/g) ?? []).filter(t => !STOP.has(t)));
const jaccard = (a: Set<string>, b: Set<string>) => {
  const inter = [...a].filter(t => b.has(t)).length;
  return inter / (a.size + b.size - inter || 1);
};
const norm = (s: string) => s.replace(/[\s()（）]/g, '').toLowerCase();
const mapPath = (smoke: string) => smoke.replace(/\.md$/, '') + '.map.json';

/** Đề xuất TC cho từng dòng smoke: chỉ xét TC AUTO P1/P2 của sheet cùng tên màn (không khớp tên màn → xét mọi sheet) */
function propose(smokeFile: string): MapFile {
  const sheets = readAllTcMd();
  const pairs: Record<string, Pair> = {};
  for (const row of readSmoke(smokeFile)) {
    const sameScreen = [...sheets.keys()].filter(s => norm(s) === norm(row.screen));
    const pool: [string, TcRow][] = (sameScreen.length ? sameScreen : [...sheets.keys()]).flatMap(s =>
      sheets.get(s)!.filter(t => t['Auto/Manual'] === 'AUTO' && /^P[12]$/.test(t.Priority)).map((t): [string, TcRow] => [s, t]));
    const want = tokens(`${row.mainCase} ${row.subCategory}`);
    const ranked = pool.map(([s, t]) => ({ sheet: s, tc: t['TC ID'], score: jaccard(want, tokens(`${t.Objective} ${t['Sub-Category']} ${t.Category}`)) }))
      .sort((a, b) => b.score - a.score);
    const best = ranked[0];
    pairs[row.id] = best && best.score >= 0.15 ? { sheet: best.sheet, tc: best.tc, score: Number(best.score.toFixed(2)) } : { sheet: '', tc: '' };
  }
  return { approved: false, pairs };
}

(async () => {
  rejectUnknownFlags(['propose', 'approve', 'sheet', 'no-file', 'dry-run'], ['link', 'tab', 'sprint', 'tester']);
  const argv = process.argv.slice(2);
  const flagValue = (name: string) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const valueArgs = new Set(['--link', '--tab', '--sprint'].map(f => argv.indexOf(f) + 1).filter(i => i > 0));
  const args = argv.filter((a, i) => !a.startsWith('--') && !valueArgs.has(i));
  const [project, smokeArg] = args;
  if (!project || !smokeArg) throw new Error('Cách dùng: npm run smoke-result <dự án> <file smoke> [--propose | --approve]');
  process.env.PROJECT = project;
  const smokeFile = path.resolve(smokeArg);
  if (!fs.existsSync(smokeFile)) throw new Error(`Không thấy file smoke: ${smokeFile}`);
  const mapFile = mapPath(smokeFile);
  const rows = readSmoke(smokeFile);
  // Mặc định tab / sprint đặt ở config.json → "checklist": { "sprint": 1, "tabs": { "smoke": "<tên tab>", "regression": "<tên tab>" } }; cờ --tab / --sprint thắng
  let cfg: { checklist?: { sprint?: number; tabs?: Record<string, string> } } = {};
  try { cfg = JSON.parse(fs.readFileSync(path.join('projects', project, 'config.json'), 'utf-8')); } catch { /* không có config → chỉ dùng cờ */ }
  const sprintRaw = flagValue('--sprint') ?? cfg.checklist?.sprint;

  if (process.argv.includes('--propose')) {
    if (hasTrace(rows)) throw new Error('File smoke đã có cột Trace — không cần --propose, chạy thẳng không cờ.');
    if (fs.existsSync(mapFile)) throw new Error(`Đã có ${path.basename(mapFile)} — xoá file đó nếu muốn đề xuất lại (tránh mất cặp tester đã sửa).`);
    const m = propose(smokeFile);
    fs.writeFileSync(mapFile, JSON.stringify(m, null, 2) + '\n');
    console.log(`Đề xuất cặp ghép (chưa duyệt) → ${path.relative(process.cwd(), mapFile)}\n`);
    const used = new Map<string, number>();
    for (const p of Object.values(m.pairs)) if (p.sheet) used.set(`${p.sheet}·${p.tc}`, (used.get(`${p.sheet}·${p.tc}`) ?? 0) + 1);
    for (const r of rows) {
      const p = m.pairs[r.id];
      const flag = !p.sheet ? '' : used.get(`${p.sheet}·${p.tc}`)! > 1 ? '  ⚠️ trùng TC với dòng khác' : (p.score ?? 0) < 0.3 ? '  ⚠️ độ giống thấp, xem kỹ' : '';
      console.log(`${r.id}  ${(p.sheet ? `${p.sheet} · ${p.tc} (độ giống ${p.score})` : '— không có TC auto → chạy tay').padEnd(60)}  ${r.mainCase}${flag}`);
    }
    console.log('\nXem / sửa file .map.json cho đúng, rồi: npm run smoke-result ' + project + ' <file smoke> --approve');
    return;
  }

  // Có cột Trace (ID TC gốc, do MCP smoke-test-checklist sinh) → tra thẳng theo mã, không cần .map.json
  const useTrace = hasTrace(rows);
  let m: MapFile;
  let rowPairs: Record<string, TracePair[]>; // mỗi dòng: danh sách TC trong Trace (hoặc 1 TC từ .map.json)
  if (useTrace) {
    rowPairs = resolveTrace(rows, console.warn);
    const stale = checkTraceLock(smokeFile, rows);
    if (stale?.length) { console.warn('⚠️ Checklist có thể đã cũ so với file TC:'); printTraceIssues(stale); console.warn(`   Rà xong thì: npm run checklist-check ${project} <file> accept`); }
    else if (!stale) console.warn(`ℹ️ Checklist chưa có mốc xác nhận (để được báo khi TC đổi): npm run checklist-check ${project} <file> accept`);
    m = { approved: true, pairs: {} };
  } else {
    if (!fs.existsSync(mapFile)) throw new Error(`File chưa có cột Trace và chưa có bảng ghép: chạy --propose trước.`);
    m = JSON.parse(fs.readFileSync(mapFile, 'utf-8'));
    rowPairs = Object.fromEntries(Object.entries(m.pairs).map(([k, v]) => [k, [{ sheet: v.sheet, tc: v.tc }]]));
  }
  if (process.argv.includes('--approve')) {
    if (useTrace) { console.log('File có cột Trace nên không cần duyệt bảng ghép.'); return; }
    const missing = rows.filter(r => !(r.id in m.pairs));
    if (missing.length) throw new Error(`Bảng ghép thiếu dòng: ${missing.map(r => r.id).join(', ')} (thêm hoặc để "sheet": "")`);
    m.approved = true;
    fs.writeFileSync(mapFile, JSON.stringify(m, null, 2) + '\n');
    console.log(`Đã duyệt bảng ghép (${rows.length} dòng, ${rows.filter(r => m.pairs[r.id].sheet).length} dòng chạy auto).`);
    return;
  }

  if (!m.approved) throw new Error('Bảng ghép chưa duyệt: xem file .map.json rồi chạy với --approve.');
  // Lượt gần nhất, hoặc RUN_ID=<giờ> → bản sao trong report/runs/ (common/tc/run-results.ts)
  const { file: resultsFile } = resultsFileFor(path.join('projects', project, 'report'));
  if (!fs.existsSync(resultsFile)) throw new Error('Chưa có kết quả: chạy test trước (npm test …).');
  const run: { runAt: string; report: string; rows: { screen: string; id: string; status: string; reason: string; note?: string }[] } = JSON.parse(fs.readFileSync(resultsFile, 'utf-8'));
  const at = new Date(run.runAt);
  const date = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;

  const out = new Map<string, SmokeResult>();
  const sheetRows: SheetRow[] = [];
  const lines: string[] = [];
  for (const r of rows) {
    const res = rowResult(rowPairs[r.id] ?? [], run.rows);
    out.set(r.id, res);
    sheetRows.push({ id: r.id, trace: r.trace, mainCase: r.mainCase, ...res });
    lines.push(`${r.id}  ${(rowPairs[r.id] ?? []).map(p => p.tc).join(', ')}: ${res.result || 'chạy tay'}`);
  }
  console.log(`Lượt chạy: ${run.runAt} · report ${run.report}\n${lines.join('\n')}`);
  if (!argv.includes('--no-file') && !argv.includes('--dry-run')) {
    const w = writeSmokeResults(smokeFile, date, out, sprintRaw ? `Result Sprint ${sprintRaw}` : undefined);
    console.log(`\nFile: ${path.relative(process.cwd(), smokeFile)} (${w.replaced ? 'ghi đè' : 'thêm'} cột "${w.column}", ${w.written} dòng có kết quả)`);
  }

  if (argv.includes('--sheet')) {
    const kind = rows.every(r => r.id.startsWith('SMK-')) ? 'smoke' : 'regression';
    const given = flagValue('--link');
    if (given) {
      if (!SHEET_URL.test(given)) throw new Error('--link không đúng dạng https://docs.google.com/spreadsheets/d/…');
      if (!argv.includes('--dry-run')) { setSheetLink(kind, given); console.log(`Đã lưu link Sheet ${kind} vào projects/${project}/knowledge/project.md`); }
    }
    const link = given ?? getSheetLink(kind);
    if (!link) throw new Error(`Chưa có link Google Sheet của bộ ${kind}: thêm --link <url> (lưu vào knowledge/project.md) hoặc dòng "- Google Sheet TC — ${kind}: <url>" ở mục Liên kết.`);
    const tab = flagValue('--tab') ?? cfg.checklist?.tabs?.[kind];
    if (!tab) throw new Error(`Thiếu tab đích: thêm --tab "<tên tab>" (vd. --tab "Create Tag") hoặc khai config.json → checklist.tabs.${kind}. Không tự dò tab theo ID để khỏi ghi nhầm vào tab của người khác.`);
    const sprint = Number(sprintRaw);
    if (!Number.isInteger(sprint) || sprint < 1) throw new Error('Thiếu sprint: thêm --sprint <số> (vd. --sprint 1) hoặc khai config.json → checklist.sprint. Kết quả ghi vào đúng khối "Sprint N" của Sheet.');
    const job = { project, kind, link, tab, sprint, date, runAt: run.runAt, rows: sheetRows } as const;
    if (argv.includes('--dry-run')) { console.log(`\n[--dry-run] Không ghi lên Sheet. Lời nhờ AI:\n\n${checklistSheetPrompt(job)}`); return; }
    console.log(`\nĐang nhờ AI ghi ${sheetRows.length} dòng lên Google Sheet (${kind})…`);
    const w = fillChecklistSheet(job);
    console.log(`\n${w.text}\n${w.ok ? '✅ Đã ghi lên Sheet.' : '⚠️ Chưa ghi trọn vẹn lên Sheet — xem chi tiết trên, kiểm tra Sheet trước khi ghi lại.'}`);
    if (!w.ok) process.exit(1);
  }
})().catch(e => { console.error(e.message); process.exit(1); });
