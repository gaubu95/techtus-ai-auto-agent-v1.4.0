// Tạo projects/demo-members/.env từ seed.json của site thử (chạy server.js một lần trước để seed.json được sinh ra).
// Dùng: node demo-site/make-env.js [--force]   — không in mật khẩu ra màn hình.
const fs = require('fs'), path = require('path');
const seedFile = path.join(__dirname, 'seed.json');
const envFile = path.join(__dirname, '..', 'projects', 'demo-members', '.env');
if (!fs.existsSync(seedFile)) { console.error('Chưa có seed.json: chạy "node demo-site/server.js" một lần (Ctrl+C để tắt) rồi chạy lại lệnh này.'); process.exit(1); }
if (fs.existsSync(envFile) && !process.argv.includes('--force')) { console.error('Đã có projects/demo-members/.env — giữ nguyên. Muốn ghi đè: thêm --force.'); process.exit(1); }
const s = JSON.parse(fs.readFileSync(seedFile, 'utf-8'));
const lines = [
  `ADMIN_USER=${s.admin.email}`, `ADMIN_PASSWORD=${s.admin.password}`,
  `USER_USER=${s.user.email}`, `USER_PASSWORD=${s.user.password}`,
  `BASIC_AUTH_USER=${s.basicAuth.user}`, `BASIC_AUTH_PASS=${s.basicAuth.password}`,
  'TC_FILE=projects/demo-members/testcases/[MEMBERS] Test Case - MB01_Member management.xlsx',
];
fs.writeFileSync(envFile, lines.join('\n') + '\n', { mode: 0o600 });
console.log('✅ Đã ghi projects/demo-members/.env (tài khoản admin + user, Basic Auth, TC_FILE). Mật khẩu không in ở đây.');
