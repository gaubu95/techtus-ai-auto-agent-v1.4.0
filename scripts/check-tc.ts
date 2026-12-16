// Tự kiểm phân loại TC — AI chạy sau khi phân loại, trước khi đưa tester duyệt (rules/tc-to-test.md §2):
//   npx tsx scripts/check-tc.ts [<dự án>]
import { checkTc, printCheck } from '../common/tc/check-tc';

(async () => {
  const name = process.argv[2];
  if (name) process.env.PROJECT = name;
  const r = await checkTc();
  printCheck(r);
  process.exit(r.errors.length ? 1 : 0);
})().catch(e => { console.error(`❌ ${(e as Error).message}`); process.exit(1); });
