/**
 * Bảng tiến độ khi đang chạy: projects/<dự án>/report/LIVE_TRACKING.md — ghi lại mỗi khi 1 TC bắt đầu / xong.
 * Tester mở file trong VS Code (preview Markdown) để biết đang chạy tới TC nào, còn bao nhiêu, fail vì gì — không phải đọc log.
 * Theo bố cục ATP Auto Kit (atp-auto-kit/auto-qc-agent/framework_template/live-tracking.js), thứ tự cố định:
 *   Trạng thái → Tiến độ → Tổng quan → Theo màn → TC Flaky → (Chẩn đoán khi 0 TC chạy).
 *   Tiêu đề nói thật: Đang chạy / Xong có Failed / Xong có Flaky / Xong tất cả Passed / KHÔNG TC NÀO CHẠY (0 TC không bao giờ là thành công).
 *   Chỉ hiện màn có trong lượt chạy.
 * Thêm so với Kit: ước tính thời gian còn lại, "Đang chạy" + "Vừa xong" (5 TC cuối),
 *   cảnh báo khi nhiều TC fail liên tiếp vì môi trường (mạng / WAF / hết phiên) → nên dừng, kiểm mạng, chạy lại.
 * Không thay report HTML: kết quả chính thức vẫn đọc ở report.
 */
import fs from 'fs';
import path from 'path';
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { envName, loadProjectConfig, projectDir } from '../../project-config';

export interface ScreenStats {
  label: string;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  flaky: number;
}

export interface TrackingState {
  project: string;
  env: string;
  baseURL: string;
  workers: number;
  start: number;
  now: number;
  screens: ScreenStats[];
  /** Bước đăng nhập (auth.setup.ts) — không tính là TC */
  setup: { passed: number; failed: number };
  /** null = đang chạy; 'stopped:<lý do>' = dừng ngang; 'done' = xong */
  finished: string | null;
  running: { title: string; since: number }[];
  recent: string[];
  flakyTests: string[];
  envStreak: number;
  envFailed: number;
  resultFile?: { name: string; href: string; repeat: boolean };
  /** Bộ lọc của lượt (grep / PRIORITY) — hiện trong bảng chẩn đoán khi 0 TC chạy */
  filter: string;
  testDir: string;
  /** Số lần chạy lặp mỗi TC (--repeat-each, npm run flaky = 3); 1 hoặc không có = chạy thường */
  repeat?: number;
}

/** Lỗi do môi trường, không phải script / app (cùng câu báo lỗi với common/utils/access.ts + precondition.ts) */
const ENV_ERRORS = [/Not Accessible/, /phiên đăng nhập hết hạn/, /net::ERR_/, /\b403\b/];
/** Số TC fail liên tiếp vì môi trường thì cảnh báo nên dừng */
const ENV_STREAK_WARN = 5;

const fmt = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};
const time = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour12: false });
const bar = (pct: number) => '█'.repeat(Math.round(pct / 5)) + '░'.repeat(20 - Math.round(pct / 5));

/** Tên màn = dòng `// screen: <sheet>` đầu file script (build-script ghi sẵn); không có → tên file */
function screenLabel(file: string): string {
  const head = fs.readFileSync(file, 'utf-8').split('\n', 10).join('\n');
  return head.match(/^\/\/ screen: (.+)$/m)?.[1].trim() ?? path.basename(file).replace(/\.spec\.ts$/, '');
}

/** Nội dung LIVE_TRACKING.md — hàm thuần, không đọc / ghi file (thử được với dữ liệu mẫu) */
export function renderTracking(s: TrackingState): string {
  const sum = (k: keyof Omit<ScreenStats, 'label'>) => s.screens.reduce((n, x) => n + x[k], 0);
  const total = sum('total');
  const passed = sum('passed');
  const failed = sum('failed');
  const skipped = sum('skipped');
  const flaky = sum('flaky');
  const done = passed + failed + skipped;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const elapsed = s.now - s.start;
  const stopped = s.finished?.startsWith('stopped:');
  const blocked = s.finished === 'done' && done === 0;
  const rep = s.repeat && s.repeat > 1 ? s.repeat : 1;
  const unit = rep > 1 ? 'lượt' : 'TC';
  const tcCount = Math.round(total / rep);
  const left = !s.finished && done && done < total ? ` · còn khoảng ${fmt((elapsed / done) * (total - done))}` : '';

  const lines = [
    `# Live Tracking — ${s.project}`,
    '',
    `*Cập nhật ${time(s.now)} · đã chạy ${fmt(elapsed)}${left} · Môi trường: **${s.env}***`,
    '',
    '| Base URL | Luồng | Bắt đầu |',
    '|---|---:|---|',
    `| ${s.baseURL} | ${s.workers} | ${time(s.start)} |`,
    '',
  ];

  // ── Trạng thái: không báo mừng sớm — có Failed / Flaky / 0 TC thì tiêu đề phải nói thật
  if (!s.finished) lines.push('## 🔄 ĐANG CHẠY', '', '> Số liệu dưới đây là ảnh chụp giữa chừng, chưa phải kết quả cuối.');
  else if (stopped) lines.push(`## ⏹ ĐÃ DỪNG ${s.finished.slice('stopped:'.length)} — chạy được ${done}/${total} TC`);
  else if (blocked) {
    lines.push(
      '## ❌ KHÔNG TC NÀO CHẠY',
      '',
      '> **0 TC chạy không bao giờ là thành công.** Thường do: đăng nhập (setup) lỗi · bộ lọc `--grep` / Priority không khớp TC nào · sai đường dẫn file test.',
      '>',
      '> **Làm gì:** xem bảng 🔎 Chẩn đoán bên dưới, rồi đọc dòng lỗi ĐẦU TIÊN trong log.',
    );
  } else if (failed) lines.push(`## 🔴 XONG — ${failed} TC FAILED`);
  else if (flaky) lines.push(`## ⚠️ XONG — ${flaky} TC FLAKY (tính là Failed)`);
  else if (skipped) lines.push(`## ⚪ XONG — ${passed} PASSED · ${skipped} SKIP (Blocked / Pending, chưa kiểm được)`);
  else lines.push('## ✅ XONG — TẤT CẢ PASSED');
  lines.push('');
  if (s.setup.failed) lines.push('> ❌ **Đăng nhập (setup) lỗi** → các TC phía sau bị bỏ qua. Kiểm `npm run login-check <dự án>` rồi chạy lại.', '');
  if (s.resultFile) lines.push(`**Kết quả:** [${s.resultFile.name}](${s.resultFile.href})${s.resultFile.repeat ? ' (bảng chạy lặp — tự mở khi xong)' : ''}`, '');

  // ── Tiến độ
  lines.push(`**Tiến độ:** \`${bar(pct)}\` **${pct}%** · **Đã chạy:** ${done} / ${total} ${unit}${rep > 1 ? ` (${tcCount} TC × ${rep} lần)` : ''}`, '');
  if (s.envStreak >= ENV_STREAK_WARN) {
    lines.push(`> ⚠️ **${s.envStreak} TC fail liên tiếp vì môi trường** (mạng / WAF / hết phiên đăng nhập) → nên dừng (Ctrl+C), kiểm mạng công ty / VPN, chờ vài phút rồi chạy lại.`, '');
  }

  // ── Tổng quan (bảng dọc: thêm màn / TC không làm bảng rộng ra)
  lines.push(
    '## Tổng quan',
    '',
    '| Mục | Số |',
    '|---|---:|',
    `| Số màn | ${s.screens.length} |`,
    `| Tổng TC | ${rep > 1 ? `${tcCount} (chạy lặp ${rep} lần = ${total} lượt)` : total} |`,
    `| Đã chạy | ${done} ${unit} (${pct}%) |`,
    `| ✅ Passed | ${passed} |`,
    `| ❌ Failed | ${failed}${s.envFailed ? ` (🌐 ${s.envFailed} vì môi trường)` : ''} |`,
    `| ⚪ Skip | ${skipped} |`,
    `| ⚠️ Flaky | ${flaky} |`,
    '',
  );

  // ── Theo màn (chỉ màn có trong lượt chạy)
  lines.push('## Theo màn', '');
  if (!s.screens.length) lines.push('> Lượt này không có màn nào.', '');
  else {
    lines.push('| Màn | Tiến độ | ✅ Passed | ❌ Failed | ⚪ Skip | ⚠️ Flaky | Trạng thái |', '|---|---|---:|---:|---:|---:|---|');
    for (const x of s.screens) {
      const d = x.passed + x.failed + x.skipped;
      const state = d < x.total && stopped ? `⏹ Dừng ở ${d}/${x.total}`
        : d < x.total && s.finished ? `Xong, ${x.total - d} TC không chạy`
        : d === 0 ? '⏳ Chưa chạy'
        : d < x.total ? '🔄 Đang chạy'
        : x.failed ? '🔴 Xong, có Failed'
        : x.flaky ? '⚠️ Xong, có Flaky'
        : '✅ Xong';
      lines.push(`| ${x.label} | ${d}/${x.total} (${x.total ? Math.round((d / x.total) * 100) : 0}%) | ${x.passed} | ${x.failed} | ${x.skipped} | ${x.flaky} | ${state} |`);
    }
    lines.push('');
  }

  // ── TC Flaky: nêu tên ngay trong file, không bắt đọc log
  if (s.flakyTests.length) {
    lines.push(
      '## ⚠️ TC Flaky (lúc Pass lúc Fail)',
      '',
      '> Flaky **không phải** Pass, cũng **không phải** bug: sửa script (cách chờ, data, thứ tự) rồi chạy lặp lại riêng TC đó (README "Xử lý lỗi thường gặp").',
      '',
      ...s.flakyTests.map(t => `- ${t}`),
      '',
    );
  }

  // ── Đang chạy / Vừa xong (thêm so với Kit)
  if (s.running.length) lines.push('## Đang chạy', '', ...s.running.map(r => `- ${r.title} — từ ${time(r.since)}`), '');
  if (s.recent.length) lines.push('## Vừa xong', '', ...s.recent.map(r => `- ${r}`), '');

  // ── Chẩn đoán: chỉ khi 0 TC chạy; ô không có bằng chứng ghi "⚠️ Cần kiểm", không tự cho là OK
  if (blocked) {
    const setup = s.setup.failed ? '❌ Lỗi' : s.setup.passed ? '✅ OK' : '⚠️ Cần kiểm (không thấy bước đăng nhập chạy)';
    lines.push(
      '## 🔎 Chẩn đoán',
      '',
      '| Kiểm | Kết quả |',
      '|---|---|',
      `| Đăng nhập (setup) | ${setup} |`,
      `| Bộ lọc của lượt | ${s.filter || '(không lọc)'} — khớp ${total} TC |`,
      `| Thư mục test | \`${s.testDir}\` |`,
      '',
    );
  }

  lines.push('*✅ Passed · ❌ Failed · 🌐 Failed vì môi trường · ⚪ Skip (Blocked / Pending) · ⚠️ Flaky. Kết quả chính thức: report HTML.*');
  if (!s.finished) lines.push('', '*Giờ "Cập nhật" ở đầu file cũ hơn vài phút mà vẫn ĐANG CHẠY → lượt có thể đã dừng (mất mạng / máy ngủ / tiến trình bị tắt).*');
  return lines.join('\n') + '\n';
}

class LiveTracking implements Reporter {
  private out = '';
  private start = Date.now();
  private workers = 1;
  private filter = '';
  private testDir = '';
  private repeat = 1;
  private screens = new Map<string, ScreenStats>();
  private setup = { passed: 0, failed: 0 };
  private running = new Map<string, { title: string; since: number }>();
  private recent: string[] = [];
  /** Kết quả từng TC qua các lần (lặp / retry) → nhận ra Flaky */
  private outcomes = new Map<string, { file: string; title: string; pass: number; fail: number }>();
  /** TC fail rồi pass khi Playwright chạy lại (retry) */
  private retryFlaky = new Set<string>();
  private envStreak = 0;
  private envFailed = 0;
  private finished: string | null = null;
  /** File kết quả chính thức của lượt (ghi khi chạy xong) */
  private resultFile: string | null = null;

  onBegin(config: FullConfig, suite: Suite) {
    this.out = path.join(projectDir(), 'report', 'LIVE_TRACKING.md');
    fs.mkdirSync(path.dirname(this.out), { recursive: true });
    this.workers = config.workers;
    const grep = config.projects.find(p => p.name === 'chrome')?.grep;
    this.filter = [process.env.PRIORITY ? `Priority ${process.env.PRIORITY}` : '', grep && String(grep) !== '/.*/' ? `grep ${String(grep)}` : ''].filter(Boolean).join(' · ');
    this.repeat = config.projects.find(p => p.name === 'chrome')?.repeatEach ?? 1;
    this.testDir = path.relative(process.cwd(), config.projects.find(p => p.name === 'chrome')?.testDir ?? path.join(projectDir(), 'tests'));
    // Chỉ đếm TC (bỏ bước đăng nhập auth.setup.ts); chạy lặp (--repeat-each) → mỗi lần lặp là 1 lượt. Chỉ màn có trong lượt chạy.
    for (const t of suite.allTests()) {
      if (!t.location.file.endsWith('.spec.ts')) continue;
      const s = this.screens.get(t.location.file) ?? { label: screenLabel(t.location.file), total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0 };
      s.total++;
      this.screens.set(t.location.file, s);
    }
    // Lượt chạy bị dừng ngang (Ctrl+C, đóng terminal, tiến trình bị tắt) → ghi ngay "Đã dừng" để file không đứng ở "Đang chạy"
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
      process.once(sig, () => {
        if (!this.finished) {
          this.finished = `stopped:lúc ${time(Date.now())} (${sig === 'SIGINT' ? 'Ctrl+C' : sig === 'SIGHUP' ? 'đóng terminal' : 'tiến trình bị tắt'})`;
          this.running.clear();
          this.write();
        }
        if (sig !== 'SIGINT') process.kill(process.pid, sig); // giữ cách thoát mặc định
      });
    }
    console.log(`Bảng tiến độ: ${path.relative(process.cwd(), this.out)} (mở trong VS Code để xem)`);
    this.write();
  }

  onTestBegin(test: TestCase, result: TestResult) {
    if (!this.screens.has(test.location.file)) return;
    this.running.set(`${test.id}:${result.retry}`, { title: this.name(test), since: Date.now() });
    this.write();
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const fail = result.status === 'failed' || result.status === 'timedOut' || result.status === 'interrupted';
    const s = this.screens.get(test.location.file);
    if (!s) {
      // Bước đăng nhập (auth.setup.ts): ghi nhận cho bảng chẩn đoán, không tính là TC
      if (result.status === 'passed') this.setup.passed++;
      else if (fail) this.setup.failed++;
      return;
    }
    this.running.delete(`${test.id}:${result.retry}`);
    // Retry của Playwright: lần fail trước đã tính rồi → lần retry pass = Flaky (đổi 1 Failed thành Flaky)
    if (result.retry > 0 && result.status === 'passed') { s.failed--; s.flaky++; this.retryFlaky.add(test.title); }
    else if (result.status === 'passed') s.passed++;
    else if (fail) { if (result.retry === 0) s.failed++; }
    else s.skipped++;

    // Chạy lặp (--repeat-each): cùng TC lúc pass lúc fail → Flaky
    const key = `${test.location.file}|${test.title}`;
    const o = this.outcomes.get(key) ?? { file: test.location.file, title: test.title, pass: 0, fail: 0 };
    if (result.status === 'passed') o.pass++;
    else if (fail) o.fail++;
    this.outcomes.set(key, o);

    const msg = result.errors.map(e => e.message ?? '').join('\n');
    const envError = fail && ENV_ERRORS.some(r => r.test(msg));
    if (envError) { this.envStreak++; this.envFailed++; } else if (result.status === 'passed') this.envStreak = 0;

    const mark = result.status === 'passed' ? (result.retry > 0 ? '⚠️' : '✅') : fail ? (envError ? '🌐' : '❌') : '⚪';
    this.recent.unshift(`${mark} ${this.name(test)} (${fmt(result.duration)})`);
    this.recent.length = Math.min(this.recent.length, 5);
    this.write();
  }

  onEnd(result: FullResult) {
    this.running.clear();
    if (!this.finished?.startsWith('stopped:')) this.finished = result.status === 'interrupted' ? `stopped:lúc ${time(Date.now())}` : 'done';
    this.resultFile = this.findResultFile();
    this.write();
  }

  /**
   * File kết quả của lượt này: chạy lặp → bảng flaky-<giờ>.md (scripts/run-tc.ts đặt LIVE_RESULT_FILE, ghi sau khi Playwright xong);
   * chạy thường → report HTML mới nhất (test-report.ts ghi trước, cùng lượt).
   */
  private findResultFile(): string | null {
    if (process.env.LIVE_RESULT_FILE) return process.env.LIVE_RESULT_FILE;
    const dir = path.dirname(this.out);
    const html = fs.readdirSync(dir).filter(f => f.endsWith('.html')).map(f => path.join(dir, f));
    const newest = html.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
    return newest && fs.statSync(newest).mtimeMs >= this.start ? newest : null;
  }

  /** "CC-034 Description accepts kanji" + "(lần 2/3)" khi chạy lặp */
  private name(test: TestCase): string {
    const repeat = test.repeatEachIndex !== undefined && (test.parent.project()?.repeatEach ?? 1) > 1
      ? ` (lần ${test.repeatEachIndex + 1}/${test.parent.project()!.repeatEach})` : '';
    return test.title + repeat;
  }

  private write() {
    const project = loadProjectConfig();
    // TC Flaky: retry pass, hoặc chạy lặp có cả pass lẫn fail
    const repeatFlaky = [...this.outcomes.values()].filter(o => o.pass && o.fail && !this.retryFlaky.has(o.title));
    const screens = [...this.screens.entries()].map(([file, x]) => {
      const extra = repeatFlaky.filter(o => o.file === file).length;
      return extra ? { ...x, flaky: x.flaky + extra } : x;
    });
    const flakyTests = [
      ...repeatFlaky.map(o => `${o.title} — Pass ${o.pass} / Fail ${o.fail} lần`),
      ...[...this.retryFlaky].map(t => `${t} — Fail rồi Pass khi chạy lại`),
    ];
    const rf = this.resultFile;
    fs.writeFileSync(
      this.out,
      renderTracking({
        project: project.name,
        env: envName(project.baseURL).toUpperCase(),
        baseURL: project.baseURL,
        workers: this.workers,
        start: this.start,
        now: Date.now(),
        screens,
        setup: this.setup,
        finished: this.finished,
        running: [...this.running.values()],
        recent: this.recent,
        flakyTests,
        envStreak: this.envStreak,
        envFailed: this.envFailed,
        resultFile: rf ? { name: path.basename(rf), href: path.relative(path.dirname(this.out), rf), repeat: !!process.env.LIVE_RESULT_FILE } : undefined,
        filter: this.filter,
        testDir: this.testDir,
        repeat: this.repeat,
      }),
    );
  }
}

export default LiveTracking;
