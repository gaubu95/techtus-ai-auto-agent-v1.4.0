// Chạy TC bằng 1 lệnh, dùng cho mọi dự án:
//   npm test                                  hiện menu: dự án → bộ test (Full / Smoke / Regression) → môi trường (nếu có nhiều, gợi ý theo bộ) → test → account (nếu có nhiều) → Priority
//   npm test <dự án> <thư mục / file test>   vd. npm test my-project user   (Priority / account / môi trường: PRIORITY=P1,P2 ROLE=user TEST_ENV=stg npm test …)
//   npm test <thư mục / file test>           dự án lấy PROJECT trong .env gốc
//   SMOKE=<file smoke .md> / REGRESSION=<file regression .md> npm test …   chỉ chạy các TC trong checklist (cột Trace; smoke cũ: bảng ghép .map.json đã duyệt); menu luôn hỏi chạy Full / Smoke / Regression, tự dò projects/<dự án>/release/*smoke*.md, *regression*.md
//   npm run flaky [giống npm test]            chạy mỗi TC 3 lần → Ổn định PASS / Ổn định FAIL / Chập chờn (nghiệm thu script mới)
// <dự án> = tên thư mục projects/<dự án>/ (có config.json)
// 1. Dự án đăng nhập tay (manual): kiểm tra phiên đã lưu, hết hạn → chạy scripts/save-login.ts cho tester đăng nhập
// 2. Chạy playwright test (tham số còn lại chuyển nguyên cho Playwright) — bước đầu là common/tests/auth.setup.ts lấy phiên mới
// 3. Lưới an toàn: tìm + xoá data test còn sót của lần chạy này (scripts/sweep.ts), ghi kết quả lên report
// 4. Mở report mới nhất (chạy lặp: in + lưu bảng chập chờn report/flaky-<giờ>.md)
import fs from 'fs';
import path from 'path';
import readline from 'readline/promises';
import { spawnSync } from 'child_process';
import { vietnameseErrorLines } from '../common/tc/error-language';
import { classifyFailures, readBugs, summaryLines } from '../common/tc/known-bugs';
import { currentAccount, isAutoLogin, listProjects, loadProjectConfig, projectDir, projectEnvs, runDefaults, runEnvLabel, usedRoles } from '../project-config';
import { ensureSession } from '../common/utils/session';
import { slowMoMs } from '../common/utils/slow-mo';
import { findChecklists, priorityPlan, smokePlan } from '../common/tc/priority';
import { resolveTestTarget } from '../common/tc/test-target';
import { checkSite } from '../common/tc/site-check';
import { flakySummary, REPEAT } from '../common/tc/flaky';
import { readSmoke } from '../common/tc/smoke-file';
import { hasTrace } from '../common/tc/checklist-trace';
import { syncCheck, hasSnapshot } from '../common/tc/sheet-sync';
import { checkTraceLock, printTraceIssues } from '../common/tc/trace-lock';
import { getSheetLink, setSheetLink, SHEET_URL, type SheetKind } from '../common/tc/sheet-link';
import { colName } from '../common/tc/round-header';
import { askTester } from '../common/tc/tester-name';
import { listRuns } from '../common/tc/run-results';
import { planRounds, planSheetWrite, testerCellConfirmed, verifyRounds, writeSheet } from '../common/tc/sheet-write';
import { sheetsConnector, SHEETS_CONNECTOR_HOWTO } from '../common/tc/connector-check';
import { writeIndex } from '../common/project-index';

const PRIORITIES = ['P1', 'P2', 'P3', 'P4'];

const run = (cmd: string, args: string[]) => spawnSync(cmd, args, { stdio: 'inherit' }).status ?? 1;

/** Hiện danh sách đánh số, trả về mục được chọn (Enter = mục mặc định). */
async function choose(title: string, items: { value: string; label: string }[], defaultIndex: number) {
  console.log(`\n${title}`);
  items.forEach((it, i) => console.log(`  ${i + 1}. ${it.label}`));
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  while (true) {
    const ans = (await rl.question(`Nhập số (Enter = ${defaultIndex + 1}): `)).trim();
    const i = ans === '' ? defaultIndex : Number(ans) - 1;
    if (items[i]) { rl.close(); return items[i].value; }
    console.log('Số không có trong danh sách, nhập lại.');
  }
}


const KIND_LABEL = { smoke: 'Smoke', regression: 'Regression' } as const;

/**
 * Bộ Smoke / Regression chưa có file checklist → hỏi tạo bằng cách nào (không tự chạy bộ khác):
 *   1. AI tạo bằng MCP ai-qc-framework (in sẵn câu chat, thoát để AI làm)  2. tạo tay: sinh file khung rồi thoát để tester điền  3. dùng file từ công cụ khác: nhập đường dẫn, kiểm cột rồi chép vào release/
 * Trả về đường dẫn file checklist dùng được (chỉ nhánh 3); các nhánh còn lại thoát.
 */
async function missingChecklist(kind: keyof typeof KIND_LABEL): Promise<string> {
  const label = KIND_LABEL[kind];
  const dir = path.join(projectDir(), 'release');
  console.log(`\nDự án ${process.env.PROJECT} chưa có file ${label} checklist trong ${path.relative(process.cwd(), dir)}/ (tên file phải có chữ "${kind}").`);
  const how = await choose(`Tạo ${label} checklist bằng cách nào:`, [
    { value: 'mcp', label: kind === 'smoke' ? 'Nhờ AI tạo bằng MCP (skill smoke-test-checklist, có cột Trace) từ file TC full' : 'Nhờ AI tạo từ file TC full (MCP ai-qc-framework chưa có skill regression — AI tự dựng theo cột Trace, tester cần duyệt)' },
    { value: 'manual', label: 'Tôi tự tạo tay (AI sinh sẵn file khung, tôi điền)' },
    { value: 'other', label: 'Tôi đã có file từ công cụ khác (nhập đường dẫn)' },
  ], 0);
  if (how === 'mcp') {
    console.log(`\n👉 Chat với AI để tạo file, xong chạy lại npm test:\n   Tạo ${label} checklist cho dự án ${process.env.PROJECT} bằng MCP, lưu vào projects/${process.env.PROJECT}/release/ (mỗi dòng 1 TC P1/P2, cột Trace = ID TC gốc)`);
    process.exit(0);
  }
  if (how === 'manual') {
    const file = path.join(dir, `${process.env.PROJECT}-${kind}-checklist.md`);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(file)) {
      const pre = kind === 'smoke' ? 'SMK' : 'REG';
      fs.writeFileSync(file, `# ${label} Checklist — ${process.env.PROJECT}\n\nMỗi dòng 1 TC (P1/P2). Cột Trace = ID TC trong file TC full (đúng 1 ID/dòng). Cột Function/Screen = tên màn (để phân biệt mã TC trùng giữa các màn).\nID dạng ${pre}-<MÀN>-<số>, vd. ${pre}-TAG-001.\n\n| ID | Function/Screen | Category | Sub-Category | Main Case | Trace |\n|---|---|---|---|---|---|\n`);
    }
    console.log(`\nĐã tạo file khung: ${path.relative(process.cwd(), file)}\n   Điền các dòng (ID ${kind === 'smoke' ? 'SMK' : 'REG'}-…, màn, Main Case, Trace = ID TC), lưu file rồi chạy lại npm test.`);
    run('open', ['-a', 'Visual Studio Code', file]) === 0 || run('open', [file]);
    process.exit(0);
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const given = (await rl.question('Đường dẫn file checklist (.md): ')).trim().replace(/^['"]|['"]$/g, '');
  rl.close();
  const src = path.resolve(given);
  if (!given || !fs.existsSync(src)) { console.error(`❌ Không thấy file: ${given || '(để trống)'}`); process.exit(1); }
  let rows: ReturnType<typeof readSmoke>;
  try { rows = readSmoke(src); } catch (e) { console.error(`❌ ${(e as Error).message}\n   File cần bảng có cột ID (SMK-… / REG-…), Function/Screen và Trace.`); process.exit(1); }
  if (!hasTrace(rows)) { console.error(`❌ File chưa dùng được: ${rows.length ? 'có dòng thiếu cột Trace (ID TC gốc)' : 'không có dòng nào có ID SMK-… / REG-…'}. Bổ sung rồi chạy lại.`); process.exit(1); }
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.basename(src).toLowerCase().includes(kind) ? path.join(dir, path.basename(src)) : path.join(dir, `${kind}-${path.basename(src)}`);
  if (path.resolve(dest) !== src) fs.copyFileSync(src, dest);
  console.log(`Đã dùng file: ${path.relative(process.cwd(), dest)} (${rows.length} dòng)`);
  return dest;
}

/** Thư mục + file .spec.ts trong projects/<dự án>/tests/ (bỏ seed), đường dẫn tương đối. */
function listTests(dir: string, base = dir): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(e => {
    const rel = path.relative(base, path.join(dir, e.name));
    if (e.isDirectory()) return [rel + '/', ...listTests(path.join(dir, e.name), base)];
    return e.name.endsWith('.spec.ts') && e.name !== 'seed.spec.ts' ? [rel] : [];
  });
}

/** Lấy mặc định chạy test (RUN_DEFAULTS chung + config.json → defaults của dự án) cho HEADED / SLOWMO khi chưa đặt biến môi trường. Trả true nếu đã dùng mặc định */
function applyRunDefaults(project: ReturnType<typeof loadProjectConfig>): boolean {
  const d = runDefaults(project);
  let used = false;
  if (process.env.HEADED === undefined && typeof d.headed === 'boolean') { process.env.HEADED = d.headed ? '1' : '0'; used = true; }
  if (process.env.HEADED === '1' && process.env.SLOWMO === undefined && typeof d.slowmo === 'number') { process.env.SLOWMO = String(d.slowmo); used = true; }
  return used;
}

/**
 * Hỏi chạy bộ nào TRƯỚC khi chạy: Full / Smoke / Regression. Kết quả chỉ ghi vào đúng file + đúng Google Sheet của bộ đó
 * (Smoke → file / Sheet smoke, Regression → file / Sheet regression, Full → file TC full / Sheet function). Đã đặt SMOKE / REGRESSION thì không hỏi.
 */
async function pickSuite() {
  // Luôn hỏi chạy bộ nào TRƯỚC khi chạy: kết quả chỉ ghi vào đúng file của bộ đó (Smoke → file smoke, Regression → file regression, Full → file TC full)
  if (!process.env.SMOKE && !process.env.REGRESSION) {
    const smokes = findChecklists('smoke');
    const regs = findChecklists('regression');
    const rel = (f: string) => path.relative(process.cwd(), f);
    const picked = await choose('Chạy bộ test nào:', [
      { value: 'full', label: 'Full — TC trong file TC đầy đủ (kết quả ghi vào file TC full)' },
      ...(smokes.length ? smokes : [{ file: '', ready: false }]).map(m => ({ value: `smoke:${m.file}`, label: m.file ? `Smoke — ${rel(m.file)} (kết quả ghi vào file smoke)${m.ready ? '' : '  ⚠️ chưa có cột Trace / bảng ghép'}` : 'Smoke — chưa có file smoke (sẽ hỏi cách tạo)' })),
      ...(regs.length ? regs : [{ file: '', ready: false }]).map(m => ({ value: `regression:${m.file}`, label: m.file ? `Regression — ${rel(m.file)} (kết quả ghi vào file regression)${m.ready ? '' : '  ⚠️ chưa có cột Trace'}` : 'Regression — chưa có file regression (sẽ hỏi cách tạo)' })),
    ], 0);
    const [kind, ...rest] = picked.split(':');
    const file = rest.join(':');
    const chosen = kind !== 'full' && !file ? await missingChecklist(kind as keyof typeof KIND_LABEL) : file;
    if (kind === 'smoke') process.env.SMOKE = chosen;
    if (kind === 'regression') process.env.REGRESSION = chosen;
  }
}

(async () => {
  const flaky = process.argv.includes('--flaky');
  const args = process.argv.slice(2).filter(a => a !== '--flaky');

  if (args.length === 0) {
    // Không ghi gì → menu chọn dự án, rồi chọn test
    const projects = listProjects();
    const items = projects.map(p => ({
      value: p,
      label: `${p.padEnd(12)} — ${JSON.parse(fs.readFileSync(path.join(projectDir(p), 'config.json'), 'utf-8')).name}${p === process.env.PROJECT ? '   (đang dùng trong .env)' : ''}`,
    }));
    process.env.PROJECT = await choose('Chọn dự án:', items, Math.max(0, projects.indexOf(process.env.PROJECT ?? '')));
    await pickSuite();
    // Chọn môi trường TRƯỚC khi đọc config (loadProjectConfig) để tài khoản .env.<môi trường> được nạp ngay từ đầu
    const raw = JSON.parse(fs.readFileSync(path.join(projectDir(), 'config.json'), 'utf-8'));
    const envs = projectEnvs(raw);
    if (envs.length > 1) {
      // Hỏi môi trường SAU khi đã chọn bộ test, kèm gợi ý: Full thường chạy Dev / QA, Smoke và Regression thường chạy STG
      const suite = process.env.SMOKE ? 'Smoke' : process.env.REGRESSION ? 'Regression' : 'Full';
      const isStg = (e: string) => /stg|stag/i.test(e);
      const rec = suite === 'Full' ? envs.find(e => !isStg(e)) : envs.find(isStg);
      process.env.TEST_ENV = await choose(`Chạy ${suite} trên môi trường nào (thường: Full → Dev / QA, Smoke và Regression → STG):`, envs.map(e => ({ value: e, label: `${e.toUpperCase().padEnd(5)} — ${raw.environments[e].baseURL}${e === rec ? `   (gợi ý cho ${suite})` : ''}` })), Math.max(0, envs.indexOf(rec ?? process.env.TEST_ENV ?? '')));
    }
    // Smoke / Regression: các TC do file checklist quyết định, không hỏi chọn thư mục test (chọn 1 thư mục sẽ làm các dòng checklist của màn khác thành "không có trong lượt chạy")
    if (!process.env.SMOKE && !process.env.REGRESSION) {
      const tests = listTests(path.join(projectDir(), 'tests'));
      const picked = await choose('Chọn test cần chạy:', [{ value: '', label: 'Tất cả' }, ...tests.map(t => ({ value: t, label: t }))], 0);
      if (picked) args.push(picked);
    }
    const roles = usedRoles(loadProjectConfig());
    if (roles.length > 1) process.env.ROLE = await choose('Chạy bằng account:', roles.map(r => ({ value: r, label: r })), 0);
    if (!process.env.SMOKE && !process.env.REGRESSION) process.env.PRIORITY = await choose(
      'Chạy TC Priority nào:',
      [{ value: '', label: 'Tất cả' }, ...[1, 2, 3].map(n => ({ value: PRIORITIES.slice(0, n).join(','), label: `${PRIORITIES.slice(0, n).join(' + ')}${n === 1 ? '  (Smoke)' : ''}` }))],
      0,
    );
    // Tester không đọc được script → cần xem trình duyệt để biết bước có đúng không; script đã verify (Smoke / Regression) thì chọn chạy ngầm
    // HEADED đã đặt sẵn (HEADED=1 / HEADED=0) hoặc có mặc định (RUN_DEFAULTS chung / config.json → defaults) thì không hỏi lại
    applyRunDefaults(loadProjectConfig());
    if (process.env.HEADED === undefined) {
      process.env.HEADED = await choose(
        'Chạy hiển thị trình duyệt hay chạy ngầm:',
        [
          { value: '1', label: 'Hiển thị trình duyệt  (lần đầu sau khi build script, hoặc chạy function — xem AI thao tác)' },
          { value: '0', label: 'Chạy ngầm  (script đã verify: Smoke / Regression)' },
        ],
        0,
      );
    }
    // Hiển thị trình duyệt mà chưa chọn tốc độ (SLOWMO đã đặt sẵn thì không hỏi lại): chạy chậm để người xem kịp theo dõi (mặc định mỗi thao tác chờ thêm 2 giây)
    if (process.env.HEADED === '1' && process.env.SLOWMO === undefined) {
      process.env.SLOWMO = await choose(
        'Tốc độ thao tác:',
        [
          { value: '2000', label: 'Chậm để xem  (mỗi thao tác chờ thêm 2 giây — để mắt người kịp nhìn)' },
          { value: '4000', label: 'Chậm hơn  (mỗi thao tác chờ thêm 4 giây — trình chiếu / giải thích từng bước)' },
          { value: '0', label: 'Nhanh  (không chờ thêm)' },
        ],
        0,
      );
    }
  }

  // Tham số đầu là tên dự án nếu có projects/<tên>/config.json. Gán vào PROJECT để
  // playwright test / save-login (chạy sau) dùng đúng dự án — .env không ghi đè giá trị đã có.
  if (args[0] && listProjects().includes(args[0])) process.env.PROJECT = args.shift();
  // Tên là thư mục trong projects/ nhưng chưa có config.json (dự án mới chưa tạo xong): báo rõ, KHÔNG để rơi xuống thành bộ lọc test
  // rồi chạy nhầm dự án mặc định trong .env gốc.
  if (args[0] && !args[0].startsWith('-') && fs.existsSync(path.join(__dirname, '..', 'projects', args[0])) && !fs.existsSync(path.join(__dirname, '..', 'projects', args[0], 'config.json'))) {
    console.error(`❌ projects/${args[0]}/ chưa có config.json nên chưa phải dự án chạy được.\n   Tạo khung dự án: npm run new-project ${args[0]}\n   Dự án đang có: ${listProjects().join(', ')}`);
    process.exit(1);
  }
  // `npm test … -- --grep CM-001` (quên `--`): npm nuốt chữ --grep (đặt npm_config_grep=true), để lại CM-001 như 1 tham số thường
  // → tham số không phải file / thư mục test chính là từ khoá lọc
  if (process.env.npm_config_grep && !args.some(a => a.startsWith('--grep') || a === '-g')) {
    const i = args.findIndex(a => !a.startsWith('-') && !fs.existsSync(path.join(projectDir(), 'tests', a)));
    if (i >= 0) args.push(`--grep=${args.splice(i, 1)[0]}`);
  }
  // Gõ thẳng `npm test <dự án> <màn>` trong terminal: vẫn hỏi chạy Smoke / Regression / Full trước khi chạy (AI chạy hộ / lượt chạy lọc `--grep` / FULL=1 thì không hỏi)
  if (process.stdin.isTTY && !flaky && !process.env.FULL && !process.env.SMOKE && !process.env.REGRESSION && !args.some(a => a.startsWith('--grep') || a === '-g')) await pickSuite();
  const project = loadProjectConfig();
  // Bản đồ dự án (index.md): sinh lại nếu cấu trúc đổi (thêm màn / script / kho), không bao giờ chặn lượt chạy
  try { writeIndex(process.env.PROJECT!); } catch { /* chỉ là tài liệu tra cứu */ }
  const fromDefault = applyRunDefaults(project);
  // WRITE_SHEET=1 / 0: tester đã chọn có ghi kết quả lên Google Sheet không (AI chạy hộ truyền sau khi hỏi tester); chưa đặt thì theo mặc định dự án, mặc định chung là hỏi
  const wantSheet = process.env.WRITE_SHEET === '1' ? true : process.env.WRITE_SHEET === '0' ? false : runDefaults(project).writeSheet;
  // WRITE_FILE=1 / 0: tester đã chọn có ghi kết quả vào file TC ngay sau lượt chạy không (AI chạy hộ truyền sau khi hỏi tester); chưa đặt thì theo mặc định (chung: tự ghi)
  const wantFile = process.env.WRITE_FILE === '1' ? true : process.env.WRITE_FILE === '0' ? false : runDefaults(project).writeFile;
  // Không có bàn phím (AI chạy hộ): menu không hiện được nên KHÔNG tự chọn thay tester. Còn thiếu câu trả lời nào thì dừng và nêu hết một lượt,
  // AI hỏi tester trong MỘT hộp chọn rồi chạy lại với các biến bên dưới
  if (!process.stdin.isTTY && !flaky && !args.some(a => a.startsWith('--grep') || a === '-g')) {
    const missing: string[] = [];
    const suiteSet = !!(process.env.FULL || process.env.SMOKE || process.env.REGRESSION);
    if (!suiteSet) missing.push('chạy bộ nào: Full (TC đầy đủ), Smoke hay Regression → đặt FULL=1 (hoặc SMOKE=<file smoke .md> / REGRESSION=<file regression .md>)');
    const kindNow = process.env.SMOKE ? 'smoke' : process.env.REGRESSION ? 'regression' : 'function';
    if (wantSheet === null && getSheetLink(kindNow as SheetKind)) missing.push('có ghi kết quả lên Google Sheet không (dự án có link Sheet) → đặt WRITE_SHEET=1 (ghi) hoặc WRITE_SHEET=0 (không ghi)');
    if (kindNow === 'function' && !process.env.TESTER_NAME && wantFile !== false) missing.push('điền gì vào ô 試験者 của Round (tên người test) → đặt TESTER_NAME="Tên người test"');
    if (missing.length) {
      console.error(`❌ Còn thiếu lựa chọn của tester, hỏi tester (gộp trong một hộp chọn) rồi chạy lại:\n${missing.map(m => `   - ${m}`).join('\n')}`);
      process.exit(1);
    }
  }
  // Sheet trên Google đã đổi so với lần tester xác nhận file trên máy khớp Sheet? Chỉ cảnh báo (không chặn, im lặng nếu chưa có mốc / chưa đăng nhập Google / không có mạng)
  if (hasSnapshot()) {
    try {
      const sync = await syncCheck({ timeoutMs: 20_000, autoLogin: false });
      const stale = sync.diffs.filter(d => !d.baseline && d.added.length + d.removed.length + d.changed.length);
      if (stale.length) console.log(`⚠️ Google Sheet đã đổi so với file trên máy: ${stale.map(d => `${d.label} (sửa ${d.changed.length}, thêm ${d.added.length}, xoá ${d.removed.length})`).join('; ')}. Xem chi tiết: npm run sync-check ${process.env.PROJECT}`);
    } catch { /* không kiểm được Sheet lúc này — bỏ qua, lượt chạy vẫn tiếp tục */ }
  }
  console.log(`Dự án: ${process.env.PROJECT}${runEnvLabel(project)} (${project.baseURL})${process.env.ROLE ? ` · account ${process.env.ROLE}` : ''}${process.env.PRIORITY ? ` · Priority ${process.env.PRIORITY}` : ''}`);
  // Chạy lặp 3 lần (npm run flaky) không tự chậm: chờ thêm mỗi thao tác làm lượt chạy lặp rất lâu. Tester đã chọn tốc độ (menu / SLOWMO) thì giữ nguyên.
  if (flaky && process.env.SLOWMO === undefined) process.env.SLOWMO = '0';
  // Chế độ trình duyệt: tester không đọc được script nên cần biết đang chạy ngầm hay hiển thị. Chưa chọn (AI / lệnh gọi thẳng, không qua menu) → ngầm, nói rõ cách bật
  console.log((process.env.HEADED === '1' ? 'Trình duyệt: hiển thị' : process.env.HEADED === '0' ? 'Trình duyệt: chạy ngầm' : 'Trình duyệt: chạy ngầm (chưa chọn) — muốn xem AI thao tác: HEADED=1 npm test …') + (fromDefault ? ' (theo mặc định — đổi ở project-config.ts → RUN_DEFAULTS hoặc config.json → defaults)' : ''));
  if (process.env.HEADED !== '1' && Number(process.env.SLOWMO) > 0) console.log('Tốc độ: SLOWMO chỉ áp dụng khi hiện trình duyệt (HEADED=1) — lượt này chạy ngầm nên bỏ qua, chạy nhanh như bình thường');
  if (slowMoMs() > 0) console.log(`Tốc độ: chậm — mỗi thao tác chờ thêm ${slowMoMs() / 1000} giây (chạy lâu hơn bình thường; bỏ bằng SLOWMO=0)`);
  // Mục đích + phạm vi lượt chạy → đầu report. Tự suy ra từ lựa chọn; ghi đè được: RUN_PURPOSE="Chạy lại TC fail" npm test …
  const target = args.find(a => !a.startsWith('-'));
  // `<màn>` là regex khớp đường dẫn đầy đủ trong Playwright: đổi thành đường dẫn tuyệt đối trong tests/ để không khớp nhầm tên dự án (common/tc/test-target.ts)
  if (target) args[args.indexOf(target)] = resolveTestTarget(path.join(projectDir(), 'tests'), target);
  const prio = (process.env.PRIORITY ?? '').split(',').map(p => p.trim().toUpperCase()).filter(Boolean);
  process.env.RUN_PURPOSE ??=
    target?.includes('_trial') ? 'Trial'
    : process.env.SMOKE ? 'Smoke (checklist)'
    : process.env.REGRESSION ? 'Regression (checklist)'
    : prio.length === 1 && prio[0] === 'P1' ? 'Smoke (P1)'
    : prio.length ? `Regression (${prio.join(' + ')})`
    : target ? 'Chạy riêng'
    : 'Toàn bộ';
  process.env.RUN_SCOPE ??= target ? `${target.endsWith('.ts') ? '1 file' : 'thư mục'} (${target})` : 'mọi màn';
  const checklist = process.env.SMOKE ?? process.env.REGRESSION;
  if (process.env.SMOKE && process.env.REGRESSION) { console.error('❌ Đặt cả SMOKE và REGRESSION — chỉ chọn một bộ cho mỗi lượt chạy.'); process.exit(1); }
  if (checklist) {
    // Smoke / Regression theo checklist: chỉ chạy các TC trong checklist (cột Trace, hoặc bảng ghép .map.json đã duyệt với smoke cũ). 0 TC → dừng, không chạy rỗng
    if (process.env.PRIORITY) console.log(`⚠️ Có cả checklist và PRIORITY — dùng checklist, bỏ qua PRIORITY=${process.env.PRIORITY}`);
    try {
      const plan = smokePlan(checklist, target);
      console.log(`${process.env.SMOKE ? 'Smoke' : 'Regression'} theo checklist (${path.basename(checklist)}): ${plan.run.length} TC sẽ chạy${plan.byHand.length ? ` · ${plan.byHand.length} dòng chạy tay (${plan.byHand.join(', ')})` : ''}${plan.noScript.length ? ` · ${plan.noScript.length} AUTO chưa có script (${plan.noScript.join(', ')})` : ''}${plan.notAuto.length ? ` · ${plan.notAuto.length} không còn là AUTO (${plan.notAuto.join(', ')})` : ''}${plan.noSpecFile.length ? ` · chưa có file test cho màn: ${plan.noSpecFile.join(', ')}` : ''}`);
      if (plan.skippedFiles.length) console.log(`⚠️ File test thiếu dòng "// screen:" nên không ghép được với checklist, bị loại khỏi lượt này: ${plan.skippedFiles.join(', ')}`);
      if (plan.grep) args.push(`--grep=${plan.grep}`);
      // Checklist cũ hơn file TC (TC đổi nội dung / AUTO↔MANUAL / mất): chỉ cảnh báo, không chặn — tester rà rồi `npm run checklist-check <dự án> <file> accept`
      try {
        const rowsNow = readSmoke(path.resolve(checklist));
        const stale = hasTrace(rowsNow) ? checkTraceLock(path.resolve(checklist), rowsNow) : [];
        if (stale?.length) { console.log('⚠️ Checklist có thể đã cũ so với file TC (kết quả lượt này vẫn ghi bình thường):'); printTraceIssues(stale, console.log); console.log(`   Rà xong thì: npm run checklist-check ${process.env.PROJECT} ${path.relative(process.cwd(), checklist)} accept`); }
        else if (!stale) console.log(`ℹ️ Checklist chưa có mốc xác nhận (để được báo khi TC đổi): npm run checklist-check ${process.env.PROJECT} ${path.relative(process.cwd(), checklist)} accept`);
      } catch { /* không đọc được checklist ở bước cảnh báo: smokePlan ở trên đã báo lỗi nếu có */ }
    } catch (e) {
      console.error(`❌ ${(e as Error).message}`);
      process.exit(1);
    }
  } else if (process.env.PRIORITY) {
    // Lọc Priority chỉ lấy TC AUTO có script; báo trước khi chạy để lượt "Smoke" không âm thầm chạy 0 TC. Lỗi (0 TC) → dừng, không chạy rỗng
    try {
      const plan = priorityPlan(process.env.PRIORITY, target);
      console.log(`Lọc Priority ${process.env.PRIORITY}: ${plan.run.length} TC sẽ chạy${plan.manual.length ? ` · ${plan.manual.length} MANUAL bỏ qua` : ''}${plan.noScript.length ? ` · ${plan.noScript.length} AUTO chưa có script (${plan.noScript.join(', ')})` : ''}`);
      if (plan.skippedFiles.length) console.log(`⚠️ File test thiếu dòng "// screen:" nên không lọc được Priority, bị loại khỏi lượt này: ${plan.skippedFiles.join(', ')}`);
      if (plan.grep) args.push(`--grep=${plan.grep}`);
    } catch (e) {
      console.error(`❌ ${(e as Error).message}`);
      process.exit(1);
    }
  }
  // Canvas: common/tests/auth.setup.ts tự đăng nhập mới đầu lượt. Manual: kiểm phiên trước, hết hạn → mở Chrome cho tester đăng nhập
  if (!isAutoLogin(project) && !(await ensureSession(project))) process.exit(1);
  // Dự án tự đăng nhập mà .env chưa có tài khoản: dừng ngay, khỏi mở trình duyệt rồi mới lỗi ở bước đăng nhập kèm một loạt lỗi phụ
  if (isAutoLogin(project)) {
    const account = currentAccount(project);
    if (!process.env[account.user] || !process.env[account.password]) {
      console.error(`❌ Chưa điền tài khoản ${account.user} / ${account.password} trong projects/${process.env.PROJECT}/.env.\n   Điền xong kiểm bằng: npm run login-check ${process.env.PROJECT}`);
      process.exit(1);
    }
  }

  const viet = vietnameseErrorLines(projectDir());
  if (viet.length) console.log(`⚠️ ${viet.length} câu lỗi trong script đang viết tiếng Việt, sẽ hiện tiếng Việt trên báo cáo (quy ước: tiếng Anh, rules/report-evidence.md):\n${viet.slice(0, 5).map(h => `   ${h.file}:${h.line}`).join('\n')}${viet.length > 5 ? '\n   …' : ''}`);

  const started = new Date();
  const flakyJson = path.join(projectDir(), 'report', 'flaky-report.json');
  // Tên file bảng chạy lặp theo giờ máy (trước đây theo giờ UTC → lệch 7 tiếng, khó tìm)
  const p2 = (n: number) => String(n).padStart(2, '0');
  const stamp = `${started.getFullYear()}${p2(started.getMonth() + 1)}${p2(started.getDate())}-${p2(started.getHours())}${p2(started.getMinutes())}`;
  const flakyMd = path.join(projectDir(), 'report', `flaky-${stamp}.md`);
  if (flaky) {
    // Bảng tiến độ (common/reporter/live-tracking.ts) ghi đường dẫn bảng kết quả này khi chạy xong
    process.env.LIVE_RESULT_FILE = flakyMd;
    // Reporter riêng: kết quả từng lần chạy (report HTML / report.json của lượt thường không bị ghi đè)
    args.push(`--repeat-each=${REPEAT}`, '--reporter=list,json,./common/reporter/live-tracking.ts');
    process.env.PLAYWRIGHT_JSON_OUTPUT_NAME = flakyJson;
  }
  // Mở file trong VS Code (tester xem), không có VS Code thì app mặc định
  const openFile = (f: string) => run('open', ['-a', 'Visual Studio Code', f]) === 0 || run('open', [f]) === 0;
  // Mở bảng tiến độ ngay khi bắt đầu (common/reporter/live-tracking.ts ghi đè nội dung khi Playwright chạy)
  const live = path.join(projectDir(), 'report', 'LIVE_TRACKING.md');
  fs.mkdirSync(path.dirname(live), { recursive: true });
  fs.writeFileSync(live, `# ⏳ Đang khởi động — ${project.name}\n\n*${started.toLocaleTimeString('vi-VN', { hour12: false })} · đăng nhập + chuẩn bị, bảng tiến độ hiện khi TC đầu tiên chạy*\n`);
  openFile(live);
  // Danh sách lượt chạy chưa dọn data (report/.unswept-runs.json): lượt bị tắt ngang (Ctrl+C, máy ngủ, tiến trình bị tắt) không tới được
  // bước dọn ở dưới → lượt sau dọn bù từ giờ bắt đầu của lượt cũ nhất còn trong danh sách (13/10: 7 category sót từ các lượt bị tắt ngang)
  const unsweptFile = path.join(projectDir(), 'report', '.unswept-runs.json');
  const unswept: string[] = fs.existsSync(unsweptFile) ? JSON.parse(fs.readFileSync(unsweptFile, 'utf-8')) : [];
  unswept.push(started.toISOString());
  fs.writeFileSync(unsweptFile, JSON.stringify(unswept));
  // Site vào được không: nói bằng 1 câu tiếng Việt trước khi Playwright chạy, và nhắc lại nếu lượt chạy fail (chỉ cảnh báo, không chặn — Node không dùng proxy của hệ thống như Chrome)
  const site = await checkSite(project, `projects/${process.env.PROJECT}`);
  if (!site.ok) console.log(`⚠️ ${site.message}\n   Vẫn thử chạy; nếu dừng ngay ở bước đăng nhập thì đây là nguyên nhân.`);
  const status = run('npx', ['playwright', 'test', ...args]);
  if (!site.ok && status !== 0) console.log(`\n⚠️ Nhắc lại: ${site.message}`);
  if (project.sample && status !== 0) console.log(`\nDự án mẫu: vài TC Failed ở đây là cố ý, không phải cài sai. Xem projects/${process.env.PROJECT}/knowledge/project.md.`);
  // Dự án đã có file bug: tách TC Failed đã có bug (đang chờ dev) khỏi TC Failed mới. Chỉ in thêm, không đổi mã thoát. Bỏ qua dự án mẫu và lượt chạy lặp.
  if (status !== 0 && !flaky && !project.sample) {
    try {
      const { items } = classifyFailures();
      if (readBugs().length && items.length) console.log(`\nTC Failed theo file bug của dự án:\n${summaryLines(items).join('\n')}`);
    } catch { /* không đọc được file bug / results.json: bỏ qua, chỉ là thông tin thêm */ }
  }
  // Lưới an toàn: tìm + xoá data test do các lượt chưa dọn (gồm lượt này) tạo mà còn sót, ghi kết quả lên đầu report
  const sweepFrom = [...unswept].sort()[0];
  if (run('npx', ['tsx', 'scripts/sweep.ts', sweepFrom, new Date().toISOString()]) === 0) fs.writeFileSync(unsweptFile, '[]');
  const reportDir = path.join(projectDir(), 'report');
  if (flaky) {
    if (!fs.existsSync(flakyJson)) process.exit(status);
    const md = flakySummary(flakyJson);
    fs.writeFileSync(flakyMd, md.join('\n') + '\n');
    console.log('\n' + md.join('\n') + `\n\nĐã lưu: ${flakyMd}`);
    // Mở bảng kết quả cho tester (như lượt thường mở report HTML): ưu tiên VS Code, không có thì app mặc định
    openFile(flakyMd);
    process.exit(status);
  }
  const reports = fs.existsSync(reportDir) ? fs.readdirSync(reportDir).filter(f => f.endsWith('.html')) : [];
  const latest = reports.map(f => path.join(reportDir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  if (latest) run('open', [latest]);
  // Hỏi SAU khi report đã mở để tester xem kết quả trước khi quyết định ghi
  if (!flaky) {
    // Mỗi lượt chạy xong (Full / Smoke / Regression) đều HỎI ghi kết quả: file nội bộ của đúng bộ đó, rồi Google Sheet. Không có bàn phím (AI chạy hộ) → chỉ in lệnh
    const kind = process.env.SMOKE ? 'smoke' : process.env.REGRESSION ? 'regression' : 'full';
    const file = checklist ? path.relative(process.cwd(), checklist.replace(/\.map\.json$/, '.md')) : '';
    const writeArgs = checklist ? ['tsx', 'scripts/smoke-result.ts', process.env.PROJECT!, file] : ['tsx', 'scripts/fill-result.ts', process.env.PROJECT!, ...(prio.length ? ['--allow-partial'] : [])];
    const where = checklist ? `file ${kind} (${file})` : 'file TC full (Round mới)';
    // Câu lệnh ghi lại sau: kèm RUN_ID của đúng lượt này (lượt chạy sau sẽ đè report/results.json) và tên ô 試験者
    const runId = listRuns(path.join(projectDir(), 'report')).at(-1);
    const cmd = [
      !checklist && `TESTER_NAME="${process.env.TESTER_NAME || 'Tên người test'}"`,
      runId && `RUN_ID=${runId}`,
      checklist ? `npm run smoke-result ${process.env.PROJECT} ${file}` : `npm run fill-result ${process.env.PROJECT}${prio.length ? ' -- --allow-partial' : ''}`,
    ].filter(Boolean).join(' ');
    const d = runDefaults(project);
    const sheetHint = wantSheet === false
      ? 'Không ghi Google Sheet (tester đã chọn / mặc định dự án). Muốn ghi lượt này: chat "Ghi kết quả lượt vừa chạy lên Google Sheet".'
      : 'Tester chọn ghi lên Google Sheet: nhờ AI ghi (connector Google Sheets, README mục "TC lưu trên Google Sheet"), lập kế hoạch cho tester xác nhận rồi mới ghi.';
    if (!process.stdin.isTTY) {
      // AI chạy hộ (không có bàn phím): mặc định dự án ghi file → ghi luôn, không cần hỏi lại
      if (wantFile === true && !checklist && !process.env.TESTER_NAME) {
        // Ô 試験者 phải do tester chọn: AI hỏi tester tên điền vào, rồi chạy lại kèm TESTER_NAME
        console.log(`\nChưa ghi kết quả vì chưa biết điền gì vào ô 試験者 của Round. Hỏi tester tên người test rồi chạy: ${cmd}`);
      } else if (wantFile === true) {
        console.log(`\nGhi kết quả vào ${where} (theo mặc định):`);
        if (run('npx', writeArgs) !== 0) console.log(`⚠️ Chưa ghi được — xem lỗi trên rồi chạy lại: ${cmd}`);
      } else console.log(`\nGhi kết quả vào ${where}: ${cmd}`);
      console.log(sheetHint);
      // Smoke / Regression: dự án đặt writeSheet: true và đã có link → ghi luôn lên Sheet (chỉ 3 ô Result/Tester/Note của các dòng checklist)
      const autoLink = checklist && wantSheet === true ? getSheetLink(kind as SheetKind) : undefined;
      if (autoLink && run('npx', ['tsx', 'scripts/smoke-result.ts', process.env.PROJECT!, file, '--sheet', '--no-file']) !== 0) console.log(`⚠️ Chưa ghi trọn vẹn lên Sheet — xem lỗi trên.`);
    } else {
      const yesNo = (title: string) => choose(title, [{ value: 'y', label: 'Có' }, { value: 'n', label: 'Không' }], 0);
      let wrote = false;
      const writeLocal = async () => {
        if (!checklist) await askTester(); // tên điền vào ô 試験者 của Round (fill-result đọc lại từ TESTER_NAME, không hỏi lần hai)
        wrote = run('npx', writeArgs) === 0;
        if (!wrote) console.log(`⚠️ Chưa ghi được — xem lỗi trên (file Excel phải đóng) rồi chạy lại: ${cmd}`);
      };
      if (wantFile === true) { console.log(`Ghi kết quả vào ${where} (theo mặc định / lựa chọn của tester)`); await writeLocal(); }
      else if (wantFile === false) console.log(`Không ghi file (theo mặc định / lựa chọn của tester). Ghi sau bằng: ${cmd}`);
      else if (await yesNo(`Ghi kết quả lượt vừa chạy vào ${where}?${checklist ? ' (không ghi vào file TC full)' : ''}`) === 'y') await writeLocal();
      else console.log(`Bỏ qua. Ghi sau bằng: ${cmd}`);
      if (wantSheet === false) console.log(sheetHint);
      // writeSheet true vẫn đi qua kế hoạch + hỏi xác nhận bên dưới (ghi lên Sheet khó hoàn tác)
      else if (wantSheet === true || (await yesNo('Ghi kết quả lên Google Sheet?')) === 'y') {
        // Kiểm connector TRƯỚC khi xin link / nhờ AI: chưa nối thì nói rõ cách nối, không để tester gặp lỗi của `claude -p`
        const conn = sheetsConnector();
        if (conn === 'not-connected') {
          console.log(`\n⚠️ Chưa nối connector Google Sheets nên chưa ghi lên Sheet được. ${SHEETS_CONNECTOR_HOWTO}`);
          console.log(wrote ? `Kết quả đã nằm ở ${where}.` : `Kết quả chưa ghi ở đâu. Ghi vào file bằng: ${cmd}`);
          process.exit(status);
        }
        if (conn === 'unknown') {
          // Terminal không kiểm / không gọi được connector (lệnh `claude` chưa đăng nhập): ghi Sheet làm trong khung chat với AI, nơi có connector của ứng dụng Claude
          const sheetLink = getSheetLink(kind === 'full' ? 'function' : kind as SheetKind);
          console.log(`\nTừ cửa sổ này không kiểm / ghi được lên Google Sheet (lệnh \`claude\` chưa đăng nhập hoặc không có). Hãy ghi trong khung chat với AI (connector nối ở ứng dụng Claude). Chat:\n   Ghi kết quả lượt ${kind} vừa chạy của dự án ${process.env.PROJECT} lên Google Sheet${sheetLink ? `: ${sheetLink}` : ''}`);
          console.log(wrote ? `Kết quả đã nằm ở ${where}.` : `Kết quả chưa ghi ở đâu. Ghi vào file bằng: ${cmd}`);
          process.exit(status);
        }
        // Link Sheet của đúng bộ này (knowledge/project.md). Chưa có → xin tester; không có nữa → hỏi ghi vào file .md
        const sheetKind: SheetKind = kind === 'full' ? 'function' : kind;
        let link = getSheetLink(sheetKind);
        if (!link) {
          const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
          const given = (await rl.question(`\nChưa có link Google Sheet của bộ ${kind}. Dán link Sheet (Enter nếu không có): `)).trim();
          rl.close();
          if (given && !SHEET_URL.test(given)) console.log('⚠️ Link không đúng dạng https://docs.google.com/spreadsheets/d/… — coi như chưa có link.');
          else if (given) { link = given; setSheetLink(sheetKind, given); console.log(`Đã lưu link vào projects/${process.env.PROJECT}/knowledge/project.md`); }
        }
        if (link && checklist) {
          // Smoke / Regression: tab theo mẫu công ty (khối Result | Tester | Note, dòng theo ID) — chỉ ghi 3 ô của các dòng trong checklist, có đọc lại đối chiếu
          // (khác Full TC: không có Round / ô gộp, nên không cần bước kế hoạch riêng)
          console.log(`\nGhi kết quả ${kind} lên Google Sheet: ${link}`);
          const ok = run('npx', ['tsx', 'scripts/smoke-result.ts', process.env.PROJECT!, file, '--sheet', '--no-file']) === 0;
          if (ok && await yesNo('Mở Google Sheet để xem kết quả?') === 'y') run('open', [link]);
          if (!ok) console.log(`⚠️ Chưa ghi trọn vẹn lên Sheet — xem lỗi trên. Ghi lại: npx tsx scripts/smoke-result.ts ${process.env.PROJECT} ${file} --sheet --no-file`);
        } else if (link) {
          // Nhờ Claude (connector Google Sheets) ghi hộ: xem kế hoạch (chỉ đọc) → tester xác nhận → mới ghi
          const job = { project: process.env.PROJECT!, kind, link, checklist: file, tester: await askTester() };
          // Script tự đọc Sheet (phiên Google của tester; chưa đăng nhập thì mở Chrome) để tính Round mới nằm ở cột nào, không để AI tự chọn
          console.log('\nĐang đọc Sheet để xác định cột của Round mới…');
          const info = await planRounds(job);
          info.targets.forEach(t => console.log(`  ${t.sheet}: đã có ${t.layout.rounds.length} Round → ${t.layout.reuse ? 'cập nhật Round Auto của hôm nay' : `thêm Round mới "${t.layout.newTitle}"`} ở cột ${colName(t.layout.target)}–${colName(t.layout.target + t.layout.width - 1)}`));
          console.log('Đang nhờ AI lập kế hoạch ghi (chưa ghi gì)…');
          const plan = planSheetWrite(job, info);
          console.log(`\n${plan.text}\n`);
          if (!plan.ok || /CHƯA RÕ/.test(plan.text)) {
            console.log(`⚠️ Chưa ghi được lên Sheet. Chat với AI để ghi:\n   Ghi kết quả lượt ${kind} vừa chạy của dự án ${process.env.PROJECT} lên Google Sheet: ${link}`);
          } else if (await yesNo('Ghi đúng kế hoạch trên lên Google Sheet? (khó hoàn tác)') === 'y') {
            console.log('Đang ghi lên Sheet (vài phút)…');
            const w = writeSheet(job, plan.text, info);
            console.log(`\n${w.text}\n${w.ok ? '✅ Đã ghi xong.' : '⚠️ Ghi chưa trọn vẹn — mở Sheet kiểm tra trước khi ghi lại.'}`);
            // Đối chiếu bằng code: cột cũ không được đổi, Round mới phải có tiêu đề và kết quả
            if (w.ok && info.targets.length) {
              const bad = await verifyRounds(job, info);
              console.log(bad.length ? `⚠️ Đối chiếu Sheet sau khi ghi thấy chỗ lệch — mở Sheet kiểm tra, KHÔNG ghi lại cho đến khi xử lý:\n${bad.map(b => `   - ${b}`).join('\n')}` : '✅ Đối chiếu Sheet: cột cũ giữ nguyên, Round mới có tiêu đề và đủ kết quả.');
            }
            if (w.ok && !testerCellConfirmed(w.text)) console.log(`⚠️ AI chưa xác nhận đã đọc lại ô tester (試験者 / 試験日) của Round mới. Kiểm bằng: npm run sheet-check ${process.env.PROJECT}`);
            // Ghi xong HỎI có mở Sheet không (đồng ý mới mở) để tester kiểm màu / ô chọn Passed-Failed / đúng dòng
            if (await yesNo('Mở Google Sheet để xem kết quả?') === 'y') run('open', [link]);
          } else console.log('Không ghi lên Sheet.');
        } else if (wrote) {
          console.log(`Không có link Sheet → kết quả giữ ở ${where} (đã ghi ở trên).`);
        } else if (await yesNo(`Không có link Sheet. Ghi kết quả vào ${where} được không?`) === 'y') writeLocal();
        else console.log(`Không ghi gì lượt này. Ghi sau bằng: ${cmd}`);
      }
    }
  }
  process.exit(status);
})();
