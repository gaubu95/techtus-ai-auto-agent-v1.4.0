// Tạo khung dự án mới (bước ⓪): npm run new-project <tên> [--move-spec]   ·   bổ sung field còn thiếu cho dự án đã có: npm run new-project <tên> -- --refresh
//   Mọi dự án dùng CÙNG MỘT khung: config.json luôn có đủ các khối (đăng nhập admin + user, Basic Auth, loggedInSign, apiBaseURL, backlog, các cột…) và
//   .env.example luôn có đủ biến. Dự án nào không có thứ gì thì tester ĐỂ TRỐNG (không xoá dòng, không điền): công cụ coi trống = không dùng.
//   Chỉ bắt buộc điền: baseURL, tcFirstRow, tcSheet, cột id / objective / steps / expected, TC_FILE (xem npm run login-check).
//   Lệnh tạo projects/<tên>/config.json, .env.example (sinh từ config.json nên tên biến luôn khớp), knowledge/project.md, knowledge/spec/ rồi chạy npm run login-check.
//   KHÔNG nhập mật khẩu, KHÔNG đăng nhập, KHÔNG ghi đè giá trị đã điền. Thư mục đã có sẵn file input (spec, file TC) vẫn dùng được.
//   --move-spec: chuyển file spec .md nằm ngay trong thư mục dự án vào knowledge/spec/ (mặc định chỉ nhắc, không tự chuyển file của tester).
//   --move-tc:   chuyển file TC Excel (.xlsx) nằm ngay trong thư mục dự án vào testcases/ (README: Excel gốc để trong testcases/) và in dòng TC_FILE=… cần ghi vào .env.
//   Hai cờ --move-* dùng được cả khi dự án đã có config.json (chỉ chuyển file, không đụng config.json / .env.example).
//   --set <khoá>=<giá trị> (lặp được): ghi giá trị tester đã trả lời trong chat — dùng cho AI (skill prepare-tc) hỏi tester lần lượt rồi ghi, không bắt tester mở file tự điền.
//        <khoá> = đường dẫn trong config.json (vd. baseURL · backlog.url · backlog.projectKey · environments.stg.baseURL · tcFirstRow)
//        hoặc env:<TÊN_BIẾN> = dòng trong .env (vd. env:ADMIN_USER · env:TC_FILE). Dùng được ngay khi tạo khung hoặc sau đó (dự án đã có config.json).
//        KHÔNG ghi mật khẩu / token qua lệnh này (lộ vào lịch sử shell + chat) → mật khẩu tester tự gõ vào .env. Khoá lạ / biến không có trong .env.example → từ chối, không đoán.
//   --refresh:   dự án đã có config.json → chỉ THÊM các khối / field còn thiếu so với khung chuẩn (giữ nguyên mọi giá trị đang có) và sinh lại .env.example.
// Đây là LỰA CHỌN B. Lựa chọn A (README mục "Thêm dự án mới": copy projects/<dự án khác>/ rồi xoá nội dung riêng và sửa tay) vẫn dùng được, không bị thay thế.
//   Dự án tạo theo cách A có thể đưa về khung chuẩn bằng --refresh (chỉ thêm field còn thiếu, giữ nguyên giá trị đang có).
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { STANDARD_TOP } from '../common/tc/secret-scan';

// File .md ở thư mục gốc dự án không phải spec: file chuẩn của khung (vd. index.md do npm run index sinh) + project.md (cấu trúc cũ) / README.md
const NOT_SPEC = new Set([...STANDARD_TOP, 'project.md', 'README.md']);

const root = path.join(__dirname, '..');
// --set <khoá>=<giá trị>: tách khỏi tham số thường để giá trị không bị nhận nhầm là tên dự án
const rawArgs = process.argv.slice(2);
const sets: string[] = [];
const plainArgs: string[] = [];
rawArgs.forEach((a, i) => { if (a === '--set') return; if (rawArgs[i - 1] === '--set') sets.push(a); else plainArgs.push(a); });
const name = plainArgs.find(a => !a.startsWith('--'));
const moveSpec = process.argv.includes('--move-spec');
const moveTc = process.argv.includes('--move-tc');
const refresh = process.argv.includes('--refresh');

if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) {
  console.error('Dùng: npm run new-project <tên> — tên chỉ gồm chữ thường, số, dấu gạch ngang (vd. my-project)\n      dự án đã có: npm run new-project <tên> -- --refresh');
  process.exit(1);
}
const dir = path.join(root, 'projects', name);
const cfgFile = path.join(dir, 'config.json');
const exists = fs.existsSync(cfgFile);

/** Chuyển file input nằm ngoài chỗ quy định vào đúng chỗ: spec .md → knowledge/spec/ ; TC Excel .xlsx → testcases/. Trả về các dòng thông báo. */
function moveInputs(dir: string, name: string, spec: boolean, tc: boolean): string[] {
  const out: string[] = [];
  const files = fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name);
  if (spec) {
    const loose = files.filter(f => f.toLowerCase().endsWith('.md') && !NOT_SPEC.has(f));
    fs.mkdirSync(path.join(dir, 'knowledge', 'spec'), { recursive: true });
    loose.forEach(f => fs.renameSync(path.join(dir, f), path.join(dir, 'knowledge', 'spec', f)));
    out.push(loose.length ? `✅ Đã chuyển ${loose.length} file spec vào projects/${name}/knowledge/spec/: ${loose.join(', ')}` : `Không có file spec .md nào nằm ngoài projects/${name}/knowledge/spec/ — không chuyển gì.`);
  }
  if (tc) {
    const loose = files.filter(f => /\.(xlsx|xlsm)$/i.test(f) && !f.startsWith('~$'));
    fs.mkdirSync(path.join(dir, 'testcases'), { recursive: true });
    loose.forEach(f => fs.renameSync(path.join(dir, f), path.join(dir, 'testcases', f)));
    out.push(loose.length ? `✅ Đã chuyển ${loose.length} file TC Excel vào projects/${name}/testcases/: ${loose.join(', ')}` : `Không có file .xlsx nào nằm ngoài projects/${name}/testcases/ — không chuyển gì.`);
    const inTc = fs.readdirSync(path.join(dir, 'testcases')).filter(f => /\.(xlsx|xlsm)$/i.test(f) && !f.startsWith('~$'));
    if (inTc.length === 1) out.push(`   → ghi vào projects/${name}/.env dòng:  TC_FILE=projects/${name}/testcases/${inTc[0]}`);
    else if (inTc.length > 1) out.push(`   → có ${inTc.length} file .xlsx trong testcases/ (${inTc.join(', ')}): ghi TC_FILE=projects/${name}/testcases/<file đúng> vào .env`);
  }
  return out;
}

/** Ghi các cặp --set: khoá config.json (đường dẫn chấm) → config.json ; env:<BIẾN> → .env (tạo từ .env.example nếu chưa có). Trả về dòng thông báo; ok=false nếu có cặp bị từ chối (cặp hợp lệ vẫn ghi). */
function applySets(dir: string, pairs: string[]): { lines: string[]; ok: boolean } {
  const lines: string[] = [];
  let ok = true;
  const cfgPath = path.join(dir, 'config.json');
  const envPath = path.join(dir, '.env');
  const examplePath = path.join(dir, '.env.example');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
  let cfgChanged = false;
  let envText: string | undefined;
  const reject = (m: string) => { ok = false; lines.push(`❌ ${m}`); };
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    if (eq <= 0) { reject(`--set "${pair}": cần dạng <khoá>=<giá trị>`); continue; }
    const key = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1);
    if (/[\r\n]/.test(value)) { reject(`--set ${key}: giá trị không được xuống dòng`); continue; }
    if (key.startsWith('env:')) {
      const v = key.slice(4);
      if (/pass|secret|token|key/i.test(v)) { reject(`--set ${key}: mật khẩu / token KHÔNG ghi qua lệnh này (lộ vào lịch sử shell + chat) — tester tự gõ vào projects/${name}/.env`); continue; }
      const example = fs.existsSync(examplePath) ? fs.readFileSync(examplePath, 'utf-8') : '';
      if (!new RegExp(`^${v}=`, 'm').test(example)) { reject(`--set ${key}: biến ${v} không có trong .env.example của dự án (tên đúng xem projects/${name}/.env.example)`); continue; }
      envText ??= fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8') : example;
      const re = new RegExp(`^${v}=.*$`, 'm');
      envText = re.test(envText) ? envText.replace(re, () => `${v}=${value}`) : `${envText.replace(/\n*$/, '\n')}${v}=${value}\n`;
      lines.push(`✅ .env: ${v}=${value}`);
      continue;
    }
    const parts = key.split('.');
    if (parts.some(p => /pass|secret|token/i.test(p))) { reject(`--set ${key}: không ghi mật khẩu / token qua lệnh này`); continue; }
    let node: any = cfg;
    for (const p of parts.slice(0, -1)) node = node && typeof node === 'object' ? node[p] : undefined;
    const leaf = parts[parts.length - 1];
    if (!node || typeof node !== 'object' || Array.isArray(node) || !(leaf in node)) { reject(`--set ${key}: khoá không có trong config.json (không tự thêm khoá lạ — gõ sai?)`); continue; }
    const cur = node[leaf];
    if (typeof cur === 'number') {
      if (value.trim() === '' || Number.isNaN(Number(value))) { reject(`--set ${key}: cần số`); continue; }
      node[leaf] = Number(value);
    } else if (typeof cur === 'string') node[leaf] = value;
    else { reject(`--set ${key}: chỉ ghi được ô chữ / số, khoá này là ${Array.isArray(cur) ? 'danh sách' : typeof cur} — sửa tay trong config.json`); continue; }
    cfgChanged = true;
    lines.push(`✅ config.json: ${key} = ${value}`);
  }
  if (cfgChanged) fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
  if (envText !== undefined) fs.writeFileSync(envPath, envText);
  return { lines, ok };
}

if (exists && !refresh && (moveSpec || moveTc || sets.length)) {
  // Chỉ chuyển file input vào đúng chỗ (gợi ý của chính lệnh này sau lần tạo đầu) — không đụng config.json / .env.example
  if (moveSpec || moveTc) for (const line of moveInputs(dir, name, moveSpec, moveTc)) console.log(line);
  const r = applySets(dir, sets);
  r.lines.forEach(l => console.log(l));
  process.exit(r.ok ? 0 : 1);
}
if (exists && !refresh) {
  console.error(`❌ projects/${name}/config.json đã có → không ghi đè.\n   Bổ sung field còn thiếu theo khung chuẩn (giữ nguyên giá trị đang có): npm run new-project ${name} -- --refresh\n   Kiểm tra dự án: npm run login-check ${name}`);
  process.exit(1);
}
if (!exists && refresh) {
  console.error(`❌ projects/${name}/config.json chưa có → tạo mới bằng: npm run new-project ${name}`);
  process.exit(1);
}

/** Khung chuẩn chung mọi dự án. Chuỗi rỗng = chưa điền / không dùng. */
const skeleton = (n: string): Record<string, any> => ({
  name: n.toUpperCase(),
  baseURL: '',
  loginPath: '/',
  loginMode: 'form', // đa số site công ty: Basic Auth rồi form email + mật khẩu thường, không CAPTCHA → tự đăng nhập. Site có CAPTCHA / 2 bước → đổi thành "manual"
  loginSubmitName: '', // tên nút gửi form đăng nhập (vd "ログイン"); để trống = bấm Enter ở ô mật khẩu
  loggedInSign: { role: '', name: '' },
  env: { user: 'ADMIN_USER', password: 'ADMIN_PASSWORD', tcFile: 'TC_FILE' },
  accounts: { admin: { user: 'ADMIN_USER', password: 'ADMIN_PASSWORD' }, user: { user: 'USER_USER', password: 'USER_PASSWORD' } },
  basicAuth: { user: 'BASIC_AUTH_USER', password: 'BASIC_AUTH_PASS' },
  apiBaseURL: '',
  // Nhiều môi trường: điền baseURL (+ apiBaseURL nếu khác) cho từng môi trường, môi trường đầu = mặc định; tài khoản riêng ở .env.<môi trường>.
  // Dự án 1 môi trường: để trống cả khối, điền baseURL ở trên. Ô trống trong khối = dùng giá trị chung ở trên.
  environments: { qa: { baseURL: '', apiBaseURL: '' }, stg: { baseURL: '', apiBaseURL: '' }, dev: { baseURL: '', apiBaseURL: '' } },
  tcSheet: { [n]: [] as string[] },
  tcFirstRow: 0,
  columnMap: { id: '', category: '', subCategory: '', objective: '', testData: '', preCondition: '', steps: '', expected: '', remark: '' },
  autoTarget: 70,
  backlog: { url: '', projectKey: '', issueType: 'Bug', statusReadyToVerify: '', statusVerified: '', statusReopen: '' },
});

/** Thêm vào `target` mọi khoá còn thiếu của `base` (đệ quy cho object thường); KHÔNG đổi giá trị đang có. accounts / tcSheet: đã có thì giữ nguyên (vai trò / tên sheet tuỳ dự án). */
function mergeMissing(target: Record<string, any>, base: Record<string, any>, prefix = ''): string[] {
  const added: string[] = [];
  for (const [k, v] of Object.entries(base)) {
    const at = `${prefix}${k}`;
    // Dự án 1 tài khoản đã khai env.user (vd. LOGIN_USER): KHÔNG thêm accounts trống — accounts có mặt thì công cụ bỏ qua env.user
    if (k === 'accounts' && !prefix && !(k in target) && target.env?.user) continue;
    if (!(k in target)) { target[k] = v; added.push(at); }
    else if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k]) && !['accounts', 'tcSheet'].includes(k))
      added.push(...mergeMissing(target[k], v, `${at}.`));
  }
  return added;
}

fs.mkdirSync(path.join(dir, 'knowledge', 'spec'), { recursive: true });
fs.mkdirSync(path.join(dir, 'testcases'), { recursive: true });
let config: Record<string, any>;
const added: string[] = [];
if (exists) {
  config = JSON.parse(fs.readFileSync(cfgFile, 'utf-8'));
  added.push(...mergeMissing(config, skeleton(config.name ? String(config.name).toLowerCase().replace(/[^a-z0-9]+/g, '-') : name)));
} else config = skeleton(name);
fs.writeFileSync(cfgFile, JSON.stringify(config, null, 2) + '\n');

// .env.example sinh từ config (tên biến luôn khớp config.json). URL (baseURL, loginPath) nằm trong config.json, KHÔNG phải .env
const lines = [
  '# Copy thành file tên ĐÚNG là ".env" (cùng thư mục, không thêm đuôi) rồi điền. Không push .env lên repo.',
  '# Khung CHUẨN chung mọi dự án: mục nào dự án KHÔNG dùng thì để TRỐNG (không xoá dòng). Tên biến khớp config.json.',
  '# URL (baseURL, loginPath) điền trong config.json, không điền ở đây.',
  '# Mật khẩu có ký tự đặc biệt (#, !, @, $…) cứ ghi nguyên văn, không cần dấu nháy.',
  '',
];
const accounts: Record<string, { user: string; password: string }> = config.accounts ?? {};
if (Object.keys(accounts).length) {
  lines.push('# Tài khoản đăng nhập theo vai trò. Dự án chỉ có 1 vai trò: điền vai trò đó, để vai trò còn lại TRỐNG. Mật khẩu chỉ để trong .env');
  Object.entries(accounts).forEach(([role, a]) => lines.push(`# vai trò: ${role}`, `${a.user}=`, `${a.password}=`));
} else if (config.env?.user) lines.push('# Tài khoản đăng nhập (mật khẩu chỉ để trong .env)', `${config.env.user}=`, `${config.env.password}=`);
if (config.basicAuth?.user) lines.push('', '# Basic Auth: lớp mật khẩu ngoài của site (hộp thoại tên / mật khẩu trước trang đăng nhập). Site không có → để TRỐNG', `${config.basicAuth.user}=`, `${config.basicAuth.password}=`);
lines.push('', '# File TC Excel (.xlsx) đặt trong projects/<dự án>/testcases/ — ghi đường dẫn tương đối từ thư mục gốc repo, vd. projects/<dự án>/testcases/<tên file>.xlsx', `${config.env?.tcFile ?? 'TC_FILE'}=`, '');
fs.writeFileSync(path.join(dir, '.env.example'), lines.join('\n'));
// Môi trường thứ 2 trở đi (môi trường đầu dùng .env): mẫu .env.<môi trường>.example — chỉ tài khoản + Basic Auth, biến nào để trống thì dùng giá trị trong .env
// Chỉ sinh cho môi trường đã điền baseURL (môi trường chưa dùng thì không có file mẫu); điền URL xong chạy npm run new-project <tên> -- --refresh để sinh
const envNames = Object.keys(config.environments ?? {});
for (const e of envNames.slice(1)) {
  if (!config.environments?.[e]?.baseURL) continue;
  const accLines = lines.slice(lines.findIndex(l => l.startsWith('# Tài khoản')), lines.findIndex(l => l.startsWith('# File TC')));
  fs.writeFileSync(path.join(dir, `.env.${e}.example`), [
    `# Copy thành file ".env.${e}" (cùng thư mục) rồi điền tài khoản của môi trường ${e.toUpperCase()}. Không push lên repo.`,
    `# Chỉ dùng khi config.json → environments.${e}.baseURL đã điền. Tài khoản giống .env thì không cần tạo file này.`,
    '# Biến để TRỐNG = dùng giá trị trong .env (vd. Basic Auth giống nhau giữa các môi trường).',
    '',
    ...accLines.filter(l => l !== ''),
    '',
  ].join('\n'));
}

if (!fs.existsSync(path.join(dir, 'knowledge', 'project.md')))
  fs.writeFileSync(path.join(dir, 'knowledge', 'project.md'), `# ${config.name}

Hồ sơ + bối cảnh dự án. AI đọc file này để hiểu hệ thống khi TC / precondition chưa nói rõ (vd. "user đã bị deactive" làm ở màn nào) — khai càng rõ thì AI càng ít phải hỏi lại. KHÔNG ghi mật khẩu / token.
Chưa biết thì để trống, đừng đoán.

## 1. Hệ thống làm gì
<!-- 2–3 câu: ai dùng, để làm gì -->

## 2. Vai trò và quyền
<!-- Mỗi vai trò (admin / user…): vào được màn nào, làm được gì. Tài khoản test nằm ở .env, không ghi ở đây -->

## 3. Màn hình và luồng liên quan
<!-- Màn nào ảnh hưởng màn khác. Vd. màn quản lý user (admin) → tạo / khoá / deactive user dùng cho TC màn đăng nhập -->

## 4. Cách chuẩn bị data / trạng thái đặc biệt
<!-- Vd. user deactive: admin vào màn quản lý user → bấm …; cần ≥ 21 bản ghi để thấy phân trang: tạo ở màn … -->

## 5. Liên kết
- Môi trường (URL): <!-- đã có trong config.json -->
- Backlog (dự án / issue type): <!-- đã có trong config.json -->
- Google Sheet TC (function / smoke / regression): 
- Spec: projects/${name}/knowledge/spec/

## 6. Liên hệ
<!-- BA / dev / người quyết định khi TC chưa rõ -->
`);

// --set: ghi câu trả lời của tester (sau khi khung + .env.example đã có)
const setResult = sets.length ? applySets(dir, sets) : undefined;

// File input đã có sẵn trong thư mục dự án
const rootFiles = fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name);
const specs = rootFiles.filter(f => f.toLowerCase().endsWith('.md') && !NOT_SPEC.has(f));
const tcFiles = rootFiles.filter(f => /\.(csv|xlsx|xls|xlsm)$/i.test(f));
const notes: string[] = [];
if (refresh) notes.push(added.length ? `Đã thêm ${added.length} field còn thiếu vào config.json (giữ nguyên giá trị đang có): ${added.join(', ')}` : 'config.json đã đủ field theo khung chuẩn — không thêm gì');
if (moveSpec || moveTc) notes.push(...moveInputs(dir, name, moveSpec, moveTc));
if (!moveSpec && specs.length) notes.push(`Thấy file spec ngoài knowledge/spec/: ${specs.join(', ')} → skill prepare-tc chỉ đọc trong knowledge/spec/. Chuyển bằng: npm run new-project ${name} -- ${refresh ? '--refresh ' : ''}--move-spec (hoặc tự chuyển)`);
const looseXlsx = tcFiles.filter(f => /\.(xlsx|xlsm)$/i.test(f));
if (!moveTc && looseXlsx.length) notes.push(`Thấy file TC Excel ngoài testcases/: ${looseXlsx.join(', ')} → README: Excel gốc để trong testcases/. Chuyển bằng: npm run new-project ${name} -- ${refresh ? '--refresh ' : ''}--move-tc (rồi ghi dòng TC_FILE=… lệnh sẽ in ra vào .env)`);
if (!tcFiles.some(f => /\.(xlsx|xlsm)$/i.test(f)) && !fs.readdirSync(path.join(dir, 'testcases')).some(f => /\.(xlsx|xlsm)$/i.test(f))) tcFiles.filter(f => /\.(csv|xls)$/i.test(f)).forEach(f => notes.push(`File TC "${f}" không phải .xlsx → mở bằng Excel rồi Lưu thành .xlsx (công cụ chỉ đọc .xlsx)`));

console.log(`✅ ${exists ? 'Đã cập nhật' : 'Đã tạo khung'} projects/${name}/: config.json · .env.example · knowledge/project.md · knowledge/spec/ · testcases/`);
notes.forEach(n => console.log(`  • ${n}`));
setResult?.lines.forEach(l => console.log(l));
console.log(
  `\nCách nhanh: npm run setup-form ${name} mở biểu mẫu trên trình duyệt để điền URL, tài khoản, file TC (mật khẩu ghi thẳng vào .env). Hoặc làm tay như dưới.\n\nTiếp theo (tester làm):\n  1. cp -n projects/${name}/.env.example projects/${name}/.env   (tên file đúng là ".env", không thêm đuôi; -n = không đè nếu .env đã có, vd. đã ghi bằng --set)\n     → điền tài khoản vai trò có dùng, Basic Auth (nếu có), TC_FILE. Mục không dùng: để TRỐNG\n  1b. Đặt file TC Excel (.xlsx) vào projects/${name}/testcases/ (không sửa tay file gốc) và ghi TC_FILE=projects/${name}/testcases/<tên file>.xlsx\n` +
    `  2. Mở projects/${name}/config.json điền: baseURL (nhiều môi trường: environments.qa / stg — điền baseURL STG rồi chạy npm run new-project ${name} -- --refresh để có .env.stg.example, copy thành .env.stg), loginPath, loginMode, tcSheet, tcFirstRow, columnMap (URL điền ở đây, không phải .env). Khối không dùng (loggedInSign, backlog, apiBaseURL…): để TRỐNG\n  3. npm run login-check ${name}\n`,
);
console.log('— kết quả kiểm tra hiện tại —');
// Việc tạo / cập nhật khung đã xong → thoát 0. Kết quả login-check chỉ để tester đọc (chỗ còn trống là chuyện bình thường ngay sau khi tạo).
spawnSync('npx', ['tsx', 'scripts/login-check.ts', name], { stdio: 'inherit', cwd: root });
process.exit(0);
