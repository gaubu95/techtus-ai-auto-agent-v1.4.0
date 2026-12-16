// Số liệu tổng hợp theo màn và theo nhóm (Epic / Feature / User Story) để làm test report (chỉ đọc, ghi 1 file kết quả):
//   npm run summary <dự án>
// Nguồn: TC .md (cột Auto/Manual, Priority, Auto test Result — do fill-result ghi) · file bug (bugs/<màn>/*.md) + trạng thái issue ·
//        spec-coverage (độ phủ spec) · knowledge/report-groups.md (màn → nhóm, quy tắc rules/report-grouping.md).
// Ghi: projects/<dự án>/report/summary.json (đầu vào cho mẫu báo cáo). Không ghi gì khác.
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, pickProject, projectDir, specFilesOf, tcMdPath, tcSheets } from '../project-config';
import { readTcMd, type TcRow } from '../common/tc/tc-md';
import { readBugs } from '../common/tc/known-bugs';
import { matchAnchors, readRequirements } from './spec-coverage';
import { renderHtml, renderMultiHtml } from './report-html';
import { readSprintScope, resolveSprint, resolveSprints, sprintKey, sprintSlug } from '../common/tc/sprint-scope';
import { spawnSync } from 'child_process';
import os from 'os';

const RESULTS = ['Passed', 'Failed', 'Blocked', 'Pending', 'Not Test', 'Chưa chạy'] as const;
type Result = (typeof RESULTS)[number];

const resultOf = (r: TcRow): Result => {
  const v = (r['Auto test Result'] ?? '').trim();
  return (RESULTS as readonly string[]).includes(v) && v !== 'Chưa chạy' ? (v as Result) : 'Chưa chạy';
};

/** Trạng thái issue theo mã Backlog: chỉ biết khi có Backlog giả lập (bugs/backlog-mock.json); Backlog thật cần gọi riêng nên ghi "không rõ" */
function issueStatuses(dir: string): Record<string, string> {
  const f = path.join(dir, 'bugs', 'backlog-mock.json');
  if (!fs.existsSync(f)) return {};
  try {
    const issues = JSON.parse(fs.readFileSync(f, 'utf-8')).issues ?? {};
    return Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, (v as { status?: string }).status ?? 'unknown']));
  } catch { return {}; }
}

type Group = { level: 'Epic' | 'Feature' | 'User Story' | 'Group' | 'Chưa phân nhóm'; name: string };
type Hierarchy = { epic: string; feature: string; story: string };
/** Cột Release (tuỳ chọn, cột 5): `Không` / `No` / `N` = story không release trong sprint; để trống hoặc `OK` = release */
const notRelease = (v?: string) => /^(no|n|không|khong)\b/i.test((v ?? '').trim());

/** knowledge/report-groups.md: dòng `ID màn | Epic | Feature | User Story | Release`; cấp cao nhất có giá trị thắng */
function readGroups(dir: string): Record<string, Group & { hierarchy: Hierarchy; release: boolean }> {
  const f = path.join(dir, 'knowledge', 'report-groups.md');
  if (!fs.existsSync(f)) return {};
  const out: Record<string, Group & { hierarchy: Hierarchy; release: boolean }> = {};
  for (const line of fs.readFileSync(f, 'utf-8').split('\n')) {
    const c = line.split('|').map(x => x.trim());
    if (c.length < 4 || !/^[a-z0-9][a-z0-9-]*$/i.test(c[0]) || /^id/i.test(c[0])) continue;
    const has = (v?: string) => !!v && v !== '-';
    const g: Group = has(c[1]) ? { level: 'Epic', name: c[1] } : has(c[2]) ? { level: 'Feature', name: c[2] } : has(c[3]) ? { level: 'User Story', name: c[3] } : { level: 'Chưa phân nhóm', name: 'Chưa phân nhóm' };
    out[c[0]] = { ...g, hierarchy: { epic: has(c[1]) ? c[1] : '', feature: has(c[2]) ? c[2] : '', story: has(c[3]) ? c[3] : '' }, release: !notRelease(c[4]) };
  }
  return out;
}

type Risk = 'Cao' | 'Trung bình' | 'Thấp' | 'Không có rủi ro' | 'Chưa có số liệu';
type Severity = 'High' | 'Medium' | 'Low' | 'Chưa rõ';

/** Mức nghiêm trọng của bug: từ chữ đầu của dòng `severity:` trong file bug (vd. "Low (…)", "High"); không đọc được → Chưa rõ */
function severityOf(file: string): Severity {
  const m = fs.readFileSync(file, 'utf-8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1].match(/^severity:\s*(\w+)/im)?.[1].toLowerCase();
  return m === 'high' ? 'High' : m === 'medium' ? 'Medium' : m === 'low' ? 'Low' : 'Chưa rõ';
}

/** Tiêu đề bug: dòng `### …` đầu tiên của file bug, bỏ biểu tượng đầu dòng */
const titleOf = (file: string) => (fs.readFileSync(file, 'utf-8').match(/^###\s+(.*)$/m)?.[1] ?? '').replace(/^[^\p{L}\p{N}[]+/u, '').trim();

// Ngưỡng pass chốt theo biên bản họp 30/10 (docs/go-no-go-process.md mục 3): Pass = pass 100%; Pass có điều kiện = từ 80% đến dưới 100%; dưới 80% = Failed (Block)
const PASS_RATE_HIGH_RISK = 80; // dưới ngưỡng này → Cao
const PASS_RATE_MID_RISK = 100; // từ ngưỡng trên đến dưới ngưỡng này → Trung bình

type RiskInput = {
  executed: number;
  passRate: number | null;
  openHigh: number;
  openMedium: number;
  openLow: number;
  openUnrated: number;
  failedP1: string[];
  failedNoBug: string[];
  p1NotRun: string[];
  manualUnconfirmed: string[];
};

/** Mức rủi ro của màn (docs/go-no-go-process.md mục 3, chỉ cần một điều kiện) kèm lý do để tester leader ghi chú điều kiện / lý do.
 *  Cao: bug chưa đóng High · TC P1 Failed · pass < 80% · Trung bình: bug chưa đóng Medium (hoặc chưa rõ mức) · pass 80 đến < 100% · TC Failed chưa có bug · TC P1 chưa chạy · TC kiểm tay chưa xác nhận.
 *  Thấp: chỉ còn bug Low chưa đóng · Không có rủi ro: không dính điều kiện nào ở trên.
 *  Màn chưa chạy TC nào → "Chưa có số liệu". */
function riskOf(i: RiskInput): { risk: Risk; reasons: string[] } {
  if (!i.executed) return { risk: 'Chưa có số liệu', reasons: ['No TC executed'] };
  const high: string[] = [];
  const mid: string[] = [];
  const low: string[] = [];
  if (i.openHigh) high.push(`${i.openHigh} High bug open`);
  if (i.failedP1.length) high.push(`P1 TC failed: ${i.failedP1.join(', ')}`);
  if (i.passRate !== null && i.passRate < PASS_RATE_HIGH_RISK) high.push(`pass ${i.passRate}% (below ${PASS_RATE_HIGH_RISK}%)`);
  if (i.openMedium) mid.push(`${i.openMedium} Medium bug open`);
  if (i.openUnrated) mid.push(`${i.openUnrated} bug with unrated severity open`);
  if (i.passRate !== null && i.passRate >= PASS_RATE_HIGH_RISK && i.passRate < PASS_RATE_MID_RISK) mid.push(`pass ${i.passRate}% (below ${PASS_RATE_MID_RISK}%)`);
  if (i.failedNoBug.length) mid.push(`TC failed without bug: ${i.failedNoBug.join(', ')}`);
  if (i.p1NotRun.length) mid.push(`P1 TC not run: ${i.p1NotRun.join(', ')}`);
  if (i.manualUnconfirmed.length) mid.push(`${i.manualUnconfirmed.length} manual TC unconfirmed`);
  if (i.openLow) low.push(`${i.openLow} Low bug open`);
  // Lý do luôn kể đủ (kể cả bug Low) dù màn đã ở mức cao hơn; mức chỉ do điều kiện nặng nhất quyết định
  return high.length ? { risk: 'Cao', reasons: [...high, ...mid, ...low] } : mid.length ? { risk: 'Trung bình', reasons: [...mid, ...low] } : low.length ? { risk: 'Thấp', reasons: low } : { risk: 'Không có rủi ro', reasons: [] };
}

const emptyCounts = () => Object.fromEntries(RESULTS.map(r => [r, 0])) as Record<Result, number>;
const add = (a: Record<Result, number>, b: Record<Result, number>) => RESULTS.forEach(r => (a[r] += b[r]));

/** Gộp số liệu của nhiều sprint: mỗi sheet / bug / mục chỉ đếm một lần, sprint sau ghi đè sprint trước (trạng thái mới nhất); mục chuyển sprint vẫn hiện ở từng sprint */
function combineSprints(outs: Record<string, any>[]) {
  const sheets = new Map<string, any>();
  const items = new Map<string, { name: string; ok: boolean; sprints: string[] }>();
  const bugsByKey = new Map<string, any>();
  for (const o of outs) {
    Object.entries(o.sheetStats ?? {}).forEach(([sh, st]) => sheets.set(sh, st));
    for (const it of o.releaseItems ?? []) { const prev = items.get(it.key); items.set(it.key, { name: it.name, ok: it.ok, sprints: [...(prev?.sprints ?? []), o.sprint] }); }
    for (const s of o.screens) if (s.release !== false) for (const b of s.openBugList) bugsByKey.set(b.key, b);
  }
  const results = emptyCounts();
  let total = 0, executed = 0, auto = 0, manual = 0;
  for (const st of sheets.values()) { total += st.total; executed += st.executed; auto += st.auto; manual += st.manual; RESULTS.forEach(r => (results[r] += st.results[r] ?? 0)); }
  const done = results.Passed + results.Failed;
  const sev: Record<string, number> = { High: 0, Medium: 0, Low: 0, 'Chưa rõ': 0 };
  for (const b of bugsByKey.values()) sev[b.severity] = (sev[b.severity] ?? 0) + 1;
  const rank = { 'Pass': 0, 'Condition pass': 1, 'Failed': 2 } as Record<string, number>;
  const proposal = outs.map(o => o.proposal as string).sort((a, b) => rank[b] - rank[a])[0] ?? 'Pass';
  const list = [...items.values()];
  const carried = list.filter(x => x.sprints.length > 1);
  const checks: string[] = [
    ...outs.flatMap(o => (o.checks as string[]).map(c => `${o.sprint}: ${c}`)),
    ...(carried.length ? [`${carried.length} mục nằm ở nhiều sprint (hiện ở từng sprint, số tổng đếm một lần, lấy trạng thái release của sprint sau): ${carried.map(x => x.name).join('; ')}`] : []),
  ];
  return {
    completion: { done, total, percent: total ? Math.round((done / total) * 100) : 0, unit: 'TC' },
    totals: { total, results, executed, passRate: executed ? Math.round((results.Passed / executed) * 100) : null, auto, manual, openBySeverity: sev },
    release: { released: list.filter(x => x.ok).map(x => x.name), notReleased: list.filter(x => !x.ok).map(x => x.name) },
    proposal, checks,
  };
}

pickProject(process.argv.slice(2));
let project;
try { project = loadProjectConfig(); } catch (e) { console.error(`❌ ${(e as Error).message}`); process.exit(1); }
const dir = projectDir();
const name = process.env.PROJECT!;
const argValue = (flag: string) => { const at = process.argv.indexOf(flag); return process.argv.find(a => a.startsWith(`${flag}=`))?.slice(flag.length + 1) ?? (at >= 0 && !process.argv[at + 1]?.startsWith('-') ? process.argv[at + 1] : undefined); };

// Nhiều sprint trong 1 báo cáo (chốt 2/11): chạy từng sprint riêng (mỗi sprint đọc file phạm vi + cắt ngày kết quả của chính nó), rồi gộp: số tổng cả đợt ở đầu, từng sprint bên dưới
const sprintLabels = resolveSprints(dir).labels;
if (sprintLabels.length > 1) {
  type One = Record<string, any>;
  const outs: One[] = [];
  for (const label of sprintLabels) {
    const tmp = path.join(os.tmpdir(), `summary-${process.pid}-${outs.length}.json`);
    const r = spawnSync(process.execPath, [...process.execArgv, process.argv[1], name, `--sprint=${label}`, `--json-out=${tmp}`], { stdio: 'ignore' });
    if (r.status !== 0 || !fs.existsSync(tmp)) { console.error(`❌ Không tính được số liệu cho ${label} (chạy riêng: npm run summary ${name} -- "--sprint=${label}")`); process.exit(1); }
    outs.push(JSON.parse(fs.readFileSync(tmp, 'utf-8'))); fs.rmSync(tmp);
  }
  const overall = combineSprints(outs);
  const multi = { multi: true as const, project: name, sprints: outs, overall, generatedAt: new Date().toISOString() };
  fs.mkdirSync(path.join(dir, 'report'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'report', 'summary.json'), JSON.stringify(multi, null, 2) + '\n');
  console.log(`Dự án ${name} — ${outs.length} sprint trong 1 báo cáo (ghi report/summary.json)\n`);
  console.log(`Cả đợt: ${overall.completion.percent}% (${overall.completion.done}/${overall.completion.total} TC có kết luận) · Release ${overall.release.released.length} · Not release ${overall.release.notReleased.length} · đề xuất ${overall.proposal}`);
  for (const o of outs) console.log(`  ${o.sprint}: ${o.completion.percent}% (${o.completion.done}/${o.completion.total} TC) · đề xuất ${o.proposal}`);
  console.log(overall.checks.length ? `\nCần kiểm trước khi gửi báo cáo (${overall.checks.length}):\n${overall.checks.map((c: string) => `  - ${c}`).join('\n')}` : '\nCần kiểm trước khi gửi báo cáo: không có.');
  if (process.argv.includes('--html')) {
    const nums = sprintLabels.map(l => sprintSlug(l).replace(/^sprint-/, ''));
    const file = path.join(dir, 'report', `test-report-sprint-${nums.join('-')}.html`);
    fs.writeFileSync(file, renderMultiHtml(multi as never));
    console.log(`\nĐã ghi báo cáo HTML: ${path.relative(process.cwd(), file)}`);
  }
  process.exit(0);
}

const { sprint, label: sprintLabel } = resolveSprint(dir);
// Phạm vi test của sprint (knowledge/sprints/*.md, rules/report-grouping.md): có file khớp tên sprint → chỉ các sheet được liệt kê, mỗi mục của goal là 1 dòng
// của báo cáo; không có file → mọi sheet của dự án, mỗi màn 1 dòng như trước.
const scope = readSprintScope(dir, sprintLabel);
const allSheets = tcSheets(project);
const knownSheets = new Set(allSheets.map(s => s.sheet));
const scopedSheets = scope ? allSheets.filter(s => scope.items.some(i => i.sheets.includes(s.sheet))) : allSheets;

const groupOf = readGroups(dir);
const statusOf = issueStatuses(dir);
const bugs = readBugs();
const isClosed = (s?: string) => !!s && /^(closed|resolved|done|fixed|complete)/i.test(s);

// Độ phủ spec: cùng cách chia nhóm với spec-coverage (màn khai spec riêng → so riêng; còn lại dùng spec chung).
// Spec thuộc về màn chứ không chia theo sprint, nên chỉ xét các màn có sheet trong phạm vi sprint và so với TC của CẢ màn (không chỉ sheet trong phạm vi);
// kết quả nằm ở summary.json / màn hình, không phải theo từng mục của goal.
const screenIds = [...new Set(scopedSheets.map(s => s.screen))];
const rowsOf = (list: string[]) => allSheets.filter(s => list.includes(s.screen)).flatMap(s => readTcMd(tcMdPath(s.sheet, project)));
const specDir = path.join(dir, 'knowledge', 'spec');
type Cover = { label: string; screens: string[]; covered: number; total: number } | undefined;
const coverGroups: Cover[] = [];
const ownSpec = screenIds.filter(s => specFilesOf(project, s).length);
const sharedScreens = screenIds.filter(s => !specFilesOf(project, s).length);
const sharedFiles = fs.existsSync(specDir)
  ? fs.readdirSync(specDir).filter(f => f.endsWith('.md')).map(f => path.join(specDir, f)).filter(f => !ownSpec.some(s => specFilesOf(project, s).includes(f)))
  : [];
const cover = (label: string, screens: string[], files: string[]): Cover => {
  const rows = rowsOf(screens);
  const reqs = files.filter(f => fs.existsSync(f)).flatMap(f => readRequirements(f)).filter(r => r.anchors.length);
  if (!rows.length || !reqs.length) return undefined;
  const ok = reqs.filter(r => !matchAnchors(r, rows).missing.length).length;
  return { label, screens, covered: ok, total: reqs.length };
};
for (const s of ownSpec) coverGroups.push(cover(`Màn ${s}`, [s], specFilesOf(project, s).filter(f => f.endsWith('.md'))));
if (sharedScreens.length) coverGroups.push(cover('Spec chung của dự án', sharedScreens, sharedFiles));

// TC đã bỏ (cột Reason bắt đầu bằng "Old TC" / "TC cũ" / "Bỏ" / "Dropped") không tính vào báo cáo
const dropped = (r: TcRow) => /^(old tc|tc cũ|bỏ|dropped)\b/i.test((r['Reason'] ?? '').trim());

// Đơn vị của báo cáo: mỗi mục của goal (có file sprint; 1 mục có thể ứng nhiều sheet, sheet dùng chung được tính cho từng mục dùng nó) hoặc mỗi màn (chưa có file sprint)
type Unit = { id: string; label?: string; sheets: string[]; group?: Group; release?: boolean; ticket?: string };
const units: Unit[] = scope
  ? scope.items.map((i, n) => ({ id: `item-${n + 1}`, label: i.name, sheets: i.sheets.filter(sh => knownSheets.has(sh)), group: { level: 'Group' as const, name: i.group || 'Sprint scope' }, release: i.release, ticket: i.ticket }))
  : screenIds.map(id => ({ id, sheets: scopedSheets.filter(s => s.screen === id).map(s => s.sheet) }));

const screens = units.map(u => {
  const id = u.id;
  const sheets = u.sheets;
  const rows: TcRow[] = sheets.flatMap(s => readTcMd(tcMdPath(s, project))).filter(r => !dropped(r));
  const results = emptyCounts();
  rows.forEach(r => results[resultOf(r)]++);
  const ids = new Set(rows.map(r => r['TC ID']));
  const screenBugs = bugs.filter(b => ids.has(b.tc));
  const bugCodes = new Set(screenBugs.map(b => b.tc));
  const failedNoBug = rows.filter(r => resultOf(r) === 'Failed' && !bugCodes.has(r['TC ID'])).map(r => r['TC ID']);
  const closedBugs = screenBugs.filter(b => b.backlog && isClosed(statusOf[b.backlog]));
  // Chưa đóng = mọi bug không phải Closed, kể cả chưa rõ trạng thái (không có Backlog giả lập) và bug nháp chưa có mã Backlog (go-no-go-process.md mục 6)
  const openBugs = screenBugs.filter(b => !closedBugs.includes(b));
  const unknown = openBugs.filter(b => b.backlog && statusOf[b.backlog] === undefined).length;
  const draft = openBugs.filter(b => !b.backlog).length;
  const severities = openBugs.map(b => severityOf(b.file));
  const count = (s: Severity) => severities.filter(x => x === s).length;
  const executed = rows.length - results['Chưa chạy'] - results['Not Test'];
  const passRate = executed ? Math.round((results.Passed / executed) * 100) : null;
  const priorityOf = (r: TcRow) => (r['Priority'] ?? '').trim().toUpperCase();
  const notRun = (r: TcRow) => ['Chưa chạy', 'Not Test'].includes(resultOf(r));
  const { risk, reasons } = riskOf({
    executed,
    passRate,
    openHigh: count('High'),
    openMedium: count('Medium'),
    openLow: count('Low'),
    openUnrated: count('Chưa rõ'),
    failedP1: rows.filter(r => resultOf(r) === 'Failed' && priorityOf(r) === 'P1').map(r => r['TC ID']),
    failedNoBug,
    p1NotRun: rows.filter(r => priorityOf(r) === 'P1' && notRun(r)).map(r => r['TC ID']),
    manualUnconfirmed: rows.filter(r => /^MANUAL$/i.test(r['Auto/Manual'] ?? '') && notRun(r)).map(r => r['TC ID']),
  });
  const cov = coverGroups.find(c => c && c.screens.includes(id));
  // Done = đã chạy hết TC (không còn chưa chạy / Not Test / Pending / Blocked), không còn TC Failed, không còn bug High mở (docs/test-report-template.md mục 2)
  const done = rows.length > 0 && !results['Chưa chạy'] && !results['Not Test'] && !results.Pending && !results.Blocked && !results.Failed && !count('High');
  const status = done ? 'Done' : executed ? 'In progress' : 'Chưa bắt đầu';
  const openBugList = openBugs.map((b, i) => ({ tc: b.tc, key: b.backlog ?? 'no code', severity: severities[i], status: b.backlog ? (statusOf[b.backlog] ?? 'unknown') : 'draft', title: titleOf(b.file) }));
  return {
    screen: id,
    label: u.label,
    sheets,
    status,
    done,
    openBugList,
    failedTcs: rows.filter(r => resultOf(r) === 'Failed').map(r => {
      const bug = screenBugs.find(b => b.tc === r['TC ID']);
      return { id: r['TC ID'], priority: (r['Priority'] ?? '').trim(), objective: r['Objective'] ?? '', bug: bug?.backlog ?? (bug ? 'draft' : ''), bugStatus: bug?.backlog ? (statusOf[bug.backlog] ?? 'unknown') : '' };
    }),
    group: u.group ?? (groupOf[id] ? { level: groupOf[id].level, name: groupOf[id].name } : { level: 'Chưa phân nhóm' as const, name: 'Chưa phân nhóm' }),
    hierarchy: scope ? { epic: '', feature: '', story: '' } : groupOf[id]?.hierarchy ?? { epic: '', feature: '', story: '' },
    release: u.release ?? groupOf[id]?.release ?? true,
    ticket: u.ticket,
    total: rows.length,
    auto: rows.filter(r => /^AUTO$/i.test(r['Auto/Manual'] ?? '')).length,
    manual: rows.filter(r => /^MANUAL$/i.test(r['Auto/Manual'] ?? '')).length,
    autoNotRun: rows.filter(r => !/^MANUAL$/i.test(r['Auto/Manual'] ?? '') && notRun(r)).length,
    manualNotRun: rows.filter(r => /^MANUAL$/i.test(r['Auto/Manual'] ?? '') && notRun(r)).length,
    results,
    executed,
    risk,
    riskReasons: reasons,
    passRate,
    bugs: { open: openBugs.length, closed: closedBugs.length, openBySeverity: { High: count('High'), Medium: count('Medium'), Low: count('Low'), 'Chưa rõ': count('Chưa rõ') }, statusUnknown: unknown, draft, failedWithoutBug: failedNoBug },
    specCoverage: cov ? { label: cov.label, covered: cov.covered, total: cov.total } : null,
  };
});

// Gom theo nhóm (quy tắc rules/report-grouping.md)
const RISK_ORDER: Risk[] = ['Không có rủi ro', 'Thấp', 'Chưa có số liệu', 'Trung bình', 'Cao'];
const worse = (a: Risk, b: Risk) => (RISK_ORDER.indexOf(b) > RISK_ORDER.indexOf(a) ? b : a);
const groups = new Map<string, { level: Group['level']; name: string; screens: string[]; total: number; results: Record<Result, number>; openBugs: number; risk: Risk }>();
for (const s of screens) {
  const key = `${s.group.level}::${s.group.name}`;
  const g = groups.get(key) ?? { level: s.group.level, name: s.group.name, screens: [], total: 0, results: emptyCounts(), openBugs: 0, risk: 'Không có rủi ro' as Risk };
  g.screens.push(s.screen);
  g.total += s.total;
  add(g.results, s.results);
  g.openBugs += s.bugs.open;
  g.risk = worse(g.risk, s.risk);
  groups.set(key, g);
}

// Kết luận đề xuất cho cả đợt (docs/go-no-go-process.md mục 4). Chỉ là ĐỀ XUẤT: tester leader quyết định; màn chưa có số liệu không tính là đạt nên không cho ra Pass.
// Story không release trong sprint (cột Release) không tính là risk: chỉ xét màn thuộc story được release
const storyKey = (h: Hierarchy) => `${h.epic}\u0000${h.feature}\u0000${h.story}`;
const heldBack = new Set(screens.filter(s => !s.release && s.hierarchy.story).map(s => storyKey(s.hierarchy)));
for (const s of screens) if (s.hierarchy.story && heldBack.has(storyKey(s.hierarchy))) s.release = false;
const released = screens.filter(s => s.release);
const hasRisk = (r: Risk) => released.some(s => s.risk === r);
const proposal = hasRisk('Cao') ? 'Failed' : hasRisk('Trung bình') || hasRisk('Chưa có số liệu') ? 'Condition pass' : 'Pass';

const doneCount = released.filter(s => s.done).length;
// Tổng cả sprint: mỗi TC chỉ đếm một lần dù sheet dùng chung cho nhiều mục. Tiến độ (Goal progress) tính theo SỐ TC (chốt 30/10): TC đã có kết luận
// (Passed hoặc Failed) / tổng TC của các mục được release. Blocked / Pending / Not Test / chưa chạy chưa tính là hoàn thành.
const COMPLETED: Result[] = ['Passed', 'Failed'];
const liveRows = [...new Set(released.flatMap(s => s.sheets))].flatMap(sh => readTcMd(tcMdPath(sh, project))).filter(r => !dropped(r));
const totalResults = emptyCounts();
liveRows.forEach(r => totalResults[resultOf(r)]++);
const totalExecuted = liveRows.length - totalResults['Chưa chạy'] - totalResults['Not Test'];
const liveIds = new Set(liveRows.map(r => r['TC ID']));
const liveOpenBugs = bugs.filter(b => liveIds.has(b.tc) && !(b.backlog && isClosed(statusOf[b.backlog])));
const liveSev = (sv: Severity) => liveOpenBugs.filter(b => severityOf(b.file) === sv).length;
const totals = {
  total: liveRows.length,
  results: totalResults,
  executed: totalExecuted,
  passRate: totalExecuted ? Math.round((totalResults.Passed / totalExecuted) * 100) : null,
  auto: liveRows.filter(r => /^AUTO$/i.test(r['Auto/Manual'] ?? '')).length,
  manual: liveRows.filter(r => /^MANUAL$/i.test(r['Auto/Manual'] ?? '')).length,
  openBySeverity: { High: liveSev('High'), Medium: liveSev('Medium'), Low: liveSev('Low'), 'Chưa rõ': liveSev('Chưa rõ') },
};
// Số liệu từng sheet của các mục được release: dùng khi gộp nhiều sprint (mỗi sheet chỉ đếm một lần)
const sheetStats = Object.fromEntries([...new Set(released.flatMap(s => s.sheets))].map(sh => {
  const rows = readTcMd(tcMdPath(sh, project)).filter(r => !dropped(r));
  const results = emptyCounts();
  rows.forEach(r => results[resultOf(r)]++);
  return [sh, { total: rows.length, results, executed: rows.length - results['Chưa chạy'] - results['Not Test'], auto: rows.filter(r => /^AUTO$/i.test(r['Auto/Manual'] ?? '')).length, manual: rows.filter(r => /^MANUAL$/i.test(r['Auto/Manual'] ?? '')).length }];
}));
const completedTc = COMPLETED.reduce((n, r) => n + totalResults[r], 0);
const completion = { done: completedTc, total: liveRows.length, percent: liveRows.length ? Math.round((completedTc / liveRows.length) * 100) : 0, unit: 'TC' as const };
const lastRun = (() => {
  try { const r = JSON.parse(fs.readFileSync(path.join(dir, 'report', 'results.json'), 'utf-8')); return { runAt: r.runAt as string, report: r.report as string }; } catch { return null; }
})();
/** Goal: dòng `Goal: …` (có thể để trống) kèm các dòng gạch đầu dòng ngay sau đó; nhiều ý → nhiều dòng, nối bằng \n. Có file sprint thì lấy Goal ở đó */
const goal = scope?.goal ?? (() => {
  const f = path.join(dir, 'knowledge', 'report-groups.md');
  if (!fs.existsSync(f)) return null;
  const lines = fs.readFileSync(f, 'utf-8').split('\n');
  const at = lines.findIndex(l => /^Goal:/i.test(l));
  if (at < 0) return null;
  const parts = [lines[at].replace(/^Goal:\s*/i, '').trim()].filter(Boolean);
  for (const l of lines.slice(at + 1)) { const m = l.match(/^\s*[-*]\s+(.+)$/); if (!m) break; parts.push(m[1].trim()); }
  return parts.length ? parts.join('\n') : null;
})();
const sampleData = fs.existsSync(path.join(dir, 'knowledge', 'report-groups.md')) && /mẫu giả định/i.test(fs.readFileSync(path.join(dir, 'knowledge', 'report-groups.md'), 'utf-8'));

// Việc cần làm / kiểm trước khi gửi báo cáo (skill report đọc mục này; không chặn xuất file)
const checks: string[] = [];
if (scope && !scope.goal) checks.push('File phạm vi sprint chưa có dòng Goal: (Goal chỉ lấy từ file sprint khi đã có file)');
if (!sprint) checks.push('Chưa khai sprint: thêm dòng "Sprint: …" vào knowledge/report-groups.md (hoặc tester nói số sprint khi xuất report)');
if (!goal) checks.push('Chưa khai Goal: thêm dòng "Goal: …" vào knowledge/report-groups.md');
if (sampleData) checks.push('Goal và nhóm đang là bản mẫu giả định: thay bằng Goal và Epic / Feature / Story thật của sprint');
if (!scope && sprintLabel) checks.push(`Chưa có file phạm vi sprint (knowledge/sprints/*.md có dòng "Sprint: ${sprintLabel}"): báo cáo đang lấy mọi sheet của dự án`);
if (scope) {
  if (!scope.items.length) checks.push(`${scope.file}: mục "Phạm vi test" trống, báo cáo không có sheet nào`);
  const usedBy = new Map<string, string[]>();
  for (const it of scope.items) {
    if (!it.sheets.length) checks.push(`Phạm vi sprint: "${it.name}" chưa có sheet TC`);
    for (const sh of it.sheets) {
      if (!knownSheets.has(sh)) checks.push(`Phạm vi sprint: "${it.name}" ghi sheet "${sh}" không có trong config.json → tcSheet`);
      usedBy.set(sh, [...(usedBy.get(sh) ?? []), it.name]);
    }
  }
  for (const [sh, names] of usedBy) if (names.length > 1) checks.push(`Sheet "${sh}" dùng chung cho ${names.map(n => `"${n}"`).join(', ')}: TC của sheet được tính cho từng mục (số theo mục bị tính chồng; tổng cả sprint chỉ đếm sheet một lần)`);
}
// Kết quả đã đồng bộ từ Google Sheet cho sprint này chưa (npm run sheet-results ghi report/sheet-sync.json)
const sheetSync = (() => {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(dir, 'report', 'sheet-sync.json'), 'utf-8'));
    return sprintLabel && j.sprint && sprintKey(j.sprint) === sprintKey(sprintLabel) ? j : null;
  } catch { return null; }
})();
if (scope && sheetSync?.blocked?.length) checks.push(`Đồng bộ từ Google Sheet còn ${sheetSync.blocked.length} chỗ bị chặn (ngày của Round nhập nhằng hoặc thiếu): ${sheetSync.blocked.map((b: { sheet: string; why: string }) => `${b.sheet}: ${b.why}`).join('; ')}`);
if (scope && !sheetSync) checks.push('Kết quả manual đang lấy từ file TC trên máy, chưa đồng bộ với Google Sheet của sprint này (npm run pull-results <dự án>): số liệu có thể thấp hơn thực tế nếu TE chỉ cập nhật trên Sheet');
for (const s of screens) {
  const nm = s.label ?? s.screen;
  if (s.group.level === 'Chưa phân nhóm') checks.push(`${nm}: chưa có nhóm trong knowledge/report-groups.md`);
  if (s.total === 0 && !(scope && !s.sheets.length)) checks.push(`${nm}: không có TC nào`);
  if (s.autoNotRun) checks.push(`${nm}: ${s.autoNotRun} TC auto chưa có kết quả (chạy test rồi ghi kết quả vào file TC)`);
  if (s.manualNotRun) checks.push(`${nm}: ${s.manualNotRun} TC kiểm tay chưa có kết quả (tester điền vào file TC)`);
  if (s.bugs.failedWithoutBug.length) checks.push(`${nm}: TC Failed chưa có bug: ${s.bugs.failedWithoutBug.join(', ')}`);
  if (s.bugs.statusUnknown) checks.push(`${nm}: ${s.bugs.statusUnknown} bug không lấy được trạng thái từ Backlog (tính là chưa đóng)`);
  if (s.bugs.draft) checks.push(`${nm}: ${s.bugs.draft} bug nháp chưa có mã Backlog (tính là chưa đóng)`);
}

const storyNames = new Map<string, { name: string; ok: boolean; key: string }>();
for (const s of screens) { const nm = scope ? s.label : s.hierarchy.story; if (nm) storyNames.set(scope ? s.screen : storyKey(s.hierarchy), { name: nm, ok: s.release, key: scope ? (s.ticket ?? nm) : nm }); }
const releaseSummary = { unit: scope ? 'items' : 'stories', storiesTotal: storyNames.size, storiesReleased: [...storyNames.values()].filter(x => x.ok).length, released: [...storyNames.values()].filter(x => x.ok).map(x => x.name), notReleased: [...storyNames.values()].filter(x => !x.ok).map(x => x.name) };
const releaseItems = [...storyNames.values()].map(x => ({ key: x.key, name: x.name, ok: x.ok }));
// Từng mục của phạm vi sprint (mỗi mục có thể ứng nhiều sheet; sheet dùng chung được tính cho từng mục dùng nó)
const scopeItems = scope ? screens.map(s => ({ name: s.label, group: s.group.name, sheets: s.sheets, total: s.total, results: s.results, executed: s.executed, passRate: s.passRate, release: s.release, ticket: s.ticket })) : [];
const out = { project: name, sprint: sprintLabel, scope: scope ? { file: scope.file, items: scopeItems, devOnly: scope.devOnly } : null, sheetSync, checks, generatedAt: new Date().toISOString(), goal, lastRun, sampleData, completion, tasks: { done: doneCount, total: released.length }, totals, release: releaseSummary, releaseItems, sheetStats, proposal, groups: [...groups.values()], screens, specCoverage: coverGroups.filter(Boolean) };
fs.mkdirSync(path.join(dir, 'report'), { recursive: true });
const jsonOut = argValue('--json-out');
fs.writeFileSync(jsonOut ?? path.join(dir, 'report', 'summary.json'), JSON.stringify(out, null, 2) + '\n');

// In ra màn hình (ngắn)
const fmt = (c: Record<Result, number>) => RESULTS.filter(r => c[r]).map(r => `${r} ${c[r]}`).join(' · ') || '-';
console.log(`Dự án ${name} — số liệu tổng hợp (đọc từ TC .md, file bug, spec; ghi report/summary.json)\n`);
if (scope) {
  console.log(`Phạm vi ${sprintLabel}: ${scope.file} — ${scopeItems.length} mục, ${scopedSheets.length} sheet${scope.devOnly.length ? ` · ${scope.devOnly.length} mục chỉ dev (không vào báo cáo)` : ''}`);
  console.log(`Kết quả đồng bộ từ Google Sheet: ${sheetSync ? `đã đồng bộ ${String(sheetSync.at ?? '').slice(0, 16).replace('T', ' ')}` : 'chưa (đang dùng kết quả trong file TC trên máy)'}`);
  console.log('');
} else console.log(`Phạm vi: mọi sheet của dự án (chưa có file knowledge/sprints/ khớp ${sprintLabel ?? 'sprint'})\n`);
console.log(`Tiến độ: ${completion.percent}% (${completion.done}/${completion.total} TC đã có kết luận Passed / Failed)\n`);
console.log('Theo nhóm:');
for (const g of groups.values()) console.log(`  [${g.level}] ${g.name}: rủi ro ${g.risk} · ${g.screens.length} màn, ${g.total} TC — ${fmt(g.results)}${g.openBugs ? ` · bug chưa đóng ${g.openBugs}` : ''}`);
console.log(scope ? '\nTheo mục của goal:' : '\nTheo màn:');
for (const s of screens) {
  const b = s.bugs;
  console.log(`  ${s.label ?? s.screen}: rủi ro ${s.risk}${s.riskReasons.length ? ` — ${s.riskReasons.join(' · ')}` : ''}`);
  console.log(`     ${s.total} TC (AUTO ${s.auto} / MANUAL ${s.manual}) — ${fmt(s.results)}${s.passRate !== null ? ` · pass ${s.passRate}% trên ${s.executed} TC đã chạy` : ''}`);
  console.log(`     bug: mở ${b.open}${b.open ? ` (High ${b.openBySeverity.High} · Medium ${b.openBySeverity.Medium} · Low ${b.openBySeverity.Low}${b.openBySeverity['Chưa rõ'] ? ` · chưa rõ mức ${b.openBySeverity['Chưa rõ']}` : ''})` : ''} · đóng ${b.closed}${b.statusUnknown ? ` · không rõ trạng thái ${b.statusUnknown}` : ''}${b.draft ? ` · nháp ${b.draft}` : ''}${b.failedWithoutBug.length ? ` · TC Failed chưa có bug: ${b.failedWithoutBug.join(', ')}` : ''}`);
}
if (releaseSummary.storiesTotal) console.log(`\nRelease: ${releaseSummary.storiesReleased}/${releaseSummary.storiesTotal} story được release${releaseSummary.notReleased.length ? ` · không release: ${releaseSummary.notReleased.join('; ')} (không tính risk, tiến độ N/A)` : ''}`);
console.log(`\nKết luận đề xuất cho cả đợt: ${proposal} (tester leader quyết định; Condition pass cần ghi điều kiện, Failed cần ghi lý do)`);
const cv = out.specCoverage as NonNullable<Cover>[];
if (cv.length) { console.log('\nĐộ phủ spec (so chữ, chỉ để gợi ý):'); cv.forEach(c => console.log(`  ${c.label}: ${c.covered}/${c.total} yêu cầu đủ mốc trong TC`)); }
else console.log('\nĐộ phủ spec: chưa so được (thiếu spec hoặc spec không có mốc chữ).');
console.log(checks.length ? `\nCần kiểm trước khi gửi báo cáo (${checks.length}):\n${checks.map(c => `  - ${c}`).join('\n')}` : '\nCần kiểm trước khi gửi báo cáo: không có.');
const none = screens.filter(s => s.group.level === 'Chưa phân nhóm').map(s => s.screen);
if (none.length) console.log(`\n⚠️  Màn chưa có nhóm: ${none.join(', ')} (điền knowledge/report-groups.md)`);

if (process.argv.includes('--html')) {
  // Có sprint thì mỗi sprint một file (test-report-sprint-5.html) để không ghi đè báo cáo sprint trước
  const slug = sprintLabel ? '-' + sprintLabel.replace(/\(.*\)/, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '';
  const file = path.join(dir, 'report', `test-report${slug}.html`);
  fs.writeFileSync(file, renderHtml(out as never));
  console.log(`\nĐã ghi báo cáo HTML: ${path.relative(process.cwd(), file)}`);
}
