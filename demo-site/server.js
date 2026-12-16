// Site ví dụ của dự án mẫu `demo-members` (KHÔNG phải site công ty) để thử luồng người mới: quản lý "Member" — Basic Auth + đăng nhập 2 vai trò (admin / user),
// danh sách hội viên (tìm / lọc trạng thái / phân trang 10), tạo, xoá (chỉ admin), đổi mật khẩu (đổi thật, mất khi restart).
// Chạy: node demo-site/server.js (cổng 4311, chỉ 127.0.0.1). Tài khoản sinh ngẫu nhiên lần đầu ở seed.json cạnh file này
// (không in ra màn hình, không commit). Có lỗi cố ý: lọc Status = Inactive vẫn hiện cả Active — FIXED=1 node … để sửa (thử verify-bug).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = 4311, FIXED = process.env.FIXED === '1'; // lỗi cố ý: lọc Status=Inactive vẫn hiện cả Active (FIXED=1 để sửa)
const seedFile = path.join(__dirname, 'seed.json');
const rnd = () => crypto.randomBytes(9).toString('base64url') + '9aA';
if (!fs.existsSync(seedFile)) fs.writeFileSync(seedFile, JSON.stringify({
  basicAuth: { user: 'qa-member', password: rnd() },
  admin: { email: 'admin@members.test', password: rnd() },
  user: { email: 'user@members.test', password: rnd() },
}, null, 2));
const seed = JSON.parse(fs.readFileSync(seedFile, 'utf-8'));
const accounts = { admin: { ...seed.admin, role: 'admin' }, user: { ...seed.user, role: 'user' } };
const names = ['Sato Aiko', 'Tanaka Ken', 'Suzuki Mio', 'Takahashi Ren', 'Ito Yui', 'Watanabe Sora', 'Yamamoto Hina', 'Nakamura Kai', 'Kobayashi Rin', 'Kato Haru', 'Yoshida Mei', 'Yamada Taro', 'Sasaki Nana', 'Matsumoto Jun', 'Inoue Saki', 'Kimura Daiki', 'Hayashi Mao', 'Shimizu Ryo', 'Yamaguchi Emi', 'Mori Shun', 'Abe Chika', 'Ikeda Yuto', 'Hashimoto Miu'];
const members = names.map((n, i) => ({ id: i + 1, name: n, email: n.toLowerCase().replace(' ', '.') + '@example.test', status: i % 3 === 0 ? 'Inactive' : 'Active' }));
let nextId = members.length + 1;
const sessions = new Map();
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const css = 'body{font:15px system-ui;margin:0;color:#1c2330}nav{background:#2b4c3f;color:#fff;padding:10px 20px;display:flex;gap:16px;align-items:center}nav a,nav button{color:#fff;background:none;border:0;font:inherit;cursor:pointer;text-decoration:underline}main{padding:20px;max-width:760px}label{display:block;margin:10px 0}input,select{padding:6px;font:inherit}button.primary{padding:6px 14px;background:#2b4c3f;color:#fff;border:0;border-radius:4px;cursor:pointer}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ddd;padding:6px;text-align:left}.err{color:#b00020}.toast{background:#e6f4ea;padding:8px;margin:8px 0}dialog{border:1px solid #888;padding:16px}';
const page = (title, body, sess) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${sess ? `<nav aria-label="Main"><a href="/members">Members</a><a href="/password">Change password</a><span>${esc(sess.role)}</span><form method="post" action="/logout" style="margin:0"><button type="submit">Logout</button></form></nav>` : ''}<main>${body}</main></body></html>`;
const loginForm = (errs = [], email = '') => page('Log in', `<h1>Sign in</h1>${errs.map(e => `<p class="err" role="alert">${esc(e)}</p>`).join('')}<form method="post" action="/login" novalidate><label>Email <input name="email" type="text" value="${esc(email)}"></label><label>Password <input name="password" type="password"></label><button class="primary" type="submit">Sign in</button></form>`);
const form = req => new Promise(r => { let b = ''; req.on('data', c => (b += c)); req.on('end', () => r(Object.fromEntries(new URLSearchParams(b)))); });
const cookie = req => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map(c => c.split('=')));
const send = (res, code, html, h = {}) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', ...h }); res.end(html); };
const redirect = (res, to, h = {}) => { res.writeHead(302, { Location: to, ...h }); res.end(); };
http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const want = Buffer.from(`${seed.basicAuth.user}:${seed.basicAuth.password}`).toString('base64');
  if ((req.headers.authorization || '').split(' ')[1] !== want) { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="members"' }); return res.end('Unauthorized'); }
  const sid = cookie(req).sid; const sess = sessions.get(sid);
  if (url.pathname === '/login' && req.method === 'GET') return send(res, 200, loginForm());
  if (url.pathname === '/login' && req.method === 'POST') {
    const f = await form(req); const errs = [];
    if (!f.email) errs.push('Email is required'); if (!f.password) errs.push('Password is required');
    const acc = Object.values(accounts).find(a => a.email === f.email);
    if (!errs.length && !(acc && acc.password === f.password)) errs.push('Invalid email or password');
    if (errs.length) return send(res, 200, loginForm(errs, f.email));
    const id = crypto.randomBytes(12).toString('hex'); sessions.set(id, { role: acc.role, email: acc.email });
    return redirect(res, '/members', { 'Set-Cookie': `sid=${id}; Path=/; HttpOnly` });
  }
  if (url.pathname === '/logout' && req.method === 'POST') { sessions.delete(sid); return redirect(res, '/login', { 'Set-Cookie': 'sid=; Path=/; Max-Age=0' }); }
  if (url.pathname === '/') return redirect(res, sess ? '/members' : '/login');
  if (!sess) return redirect(res, '/login');

  if (url.pathname === '/members' && req.method === 'GET') {
    const kw = url.searchParams.get('keyword') || ''; const st = url.searchParams.get('status') || ''; let pg = Number(url.searchParams.get('page') || 1);
    const list = members.filter(m => m.name.toLowerCase().includes(kw.toLowerCase()) && (!st || m.status === st || (st === 'Inactive' && !FIXED)));
    const pages = Math.max(1, Math.ceil(list.length / 10)); pg = Math.min(Math.max(1, pg), pages); const rows = list.slice((pg - 1) * 10, pg * 10);
    const q = o => '/members?' + new URLSearchParams({ keyword: kw, status: st, page: String(pg), ...o });
    const toast = { created: 'Member created', deleted: 'Member deleted' }[url.searchParams.get('msg')];
    return send(res, 200, page('Members', `<h1>Member management</h1>${toast ? `<div class="toast" role="status">${toast}</div>` : ''}<form method="get" action="/members"><label>Keyword <input name="keyword" type="text" value="${esc(kw)}"></label><label>Status <select name="status"><option value="">All</option><option${st === 'Active' ? ' selected' : ''}>Active</option><option${st === 'Inactive' ? ' selected' : ''}>Inactive</option></select></label><button class="primary" type="submit">Search</button></form>${sess.role === 'admin' ? '<p><a href="/members/new">Create member</a></p>' : ''}${rows.length ? `<table><thead><tr><th>Name</th><th>Email</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(m => `<tr><td>${esc(m.name)}</td><td>${esc(m.email)}</td><td>${m.status}</td><td>${sess.role === 'admin' ? `<form method="post" action="/members/${m.id}/delete" onsubmit="return confirm('Delete this member?')"><button type="submit">Delete</button></form>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>No data</p>'}<p>Page ${pg} of ${pages} ${pg > 1 ? `<a href="${q({ page: String(pg - 1) })}">Previous</a>` : ''} ${pg < pages ? `<a href="${q({ page: String(pg + 1) })}">Next</a>` : ''}</p>`, sess));
  }
  if (url.pathname === '/members/new') {
    if (sess.role !== 'admin') return send(res, 403, page('Forbidden', '<h1>403 Forbidden</h1><p>You do not have permission to open this page.</p>', sess));
    if (req.method === 'GET') return send(res, 200, page('Create member', `<h1>Create member</h1><form method="post" action="/members/new" novalidate><label>Name <input name="name" type="text"></label><label>Email <input name="email" type="text"></label><button class="primary" type="submit">Save</button></form>`, sess));
    const f = await form(req); const name = (f.name || '').trim(); const email = (f.email || '').trim(); let err = '';
    if (!name) err = 'Name is required'; else if (!email) err = 'Email is required'; else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) err = 'Email format is invalid'; else if (members.some(m => m.email === email)) err = 'This email already exists';
    if (err) return send(res, 200, page('Create member', `<h1>Create member</h1><p class="err" role="alert">${esc(err)}</p><form method="post" action="/members/new" novalidate><label>Name <input name="name" type="text" value="${esc(name)}"></label><label>Email <input name="email" type="text" value="${esc(email)}"></label><button class="primary" type="submit">Save</button></form>`, sess));
    members.push({ id: nextId++, name, email, status: 'Active' }); return redirect(res, '/members?msg=created');
  }
  const del = url.pathname.match(/^\/members\/(\d+)\/delete$/);
  if (del && req.method === 'POST') { if (sess.role !== 'admin') return send(res, 403, page('Forbidden', '<h1>403 Forbidden</h1>', sess)); const i = members.findIndex(x => x.id === Number(del[1])); if (i >= 0) members.splice(i, 1); return redirect(res, '/members?msg=deleted'); }
  if (url.pathname === '/password') {
    const render = (msgs = [], ok = '') => page('Change password', `<h1>Change password</h1>${ok ? `<div class="toast" role="status">${ok}</div>` : ''}${msgs.map(e => `<p class="err" role="alert">${esc(e)}</p>`).join('')}<form method="post" action="/password" novalidate><label>Current password <input name="current" type="password"></label><label>New password <input name="next" type="password"></label><label>Confirm new password <input name="confirm" type="password"></label><button class="primary" type="submit">Update</button></form>`, sess);
    if (req.method === 'GET') return send(res, 200, render());
    const f = await form(req); const acc = Object.values(accounts).find(a => a.email === sess.email); const errs = [];
    if (!f.current) errs.push('Current password is required'); else if (f.current !== acc.password) errs.push('Current password is incorrect');
    if (!f.next) errs.push('New password is required'); else if (f.next.length < 8) errs.push('New password must be at least 8 characters'); else if (f.next === f.current) errs.push('New password must be different from the current password');
    if (f.next && f.confirm !== f.next) errs.push('Confirm password does not match');
    if (errs.length) return send(res, 200, render(errs));
    acc.password = f.next; return send(res, 200, render([], 'Password updated'));
  }
  send(res, 404, page('Not found', '<h1>Not found</h1>', sess));
}).listen(PORT, '127.0.0.1', () => console.log(`Member demo http://127.0.0.1:${PORT}`));
