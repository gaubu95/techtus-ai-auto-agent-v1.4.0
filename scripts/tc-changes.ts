// TC .md nào đã đổi từ lần cuối script được dựng / chạy xong (chỉ đọc, trừ khi accept):
//   npm run tc-changes <dự án>           liệt kê TC sửa / thêm / xoá so với mốc
//   npm run tc-changes <dự án> accept    ghi mốc mới = TC .md hiện tại (sau khi đã dựng lại + chạy lại các TC đổi)
// Dùng sau khi TC được cập nhật (bằng MCP / agent khác / tay): auto chỉ làm lại đúng các TC đổi. Auto không sửa TC.
import path from 'path';
import { tcChanges, saveBaseline } from '../common/tc/tc-changes';

const args = process.argv.slice(2);
const name = args.find(a => a !== 'accept' && !a.startsWith('--'));
if (!name) { console.error('Cách dùng: npm run tc-changes <dự án> [accept]'); process.exit(1); }
process.env.PROJECT = name;

if (args.includes('accept')) {
  console.log(`✓ Đã ghi mốc ${path.relative(process.cwd(), saveBaseline())}.`);
  process.exit(0);
}
const r = tcChanges();
if (!r.baseline) {
  console.log('ℹ️ Chưa có mốc nên chưa biết TC nào đã đổi. Nếu script hiện tại đang khớp TC .md thì chạy: npm run tc-changes ' + name + ' accept');
  process.exit(0);
}
if (!r.changes.length) { console.log(`✓ TC .md không đổi từ mốc ${r.savedAt}.`); process.exit(0); }
const list = (ids: string[]) => (ids.length > 12 ? `${ids.slice(0, 12).join(', ')} … (+${ids.length - 12})` : ids.join(', '));
console.log(`⚠️ TC .md đã đổi từ mốc ${r.savedAt}:`);
for (const c of r.changes) {
  console.log(`## ${c.sheet}`);
  if (c.changed.length) console.log(`   sửa: ${list(c.changed)}`);
  if (c.added.length) console.log(`   thêm: ${list(c.added)}`);
  if (c.removed.length) console.log(`   xoá: ${list(c.removed)}`);
}
process.exit(2);
