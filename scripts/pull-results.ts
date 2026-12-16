// Kéo kết quả mới nhất từ Google Sheet về file TC .md cho các sheet thuộc phạm vi sprint (chốt 30/10; chỉ ĐỌC Sheet, không ghi gì lên Sheet):
//   npm run pull-results <dự án> [-- --sprint=N] [--until=yyyy-mm-dd] [--date-order=dmy|mdy]      xem trước: bảng thay đổi, chưa ghi gì
//   npm run pull-results <dự án> -- --apply [...]                                                  ghi kết quả vào cột "Auto test Result" của TC .md
// Với mỗi TC lấy kết quả ở Round có NGÀY mới nhất (không quá ngày kết thúc sprint); ô trống / "-" / Not Test thì xét Round trước (common/tc/sheet-rounds.ts).
// Round chỉ có ngày nhập nhằng (vd. 03/11/2026) hoặc không có ngày mà có dữ liệu → không ghi sheet đó, hỏi tester thứ tự ngày / tháng (--date-order) hoặc sửa ngày trên Sheet.
// Cần đăng nhập Google một lần (npm run google login) và link Sheet Full ở knowledge/project.md. Skill report tự chạy lệnh này, không hỏi (chốt 2/11).
// Không vào được Sheet (VPN, chưa được chia sẻ…): tải từng tab về CSV (Google Sheets: Tệp → Tải xuống → .csv), đặt tên <tên sheet>.csv trong 1 thư mục rồi thêm --csv-dir=<thư mục>;
// cách đọc giống hệt (chỉ đọc file trên máy, không cần link Sheet / đăng nhập Google).
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, pickProject, projectDir, tcMdPath, tcSheets } from '../project-config';
import { getSheetLink } from '../common/tc/sheet-link';
import { parseCsv, parseSheetLink, readSheetTab, type ReadResult } from '../common/google/sheet-read';
import { colIndex } from '../common/tc/sheet-tc';
import { readTcMd, setTcMdCell } from '../common/tc/tc-md';
import { readSprintScope, resolveSprint } from '../common/tc/sprint-scope';
import { resolveDate, sprintEnd, ymdIso, ymdText, type DateOrder, type Ymd } from '../common/tc/dates';
import { normalizeResult, pickLatestResults } from '../common/tc/sheet-rounds';

const COLUMN = 'Auto test Result';
const flag = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3).trim() ?? (at >= 0 && !process.argv[at + 1]?.startsWith('-') ? process.argv[at + 1] : undefined);
};
const fail = (m: string): never => { console.error(`❌ ${m}`); process.exit(1); };

(async () => {
  pickProject(process.argv.slice(2));
  let project;
  try { project = loadProjectConfig(); } catch (e) { return fail((e as Error).message); }
  const dir = projectDir();
  const apply = process.argv.includes('--apply');
  const { label } = resolveSprint(dir);
  const scope = readSprintScope(dir, label);
  if (!scope) return fail(`Chưa có file phạm vi cho ${label ?? 'sprint'} (knowledge/sprints/*.md): làm bước phạm vi sprint trước (skill sprint-scope) để biết sheet nào cần đọc.`);
  const known = new Set(tcSheets(project).map(s => s.sheet));
  const sheets = [...new Set(scope.items.flatMap(i => i.sheets))].filter(s => known.has(s));
  if (!sheets.length) return fail(`${scope.file} chưa có sheet nào hợp lệ.`);
  const csvDir = flag('csv-dir');
  const link = getSheetLink('function');
  if (!link && !csvDir) return fail('Chưa có link Google Sheet Full của dự án (knowledge/project.md, dòng "- Google Sheet TC — function: <link>").');
  if (!project.columnMap.id) return fail('config.json chưa khai columnMap.id (cột mã TC).');
  const idCol = colIndex(project.columnMap.id);

  // Ngày kết thúc sprint: --until thắng; không có thì đọc từ tên sprint (ngày / tháng / năm nếu nhập nhằng, báo rõ để tester sửa)
  let until: Ymd | undefined;
  const untilArg = flag('until');
  if (untilArg) {
    const d = resolveDate(untilArg, 'dmy');
    if (!d || d === 'ambiguous') return fail(`--until "${untilArg}" không đọc được thành ngày (dùng yyyy-mm-dd hoặc dd/mm/yyyy).`);
    until = d;
    console.log(`Ngày kết thúc sprint: ${ymdText(until)} (theo --until)`);
  } else {
    const e = sprintEnd(scope.sprint);
    if (e) { until = e.date; console.log(`Ngày kết thúc sprint: ${ymdText(until)} (đọc từ tên "${scope.sprint}"${e.assumed ? ', mặc định ngày/tháng/năm — sai thì chạy lại với --until=yyyy-mm-dd' : ''})`); }
    else console.log(`⚠️  Tên sprint "${scope.sprint}" chưa có ngày kết thúc: lấy Round mới nhất, không lọc theo ngày (--until=yyyy-mm-dd để lọc).`);
  }
  const orderArg = flag('date-order');
  if (orderArg && !['dmy', 'mdy'].includes(orderArg)) return fail('--date-order phải là dmy (ngày/tháng/năm) hoặc mdy (tháng/ngày/năm).');
  const forced = orderArg as DateOrder | undefined;

  type Diff = { sheet: string; id: string; type: string; old: string; next: string; round: string; date: Ymd; autoConflict: boolean };
  const diffs: Diff[] = [];
  const blocked: { sheet: string; why: string }[] = [];
  const summary: { sheet: string; rounds: number; used: number; changed: number; unchanged: number; noResult: number; notInSheet: number }[] = [];
  const unknownAll: { sheet: string; id: string; round: string; value: string }[] = [];

  for (const sheet of sheets) {
    let r: ReadResult;
    if (csvDir) {
      const f = path.join(csvDir, `${sheet.replace(/[\\/:*?"<>|]/g, '_')}.csv`);
      if (!fs.existsSync(f)) return fail(`${sheet}: không thấy file ${f} (tải tab này về CSV, đặt tên <tên sheet>.csv).`);
      r = { ok: true, values: parseCsv(fs.readFileSync(f, 'utf-8').replace(/^\uFEFF/, '')), tab: sheet };
    } else r = await readSheetTab(parseSheetLink(link!), sheet);
    if (!r.ok) return fail(`${sheet}: ${r.message}`);
    const out = pickLatestResults(r.values, project.tcFirstRow, idCol, { until, order: forced });
    const hasData = (col: number) => r.values.slice(project.tcFirstRow - 1).some(row => !normalizeResult(String(row?.[col] ?? '')).skip);
    console.log(`\n${sheet}: ${out.rounds.length} Round trên Sheet`);
    for (const rd of out.rounds) {
      const when = rd.date ? ymdText(rd.date) : `"${rd.dateText || 'không có ngày'}"`;
      const note = rd.status === 'used' ? 'dùng' : rd.status === 'after-until' ? 'sau ngày kết thúc sprint → bỏ' : rd.status === 'ambiguous' ? 'ngày nhập nhằng (không biết ngày/tháng cái nào trước)' : 'không đọc được ngày';
      console.log(`  ${rd.title} · ${when} · ${note}`);
      if ((rd.status === 'ambiguous' || rd.status === 'no-date') && hasData(rd.col)) blocked.push({ sheet, why: `${rd.title} có kết quả nhưng ${rd.status === 'ambiguous' ? `ngày ${when} nhập nhằng` : 'không đọc được ngày'}` });
    }
    if (out.orderConflict && !forced) blocked.push({ sheet, why: 'các ô ngày của sheet lúc theo ngày/tháng lúc theo tháng/ngày (mâu thuẫn)' });
    const md = readTcMd(tcMdPath(sheet, project)).filter(row => !/^(old tc|tc cũ|bỏ|dropped)\b/i.test((row['Reason'] ?? '').trim()));
    const idsOnSheet = new Set(r.values.slice(project.tcFirstRow - 1).map(x => String(x?.[idCol] ?? '').trim()).filter(Boolean));
    let changed = 0;
    let same = 0;
    let missing = 0;
    for (const row of md) {
      const id = row['TC ID'];
      const got = out.results.get(id);
      const cur = normalizeResult(row[COLUMN] ?? '');
      const old = cur.skip ? '' : cur.value ?? (cur.unknown ?? '');
      if (!got) { if (!idsOnSheet.has(id)) missing++; continue; }
      if (got.value === old) { same++; continue; }
      const type = /^MANUAL$/i.test(row['Auto/Manual'] ?? '') ? 'MANUAL' : 'AUTO';
      diffs.push({ sheet, id, type, old, next: got.value, round: got.round, date: got.date, autoConflict: type === 'AUTO' && old !== '' });
      changed++;
    }
    out.unknown.forEach(u => unknownAll.push({ sheet, ...u }));
    summary.push({ sheet, rounds: out.rounds.length, used: out.rounds.filter(x => x.status === 'used').length, changed, unchanged: same, noResult: out.noResult, notInSheet: missing });
  }

  const blockedSheets = new Set(blocked.map(b => b.sheet));
  console.log('\nThay đổi so với file TC .md:');
  if (!diffs.length) console.log('  Không có TC nào đổi kết quả.');
  for (const d of diffs) console.log(`  ${d.sheet} · ${d.id} · ${d.type}: ${d.old || '-'} → ${d.next} (${d.round}, ${ymdText(d.date)})${d.autoConflict ? ' ⚠️ khác kết quả auto đã ghi' : ''}${blockedSheets.has(d.sheet) ? ' [sheet đang bị chặn, không ghi]' : ''}`);
  if (unknownAll.length) {
    console.log('\nChữ lạ ở ô kết quả (không đoán, không ghi; sửa trên Sheet hoặc báo mình cách chuyển):');
    unknownAll.forEach(u => console.log(`  ${u.sheet} · ${u.id} · ${u.round}: "${u.value}"`));
  }
  if (blocked.length) {
    console.log('\n⛔ Cần xử lý trước khi ghi:');
    blocked.forEach(b => console.log(`  ${b.sheet}: ${b.why}`));
    console.log('  → sửa ngày của Round trên Sheet, hoặc nói thứ tự ngày của sheet rồi chạy lại với --date-order=dmy (ngày/tháng/năm) hoặc --date-order=mdy (tháng/ngày/năm).');
  }
  console.log('\nTóm tắt:');
  summary.forEach(x => console.log(`  ${x.sheet}: ${x.used}/${x.rounds} Round dùng được · ${x.changed} TC đổi · ${x.unchanged} TC khớp${x.noResult ? ` · ${x.noResult} TC chưa có kết quả trên Sheet` : ''}${x.notInSheet ? ` · ${x.notInSheet} TC của .md không thấy trên Sheet` : ''}`));

  if (!apply) { console.log(`\nChưa ghi gì (xem trước). Tester OK thì chạy lại thêm --apply${diffs.length ? '' : ' (không có gì để ghi, nhưng vẫn ghi mốc đã đồng bộ)'}.`); return; }

  let written = 0;
  for (const d of diffs) {
    if (blockedSheets.has(d.sheet)) continue;
    if (setTcMdCell(tcMdPath(d.sheet, project), d.id, COLUMN, d.next)) written++;
  }
  const rec = { sprint: scope.sprint, at: new Date().toISOString(), until: until ? ymdIso(until) : null, written, sheets: summary, blocked };
  fs.mkdirSync(path.join(dir, 'report'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'report', 'sheet-sync.json'), JSON.stringify(rec, null, 2) + '\n');
  console.log(`\nĐã ghi ${written}/${diffs.length} TC vào cột "${COLUMN}" của TC .md${blocked.length ? ` (bỏ qua ${blockedSheets.size} sheet đang bị chặn)` : ''}. Mốc đồng bộ: report/sheet-sync.json`);
})().catch(e => fail((e as Error).message));
