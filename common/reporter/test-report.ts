import fs from 'fs';
import path from 'path';
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult, TestStep } from '@playwright/test/reporter';
import { currentRole, envName, loadProjectConfig, projectDir, tcMdPath } from '../../project-config';
import { readTcMd, reasonOf } from '../tc/tc-md';
import { TC_ID_IN_TEST_TITLE, TC_ID_PATTERN } from '../tc/tc-id';
import { isEnvError } from '../utils/env-error';
import { cleanupWarnings } from '../utils/shared-data';
import { FAIL_SHOT_LABEL, HIGHLIGHT_LABEL } from '../utils/failure-labels';
import { archiveRun } from '../tc/run-results';
import { maskRawSecrets } from '../tc/mask-raw';

/**
 * Report HTML 1 file cho mỗi lần chạy: projects/<dự án>/report/<Tên-dự-án>-Report-<yyyymmdd-hhmmss>.html
 * Sidebar = các màn hình (dòng `// screen: …` ở đầu file test; không có → tên file test).
 * Bấm 1 màn: bảng TC + thống kê chỉ của màn đó.
 * Mỗi TC 1 dòng, status theo bộ của công ty: Passed / Failed / Blocked / Pending / Not Test (rules/report-evidence.md "Status trên report").
 * Report hiện ĐỦ mọi TC trong file TC .md của màn đã chạy (projects/<dự án>/testcases/<màn>/<sheet>.md): TC không chạy ở lượt này → Not Test + lý do.
 * Bấm vào dòng: Pre-Condition, Steps, Expected, lỗi (nếu fail), Evidence.
 * Quy ước script: rules/report-evidence.md
 *
 * 2 chặn kết quả giả (theo ATP Auto Kit) — reporter đổi kết quả lượt chạy thành FAIL khi:
 * - Lượt chạy có 0 TC (lọc sai đường dẫn / tên, setup lỗi…): 0 TC không bao giờ là thành công.
 * - Có TC "lúc pass lúc fail" (flaky: fail rồi chạy lại mới pass, chỉ xảy ra khi chạy với --retries).
 *   Playwright mặc định coi flaky là pass → bộ test báo xanh trong khi đang hỏng. Đang điều tra thì đặt ALLOW_FLAKY=1.
 */

type Status = 'passed' | 'failed' | 'blocked' | 'pending' | 'nottest';
const STATUSES: Status[] = ['passed', 'failed', 'blocked', 'pending', 'nottest'];
/** Nhãn đúng như ô chọn kết quả trong file TC Excel của công ty */
const LABEL: Record<Status, string> = { passed: 'Passed', failed: 'Failed', blocked: 'Blocked', pending: 'Pending', nottest: 'Not Test' };

/** Lỗi do môi trường, không phải do app sai Expected → Blocked */


type Row = {
  id: string;
  title: string;
  screen: string;
  group: string;
  status: Status;
  /** Vì sao Failed (nhãn Flaky / Unclear) / Blocked / Pending / Not Test */
  reason?: string;
  /** Cột Auto Note trong Excel (npm run fill-result): tiếng Anh, nhãn [Unclear] / [Flaky] / [Blocked] / [Pending]; chỉ Failed / Blocked / Pending */
  note?: string;
  /** Ghi chú thêm từ test (vd. "Data đề xuất, chưa duyệt" — common/utils/test-data.ts) */
  notes?: string[];
  /** Phân loại trong file TC .md (cột Auto/Manual); không có file TC .md → undefined */
  auto?: string;
  /** Dòng lấy từ file TC .md (TC không chạy ở lượt này): Pre-Condition / Steps / Expected là nội dung TC, không có ✓ ✗ */
  fromTc?: boolean;
  duration: number;
  preconditions: { title: string; ok: boolean }[];
  steps: { title: string; ok: boolean }[];
  expected: { title: string; ok: boolean }[];
  error?: string;
  images: { name: string; src: string }[];
};

const PRECONDITION_PREFIX = 'Pre-Condition:';
const EXPECTED_PREFIX = 'Expected:';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');
const pad = (n: number) => String(n).padStart(2, '0');

/** Tên màn hình của 1 file test: dòng `// screen: …` ở đầu file test; không có → tên file test. */
const screenCache = new Map<string, string>();
function screenOf(testFile: string): string {
  if (!screenCache.has(testFile)) {
    const name = fs.readFileSync(testFile, 'utf-8').match(/^\/\/ screen: (.+)$/m)?.[1].trim();
    screenCache.set(testFile, name ?? path.basename(testFile).replace(/\.spec\.ts$/, ''));
  }
  return screenCache.get(testFile)!;
}
const fmtTime = (d: Date) =>
  `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const fmtDuration = (ms: number) => (ms < 60_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`);

function envLabel(url: string) {
  const e = envName(url);
  return e === 'unknown' ? '-' : e.toUpperCase();
}

/** Setup đăng nhập (common/tests/auth.setup.ts) — không phải TC */
const isSetup = (test: TestCase) => test.parent.project()?.name === 'setup';

/** Mã TC = chữ đầu tiên của tên test ("CC-029 Verify that …" → "CC-029") */
const tcIdOf = (title: string) => title.split(' ')[0];

/** Mã TC đã có script, theo màn: đọc tên test `test('<mã TC> …'` trong mọi file *.spec.ts của dự án */
function scriptedIds(dir: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir, { recursive: true }) as string[]) {
    if (!f.endsWith('.spec.ts')) continue;
    const file = path.join(dir, f);
    const ids = [...fs.readFileSync(file, 'utf-8').matchAll(TC_ID_IN_TEST_TITLE)].map(m => m[1]);
    const screen = screenOf(file);
    out.set(screen, new Set([...(out.get(screen) ?? []), ...ids]));
  }
  return out;
}

type TcLine = { id: string; objective: string; pre: string; steps: string; expected: string; autoManual: string; why: string };

/** Đọc bảng TC trong projects/<dự án>/testcases/<màn>/<sheet>.md (cột theo tên header). Không có file → [] */
function readTcFile(screen: string): TcLine[] {
  return readTcMd(tcMdPath(screen)).map(r => ({
    id: r['TC ID'], objective: r['Objective'] ?? '', pre: r['Pre-Condition'] ?? '', steps: r['Test Steps'] ?? '',
    expected: r['Expected'] ?? '', autoManual: r['Auto/Manual'] ?? '', why: reasonOf(r),
  }));
}

/** Dòng report của 1 màn theo thứ tự file TC .md; TC không chạy ở lượt này → Not Test. Không có file TC .md → giữ nguyên các dòng đã chạy. */
function withTcFile(screen: string, ran: Row[], scripted = new Set<string>()): Row[] {
  const tcs = readTcFile(screen);
  if (!tcs.length) return ran;
  const items = (text: string) => text.split(/<br\s*\/?>/i).map(t => t.trim()).filter(t => t && t !== '-').map(title => ({ title, ok: true }));
  const rows = tcs.flatMap((tc): Row[] => {
    const done = ran.filter(r => r.id === tc.id);
    if (done.length) return done.map(r => ({ ...r, auto: tc.autoManual }));
    const reason =
      tc.autoManual === 'MANUAL' ? `Manual — ${tc.why}`
      : !tc.autoManual ? 'Chưa phân loại Auto / Manual'
      : scripted.has(tc.id) ? 'Auto — không chọn chạy ở lượt này'
      : 'Auto — chưa có script';
    return [{
      id: tc.id, title: `${tc.id} ${tc.objective.replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ')}`, screen, group: '', status: 'nottest', reason, fromTc: true, duration: 0, auto: tc.autoManual,
      preconditions: items(tc.pre), steps: items(tc.steps), expected: items(tc.expected), images: [],
    }];
  });
  // Dòng đã chạy nhưng mã TC không có trong file TC .md (vd. setup đăng nhập lỗi) → cuối danh sách
  return [...rows, ...ran.filter(r => !tcs.some(tc => tc.id === r.id))];
}

/** Mục tiêu % TC auto của dự án (plan: 70%) — config.json "autoTarget" */
const DEFAULT_AUTO_TARGET = 70;

type Summary = {
  screen: string;
  total: number;
  auto: number;
  manual: number;
  /** TC AUTO đã có script */
  scripted: number;
  /** TC chạy ở lượt này (không tính Not Test) */
  ran: number;
  counts: Record<Status, number>;
  /** Tổng thời gian các TC của màn (chạy song song nên có thể lớn hơn thời gian cả lượt) */
  duration: number;
};

/** Bảng tổng hợp từng màn (plan 3.4): phân loại lấy từ file TC .md, kết quả lấy từ lượt chạy */
function summarize(rows: Row[], scripted: Map<string, Set<string>>): Summary[] {
  return [...new Set(rows.map(r => r.screen))].map(screen => {
    const rs = rows.filter(r => r.screen === screen);
    const ids = new Set(rs.map(r => r.id));
    const counts = Object.fromEntries(STATUSES.map(s => [s, rs.filter(r => r.status === s).length])) as Record<Status, number>;
    return {
      screen,
      total: ids.size,
      auto: new Set(rs.filter(r => r.auto === 'AUTO').map(r => r.id)).size,
      manual: new Set(rs.filter(r => r.auto === 'MANUAL').map(r => r.id)).size,
      scripted: new Set(rs.filter(r => r.auto === 'AUTO' && scripted.get(screen)?.has(r.id)).map(r => r.id)).size,
      ran: rs.length - counts.nottest,
      counts,
      duration: rs.reduce((n, r) => n + r.duration, 0),
    };
  });
}

class TestReport implements Reporter {
  private rows: Row[] = [];
  private start = new Date();
  /** Số TC của lượt chạy (không tính setup đăng nhập, seed) — 0 → lượt chạy FAIL */
  private planned = 0;
  private flaky: string[] = [];
  /** Đăng nhập đầu lượt lỗi → mọi TC không chạy được là Blocked */
  private setupError?: string;
  /** Mã TC đã có script (mọi file test của dự án, kể cả không chọn ở lượt này), theo màn */
  private scripted = new Map<string, Set<string>>();

  onBegin(config: FullConfig, suite: Suite) {
    this.start = new Date();
    this.planned = suite.allTests().filter(t => !isSetup(t) && path.basename(t.location.file) !== 'seed.spec.ts').length;
    this.scripted = scriptedIds(config.projects.find(p => p.name === 'chrome')?.testDir ?? path.join(projectDir(), 'tests'));
    fs.rmSync(cleanupWarnings(), { force: true }); // lỗi dọn data dùng chung của lần chạy trước
  }

  onTestEnd(test: TestCase, result: TestResult) {
    // seed.spec.ts chỉ để Generator khởi tạo page, không phải TC
    if (path.basename(test.location.file) === 'seed.spec.ts') return;
    // Setup đăng nhập (common/tests/auth.setup.ts) không phải TC — chỉ hiện trên report khi fail, để biết vì sao các TC bị bỏ qua
    if (isSetup(test) && result.status === 'passed') return;
    // Lần chạy cuối cùng (sau retry) là kết quả của TC
    if (result.retry < test.retries && result.status !== 'passed' && result.status !== 'skipped') return;
    if (test.outcome() === 'flaky') this.flaky.push(test.title);
    if (isSetup(test)) this.setupError = stripAnsi(result.error?.message ?? 'lỗi không rõ').split('\n')[0];

    // Step của TC + step trong phần chạy sau TC (afterEach, e.g. "Clean up: …" — common/utils/cleanup.ts)
    const hookSteps = (s: TestStep): TestStep[] =>
      s.category === 'test.step' ? [s] : s.category === 'hook' || s.category === 'fixture' ? s.steps.flatMap(hookSteps) : [];
    const topSteps = result.steps.flatMap((s: TestStep) => (s.category === 'test.step' ? [s] : s.category === 'hook' ? s.steps.flatMap(hookSteps) : []));
    // TC quá thời gian: step đang chạy dở không có lỗi riêng → đánh ✗ step cuối cùng của TC (không tính step dọn data)
    const mainSteps = result.steps.filter((s: TestStep) => s.category === 'test.step');
    // Lỗi nằm ở bước dọn data (sau TC) → không đổ cho step của TC
    const cleanupFailed = topSteps.some(s => !mainSteps.includes(s) && s.error);
    const hung = result.status === 'timedOut' && !cleanupFailed && !mainSteps.some(s => s.error) ? mainSteps[mainSteps.length - 1] : undefined;
    const toItem = (s: TestStep) => ({ title: s.title, ok: !s.error && s !== hung });

    const allImages = result.attachments
      .filter(a => a.contentType.startsWith('image/'))
      .map(a => {
        const buf = a.body ?? (a.path && fs.existsSync(a.path) ? fs.readFileSync(a.path) : undefined);
        return buf ? { name: a.name === 'screenshot' ? FAIL_SHOT_LABEL : a.name, src: `data:${a.contentType};base64,${buf.toString('base64')}` } : undefined;
      })
      .filter((x): x is { name: string; src: string } => !!x);
    // Có ảnh khoanh đỏ (common/utils/highlight-failure.ts) thì bỏ ảnh lúc fail thường: cùng cảnh, ảnh khoanh đỏ có chú thích
    const images = allImages.some(im => im.name.startsWith(HIGHLIGHT_LABEL)) ? allImages.filter(im => im.name !== FAIL_SHOT_LABEL) : allImages;

    // titlePath: ['', project, file, ...describe, title]
    const group = test.titlePath().slice(3, -1).join(' › ') || path.basename(test.location.file);

    // Nhiều lỗi khi TC dùng expect.soft (vd. vòng lặp nhiều giá trị, rules/tc-to-test.md §5) → ghi đủ, không chỉ lỗi đầu
    const messages = result.errors.map(e => (e.message ? stripAnsi(e.message) : '')).filter(Boolean);
    const error = messages.length > 1 ? messages.map((m, i) => `(${i + 1}/${messages.length}) ${m}`).join('\n\n') : result.error?.message ? stripAnsi(result.error.message) : undefined;
    const marked = test.annotations.find(a => a.type === 'status')?.description as Status | undefined;
    const skipReason = test.annotations.find(a => a.type === 'skip')?.description;
    const preFailed = mainSteps.some(s => s.title.startsWith(PRECONDITION_PREFIX) && s.error);
    // reason = lý do trên report (tiếng Việt); note = cột Auto Note trong Excel (tiếng Anh, nhãn [..] để lọc — rules/report-evidence.md)
    let status: Status;
    let reason: string | undefined;
    let note: string | undefined;
    const pendingText = skipReason?.replace(/^Pending: /, '');
    if (isSetup(test)) [status, reason, note] = ['blocked', 'Đăng nhập đầu lượt lỗi → các TC phía sau không chạy được', '[Blocked] Login at start of run failed'];
    // Fail rồi chạy lại mới pass (--retries): template không có Flaky → Failed + nhãn Flaky
    else if (result.status === 'passed' && result.retry > 0)
      [status, reason, note] = ['failed', `Flaky: fail, chạy lại lần ${result.retry + 1} mới pass`, `[Flaky] Failed first, passed on run ${result.retry + 1}`];
    else if (result.status === 'passed') status = 'passed';
    else if (result.status === 'skipped')
      [status, reason, note] =
        marked === 'pending' ? ['pending', pendingText, `[Pending] ${pendingText ?? 'Waiting for confirmation'}`]
        : this.setupError ? ['blocked', `Không chạy: đăng nhập đầu lượt lỗi (${this.setupError})`, '[Blocked] Not run: login at start of run failed']
        : ['blocked', skipReason ?? 'Bị bỏ qua', `[Blocked] ${skipReason ?? 'Skipped'}`];
    else if (result.status === 'interrupted') [status, reason, note] = ['blocked', 'Lượt chạy bị dừng giữa chừng', '[Blocked] Run was stopped midway'];
    else if (isEnvError([error, ...result.errors.map(e => e.message ?? '')].join('\n'), result.attachments.find(a => a.name === 'error-context')?.path))
      [status, reason, note] = ['blocked', 'Lỗi môi trường (mạng / QA chặn truy cập), không phải lỗi của app', '[Blocked] Environment error (network / QA site blocked access)'];
    else if (preFailed) [status, reason, note] = ['blocked', 'Không chuẩn bị được Pre-Condition (data / màn hình ban đầu)', '[Blocked] Pre-Condition could not be prepared'];
    // Template không có Unclear → Failed + nhãn Unclear đến khi Healer phân loại (rules/healer.md)
    else [status, reason, note] = ['failed', 'Unclear: chưa rõ lỗi script hay bug app, chờ phân tích', '[Unclear] Not analyzed yet'];

    this.rows.push({
      id: tcIdOf(test.title),
      title: test.title,
      screen: screenOf(test.location.file),
      group,
      status,
      reason,
      note,
      notes: [...new Set(test.annotations.filter(a => a.type === 'note' && a.description).map(a => a.description!))],
      duration: result.duration,
      preconditions: topSteps
        .filter(s => s.title.startsWith(PRECONDITION_PREFIX))
        .map(s => ({ ...toItem(s), title: s.title.slice(PRECONDITION_PREFIX.length).trim() })),
      steps: topSteps
        .filter(s => !s.title.startsWith(PRECONDITION_PREFIX) && !s.title.startsWith(EXPECTED_PREFIX))
        .map(toItem),
      expected: topSteps
        .filter(s => s.title.startsWith(EXPECTED_PREFIX))
        .map(s => ({ ...toItem(s), title: s.title.slice(EXPECTED_PREFIX.length).trim() })),
      error,
      images,
    });
  }

  async onEnd(_result: FullResult): Promise<{ status?: FullResult['status'] } | undefined> {
    // Trước mọi việc khác (kể cả lượt đăng nhập lỗi, không có TC nào chạy): che mật khẩu trong error-context.md của report/raw/
    try { maskRawSecrets(projectDir()); } catch { /* không che được thì thôi, không làm hỏng lượt chạy */ }
    const gates: string[] = [];
    if (this.planned === 0) gates.push('❌ Lượt chạy có 0 TC → tính là FAIL (kiểm tra lại đường dẫn / tên test đã chọn).');
    if (this.flaky.length && !process.env.ALLOW_FLAKY)
      gates.push(`❌ ${this.flaky.length} TC lúc pass lúc fail (phải chạy lại mới pass) → tính là FAIL: ${this.flaky.join(', ')}`);
    gates.forEach(g => console.error(g));
    const verdict = gates.length ? { status: 'failed' as const } : undefined;
    if (!this.rows.length) return verdict; // vd. --list: không có TC nào chạy
    const project = loadProjectConfig();
    const end = new Date();
    // Mỗi màn: thứ tự + TC không chạy ở lượt này lấy theo file TC .md
    const ordered = [...new Set(this.rows.map(r => r.screen))].flatMap(s => withTcFile(s, this.rows.filter(r => r.screen === s), this.scripted.get(s)));
    const summary = summarize(ordered, this.scripted);
    const autoTarget = project.autoTarget ?? DEFAULT_AUTO_TARGET;
    // Mục đích lượt chạy (scripts/run-tc.ts đặt RUN_PURPOSE); chạy thẳng npx playwright test (Healer / Generator) → không có
    const purpose = process.env.RUN_PURPOSE ?? 'Chạy trực tiếp (không qua npm test)';
    const full = purpose === 'Toàn bộ';

    const stamp = `${end.getFullYear()}${pad(end.getMonth() + 1)}${pad(end.getDate())}-${pad(end.getHours())}${pad(end.getMinutes())}${pad(end.getSeconds())}`;
    const dir = path.join(projectDir(), 'report');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${project.name.replace(/[^A-Za-z0-9]+/g, '-')}-Report-${stamp}.html`);
    fs.writeFileSync(
      file,
      html({
        title: `${project.name.toUpperCase()} — AUTO TEST REPORT`,
        run: [
          purpose,
          process.env.RUN_SCOPE,
          `${this.planned} TC`,
          fmtDuration(end.getTime() - this.start.getTime()),
          envLabel(project.baseURL),
          currentRole(project) ? `account ${currentRole(project)}` : '',
        ].filter(Boolean).join(' · '),
        full,
        meta: [
          ['Bắt đầu', fmtTime(this.start)],
          ['URL', project.baseURL],
          ['Browser', 'Chrome'],
        ],

        warnings: [
          ...gates,
          ...(fs.existsSync(cleanupWarnings())
            ? fs.readFileSync(cleanupWarnings(), 'utf-8').trim().split('\n').filter(Boolean).map(l => {
                const w = JSON.parse(l);
                return `⚠️ Shared data cleanup failed: ${w.label} (${w.value}) — ${w.error}. Not counted as a TC failure; the safety-net sweep will clean it up.`;
              })
            : []),
        ],
        rows: full ? ordered : ordered.filter(r => r.status !== 'nottest'),
        summary,
        autoTarget,
      }),
    );
    // EVD ra file ảnh (report/evidence/, làm mới mỗi lượt) — để npm run verify-bug đính kèm vào comment Backlog
    const evDir = path.join(dir, 'evidence');
    fs.rmSync(evDir, { recursive: true, force: true });
    const evidenceFiles = new Map<Row, string[]>();
    for (const r of ordered.filter(x => !x.fromTc && x.images.length)) {
      fs.mkdirSync(evDir, { recursive: true });
      evidenceFiles.set(r, r.images.map((im, i) => {
        const f = path.join(evDir, `${r.screen.replace(/[^\w\u3000-\u9fff-]+/g, '_')}_${r.id}_${i + 1}.png`);
        fs.writeFileSync(f, Buffer.from(im.src.split(',')[1], 'base64'));
        return path.relative(projectDir(), f);
      }));
    }
    // Kết quả gọn cho bước ghi kết quả vào bản copy file TC Excel (npm run fill-result) — cùng status với report.
    // results.json = lượt gần nhất; bản sao trong report/runs/ để ghi lại được lượt cũ hơn (common/tc/run-results.ts)
    const resultsJson = JSON.stringify(
      {
        runAt: this.start.toISOString(),
        env: envLabel(project.baseURL),
        // Dự án nhiều môi trường: tên môi trường trong config.json (environments) → fill-result ghi môi trường này vào ô 試験者 / 試験日 của Round
        ...(project.environments ? { testEnv: process.env.TEST_ENV } : {}),
        report: path.basename(file),
        // Loại lượt chạy (cho npm run run-check biết "chưa chạy hết" là bình thường hay thiếu): Smoke / Regression / Full; priority nếu chọn P1…; partial = chạy riêng vài TC (--grep)
        suite: process.env.SMOKE ? 'Smoke' : process.env.REGRESSION ? 'Regression' : 'Full',
        ...(process.env.PRIORITY ? { priority: process.env.PRIORITY } : {}),
        ...(!process.env.SMOKE && !process.env.REGRESSION && process.argv.some(a => a === '--grep' || a.startsWith('--grep=')) ? { partial: true } : {}),
        autoTarget,
        summary: summary.map(s => ({ ...s, counts: Object.fromEntries(STATUSES.map(st => [LABEL[st], s.counts[st]])) })),
        rows: ordered.filter(r => r.id && TC_ID_PATTERN.test(r.id)).map(r => ({
          screen: r.screen, id: r.id, status: LABEL[r.status], reason: r.reason ?? '', note: r.note ?? '',
          // Cho npm run verify-bug: EVD của lượt này (file ảnh), Expected, lỗi
          ...(r.fromTc ? {} : { evidence: evidenceFiles.get(r) ?? [], expected: r.expected.map(e => e.title), error: r.error ?? '' }),
        })),
      },
      null,
      2,
    );
    fs.writeFileSync(path.join(dir, 'results.json'), resultsJson);
    // Bản sao chỉ để ghi lại lượt cũ: lưu lỗi thì báo, không làm hỏng lượt chạy
    try { archiveRun(dir, resultsJson, stamp); } catch (e) { console.warn(`⚠️ Không lưu được bản sao kết quả vào report/runs/: ${(e as Error).message}`); }
    console.log(`\nReport: ${path.relative(process.cwd(), file)}`);
    return verdict;
  }
}

function html(d: {
  title: string;
  /** Dòng "Lượt chạy": mục đích · phạm vi · số TC · thời gian · môi trường · account */
  run: string;
  /** Lượt "Toàn bộ" → hiện cả TC Not Test + bảng tiến độ auto; lượt khác chỉ hiện TC của lượt */
  full: boolean;
  meta: [string, string][];
  warnings: string[];
  rows: Row[];
  summary: Summary[];
  autoTarget: number;
}) {
  const badge = (s: Status) => `<span class="badge ${s}">${LABEL[s]}</span>`;
  // fromTc: nội dung lấy từ file TC .md (TC không chạy) → không có ✓ ✗
  const list = (items: { title: string; ok: boolean }[], numbered: boolean, fromTc = false) =>
    items.length
      ? `<ol class="${numbered ? '' : 'plain'}">${items
          .map(i => (fromTc ? `<li>${esc(i.title)}</li>` : `<li class="${i.ok ? 'ok' : 'ng'}"><span class="mark">${i.ok ? '✓' : '✗'}</span>${esc(i.title)}</li>`))
          .join('')}</ol>`
      : '<p class="muted">Không có</p>';
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const total = d.summary.reduce(
    (a, x) => ({
      total: a.total + x.total, auto: a.auto + x.auto, manual: a.manual + x.manual, scripted: a.scripted + x.scripted, ran: a.ran + x.ran,
      counts: Object.fromEntries(STATUSES.map(s => [s, a.counts[s] + x.counts[s]])) as Record<Status, number>, duration: a.duration + x.duration,
    }),
    { total: 0, auto: 0, manual: 0, scripted: 0, ran: 0, counts: Object.fromEntries(STATUSES.map(s => [s, 0])) as Record<Status, number>, duration: 0 },
  );
  const progRow = (label: string, x: Omit<Summary, 'screen'>, strong = false) => {
    const autoPct = pct(x.auto, x.total);
    const b = (v: string | number) => (strong ? `<b>${v}</b>` : v);
    return `<tr><td>${b(esc(label))}</td><td class="num">${b(x.total)}</td><td class="num ${x.auto + x.manual ? (autoPct >= d.autoTarget ? 'ok' : 'ng') : ''}">${b(x.auto + x.manual ? `${x.auto} (${autoPct}%)` : '—')}</td><td class="num">${b(x.auto ? `${x.scripted} / ${x.auto}` : '—')}</td></tr>`;
  };
  const progress = d.full
    ? `<details class="summary"><summary>Tiến độ auto — mục tiêu ${d.autoTarget}%</summary>
<table><thead><tr><th>Màn</th><th>Tổng TC</th><th>Auto</th><th>Đã có script</th></tr></thead>
<tbody>${d.summary.map(x => progRow(x.screen, x)).join('')}${d.summary.length > 1 ? progRow('Tổng', total, true) : ''}</tbody></table>
<p class="muted">Auto = TC phân loại AUTO / tổng TC (file TC .md). Đã có script = TC AUTO đã viết test.</p></details>`
    : '';
  /** Trạng thái hiện trên thẻ / bộ lọc: Not Test chỉ có ở lượt Toàn bộ */
  const shown = STATUSES.filter(s => d.full || s !== 'nottest');
  const n = (s: Status) => d.rows.filter(r => r.status === s).length;
  const ran = d.rows.length - n('nottest');
  const rate = ran ? Math.round((n('passed') / ran) * 100) : 0;

  const screens = [...new Set(d.rows.map(r => r.screen))];
  const navItem = (key: string, label: string, rs: Row[], on = false) => {
    const p = rs.filter(r => r.status === 'passed').length;
    const f = rs.filter(r => r.status === 'failed').length;
    const pct = rs.length ? Math.round((p / rs.length) * 100) : 0;
    return `<button data-s="${esc(key)}"${on ? ' class="on"' : ''} title="${esc(label)}"><span class="sn">${esc(label)}</span><span class="pbar"><i style="width:${pct}%"></i><i class="f" style="width:${rs.length ? Math.round((f / rs.length) * 100) : 0}%"></i></span><span class="sc"><b class="p">✓ ${p}</b><b class="f">✗ ${f}</b></span></button>`;
  };
  const screenNav = navItem('', 'Tất cả màn', d.rows, true) + screens.map(s => navItem(s, s, d.rows.filter(r => r.screen === s))).join('');
  const rows = d.rows
    .map(
      (r, i) => `
    <tbody class="tc" data-status="${r.status}" data-screen="${esc(r.screen)}">
      <tr class="row" onclick="this.parentElement.classList.toggle('open')">
        <td class="num idx">${i + 1}</td>
        <td><div class="name">${esc(r.title)}</div><div class="group">${esc(r.group)}</div>${r.reason ? `<div class="reason ${r.status}">${esc(r.reason)}</div>` : ''}${(r.notes ?? []).map(n => `<div class="note">⚠️ ${esc(n)}</div>`).join('')}</td>
        <td>${badge(r.status)}</td>
        <td class="num">${r.fromTc ? '—' : fmtDuration(r.duration)}</td>
        <td class="num">${r.images.length ? `📷 ${r.images.length}` : r.fromTc || r.status === 'pending' ? '—' : '<span class="warn">Không có EVD</span>'}</td>
      </tr>
      <tr class="detail"><td colspan="5">
      ${r.fromTc ? '<p class="muted" style="margin-bottom:10px">Nội dung TC trong file TC .md — lượt này không chạy auto.</p>' : ''}
      <section><h3>Pre-Condition</h3>${list(r.preconditions, false, r.fromTc)}</section>
      <div class="grid">
        <section><h3>Steps</h3>${list(r.steps, true, r.fromTc)}</section>
        <section><h3>Expected</h3>${list(r.expected, false, r.fromTc)}</section>
      </div>
      ${r.error ? `<section><h3>Error</h3><pre>${esc(r.error)}</pre></section>` : ''}
      ${r.fromTc ? '' : `<section><h3>Evidence</h3>${
        r.images.length
          ? `<div class="shots">${r.images
              .map(im => `<figure><img src="${im.src}" alt="${esc(im.name)}" onclick="zoom(this.src)"><figcaption>${esc(im.name)}</figcaption></figure>`)
              .join('')}</div>`
          : r.status === 'pending' ? '<p class="muted">Không có (TC chưa kiểm)</p>' : '<p class="warn">Không có EVD</p>'
      }</section>`}
      </td></tr>
    </tbody>`,
    )
    .join('');

  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.title)}</title>
<style>
:root{--bg:#f5f6f8;--card:#fff;--text:#1f2430;--muted:#6b7280;--line:#e5e7eb;--pass:#16a34a;--pass-bg:#dcfce7;--fail:#dc2626;--fail-bg:#fee2e2;--block:#c2410c;--block-bg:#ffedd5;--pend:#7c3aed;--pend-bg:#ede9fe;--nt:#6b7280;--nt-bg:#f3f4f6;--accent:#2563eb}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Hiragino Sans","Noto Sans JP",sans-serif;background:var(--bg);color:var(--text)}
header{background:var(--card);border-bottom:1px solid var(--line);padding:20px 32px}
h1{margin:0 0 8px;font-size:20px;letter-spacing:.5px}
.run{font-size:15px;margin:0 0 6px}.run b{font-weight:700}
.meta{display:flex;flex-wrap:wrap;gap:6px 20px;color:var(--muted);font-size:13px}.meta b{color:var(--text);font-weight:600}
main{max-width:1440px;margin:0 auto;padding:24px 32px;display:grid;grid-template-columns:240px 1fr;gap:24px;align-items:start}
aside{position:sticky;top:16px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px}
aside h2{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.6px;margin:4px 8px 10px;font-weight:600}
aside button{display:grid;grid-template-columns:1fr auto;gap:6px 8px;width:100%;text-align:left;cursor:pointer;font:inherit;color:inherit;background:none;padding:10px 12px;margin-bottom:8px;border:1px solid var(--line);border-radius:8px}
aside button:last-child{margin-bottom:0}
aside button:hover{border-color:#cbd5e1}aside button.on{border-color:var(--accent);background:#eff6ff;box-shadow:0 0 0 1px var(--accent)}
.sn{grid-column:1/-1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:600;word-break:break-word}
.pbar{align-self:center;display:flex;height:4px;border-radius:2px;background:var(--line);overflow:hidden}.pbar i{background:var(--pass)}.pbar i.f{background:var(--fail)}
.sc{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}.sc b{font-weight:600;margin-left:6px}.sc .p{color:var(--pass)}.sc .f{color:var(--fail)}
#screen-title{margin:0 0 14px;font-size:18px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:12px;margin-bottom:20px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px}
.stat .v{font-size:26px;font-weight:700}.stat .l{color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.5px}
.stat.passed .v{color:var(--pass)}.stat.failed .v{color:var(--fail)}.stat.blocked .v{color:var(--block)}.stat.pending .v{color:var(--pend)}.stat.nottest .v{color:var(--nt)}.stat .sub{color:var(--muted);font-size:11px;margin-top:2px}
.bar{height:6px;background:var(--line);border-radius:3px;margin-top:8px;overflow:hidden}.bar i{display:block;height:100%;background:var(--pass)}
.filters{display:flex;gap:8px;margin-bottom:12px}
.filters button{border:1px solid var(--line);background:var(--card);border-radius:999px;padding:6px 14px;cursor:pointer;font:inherit}
.filters button.on{background:var(--text);color:#fff;border-color:var(--text)}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:10px;overflow:hidden}
th{text-align:left;font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;padding:10px 14px;border-bottom:1px solid var(--line);background:#fafafa}
td{padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:top}
.row{cursor:pointer}.row:hover{background:#f9fafb}.num{white-space:nowrap;color:var(--muted)}
.name{font-weight:600}.group{color:var(--muted);font-size:12px}
.badge{display:inline-block;min-width:64px;white-space:nowrap;text-align:center;font-weight:700;font-size:12px;border-radius:6px;padding:3px 8px}
.badge.passed{color:var(--pass);background:var(--pass-bg)}.badge.failed{color:var(--fail);background:var(--fail-bg)}.badge.blocked{color:var(--block);background:var(--block-bg)}.badge.pending{color:var(--pend);background:var(--pend-bg)}.badge.nottest{color:var(--nt);background:var(--nt-bg)}
.summary{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 16px;margin-bottom:20px}.summary summary{font-weight:700;cursor:pointer;margin-bottom:8px}.summary table{border:0;font-size:13px}.summary td,.summary th{padding:6px 10px}.summary td.ok{color:var(--pass);font-weight:700}.summary td.ng{color:var(--fail);font-weight:700}.summary .muted{font-size:12px;margin-top:8px}
.reason{font-size:12px;margin-top:2px}.note{font-size:12px;margin-top:2px;color:#a16207}.reason.failed{color:var(--fail)}.reason.blocked{color:var(--block)}.reason.pending{color:var(--pend)}.reason.nottest{color:var(--nt)}
.filters{flex-wrap:wrap}
.detail{display:none}.tc.open .detail{display:table-row}.tc.open .row{background:#f9fafb}
.detail td{background:#fcfcfd;padding:16px 20px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}
h3{margin:0 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.5px;color:var(--muted)}
section{margin-bottom:14px}ol{margin:0;padding-left:0;list-style:none}ol li{padding:3px 0;display:flex;gap:8px}
.mark{font-weight:700}li.ok .mark{color:var(--pass)}li.ng .mark{color:var(--fail)}li.ng{color:var(--fail)}
pre{background:var(--fail-bg);color:#7f1d1d;padding:10px 12px;border-radius:8px;white-space:pre-wrap;margin:0;font-size:12px}
.shots{display:flex;flex-wrap:wrap;gap:12px}figure{margin:0;width:260px}
figure img{width:100%;height:160px;object-fit:cover;object-position:top;border:1px solid var(--line);border-radius:8px;cursor:zoom-in;background:#fff}
figcaption{font-size:12px;color:var(--muted);margin-top:4px;word-break:break-all}
.muted{color:var(--muted);margin:0}.warn{color:var(--fail);font-weight:600;margin:0}
#zoom{display:none;position:fixed;inset:0;background:rgba(0,0,0,.8);padding:24px;overflow:auto;cursor:zoom-out;z-index:9}#zoom img{display:block;max-width:100%;margin:0 auto;background:#fff}
@media (max-width:760px){main{grid-template-columns:1fr}aside{position:static}.stats{grid-template-columns:repeat(2,1fr)}.grid{grid-template-columns:1fr}main,header{padding:16px}}
</style></head><body>
<header><h1>${esc(d.title)}</h1><div class="run">Lượt chạy: <b>${esc(d.run)}</b></div>${d.warnings.map(w => `<div style="margin:6px 0;font-weight:600;color:#dc2626">${esc(w)}</div>`).join('')}<div class="meta">${d.meta.map(([k, v]) => `<span>${esc(k)}: <b>${esc(v)}</b></span>`).join('')}</div></header>
<main>
<aside>
  <h2>Màn hình</h2>
  ${screenNav}
</aside>
<div>
<h2 id="screen-title">Tất cả màn</h2>
<div class="stats">
  <div class="stat"><div class="l">Tổng TC</div><div class="v" id="s-total">${d.rows.length}</div></div>
  ${shown.map(s => `<div class="stat ${s}"><div class="l">${LABEL[s]}</div><div class="v" id="s-${s}">${n(s)}</div></div>`).join('\n  ')}
  <div class="stat"><div class="l">Tỉ lệ pass</div><div class="v" id="s-rate">${rate}%</div><div class="sub" id="s-ran">trên ${ran} TC đã chạy auto</div><div class="bar"><i id="s-bar" style="width:${rate}%"></i></div></div>
</div>
<div class="filters">
  <button class="on" data-f="all">Tất cả (<span id="f-all">${d.rows.length}</span>)</button>
  ${shown.map(s => `<button data-f="${s}">${LABEL[s]} (<span id="f-${s}">${n(s)}</span>)</button>`).join('\n  ')}
  <button data-f="open" style="margin-left:auto">Mở / đóng tất cả</button>
</div>
<table>
  <thead><tr><th>#</th><th>Test case</th><th>Kết quả</th><th>Thời gian</th><th>EVD</th></tr></thead>
  ${rows}
</table>
${progress ? `<div style="margin-top:20px">${progress}</div>` : ''}
</div>
</main>
<div id="zoom" onclick="this.style.display='none'"><img alt=""></div>
<script>
function zoom(src){const z=document.getElementById('zoom');z.querySelector('img').src=src;z.style.display='block'}
let screen='', status='all';
const tcs=[...document.querySelectorAll('.tc')];
const inScreen=t=>!screen||t.dataset.screen===screen;
function render(){
  const list=tcs.filter(inScreen), n=s=>list.filter(t=>t.dataset.status===s).length;
  const total=list.length, ran=total-n('nottest'), rate=ran?Math.round(n('passed')/ran*100):0;
  const set=(id,v)=>document.getElementById(id).textContent=v;
  set('s-total',total);set('f-all',total);
  ${JSON.stringify(shown)}.forEach(s=>{set('s-'+s,n(s));set('f-'+s,n(s));});
  set('s-rate',rate+'%');set('s-ran','trên '+ran+' TC đã chạy auto');
  document.getElementById('s-bar').style.width=rate+'%';
  set('screen-title',screen||'Tất cả màn');
  let i=0;
  tcs.forEach(t=>{const v=inScreen(t)&&(status==='all'||t.dataset.status===status);t.style.display=v?'':'none';if(v)t.querySelector('.idx').textContent=++i;});
}
document.querySelectorAll('aside button').forEach(b=>b.onclick=()=>{
  screen=b.dataset.s;document.querySelectorAll('aside button').forEach(x=>x.classList.toggle('on',x===b));render();
});
document.querySelectorAll('.filters button').forEach(b=>b.onclick=()=>{
  const f=b.dataset.f;
  if(f==='open'){const v=tcs.filter(t=>t.style.display!=='none'),o=!v.some(t=>t.classList.contains('open'));v.forEach(t=>t.classList.toggle('open',o));return}
  status=f;document.querySelectorAll('.filters button[data-f]:not([data-f=open])').forEach(x=>x.classList.toggle('on',x===b));render();
});
</script>
</body></html>`;
}

export default TestReport;
