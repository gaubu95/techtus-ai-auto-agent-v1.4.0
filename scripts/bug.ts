// Log bug lên Backlog (plan bước 4): npm run bug [<file bug .md>]   (không ghi file → menu các bug chưa log)
//   -- --mock: Backlog GIẢ LẬP (không được tạo bug thật) — cấp mã <projectKey>MOCK-<n>, không mở Chrome (common/tc/backlog-mock.ts)
//   File bug: projects/<dự án>/bugs/<màn>/<Màn>_BugNN_<ngắn>_v1.0.md — AI viết theo bug/bug-report.md, tester đã OK nội dung.
//   1. Mở Chrome bằng phiên Backlog đã lưu (npm run backlog login), vào trang Thêm issue của project
//   2. Điền sẵn: Issue Type = Bug, Subject, Description, đính kèm ảnh, Assignee (tra theo màn trong knowledge/owners.md; không có / không chọn được → để trống, báo ⚠️). Status / Priority giữ mặc định, KHÔNG thông báo
//   3. DỪNG — tester xem, sửa, tự bấm "Add". Đóng tab / cửa sổ = không tạo gì. Công cụ KHÔNG bấm Add.
//   4. Tester đã bấm Add → đọc mã issue (vd ABC-123) → ghi vào đầu file bug + cột Link Bugs (columnMap.linkBugs) của file kết quả:
//      Round của file TC (Round chứa kết quả hiện hành của TC) hoặc bản copy mới nhất trong projects/<dự án>/results/ (cách cũ)
import fs from 'fs';
import path from 'path';
import readline from 'readline/promises';
import { attachChrome } from '../common/utils/chrome-attach';
import { preferRedBox } from '../common/utils/highlight-failure';
import { announceProject, loadProjectConfig, pickProject, projectDir, useRunEnv, usesRounds } from '../project-config';
import { readTCs } from '../common/tc/read-tc';
import { readResultRows, resultFile, writeResultCell } from '../common/tc/result-file';
import { createMockIssue, mockFile } from '../common/tc/backlog-mock';
import { backlogSessionFile, waitForBacklogLogin } from '../common/tc/backlog-session';
import { rejectUnknownFlags } from '../common/cli-flags';

type Bug = { file: string; tc: string; screen: string; evidence: string[]; backlog: string; title: string; body: string; fields: Record<string, string> };
/** Trường bắt buộc của issue Bug (Custom Fields của project) ↔ khoá trong phần đầu file bug */
const FIELDS: [string, string][] = [['Classification', 'classification'], ['Severity', 'severity'], ['Environment', 'environment']];

/** File bug: phần đầu `---` (tc, screen, evidence, backlog) + "### 🐞 <tiêu đề>" + nội dung theo template */
function readBug(file: string): Bug {
  const text = fs.readFileSync(file, 'utf-8');
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: thiếu phần đầu --- tc / screen / evidence --- (bug/bug-report.md)`);
  const head = Object.fromEntries(m[1].split('\n').map(l => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map(x => [x![1], x![2].trim()]));
  const titleLine = m[2].match(/^###\s*🐞\s*(.+)$/m);
  if (!titleLine) throw new Error(`${file}: thiếu dòng tiêu đề "### 🐞 …"`);
  const body = m[2].slice(m[2].indexOf(titleLine[0]) + titleLine[0].length).trim();
  // Ảnh lúc fail thường (test-failed-N.png) mà cạnh đó có ảnh khoanh đỏ (khoanh-do.png) → dùng ảnh khoanh đỏ (common/utils/highlight-failure.ts)
  const evidence = (head.evidence ?? '').split(',').map((s: string) => s.trim()).filter(Boolean).map((e: string) => preferRedBox(path.resolve(projectDir(), e)));
  const fields = Object.fromEntries(FIELDS.map(([label, key]) => [label, head[key] ?? '']));
  return { file, tc: head.tc ?? '', screen: head.screen ?? '', evidence, backlog: head.backlog ?? '', title: titleLine[1].trim(), body, fields };
}

/** Người phụ trách theo màn: bảng `| Màn | Người phụ trách |` trong projects/<dự án>/knowledge/owners.md (tên đúng như hiện trên Backlog). Không có file / không có dòng → '' */
export function findOwner(screen: string, file = path.join(projectDir(), 'knowledge', 'owners.md')): string {
  if (!screen || !fs.existsSync(file)) return '';
  const norm = (s: string) => s.trim().toLowerCase();
  for (const line of fs.readFileSync(file, 'utf-8').split('\n')) {
    const c = line.split('|').map(x => x.trim());
    if (c.length >= 4 && norm(c[1]) === norm(screen) && c[2] && !/^[-: ]+$/.test(c[2])) return c[2];
  }
  return '';
}

function listBugFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? listBugFiles(path.join(dir, e.name)) : /_Bug\d+_.*\.md$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );
}

/** Ghi mã issue vào dòng backlog: ở phần đầu file bug */
function writeBacklogKey(bug: Bug, key: string) {
  const text = fs.readFileSync(bug.file, 'utf-8').replace(/^(---\n[\s\S]*?)\n---\n/, (_, h) => `${h.replace(/\nbacklog:.*$/m, '')}\nbacklog: ${key}\n---\n`);
  fs.writeFileSync(bug.file, text);
}

/** Ghi mã issue vào cột Link Bugs của file kết quả (Round trong file TC, hoặc bản copy mới nhất trong results/ — cách cũ) */
async function writeLinkBug(bug: Bug, key: string): Promise<string> {
  // Nhiều môi trường: chọn môi trường ghi trong file bug (environment: QA / Staging…)
  useRunEnv(bug.fields.environment, `file bug ${path.basename(bug.file)}`);
  const project = loadProjectConfig();
  const latest = resultFile(project);
  if (usesRounds(project)) {
    // Ghi vào Round: cột Link Bugs của Round auto chứa kết quả hiện hành của TC
    if (!latest) return 'chưa có file TC → không ghi Excel';
    const rr = (await readResultRows(latest, project)).find(r => r.sheet === bug.screen && r.id === bug.tc);
    if (!rr) return `không thấy ${bug.tc} trong sheet "${bug.screen}" → không ghi Excel`;
    if (!rr.linkCol) return `TC ${bug.tc} chưa có kết quả auto ở Round nào có cột Link Bugs (chạy npm run fill-result trước) → ghi tay ${key}`;
    try {
      await writeResultCell(latest, project, bug.screen, rr.row, 'linkBugs', key, { col: rr.linkCol });
    } catch (e) {
      return `chưa ghi Excel: ${(e as Error).message} → ghi tay ${key} vào ô ${rr.linkCol}${rr.row} (${bug.screen})`;
    }
    return `đã ghi ${key} vào ô ${rr.linkCol}${rr.row} (${bug.screen}, Round cột ${rr.roundCol}) của ${path.relative(process.cwd(), latest)}`;
  }
  if (!project.columnMap.linkBugs) return 'chưa khai columnMap.linkBugs trong config.json → không ghi Excel';
  if (!latest) return 'chưa có bản copy file TC (npm run fill-result) → không ghi Excel';
  const tc = (await readTCs(latest, project)).get(bug.screen)?.find(t => t.id === bug.tc);
  if (!tc) return `không thấy ${bug.tc} trong sheet "${bug.screen}" → không ghi Excel`;
  try {
    await writeResultCell(latest, project, bug.screen, tc.row, 'linkBugs', key);
  } catch (e) {
    return `chưa ghi Excel: ${(e as Error).message} → ghi tay ${key} vào ô ${project.columnMap.linkBugs}${tc.row} (${bug.screen})`;
  }
  return `đã ghi ${key} vào ô ${project.columnMap.linkBugs}${tc.row} (${bug.screen}) của ${path.relative(process.cwd(), latest)}`;
}

(async () => {
  rejectUnknownFlags(['mock']);
  const picked = pickProject(process.argv.slice(2));
  const project = loadProjectConfig();
  announceProject(project, picked.explicit);
  if (!project.backlog) throw new Error(`Chưa khai "backlog" trong projects/${process.env.PROJECT}/config.json`);
  const mock = process.argv.includes('--mock');
  // Chưa có / hết phiên Backlog: không dừng ở đây, mở trang rồi chờ tester đăng nhập ngay trên tab đó (bên dưới)
  const session = backlogSessionFile();

  let file: string | undefined = picked.args.find(a => !a.startsWith('--'));
  if (!file) {
    const pending = listBugFiles(path.join(projectDir(), 'bugs')).filter(f => !readBug(f).backlog);
    if (!pending.length) {
      console.log('Không có file bug nào chưa log (projects/<dự án>/bugs/).');
      return;
    }
    console.log('\nBug chưa log:');
    pending.forEach((f, i) => console.log(`  ${i + 1}. ${path.relative(projectDir(), f)}`));
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const i = Number((await rl.question('Nhập số: ')).trim()) - 1;
    rl.close();
    file = pending[i];
    if (!file) process.exit(1);
  }
  const bug = readBug(path.resolve(file));
  if (bug.backlog) {
    console.log(`ℹ️ ${path.basename(bug.file)} đã có mã ${bug.backlog} (log từ trước), không log lại. Muốn tập lại từ đầu: copy file bug, xoá dòng \`backlog:\` trong bản copy rồi chạy lại.`);
    process.exit(0);
  }
  const missing = bug.evidence.filter(e => !fs.existsSync(e));
  if (missing.length) throw new Error(`Không thấy ảnh: ${missing.join(', ')}`);
  if (mock) {
    // Backlog giả (common/tc/backlog-mock.ts): không mở Chrome, cấp mã <projectKey>MOCK-<n> ở trạng thái Open
    const key = createMockIssue(project.backlog.projectKey, bug.tc, bug.title, bug.file);
    writeBacklogKey(bug, key);
    console.log(`Assignee sẽ điền: ${findOwner(bug.screen) || '(chưa có trong knowledge/owners.md)'}`);
    console.log(`✅ [GIẢ LẬP] Đã tạo ${key} (Open) trong ${path.relative(process.cwd(), mockFile())} · ghi vào ${path.relative(process.cwd(), bug.file)} · ${await writeLinkBug(bug, key)}`);
    console.log(`Giả lập dev báo fix xong: npm run verify-bug dev-fixed ${process.env.PROJECT} ${key}`);
    return;
  }

  const origin = new URL(project.backlog.url).origin;
  // Mở tab ngay trong Chrome đang chạy (không bật cửa sổ mới) — common/utils/chrome-attach.ts
  const { context, close } = await attachChrome(session);
  const browser = { close };
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await context.newPage();
  const addUrl = `${origin}/add/${project.backlog.projectKey}`;
  await page.goto(addUrl);
  if (!page.url().startsWith(`${origin}/add/`)) {
    await waitForBacklogLogin(page, origin);
    await page.goto(addUrl);
    if (!page.url().startsWith(`${origin}/add/`)) throw new Error(`Đã đăng nhập nhưng không mở được trang Thêm issue (${page.url()}): tài khoản có quyền thêm issue vào project ${project.backlog.projectKey} không?`);
  }

  const notes: string[] = [];
  // Backlog giữ bản nháp form Add Issue chưa bấm Add; mở lại thì hiện "Resume editing?" và chắn mọi click (mỗi ô chờ hết timeout → trang đứng / giật). Điền bug mới nên xoá bản nháp cũ
  const resume = page.getByRole('dialog').filter({ hasText: 'Resume editing?' });
  if (await resume.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) {
    await resume.getByRole('button', { name: 'Delete' }).click();
    await resume.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    notes.push('ℹ️ Backlog có bản nháp form Add Issue chưa lưu từ lần trước → đã xoá nháp, điền bug mới');
  }
  // Issue Type (dropdown tự làm của Backlog: bấm mở → chọn đúng chữ). Tên loại: backlog.issueType trong config.json, mặc định "Bug"
  const issueType = project.backlog.issueType ?? 'Bug';
  const type = page.getByRole('combobox', { name: 'Issue Type' });
  await type.click();
  await page.getByText(issueType, { exact: true }).last().click().catch(() => {});
  if (!(await type.innerText()).includes(issueType)) notes.push(`⚠️ Chưa chọn được Issue Type = ${issueType} (project này có loại đó không? sửa backlog.issueType trong config.json) → bạn chọn tay`);
  await page.getByRole('textbox', { name: 'Subject' }).fill(bug.title);
  // Nội dung: dán qua clipboard để giữ xuống dòng / Markdown (ô soạn thảo không phải textarea thường)
  const desc = page.getByRole('textbox', { name: 'description text area' });
  await desc.click();
  await page.evaluate(t => navigator.clipboard.writeText(t), bug.body);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('ControlOrMeta+V');
  const firstLine = bug.body.split('\n').find(l => l.trim())!.replace(/[*>`#]/g, '').trim().slice(0, 20);
  if (!(await desc.innerText()).includes(firstLine)) notes.push('⚠️ Nội dung chưa dán đúng → bạn dán tay từ file bug');
  // Custom Fields bắt buộc: dropdown tự làm của Backlog → bấm ô cạnh nhãn, chọn đúng chữ. Không chọn được → báo tester chọn tay
  for (const [label, value] of Object.entries(bug.fields)) {
    if (!value) {
      notes.push(`⚠️ File bug chưa ghi ${label} → bạn chọn tay`);
      continue;
    }
    // Form không có field này (project khác nhau): bỏ qua ngay, không click / không chờ timeout (trước đây mỗi field thiếu làm trang đứng, giật cả phút)
    if (!(await page.getByText(label, { exact: true }).count())) {
      notes.push(`ℹ️ Form Backlog của project này không có field ${label} → bỏ qua`);
      continue;
    }
    const box = page.getByText(label, { exact: true }).locator('xpath=ancestor::*[.//*[@role="combobox"]][1]').getByRole('combobox').first();
    await box.evaluate(e => e.scrollIntoView({ block: 'center' })).catch(() => {});
    await box.click({ timeout: 5000 }).catch(() => {});
    // Danh sách cố định: chữ không có trong đó thì báo kèm các giá trị hợp lệ, không click bừa
    const valid = (await page.getByRole('option').allInnerTexts().catch(() => [] as string[])).map(t => t.trim()).filter(Boolean);
    if (valid.length && !valid.includes(value)) {
      notes.push(`⚠️ ${label} = ${value} không có trong danh sách của Backlog (có: ${valid.join(' · ')}) → sửa file bug hoặc bạn chọn tay`);
      await page.keyboard.press('Escape').catch(() => {});
      continue;
    }
    // Chọn đúng dòng trong danh sách của dropdown (role=option); getByText().last() dễ trúng chữ trùng nơi khác trên trang (vd. "QA")
    await page.getByRole('option', { name: value, exact: true }).first().click({ timeout: 5000 })
      .catch(() => page.getByText(value, { exact: true }).last().click({ timeout: 3000 }).catch(() => {}));
    if (!(await box.innerText().catch(() => '')).includes(value)) notes.push(`⚠️ Chưa chọn được ${label} = ${value} → bạn chọn tay`);
  }
  // Assignee: tra theo màn trong knowledge/owners.md; không đoán — thiếu hoặc không chọn được thì tester chọn tay
  const owner = findOwner(bug.screen);
  if (!owner) notes.push(`⚠️ Chưa có người phụ trách cho màn "${bug.screen}" trong knowledge/owners.md → bạn chọn Assignee tay`);
  else {
    const abox = page.getByText('Assignee', { exact: true }).locator('xpath=ancestor::*[.//*[@role="combobox"]][1]').getByRole('combobox').first();
    // Danh sách người bị thanh đầu trang / ô tìm che dòng đầu → cuộn ô ra giữa, gõ tên vào ô tìm rồi Enter (không click dòng trong danh sách)
    await abox.evaluate(e => e.scrollIntoView({ block: 'center' })).catch(() => {});
    await abox.click().catch(() => {});
    await page.keyboard.type(owner, { delay: 30 });
    await page.waitForTimeout(800);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    if (!(await abox.innerText().catch(() => '')).includes(owner)) notes.push(`⚠️ Chưa chọn được Assignee = ${owner} (tên đúng như trên Backlog?) → bạn chọn tay`);
  }
  if (bug.evidence.length) {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Select File(s)...' }).click();
    await (await chooser).setFiles(bug.evidence);
  }

  console.log(`\nĐã điền sẵn bug ${bug.tc}: "${bug.title}"`);
  notes.forEach(n => console.log(n));
  console.log('→ Xem trên Chrome, sửa nếu cần, TỰ BẤM "Add". Không muốn tạo → đóng cửa sổ Chrome. (Chờ tối đa 30 phút)');
  // Bấm Add xong Backlog chuyển sang trang issue /view/<KEY>-<số>
  const key = await page
    .waitForURL(u => /^\/view\/[A-Z0-9_]+-\d+/.test(u.pathname), { timeout: 30 * 60_000 })
    .then(() => page.url().match(/\/view\/([A-Z0-9_]+-\d+)/)![1])
    .catch(() => '');
  await browser.close().catch(() => {});
  if (!key) {
    console.log('Không tạo issue (đã đóng hoặc hết giờ chờ).');
    return;
  }
  writeBacklogKey(bug, key);
  console.log(`✅ Đã tạo ${key} (${origin}/view/${key}) · ghi vào ${path.relative(process.cwd(), bug.file)} · ${await writeLinkBug(bug, key)}`);
})().catch(e => {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
});
