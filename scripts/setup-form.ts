// Biểu mẫu nhập thông tin dự án cho người không rành kỹ thuật (BA / APO…): npm run setup-form <tên dự án> [--no-open]
//   AI chạy lệnh này (chạy nền), trình duyệt mở 1 trang biểu mẫu; người dùng điền ô và bấm Lưu — không mở file, không gõ lệnh.
//   Ghi vào: config.json (URL, Backlog, loginMode) · .env (tài khoản, mật khẩu, Basic Auth, đường dẫn file TC) · testcases/ + knowledge/spec/ (file kéo thả) · project.md (link Sheet, giới thiệu dự án).
//   Mở lại biểu mẫu thì các ô hiện sẵn giá trị đã lưu (trừ mật khẩu) để sửa. Ô để trống = bỏ qua (không xoá giá trị đã có). Dự án chưa có → tự tạo khung (new-project) trước.
//   Bảo mật: chỉ nghe 127.0.0.1 (cổng ngẫu nhiên), mọi yêu cầu phải có mã bí mật dùng 1 lần trong địa chỉ, kiểm Host / Origin; mật khẩu KHÔNG đi qua chat,
//   không in ra màn hình / log, không gửi ngược về trang (trang chỉ biết "đã có mật khẩu" hay chưa). Lưu xong lệnh tự thoát; 30 phút không dùng cũng tự thoát.
//   Phạm vi bản này: 1 môi trường (nhiều môi trường QA / STG: nhờ AI thêm sau); chưa có khoá kỹ thuật (columnMap, tcSheet, loginPath…) — AI tự dò.
import fs from 'fs';
import path from 'path';
import http from 'http';
import os from 'os';
import crypto from 'crypto';
import { spawnSync } from 'child_process';
import { readSheetLink, withSheetLink, type SheetKind } from '../common/tc/sheet-link';

const root = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const name = argv.find(a => !a.startsWith('--'));
const noOpen = argv.includes('--no-open');
if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) {
  console.error('Dùng: npm run setup-form <tên dự án> — tên chỉ gồm chữ thường, số, dấu gạch ngang (vd. my-project)');
  process.exit(1);
}
const dir = path.join(root, 'projects', name);
const cfgFile = path.join(dir, 'config.json');
const envFile = path.join(dir, '.env');
const exampleFile = path.join(dir, '.env.example');
const mdFile = path.join(dir, 'knowledge', 'project.md');

if (!fs.existsSync(cfgFile)) spawnSync('npx', ['tsx', 'scripts/new-project.ts', name], { cwd: root, stdio: 'ignore' });
if (!fs.existsSync(cfgFile)) { console.error(`❌ Không tạo được khung dự án projects/${name}/ — chạy npm run new-project ${name} để xem lỗi`); process.exit(1); }

const MAX_BODY = 64 * 1024 * 1024;
const MAX_FILE = 40 * 1024 * 1024;
const readCfg = (): Record<string, any> => JSON.parse(fs.readFileSync(cfgFile, 'utf-8'));
const exampleVars = (): Set<string> => new Set([...(fs.existsSync(exampleFile) ? fs.readFileSync(exampleFile, 'utf-8') : '').matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map(m => m[1]));
const envText = (): string => (fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf-8') : '');
const envGet = (v: string): string => envText().match(new RegExp(`^${v}=(.*)$`, 'm'))?.[1] ?? '';

const mdText = (): string => (fs.existsSync(mdFile) ? fs.readFileSync(mdFile, 'utf-8') : '');
const SHEET_KINDS: SheetKind[] = ['function', 'smoke', 'regression'];
// Mục "## N. …" của project.md: phần thân tới mục kế tiếp. Chỉ có gợi ý <!-- … --> = chưa viết.
const sectionRe = (n: number) => new RegExp(`^(## ${n}\\. [^\\n]*\\n)([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm');
const sectionText = (md: string, n: number): string => (md.match(sectionRe(n))?.[2] ?? '').replace(/<!--[\s\S]*?-->/g, '').trim();

type Role = { role: string; label: string; userVar: string; passVar: string };
function rolesOf(cfg: Record<string, any>): Role[] {
  const label = (r: string) => (r === 'admin' ? 'Tài khoản quản trị (admin)' : r === 'user' ? 'Tài khoản người dùng thường (user)' : `Tài khoản: ${r}`);
  const acc = cfg.accounts ?? {};
  if (Object.keys(acc).length) return Object.entries<any>(acc).map(([role, a]) => ({ role, label: label(role), userVar: a.user, passVar: a.password }));
  return cfg.env?.user ? [{ role: 'account', label: 'Tài khoản đăng nhập', userVar: cfg.env.user, passVar: cfg.env.password }] : [];
}

function state() {
  const cfg = readCfg();
  const tcVar = cfg.env?.tcFile ?? 'TC_FILE';
  const specDir = path.join(dir, 'knowledge', 'spec');
  return {
    label: String(cfg.name ?? name),
    baseURL: cfg.baseURL ?? '',
    captcha: cfg.loginMode === 'manual',
    roles: rolesOf(cfg).map(r => ({ role: r.role, label: r.label, user: envGet(r.userVar), hasPass: !!envGet(r.passVar) })),
    basic: cfg.basicAuth?.user ? { user: envGet(cfg.basicAuth.user), hasPass: !!envGet(cfg.basicAuth.password) } : null,
    backlog: { url: '', projectKey: '', statusReadyToVerify: '', statusVerified: '', statusReopen: '', ...(cfg.backlog ?? {}) },
    tcFile: envGet(tcVar),
    specs: fs.existsSync(specDir) ? fs.readdirSync(specDir).filter(f => !f.startsWith('.')) : [],
    links: Object.fromEntries(SHEET_KINDS.map(k => [k, readSheetLink(mdText(), k)])),
    context: [1, 2, 3, 4].map(n => sectionText(mdText(), n)),
  };
}

const t = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const isUrl = (s: string) => /^https?:\/\/[^\s]+$/i.test(s);
const oneLine = (s: string) => !/[\r\n\0]/.test(s);
const safeName = (n: string) => path.basename(String(n)).replace(/[\\/:*?"<>|\0]/g, '_').replace(/^\.+/, '');
function uniquePath(folder: string, file: string): string {
  const ext = path.extname(file);
  const base = path.basename(file, ext);
  let p = path.join(folder, file);
  for (let i = 2; fs.existsSync(p); i++) p = path.join(folder, `${base} (${i})${ext}`);
  return p;
}

/** Kiểm hết trước, KHÔNG ghi gì nếu có lỗi. Thành công → ghi và trả danh sách việc đã làm (không chứa mật khẩu). */
function save(body: any): { ok: boolean; errors: string[]; saved: string[] } {
  const errors: string[] = [];
  const saved: string[] = [];
  const cfg = readCfg();
  const vars = exampleVars();
  const cfgChanges: [string[], string, string][] = []; // [đường dẫn khoá, giá trị, nhãn]
  const envChanges: [string, string, string][] = []; // [biến, giá trị, nhãn thông báo]
  const fileWrites: { folder: string; file: string; buf: Buffer; kind: string }[] = [];

  const url = t(body.baseURL);
  if (url) {
    if (!isUrl(url)) errors.push('Địa chỉ trang web phải bắt đầu bằng http:// hoặc https://');
    else {
      // Người dùng hay dán thẳng trang đăng nhập (…/en/login): framework cần địa chỉ gốc (trang đăng nhập / trang sau đăng nhập khai riêng ở loginPath)
      let origin = url;
      try { origin = new URL(url).origin; } catch { errors.push('Địa chỉ trang web không đọc được'); }
      cfgChanges.push([['baseURL'], origin, origin === url.replace(/\/+$/, '') ? `Địa chỉ trang web: ${origin}` : `Địa chỉ trang web: ${origin} (bạn dán ${url} — công cụ chỉ cần phần gốc, đã cắt bớt)`]);
    }
  }
  if (body.captcha === true) cfgChanges.push([['loginMode'], 'manual', 'Đăng nhập: có CAPTCHA (tự đăng nhập khi chạy)']);

  const roles = rolesOf(cfg);
  for (const r of roles) {
    const v = body.roles?.[r.role] ?? {};
    const u = t(v.user);
    if (u) { if (!oneLine(u) || u.length > 200) errors.push(`${r.label}: tên đăng nhập không hợp lệ`); else if (!vars.has(r.userVar)) errors.push(`${r.label}: biến ${r.userVar} không có trong .env.example`); else envChanges.push([r.userVar, u, `${r.label}: đã lưu tên đăng nhập`]); }
    const p = typeof v.pass === 'string' ? v.pass : '';
    if (p) { if (!oneLine(p) || p.length > 500) errors.push(`${r.label}: mật khẩu không hợp lệ (không được xuống dòng)`); else if (!vars.has(r.passVar)) errors.push(`${r.label}: biến ${r.passVar} không có trong .env.example`); else envChanges.push([r.passVar, p, `${r.label}: đã lưu mật khẩu`]); }
  }
  if (cfg.basicAuth?.user && body.basic) {
    const u = t(body.basic.user);
    if (u) { if (!oneLine(u) || u.length > 200) errors.push('Basic Auth: tên không hợp lệ'); else if (!vars.has(cfg.basicAuth.user)) errors.push(`Basic Auth: biến ${cfg.basicAuth.user} không có trong .env.example`); else envChanges.push([cfg.basicAuth.user, u, 'Basic Auth: đã lưu tên']); }
    const p = typeof body.basic.pass === 'string' ? body.basic.pass : '';
    if (p) { if (!oneLine(p) || p.length > 500) errors.push('Basic Auth: mật khẩu không hợp lệ (không được xuống dòng)'); else if (!vars.has(cfg.basicAuth.password)) errors.push(`Basic Auth: biến ${cfg.basicAuth.password} không có trong .env.example`); else envChanges.push([cfg.basicAuth.password, p, 'Basic Auth: đã lưu mật khẩu']); }
  }

  const bl = body.backlog ?? {};
  const blUrl = t(bl.url);
  if (blUrl) { if (isUrl(blUrl)) cfgChanges.push([['backlog', 'url'], blUrl, `Backlog: ${blUrl}`]); else errors.push('Địa chỉ Backlog phải bắt đầu bằng http:// hoặc https://'); }
  const key = t(bl.projectKey);
  if (key) { if (/^[A-Za-z0-9_]{1,30}$/.test(key)) cfgChanges.push([['backlog', 'projectKey'], key, `Backlog: mã dự án ${key}`]); else errors.push('Mã dự án Backlog chỉ gồm chữ, số, dấu gạch dưới (vd. ABC)'); }
  for (const [k, label] of [['statusReadyToVerify', 'Dev đã sửa, chờ test'], ['statusVerified', 'Đã kiểm tra, đóng'], ['statusReopen', 'Mở lại']] as const) {
    const s = t(bl[k]);
    if (!s) continue;
    if (!oneLine(s) || s.length > 100) errors.push(`Trạng thái "${label}" không hợp lệ`);
    else cfgChanges.push([['backlog', k], s, `Backlog: trạng thái "${label}" = ${s}`]);
  }

  const tcVar = cfg.env?.tcFile ?? 'TC_FILE';
  for (const f of Array.isArray(body.files) ? body.files : []) {
    const kind = f?.kind === 'tc' ? 'tc' : f?.kind === 'spec' ? 'spec' : '';
    const fname = safeName(f?.name ?? '');
    const ext = path.extname(fname).toLowerCase();
    const okExt = kind === 'tc' ? ['.xlsx', '.xlsm'] : ['.md', '.pdf', '.doc', '.docx', '.xlsx', '.txt'];
    if (!kind || !fname) { errors.push('Có file không hợp lệ'); continue; }
    if (!okExt.includes(ext)) { errors.push(`File "${fname}": ${kind === 'tc' ? 'file test case phải là Excel (.xlsx)' : 'định dạng spec không hỗ trợ'}`); continue; }
    const buf = Buffer.from(typeof f.data === 'string' ? f.data : '', 'base64');
    if (!buf.length || buf.length > MAX_FILE) { errors.push(`File "${fname}": rỗng hoặc lớn hơn ${MAX_FILE / 1024 / 1024} MB`); continue; }
    if (kind === 'tc' && !vars.has(tcVar)) { errors.push(`Biến ${tcVar} không có trong .env.example`); continue; }
    fileWrites.push({ folder: path.join(dir, kind === 'tc' ? 'testcases' : path.join('knowledge', 'spec')), file: fname, buf, kind });
  }
  if (fileWrites.filter(f => f.kind === 'tc').length > 1) errors.push('Chỉ chọn 1 file test case mỗi lần');

  const links = body.links ?? {};
  for (const k of ['function', 'smoke', 'regression']) { const l = t(links[k]); if (l && !isUrl(l)) errors.push(`Link Google Sheet (${k}) phải bắt đầu bằng http:// hoặc https://`); }
  const ctx: string[] = Array.isArray(body.context) ? body.context.map((c: unknown) => (typeof c === 'string' ? c.trim() : '')) : [];
  if (ctx.some(c => c.length > 5000)) errors.push('Phần giới thiệu dự án quá dài (tối đa 5000 ký tự mỗi ô)');

  if (errors.length) return { ok: false, errors, saved };
  // Biểu mẫu hiện sẵn giá trị đã lưu → ô giữ nguyên thì không ghi lại, không báo "đã lưu"
  const cfgGet = (keys: string[]) => keys.reduce<any>((n, k) => n?.[k], cfg);
  for (let i = cfgChanges.length - 1; i >= 0; i--) if (cfgGet(cfgChanges[i][0]) === cfgChanges[i][1]) cfgChanges.splice(i, 1);
  for (let i = envChanges.length - 1; i >= 0; i--) if (envGet(envChanges[i][0]) === envChanges[i][1]) envChanges.splice(i, 1);

  // ---- Ghi ----
  if (cfgChanges.length) {
    for (const [pathKeys, value, label] of cfgChanges) {
      let node: any = cfg;
      for (const k of pathKeys.slice(0, -1)) node = node[k] ??= {};
      node[pathKeys[pathKeys.length - 1]] = value;
      saved.push(label);
    }
    fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
  }
  const written: string[] = [];
  for (const w of fileWrites) {
    fs.mkdirSync(w.folder, { recursive: true });
    const p = uniquePath(w.folder, w.file); // không bao giờ ghi đè file đã có
    fs.writeFileSync(p, w.buf);
    written.push(p);
    saved.push(`${w.kind === 'tc' ? 'File test case' : 'File spec'}: ${path.relative(root, p)}`);
    if (w.kind === 'tc') envChanges.push([tcVar, path.relative(root, p).split(path.sep).join('/'), '']);
  }
  if (envChanges.length) {
    let text = envText() || (fs.existsSync(exampleFile) ? fs.readFileSync(exampleFile, 'utf-8') : '');
    for (const [v, val, label] of envChanges) {
      const re = new RegExp(`^${v}=.*$`, 'm');
      text = re.test(text) ? text.replace(re, () => `${v}=${val}`) : `${text.replace(/\n*$/, '\n')}${v}=${val}\n`;
      if (label) saved.push(label);
    }
    fs.writeFileSync(envFile, text, { mode: 0o600 });
    fs.chmodSync(envFile, 0o600); // file .env có sẵn (tạo bằng cp) thì mode ở trên không áp — chỉ chủ máy được đọc
  }

  // project.md: link Sheet + giới thiệu dự án. Biểu mẫu hiện sẵn nội dung đang có → ô khác nội dung cũ = tester đã sửa, ghi đè; ô trống = giữ nguyên.
  let md = mdText();
  let mdChanged = false;
  if (md) {
    for (const k of SHEET_KINDS) {
      const l = t(links[k]);
      if (!l || l === readSheetLink(md, k)) continue;
      md = withSheetLink(md, k, l);
      mdChanged = true;
      saved.push(`Link Google Sheet (${k}): ${l}`);
    }
    // Dòng gợi ý chung của khung (chưa điền gì) thừa khi đã có link từng bộ
    if (mdChanged) md = md.replace(/^- Google Sheet TC \(function \/ smoke \/ regression\):[ \t]*\n/m, '');
    ctx.forEach((text, i) => {
      const n = i + 1;
      if (!text || text === sectionText(md, n)) return;
      if (!sectionRe(n).test(md)) { saved.push(`Giới thiệu dự án: knowledge/project.md không có mục "## ${n}. …" nên chưa ghi mục ${n} (nhờ Claude thêm mục này)`); return; }
      const had = !!sectionText(md, n);
      md = md.replace(sectionRe(n), (_m, h) => `${h}${text}\n\n`);
      mdChanged = true;
      saved.push(`Giới thiệu dự án: đã ${had ? 'cập nhật' : 'ghi'} mục ${n} vào knowledge/project.md`);
    });
  }
  if (mdChanged) fs.writeFileSync(mdFile, md);

  if (!saved.length) saved.push('Không có thay đổi nào nên chưa ghi gì.');
  return { ok: true, errors, saved };
}

// ---- Chỉ cho 1 biểu mẫu / dự án: đang mở rồi thì không mở thêm tab ----
const lockFile = path.join(os.tmpdir(), `setup-form-${name}.lock`);
try {
  const old = JSON.parse(fs.readFileSync(lockFile, 'utf-8')) as { pid: number; url: string };
  process.kill(old.pid, 0);
  console.log(`Biểu mẫu "${name}" đang mở sẵn (không mở thêm). Địa chỉ: ${old.url}`);
  process.exit(0);
} catch { /* chưa có biểu mẫu nào đang chạy */ }

// ---- Máy chủ cục bộ ----
const token = crypto.randomBytes(16).toString('hex');
let port = 0;
let idle: NodeJS.Timeout;
const tokenOk = (given: string | null) => { const a = Buffer.from(given ?? ''); const b = Buffer.from(token); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const resetIdle = () => { clearTimeout(idle); idle = setTimeout(() => { console.error('⏱ 30 phút không dùng biểu mẫu — đã tắt. Chạy lại: npm run setup-form ' + name); process.exit(1); }, 30 * 60_000); };

const server = http.createServer((req, res) => {
  const send = (code: number, type: string, body: string) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" }); res.end(body); };
  const json = (code: number, obj: unknown) => send(code, 'application/json; charset=utf-8', JSON.stringify(obj));
  const u = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
  const hostOk = [`127.0.0.1:${port}`, `localhost:${port}`].includes(String(req.headers.host));
  if (!hostOk || !tokenOk(u.searchParams.get('t'))) return json(403, { ok: false, errors: ['Không được phép'] });
  resetIdle();
  if (req.method === 'GET' && u.pathname === '/') return send(200, 'text/html; charset=utf-8', fs.readFileSync(path.join(__dirname, 'setup-form.html'), 'utf-8').replace('__TOKEN__', token));
  if (req.method === 'GET' && u.pathname === '/api/state') return json(200, state());
  if (req.method === 'POST' && u.pathname === '/api/save') {
    const origin = req.headers.origin;
    if (origin && ![`http://127.0.0.1:${port}`, `http://localhost:${port}`].includes(origin)) return json(403, { ok: false, errors: ['Không được phép'] });
    if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return json(415, { ok: false, errors: ['Sai định dạng'] });
    const chunks: Buffer[] = [];
    let size = 0;
    let dead = false;
    req.on('data', (c: Buffer) => { size += c.length; if (size > MAX_BODY) { dead = true; json(413, { ok: false, errors: ['Dữ liệu quá lớn'] }); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (dead) return;
      let result;
      try { result = save(JSON.parse(Buffer.concat(chunks).toString('utf-8'))); } catch (e) { return json(400, { ok: false, errors: ['Dữ liệu gửi lên không đọc được'] }); }
      json(result.ok ? 200 : 422, result);
      if (result.ok) {
        console.log(`✅ Đã lưu thông tin vào projects/${name}/ (mật khẩu chỉ nằm trong .env, không in ở đây):`);
        result.saved.forEach(l => console.log(`  • ${l}`));
        setTimeout(() => process.exit(0), 300);
      }
    });
    return;
  }
  return json(404, { ok: false, errors: ['Không có'] });
});

server.listen(0, '127.0.0.1', () => {
  port = (server.address() as { port: number }).port;
  const pageUrl = `http://127.0.0.1:${port}/?t=${token}`;
  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, url: pageUrl }));
  process.on('exit', () => { try { fs.unlinkSync(lockFile); } catch { /* đã xoá */ } });
  console.log(`Biểu mẫu thông tin dự án "${name}" đang chạy tại: ${pageUrl}`);
  console.log('Đang chờ người dùng điền và bấm Lưu (tự tắt sau 30 phút không dùng)…');
  resetIdle();
  if (!noOpen) spawnSync('open', [pageUrl]);
});
