// Verify bug đã log (flow ⑪): npm run verify-bug <plan|result|comment> <dự án> [<mã issue>…]
//   plan    Bước 1 — CHỈ ĐỌC. Lấy TC Failed (kết quả hiện hành của Round auto), mã issue (cột Link Bugs, trống → file bug),
//           đọc trạng thái hiện tại + người đã chuyển issue sang "Ready For Testing" trên Backlog, so Expected TC .md với file bug.
//           Ghi report/verify-plan.json. Chỉ TC có issue đang ở trạng thái statusReadyToVerify mới vào danh sách verify.
//   result  Bước 3 — sau khi tester đã chạy lại các TC trong danh sách bằng `npm test` (bước 2): đọc report/results.json,
//           PASS → ghi "Passed" vào file kết quả; FAIL → giữ "Failed"; cả hai: cập nhật Auto Note và cột
//           "Auto test Result" trong TC .md; không verify được (Pre-Condition / mạng / phiên) → không đổi gì.
//           Ghi report verify + ảnh evidence vào bugs/<mã TC>/verify/ và soạn comment cho Backlog (chưa đưa lên Backlog).
//   comment Bước 5 — mở trang issue Backlog (Chrome), điền sẵn comment + ảnh + Status + Assignee.
//           Mặc định DỪNG để tester xem và TỰ BẤM Submit. Thêm --submit: công cụ tự bấm Submit — CHỈ sau khi tester đã trả lời OK trong chat
//           cho đúng issue + nội dung + trạng thái + assignee đã nêu, và AI đã ghi nhận bằng: npm run verify-bug approve <dự án> <mã issue>
//           (không có approve → --submit từ chối). Chặn gửi lặp: issue phải còn đúng trạng thái lúc lập kế hoạch, và mỗi kế hoạch chỉ gửi 1 lần.
//   approve Ghi nhận tester đã OK trong chat cho 1 issue (điều kiện của comment --submit). Chạy lại bước result sẽ xoá approve.
//           --preview: chạy ẩn, điền form, chụp ảnh report/verify-comment-preview.png rồi đóng (kiểm tra việc điền form; không Submit, không đổi gì trên Backlog).
//   dev-fixed <dự án> <mã …MOCK-n>  giả lập dev chuyển issue GIẢ sang statusReadyToVerify, giao lại tester.
//   Mã giả …MOCK-<n> (npm run bug -- --mock): plan / comment đọc / ghi Backlog giả (common/tc/backlog-mock.ts), KHÔNG mở Backlog thật.
// Ghi kết quả vào file kết quả (Round MỚI trong file TC, hoặc bản copy trong results/ — cách cũ); không sửa cột manual, script / data. Skill: .claude/skills/verify-bug/SKILL.md
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { attachChrome } from '../common/utils/chrome-attach';
import { loadProjectConfig, projectDir, tcMdPath, tcSheets, envName, useRunEnv, usesRounds } from '../project-config';
import { readTcMd, setTcMdCell } from '../common/tc/tc-md';
import { openNewRound, readResultRows, resultFile, writeNoteCell, writeResultCell } from '../common/tc/result-file';
import { changeMockIssue, isMockKey, mockFile, readMockIssue, testerName } from '../common/tc/backlog-mock';
import { roundHeaderText } from '../common/tc/round-header';
import { askTester } from '../common/tc/tester-name';
import { rejectUnknownFlags } from '../common/cli-flags';

const KEY_RE = /[A-Z][A-Z0-9_]*-\d+/;
const pad = (n: number) => String(n).padStart(2, '0');
const stampOf = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
const ANSI = /\u001b\[[0-9;]*m/g;

type PlanEntry = {
  screen: string;
  id: string;
  key: string;
  /** Trạng thái hiện tại trên Backlog */
  status: string;
  /** Người đã chuyển issue sang statusReadyToVerify gần nhất ('' = không xác định) */
  assignee: string;
  willVerify: boolean;
  /** Vì sao không verify (khi willVerify = false) */
  skip: string;
  bugFile: string;
  /** Sau bước result */
  outcome?: 'PASS' | 'FAIL' | 'KHÔNG VERIFY ĐƯỢC';
  outcomeNote?: string;
  comment?: string;
  evidence?: string[];
  newStatus?: string;
  reportFile?: string;
  /** Tester đã OK trong chat (lệnh approve) — bắt buộc cho comment --submit; xoá khi chạy lại bước result */
  approvedAt?: string;
  /** Đã gửi comment lên Backlog — chặn gửi lặp */
  submittedAt?: string;
  /** Giờ của lượt chạy lại dùng để verify (runAt trong report/results.json) — fill-result dựa vào đây để không đè kết quả verify bằng lượt cũ hơn */
  verifiedRunAt?: string;
  /** Những ô file test case đã cập nhật ở bước result */
  updated?: string[];
};
/** testEnv: môi trường của kế hoạch (dự án nhiều môi trường) — result / approve / comment dùng lại, lượt chạy lại phải cùng môi trường */
type Plan = { createdAt: string; copy: string; testEnv?: string; entries: PlanEntry[]; /** Round mới đã mở cho từng sheet ở bước result (dự án ghi vào Round) — chạy lại result dùng lại Round này */ verifyRounds?: Record<string, { title: string; result: string; link?: string; noteCol: string }> };

const planFile = () => path.join(projectDir(), 'report', 'verify-plan.json');
const loadPlan = (): Plan => {
  if (!fs.existsSync(planFile())) throw new Error('Chưa có kế hoạch verify → chạy: npm run verify-bug plan <dự án>');
  return JSON.parse(fs.readFileSync(planFile(), 'utf-8'));
};
const savePlan = (p: Plan) => fs.writeFileSync(planFile(), JSON.stringify(p, null, 2));

function backlogConfig() {
  const project = loadProjectConfig();
  const b = project.backlog;
  if (!b) throw new Error(`Chưa khai "backlog" trong projects/${process.env.PROJECT}/config.json`);
  const missing = (['statusReadyToVerify', 'statusVerified', 'statusReopen'] as const).filter(k => !b[k]);
  if (missing.length) throw new Error(`Chưa khai backlog.${missing.join(' / backlog.')} trong projects/${process.env.PROJECT}/config.json (đúng chữ trong dropdown Status của Backlog)`);
  const session = path.join(projectDir(), '.auth', 'backlog.json');
  /** Chỉ cần khi mở Backlog thật (mã giả MOCK không cần) */
  const needSession = () => { if (!fs.existsSync(session)) throw new Error('Chưa đăng nhập Backlog → npm run backlog login'); };
  return { project, b: b as Required<NonNullable<typeof b>>, session, needSession, origin: new URL(b.url).origin };
}

// ───────── file bug (cùng định dạng với scripts/bug.ts; bug.ts chạy ngay khi import nên chỉ chép phần đọc) ─────────
type BugFile = { file: string; tc: string; screen: string; backlog: string; expected: string[] };
function listBugFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? listBugFiles(path.join(dir, e.name)) : /_Bug\d+_.*\.md$/.test(e.name) ? [path.join(dir, e.name)] : []));
}
function readBugFile(file: string): BugFile {
  const m = fs.readFileSync(file, 'utf-8').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const head = m ? Object.fromEntries(m[1].split('\n').map(l => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map(x => [x![1], x![2].trim()])) : {};
  const exp = m?.[2].match(/Expected Result:\*\*\s*\n([\s\S]*?)(?=\n\*\*|\n###|$)/)?.[1] ?? '';
  return { file, tc: head.tc ?? '', screen: head.screen ?? '', backlog: head.backlog ?? '', expected: exp.split('\n').map(l => l.replace(/^[-*\d.\s]+/, '').trim()).filter(Boolean) };
}

// ───────── đọc issue trên Backlog (chỉ đọc) ─────────
type Comment = { id: string; who: string; time: string; statusChanges: string[] };
type Issue = { status: string; comments: Comment[]; changedToBy?: { who: string; time: string } };

async function openIssue(page: Page, origin: string, key: string) {
  await page.goto(`${origin}/view/${key}`);
  if (!page.url().includes(`/view/${key}`)) throw new Error('Phiên Backlog hết hạn hoặc không vào được issue → npm run backlog login');
  await page.getByText(key).first().waitFor({ timeout: 30_000 });
  for (let i = 0; i < 8; i++) {
    const more = page.getByText(/Load \d+ more comments?/);
    if (!(await more.count())) break;
    await more.first().click();
    await page.waitForTimeout(1500);
  }
  await page.waitForTimeout(1000);
}

async function readIssue(page: Page, origin: string, key: string, readyStatus: string): Promise<Issue> {
  await openIssue(page, origin, key);
  const comments: Comment[] = await page.evaluate(String.raw`(() => Array.prototype.map.call(document.querySelectorAll('li.comment-item'), function (li) {
    var who = li.querySelector('.user-icon-set__name');
    var t = li.querySelector('.user-icon-set__sub-line-anchor');
    var st = Array.prototype.filter.call(li.querySelectorAll('li.comment-changelog__item'), function (x) {
      var l = x.querySelector('.comment-changelog__label');
      return l && l.innerText.trim() === 'Status';
    }).map(function (x) { return x.innerText.replace(/\s+/g, ' ').replace(/^Status:?\s*/, '').trim(); });
    return { id: li.id, who: who ? who.innerText.trim() : '', time: t ? t.innerText.trim() : '', statusChanges: st };
  }))()`);
  // Trạng thái hiện tại: nhãn trạng thái ở đầu trang (chữ ngắn, class chứa "status")
  const badge: string = await page.evaluate(String.raw`(() => {
    var els = Array.prototype.slice.call(document.querySelectorAll('[class*="status"]'));
    for (var i = 0; i < els.length; i++) { var t = els[i].innerText.replace(/\s+/g, ' ').trim(); if (t && t.length <= 30 && !/^Status/.test(t) && !/Set to/.test(t)) return t; }
    return '';
  })()`);
  // Người chuyển issue sang readyStatus gần nhất: comment mới nhất có dòng "Status: <cũ><mới>" kết thúc bằng readyStatus
  const changed = [...comments].reverse().find(c => c.statusChanges.some(s => s.endsWith(readyStatus)));
  return { status: badge, comments, changedToBy: changed ? { who: changed.who, time: changed.time } : undefined };
}

// ───────── Bước 1: plan ─────────
function gitDirty(paths: string[]): string[] {
  const out = spawnSync('git', ['status', '--porcelain', '--', ...paths], { encoding: 'utf-8' }).stdout ?? '';
  return out.split('\n').map(l => l.trim()).filter(Boolean);
}
const words = (s: string) => new Set((s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter(w => !['that', 'with', 'when', 'this', 'from', 'field', 'into'].includes(w)));

async function plan(only: string[]) {
  // Xem có TC Failed trước, rồi mới cần Backlog: dự án không dùng Backlog (khối backlog để trống) hay không có gì để verify thì không báo lỗi (30/10)
  const project = loadProjectConfig();
  const copy = resultFile(project);
  if (!copy) throw new Error('Chưa có bản copy kết quả (projects/<dự án>/results/) → chạy run-test rồi: npm run fill-result <dự án>');
  const rows = await readResultRows(copy, project);
  const failed = rows.filter(r => r.status === 'Failed');
  const bugs = listBugFiles(path.join(projectDir(), 'bugs')).map(readBugFile);
  const entries: PlanEntry[] = [];
  const notes: string[] = [];

  console.log(`\nBản kết quả: ${path.relative(process.cwd(), copy)}`);
  console.log(`Kết quả auto: ${['Passed', 'Failed', 'Blocked', 'Pending', 'Not Test'].map(s => `${s} ${rows.filter(r => r.status === s).length}`).join(' · ')}`);
  if (!failed.length) {
    console.log('\nKhông có TC nào "Failed" trong bản kết quả → không có gì để verify.');
    console.log('Nếu TC lẽ ra phải Failed (bug chưa fix): chạy lại cả màn (npm test <dự án> <màn>) rồi npm run fill-result <dự án>.');
    savePlan({ createdAt: new Date().toISOString(), copy, testEnv: process.env.TEST_ENV, entries: [] });
    return;
  }
  if (!project.backlog) {
    console.log(`\nDự án không dùng Backlog (khối "backlog" trong projects/${process.env.PROJECT}/config.json để trống) → không có issue để verify, bỏ qua bước verify bug.`);
    console.log(`TC Failed: ${failed.map(r => r.id).join(', ')} — xem lại theo phân loại của lượt chạy (report/classification.json).`);
    savePlan({ createdAt: new Date().toISOString(), copy, testEnv: process.env.TEST_ENV, entries: [] });
    return;
  }
  const { b, session, needSession, origin } = backlogConfig();

  // Backlog thật chỉ mở khi có mã thật (mã giả MOCK đọc file backlog-mock.json)
  let browser: Browser | undefined;
  let page: Page | undefined;
  const backlogPage = async () => {
    if (!page) {
      needSession();
      browser = await chromium.launch({ channel: 'chrome' });
      page = await (await browser.newContext({ storageState: session, viewport: { width: 1300, height: 1100 } })).newPage();
    }
    return page;
  };
  try {
    for (const r of failed) {
      const bug = bugs.find(x => x.tc === r.id && (!x.screen || x.screen === r.sheet));
      const key = r.linkBugs.match(KEY_RE)?.[0] ?? bug?.backlog.match(KEY_RE)?.[0] ?? '';
      const entry: PlanEntry = { screen: r.sheet, id: r.id, key, status: '', assignee: '', willVerify: false, skip: '', bugFile: bug ? path.relative(projectDir(), bug.file) : '' };
      entries.push(entry);
      if (!key) { entry.skip = 'TC Failed chưa có issue (cột Link Bugs trống, không có file bug có backlog:)'; continue; }
      if (only.length && !only.includes(key)) { entry.skip = 'không nằm trong danh sách mã issue được chọn'; continue; }
      if (!r.linkBugs.match(KEY_RE)) {
        if (usesRounds(project) && !r.linkCol) notes.push(`${r.id}: Round của TC không có cột Link Bugs → không ghi ${key} vào Excel (lấy từ file bug).`);
        else {
          await writeResultCell(copy, project, r.sheet, r.row, 'linkBugs', key, r.linkCol ? { col: r.linkCol } : undefined);
          notes.push(`Đã ghi ${key} vào cột Link Bugs dòng ${r.row} (${r.id}) của ${usesRounds(project) ? 'file TC (Round chứa kết quả Failed)' : 'bản copy kết quả'} (lấy từ file bug).`);
        }
      }
      const issue = isMockKey(key) ? readMockIssue(key, b.statusReadyToVerify) : await readIssue(await backlogPage(), origin, key, b.statusReadyToVerify);
      if (isMockKey(key)) notes.push(`${key}: [GIẢ LẬP] đọc từ ${path.relative(process.cwd(), mockFile())} — assignee hiện tại: ${readMockIssue(key, b.statusReadyToVerify).assignee || '(chưa giao)'}`);
      entry.status = issue.status;
      entry.assignee = issue.changedToBy?.who ?? '';
      if (!issue.status) { entry.skip = 'không đọc được trạng thái issue trên Backlog'; continue; }
      if (issue.status !== b.statusReadyToVerify) { entry.skip = `issue đang "${issue.status}", chưa phải "${b.statusReadyToVerify}" (dev chưa báo fix xong)`; continue; }
      if (!entry.assignee) notes.push(`${key}: không xác định được người chuyển issue sang "${b.statusReadyToVerify}" → khi comment sẽ KHÔNG đổi assignee.`);
      entry.willVerify = true;

      // 1.4 So Expected của TC .md với Expected trong file bug
      const sheetMd = readTcMd(tcMdPath(r.sheet, project)).find(x => x['TC ID'] === r.id);
      const tcExpected = (sheetMd?.['Expected'] ?? '').split(/<br\s*\/?>/i).map(s => s.trim()).filter(Boolean);
      console.log(`\n── ${r.id} · ${key} · Expected của TC .md và của file bug (đọc đối chiếu bằng mắt):`);
      console.log(`   TC .md : ${tcExpected.join(' ⏎ ') || '(không đọc được)'}`);
      console.log(`   file bug: ${bug?.expected.join(' ⏎ ') || '(không đọc được)'}`);
      if (bug && sheetMd) {
        const a = words(bug.expected.join(' '));
        const bset = words(tcExpected.join(' '));
        const overlap = a.size ? [...a].filter(w => bset.has(w)).length / a.size : 1;
        if (overlap < 0.5) notes.push(`⚠️ ${r.id}: Expected của TC .md và file bug ít từ chung (${Math.round(overlap * 100)}%) → có thể đã lệch (PASS giả / FAIL giả). Tester đọc 2 dòng trên rồi quyết.`);
      }
    }
  } finally {
    await browser?.close();
  }

  const dirty = gitDirty([path.join('projects', process.env.PROJECT!, 'testcases'), path.join('projects', process.env.PROJECT!, 'tests')]);
  if (dirty.length) notes.push(`⚠️ TC .md / script có thay đổi CHƯA commit (kết quả verify phụ thuộc bản chưa commit — người khác pull sẽ không thấy):\n     ${dirty.join('\n     ')}`);

  savePlan({ createdAt: new Date().toISOString(), copy, testEnv: process.env.TEST_ENV, entries });
  console.log('\n| TC | Issue | Trạng thái Backlog | Người chuyển sang ' + b.statusReadyToVerify + ' | Sẽ verify? |\n|---|---|---|---|---|');
  entries.forEach(e => console.log(`| ${e.id} | ${e.key || '—'} | ${e.status || '—'} | ${e.assignee || '—'} | ${e.willVerify ? '✅ có' : `❌ bỏ qua: ${e.skip}`} |`));
  notes.forEach(n => console.log(`\n${n}`));
  console.log(`\nĐã ghi ${path.relative(process.cwd(), planFile())}. Tester OK → chạy lại TC được verify (npm test …), rồi: npm run verify-bug result ${process.env.PROJECT}`);
}

// ───────── Bước 3: result ─────────
/** Các bước "Expected: …" bị lỗi của 1 TC trong report/report.json (lượt chạy vừa rồi) — để comment Backlog nêu đúng Expected nào không đạt */
function failedExpected(id: string): string[] {
  const file = path.join(projectDir(), 'report', 'report.json');
  if (!fs.existsSync(file)) return [];
  const out: string[] = [];
  const steps = (list: any[]) => list.forEach(st => {
    if (st.error && /^Expected:/.test(st.title)) out.push(String(st.title).replace(/^Expected:\s*/, ''));
    steps(st.steps ?? []);
  });
  const walk = (suite: any) => {
    (suite.specs ?? []).filter((sp: any) => String(sp.title).startsWith(`${id} `)).forEach((sp: any) =>
      sp.tests.forEach((t: any) => t.results.forEach((r: any) => steps(r.steps ?? []))));
    (suite.suites ?? []).forEach(walk);
  };
  (JSON.parse(fs.readFileSync(file, 'utf-8')).suites ?? []).forEach(walk);
  return [...new Set(out)];
}

import { countRuns, MIN_RUNS } from '../common/tc/run-stats';

const NOT_VERIFIABLE = /Pre-Condition|đăng nhập|hết hạn|net::|Not Accessible|Target page, context or browser has been closed|Test timeout|setting up/i;

/** Đếm các lần chạy của 1 TC trong report/report.json (luật retest: cần ≥ MIN_RUNS lần độc lập, các lần khớp nhau) */
const runStats = (id: string) => countRuns(path.join(projectDir(), 'report', 'report.json'), id, NOT_VERIFIABLE);

async function result() {
  const { project, b } = backlogConfig();
  const p = loadPlan();
  const todo = p.entries.filter(e => e.willVerify);
  if (!todo.length) throw new Error('Kế hoạch không có TC nào để verify (xem npm run verify-bug plan)');
  const resFile = path.join(projectDir(), 'report', 'results.json');
  if (!fs.existsSync(resFile)) throw new Error('Chưa có report/results.json → chạy lại các TC được verify bằng npm test trước');
  const res: { runAt: string; env: string; report: string; rows: { screen: string; id: string; status: string; reason: string; evidence?: string[]; expected?: string[]; error?: string }[] } = JSON.parse(fs.readFileSync(resFile, 'utf-8'));
  const runEnv = (res as { testEnv?: string }).testEnv;
  if (p.testEnv && runEnv && runEnv !== p.testEnv) throw new Error(`Kế hoạch verify ở môi trường ${p.testEnv.toUpperCase()} nhưng lượt chạy gần nhất ở ${runEnv.toUpperCase()} → chạy lại các TC trên ${p.testEnv.toUpperCase()}: TEST_ENV=${p.testEnv} npm test …`);
  if (new Date(res.runAt) < new Date(p.createdAt)) throw new Error(`Lượt chạy trong results.json (${res.runAt}) cũ hơn kế hoạch verify (${p.createdAt}) → chạy lại các TC được verify rồi thử lại`);
  const copy = p.copy;
  const rows = await readResultRows(copy, project);
  const now = new Date();
  const sameId = (id: string) => p.entries.filter(e => e.id === id).length > 1;

  for (const e of todo) {
    const r = res.rows.find(x => x.id === e.id && x.screen === e.screen);
    if (!r || r.status === 'Not Test') { e.outcome = 'KHÔNG VERIFY ĐƯỢC'; e.outcomeNote = 'TC không có trong lượt chạy vừa rồi (Not Test)'; continue; }
    const err = (r.error ?? '').replace(ANSI, '');
    const notMet = failedExpected(e.id);
    e.approvedAt = undefined;
    e.submittedAt = undefined;
    // Luật retest: kết luận chỉ khi có ≥ 2 lần chạy độc lập (--repeat-each=2) và các lần khớp nhau; --single = tester chủ động chấp nhận 1 lần
    if (!process.argv.includes('--single')) {
      const n = runStats(e.id);
      const total = n.pass + n.expFail + n.other;
      const unsure = total < MIN_RUNS ? `mới có ${total} lần chạy độc lập, cần ≥ ${MIN_RUNS} (chạy lại kèm --repeat-each=${MIN_RUNS}, hoặc --single nếu tester chấp nhận 1 lần)`
        : n.pass > 0 && n.pass < total ? `chập chờn: pass ${n.pass}/${total} lần → chưa phải đã sửa, cũng chưa kết luận còn lỗi`
        : n.pass === 0 && n.expFail < total ? `${total - n.expFail}/${total} lần fail không phải ở bước Expected (Pre-Condition / môi trường / phiên) → không kết luận` : '';
      if (unsure) { e.outcome = 'KHÔNG VERIFY ĐƯỢC'; e.outcomeNote = unsure; continue; }
    }
    if (r.status === 'Passed') { e.outcome = 'PASS'; e.newStatus = b.statusVerified; }
    // FAIL (bug còn tồn tại) chỉ khi lỗi nằm ở bước "Expected: …" và không phải lỗi môi trường / phiên / Pre-Condition
    else if (r.status === 'Failed' && notMet.length && !NOT_VERIFIABLE.test(err)) { e.outcome = 'FAIL'; e.newStatus = b.statusReopen; }
    else {
      e.outcome = 'KHÔNG VERIFY ĐƯỢC';
      e.outcomeNote = r.status === 'Failed' && !notMet.length ? `Failed nhưng lỗi không nằm ở bước Expected (Pre-Condition / thao tác / locator?): ${err.split('\n').find(l => l.trim()) ?? r.reason}` : `${r.status}: ${err.split('\n').find(l => l.trim()) ?? r.reason}`;
      continue;
    }

    // Evidence: copy ảnh của lượt chạy (cả PASS và FAIL) vào bugs/<mã TC>/verify/evidence/
    const dir = path.join(projectDir(), 'bugs', ...(sameId(e.id) ? [e.screen.replace(/[^\w　-鿿-]+/g, '_')] : []), e.id, 'verify');
    fs.mkdirSync(path.join(dir, 'evidence'), { recursive: true });
    e.evidence = (r.evidence ?? []).filter(f => fs.existsSync(path.join(projectDir(), f))).map(f => {
      const dest = path.join(dir, 'evidence', `${stampOf(now)}_${e.outcome}_${path.basename(f)}`);
      fs.copyFileSync(path.join(projectDir(), f), dest);
      return dest;
    });
    // Mẫu comment của team (tiếng Anh, gạch đầu dòng "- "): PASS → Actual = các Expected vừa đạt; FAIL → Actual = giá trị Received của lỗi
    // (không có → nêu Expected không đạt, xem ảnh). Ảnh được đính vào comment ở bước comment; dòng EVD ghi tên file ảnh.
    const env = (res.env || envName(project.baseURL)).toUpperCase();
    const evd = e.evidence.map(f => path.basename(f)).join(', ') || '(no screenshot)';
    const received = err.match(/Received(?: string| value)?:\s*(.+)/)?.[1]?.trim();
    e.comment = (e.outcome === 'PASS'
      ? [`- Verify OK on ${env} environment`, `- Actual result: ${(r.expected ?? []).join(' / ') || '(see EVD)'}`, `- EVD: ${evd}`]
      : [
          `- This ticket is still reproducible on ${env} environment`,
          `- Actual result: ${received ?? `The following is not met: ${notMet.join(' / ')} (see EVD)`}`,
          `- Expected result: ${notMet.join(' / ')}`,
          `- EVD: ${evd}`,
        ]
    ).join('\n');
    e.reportFile = path.join(dir, `${stampOf(now)}.md`);

    // Cập nhật file test case (chỉ PASS / FAIL — "không verify được" không đổi gì):
    //  1) Bản copy Excel kết quả: PASS → ô kết quả Failed → Passed; FAIL giữ Failed. Cả hai: ghi lại Auto Note (tiếng Anh, có nhãn) thay cho ghi chú cũ
    //     (vd. "[Unclear] Not analyzed yet") để dòng không mang ghi chú sai với kết quả mới.
    //  2) File TC .md: cột "Auto test Result" của TC = Passed / Failed (chỉ sửa đúng 1 ô).
    const note = e.outcome === 'PASS'
      ? '[Verified] Fixed - TC passed on re-run'
      : '[Bug?] Still reproducible after fix'; // mã issue ở cột Link Bugs, ngày chạy ở cột Date (tester chốt 14/10)
    const row = rows.find(x => x.id === e.id && x.sheet === e.screen);
    const done: string[] = [];
    if (!row) e.outcomeNote = `${e.outcome} nhưng không thấy dòng TC trong bản copy → chưa ghi Excel`;
    else if (usesRounds(project)) {
      // Ghi vào Round: kết quả verify sang Round MỚI của sheet (không đè Round cũ); mọi TC verify cùng sheet dùng chung 1 Round trong 1 kế hoạch
      p.verifyRounds ??= {};
      await askTester(); // ô 試験者 của Round: hỏi tester (hoặc --tester / TESTER_NAME)
      const hdr = roundHeaderText(`${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`);
      const vr = (p.verifyRounds[e.screen] ??= await openNewRound(copy, project, e.screen, hdr));
      await writeResultCell(copy, project, e.screen, row.row, 'result', e.outcome === 'PASS' ? 'Passed' : 'Failed', { col: vr.result });
      done.push(`Excel: ${vr.title} (cột ${vr.result}) = ${e.outcome === 'PASS' ? 'Passed' : 'Failed'}`);
      if (e.outcome === 'FAIL' && vr.link) { await writeResultCell(copy, project, e.screen, row.row, 'linkBugs', e.key, { col: vr.link }); done.push('Excel: Link Bugs'); }
      await writeNoteCell(copy, e.screen, vr.noteCol, row.row, note);
      done.push('Excel: Note');
    } else {
      if (e.outcome === 'PASS') { await writeResultCell(copy, project, e.screen, row.row, 'result', 'Passed'); done.push('Excel: ô kết quả Failed → Passed'); }
      if (project.columnMap.autoNote) { await writeResultCell(copy, project, e.screen, row.row, 'autoNote', note); done.push('Excel: Auto Note'); }
      if (project.columnMap.autoDate) { await writeResultCell(copy, project, e.screen, row.row, 'autoDate', `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`); done.push('Excel: ngày chạy'); }
    }
    if (setTcMdCell(tcMdPath(e.screen, project), e.id, 'Auto test Result', e.outcome === 'PASS' ? 'Passed' : 'Failed')) done.push(`TC .md: Auto test Result = ${e.outcome === 'PASS' ? 'Passed' : 'Failed'}`);
    else e.outcomeNote = `${e.outcomeNote ? `${e.outcomeNote}; ` : ''}không ghi được cột "Auto test Result" của ${e.id} trong TC .md`;
    e.verifiedRunAt = res.runAt;
    e.updated = done;
    fs.writeFileSync(e.reportFile, [
      `# Verify ${e.id} — ${e.key} — ${e.outcome}`, '',
      `- Lượt chạy: ${res.runAt} (${res.env}) · report ${res.report}`,
      `- Trạng thái Backlog trước: ${e.status} · assignee sẽ trả về: ${e.assignee || '(không xác định — không đổi)'}`,
      `- Bản kết quả: ${path.relative(process.cwd(), copy)}${e.outcome === 'PASS' ? ' (đã đổi Failed → Passed)' : ' (giữ Failed)'}`,
      `- Đã cập nhật file test case: ${(e.updated ?? []).join(' · ') || '(không)'}`,
      `- Trạng thái đề xuất: ${e.status} → ${e.newStatus}`, '',
      '## Comment soạn cho Backlog', '', e.comment, '',
      '## Evidence', '', ...(e.evidence.length ? e.evidence.map(f => `- ${path.relative(projectDir(), f)}`) : ['- (không có ảnh)']), '',
    ].join('\n'));
  }
  savePlan(p);

  console.log(`\nKết quả verify (lượt chạy ${res.runAt}, report ${res.report}):`);
  console.log('| TC | Issue | Kết quả | Trạng thái đề xuất | Assignee | Ghi chú |\n|---|---|---|---|---|---|');
  todo.forEach(e => console.log(`| ${e.id} | ${e.key} | ${e.outcome} | ${e.newStatus ? `${e.status} → ${e.newStatus}` : 'không đổi'} | ${e.assignee || 'không đổi'} | ${e.outcomeNote ?? ''} |`));
  todo.filter(e => e.comment).forEach(e => console.log(`\nComment cho ${e.key}:\n${e.comment}\nẢnh: ${(e.evidence ?? []).map(f => path.relative(process.cwd(), f)).join(', ') || '—'}\nReport: ${path.relative(process.cwd(), e.reportFile!)}`));
  console.log('\nTester xem bảng trên. OK → npm run verify-bug comment ' + process.env.PROJECT + ' <mã issue> [-- --submit] (điền form Backlog; thêm --submit chỉ khi tester đã OK trong chat).');
}

// ───────── Bước 5: comment (điền form, KHÔNG bấm Submit) ─────────
async function comment(key: string, preview: boolean, autoSubmit: boolean) {
  const { b, session, needSession, origin } = backlogConfig();
  const p = loadPlan();
  const e = p.entries.find(x => x.key === key);
  if (!e || !e.willVerify) throw new Error(`${key} không nằm trong danh sách verify của kế hoạch`);
  if (!e.outcome || e.outcome === 'KHÔNG VERIFY ĐƯỢC' || !e.comment || !e.newStatus) throw new Error(`${key}: chưa có kết quả PASS / FAIL hợp lệ (${e.outcome ?? 'chưa chạy bước result'}) → không comment`);
  if (e.submittedAt) throw new Error(`${key}: kế hoạch này đã gửi comment lúc ${e.submittedAt} → không gửi lặp (muốn verify lại: npm run verify-bug plan … rồi làm lại từ đầu)`);
  if (autoSubmit && !preview && !e.approvedAt) throw new Error(`${key}: chưa có xác nhận của tester → --submit bị từ chối. Tester OK trong chat rồi chạy: npm run verify-bug approve ${process.env.PROJECT} ${key}`);

  if (isMockKey(key)) return mockComment(e, p, b.statusReadyToVerify, preview);
  needSession();
  // Chế độ xem (preview) chạy ngầm như cũ; chế độ gửi comment thì mở tab trong Chrome đang chạy (common/utils/chrome-attach.ts)
  let context: BrowserContext;
  let browser: { close: () => Promise<unknown> };
  if (preview) {
    const b = await chromium.launch({ channel: 'chrome', headless: true });
    browser = b;
    context = await b.newContext({ storageState: session, viewport: { width: 1300, height: 1200 } });
  } else {
    const a = await attachChrome(session);
    browser = { close: a.close };
    context = a.context;
  }
  const page = await context.newPage();
  const notes: string[] = [];
  // Issue phải còn đúng trạng thái lúc lập kế hoạch (vd. chưa ai đổi / chưa comment verify) — không thì dừng, không đổi gì
  const current = await readIssue(page, origin, key, b.statusReadyToVerify);
  if (current.status !== e.status) {
    await browser.close().catch(() => {});
    throw new Error(`${key}: trên Backlog đang là "${current.status}", kế hoạch lập khi issue ở "${e.status}" → dừng (có thể đã có người xử lý / đã gửi rồi). Lập lại kế hoạch: npm run verify-bug plan ${process.env.PROJECT}`);
  }
  const before = await page.locator('li.comment-item').count();
  await page.getByText('Change Status', { exact: true }).first().click();
  const boxEl = await page.getByPlaceholder(/Write a comment/).elementHandle();
  if (!boxEl) throw new Error('Không thấy ô comment của issue');
  let imageTags = '';
  // Đính ảnh: nút kẹp giấy "Attach file" → hộp thoại → "Select File(s)..." → chọn cả nhóm ảnh một lần (ô <input type=file> có sẵn là bộ đính cũ, bị ẩn, chỉ nhận 1 file)
  if (e.evidence?.length) {
    // Đính ảnh TRƯỚC khi điền comment: Backlog tự chèn thẻ ảnh ![image][…] vào ô comment (đang trống) → đọc các thẻ đó ra, điền comment xong nối vào cuối (không cắt ngang câu comment)
    await page.getByRole('button', { name: 'Attach file' }).first().click();
    const chooser = page.waitForEvent('filechooser', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Select File(s)...' }).click();
    await (await chooser).setFiles(e.evidence);
    for (const f of e.evidence) {
      const shown = await page.getByText(path.basename(f)).first().waitFor({ timeout: 30_000 }).then(() => true, () => false);
      if (!shown) notes.push(`⚠️ Chưa thấy ảnh ${path.basename(f)} được đính → bạn đính tay`);
    }
    // Chờ ảnh tải xong (thanh tiến trình biến mất), rồi đóng hộp thoại đính file để thấy lại form comment (ảnh vẫn được giữ — huy hiệu số trên biểu tượng kẹp giấy)
    await page.waitForFunction(() => !document.querySelector('[class*="upload"] progress, [class*="progress"][role="progressbar"]'), undefined, { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await page.locator('button.modal__close').last().click({ timeout: 5000 }).catch(() => {});
    imageTags = (await boxEl.innerText()).trim();
  }
  await boxEl.fill(imageTags ? `${e.comment}\n\n${imageTags}` : e.comment);
  // Status: dropdown tự làm của Backlog → bấm ô, chọn đúng chữ
  const statusBox = page.getByText('Status', { exact: true }).locator('xpath=ancestor::*[.//*[@role="combobox"]][1]').getByRole('combobox').first();
  await statusBox.click();
  await page.getByText(e.newStatus, { exact: true }).last().click().catch(() => {});
  if (!(await statusBox.innerText().catch(() => '')).includes(e.newStatus)) notes.push(`⚠️ Chưa chọn được Status = ${e.newStatus} (có trong danh sách Status của project không?) → bạn chọn tay`);
  // Assignee: trả về người đã chuyển issue sang Ready For Testing
  if (e.assignee) {
    const cur = page.getByRole('combobox').filter({ hasText: e.assignee });
    if (!(await cur.count())) {
      const assigneeBox = page.getByText('Assignee', { exact: true }).locator('xpath=ancestor::*[.//*[@role="combobox"]][1]').getByRole('combobox').first();
      await assigneeBox.click().catch(() => {});
      await page.getByText(e.assignee, { exact: true }).last().click().catch(() => {});
      if (!(await assigneeBox.innerText().catch(() => '')).includes(e.assignee)) notes.push(`⚠️ Chưa chọn được Assignee = ${e.assignee} → bạn chọn tay (hoặc để nguyên)`);
    }
  } else notes.push('⚠️ Không xác định được người chuyển issue sang Ready For Testing → Assignee giữ nguyên, bạn tự chọn nếu cần');

  console.log(`\nĐã điền sẵn comment cho ${key} (${e.outcome}): Status ${e.status} → ${e.newStatus}, Assignee ${e.assignee || '(giữ nguyên)'}, ảnh ${e.evidence?.length ?? 0}.`);
  notes.forEach(n => console.log(n));
  if (preview) {
    const shot = path.join(projectDir(), 'report', 'verify-comment-preview.png');
    await page.screenshot({ path: shot });
    await browser.close();
    console.log(`(--preview) Đã chụp form đã điền: ${path.relative(process.cwd(), shot)} — không Submit, không đổi gì trên Backlog.`);
    return;
  }
  if (autoSubmit) {
    // Tester đã OK trong chat → công cụ bấm Submit (nút "Submit" của form comment)
    await page.getByRole('button', { name: /^(Add comment|Submit)$/ }).last().click();
    console.log('Đã bấm Submit (tester đã OK trong chat).');
  } else console.log('→ Xem trên Chrome, sửa nếu cần, TỰ BẤM "Submit". Không muốn gửi → đóng cửa sổ Chrome. (Chờ tối đa 30 phút)');
  const submitted = await page
    .waitForFunction(n => document.querySelectorAll('li.comment-item').length > n, before, { timeout: 30 * 60_000, polling: 1000 })
    .then(() => true, () => false);
  if (!submitted) { await browser.close().catch(() => {}); console.log('Không có comment mới (đã đóng hoặc hết giờ chờ) — không đổi gì trên Backlog.'); return; }

  e.submittedAt = new Date().toISOString();
  savePlan(p);
  // Đọc lại issue: kiểm trạng thái, assignee, comment đã lên đúng
  await page.waitForTimeout(2000);
  const after = await readIssue(page, origin, key, e.newStatus);
  const lastText = await page.locator('li.comment-item').last().innerText().catch(() => '');
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  // Hàng "Assignee" của trang issue: nhãn nằm lồng vài tầng → thử tăng dần tầng cha tới khi thấy chữ có tên
  let assigneeNow = '';
  for (let up = 1; up <= 4 && !assigneeNow; up++) {
    const t = await page.getByText('Assignee', { exact: true }).first().locator(`xpath=ancestor::*[${up}]`).innerText().catch(() => '');
    if (t.trim().length > 'Assignee'.length) assigneeNow = t;
  }
  console.log(`${after.status === e.newStatus ? '✅' : '❌'} Trạng thái hiện tại: ${after.status} (mong đợi ${e.newStatus})`);
  console.log(`${!e.assignee || norm(assigneeNow).includes(e.assignee) ? '✅' : '❌'} Assignee: ${norm(assigneeNow).slice(0, 80) || '(không đọc được)'} (mong đợi ${e.assignee || 'giữ nguyên'})`);
  console.log(`${norm(lastText).includes(norm(e.comment).slice(0, 40)) ? '✅' : '❌'} Comment mới nhất ${norm(lastText).includes(norm(e.comment).slice(0, 40)) ? 'đúng nội dung đã soạn' : 'KHÁC nội dung đã soạn → kiểm tra'}`);
  await browser.close().catch(() => {});
}

/** Mã giả MOCK: không mở Backlog — soạn y như thật, --preview chỉ in ra; --submit (sau approve) ghi comment + trạng thái + assignee vào backlog-mock.json */
function mockComment(e: PlanEntry, p: Plan, readyStatus: string, preview: boolean) {
  const current = readMockIssue(e.key, readyStatus);
  if (current.status !== e.status) throw new Error(`${e.key}: Backlog giả đang là "${current.status}", kế hoạch lập khi issue ở "${e.status}" → dừng. Lập lại kế hoạch: npm run verify-bug plan ${process.env.PROJECT}`);
  const evidence = (e.evidence ?? []).map(f => path.relative(projectDir(), f));
  console.log(`\n[GIẢ LẬP] ${e.key} (${e.outcome}): Status ${e.status} → ${e.newStatus}, Assignee ${e.assignee || '(giữ nguyên)'}, ảnh ${evidence.length}.\n\n${e.comment}\n`);
  if (preview || !process.argv.includes('--submit')) { console.log('(chưa gửi) Tester OK → npm run verify-bug approve … rồi comment … -- --submit'); return; }
  if (!e.approvedAt) throw new Error(`${e.key}: chưa có xác nhận của tester → chạy approve trước`);
  const i = changeMockIssue(e.key, testerName(), e.newStatus!, e.assignee || current.assignee, e.comment, evidence);
  e.submittedAt = new Date().toISOString();
  savePlan(p);
  console.log(`✅ [GIẢ LẬP] Đã ghi vào ${path.relative(process.cwd(), mockFile())}: ${e.key} → ${i.status}, assignee ${i.assignee || '(trống)'} — không đụng Backlog thật.`);
}

/** Ghi nhận tester đã OK trong chat cho 1 issue (AI chạy SAU khi tester trả lời OK) — điều kiện của comment --submit */
function approve(key: string) {
  const p = loadPlan();
  const e = p.entries.find(x => x.key === key);
  if (!e || !e.willVerify || !e.comment || e.outcome === 'KHÔNG VERIFY ĐƯỢC' || !e.outcome) throw new Error(`${key}: chưa có kết quả PASS / FAIL hợp lệ để duyệt (chạy plan → chạy lại TC → result)`);
  e.approvedAt = new Date().toISOString();
  savePlan(p);
  console.log(`Đã ghi nhận tester OK cho ${key} (${e.outcome}: ${e.status} → ${e.newStatus}) lúc ${e.approvedAt}. Giờ có thể: npm run verify-bug comment ${process.env.PROJECT} ${key} -- --submit`);
}

(async () => {
  rejectUnknownFlags(['preview', 'submit', 'single'], ['tester']);
  const [sub, proj, ...rest] = process.argv.slice(2);
  if (!['plan', 'result', 'comment', 'approve', 'dev-fixed'].includes(sub ?? '') || !proj) {
    console.log('Dùng: npm run verify-bug <plan|result|approve|comment> <dự án> [<mã issue>…]\n  plan     Bước 1 (chỉ đọc)\n  dev-fixed <dự án> <mã …MOCK-n>  giả lập dev chuyển issue giả sang Ready For Testing\n  result   Bước 3 (sau khi chạy lại TC)\n  approve  <dự án> <mã issue>  ghi nhận tester đã OK trong chat\n  comment  <dự án> <mã issue> [-- --preview | -- --submit]  Bước 5 (mặc định: điền form, tester tự bấm Submit; --submit cần approve trước)');
    process.exit(1);
  }
  process.env.PROJECT = proj;
  // Bước sau kế hoạch: theo môi trường của kế hoạch (dự án nhiều môi trường), không phải môi trường mặc định
  if (sub !== 'plan' && fs.existsSync(planFile())) useRunEnv(loadPlan().testEnv, 'kế hoạch verify (report/verify-plan.json)');
  if (sub === 'plan') await plan(rest.filter(a => KEY_RE.test(a)));
  else if (sub === 'result') await result();
  else if (sub === 'dev-fixed') {
    const key = rest.find(a => KEY_RE.test(a));
    if (!key || !isMockKey(key)) throw new Error('dev-fixed chỉ dùng cho mã giả (…MOCK-<n>): npm run verify-bug dev-fixed <dự án> ABCMOCK-1');
    const { b } = backlogConfig();
    const i = changeMockIssue(key, 'Dev (giả lập)', b.statusReadyToVerify, testerName(), 'Fixed (simulated)');
    console.log(`[GIẢ LẬP] ${key}: dev báo fix xong → ${i.status}, giao lại ${i.assignee}. Tiếp: npm run verify-bug plan ${proj}`);
  }
  else if (sub === 'approve') {
    const key = rest.find(a => KEY_RE.test(a));
    if (!key) throw new Error('Thiếu mã issue: npm run verify-bug approve <dự án> ABC-123');
    approve(key);
  } else {
    const key = rest.find(a => !a.startsWith('--') && KEY_RE.test(a));
    if (!key) throw new Error('Thiếu mã issue: npm run verify-bug comment <dự án> ABC-123');
    await comment(key, process.argv.includes('--preview'), process.argv.includes('--submit'));
  }
})().catch(e => {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
});
