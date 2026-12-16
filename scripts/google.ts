// Đăng nhập Google 1 lần để script đọc được Google Sheet bằng quyền của chính tester (giống `npm run backlog login`).
//   npm run google login                     mở Chrome → tester tự đăng nhập Google (2FA tự nhập) → lưu phiên vào .auth/google.json (không commit)
//   npm run google check <link Sheet> [<tên tab>]   thử đọc Sheet: báo "đọc được N dòng" hoặc lý do không đọc được
// Phiên theo tài khoản Google của từng người (không theo dự án). Hết phiên → chạy lại `login`.
import { googleLogin } from '../common/google/google-login';
import { parseSheetLink, readSheetTab } from '../common/google/sheet-read';

async function login() {
  await googleLogin();
  console.log('Kiểm tra với Sheet của bạn: npm run google check <link Sheet>');
}

async function check(link?: string, tab?: string) {
  if (!link) throw new Error('Cách dùng: npm run google check <link Sheet> [<tên tab>]');
  const r = await readSheetTab(parseSheetLink(link), tab);
  if (!r.ok) {
    console.log(`✗ Không đọc được: ${r.message}`);
    process.exit(1);
  }
  const cols = Math.max(0, ...r.values.map(v => v.length));
  console.log(`✓ Đọc được tab "${r.tab}": ${r.values.length} dòng × ${cols} cột (chưa ghi gì ra file).`);
}

(async () => {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === 'login') return login();
  if (cmd === 'check') return check(a, b);
  console.log('Dùng: npm run google login | npm run google check <link Sheet> [<tên tab>]');
  process.exit(1);
})().catch(e => {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
});
