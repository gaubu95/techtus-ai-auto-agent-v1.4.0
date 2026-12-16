// Từng màn của dự án đang ở bước nào, suy ra từ file thật trên máy (chỉ đọc, không ghi gì):
//   npm run status <dự án> [<màn>]
// Dùng khi mất phiên chat, đổi người làm hoặc chưa nhớ đã xong bước nào. Không thay cho các lệnh kiểm riêng (login-check, check-tc, tc-changes).
import fs from 'fs';
import path from 'path';
import { currentAccount, isAutoLogin, loadProjectConfig, pickProject, projectDir, tcMdPath, tcSheets, usesRounds } from '../project-config';
import { readTcMd, type TcRow } from '../common/tc/tc-md';
import { TC_ID_IN_TEST_TITLE } from '../common/tc/tc-id';
import { tcChanges } from '../common/tc/tc-changes';
import { otherProjectOf } from '../common/tc/tc-file';
import { readRoundState } from '../common/tc/result-file';

const exists = (p: string) => fs.existsSync(p);
const rel = (p: string) => path.relative(process.cwd(), p);
const listFiles = (dir: string, ext: string): string[] =>
  exists(dir) ? (fs.readdirSync(dir, { recursive: true }) as string[]).filter(f => f.endsWith(ext)).map(f => path.join(dir, f)) : [];

/** File có mục "Nhật ký duyệt" kèm ít nhất 1 dòng ghi chú (chỉ coi là đã duyệt khi có dòng này). Trả ngày ghi trên dòng đầu, hoặc 'có' nếu dòng không có ngày. */
function approval(file: string): { exists: boolean; approved?: string } {
  if (!exists(file)) return { exists: false };
  const text = fs.readFileSync(file, 'utf-8');
  const at = text.indexOf('## Nhật ký duyệt');
  if (at < 0) return { exists: true };
  const line = text.slice(at).split('\n').slice(1).find(l => /^\s*[-*]\s+\S/.test(l));
  return line ? { exists: true, approved: line.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? 'có' } : { exists: true };
}

const mark = (ok: boolean | undefined) => (ok ? '✅' : ok === false ? '⬜' : '➖');

(async () => {
  const { args } = pickProject(process.argv.slice(2));
  const only = args.find(a => !a.startsWith('-'));
  let project;
  try { project = loadProjectConfig(); } catch (e) { console.error(`❌ ${(e as Error).message}`); process.exit(1); }
  const dir = projectDir();
  const name = process.env.PROJECT!;
  console.log(`Dự án ${name} — trạng thái đọc từ file trên máy (không ghi gì)\n`);

  // Cấu trúc thư mục cũ: công cụ chỉ tìm trong _auto/ và knowledge/
  const oldLayout = !exists(path.join(dir, '_auto')) && ['elements', 'locators', 'pages', 'project.md'].some(n => exists(path.join(dir, n)));
  if (oldLayout) console.log(`⚠️  Dự án còn cấu trúc thư mục cũ (elements/, locators/, pages/ ở cấp trên cùng) nên các mục kho element / script bên dưới sẽ báo thiếu. Chuyển bằng: npm run migrate-layout ${name}\n`);

  // ⓪ Đăng nhập: .env có tài khoản chưa (không in giá trị)
  const envFile = path.join(dir, '.env');
  let loginLine: string;
  if (!exists(envFile)) loginLine = `⬜ chưa có projects/${name}/.env`;
  else if (isAutoLogin(project)) {
    const acc = currentAccount(project);
    loginLine = process.env[acc.user] && process.env[acc.password] ? '✅ .env đã có tài khoản' : `⬜ .env thiếu ${acc.user} / ${acc.password}`;
  } else loginLine = `${exists(path.join(dir, '.auth')) ? '✅' : '⬜'} đăng nhập tay (phiên lưu ở .auth/)`;
  // Chưa khai loggedInSign: kiểm đăng nhập chỉ dựa URL (rules/login.md). 30/10: 5 / 9 dự án trên máy chưa khai vì không bước nào điền
  if (!project.loggedInSign) loginLine += ' · ⚠️ chưa khai loggedInSign (build-script phần A đề xuất từ ảnh chụp)';
  const loginOk = loginLine.startsWith('✅');
  console.log(`⓪ Đăng nhập            ${loginLine}`);
  const tcFile = process.env[project.env.tcFile];
  const tcOwner = tcFile ? otherProjectOf(tcFile) : null;
  console.log(`① File TC Excel        ${tcOwner ? `⚠️ ${project.env.tcFile} trỏ tới file của dự án khác (projects/${tcOwner}/…), sửa trong .env` : tcFile && exists(tcFile) ? `✅ ${rel(path.resolve(tcFile))}` : `⬜ chưa có (${project.env.tcFile} trong .env)`}`);
  const elementFiles = listFiles(path.join(dir, '_auto', 'elements'), '.md');
  console.log(`④ Kho element          ${elementFiles.length ? `✅ ${elementFiles.length} file trong _auto/elements/` : '⬜ chưa có'}`);

  // TC đã đổi so với mốc lần dựng gần nhất (Yên: tc-changes)
  let changed: Record<string, number> = {};
  try {
    const c = tcChanges();
    if (c.baseline) changed = Object.fromEntries(c.changes.map(x => [x.sheet, x.added.length + x.removed.length + x.changed.length]));
  } catch { /* chưa có mốc / TC .md: bỏ qua */ }

  const lastRun = (() => {
    const f = path.join(dir, 'report', 'results.json');
    try { return exists(f) ? JSON.parse(fs.readFileSync(f, 'utf-8')) : undefined; } catch { return undefined; }
  })();
  const roundState = (() => { try { return readRoundState(); } catch { return { screens: {} } as ReturnType<typeof readRoundState>; } })();

  const screens = [...new Set(tcSheets(project).map(s => s.screen))].filter(s => !only || s === only);
  if (only && !screens.length) { console.error(`\n❌ Dự án không có màn "${only}". Màn có: ${[...new Set(tcSheets(project).map(s => s.screen))].join(', ')}`); process.exit(1); }

  for (const screen of screens) {
    const sheets = tcSheets(project).filter(s => s.screen === screen).map(s => s.sheet);
    const rows: TcRow[] = sheets.flatMap(s => readTcMd(tcMdPath(s, project)));
    const auto = rows.filter(r => /^AUTO$/i.test(r['Auto/Manual'] ?? ''));
    const classified = rows.filter(r => r['Priority'] && r['Auto/Manual']);
    const review = approval(path.join(dir, 'plans', screen, 'tc-review.md'));
    const plan = approval(path.join(dir, 'plans', screen, 'plan.md'));
    const specs = listFiles(path.join(dir, 'tests', screen), '.spec.ts');
    const scripted = new Set(specs.flatMap(f => [...fs.readFileSync(f, 'utf-8').matchAll(TC_ID_IN_TEST_TITLE)].map(m => m[1])));
    const noScript = auto.map(r => r['TC ID']).filter(id => !scripted.has(id));
    // Ô "-" (TC MANUAL / chưa chạy) không phải kết quả
    const results = rows.filter(r => r['Auto test Result'] && r['Auto test Result'].trim() !== '-').length;
    const sheetNames = new Set(sheets);
    const run = lastRun?.rows?.filter((r: { screen: string }) => sheetNames.has(r.screen)) ?? [];
    const count = (st: string) => run.filter((r: { status: string }) => r.status === st).length;
    const failed: string[] = run.filter((r: { status: string }) => r.status === 'Failed').map((r: { id: string }) => r.id);
    const bugs = listFiles(path.join(dir, 'bugs', screen), '.md');
    const bugsLogged = bugs.filter(f => /^backlog:\s*\S+/m.test(fs.readFileSync(f, 'utf-8'))).length;
    const bugTcs = new Set(bugs.map(f => fs.readFileSync(f, 'utf-8').match(/^tc:\s*(\S+)/m)?.[1]).filter(Boolean));
    const failedNoBug = failed.filter(id => !bugTcs.has(id));
    // TC đổi nội dung so với mốc lần dựng gần nhất (không so ngày sửa file: ghi kết quả vào TC .md cũng làm đổi ngày)
    const changedN = sheets.reduce((n, sh) => n + (changed[sh] ?? 0), 0);
    const stale = changedN > 0;

    console.log(`\nMàn ${screen || '(chung)'}`);
    console.log(`  ② TC .md               ${rows.length ? `✅ ${rows.length} TC (AUTO ${auto.length})` : '⬜ chưa xuất TC .md'}`);
    console.log(`  ③ Phân loại + rà TC    ${mark(rows.length ? classified.length === rows.length && !!review.approved : undefined)} ${rows.length ? `${classified.length}/${rows.length} TC có Priority và Auto/Manual · tc-review.md ${review.approved ? `đã duyệt (${review.approved})` : review.exists ? 'chưa có dòng duyệt' : 'chưa có'}` : ''}`);
    console.log(`  ⑤ Kế hoạch auto        ${mark(plan.exists ? !!plan.approved : false)} plan.md ${plan.approved ? `đã duyệt (${plan.approved})` : plan.exists ? 'chưa có dòng duyệt' : 'chưa có'}`);
    console.log(`  ⑥ Script               ${mark(auto.length ? specs.length > 0 && !noScript.length : undefined)} ${specs.length} file .spec.ts${auto.length ? ` · script cho ${auto.length - noScript.length}/${auto.length} TC AUTO${noScript.length ? ` (thiếu: ${noScript.slice(0, 6).join(', ')}${noScript.length > 6 ? ', …' : ''})` : ''}` : ''}`);
    console.log(`  ⑧ Lượt chạy gần nhất   ${run.length ? `✅ ${String(lastRun.runAt).slice(0, 16).replace('T', ' ')} · Passed ${count('Passed')} · Failed ${count('Failed')} · Blocked ${count('Blocked')} · Pending ${count('Pending')}${stale ? ' · ⚠️ có TC đổi sau lần dựng' : ''}` : '⬜ chưa chạy (hoặc lượt gần nhất không có màn này)'}`);
    // ⑨ theo lượt chạy gần nhất (30/10: trước đây chỉ đếm ô có chữ, nên lượt mới chưa ghi vẫn hiện ✅): fill-result ghi report đã ghi vào report/round-state.json
    const ranSheets = sheets.filter(sh => run.some((r: { screen: string }) => r.screen === sh));
    const unwritten = ranSheets.filter(sh => roundState.screens[sh]?.report !== lastRun?.report);
    const runLabel = lastRun ? String(lastRun.runAt).slice(0, 16).replace('T', ' ') : '';
    if (usesRounds(project) && ranSheets.length) {
      console.log(`  ⑨ Kết quả ghi vào TC   ${unwritten.length ? `⬜ lượt ${runLabel} chưa ghi vào file TC → TESTER_NAME="Tên" npm run fill-result ${name}` : `✅ đã ghi lượt ${runLabel} (Round ${ranSheets.map(sh => roundState.screens[sh].round).join(', ')})`}`);
    } else console.log(`  ⑨ Kết quả ghi vào TC   ${mark(rows.length ? results > 0 : undefined)} ${results}/${rows.length} TC có Auto test Result`);
    console.log(`  ⑩ Bug                  ${bugs.length ? `${bugs.length} file bug · ${bugsLogged} đã có mã Backlog` : 'chưa có file bug'}${failedNoBug.length ? ` · ⚠️ TC Failed chưa có bug: ${failedNoBug.join(', ')}` : ''}`);
    if (changedN) console.log(`  ⚠️ ${changedN} TC đã đổi so với mốc lần dựng gần nhất: npm run tc-changes ${name}`);

    const needSite = (cmd: string) => (loginOk ? cmd : `điền tài khoản vào projects/${name}/.env, kiểm bằng npm run login-check ${name}, rồi ${cmd}`);
    const next =
      !rows.length ? `npm run export-tc ${name}` :
      classified.length < rows.length || !review.approved ? `chat: /prepare-tc ${name} ${screen} (phân loại và rà TC)` :
      !plan.approved || !specs.length || noScript.length ? needSite(`chat: /build-script ${name} ${screen} (kho element, kế hoạch, script)`) :
      !run.length || stale ? needSite(`npm test ${name} ${screen}`) :
      !results ? `npm run fill-result ${name}` :
      failedNoBug.length ? `chat: /log-bug ${name} (TC Failed chưa có bug)` :
      'xong các bước; chạy lại bằng npm test khi dev deploy bản mới';
    console.log(`  ▶ Việc tiếp theo: ${next}`);
  }
})();
